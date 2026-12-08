import { decodeAudio } from './audio-file.mjs';
import { audioWindow, duckMusic, fadeEnvelope } from './mix.mjs';

export async function prepareAudio(project, assets, dispose, signal, exporting) {
  if (!project.audio.length) return null;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) throw new Error('Dieser Browser unterstützt keine Audiomischung.');
  const context = new AudioContext();
  dispose(() => { void context.close().catch(() => {}); });
  // Call resume in the original button handler, before the first await.
  const resume = context.resume();
  const master = context.createGain();
  master.gain.value = Math.min(1, 1 / Math.max(1, project.audio.reduce((sum, item) => sum + item.volume, 0)));
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = .55;
  if (project.mix?.limiter) {
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = .003;
    limiter.release.value = .08;
    const ceiling = context.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.max(-.96, Math.min(.96, i / 1024 - 1)));
    master.connect(limiter).connect(ceiling).connect(analyser);
  } else master.connect(analyser);
  const music = context.createGain();
  music.connect(master);
  analyser.connect(context.destination);
  const target = exporting ? context.createMediaStreamDestination() : null;
  if (target) {
    analyser.connect(target);
    dispose(() => target.stream.getTracks().forEach(track => track.stop()));
  }
  const voice = context.createAnalyser();
  voice.fftSize = 512;
  const voiceWave = new Float32Array(voice.fftSize);
  const visualize = project.scenes.some(scene => scene.visualizer);
  const fft = new Uint8Array(analyser.frequencyBinCount);
  const spectrum = new Float32Array(24);
  const waveform = new Float32Array(64);
  const wave = new Float32Array(analyser.fftSize);
  const sources = [];
  const decoded = new Map();
  let totalBytes = 0;
  let bassFloor = 0;
  let lastBeat = -1;
  let soundStart = 0;
  try {
    await resume;
    for (const item of project.audio) {
      signal.throwIfAborted();
      if (!decoded.has(item.media)) {
        const file = assets.get(item.media);
        totalBytes += file.size;
        if (totalBytes > 64 * 1024 * 1024) throw new Error('Die Audiodateien sind zusammen zu groß (maximal 64 MB).');
        decoded.set(item.media, await decodeAudio(file, context));
      }
      signal.throwIfAborted();
      const source = context.createBufferSource();
      source.buffer = decoded.get(item.media);
      const window = audioWindow(source.buffer, item);
      const volume = context.createGain();
      source.connect(volume);
      volume.connect(item.role === 'music' ? music : master);
      if (item.role === 'voice') volume.connect(voice);
      sources.push({ source, volume, item, window });
    }
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error(`Audio konnte nicht vorbereitet werden. ${error.message}`);
  }
  return {
    track: target?.stream.getAudioTracks()[0],
    start() {
      soundStart = context.currentTime + .025;
      const voices = sources.filter(({ item }) => item.role === 'voice' && item.volume > 0)
        .map(({ item, window }) => ({ start: item.start, duration: window.duration }));
      duckMusic(music.gain, soundStart, voices, project.mix?.ducking);
      for (const { source, volume, item, window } of sources) {
        const at = soundStart + item.start;
        fadeEnvelope(volume.gain, at, window.duration, item.volume * window.boost, item);
        source.start(at, window.offset, window.duration);
      }
    },
    time() { return Math.max(0, context.currentTime - soundStart); },
    pause() {
      for (const { source } of sources) source.stop();
    },
    sample(time) {
      analyser.getByteFrequencyData(fft);
      analyser.getFloatTimeDomainData(wave);
      let power = 0;
      for (const amplitude of wave) power += amplitude * amplitude;
      const level = Math.min(1, Math.sqrt(power / wave.length) * 2.5);
      const count = Math.max(1, Math.floor(200 / (context.sampleRate / analyser.fftSize)));
      let bass = 0;
      for (let bin = 1; bin <= count; bin++) bass += fft[bin] / 255;
      bass /= count;
      if (bass > Math.max(.22, bassFloor * 1.55) && time - lastBeat > .3) lastBeat = time;
      bassFloor += (bass - bassFloor) * .06;
      voice.getFloatTimeDomainData(voiceWave);
      const voiceLevel = Math.min(1, Math.sqrt(voiceWave.reduce((sum, sample) => sum + sample * sample, 0) / voiceWave.length) * 4);
      if (visualize) {
        const binHz = context.sampleRate / analyser.fftSize;
        for (let i = 0; i < spectrum.length; i++) {
          const lo = Math.max(1, Math.floor(45 * 170 ** (i / spectrum.length) / binHz));
          const hi = Math.min(fft.length, Math.max(lo + 1, Math.floor(45 * 170 ** ((i + 1) / spectrum.length) / binHz)));
          let max = 0;
          for (let j = lo; j < hi; j++) max = Math.max(max, fft[j]);
          spectrum[i] = max / 255;
        }
        for (let i = 0; i < waveform.length; i++) waveform[i] = wave[i * 4];
      }
      return { level, bass, voice: voiceLevel, visuals: visualize ? { spectrum, waveform } : null, beat: Math.max(0, 1 - (time - lastBeat) * 4) };
    },
  };
}
