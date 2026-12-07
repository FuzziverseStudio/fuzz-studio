import { randomUUID, timingSafeEqual } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createReadStream, rmdirSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectPackage, packageLimit, unpack } from './media-package.mjs';

const token = process.env.FUZZ_BRIDGE_TOKEN;
const root = resolve(process.env.FUZZ_BRIDGE_DATA ?? '.fuzz-autopilot');
const port = Number(process.env.FUZZ_BRIDGE_PORT ?? 3138);
const renderer = fileURLToPath(new URL('./render-local.mjs', import.meta.url));
const jobs = new Map();
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const maxJobs = 24;
if (!token || token.length < 32 || !Number.isInteger(port) || port < 1024 || port > 65535) {
  console.error('FUZZ_BRIDGE_TOKEN (mindestens 32 Zeichen) und ein gültiger lokaler Port sind erforderlich.');
  process.exit(1);
}
const secret = Buffer.from('Bearer ' + token);
let running;
let stopping = false;
let accepting = 0;

await mkdir(root, { recursive: true, mode: 0o700 });
const lock = join(root, 'worker.lock');
await mkdir(lock, { mode: 0o700 });
process.on('exit', () => {
  // A hard kill can leave the lock directory behind. See recovery instructions.
  try { rmdirSync(lock); } catch { /* Leave the lock for manual recovery. */ }
});

for (const name of await readdir(root)) {
  if (!idPattern.test(name)) continue;
  const job = await readFile(join(root, name, 'status.json'), 'utf8')
    .then(JSON.parse).catch(() => null);
  if (!job || job.id !== name) continue;
  setRuntime(job);
  if (job.state === 'running') {
    job.state = 'failed';
    job.message = 'Worker wurde während der Aufnahme beendet.';
    await persist(job);
  }
  jobs.set(name, job);
}

function setRuntime(job) { job.save = Promise.resolve(); }
function summary(job) {
  return { id: job.id, state: job.state, progress: job.progress, message: job.message,
    createdAt: job.createdAt, quality: job.quality };
}
function persist(job) {
  const snapshot = JSON.stringify(summary(job));
  const folder = join(root, job.id);
  job.save = job.save.catch(() => {}).then(async () => {
    await writeFile(join(folder, 'status.tmp'), snapshot, { mode: 0o600 });
    await rename(join(folder, 'status.tmp'), join(folder, 'status.json'));
  });
  return job.save;
}
function json(response, code, payload) {
  response.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(JSON.stringify(payload));
}
function authorized(request) {
  const header = Buffer.from(request.headers.authorization ?? '');
  const validHost = [`127.0.0.1:${port}`, `localhost:${port}`].includes(request.headers.host);
  return validHost && !request.headers.origin && header.length === secret.length && timingSafeEqual(secret, header);
}
async function readJson(request) {
  const limit = packageLimit + 512 * 1024;
  if (Number(request.headers['content-length']) > limit) throw new Error('Anfrage zu groß.');
  let count = 0;
  const chunks = [];
  for await (const chunk of request) {
    count += chunk.length;
    if (count > limit) throw new Error('Anfrage zu groß.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function kill(child) {
  if (!child?.pid) return;
  try {
    if (process.platform !== 'win32') process.kill(-child.pid, 'SIGKILL');
    else child.kill();
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
}

async function next() {
  if (running || stopping) return;
  const job = [...jobs.values()].filter(item => item.state === 'queued')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  if (!job) return;
  job.state = 'running';
  job.message = 'Aufnahme läuft.';
  running = job;
  const folder = join(root, job.id);
  const stderr = [];
  let stdout = '';
  try {
    await persist(job);
    if (job.state === 'cancelled' || stopping) return;
    const child = spawn(process.execPath, [renderer, join(folder, 'job.json'), folder, join(folder, 'result'), '--h264-aac'], {
      detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, FUZZ_BRIDGE_TOKEN: '' },
    });
    job.child = child;
    let tail = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; kill(child); }, 390000);
    child.stdout.on('data', chunk => { stdout = (stdout + chunk).slice(-20000); });
    child.stderr.on('data', chunk => {
      const lines = (tail + chunk).split('\n');
      tail = lines.pop().slice(-2000);
      for (const line of lines) {
        stderr.push(line.slice(0, 1000));
        if (stderr.length > 150) stderr.shift();
        const match = /^progress (\d+)$/.exec(line);
        if (!match || job.state !== 'running') continue;
        job.progress = Number(match[1]) / 100;
        void persist(job).catch(error => console.error(error.message));
      }
    });
    try {
      const code = await new Promise((ok, fail) => {
        child.once('error', fail);
        child.once('close', ok);
      });
      if (job.state === 'cancelled') return;
      if (code !== 0) throw new Error(timedOut ? 'Zeitlimit beim Rendering erreicht.' : 'Rendering fehlgeschlagen. Siehe lokales Protokoll.');
      const last = JSON.parse(stdout.trim().split('\n').at(-1));
      job.quality = last.quality;
      job.state = 'completed';
      job.progress = 1;
      job.message = 'Video und Qualitätsprüfung abgeschlossen.';
    } finally { clearTimeout(timer); }
  } catch (error) {
    if (job.state !== 'cancelled') {
      job.state = 'failed';
      job.message = error.message;
    }
  } finally {
    try {
      await writeFile(join(folder, 'worker.log'), stderr.join('\n'), { mode: 0o600 });
      await persist(job);
    } catch (error) { console.error(error.message); }
    running = null;
    job.child = null;
    void next();
  }
}

const server = createServer(async (request, response) => {
  if (!authorized(request)) return json(response, 401, { error: 'Anmeldung erforderlich.' });
  if (request.method !== 'POST' || !/^\/api\/(validate_job|enqueue_job|get_job_status|get_result|cancel_job)$/.test(request.url)) {
    return json(response, 404, { error: 'Operation nicht gefunden.' });
  }
  if (!(request.headers['content-type'] ?? '').startsWith('application/json')) {
    return json(response, 415, { error: 'JSON-Anfrage erwartet.' });
  }
  const action = request.url.slice('/api/'.length);
  try {
    const input = await readJson(request);
    if (action === 'validate_job') {
      const { project, files } = inspectPackage(input);
      return json(response, 200, { valid: true, scenes: project.scenes.length, files: files.size });
    }
    if (action === 'enqueue_job') {
      if (jobs.size + accepting >= maxJobs) return json(response, 409, { error: 'Lokales Joblimit erreicht.' });
      accepting++;
      const id = randomUUID();
      const folder = join(root, id);
      try {
        inspectPackage(input);
        await mkdir(folder, { mode: 0o700 });
        await unpack(input, folder);
        const job = { id, state: 'queued', progress: 0, message: 'Wartet', createdAt: new Date().toISOString() };
        setRuntime(job);
        await persist(job);
        jobs.set(id, job);
        json(response, 202, summary(job));
        void next();
      } catch (error) {
        await rm(folder, { recursive: true, force: true });
        throw error;
      } finally { accepting--; }
      return;
    }
    const job = typeof input?.id === 'string' ? jobs.get(input.id) : null;
    if (!job) return json(response, 404, { error: 'Auftrag nicht gefunden.' });
    if (action === 'get_job_status') return json(response, 200, summary(job));
    if (action === 'cancel_job') {
      if (!['running', 'queued'].includes(job.state)) return json(response, 409, { error: 'Auftrag ist bereits beendet.' });
      job.state = 'cancelled';
      job.message = 'Abgebrochen.';
      kill(job.child);
      await persist(job);
      return json(response, 200, summary(job));
    }
    if (job.state !== 'completed') return json(response, 409, { error: 'Ergebnis ist noch nicht verfügbar.' });
    const path = join(root, job.id, 'result.mp4');
    const info = await stat(path);
    response.writeHead(200, { 'content-type': 'video/mp4', 'content-length': info.size, 'cache-control': 'no-store',
      'content-disposition': 'attachment; filename="Fuzz_Studio.mp4"' });
    const file = createReadStream(path);
    file.on('error', () => response.destroy());
    file.pipe(response);
  } catch (error) {
    if (!response.headersSent) json(response, 400, { error: error.message });
  }
});
server.requestTimeout = 30000;
server.setTimeout(30000, socket => socket.destroy());
server.listen(port, '127.0.0.1', () => { console.log(`Lokale Bridge auf 127.0.0.1:${port}`); void next(); });
function stop() {
  stopping = true;
  kill(running?.child);
  server.close(() => process.exit(0));
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
