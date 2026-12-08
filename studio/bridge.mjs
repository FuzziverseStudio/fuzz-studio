import { project, scene, validate } from './project.mjs';
import { template } from './templates.mjs';

function object(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${name}: Objekt erwartet.`);
  return value;
}

function localName(value, field) {
  if (typeof value !== 'string' || value.length > 255 || !value.trim() || /[\\/:\u0000-\u001f]/.test(value)
    || value === '.' || value === '..') throw new Error(`${field}: lokaler Dateiname ohne Pfad oder URL erwartet.`);
  return value;
}

export function prepareJob(input, files) {
  object(input, 'Auftrag');
  if (input.version === 1) {
    validate(input, files);
    return structuredClone(input);
  }
  if (![2, 3].includes(input.version)) throw new Error('version: 1, 2 oder 3 erwartet.');
  const aliases = object(input.assets ?? {}, 'assets');
  if (Object.keys(aliases).length > 128) throw new Error('assets: höchstens 128 Einträge.');
  for (const [key, name] of Object.entries(aliases)) localName(name, `assets.${key}`);
  const models = object(input.characters ?? {}, 'characters');
  if (Object.keys(models).length > 24) throw new Error('characters: höchstens 24 Figuren.');
  const reference = value => value == null ? null :
    (typeof value === 'string' && Object.hasOwn(aliases, value) ? aliases[value] : localName(value, 'Medienreferenz'));
  const labels = object(input.labels ?? {}, 'labels');
  const base = input.template === undefined ? project() : template(input.template, labels);
  const data = { ...base, export: { ...base.export, ...object(input.export ?? {}, 'export') } };
  if (input.mix !== undefined) data.mix = input.mix;
  if (input.longMusic !== undefined) data.longMusic = input.longMusic;
  if (input.satire !== undefined) data.satire = input.satire;
  if (input.scenes !== undefined && (!Array.isArray(input.scenes) || input.scenes.length > 24)) {
    throw new Error('scenes: Liste mit höchstens 24 Szenen erwartet.');
  }
  let shots = input.scenes ?? base.scenes;
  if (input.sequence !== undefined) {
    if (input.scenes !== undefined || input.template !== undefined || !Array.isArray(input.sequence)
      || !input.sequence.length || input.sequence.length > 24) {
      throw new Error('sequence: 1–24 Dateireferenzen ohne scenes oder template erwartet.');
    }
    shots = input.sequence.map(media => {
      if (typeof media !== 'string') throw new Error('sequence: Dateireferenz erwartet.');
      return scene(media);
    });
  }
  data.scenes = shots.map((raw, index) => {
    object(raw, `Szene ${index + 1}`);
    const value = { ...(base.scenes[index] ?? scene()), ...raw };
    value.media = reference(value.media);
    value.transition = { ...scene().transition, ...object(value.transition, 'transition') };
    value.effects = { ...scene().effects, ...object(value.effects, 'effects') };
    if (!Array.isArray(value.texts) || !Array.isArray(value.layers)) throw new Error('texts und layers müssen Listen sein.');
    value.layers = value.layers.map(item => ({ ...object(item, 'Ebene'), media: reference(item.media) }));
    function resolveRig(id) {
      if (typeof id !== 'string' || !Object.hasOwn(models, id)) {
        throw new Error(`Szene ${index + 1}: unbekannte Figur.`);
      }
      const rig = object(models[id], 'Figur');
      return { ...rig, parts: Object.fromEntries(Object.entries(object(rig.parts, 'Figurenteile'))
        .map(([part, name]) => [part, reference(name)])) };
    }
    if (raw.character !== undefined) {
      value.rig = resolveRig(raw.character);
      delete value.character;
    }
    if (raw.cast !== undefined) {
      if (!Array.isArray(raw.cast) || raw.cast.length > 4) throw new Error('cast: bis zu vier Figuren erwartet.');
      value.rigs = raw.cast.map(resolveRig);
      delete value.cast;
    }
    return value;
  });
  const audio = input.audio ?? [];
  if (!Array.isArray(audio) || audio.length > 16) throw new Error('audio: Liste mit höchstens 16 Spuren erwartet.');
  data.audio = audio.map(item => ({ start: 0, volume: 1, role: 'music', ...object(item, 'Audio'), media: reference(item.media) }));
  if (input.subtitles !== undefined) {
    if (!Array.isArray(input.subtitles) || input.subtitles.length > 200) throw new Error('subtitles: Liste mit höchstens 200 Einträgen erwartet.');
    const length = data.scenes.reduce((sum, item) => sum + item.duration, 0);
    for (const cue of input.subtitles) {
      object(cue, 'Untertitel');
      if (!Number.isFinite(cue.start) || !Number.isFinite(cue.end) || cue.start < 0 || cue.end <= cue.start || cue.end > length) {
        throw new Error('Untertitel: ungültiges Zeitfenster.');
      }
      let start = 0;
      for (const shot of data.scenes) {
        const end = start + shot.duration;
        if (cue.start < end && cue.end > start) {
          shot.texts = [...shot.texts, { text: cue.text, position: 'bottom',
            start: Math.max(0, cue.start - start), end: Math.min(shot.duration, cue.end - start) }];
        }
        start = end;
      }
    }
  }
  validate(data, files);
  return structuredClone(data);
}

export function writeJob(model) {
  const snapshot = prepareJob(model);
  const characters = {};
  const ids = new Map();
  function identifier(rig) {
    const definition = JSON.stringify(rig);
    if (!ids.has(definition)) {
      const id = `figur-${ids.size + 1}`;
      ids.set(definition, id);
      characters[id] = rig;
    }
    return ids.get(definition);
  }
  const scenes = snapshot.scenes.map(({ rig, rigs, ...shot }) => ({
    ...shot, ...(rig ? { character: identifier(rig) } : {}),
    ...(rigs?.length ? { cast: rigs.map(identifier) } : {}),
  }));
  const advanced = snapshot.longMusic || snapshot.mix || snapshot.audio.length > 8 || snapshot.audio.some(track =>
    track.role === 'sfx' || ['sourceOffset', 'fadeIn', 'fadeOut', 'normalize', 'trimSilence'].some(field => field in track)) ||
    scenes.some(shot => shot.camera || shot.cues || shot.focus || shot.background || shot.cast || shot.visualizer) ||
    Object.values(characters).some(rig => rig.visemes || rig.performance || rig.profile === 'Lord Fuzzy');
  return { ...snapshot, version: advanced ? 3 : 2, scenes, ...(ids.size ? { characters } : {}) };
}
