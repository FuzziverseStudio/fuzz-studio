import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { copyFile, mkdtemp, readFile, realpath, rm, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareJob } from '../studio/bridge.mjs';
import { dimensions, mediaNames } from '../studio/project.mjs';

const require = createRequire(import.meta.url);
const studio = fileURLToPath(new URL('../studio/', import.meta.url));
const [manifestPath, assetFolder, outputStem, option, ...extra] = process.argv.slice(2);
if (!manifestPath || !assetFolder || !outputStem || (option && option !== '--h264-aac') || extra.length) {
  console.error('Aufruf: node scripts/render-local.mjs AUFTRAG.json MEDIENORDNER AUSGABENAME [--h264-aac]');
  process.exitCode = 1;
} else {
  try {
    await render();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

async function render() {
  const { chromium } = require('playwright');
  if ((await stat(manifestPath)).size > 256 * 1024) throw new Error('Der Auftrag darf höchstens 256 KB groß sein.');
  const project = prepareJob(JSON.parse(await readFile(manifestPath, 'utf8')));
  const root = await realpath(assetFolder);
  const names = mediaNames(project);
  const assets = [];
  for (const name of names) {
    let path;
    try {
      path = await realpath(join(root, name));
      if (dirname(path) !== root || basename(path) !== name || !(await stat(path)).isFile()) throw new Error();
    } catch {
      throw new Error(`„${name}“ fehlt im Medienordner oder verweist auf einen anderen Speicherort.`);
    }
    assets.push(path);
  }

  const server = createServer(async (request, response) => {
    if (request.url === '/') {
      response.writeHead(200, { 'content-type': 'text/html' }).end(
        '<!doctype html><meta charset="utf-8"><input type="file" id="assets" multiple><canvas></canvas><a id="download" hidden>Ergebnis</a>');
      return;
    }
    if (!/^\/[a-z-]+\.mjs$/.test(request.url)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const file = await readFile(join(studio, request.url.slice(1)));
      response.writeHead(200, { 'content-type': 'text/javascript' }).end(file);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', ok);
  });
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.BROWSER_BIN || undefined,
      args: ['--autoplay-policy=no-user-gesture-required'],
    });
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.locator('#assets').setInputFiles(assets);
    await page.exposeFunction('reportStage', message => console.error(message));
    const format = await page.evaluate(async data => {
      const { createProduction } = await import('/production.mjs');
      const files = new Map([...document.querySelector('#assets').files].map(file => [file.name, file]));
      const seen = new Set();
      let reported = -1;
      const engine = createProduction(document.querySelector('canvas'), ({ state, progress }) => {
        const bucket = Math.floor((progress ?? 0) * 10);
        if (bucket > reported) {
          reported = bucket;
          void window.reportStage('progress ' + bucket * 10);
        }
        if (!seen.has(state)) {
          seen.add(state);
          void window.reportStage(state);
        }
      });
      const result = await engine.start(data, files);
      if (!result.file) throw new Error(result.message);
      const link = document.querySelector('#download');
      link.href = URL.createObjectURL(result.file);
      link.download = result.file.name;
      link.hidden = false;
      return result.file.type.split('/')[1];
    }, project);
    const pending = page.waitForEvent('download');
    await page.locator('#download').click();
    const download = await pending;
    const source = await download.path();
    const finalFormat = option ? 'mp4' : format;
    const destination = resolve(`${outputStem}.${finalFormat}`);
    if (option) {
      const expected = project.scenes.reduce((sum, scene) => sum + scene.duration, 0);
      const temporary = await mkdtemp(join(tmpdir(), 'fuzz-transcode-'));
      try {
        const encoded = join(temporary, 'output.mp4');
        await promisify(execFile)('ffmpeg', ['-v', 'error', '-i', source, '-vf', 'fps=30',
          ...(project.longMusic ? ['-t', expected.toFixed(3), '-preset', 'veryfast'] : []),
          '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', encoded]);
        const { stdout } = await promisify(execFile)('ffprobe', ['-v', 'error', '-show_streams',
          '-show_format', '-of', 'json', encoded], { timeout: 15000 });
        const metadata = JSON.parse(stdout);
        const video = metadata.streams.find(stream => stream.codec_type === 'video');
        const audio = metadata.streams.find(stream => stream.codec_type === 'audio');
        const size = dimensions(project.export);
        const duration = Number(metadata.format.duration);
        if (!metadata.format.format_name.split(',').includes('mp4') ||
          video?.codec_name !== 'h264' || video.width !== size.width || video.height !== size.height
          || video.avg_frame_rate !== '30/1' || (project.audio.length && audio?.codec_name !== 'aac')
          || !Number.isFinite(duration) || Math.abs(duration - expected) > .6) {
          throw new Error(`FFprobe lehnt den Export ab. Erwartet ${expected.toFixed(3)} s, gemessen ${duration} s; ${video?.codec_name} ${video?.avg_frame_rate}, ${audio?.codec_name ?? 'ohne Ton'}.`);
        }
        let peakDb = null;
        if (audio) {
          const { stderr } = await promisify(execFile)('ffmpeg', ['-nostdin', '-hide_banner', '-i', encoded,
            '-map', '0:a:0', '-af', 'volumedetect', '-f', 'null', '-'], { timeout: 45000 });
          const peak = /max_volume: (-?[0-9.]+) dB/.exec(stderr);
          if (peak) peakDb = Number(peak[1]);
        }
        await copyFile(encoded, destination, constants.COPYFILE_EXCL);
        console.log(JSON.stringify({ state: 'completed', format: finalFormat, file: destination,
          quality: { width: size.width, height: size.height, duration, fps: 30, video: 'h264',
            audio: audio?.codec_name ?? null, peakDb, clippingRisk: peakDb !== null && peakDb >= -.1 } }));
      } finally {
        await rm(temporary, { recursive: true, force: true });
      }
    } else {
      await copyFile(source, destination, constants.COPYFILE_EXCL);
      console.log(JSON.stringify({ state: 'completed', format: finalFormat, file: destination }));
    }
  } finally {
    try { await browser?.close(); } finally {
      await new Promise(resolve => server.close(resolve));
    }
  }
}
