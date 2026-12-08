const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { createServer } = require('node:net');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { once } = require('node:events');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');

test('A · Kamerafenster, synthetische Sounds und Audiofades', async () => {
  const { cameraPose } = await import('../studio/cues.mjs');
  const { audioWindow, duckMusic, fadeEnvelope } = await import('../studio/mix.mjs');
  const { sounds, soundWav } = await import('../studio/sounds.mjs');
  const cue = { type: 'punch', start: 1, end: 2, intensity: 1 };
  assert.equal(cameraPose([cue], .5, 0).zoom, 0);
  assert.equal(cameraPose([cue], 1.5, 0).zoom, .45);
  assert.equal(cameraPose([cue], 2, 0).zoom, 0);
  const versions = new Set();
  for (const id of Object.keys(sounds)) {
    const wave = Buffer.from(soundWav(id));
    assert.equal(wave.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wave.readUInt32LE(40), wave.length - 44);
    assert.deepEqual(wave, Buffer.from(soundWav(id)));
    versions.add(wave.toString('base64'));
  }
  assert.equal(versions.size, 6);
  const data = Float32Array.from({ length: 100 }, (_, i) => i > 30 && i < 60 ? .5 : 0);
  const window = audioWindow({ length: 100, duration: 1, sampleRate: 100, numberOfChannels: 1, getChannelData: () => data },
    { normalize: true, trimSilence: true });
  assert.equal(window.boost, 1.5);
  assert.ok(window.offset > 0 && window.duration < .5);
  const values = [];
  const gain = { setValueAtTime: (level, at) => values.push([level, at]), linearRampToValueAtTime: (level, at) => values.push([level, at]) };
  fadeEnvelope(gain, 2, 3, .7, { fadeIn: .5, fadeOut: .4 });
  assert.deepEqual(values, [[0, 2], [.7, 2.5], [.7, 4.6], [0, 5]]);
  values.length = 0;
  duckMusic(gain, 0, [{ start: 1, duration: 2 }, { start: 2, duration: 2 }], .6);
  assert.equal(values.filter(([level]) => level === .4).length, 2);
  assert.equal(values.at(-1)[0], 1);
});

test('B/C · Drehbuch, reguläre Profile und Medienpaket', async () => {
  const { direct } = await import('../studio/director.mjs');
  const { prepareJob } = await import('../studio/bridge.mjs');
  const { voiceSettings } = await import('../studio/voice.mjs');
  const { inspectPackage } = await import('../scripts/media-package.mjs');
  const raw = JSON.parse(await readFile(join(__dirname, '../examples/autopilot-comedy.json'), 'utf8'));
  const { job, dialogue, soundIds } = direct(raw);
  assert.equal(dialogue.length, 3);
  assert.deepEqual(soundIds, ['whoosh', 'impact', 'plop']);
  assert.equal(job.audio.find(item => item.media === dialogue[1].media).start, 3.45);
  assert.equal(prepareJob(job).scenes[3].transition.type, 'cut');
  const offset = structuredClone(raw);
  offset.scenes[0].lines[0].captionStart = .6;
  offset.scenes[0].lines[0].captionEnd = 1.8;
  const timed = direct(offset).job;
  assert.equal(timed.audio.find(track => track.role === 'voice').start, .45);
  assert.deepEqual(timed.subtitles[0], { text: "What's that noise?", start: .6, end: 1.8 });
  offset.scenes[0].lines[0].captionEnd = 100;
  assert.throws(() => direct(offset), /Untertitelfenster/);
  const controlled = structuredClone(job);
  controlled.characters.kage.followCamera = true;
  assert.equal(prepareJob(controlled).scenes[0].rig.followCamera, true);
  controlled.characters.kage.followCamera = 1;
  assert.throws(() => prepareJob(controlled), /followCamera/);

  assert.match(prepareJob(job).scenes[4].texts[0].text, /LESS HATE/);
  assert.ok(voiceSettings('Lord Fuzzy', {}, 'stern').pitch < voiceSettings('Fuzzy', {}, 'excited').pitch);
  assert.throws(() => voiceSettings('Nyx', { voice: '../unsafe' }), /Flite/);
  assert.throws(() => inspectPackage({ packageVersion: 1, job, media: [{ name: '../Datei.wav', base64: 'Zg==' }] }), /Dateiname/i);
  assert.throws(() => inspectPackage({ packageVersion: 1, job, media: [] }), /fehlt/);
});

test('D · authentifizierte lokale Bridge, Export, Abbruch und Neustart', { timeout: 70000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'fuzz-bridge-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const token = randomBytes(32).toString('hex');
  let child;
  async function boot() {
    child = spawn(process.execPath, [join(__dirname, '../scripts/bridge-local.mjs')], {
      env: { ...process.env, FUZZ_BRIDGE_TOKEN: token, FUZZ_BRIDGE_DATA: directory, FUZZ_BRIDGE_PORT: String(port) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let logs = '';
    child.stderr.on('data', chunk => { logs += chunk; });
    await Promise.race([
      once(child.stdout, 'data'),
      once(child, 'exit').then(() => { throw new Error(logs || 'Bridge nicht gestartet'); }),
    ]);
  }
  async function stop() {
    if (child?.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill('SIGTERM');
      await exited;
    }
  }
  t.after(stop);
  async function call(action, input, authorized = true, origin) {
    return fetch(`http://127.0.0.1:${port}/api/${action}`, {
      method: 'POST', headers: { 'content-type': 'application/json',
        ...(authorized && { authorization: `Bearer ${token}` }), ...(origin && { origin }) },
      body: JSON.stringify(input),
    });
  }
  function bundle(duration) {
    return { packageVersion: 1, media: [], job: { version: 3, export: { resolution: 480 }, scenes: [{ duration }] } };
  }
  await boot();
  assert.equal((await call('validate_job', bundle(1.2), false)).status, 401);
  assert.equal((await call('validate_job', bundle(1.2), true, 'https://example.test')).status, 401);
  assert.equal((await call('validate_job', bundle(1.2))).status, 200);
  const submitted = await call('enqueue_job', bundle(1.2));
  assert.equal(submitted.status, 202);
  const { id } = await submitted.json();
  const queued = await (await call('enqueue_job', bundle(20))).json();
  assert.equal((await call('cancel_job', { id: queued.id })).status, 200);
  let status;
  for (let attempt = 0; attempt < 120; attempt++) {
    status = await (await call('get_job_status', { id })).json();
    if (['completed', 'failed'].includes(status.state)) break;
    await delay(250);
  }
  assert.equal(status.state, 'completed', status.message);
  assert.equal(status.quality.video, 'h264');
  assert.equal(status.quality.fps, 30);
  const video = await call('get_result', { id });
  assert.equal(video.headers.get('content-type'), 'video/mp4');
  assert.equal(Buffer.from(await video.arrayBuffer()).toString('ascii', 4, 8), 'ftyp');
  await stop();
  await boot();
  assert.equal((await (await call('get_job_status', { id })).json()).state, 'completed');
  assert.equal((await (await call('get_job_status', { id: queued.id })).json()).state, 'cancelled');
  const active = await (await call('enqueue_job', bundle(20))).json();
  for (let attempt = 0; attempt < 40; attempt++) {
    const state = await (await call('get_job_status', { id: active.id })).json();
    if (state.state === 'running') break;
    await delay(50);
  }
  assert.equal((await call('cancel_job', { id: active.id })).status, 200);
  assert.equal((await (await call('get_job_status', { id: active.id })).json()).state, 'cancelled');
});
