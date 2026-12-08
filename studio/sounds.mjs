export const sounds = {
  whoosh: 'Whoosh', bass: 'Bass-Hit', glitch: 'Glitch',
  impact: 'Impact', plop: 'Plop', energy: 'Cyberenergie',
};

export function soundWav(kind, sampleRate = 24000) {
  if (!Object.hasOwn(sounds, kind)) throw new Error('Unbekannter Sound.');
  const duration = { whoosh: .65, bass: .55, glitch: .35, impact: .5, plop: .24, energy: .8 }[kind];
  const frames = Math.round(duration * sampleRate);
  const bytes = new Uint8Array(44 + frames * 2);
  const data = new DataView(bytes.buffer);
  const label = (offset, text) => [...text].forEach((character, i) => { bytes[offset + i] = character.charCodeAt(0); });
  label(0, 'RIFF'); label(8, 'WAVEfmt '); label(36, 'data');
  data.setUint32(4, bytes.length - 8, true);
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true); data.setUint16(22, 1, true);
  data.setUint32(24, sampleRate, true); data.setUint32(28, sampleRate * 2, true);
  data.setUint16(32, 2, true); data.setUint16(34, 16, true);
  data.setUint32(40, frames * 2, true);
  let seed = 41;
  let noise = 0;
  let phase = 0;
  for (let i = 0; i < frames; i++) {
    const t = i / sampleRate;
    const p = i / frames;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const random = seed / 2147483648 - 1;
    noise += (random - noise) * (.08 + .6 * p);
    const frequency = { whoosh: 170 + p * 400, bass: 105 - 64 * p,
      glitch: 210 + (Math.floor(t * 41) % 4) * 120, impact: 90 - 40 * p,
      plop: 330 - 200 * p, energy: 160 + p * 450 }[kind];
    phase += 2 * Math.PI * frequency / sampleRate;
    const sine = Math.sin(phase);
    const envelope = Math.min(1, p * 32) * Math.pow(1 - p, kind === 'whoosh' ? .8 : 2);
    const value = {
      whoosh: (.22 * sine + noise * .72) * Math.sin(Math.PI * p),
      bass: .8 * sine, glitch: .57 * Math.sign(sine) * (Math.floor(t * 60) % 3 !== 2),
      impact: .55 * sine + .35 * noise, plop: .65 * sine, energy: .45 * sine + .18 * Math.sin(phase * 2.013) + .27 * noise,
    }[kind];
    data.setInt16(44 + i * 2, Math.round(30000 * value * envelope), true);
  }
  return bytes;
}
