import { broadcast, dimensions, mediaKind, project, scene, validate } from './project.mjs';
import { loadMedia, renderer } from './render.mjs';
import { prepareAudio } from './audio.mjs';
import { capture } from './record.mjs';
import { audioDuration, audioPreview, inspectAudio } from './audio-file.mjs';

const $ = id => document.getElementById(id);
const canvas = $('canvas');
const assets = new Map();
let model = project();
let run;
let result;
let sharing = false;
let projectLoad = 0;
let loadingAudio = false;
const previewButtons = new Map();
const audition = audioPreview(() => {
  for (const [item, control] of previewButtons) {
    control.textContent = audition.playing(item) ? 'Pause' : 'Abspielen';
  }
});
const status = message => { $('status').textContent = message; };
function localStatus(id, message) {
  $(id).hidden = false;
  $(id).textContent = message;
  status(message);
}

function bind(input, value, update) {
  if (input.type === 'checkbox') input.checked = value;
  else input.value = value;
  input.addEventListener('change', () => {
    const next = input.type === 'checkbox' ? input.checked :
      ['number', 'range'].includes(input.type) ? input.valueAsNumber : input.value;
    update(next);
  });
}

function button(label, action) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.onclick = action;
  return element;
}

function field(title, type, value, update, range = {}) {
  const label = document.createElement('label');
  label.textContent = title;
  const input = document.createElement(Array.isArray(type) ? 'select' : 'input');
  if (Array.isArray(type)) for (const [value, name] of type) input.add(new Option(name, value));
  else input.type = type;
  Object.assign(input, range);
  bind(input, value, update);
  label.append(input);
  return label;
}

function row(container, ...elements) {
  const element = document.createElement('div');
  element.className = 'row';
  element.append(...elements);
  container.append(element);
}

function changeArray(list, index, refresh) {
  list.splice(index, 1);
  refresh();
}

async function fileList(input, accept, report = status) {
  const files = [...input.files];
  input.value = '';
  try {
    await accept(files);
  } catch (error) {
    report(error.message);
  }
}

function collectFiles(files) {
  const pending = new Map();
  for (const file of files) {
    if (!mediaKind(file)) throw new Error(`„${file.name}“ ist kein unterstützter Medientyp. Für Audio kannst du MP3, WAV, M4A oder AAC wählen.`);
    const old = assets.get(file.name) || pending.get(file.name);
    if (old && (old.size !== file.size || old.lastModified !== file.lastModified || old.type !== file.type)) {
      throw new Error(`Der Dateiname „${file.name}“ ist bereits belegt. Benenne die zweite Datei in der Dateien-App um.`);
    }
    pending.set(file.name, old || file);
  }
  return pending;
}

function register(files) {
  for (const [name, file] of collectFiles(files)) assets.set(name, file);
}

async function registerAudioFiles(files, role, report) {
  if (!files.length || loadingAudio || run) return;
  if (role && model.audio.length >= 8) throw new Error('Ein Projekt kann maximal acht Audiospuren enthalten.');
  if (role && mediaKind(files[0]) !== 'audio') throw new Error('Wähle eine Audiodatei im Format MP3, WAV, M4A oder AAC.');
  const pending = collectFiles(files);
  const target = model;
  loadingAudio = true;
  controls();
  report('Dateien werden geprüft …');
  try {
    for (const file of pending.values()) if (mediaKind(file) === 'audio') await inspectAudio(file);
    if (model !== target) {
      report('Das Projekt wurde gewechselt. Wähle die Medien erneut aus.');
      return;
    }
    for (const [name, file] of pending) assets.set(name, file);
    if (role) {
      model.audio.push({ media: files[0].name, role, start: 0, volume: role === 'music' ? .55 : 1 });
      report(`„${files[0].name}“ wurde als Tonspur hinzugefügt.`);
    } else {
      report(`${files.length} Medien ausgewählt.`);
    }
    renderEditor();
  } finally {
    loadingAudio = false;
    controls();
  }
}

function renderEditor() {
  $('resolution').value = model.export.resolution;
  $('format').value = model.export.format;
  const cards = $('scenes');
  const opened = new Set([...cards.querySelectorAll('details')].map((item, index) => item.open ? index : -1));
  cards.replaceChildren();
  model.scenes.forEach((value, index) => {
    const card = $('sceneCard').content.cloneNode(true);
    const article = card.querySelector('article');
    const part = name => article.querySelector(`[data-${name}]`);
    const update = (key, next) => { value[key] = next; };
    card.querySelector('details').open = opened.has(index);
    part('title').textContent = `${index + 1}. ${value.media || 'Leere Szene'}`;
    part('up').disabled = index === 0;
    part('up').onclick = () => {
      [model.scenes[index - 1], model.scenes[index]] = [model.scenes[index], model.scenes[index - 1]];
      renderEditor();
    };
    part('remove').disabled = model.scenes.length === 1;
    part('remove').onclick = () => changeArray(model.scenes, index, renderEditor);
    part('media').onchange = event => fileList(event.target, ([file]) => {
      if (!file) return;
      register([file]);
      value.media = file.name;
      renderEditor();
    });
    bind(part('duration'), value.duration, next => {
      if (!Number.isFinite(next) || next < 1 || next > 60) {
        part('duration').value = value.duration;
        status('Eine Szene muss zwischen 1 und 60 Sekunden dauern.');
        return;
      }
      value.transition.duration = Math.min(value.transition.duration, next / 2);
      for (const item of [...value.texts, ...value.layers]) {
        if (item.end === value.duration || item.end > next) item.end = next;
        item.start = Math.min(item.start, item.end - .1);
      }
      value.duration = next;
      renderEditor();
    });
    bind(part('fit'), value.fit, next => {
      update('fit', next);
      part('manual').hidden = next !== 'manual';
    });
    part('manual').hidden = value.fit !== 'manual';
    for (const key of ['x', 'y', 'scale']) bind(part(key), value[key], next => update(key, next));
    bind(part('transition'), value.transition.type, next => { value.transition.type = next; });
    part('fade').max = Math.min(3, value.duration / 2);
    bind(part('fade'), value.transition.duration, next => { value.transition.duration = next; });
    for (const key of ['preset', 'intensity', 'reactive']) bind(part(key), value.effects[key], next => { value.effects[key] = next; });
    const time = { min: 0, max: value.duration, step: '.1' };
    const placement = [['top', 'Oben'], ['middle', 'Mitte'], ['bottom', 'Unten'], ['ticker', 'Laufticker']];
    value.texts.forEach((text, i) => row(part('texts'),
      field('Text', 'text', text.text, next => { text.text = next; }, { maxLength: 180 }),
      field('Position', placement, text.position, next => { text.position = next; }),
      field('Start', 'number', text.start, next => { text.start = next; }, time),
      field('Ende', 'number', text.end, next => { text.end = next; }, time),
      button('Text entfernen', () => changeArray(value.texts, i, renderEditor))));
    part('add-text').disabled = value.texts.length >= 12;
    part('add-text').onclick = () => {
      value.texts.push({ text: 'Neuer Text', position: 'bottom', start: 0, end: value.duration });
      renderEditor();
    };
    value.layers.forEach((layer, i) => {
      const label = document.createElement('span');
      label.textContent = layer.media;
      const percent = { min: 0, max: 1, step: '.05' };
      row(part('layers'), label,
        field('Links / rechts', 'range', layer.x, next => { layer.x = next; }, percent),
        field('Oben / unten', 'range', layer.y, next => { layer.y = next; }, percent),
        field('Größe', 'range', layer.width, next => { layer.width = next; }, { ...percent, min: .05, max: .9 }),
        field('Deckkraft', 'range', layer.opacity, next => { layer.opacity = next; }, percent),
        field('Start', 'number', layer.start, next => { layer.start = next; }, time),
        field('Ende', 'number', layer.end, next => { layer.end = next; }, time),
        button('Ebene entfernen', () => changeArray(value.layers, i, renderEditor)));
    });
    part('add-layer').disabled = value.layers.length >= 6;
    part('add-layer').onchange = event => fileList(event.target, ([file]) => {
      if (!file) return;
      register([file]);
      value.layers.push({ media: file.name, x: .85, y: .12, width: .3, opacity: 1, start: 0, end: value.duration });
      renderEditor();
    });
    cards.append(card);
  });
  const audio = $('audio');
  audio.replaceChildren();
  previewButtons.clear();
  for (const [index, item] of model.audio.entries()) {
    const label = document.createElement('span');
    const file = assets.get(item.media);
    const duration = audioDuration(file);
    const time = new Intl.NumberFormat('de', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(duration || 0);
    label.textContent = `${item.role === 'music' ? 'Musik' : 'Stimme'} · ${item.media} · ${duration ? time + ' s' : 'Datei fehlt'}`;
    const play = button(audition.playing(item) ? 'Pause' : 'Abspielen', async () => {
      if (run || !file) return;
      play.disabled = true;
      try {
        await audition.toggle(item, file);
      } catch (error) {
        localStatus('audioStatus', error.message);
      } finally {
        play.disabled = false;
      }
    });
    play.disabled = !file;
    previewButtons.set(item, play);
    const volume = field('Lautstärke', 'range', item.volume, next => {
      item.volume = next;
      audition.volume(item);
    }, { min: 0, max: 1, step: '.05' });
    volume.querySelector('input').oninput = event => {
      item.volume = event.target.valueAsNumber;
      audition.volume(item);
    };
    row(audio, label, play,
      field('Start (Sek.)', 'number', item.start, next => { item.start = next; }, { min: 0, max: 179, step: '.1' }),
      volume, button('Spur entfernen', () => {
        audition.reset(item);
        changeArray(model.audio, index, renderEditor);
      }));
  }
}

$('editor').onsubmit = event => event.preventDefault();
bind($('resolution'), model.export.resolution, value => { model.export.resolution = Number(value); });
bind($('format'), model.export.format, value => { model.export.format = value; });
$('addScene').onclick = () => {
  if (model.scenes.length >= 24) return status('Ein Projekt kann maximal 24 Szenen enthalten.');
  model.scenes.push(scene());
  renderEditor();
};
$('addMedia').onchange = event => fileList(event.target, files => {
  if (!files.length) return;
  const initial = model.scenes.length === 1 && JSON.stringify(model.scenes[0]) === JSON.stringify(scene());
  if (files.length + model.scenes.length - Number(initial) > 24) throw new Error('Ein Projekt kann maximal 24 Szenen enthalten.');
  register(files);
  if (initial) model.scenes = [];
  model.scenes.push(...files.map(file => scene(file.name)));
  renderEditor();
});
for (const role of ['music', 'voice']) {
  const report = message => localStatus('audioStatus', message);
  $(role).onchange = event => fileList(event.target, files => registerAudioFiles(files, role, report), report);
}
$('assets').onchange = event => {
  const report = message => localStatus('assetStatus', message);
  return fileList(event.target, files => registerAudioFiles(files, null, report), report);
};
$('broadcast').onclick = () => {
  if (JSON.stringify(model) !== JSON.stringify(project()) &&
    !window.confirm('Das aktuelle Projekt durch das Nachrichtenstudio ersetzen?')) return;
  ++projectLoad;
  audition.reset();
  model = broadcast();
  renderEditor();
  status('Nachrichtenstudio geladen. Bearbeite die Schlagzeile in Szene 2.');
};
$('import').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const sequence = ++projectLoad;
  try {
    if (file.size > 256 * 1024) throw new Error('Die JSON-Datei darf höchstens 256 KB groß sein.');
    let data;
    try { data = JSON.parse(await file.text()); }
    catch { throw new Error('Die Datei enthält kein gültiges JSON.'); }
    if (sequence !== projectLoad || run) return;
    validate(data);
    if (JSON.stringify(model) !== JSON.stringify(project()) &&
      !window.confirm('Das aktuelle Projekt durch den importierten Auftrag ersetzen?')) return;
    audition.reset();
    model = data;
    renderEditor();
    status('Auftrag geladen. Wähle die zugehörigen Medien aus und starte die Vorschau.');
  } catch (error) {
    if (sequence === projectLoad) status(error.message);
  }
};
$('save').onclick = () => {
  try {
    validate(model);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(model, null, 2)], { type: 'application/json' }));
    link.download = 'fuzz-produktion.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  } catch (error) {
    status(error.message);
  }
};

function controls() {
  $('editor').inert = Boolean(run);
  for (const id of ['format', 'resolution']) $(id).disabled = Boolean(run);
  for (const id of ['preview', 'export', 'music', 'voice', 'assets']) $(id).disabled = Boolean(run) || loadingAudio;
  $('stop').disabled = !run || run.finishing;
  $('share').disabled = sharing;
}

function cleanup(session, message) {
  if (run !== session) return;
  run = null;
  session.abort.abort();
  cancelAnimationFrame(session.frame);
  for (const callback of session.resources.reverse()) {
    try { callback(); } catch (error) { console.warn(error); }
  }
  controls();
  status(message);
}

function display(file) {
  const url = URL.createObjectURL(file);
  const old = result;
  result = { file, url };
  $('download').href = url;
  $('download').download = file.name;
  $('output').src = url;
  $('result').hidden = false;
  if (old) URL.revokeObjectURL(old.url);
}

async function end(session, partial = false) {
  if (run !== session || session.finishing) return;
  if (!session.record) {
    cleanup(session, partial ? 'Gestoppt.' : 'Vorschau beendet.');
    return;
  }
  session.finishing = true;
  cancelAnimationFrame(session.frame);
  controls();
  status('Video wird fertiggestellt …');
  const timer = setTimeout(() => cleanup(session, 'Der Browser hat die Aufnahme nicht abgeschlossen. Versuche es mit 480p.'), 15000);
  session.resources.push(() => clearTimeout(timer));
  try {
    session.visual.close();
    session.audio?.pause();
    const file = await session.record.finish();
    if (run !== session || !file) return;
    display(file);
    cleanup(session, `${partial ? 'Teilvideo' : 'Video'} fertig · ${file.type.split('/')[1].toUpperCase()} · ${canvas.width} × ${canvas.height}`);
  } catch (error) {
    cleanup(session, `Export fehlgeschlagen. ${error.message}`);
  }
}

async function start(exporting) {
  if (run || loadingAudio) return;
  audition.pause();
  const session = { exporting, abort: new AbortController(), resources: [] };
  const dispose = callback => session.resources.push(callback);
  const fail = message => cleanup(session, message);
  run = session;
  controls();
  $('progress').value = 0;
  try {
    const duration = validate(model, assets);
    const signal = session.abort.signal;
    if (exporting && document.hidden) throw new Error('Öffne das Studio im Vordergrund und starte erneut.');
    if (exporting && (typeof canvas.captureStream !== 'function' || typeof MediaRecorder !== 'function')) {
      throw new Error('Dieser Browser kann keine Videos aufnehmen. Öffne das Studio direkt in aktuellem Safari.');
    }
    $('output').pause();
    status('Medien werden vorbereitet …');
    const timer = setTimeout(() => fail('Die Medien konnten nicht rechtzeitig vorbereitet werden. Versuche kleinere Dateien.'), 45000);
    dispose(() => clearTimeout(timer));
    const [audio, loaded] = await Promise.all([
      prepareAudio(model, assets, dispose, signal, exporting),
      loadMedia(model, assets, dispose, signal),
    ]);
    if (run !== session) return;
    clearTimeout(timer);
    session.audio = audio;
    const size = dimensions(model.export);
    canvas.width = size.width;
    canvas.height = size.height;
    session.visual = renderer(canvas, model, loaded, name => fail(`Der Clip „${name}“ konnte nicht abgespielt werden.`));
    dispose(() => session.visual.close());
    session.visual.draw(0, undefined, false);
    if (exporting) session.record = capture(canvas, audio?.track, model.export.resolution, dispose, fail);
    audio?.start();
    const started = performance.now();
    let last = -Infinity;
    function frame() {
      if (run !== session || session.finishing) return;
      try {
        const elapsed = Math.min(duration, audio ? audio.time() : (performance.now() - started) / 1000);
        const wallTime = (performance.now() - started) / 1000;
        if (wallTime > duration + 5) throw new Error('Die Audiowiedergabe ist stehen geblieben.');
        session.visual.draw(elapsed, audio?.sample(elapsed));
        if (elapsed - last >= .25 || elapsed >= duration) {
          $('progress').value = elapsed / duration;
          status(`${exporting ? 'Export' : 'Vorschau'} ${elapsed.toFixed(1)} / ${duration.toFixed(1)} s`);
          last = elapsed;
        }
        if (elapsed >= duration) void end(session);
        else session.frame = requestAnimationFrame(frame);
      } catch (error) {
        fail(`Darstellung unterbrochen. ${error.message}`);
      }
    }
    frame();
  } catch (error) {
    fail(error.message);
  }
}

$('preview').onclick = () => { void start(false); };
$('export').onclick = () => { void start(true); };
$('stop').onclick = () => { if (run) void end(run, true); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audition.pause();
  if (document.hidden && run?.exporting && !run.finishing) cleanup(run,
    'Export unterbrochen. Lass das Studio im Vordergrund und starte erneut.');
});
$('share').onclick = async () => {
  if (!result || sharing) return;
  const data = { files: [result.file] };
  try {
    if (!navigator.share || (navigator.canShare && !navigator.canShare(data))) {
      status('Teilen ist hier nicht verfügbar. Tippe auf „Video herunterladen“.');
      return;
    }
    sharing = true;
    controls();
    await navigator.share(data);
    status('Teilen-Menü abgeschlossen.');
  } catch (error) {
    status(error.name === 'AbortError' ? 'Teilen abgebrochen.' : 'Teilen nicht möglich. Tippe auf „Video herunterladen“.');
  } finally {
    sharing = false;
    controls();
  }
};
$('output').onerror = () => status('Der Browser kann dieses Video nicht abspielen. Die Datei bleibt zum Download verfügbar.');
renderEditor();
controls();
