import { visualizerStyles } from './vision.mjs';
import { validateCues } from './cues.mjs';
import { validateMix } from './mix.mjs';
import { validateRig } from './motion.mjs';

export const version = 1;
export const formats = ['9:16', '16:9', '1:1'];
export const resolutions = [480, 720, 1080];
export const presets = {
  none: { zoom: 0, pan: 0, parallax: 0, glitch: 0, particles: 0, smoke: 0, light: 0 },
  drift: { zoom: .13, pan: .32, parallax: .3, glitch: 0, particles: .25, smoke: 0, light: 0 },
  cyber: { zoom: .1, pan: .18, parallax: .28, glitch: .85, particles: .45, smoke: 0, light: .3 },
  stage: { zoom: .12, pan: .2, parallax: .32, glitch: .08, particles: .4, smoke: .65, light: .7 },
};

export function mediaKind(file) {
  // iOS document providers can omit the type or use a generic container type.
  if (/\.(mp3|wav|m4a|aac)$/i.test(file.name)) return 'audio';
  const kind = file.type.split('/')[0];
  return ['audio', 'image', 'video'].includes(kind) ? kind : null;
}

export function scene(media = null) {
  return { media, duration: 5, fit: 'contain', x: 0, y: 0, scale: 1,
    transition: { type: 'cut', duration: .5 }, texts: [], layers: [],
    effects: { preset: 'none', intensity: .65, reactive: false } };
}

export function project() {
  return { version, export: { resolution: 720, format: '9:16' }, scenes: [scene()], audio: [] };
}

export function dimensions({ resolution, format }) {
  // Standard 480p widescreen is 854 × 480; even axes suit H.264.
  const long = { 480: 854, 720: 1280, 1080: 1920 }[resolution];
  return { width: format === '16:9' ? long : resolution,
    height: format === '9:16' ? long : resolution };
}

export function validate(data, assets) {
  function requireValue(condition, path, message) {
    if (!condition) throw new Error(`${path}: ${message}`);
  }
  const object = (value, path) => requireValue(value && typeof value === 'object' && !Array.isArray(value), path, 'Objekt erwartet');
  const list = (value, path, min, max) => requireValue(Array.isArray(value) && value.length >= min && value.length <= max, path, `${min}–${max} Einträge erwartet`);
  const number = (value, path, min, max) => requireValue(Number.isFinite(value) && value >= min && value <= max, path, `Zahl von ${min} bis ${max} erwartet`);
  const choice = (value, path, values) => requireValue(values.includes(value), path, `erlaubt: ${values.join(', ')}`);
  const text = (value, path, max) => requireValue(typeof value === 'string' && value.trim().length > 0 && value.length <= max, path, `Text mit höchstens ${max} Zeichen erwartet`);
  function asset(name, path, types) {
    text(name, path, 255);
    requireValue(!/[\\/]/.test(name) && name !== '.' && name !== '..', path, 'einen lokalen Dateinamen ohne Pfad angeben');
    if (!assets) return;
    const file = assets.get(name);
    requireValue(file, path, `„${name}“ fehlt. Wähle die Datei unter „Medien für JSON auswählen“`);
    requireValue(types.includes(mediaKind(file)), path, `„${name}“ muss vom Typ ${types.join(' oder ')} sein`);
  }
  object(data, 'Auftrag');
  choice(data.version, 'version', [version]);
  object(data.export, 'export');
  choice(data.export.resolution, 'export.resolution', resolutions);
  choice(data.export.format, 'export.format', formats);
  list(data.scenes, 'scenes', 1, 24);
  let length = 0;
  data.scenes.forEach((value, index) => {
    const path = `Szene ${index + 1}`;
    object(value, path);
    if (value.media !== null) asset(value.media, path + '.media', ['image', 'video']);
    number(value.duration, path + '.duration', 1, 60);
    length += value.duration;
    choice(value.fit, path + '.fit', ['contain', 'cover', 'manual']);
    number(value.x, path + '.x', -1, 1);
    number(value.y, path + '.y', -1, 1);
    number(value.scale, path + '.scale', .25, 3);
    object(value.transition, path + '.transition');
    choice(value.transition.type, path + '.transition.type', ['cut', 'fade', 'dissolve']);
    number(value.transition.duration, path + '.transition.duration', .1, Math.min(3, value.duration / 2));
    list(value.texts, path + '.texts', 0, 12);
    value.texts.forEach((item, index) => {
      const field = `${path}.texts[${index}]`;
      object(item, field);
      text(item.text, field + '.text', 180);
      number(item.start, field + '.start', 0, value.duration);
      number(item.end, field + '.end', 0, value.duration);
      requireValue(item.end > item.start, field, 'Ende muss nach dem Start liegen');
      choice(item.position, field + '.position', ['top', 'middle', 'bottom', 'ticker']);
    });
    list(value.layers, path + '.layers', 0, 6);
    value.layers.forEach((item, index) => {
      const field = `${path}.layers[${index}]`;
      object(item, field);
      asset(item.media, field + '.media', ['image']);
      number(item.x, field + '.x', 0, 1);
      number(item.y, field + '.y', 0, 1);
      number(item.width, field + '.width', .05, .9);
      number(item.opacity, field + '.opacity', 0, 1);
      number(item.start, field + '.start', 0, value.duration);
      number(item.end, field + '.end', 0, value.duration);
      requireValue(item.end > item.start, field, 'Ende muss nach dem Start liegen');
    });
    validateCues(value, path);
    if (value.visualizer !== undefined) {
      object(value.visualizer, path + '.visualizer');
      choice(value.visualizer.style, path + '.visualizer.style', visualizerStyles);
      number(value.visualizer.intensity, path + '.visualizer.intensity', 0, 1);
    }
    if (value.rigs !== undefined) {
      list(value.rigs, path + '.rigs', 0, 4);
      value.rigs.forEach((rig, i) => validateRig(rig, path + '.rigs[' + i + ']', asset));
    }
    if (value.rig !== undefined) validateRig(value.rig, path + '.rig', asset);
    object(value.effects, path + '.effects');
    choice(value.effects.preset, path + '.effects.preset', Object.keys(presets));
    number(value.effects.intensity, path + '.effects.intensity', 0, 1);
    requireValue(typeof value.effects.reactive === 'boolean', path + '.effects.reactive', 'true oder false erwartet');
  });
  if (data.longMusic !== undefined) requireValue(typeof data.longMusic === 'boolean', 'longMusic', 'true oder false');
  number(length, 'Gesamtdauer', 1, data.longMusic ? 240 : 180);
  if (data.longMusic) {
    requireValue(data.export.resolution === 480, 'longMusic', 'für lange Projekte ist 480p erforderlich');
    requireValue(data.scenes.every(shot => !shot.rig && !shot.rigs?.length && !shot.layers.length && shot.visualizer),
      'longMusic', 'nur Visualizer-Szenen mit einem optionalen Standbild werden unterstützt');
    const backgrounds = [...new Set(data.scenes.map(shot => shot.media).filter(Boolean))];
    requireValue(backgrounds.length <= 1, 'longMusic', 'höchstens ein gemeinsames Standbild');
    if (assets && backgrounds.length) requireValue(mediaKind(assets.get(backgrounds[0])) === 'image', 'longMusic', 'nur Standbilder');
    requireValue(Array.isArray(data.audio) && data.audio.length === 1 && data.audio[0]?.role === 'music',
      'longMusic', 'genau eine Musikdatei erforderlich');
  }
  list(data.audio, 'audio', 0, 16);
  data.audio.forEach((item, index) => {
    const path = `audio[${index}]`;
    object(item, path);
    asset(item.media, path + '.media', ['audio']);
    choice(item.role, path + '.role', ['music', 'voice', 'sfx']);
    validateMix(item, path);
    if (item.sourceOffset !== undefined) number(item.sourceOffset, path + '.sourceOffset', 0, 299);
    number(item.start, path + '.start', 0, length);
    requireValue(item.start < length, path + '.start', 'muss vor dem Projektende liegen');
    number(item.volume, path + '.volume', 0, 1);
  });
  if (data.mix !== undefined) {
    object(data.mix, 'mix');
    number(data.mix.ducking ?? 0, 'mix.ducking', 0, .9);
    if (data.mix.limiter !== undefined) requireValue(typeof data.mix.limiter === 'boolean', 'mix.limiter', 'true oder false');
  }
  if (data.satire !== undefined) requireValue(typeof data.satire === 'boolean', 'satire', 'true oder false erwartet');
  return length;
}

export function timeline(scenes) {
  let start = 0;
  return scenes.map(value => {
    const entry = { scene: value, start, end: start + value.duration };
    start = entry.end;
    return entry;
  });
}

export function position(sourceWidth, sourceHeight, width, height, fit, x = 0, y = 0, zoom = 1) {
  const ratio = fit === 'cover' ? Math.max : Math.min;
  const scale = ratio(width / sourceWidth, height / sourceHeight) * zoom;
  const w = sourceWidth * scale;
  const h = sourceHeight * scale;
  return [(width - w) / 2 + x * width / 2, (height - h) / 2 + y * height / 2, w, h];
}

export function broadcast() {
  const data = project();
  data.satire = true;
  data.scenes = Array.from({ length: 3 }, (_, index) => ({
    ...scene(), duration: [3, 10, 3][index],
    transition: { type: 'fade', duration: .45 },
    effects: { preset: 'cyber', intensity: .45, reactive: false },
    texts: [
      { text: ['FUZZIVERSE NEWS', 'Schlagzeile hier eingeben', 'ENDE DER SENDUNG'][index],
        position: 'middle', start: 0, end: [3, 10, 3][index] },
      ...(index === 1 ? [{ text: 'FUZZIVERSE NEWS  •  LESS HATE. MORE FUZZ.',
        position: 'ticker', start: 0, end: 10 }] : []),
    ],
  }));
  return data;
}

export function mediaNames(project) {
  return new Set([
    ...project.scenes.flatMap(shot => [shot.media, ...shot.layers.map(layer => layer.media),
      ...[shot.rig, ...(shot.rigs ?? [])].filter(Boolean).flatMap(rig => Object.values(rig.parts))]),
    ...project.audio.map(track => track.media),
  ].filter(Boolean));
}
