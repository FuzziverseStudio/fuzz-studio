const timestamp = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/;

function seconds(text) {
  const match = timestamp.exec(text);
  if (!match) throw new Error(`Ungültiger Untertitel-Zeitcode: ${text}`);
  return Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4]) / 1000;
}

export function checkCaptions(cues) {
  if (!Array.isArray(cues) || cues.length > 200) throw new Error('Bis zu 200 Untertitel erwartet.');
  let previous = 0;
  for (const [index, cue] of cues.entries()) {
    if (!cue || !Number.isFinite(cue.start) || !Number.isFinite(cue.end)
      || cue.start < previous || cue.end <= cue.start || cue.end > 3600
      || typeof cue.text !== 'string' || !cue.text.trim() || cue.text.length > 180) {
      throw new Error(`Untertitel ${index + 1}: Text und aufsteigendes, gültiges Zeitfenster erwartet.`);
    }
    previous = cue.start;
  }
  return cues;
}

export function readCaptions(text) {
  if (typeof text !== 'string' || text.length > 256000) throw new Error('Untertiteldatei ist zu groß.');
  const raw = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  const groups = raw.split(/\n[\t ]*\n/);
  if (groups[0]?.startsWith('WEBVTT')) groups.shift();
  const cues = [];
  for (const group of groups) {
    if (!group || /^(NOTE|STYLE|REGION)(?:\s|$)/.test(group)) continue;
    const lines = group.split('\n');
    const index = lines[0].includes('-->') ? 0 : 1;
    const match = /^(\S+)\s+-->\s+(\S+)(?:\s+.*)?$/.exec(lines[index] ?? '');
    if (!match) throw new Error('Untertitelblock ohne gültigen Zeitbereich.');
    const text = lines.slice(index + 1).join(' ').replace(/<[^>]*>/g, '').trim();
    cues.push({ start: seconds(match[1]), end: seconds(match[2]), text });
  }
  return checkCaptions(cues);
}

function stamp(seconds, separator) {
  const millis = Math.round(seconds * 1000);
  const two = number => String(number).padStart(2, '0');
  return `${two(Math.floor(millis / 3600000))}:${two(Math.floor(millis / 60000) % 60)}:${two(Math.floor(millis / 1000) % 60)}${separator}${String(millis % 1000).padStart(3, '0')}`;
}
export function writeCaptions(cues, kind) {
  if (!['srt', 'vtt'].includes(kind)) throw new Error('Untertitelformat SRT oder VTT erwartet.');
  const separator = kind === 'srt' ? ',' : '.';
  const lines = checkCaptions(cues).map((cue, index) =>
    `${kind === 'srt' ? index + 1 + '\n' : ''}${stamp(cue.start, separator)} --> ${stamp(cue.end, separator)}\n${cue.text.replace(/[\r\n]+/g, ' ')}\n`);
  return (kind === 'vtt' ? 'WEBVTT\n\n' : '') + lines.join('\n');
}
