import { prepareJob } from './bridge.mjs';
import { sounds } from './sounds.mjs';

export const directorTemplates = {
  tower: { duration: 7, format: '9:16', preset: 'cyber', background: 'vignette' },
  news: { duration: 6, format: '16:9', preset: 'cyber', background: 'gradient' },
  trailer: { duration: 5, format: '16:9', preset: 'stage', background: 'black' },
  shorts: { duration: 4, format: '9:16', preset: 'drift', background: 'gradient' },
};

export function direct(script) {
  if (script?.kind !== 'fuzz-script' || script.version !== 1 || !Array.isArray(script.scenes)
    || script.scenes.length < 1 || script.scenes.length > 24) {
    throw new Error('Drehbuch: kind fuzz-script, version 1 und 1–24 Szenen erwartet.');
  }
  const key = script.template ?? 'tower';
  if (!Object.hasOwn(directorTemplates, key)) throw new Error('Unbekannte Drehbuchvorlage.');
  const style = directorTemplates[key];
  const dialogue = [];
  const soundIds = new Set();
  const audio = [...(script.audio ?? [])];
  const subtitles = [];
  let elapsed = 0;
  const scenes = script.scenes.map((shot, index) => {
    const { lines = [], sounds: effects = [], reaction, outro, ...visual } = shot;
    if (!Array.isArray(lines) || !Array.isArray(effects)) throw new Error('Dialoge und Sounds müssen Listen sein.');
    const duration = visual.duration ?? style.duration;
    const scene = { duration, background: style.background, effects: { preset: style.preset, intensity: .42 }, ...visual };
    if (reaction) scene.transition = { type: 'cut', duration: .1 };
    if (outro) scene.texts = [...(scene.texts ?? []), { text: outro, start: 0, end: duration, position: 'middle' }];
    for (const [j, line] of lines.entries()) {
      if (!Number.isFinite(line.at) || !Number.isFinite(line.length) || line.at < 0 || line.length <= 0 ||
        line.at + line.length > duration || typeof line.speaker !== 'string' || typeof line.text !== 'string') {
        throw new Error(`Szene ${index + 1}, Dialog ${j + 1}: Sprecher, Text und gültiges Zeitfenster erforderlich.`);
      }
      const media = line.media ?? `dialog-${index + 1}-${j + 1}.wav`;
      if (!line.media) dialogue.push({ media, speaker: line.speaker, text: line.text,
        emotion: line.emotion, pause: line.pause, maximum: line.length });
      audio.push({ media, role: 'voice', start: elapsed + line.at, volume: line.volume ?? 1, normalize: true, fadeOut: .035 });
      const captionStart = line.captionStart ?? line.at;
      const captionEnd = line.captionEnd ?? line.at + line.length;
      if (!Number.isFinite(captionStart) || !Number.isFinite(captionEnd) || captionStart < 0 ||
        captionEnd <= captionStart || captionEnd > duration) {
        throw new Error(`Szene ${index + 1}, Dialog ${j + 1}: ungültiges Untertitelfenster.`);
      }
      subtitles.push({ text: line.text, start: elapsed + captionStart, end: elapsed + captionEnd });
    }
    for (const event of effects) {
      if (!Object.hasOwn(sounds, event.id) || !Number.isFinite(event.at) || event.at < 0 || event.at >= duration) {
        throw new Error(`Szene ${index + 1}: unbekannter Sound oder ungültiger Zeitpunkt.`);
      }
      soundIds.add(event.id);
      audio.push({ media: `fuzz-${event.id}.wav`, role: 'sfx', start: elapsed + event.at, volume: event.volume ?? .7 });
    }
    elapsed += duration;
    return scene;
  });
  const job = { version: 3, scenes, subtitles, audio,
    export: { resolution: 480, format: style.format, ...script.export },
    mix: { ducking: .65, limiter: true, ...script.mix },
    assets: script.assets ?? {}, characters: script.characters ?? {},
    satire: script.satire ?? (key === 'news') };
  prepareJob(job);
  return { job, dialogue, soundIds: [...soundIds] };
}
