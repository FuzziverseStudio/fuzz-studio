import { makeCutout } from './cutout.mjs';
import { findAmbient, findCommons, readCommons } from './asset-catalog.mjs';
import { quickPulse } from './quick-music.mjs';
import { readCaptions, writeCaptions } from './captions.mjs';
import { makeMusicJob } from './vision.mjs';
import { direct } from './director.mjs';
import { sounds, soundWav } from './sounds.mjs';
import { previewSpeech, voiceProfiles, voiceSettings } from './voice.mjs';
import { broadcast, mediaKind, project, scene, timeline, validate } from './project.mjs';
import { createProduction } from './production.mjs';
import { audioDuration, audioPreview, inspectAudio } from './audio-file.mjs';
import { prepareJob, writeJob } from './bridge.mjs';
import { template, templates } from './templates.mjs';

const $ = id => document.getElementById(id);
const canvas = $('canvas');
const assets = new Map();
let model = project();
const queue = [];
let activeJob;
let selectedTemplate = '';
let mode = 'quick';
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
  if (Array.isArray(type)) input.setAttribute('aria-label', title);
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
  if (!files.length || loadingAudio || engine.busy) return;
  if (role && model.audio.length >= 16) throw new Error('Ein Projekt kann maximal 16 Audiospuren enthalten.');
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
  const musicPicker = $('visionMedia');
  const currentMusic = musicPicker.value;
  musicPicker.replaceChildren(new Option('Musikdatei wählen',''));
  for (const [name,file] of assets) if (mediaKind(file) === 'audio') musicPicker.add(new Option(name));
  if ([...musicPicker.options].some(option => option.value === currentMusic)) musicPicker.value = currentMusic;
  $('ducking').value = model.mix?.ducking ?? 0;
  $('limiter').checked = model.mix?.limiter ?? false;
  const cards = $('scenes');
  const lane = $('timeline');
  lane.replaceChildren();
  for (const [index, entry] of timeline(model.scenes).entries()) {
    const control = button(`${index + 1} · ${entry.start.toFixed(1)}–${entry.end.toFixed(1)} s`, () => {
      const card = cards.children[index];
      card.scrollIntoView({ block: 'center', behavior: 'smooth' });
      card.querySelector('[data-duration]').focus({ preventScroll: true });
    });
    control.setAttribute('aria-label', `Szene ${index + 1}, ${entry.start.toFixed(1)} bis ${entry.end.toFixed(1)} Sekunden`);
    control.style.flexGrow = String(entry.scene.duration);
    lane.append(control);
  }
  const audioLane = $('audioTimeline');
  audioLane.replaceChildren();
  const length = model.scenes.reduce((seconds, shot) => seconds + shot.duration, 0);
  for (const item of model.audio) {
    const track = document.createElement('span');
    const start = Math.min(1, Math.max(0, item.start / length));
    const duration = audioDuration(assets.get(item.media)) ?? length;
    track.style.setProperty('--start', `${100 * start}%`);
    track.style.setProperty('--length', `${100 * Math.max(0, Math.min(1 - start, duration / length))}%`);
    track.textContent = `${item.role === 'voice' ? 'Stimme' : item.role === 'sfx' ? 'Sound' : 'Musik'} · ${item.media} ab ${item.start} s`;
    audioLane.append(track);
  }
  const primary = model.scenes[selectedTemplate === 'news' || selectedTemplate === 'breaking' ? 1 : 0] ?? model.scenes[0];
  $('quickHeadline').value = primary.texts.find(text => text.position !== 'ticker')?.text ?? '';
  const opened = [...cards.children].map(card => [...card.querySelectorAll('details')].map(item => item.open));
  cards.replaceChildren();
  model.scenes.forEach((value, index) => {
    const card = $('sceneCard').content.cloneNode(true);
    const article = card.querySelector('article');
    const part = name => article.querySelector(`[data-${name}]`);
    const update = (key, next) => { value[key] = next; };
    card.querySelectorAll('details').forEach((details, i) => { details.open = Boolean(opened[index]?.[i]); });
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
      for (const key of ['camera', 'cues']) {
        if (value[key]) value[key] = value[key].filter(item => item.start < next)
          .map(item => ({ ...item, end: Math.min(item.end, next) }));
      }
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
    if (value.rig) row(part('rig'),
      document.createTextNode(value.rig.profile),
      field('Figurengröße', 'range', value.rig.size, next => { value.rig.size = next; }, { min: .1, max: .9, step: '.01' }),
      field('Bewegungsintensität', 'range', value.rig.intensity, next => { value.rig.intensity = next; }, { min: 0, max: 1, step: '.01' }));
    bind(part('background'), value.background ?? 'gradient', next => { value.background = next; });
    for (const axis of ['x', 'y']) {
      bind(part('focus-' + axis), value.focus?.[axis] ?? .5, next => {
        value.focus ??= { x: .5, y: .5 };
        value.focus[axis] = next;
      });
    }
    const labels = {
      camera: [['punch', 'Punch-in'], ['shake', 'Kamerabeben'], ['drift', 'Kamerafahrt']],
      cues: [['energy', 'Cyberenergie'], ['lightning', 'Entladung'], ['glitch', 'Glitch'], ['flash', 'Lichtblitz']],
    };
    for (const [key, choices] of Object.entries(labels)) {
      const events = value[key] ?? [];
      events.forEach((event, i) => row(part('cue-list'),
        field(key === 'camera' ? 'Kamera' : 'Effekt', choices, event.type, next => { event.type = next; }),
        field('Beginn (Sek.)', 'number', event.start, next => { event.start = next; }, time),
        field('Ende (Sek.)', 'number', event.end, next => { event.end = next; }, time),
        field('Stärke', 'range', event.intensity, next => { event.intensity = next; }, { min: 0, max: 1, step: '.05' }),
        button('Entfernen', () => changeArray(events, i, renderEditor))));
      const control = part(key === 'camera' ? 'add-camera' : 'add-cue');
      control.disabled = events.length >= 24;
      control.onclick = () => {
        value[key] = events;
        events.push({ type: choices[0][0], start: 0, end: Math.min(1, value.duration), intensity: .5 });
        renderEditor();
      };
    }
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
    label.textContent = `${item.role === 'music' ? 'Musik' : item.role === 'sfx' ? 'Sound' : 'Stimme'} · ${item.media} · ${duration ? time + ' s' : file ? 'Dauer noch nicht geprüft' : 'Datei fehlt'}`;
    const play = button(audition.playing(item) ? 'Pause' : 'Abspielen', async () => {
      if (engine.busy || !file) return;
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
      field('Start (Sek.)', 'number', item.start, next => { item.start = next; renderEditor(); }, { min: 0, max: 179, step: '.1' }),
      volume, button('Spur entfernen', () => {
        audition.reset(item);
        changeArray(model.audio, index, renderEditor);
      }));
    const mixOptions = document.createElement('details');
    mixOptions.className = 'mixOptions';
    const title = document.createElement('summary');
    title.textContent = 'Spurbearbeitung';
    mixOptions.append(title);
    row(mixOptions,
      field('Fade-in (Sek.)', 'number', item.fadeIn ?? 0, value => { item.fadeIn = value; }, { min: 0, max: 30, step: '.1' }),
      field('Fade-out (Sek.)', 'number', item.fadeOut ?? 0, value => { item.fadeOut = value; }, { min: 0, max: 30, step: '.1' }),
      field('Lautstärke angleichen', 'checkbox', item.normalize ?? false, value => { item.normalize = value; }),
      field('Stille an den Rändern kürzen', 'checkbox', item.trimSilence ?? false, value => { item.trimSilence = value; }));
    audio.append(mixOptions);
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
  selectedTemplate = 'news';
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
    if (sequence !== projectLoad || engine.busy) return;
    const script = data.kind === 'fuzz-script' ? direct(data) : null;
    const prepared = prepareJob(script?.job ?? data);
    if (JSON.stringify(model) !== JSON.stringify(project()) &&
      !window.confirm('Das aktuelle Projekt durch den importierten Auftrag ersetzen?')) return;
    audition.reset();
    selectedTemplate = data.template ?? '';
    if (script) {
      for (const id of script.soundIds) {
        const name = `fuzz-${id}.wav`;
        if (!assets.has(name)) assets.set(name, new File([soundWav(id)], name, { type: 'audio/wav' }));
      }
    }
    model = prepared;
    renderEditor();
    status(script?.dialogue.length
      ? 'Drehbuch geladen. Lege die fehlenden Dialog-WAVs mit den angezeigten Namen dazu oder erzeuge sie mit dem lokalen Runner.'
      : 'Auftrag geladen. Wähle die zugehörigen Medien aus und starte die Vorschau.');
  } catch (error) {
    if (sequence === projectLoad) status(error.message);
  }
};
$('save').onclick = () => {
  try {
    const snapshot = writeJob(model);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' }));
    link.download = 'fuzz-produktion.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  } catch (error) {
    status(error.message);
  }
};

function controls() {
  $('editor').inert = engine.busy;
  for (const id of ['format', 'resolution']) $(id).disabled = engine.busy;
  for (const id of ['preview', 'export', 'quickMedia', 'quickAudio', 'quickUse', 'quickHeadline', 'music', 'voice', 'assets', 'enqueue']) $(id).disabled = engine.busy || loadingAudio;
  $('stop').disabled = !engine.busy || engine.finishing;
  $('share').disabled = sharing;
  $('quickMusicPlan').disabled = engine.busy || loadingAudio || !model.audio.some(track => track.role === 'music');
  $('cutoutApply').disabled = engine.busy || loadingAudio;
  $('runNext').disabled = engine.busy || loadingAudio || !queue.some(job => job.state === 'queued');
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

const engine = createProduction(canvas, update => {
  if (update.progress !== undefined) $('progress').value = update.progress;
  status(update.message);
  if (activeJob) {
    activeJob.state = update.state;
    activeJob.message = update.message;
    if (update.progress !== undefined) activeJob.progress = update.progress;
    if (update.file) {
      activeJob.url = URL.createObjectURL(update.file);
      activeJob.urlType = update.file.type.split('/')[1];
    }
    renderQueue();
  }
  if (update.file) display(update.file);
  controls();
});

function start(exporting) {
  if (engine.busy || loadingAudio) return;
  audition.pause();
  $('output').pause();
  return engine.start(model, assets, { exporting });
}

$('preview').onclick = () => { void start(false); };
$('export').onclick = () => { void start(true); };
$('stop').onclick = () => engine.stop();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  audition.pause();
  engine.interrupt();
});
function selectMode(next) {
  mode = next;
  document.body.dataset.mode = mode;
  $('audioTools').hidden = mode !== 'pro';
  $('voiceTools').hidden = mode !== 'pro';
  for (const id of ['quick', 'pro', 'bridge']) $(`mode-${id}`).setAttribute('aria-pressed', String(mode === id));
  $('quickPanel').hidden = mode !== 'quick';
  $('scenePanel').hidden = mode !== 'pro';
  $('exportSettings').hidden = mode !== 'pro';
  $('audioPanel').hidden = mode === 'bridge';
  $('bridgePanel').hidden = mode !== 'bridge';
}
for (const id of ['quick', 'pro', 'bridge']) $(`mode-${id}`).onclick = () => selectMode(id);
for (const [id, label] of Object.entries(templates)) $('quickTemplate').add(new Option(label, id));

function primaryScene() {
  return model.scenes[selectedTemplate === 'news' || selectedTemplate === 'breaking' ? 1 : 0] ?? model.scenes[0];
}
function quickStatus(message) { localStatus('quickStatus', message); }
$('quickMedia').onchange = event => fileList(event.target, ([file]) => {
  if (!file) return;
  if (!['image', 'video'].includes(mediaKind(file))) throw new Error('Wähle ein Bild oder Video.');
  register([file]);
  primaryScene().media = file.name;
  quickStatus(`„${file.name}“ ausgewählt.`);
  renderEditor();
}, quickStatus);
$('quickAudio').onchange = event => fileList(event.target, files => registerAudioFiles(files, 'music', quickStatus), quickStatus);
$('quickUse').onclick = () => {
  const name = $('quickTemplate').value;
  if (!name) return quickStatus('Wähle zuerst eine Produktionsvorlage.');
  const current = primaryScene();
  const next = template(name);
  if (model.scenes.length > 1 && !window.confirm('Die Szenen durch die Produktionsvorlage ersetzen?')) return;
  next.audio = model.audio;
  next.scenes[name === 'news' || name === 'breaking' ? 1 : 0].media = current.media;
  selectedTemplate = name;
  model = next;
  renderEditor();
  quickStatus(`${templates[name]} geladen.`);
};
$('quickHeadline').onchange = event => {
  const shot = primaryScene();
  const title = shot.texts.find(item => item.position !== 'ticker');
  const text = event.target.value.trim();
  if (title && text) title.text = text;
  else if (title) shot.texts.splice(shot.texts.indexOf(title), 1);
  else if (text) shot.texts.push({ text, start: 0, end: shot.duration, position: 'top' });
  renderEditor();
};

$('quickMusicPlan').onclick = async () => {
  if(engine.busy || loadingAudio) return;
  const track=model.audio.find(value=>value.role==='music');
  const file=track && assets.get(track.media);
  if(!file) return quickStatus('Wähle zuerst eine Musikdatei.');
  const current=model;
  const candidate=primaryScene().media;
  const picture=assets.get(candidate);
  const image=picture && mediaKind(picture)==='image'?candidate:null;
  if((model.scenes.length>1 || model.audio.length>1) &&
    !window.confirm('Das aktuelle Projekt durch ein Musikvideo mit der ersten Musikspur ersetzen?')) return;
  loadingAudio=true;
  controls();
  try {
    const analysis=quickPulse(await inspectAudio(file));
    if(current!==model)return;
    const duration=Math.min(240,Math.floor(analysis.duration*1000)/1000);
    const plan=makeMusicJob(analysis,{media:file.name,...model.export,image,duration,title:$('quickHeadline').value.trim()||undefined});
    model=prepareJob(plan,assets);
    selectedTemplate='';
    renderEditor();
    quickStatus(`${Math.round(duration)} s geplant · ${model.export.resolution}p · ${analysis.beats.length?'Schnitte nahe am Beat':'gleichmäßige Szenen'}.`);
  } catch(error) { quickStatus(error.message); }
  finally {loadingAudio=false;controls();}
};
let cutoutFile;
let cutoutUrl;
$('cutoutFile').onchange=()=>{
  cutoutFile=null;
  $('cutoutActions').hidden=true;
  $('cutoutPreview').hidden=true;
  if(cutoutUrl) URL.revokeObjectURL(cutoutUrl);
};
$('cutoutRun').onclick=async()=>{
  const input=$('cutoutFile').files[0];
  if(!input) { $('cutoutStatus').textContent='Wähle zuerst ein Bild.';return; }
  const control=$('cutoutRun');
  control.disabled=true;
  try {
    const prepared=await makeCutout(input,$('cutoutStrength').valueAsNumber);
    if($('cutoutFile').files[0]!==input)return;
    if(cutoutUrl)URL.revokeObjectURL(cutoutUrl);
    cutoutFile=prepared.file;
    cutoutUrl=URL.createObjectURL(cutoutFile);
    $('cutoutPreview').src=cutoutUrl;
    $('cutoutPreview').hidden=false;
    $('cutoutActions').hidden=false;
    $('cutoutStatus').textContent=`PNG bereit · ${prepared.width} × ${prepared.height}`;
  } catch(error) { $('cutoutStatus').textContent=error.message; }
  finally {control.disabled=false;}
};
$('cutoutSave').onclick=()=>{if(cutoutFile)downloadLocal(cutoutFile);};
function adoptInScene(file,report) {
  if(!file || engine.busy)return;
  try {
    register([file]);
    primaryScene().media=file.name;
    renderEditor();
    report(`„${file.name}“ ist in der Szene.`);
  } catch(error) {report(error.message);}
}
$('cutoutApply').onclick=()=>adoptInScene(cutoutFile,message=>{$('cutoutStatus').textContent=message;});

const libraryProvenance=new Map();
async function listLibrary(){
  const control=$('librarySearch');
  const status=$('libraryStatus');
  const results=$('libraryResults');
  const provider=$('libraryProvider').value;
  const query=$('libraryQuery').value;
  control.disabled=true;
  results.replaceChildren();
  status.textContent='Suche läuft …';
  try {
    const candidates=provider==='commons'?await findCommons(query,AbortSignal.timeout(15000)):await findAmbient(query);
    status.textContent=candidates.length?`${candidates.length} Treffer`:'Keine passenden Treffer.';
    for(const asset of candidates) {
      const card=document.createElement('article');
      const heading=document.createElement('strong');
      heading.textContent=asset.title;
      card.append(heading);
      if(asset.preview) {
        const image=new Image();
        image.src=asset.preview;
        image.alt='';
        image.loading='lazy';
        image.referrerPolicy='no-referrer';
        card.append(image);
      }
      const source=document.createElement('a');
      source.href=asset.source;
      source.target='_blank';
      source.rel='noopener noreferrer';
      source.textContent=`Quelle · ${asset.license}`;
      card.append(source);
      if(provider==='ambient'&&asset.original){
        const original=document.createElement('a');
        original.href=asset.original;
        original.rel='noopener noreferrer';
        original.target='_blank';
        original.textContent='Materialpaket beim Anbieter';
        card.append(original);
      }
      if(provider==='commons'&&asset.license==='CC0-1.0'){
        const use=button('In Szene verwenden',async()=>{
          if(engine.busy)return;
          use.disabled=true;
          try {
            const {file,provenance}=await readCommons(asset,AbortSignal.timeout(20000));
            adoptInScene(file,message=>{status.textContent=message;});
            if(primaryScene().media===file.name){
              libraryProvenance.set(provenance.sha256,provenance);
              $('libraryNotices').disabled=false;
            }
          } catch(error){status.textContent=error.message;}
          finally{use.disabled=false;}
        });
        card.append(use);
      }
      results.append(card);
    }
  } catch(error) {status.textContent=error.message;}
  finally {control.disabled=false;}
}
$('librarySearch').onclick=()=>{void listLibrary();};
$('libraryNotices').onclick=()=>downloadLocal(new File([JSON.stringify({version:1,assets:[...libraryProvenance.values()]},null,2)],
  'fuzz-quellen.json',{type:'application/json'}));

function downloadLocal(file) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
$('ducking').oninput = event => {
  model.mix ??= {};
  model.mix.ducking = event.target.valueAsNumber;
};
$('limiter').onchange = event => {
  model.mix ??= {};
  model.mix.limiter = event.target.checked;
};
for (const [id, label] of Object.entries(sounds)) $('soundSelect').add(new Option(label, id));
function selectedSound() {
  const id = $('soundSelect').value;
  return new File([soundWav(id)], `fuzz-${id}.wav`, { type: 'audio/wav' });
}
$('soundSave').onclick = () => downloadLocal(selectedSound());
$('soundAdd').onclick = async () => {
  const report = message => localStatus('audioStatus', message);
  if (engine.busy || loadingAudio) return;
  if (model.audio.length >= 16) return report('Maximal 16 Audiospuren.');
  const file = selectedSound();
  const actual = assets.get(file.name) ?? file;
  const target = model;
  loadingAudio = true;
  controls();
  try {
    await inspectAudio(actual);
    if (target !== model) return;
    assets.set(file.name, actual);
    model.audio.push({ media: file.name, role: 'sfx', start: 0, volume: .7 });
    renderEditor();
    report(`Sound „${sounds[$('soundSelect').value]}“ hinzugefügt.`);
  } catch (error) { report(error.message); }
  finally { loadingAudio = false; controls(); }
};
const voiceKey = 'fuzz-voice-profiles-v1';
let savedVoices = {};
try { savedVoices = JSON.parse(localStorage.getItem(voiceKey) ?? '{}') ?? {}; } catch { /* Defaults are available. */ }
for (const name of Object.keys(voiceProfiles)) $('voiceProfile').add(new Option(name));
function voiceControls() {
  const current = voiceSettings($('voiceProfile').value, savedVoices[$('voiceProfile').value]);
  $('voiceRate').value = current.rate;
  $('voicePitch').value = current.pitch;
  $('voicePause').value = current.pause;
}
function currentVoice() {
  const profile = $('voiceProfile').value;
  return { ...voiceProfiles[profile], rate: $('voiceRate').valueAsNumber, pitch: $('voicePitch').valueAsNumber,
    pause: $('voicePause').valueAsNumber };
}
$('voiceProfile').onchange = voiceControls;
$('voiceSave').onclick = () => {
  try {
    const name = $('voiceProfile').value;
    const profile = currentVoice();
    voiceSettings(name, profile);
    const copy = { ...savedVoices, [name]: profile };
    localStorage.setItem(voiceKey, JSON.stringify(copy));
    savedVoices = copy;
    localStatus('audioStatus', `Stimmprofil „${name}“ auf diesem Gerät gespeichert.`);
  } catch (error) { localStatus('audioStatus', error.message); }
};
$('voiceDownload').onclick = () => downloadLocal(new File([JSON.stringify({ ...voiceProfiles, ...savedVoices }, null, 2)],
  'fuzz-stimmen.json', { type: 'application/json' }));
$('voiceTest').onclick = () => {
  try {
    const text = $('voiceText').value.trim();
    if (!text) throw new Error('Gib zuerst einen Text für die Sprachprobe ein.');
    const settings = voiceSettings($('voiceProfile').value, currentVoice(), $('emotion').value);
    const speech = previewSpeech(text, settings);
    speech.onerror = () => localStatus('audioStatus', 'Die lokale Systemstimme konnte den Text nicht abspielen.');
  } catch (error) { localStatus('audioStatus', error.message); }
};
try { voiceControls(); } catch { savedVoices = {}; voiceControls(); }

async function visionCues() {
  const file = $('visionCaptions').files[0];
  if (!file) return [];
  if (file.size > 256000) throw new Error('Untertiteldatei ist zu groß.');
  return readCaptions(await file.text());
}
function visionMessage(message) { $('visionStatus').textContent = message; }
$('visionPlan').onclick = async () => {
  try {
    const file = $('visionAnalysis').files[0];
    const media = $('visionMedia').value;
    if (!file || file.size > 3 * 1024 * 1024 || !media) throw new Error('Wähle die Analysedatei und unter „Medien für JSON auswählen“ den zugehörigen Song.');
    const analysis = JSON.parse(await file.text());
    const job = makeMusicJob(analysis, {
      media, ...model.export, style: $('visionStyle').value, captions: await visionCues(),
      start: $('visionStart').valueAsNumber, duration: $('visionDuration').valueAsNumber,
    });
    const planned = prepareJob(job, assets);
    if (JSON.stringify(model) !== JSON.stringify(project()) &&
      !window.confirm('Das aktuelle Projekt durch den Musikvideoplan ersetzen?')) return;
    model = planned;
    selectedTemplate = '';
    renderEditor();
    visionMessage(`${planned.scenes.length} Szenen geplant. Starte die Vorschau oder den Export.`);
  } catch (error) { visionMessage(error.message); }
};
for (const kind of ['srt','vtt']) {
  $('caption' + (kind === 'srt' ? 'Srt' : 'Vtt')).onclick = async () => {
    try {
      const cues = await visionCues();
      if (!cues.length) throw new Error('Wähle zuerst eine Untertiteldatei.');
      downloadLocal(new File([writeCaptions(cues, kind)], `untertitel.${kind}`, { type: 'text/plain' }));
    } catch (error) { visionMessage(error.message); }
  };
}

function renderQueue() {
  const list = $('queue');
  list.replaceChildren();
  for (const [index, job] of queue.entries()) {
    const detail = document.createElement('span');
    detail.textContent = `${job.name} · ${job.message}`;
    const remove = button('Auftrag entfernen', () => {
      if (job.url) URL.revokeObjectURL(job.url);
      queue.splice(index, 1);
      renderQueue();
      controls();
    });
    remove.disabled = job === activeJob;
    const elements = [detail, remove];
    if (job.url) {
      const link = document.createElement('a');
      link.href = job.url;
      link.download = `${job.name}.${job.urlType}`;
      link.textContent = 'Ergebnis herunterladen';
      elements.push(link);
    }
    if (job === activeJob) {
      const progress = document.createElement('progress');
      progress.max = 1;
      progress.value = job.progress;
      progress.setAttribute('aria-label', 'Auftragsfortschritt');
      elements.push(progress);
    }
    row(list, ...elements);
  }
}
let jobNumber = 0;
$('enqueue').onclick = () => {
  try {
    if (queue.length >= 5) throw new Error('Entferne zuerst einen Auftrag aus der Warteschlange.');
    validate(model);
    queue.push({ name: `Auftrag ${++jobNumber}`, project: structuredClone(model), state: 'queued',
      message: 'Wartet', progress: 0 });
    renderQueue();
    controls();
    localStatus('assetStatus', 'Auftrag in Warteschlange. Wähle die Medien und rendere den nächsten Auftrag.');
  } catch (error) { localStatus('assetStatus', error.message); }
};
$('runNext').onclick = async () => {
  if (engine.busy || loadingAudio) return;
  const job = queue.find(candidate => candidate.state === 'queued');
  if (!job) return;
  try {
    validate(job.project, assets);
  } catch (error) {
    job.message = error.message;
    renderQueue();
    return;
  }
  activeJob = job;
  audition.pause();
  $('output').pause();
  await engine.start(job.project, new Map(assets));
  activeJob = null;
  renderQueue();
  controls();
};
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
selectMode('quick');
controls();
