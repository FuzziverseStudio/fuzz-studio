const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright');

test('Produktionsformat, Auflösung und Bildposition', async () => {
  const { broadcast, dimensions, position, project, scene, timeline, validate } = await import('../studio/project.mjs');
  const expected = { 480: 854, 720: 1280, 1080: 1920 };
  for (const [resolution, long] of Object.entries(expected)) {
    const short = Number(resolution);
    assert.deepEqual(dimensions({ resolution: short, format: '9:16' }), { width: short, height: long });
    assert.deepEqual(dimensions({ resolution: short, format: '16:9' }), { width: long, height: short });
    assert.deepEqual(dimensions({ resolution: short, format: '1:1' }), { width: short, height: short });
  }
  assert.deepEqual(position(100, 50, 100, 100, 'contain'), [0, 25, 100, 50]);
  assert.deepEqual(position(100, 50, 100, 100, 'cover'), [-50, 0, 200, 100]);
  assert.deepEqual(position(100, 50, 100, 100, 'manual', .5, -.5, .5), [50, 12.5, 50, 25]);
  assert.equal(validate(broadcast()), 16);
  for (const fixture of ['fuzzbroadcast-demo', 'neural-fuzz-produktion']) {
    const input = JSON.parse(await readFile(join(__dirname, '../examples', fixture + '.json'), 'utf8'));
    assert.ok(validate(input) > 0);
  }
  assert.deepEqual(timeline([scene(), scene()]).map(item => [item.start, item.end]), [[0, 5], [5, 10]]);
  const data = project();
  assert.throws(() => validate({ ...data, version: 2 }), /version/);
  data.scenes[0].media = 'fehlend.png';
  assert.throws(() => validate(data, new Map()), /fehlt/);
  data.scenes[0].media = '../privat.png';
  assert.throws(() => validate(data), /lokalen Dateinamen/);
  data.scenes[0].media = null;
  data.scenes[0].texts.push({ start: 2, end: 1, position: 'top', text: 'Hallo' });
  assert.throws(() => validate(data), /Ende muss nach dem Start/);
});

test('Bridge 2, automatische Szenen und wiederverwendbare Rigs', async () => {
  const { prepareJob, writeJob } = await import('../studio/bridge.mjs');
  const { motionPose } = await import('../studio/motion.mjs');
  const { template, templates } = await import('../studio/templates.mjs');
  const { validate } = await import('../studio/project.mjs');
  for (const key of Object.keys(templates)) assert.ok(validate(template(key)) >= 1);
  const sequence = prepareJob({ version: 2, assets: { intro: 'intro.webp' },
    sequence: ['intro', 'hintergrund.mp4'], subtitles: [{ text: 'Über den Schnitt', start: 4, end: 6 }] });
  assert.equal(sequence.scenes[0].media, 'intro.webp');
  assert.equal(sequence.scenes[0].texts[0].end, 5);
  assert.equal(sequence.scenes[1].texts[0].start, 0);
  assert.throws(() => prepareJob({ version: 2, sequence: ['https://bild.example/a.png'] }), /Dateiname/);
  const rig = { profile: 'Nyx', x: .5, y: .5, size: .6, intensity: 1, parts: { head: 'kopf.png' } };
  const imported = prepareJob({ version: 2, characters: { nyx: rig }, scenes: [{ character: 'nyx' }, { character: 'nyx' }] });
  assert.deepEqual(prepareJob(writeJob(imported)), imported);
  assert.deepEqual(imported.scenes[1].rig, rig);
  assert.ok(motionPose(1, rig, { voice: .7 }).mouth > motionPose(1, rig, { voice: 0 }).mouth);
  assert.notEqual(motionPose(.2, rig, {}).head, motionPose(2, rig, {}).head);
  assert.equal(motionPose(2.6, rig, {}).blink, true);
});

test('Studio im Browser', async t => {
  const { project, scene } = await import('../studio/project.mjs');
  const temporary = await mkdtemp(join(tmpdir(), 'fuzz-studio-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  const files = (await require('node:fs/promises').readdir(join(__dirname, '../studio'))).filter(file => /[.](html|css|mjs|json)$/.test(file));
  const contents = new Map(await Promise.all(files.map(async file => [file, await readFile(join(__dirname, '../studio', file))])));
  const server = createServer((request, response) => {
    const file = request.url === '/studio/' ? 'index.html' : request.url.replace(/^\/studio\//, '');
    const contentsType = { html: 'text/html', css: 'text/css', mjs: 'text/javascript', json: 'application/json' }[file.split('.').at(-1)];
    if (!contents.has(file)) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'content-type': contentsType }).end(contents.get(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN });
  t.after(() => browser.close());

  const generate = (name, args) => {
    const path = join(temporary, name);
    execFileSync('ffmpeg', ['-v', 'error', ...args, path]);
    return path;
  };
  const still = generate('bild.png', ['-f', 'lavfi', '-i', 'color=red:s=120x60:d=1', '-frames:v', '1']);
  const overlay = generate('ebene.png', ['-f', 'lavfi', '-i', 'color=lime:s=60x60:d=1', '-frames:v', '1']);
  const clip = generate('clip.mp4', ['-f', 'lavfi', '-i', 'color=blue:s=120x60:d=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p']);
  const voice = generate('stimme.wav', ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=2']);
  const music = generate('musik.wav', ['-f', 'lavfi', '-i', 'sine=frequency=110:duration=4']);

  async function open(subtest, setup) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
    subtest.after(() => page.close());
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    subtest.after(() => assert.deepEqual(errors, []));
    if (setup) await page.addInitScript(setup);
    await page.goto(`http://127.0.0.1:${server.address().port}/studio/`);
    return page;
  }

  async function status(page, message) {
    await page.waitForFunction(text => document.querySelector('#status').textContent.includes(text), message, { timeout: 10000 });
  }

  async function upload(page, data) {
    await page.locator('#mode-bridge').click();
    await page.locator('#import').setInputFiles({
      name: 'auftrag.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
    });
  }

  async function download(page, expectedContainer, name) {
    const event = page.waitForEvent('download');
    await page.locator('#download').click();
    const file = await event;
    assert.equal(file.suggestedFilename(), 'Fuzz_Studio.' + expectedContainer);
    const path = join(temporary, name);
    await file.saveAs(path);
    const metadata = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', path]));
    assert.ok(metadata.format.format_name.split(',').includes(expectedContainer));
    return { path, metadata };
  }

  await t.test('Bild, Video, Ebenen, Texte, Übergang und zwei gemischte Audiospuren als MP4', async subtest => {
    const page = await open(subtest, () => {
      Object.defineProperty(navigator, 'canShare', { value: () => true });
      Object.defineProperty(navigator, 'share', { value: async ({ files }) => {
        if (!navigator.userActivation.isActive) throw new Error('Direkte Benutzergeste fehlt');
        window.sharedType = files[0].type;
      } });
    });
    const data = project();
    data.export = { resolution: 480, format: '1:1' };
    data.scenes = [
      { ...scene('bild.png'), duration: 1.3, texts: [{ text: 'Bild', start: 0, end: 1.3, position: 'top' }],
        layers: [{ media: 'ebene.png', x: .1, y: .1, width: .3, opacity: 1, start: 0, end: 1.3 }] },
      { ...scene('clip.mp4'), duration: 1.3, transition: { type: 'dissolve', duration: .3 },
        effects: { preset: 'cyber', intensity: .4, reactive: true } },
    ];
    data.audio = [{ media: 'musik.wav', role: 'music', start: 0, volume: .6 },
      { media: 'stimme.wav', role: 'voice', start: .7, volume: .9 } ];
    await upload(page, data);
    await status(page, 'Auftrag geladen');
    await page.locator('#export').click();
    await status(page, 'bild.png“ fehlt');
    await page.locator('#assets').setInputFiles([
      { name: 'bild.png', mimeType: 'image/png', buffer: await readFile(still) },
      { name: 'clip.mp4', mimeType: 'video/mp4', buffer: await readFile(clip) },
      { name: 'ebene.png', mimeType: 'image/png', buffer: await readFile(overlay) },
      { name: 'stimme.wav', mimeType: '', buffer: await readFile(voice) },
      { name: 'musik.wav', mimeType: 'application/octet-stream', buffer: await readFile(music) },
    ]);
    await status(page, '5 Medien ausgewählt');
    await page.locator('#mode-pro').click();
    assert.match(await page.locator('#audio').innerText(), /stimme.wav · 2,0 s/);
    await page.locator('#export').click();
    await status(page, 'Video fertig');
    const { path, metadata } = await download(page, 'mp4', 'studio.mp4');
    const video = metadata.streams.find(stream => stream.codec_type === 'video');
    const audio = metadata.streams.find(stream => stream.codec_type === 'audio');
    assert.equal(video.width, 480);
    assert.equal(video.height, 480);
    assert.ok(Number(video.nb_read_frames) >= 20);
    assert.ok(Number(metadata.format.duration) > 2.4 && Number(metadata.format.duration) < 3.1);
    assert.ok(audio);
    function pixel(seconds, x, y) {
      return execFileSync('ffmpeg', ['-v', 'error', '-ss', seconds, '-i', path,
        '-vf', `format=rgb24,crop=1:1:${x}:${y}`, '-frames:v', '1', '-f', 'rawvideo', '-']);
    }
    const [redA, , blueA] = pixel('0.7', 240, 240);
    const [redB, , blueB] = pixel('2.1', 240, 240);
    const [redL, greenL] = pixel('0.7', 55, 160);
    assert.ok(redA > blueA + 100);
    assert.ok(blueB > redB + 100);
    assert.ok(greenL > redL + 100);
    const wave = execFileSync('ffmpeg', ['-v', 'error', '-ss', '0.9', '-t', '0.5', '-i', path,
      '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-f', 's16le', '-']);
    for (const frequency of [110, 440]) {
      let real = 0;
      let imag = 0;
      for (let i = 0; i < wave.length / 2; i++) {
        const phase = i * 2 * Math.PI * frequency / 16000;
        const sample = wave.readInt16LE(i * 2) / 32768;
        real += sample * Math.cos(phase);
        imag += sample * Math.sin(phase);
      }
      assert.ok(Math.hypot(real, imag) / (wave.length / 2) > .01, `${frequency} Hz in exportiertem Ton`);
    }
    await page.locator('#share').click();
    await status(page, 'Teilen-Menü abgeschlossen');
    assert.equal(await page.evaluate(() => window.sharedType), 'video/mp4');
    await page.locator('#export').click();
    await status(page, 'Video fertig');
  });

  await t.test('iOS-nahe Dateiauswahl ohne Audio-MIME, Dauer, Play/Pause und Tonversatz im MP4', async subtest => {
    const page = await open(subtest);
    await page.locator('#mode-pro').click();
    const encodings = [
      ['MP3', 'libmp3lame', '', 'mp3'],
      ['WAV', 'pcm_s16le', 'application/octet-stream', 'wav'],
      ['M4A', 'aac', 'video/mp4', 'ipod'],
      ['AAC', 'aac', '', 'adts'],
    ];
    for (const [extension, codec, mimeType, format] of encodings) {
      const file = generate('probe.' + extension, ['-f', 'lavfi', '-i', 'sine=frequency=550:duration=2',
        '-c:a', codec, '-f', format]);
      await page.locator('#music').setInputFiles({ name: 'probe.' + extension, mimeType, buffer: await readFile(file) });
      await page.waitForFunction(ext => document.querySelector('#audioStatus').textContent.includes('probe.' + ext)
        && !document.querySelector('#music').disabled, extension);
      assert.match(await page.locator('#audioStatus').innerText(), /Tonspur hinzugefügt/);
      const entry = page.locator('#audio > .row').last();
      assert.match(await entry.innerText(), /2,0 s/);
      await entry.getByRole('button', { name: 'Abspielen' }).click();
      await entry.getByRole('button', { name: 'Pause' }).click();
      await entry.getByRole('button', { name: 'Abspielen' }).waitFor();
      if (extension !== 'AAC') await entry.getByRole('button', { name: 'Spur entfernen' }).click();
    }
    await page.locator('#voice').setInputFiles({ name: 'kaputt.wav', mimeType: '', buffer: Buffer.from('ungültig') });
    await status(page, 'konnte nicht als Audio geöffnet werden');
    assert.equal(await page.locator('#audio > .row').count(), 1);
    await page.locator('#audio').getByLabel('Start (Sek.)').fill('0.5');
    await page.locator('#audio').getByLabel('Start (Sek.)').press('Tab');
    await page.locator('#audio').getByLabel('Lautstärke', { exact: true }).fill('0.65');
    await page.locator('#scenes').getByLabel('Dauer (Sek.)', { exact: true }).fill('1.8');
    await page.locator('#scenes').getByLabel('Dauer (Sek.)', { exact: true }).press('Tab');
    await page.locator('#resolution').selectOption('480');
    await page.locator('#export').click();
    await status(page, 'Video fertig');
    const { path, metadata } = await download(page, 'mp4', 'audio-import.mp4');
    assert.ok(metadata.streams.some(stream => stream.codec_type === 'audio'));
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', path,
      '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-f', 's16le', '-']);
    function peak(from, to) {
      let result = 0;
      for (let i = from; i < to; i++) result = Math.max(result, Math.abs(pcm.readInt16LE(i * 2)));
      return result;
    }
    assert.ok(peak(0, 4000) < 70, 'Stille vor dem geplanten Audiostart');
    assert.ok(peak(12000, 16000) > 400, 'Audiosignal nach dem geplanten Start');
  });

  await t.test('720p im Hochformat und 1080p im Querformat als echte MP4', async subtest => {
    const page = await open(subtest);
    const data = project();
    data.scenes[0].duration = 1.2;
    data.scenes[0].effects = { preset: 'drift', intensity: .6, reactive: false };
    await upload(page, data);
    await status(page, 'Auftrag geladen');
    await page.locator('#mode-pro').click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    for (const [resolution, format, width, height] of [[720, '9:16', 720, 1280], [1080, '16:9', 1920, 1080]]) {
      await page.locator('#resolution').selectOption(String(resolution));
      await page.locator('#format').selectOption(format);
      await page.locator('#export').click();
      await status(page, 'Video fertig');
      const { metadata } = await download(page, 'mp4', 'studio-' + resolution + '.mp4');
      const video = metadata.streams[0];
      assert.deepEqual([video.width, video.height], [width, height]);
      assert.ok(Number(video.nb_read_frames) > 4);
    }
  });

  await t.test('Quick Studio, lokaler Version-2-Auftrag und Ergebnis der Warteschlange', async subtest => {
    const page = await open(subtest);
    assert.ok(await page.locator('#quickPanel').isVisible());
    assert.equal(await page.locator('#resolution').isVisible(), false);
    await page.locator('#quickTemplate').selectOption('reel');
    await page.locator('#quickUse').click();
    await status(page, 'Instagram Reel geladen');
    page.once('dialog', dialog => dialog.accept());
    await upload(page, {
      version: 2, export: { resolution: 480, format: '1:1' },
      scenes: [{ duration: 1.1, character: 'test' }],
      characters: { test: { profile: 'Fuzzy', parts: { head: 'head.png', eyes: 'eyes.png' }, x: .5, y: .5, size: .6, intensity: 1 } },
      subtitles: [{ text: 'Rig-Test', start: 0, end: 1.1 }],
    });
    await status(page, 'Auftrag geladen');
    await page.locator('#enqueue').click();
    await page.locator('#runNext').click();
    await page.waitForFunction(() => document.querySelector('#queue').textContent.includes('head.png“ fehlt'));
    await page.locator('#assets').setInputFiles([
      { name: 'head.png', mimeType: 'image/png', buffer: await readFile(still) },
      { name: 'eyes.png', mimeType: 'image/png', buffer: await readFile(overlay) },
    ]);
    await status(page, '2 Medien ausgewählt');
    await page.locator('#runNext').click();
    await status(page, 'Video fertig');
    const link = page.getByRole('link', { name: 'Ergebnis herunterladen' });
    await link.waitFor();
    assert.match(await link.getAttribute('download'), /Auftrag 1[.]mp4/);
    const { metadata } = await download(page, 'mp4', 'queue.mp4');
    assert.ok(Number(metadata.streams[0].nb_read_frames) > 4);
  });

  await t.test('Profiwerkzeuge: Sound-WAV, Kamera-Cue und gespeichertes Stimmprofil', async subtest => {
    const page = await open(subtest);
    await page.locator('#mode-pro').click();
    await page.getByText('Ducking, Limiter und Soundbibliothek', { exact: true }).click();
    await page.locator('#soundSelect').selectOption('energy');
    await page.locator('#soundAdd').click();
    await status(page, 'hinzugefügt');
    assert.match(await page.locator('#audio').innerText(), /fuzz-energy.wav/);
    const saved = page.waitForEvent('download');
    await page.locator('#soundSave').click();
    const wav = await readFile(await (await saved).path());
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    const card = page.locator('#scenes article').first();
    await card.getByText('Texte, Ebenen und Effekte', { exact: true }).click();
    await card.getByText('Kamera und zeitgesteuerte Effekte', { exact: true }).click();
    await card.getByRole('button', { name: 'Kamerabewegung hinzufügen' }).click();
    assert.equal(await card.getByLabel('Kamera', { exact: true }).inputValue(), 'punch');
    await page.getByText('FuzzVoice · lokale Sprachprobe', { exact: true }).click();
    await page.locator('#voiceProfile').selectOption('Lord Fuzzy');
    await page.locator('#voiceRate').fill('0.8');
    await page.locator('#voiceSave').click();
    await status(page, 'auf diesem Gerät gespeichert');
    await page.reload();
    await page.locator('#mode-pro').click();
    await page.getByText('FuzzVoice · lokale Sprachprobe', { exact: true }).click();
    await page.locator('#voiceProfile').selectOption('Lord Fuzzy');
    assert.equal(await page.locator('#voiceRate').inputValue(), '0.8');
  });

  await t.test('FuzzVision im Browser mit Analyse und eigenen Lyrics', async subtest => {
    const page = await open(subtest);
    await page.locator('#mode-bridge').click();
    await page.locator('#assets').setInputFiles([
      { name: 'music.wav', mimeType: 'audio/wav', buffer: await readFile(music) },
    ]);
    await status(page, 'Medien ausgewählt');
    await page.getByText('FuzzVision · Musikvideo planen', { exact: true }).click();
    await page.locator('#visionAnalysis').setInputFiles({ name: 'analyse.json', mimeType:'application/json',
      buffer: Buffer.from(JSON.stringify({version:1,duration:4,beats:[.3,.8,1.3,1.8]})) });
    await page.locator('#visionMedia').selectOption('music.wav');
    await page.locator('#visionCaptions').setInputFiles({ name: 'text.srt', mimeType:'text/plain',
      buffer: Buffer.from('1\n00:00:00,350 --> 00:00:01,700\nEigene Lyrics\n') });
    await page.locator('#visionDuration').fill('2');
    await page.locator('#visionStyle').selectOption('waveform');
    await page.locator('#visionPlan').click();
    await page.waitForFunction(() => document.querySelector('#visionStatus').textContent.includes('1 Szenen geplant'));
    await page.locator('#preview').click();
    await status(page, 'Vorschau beendet');
  });

  await t.test('Quick Studio plant direkt aus Musik, stellt frei und findet lokale Katalogeinträge', async subtest => {
    const page=await open(subtest);
    await page.locator('#quickAudio').setInputFiles({name:'musik.wav',mimeType:'audio/wav',buffer:await readFile(music)});
    await status(page,'Tonspur hinzugefügt');
    await page.locator('#quickMusicPlan').click();
    await status(page,'s geplant');
    await page.locator('#preview').click();
    await status(page,'Vorschau beendet');
    const portrait=generate('cutout-qa.png',['-f','lavfi','-i','color=green:s=64x64:d=1,drawbox=x=16:y=16:w=32:h=32:color=red:t=fill',
      '-frames:v','1']);
    await page.getByText('Bild freistellen',{exact:true}).click();
    await page.locator('#cutoutFile').setInputFiles(portrait);
    await page.locator('#cutoutRun').click();
    await page.waitForFunction(()=>document.querySelector('#cutoutStatus').textContent.includes('PNG bereit'));
    const pending=page.waitForEvent('download');
    await page.locator('#cutoutSave').click();
    const download=await pending;
    assert.equal(download.suggestedFilename(),'cutout-qa-freigestellt.png');
    assert.equal(await page.locator('#cutoutPreview').evaluate(async image=>{
      await image.decode();
      const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;
      const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
      return ctx.getImageData(0,0,1,1).data[3]===0&&ctx.getImageData(32,32,1,1).data[3]===255;
    }),true);
    await page.getByText('Freie Bilder und Materialien finden',{exact:true}).click();
    await page.locator('#libraryProvider').selectOption('ambient');
    await page.locator('#libraryQuery').fill('wood');
    await page.locator('#librarySearch').click();
    await page.locator('#libraryResults article').first().waitFor();
    assert.match(await page.locator('#libraryResults a').first().getAttribute('href'),/^https:\/\/ambientcg[.]com\/a\//);
  });

  await t.test('Nachrichtenstudio und Editor, WebM-Rückfall sowie Stoppen', async subtest => {
    const page = await open(subtest, () => {
      const Native = MediaRecorder;
      window.MediaRecorder = class extends Native {
        start() {
          if (this.mimeType.startsWith('video/mp4')) throw new DOMException('Test', 'NotSupportedError');
          super.start();
        }
      };
    });
    await page.locator('#mode-pro').click();
    await page.locator('#broadcast').click();
    await status(page, 'Nachrichtenstudio geladen');
    assert.equal(await page.locator('#scenes article').count(), 3);
    const card = page.locator('#scenes article').nth(1);
    await card.getByText('Texte, Ebenen und Effekte', { exact: true }).click();
    await card.getByLabel('Text', { exact: true }).first().fill('Testschlagzeile');
    await card.getByLabel('Bildanpassung').selectOption('manual');
    assert.ok(await card.locator('[data-manual]').isVisible());
    await card.getByLabel('Dauer (Sek.)', { exact: true }).fill('2');
    await card.getByLabel('Dauer (Sek.)', { exact: true }).press('Tab');
    await page.locator('#resolution').selectOption('480');
    await page.locator('#format').selectOption('16:9');
    await page.locator('#mode-bridge').click();
    const exportJson = page.waitForEvent('download');
    await page.locator('#save').click();
    const jsonFile = await exportJson;
    const saved = JSON.parse(await readFile(await jsonFile.path(), 'utf8'));
    assert.equal(saved.scenes[1].texts[0].text, 'Testschlagzeile');
    assert.equal(saved.scenes[1].texts[0].end, 2);
    assert.equal(saved.satire, true);
    assert.equal(saved.version, 2);
    await page.locator('#export').click();
    await page.waitForFunction(() => document.querySelector('#progress').value > .07);
    await page.locator('#stop').click();
    await status(page, 'Teilvideo fertig · WEBM');
    const { metadata } = await download(page, 'webm', 'teil.webm');
    const video = metadata.streams.find(stream => stream.codec_type === 'video');
    assert.equal(video.width, 854);
    assert.equal(video.height, 480);
    assert.ok(Number(video.nb_read_frames) > 2);
  });
});
