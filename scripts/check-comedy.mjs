import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const file = process.argv[2];
if (!file) throw new Error('Aufruf: node scripts/check-comedy.mjs CLIP.mp4');
const run = (binary, args) => execFileSync(binary, args, { maxBuffer: 8 * 1024 * 1024 });
const info = JSON.parse(run('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', file]));
const video = info.streams.find(stream => stream.codec_type === 'video');
const audio = info.streams.find(stream => stream.codec_type === 'audio');
assert.ok(info.format.format_name.split(',').includes('mp4'));
assert.deepEqual([video.width, video.height, video.codec_name, video.avg_frame_rate, audio.codec_name],
  [854, 480, 'h264', '30/1', 'aac']);
const duration = Number(info.format.duration);
assert.ok(Math.abs(duration - 13) < .15);
assert.ok(Number(video.nb_read_frames) >= 380);
function frame(at, filter) {
  return run('ffmpeg', ['-v', 'error', '-ss', String(at), '-i', file,
    '-vf', 'format=rgb24,' + filter, '-frames:v', '1', '-f', 'rawvideo', '-']);
}
function sample(at, x, y) { return [...frame(at, `crop=1:1:${x}:${y}`)]; }
const kage = sample(1, 295, 188);
const fuzzy = sample(4.6, 452, 190);
const lord = sample(8, 452, 190);
const reaction = sample(10, 295, 188);
assert.ok(kage[2] > kage[0] + 70, 'Kage im ersten Schnitt');
assert.ok(fuzzy[0] > fuzzy[2] + 50, 'Fuzzy vor der Transformation');
assert.ok(lord[2] > lord[1] + 90, 'Lord Fuzzy nach dem Wechsel');
assert.ok(reaction[2] > reaction[0] + 70, 'Kage im Reaktionsschnitt');
const outro = frame(12, 'crop=750:90:50:200');
let white = 0;
for (let i = 0; i < outro.length; i += 3) if (Math.min(outro[i], outro[i + 1], outro[i + 2]) > 220) white++;
assert.ok(white > 300, 'Heller Outro-Text im Bild');
function rms(start, length, filter) {
  const pcm = run('ffmpeg', ['-v', 'error', '-ss', String(start), '-i', file, '-t', String(length),
    '-vn', '-af', filter, '-ar', '16000', '-ac', '1', '-f', 's16le', '-']);
  let squared = 0;
  for (let i = 0; i < pcm.length; i += 2) squared += (pcm.readInt16LE(i) / 32768) ** 2;
  return Math.sqrt(squared / (pcm.length / 2));
}
const dialogue = rms(.65, .6, 'highpass=f=500');
const before = rms(.15, .16, 'highpass=f=500');
const background = rms(11.25, .6, 'lowpass=f=170');
assert.ok(dialogue > before * 8 && dialogue > .01, 'Sprache nach geplantem Beginn');
assert.ok(background > .006, 'Hintergrundton im Outro hörbar');
const glitch = rms(5.9, .35, 'highpass=f=300');
assert.ok(glitch > before * 4, 'Transformationssound hörbar');
console.log(JSON.stringify({ duration, frames: Number(video.nb_read_frames), codecs: 'H.264 / AAC',
  kage, fuzzy, lord, reaction, outroWhitePixels: white, dialogueRms: dialogue, beforeRms: before, backgroundRms: background,
  transformationRms: glitch }, null, 2));
