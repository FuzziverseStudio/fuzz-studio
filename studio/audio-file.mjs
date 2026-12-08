const decoded = new WeakMap();
const maxBytes = 64 * 1024 * 1024;

export function audioDuration(file) {
  return decoded.get(file)?.duration;
}

export async function decodeAudio(file, context) {
  const cached = decoded.get(file);
  if (cached) return cached;
  if (!file.size) throw new Error(`„${file.name}“ ist leer. Wähle eine andere Audiodatei.`);
  if (file.size > maxBytes) throw new Error(`„${file.name}“ ist größer als 64 MB.`);
  let timer;
  try {
    const timeout = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Zeitlimit beim Lesen erreicht')), 20000);
    });
    let buffer;
    try {
      buffer = await Promise.race([file.arrayBuffer().then(bytes => context.decodeAudioData(bytes)), timeout]);
    } finally {
      clearTimeout(timer);
    }
    if (!Number.isFinite(buffer.duration) || buffer.duration <= 0) throw new Error('keine Audiodaten');
    if (buffer.duration > 300) throw new Error('maximal fünf Minuten pro Datei');
    decoded.set(file, buffer);
    return buffer;
  } catch (error) {
    throw new Error(`„${file.name}“ konnte nicht als Audio geöffnet werden (${error.message || 'unbekanntes Format'}). Prüfe die Datei oder verwende MP3 bzw. WAV.`);
  }
}

export function inspectAudio(file) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) throw new Error('Dieser Browser unterstützt keine Audioprüfung.');
  return decodeAudio(file, new Offline(1, 1, 48000));
}

export function audioPreview(onChange) {
  let context;
  let active;
  let generation = 0;
  let source;
  let gain;
  let offset = 0;
  let begin = 0;

  function pause() {
    generation++;
    if (source) {
      offset += context.currentTime - begin;
      source.onended = null;
      source.stop();
      source.disconnect();
      gain.disconnect();
      source = gain = null;
    }
    onChange();
  }

  return {
    playing(item) { return active === item && Boolean(source); },
    pause,
    reset(item) {
      if (item && item !== active) return;
      pause();
      active = null;
      offset = 0;
    },
    volume(item) {
      if (item === active && gain) gain.gain.value = item.volume;
    },
    async toggle(item, file) {
      if (active === item && source) {
        pause();
        return;
      }
      if (active !== item) {
        pause();
        active = item;
        offset = 0;
      }
      const token = ++generation;
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) throw new Error('Dieser Browser unterstützt keine Audiovorschau.');
      context ??= new AudioContext();
      // iOS requires starting audio from the button gesture.
      const [buffer] = await Promise.all([decodeAudio(file, context), context.resume()]);
      if (token !== generation) return;
      if (offset >= buffer.duration) offset = 0;
      source = context.createBufferSource();
      source.buffer = buffer;
      gain = context.createGain();
      gain.gain.value = item.volume;
      source.connect(gain).connect(context.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        source = gain = null;
        offset = 0;
        onChange();
      };
      begin = context.currentTime;
      source.start(begin, offset);
      onChange();
    },
  };
}
