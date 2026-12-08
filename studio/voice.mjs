export const voiceProfiles = {
  Kage: { voice: 'kal16', rate: .94, pitch: .91, pause: .12 },
  Nyx: { voice: 'slt', rate: 1.08, pitch: 1.07, pause: .1 },
  Fuzzy: { voice: 'awb', rate: 1.05, pitch: 1.13, pause: .08 },
  'Lord Fuzzy': { voice: 'rms', rate: .87, pitch: .79, pause: .16 },
};

const emotions = { calm: [.93, .95], neutral: [1, 1], excited: [1.12, 1.12], stern: [.9, .88] };

export function voiceSettings(profile, configured = {}, emotion = 'neutral') {
  if (!Object.hasOwn(voiceProfiles, profile) || !Object.hasOwn(emotions, emotion)) throw new Error('Unbekanntes Stimmprofil oder unbekannte Emotion.');
  const [rate, pitch] = emotions[emotion];
  const value = { ...voiceProfiles[profile], ...configured };
  if (!['kal', 'kal16', 'awb', 'rms', 'slt'].includes(value.voice)) throw new Error('Nicht unterstützte Flite-Stimme.');
  for (const [key, min, max] of [['rate', .6, 1.5], ['pitch', .6, 1.45], ['pause', 0, 2]]) {
    if (!Number.isFinite(value[key]) || value[key] < min || value[key] > max) throw new Error(`Stimmprofil: ${key} muss zwischen ${min} und ${max} liegen.`);
  }
  return { ...value, rate: value.rate * rate, pitch: value.pitch * pitch };
}

export function previewSpeech(text, settings) {
  if (!window.speechSynthesis || typeof SpeechSynthesisUtterance !== 'function') throw new Error('Keine lokale Browser-Sprachvorschau verfügbar.');
  const voices = speechSynthesis.getVoices().filter(voice => voice.localService);
  const voice = voices.find(voice => voice.lang.toLowerCase().startsWith('en')) ?? voices[0];
  if (!voice) throw new Error('Keine lokale Systemstimme gefunden. Stelle auf dem Gerät eine Stimme bereit.');
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.rate = settings.rate;
  utterance.pitch = settings.pitch;
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
  return utterance;
}
