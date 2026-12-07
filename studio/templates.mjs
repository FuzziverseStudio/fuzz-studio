import { broadcast, project, scene } from './project.mjs';

export const templates = {
  news: 'Fuzziverse News',
  breaking: 'Breaking News',
  trailer: 'Musiktrailer',
  character: 'Charaktervorstellung',
  lyrics: 'Lyric Video',
  reel: 'Instagram Reel',
  short: 'YouTube Short',
  visualizer: 'Musikvisualizer',
};

const styles = {
  trailer: { preset: 'stage', duration: 12, format: '16:9' },
  character: { preset: 'drift', duration: 8, format: '9:16' },
  lyrics: { preset: 'drift', duration: 12, format: '16:9' },
  reel: { preset: 'stage', duration: 8, format: '9:16' },
  short: { preset: 'cyber', duration: 8, format: '9:16' },
  visualizer: { preset: 'stage', duration: 15, format: '1:1' },
};

export function template(name, { headline, ticker } = {}) {
  if (!Object.hasOwn(templates, name)) throw new Error(`Unbekannte Produktionsvorlage „${name}“.`);
  if (name === 'news' || name === 'breaking') {
    const data = broadcast();
    data.scenes[0].texts[0].text = templates[name].toUpperCase();
    data.scenes[1].texts[0].text = headline ?? (name === 'breaking' ? 'BREAKING NEWS' : 'Schlagzeile hier eingeben');
    if (ticker !== undefined) data.scenes[1].texts[1].text = ticker;
    return data;
  }
  const style = styles[name];
  const data = project();
  data.export.format = style.format;
  const shot = scene();
  shot.duration = style.duration;
  shot.effects = { preset: style.preset, intensity: .65, reactive: ['visualizer', 'trailer', 'lyrics'].includes(name) };
  shot.texts.push({ text: headline ?? templates[name], start: 0, end: shot.duration,
    position: name === 'lyrics' ? 'bottom' : 'top' });
  if (ticker !== undefined) shot.texts.push({ text: ticker, start: 0, end: shot.duration, position: 'ticker' });
  data.scenes = [shot];
  return data;
}
