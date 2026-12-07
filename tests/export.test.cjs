const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { chromium, webkit } = require('playwright');

function testAudio() {
  const sampleRate = 16000;
  const samples = sampleRate * 2;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let index = 0; index < samples; index++) {
    wav.writeInt16LE(Math.round(4000 * Math.sin(index * 2 * Math.PI * 440 / sampleRate)), 44 + 2 * index);
  }
  return wav;
}

test('Browserprüfungen für den lokalen Export', async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'fuzz-export-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  const html = await readFile(join(__dirname, '../index.html'));
  const server = createServer((request, response) => {
    response.setHeader('content-type', 'text/html; charset=utf-8');
    response.end(html);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const engine = process.env.BROWSER_ENGINE === 'webkit' ? webkit : chromium;
  const browser = await engine.launch({ executablePath: process.env.BROWSER_BIN });
  t.after(() => browser.close());

  async function open(subtest, setup) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
    subtest.after(() => page.close());
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    subtest.after(() => assert.deepEqual(errors, []));
    if (setup) await page.addInitScript(setup);
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.locator('#job').fill(JSON.stringify({ duration: 1.2, width: 241, height: 321, particles: true }));
    return page;
  }

  async function waitForStatus(page, value) {
    await page.waitForFunction(text => document.querySelector('#status').textContent.includes(text), value);
  }

  async function inspect(page, expectedContainer, withAudio) {
    const downloadEvent = page.waitForEvent('download');
    await page.locator('#download').click();
    const download = await downloadEvent;
    const filename = download.suggestedFilename();
    assert.match(filename, new RegExp(`^Fuzz_Studio[.]${expectedContainer}$`));
    const path = join(temporary, filename);
    await download.saveAs(path);
    const metadata = JSON.parse(execFileSync('ffprobe', [
      '-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', path,
    ], { encoding: 'utf8' }));
    assert.ok(metadata.format.format_name.split(',').includes(expectedContainer));
    const video = metadata.streams.find(stream => stream.codec_type === 'video');
    assert.equal(video.width, 240);
    assert.equal(video.height, 320);
    assert.ok(Number(video.nb_read_frames) > 2);
    assert.equal(metadata.streams.some(stream => stream.codec_type === 'audio'), withAudio);
    if (withAudio) {
      const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', path, '-map', '0:a:0', '-f', 's16le', '-']);
      assert.ok(pcm.some(byte => byte !== 0), 'Die Aufnahme enthält hörbare Audiodaten');
    }
    subtestCodecReport(video, metadata);
  }

  function subtestCodecReport(video, metadata) {
    t.diagnostic(metadata.streams.map(stream => stream.codec_name).join(' + ') + ` bei ${video.width} × ${video.height}`);
  }

  await t.test('MP4 mit Audio, erneuter Export und Teilen', async subtest => {
    const page = await open(subtest, () => {
      Object.defineProperty(navigator, 'canShare', { value: data => data.files[0] instanceof File });
      Object.defineProperty(navigator, 'share', { value: async data => {
        if (!navigator.userActivation.isActive) throw new Error('Fehlende Benutzergeste');
        window.sharedFile = { name: data.files[0].name, type: data.files[0].type };
      } });
    });
    await page.locator('#sound').setInputFiles({ name: 'ton.wav', mimeType: 'audio/wav', buffer: testAudio() });
    await page.locator('#render').click();
    await waitForStatus(page, 'Export fertig');
    await page.waitForFunction(() => document.querySelector('#output').readyState >= 2);
    await inspect(page, 'mp4', true);
    await page.locator('#share').click();
    await waitForStatus(page, 'Teilen-Menü abgeschlossen');
    assert.deepEqual(await page.evaluate(() => window.sharedFile), { name: 'Fuzz_Studio.mp4', type: 'video/mp4' });
    await page.locator('#render').click();
    await waitForStatus(page, 'Export fertig');
    await inspect(page, 'mp4', true);
    await page.locator('#clearSound').click();
    await page.locator('#render').click();
    await waitForStatus(page, 'Export fertig');
    await inspect(page, 'mp4', false);
  });

  if (engine === chromium) {
    await t.test('WebM nach synchroner MP4-Ablehnung und Download bei fehlender Freigabe', async subtest => {
      const page = await open(subtest, () => {
        const NativeRecorder = MediaRecorder;
        window.MediaRecorder = class extends NativeRecorder {
          start() {
            if (this.mimeType.startsWith('video/mp4')) throw new DOMException('Test', 'NotSupportedError');
            super.start();
          }
        };
        Object.defineProperty(navigator, 'canShare', { value: () => false });
      });
      await page.locator('#job').fill(JSON.stringify({ duration: 4, width: 241, height: 321, particles: true }));
      await page.locator('#render').click();
      await waitForStatus(page, 'Export 0.5');
      await page.locator('#stop').click();
      await waitForStatus(page, 'Teilvideo ist fertig');
      await page.locator('#share').click();
      await waitForStatus(page, 'Video herunterladen');
      await inspect(page, 'webm', false);
      const oldDownload = await page.locator('#download').getAttribute('href');
      await page.evaluate(() => {
        const Recorder = MediaRecorder;
        window.MediaRecorder = class extends Recorder {
          start() {
            super.start();
            queueMicrotask(() => this.dispatchEvent(new Event('error')));
          }
        };
      });
      await page.locator('#render').click();
      await waitForStatus(page, 'Aufnahme fehlgeschlagen');
      assert.equal(await page.locator('#download').getAttribute('href'), oldDownload);
      assert.equal(await page.locator('#render').isEnabled(), true);
    });
  }

  await t.test('Dateiimport, JSON-Validierung, Vorschau und fehlende Canvas-Aufnahme', async subtest => {
    const page = await open(subtest);
    await page.locator('#pic').setInputFiles({
      name: 'bild.png',
      mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0+8AAAAASUVORK5CYII=', 'base64'),
    });
    await waitForStatus(page, 'Bild geladen');
    await page.locator('#jobfile').setInputFiles({
      name: 'auftrag.json', mimeType: 'application/json',
      buffer: Buffer.from('{"duration":4,"width":241,"height":321,"headline":"Test"}'),
    });
    await waitForStatus(page, 'Auftrag geladen');
    assert.equal(await page.locator('#cv').getAttribute('width'), '241');
    await page.locator('#preview').click();
    await waitForStatus(page, 'Vorschau ');
    await page.locator('#stop').click();
    await waitForStatus(page, 'Vorschau gestoppt');
    await page.locator('#job').fill('[');
    await page.locator('#apply').click();
    await waitForStatus(page, 'ungültiges JSON');
    await page.locator('#job').fill('{"duration":1}');
    await page.evaluate(() => { HTMLCanvasElement.prototype.captureStream = undefined; });
    await page.locator('#render').click();
    await waitForStatus(page, 'keine Canvas-Aufnahme');
    assert.equal(await page.locator('#render').isEnabled(), true);
  });
});
