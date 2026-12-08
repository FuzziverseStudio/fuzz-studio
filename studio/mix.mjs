const threshold = .004;

export function validateMix(track, path) {
  for (const key of ['fadeIn', 'fadeOut']) {
    if (track[key] !== undefined && (!Number.isFinite(track[key]) || track[key] < 0 || track[key] > 30)) {
      throw new Error(`${path}.${key}: 0–30 Sekunden erwartet.`);
    }
  }
  for (const key of ['trimSilence', 'normalize']) {
    if (track[key] !== undefined && typeof track[key] !== 'boolean') throw new Error(`${path}.${key}: true oder false erwartet.`);
  }
}

export function audioWindow(buffer, track) {
  const offset = track.sourceOffset ?? 0;
  if (offset >= buffer.duration) throw new Error(`„${track.media}“ endet vor dem gewählten Audiostartpunkt.`);
  if (!track.trimSilence && !track.normalize) return { offset, duration: buffer.duration - offset, boost: 1 };
  let first = buffer.length;
  let last = 0;
  let peak = 0;
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i++) {
      const power = Math.abs(data[i]);
      if (power > peak) peak = power;
      if (power >= threshold) {
        if (i < first) first = i;
        last = Math.max(last, i);
      }
    }
  }
  const pad = Math.round(buffer.sampleRate * .03);
  const from = Math.max(Math.round(offset * buffer.sampleRate), track.trimSilence && first < buffer.length ? first - pad : 0);
  const until = track.trimSilence && first < buffer.length ? Math.min(buffer.length, last + pad + 1) : buffer.length;
  if (from >= until) throw new Error(`„${track.media}“ enthält nach dem Startpunkt kein Signal im gewählten Bereich.`);
  return { offset: from / buffer.sampleRate, duration: (until - from) / buffer.sampleRate,
    boost: track.normalize && peak > 0 ? Math.min(4, .75 / peak) : 1, peak };
}

export function fadeEnvelope(param, at, duration, volume, track) {
  const fadeIn = Math.min(duration / 2, track.fadeIn ?? 0);
  const fadeOut = Math.min(duration / 2, track.fadeOut ?? 0);
  param.setValueAtTime(fadeIn ? 0 : volume, at);
  if (fadeIn) param.linearRampToValueAtTime(volume, at + fadeIn);
  if (fadeOut) {
    param.setValueAtTime(volume, at + duration - fadeOut);
    param.linearRampToValueAtTime(0, at + duration);
  }
}

export function duckMusic(param, at, voices, amount) {
  param.setValueAtTime(1, at);
  if (!amount) return;
  const spans = [];
  for (const voice of [...voices].sort((a, b) => a.start - b.start)) {
    const span = { start: Math.max(0, voice.start - .09), end: voice.start + voice.duration + .18 };
    const previous = spans.at(-1);
    if (previous && span.start <= previous.end) previous.end = Math.max(previous.end, span.end);
    else spans.push(span);
  }
  for (const span of spans) {
    param.setValueAtTime(1, at + span.start);
    param.linearRampToValueAtTime(1 - amount, at + span.start + .08);
    param.setValueAtTime(1 - amount, at + span.end - .13);
    param.linearRampToValueAtTime(1, at + span.end);
  }
}
