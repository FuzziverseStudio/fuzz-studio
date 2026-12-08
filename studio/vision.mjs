import { checkCaptions } from './captions.mjs';

export const visualizerStyles = ['spectrum', 'waveform'];

export function makeMusicJob(analysis, options) {
  const { media, resolution = 480, format = '9:16', style = 'spectrum', captions = [], title, start = 0,
    duration = analysis?.duration, image = null } = options;
  if (analysis?.version !== 1 || !Number.isFinite(analysis.duration) || !Array.isArray(analysis.beats)
    || analysis.beats.length > 3000 || !Number.isFinite(duration) || !Number.isFinite(start)
    || start < 0 || start > 299 || duration < 1 || duration > 240 || start + duration > Math.min(300,analysis.duration) + .001) {
    throw new Error('Analyse und Audiobereich prüfen. Eine Browserproduktion erlaubt 1–240 Sekunden innerhalb der ersten fünf Audiominuten.');
  }
  if (!visualizerStyles.includes(style)) throw new Error('Spektrum oder Wellenform erwartet.');
  // The scene duration limits remain intact; prefer measured onset times near each cut.
  const scenes = [];
  let end = 0;
  while (duration - end > .001) {
    const next = Math.min(duration, end + 12);
    const candidates = analysis.beats.filter(beat => Number.isFinite(beat) && beat >= start + end + 8
      && beat < start + duration - 1 && Math.abs(beat - (start + next)) < .65);
    const target = candidates.sort((a,b) => Math.abs(a-start-next)-Math.abs(b-start-next))[0];
    const proposed = target === undefined ? next : target - start;
    const cut = duration - proposed < 1 ? duration : Math.round(proposed * 1000) / 1000;
    const length = Math.round((cut - end) * 1000) / 1000;
    scenes.push({
      media: image, duration: length, background: scenes.length % 2 === 0 ? 'vignette' : 'gradient',
      effects: { preset: scenes.length % 2 === 0 ? 'stage' : 'cyber', intensity: .4, reactive: true },
      visualizer: { style, intensity: .92 },
      camera: [{ type: 'drift', start: 0, end: length, intensity: .24 }],
      ...(scenes.length === 0 && title ? { texts: [{ text: title, start: 0, end: Math.min(3,length), position: 'top' }] } : {}),
    });
    end = cut;
  }
  const subtitles = checkCaptions(captions).flatMap(cue =>
    cue.end > start && cue.start < start + duration
      ? [{ text: cue.text, start: Math.max(0, cue.start - start), end: Math.min(duration, cue.end - start) }] : []);
  const longMusic = duration > 180;
  return { version: 3, ...(longMusic && { longMusic }), export: { resolution: longMusic ? 480 : resolution, format }, scenes,
    audio: [{ media, role: 'music', start: 0, volume: .86, sourceOffset: start, fadeIn: .12 }],
    subtitles };
}

export function drawVisualizer(ctx, visualizer, samples, width, height) {
  if (!visualizer || !samples) return;
  const w = width * .8;
  const x = width * .1;
  const y = height * .63;
  ctx.save();
  ctx.globalAlpha = visualizer.intensity;
  const fill = ctx.createLinearGradient(x, y, x + w, y);
  fill.addColorStop(0, '#ae78ff');
  fill.addColorStop(.52, '#f4c8ff');
  fill.addColorStop(1, '#4ff0ee');
  if (visualizer.style === 'waveform') {
    ctx.strokeStyle = fill;
    ctx.lineWidth = Math.max(2, width / 240);
    ctx.beginPath();
    for (let i = 0; i < samples.waveform.length; i++) {
      const px = x + w * i / (samples.waveform.length - 1);
      const py = y - samples.waveform[i] * height * .16;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  } else {
    ctx.fillStyle = fill;
    const step = w / samples.spectrum.length;
    for (const [i, level] of samples.spectrum.entries()) {
      const h = Math.max(height * .003, level * height * .23);
      ctx.fillRect(x + i * step, y - h, step * .69, h);
    }
  }
  ctx.restore();
}
