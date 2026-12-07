// Keep the Phase-1 format order and one final data event for Safari.
export function capture(canvas, audioTrack, resolution, dispose, fail) {
  if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder !== 'function') {
    throw new Error('Dieser Browser kann keine Videos aufnehmen. Öffne das Studio direkt in aktuellem Safari.');
  }
  const stream = canvas.captureStream(30);
  const video = stream.getVideoTracks()[0];
  if (!video) throw new Error('Der Browser hat keine Videospur bereitgestellt.');
  dispose(() => { video.onended = null; video.stop(); });
  video.onended = () => fail('Die Videoaufnahme wurde vom Browser beendet.');
  if (audioTrack) stream.addTrack(audioTrack);
  const h264 = resolution === 1080 ? 'avc1.420028' : 'avc1.42001f';
  const formats = [
    `video/mp4;codecs=${h264}${audioTrack ? ',mp4a.40.2' : ''}`, 'video/mp4',
    `video/webm;codecs=vp8${audioTrack ? ',opus' : ''}`, 'video/webm', '',
  ];
  let lastError;
  for (const mimeType of formats) {
    if (mimeType && typeof MediaRecorder.isTypeSupported === 'function' && !MediaRecorder.isTypeSupported(mimeType)) continue;
    const chunks = [];
    let recorder;
    let complete;
    try {
      recorder = new MediaRecorder(stream, {
        ...(mimeType && { mimeType }),
        videoBitsPerSecond: { 480: 2_500_000, 720: 4_000_000, 1080: 6_000_000 }[resolution],
        audioBitsPerSecond: 128_000,
      });
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        if (complete) complete(new Blob(chunks));
        else fail('Die Aufnahme wurde vorzeitig beendet. Versuche es mit 480p.');
      };
      recorder.onerror = event => fail(`Aufnahmefehler (${event.error?.name || 'Browser'}). Versuche es mit 480p.`);
      recorder.start();
    } catch (error) {
      lastError = error;
      if (recorder) recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
      continue;
    }
    dispose(() => {
      recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
      complete?.(null);
      if (recorder.state !== 'inactive') recorder.stop();
    });
    return {
      async finish() {
        const pending = new Promise(resolve => { complete = resolve; });
        recorder.stop();
        const blob = await pending;
        if (!blob) return null;
        if (!blob.size) throw new Error('Der Browser hat keine Videodaten geliefert.');
        const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
        const mp4 = String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp';
        const webm = bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
        if (!mp4 && !webm) throw new Error('Der Browser hat ein unbekanntes Videoformat geliefert.');
        const extension = mp4 ? 'mp4' : 'webm';
        return new File([blob], `Fuzz_Studio.${extension}`, { type: `video/${extension}` });
      },
    };
  }
  throw new Error(`Kein Aufnahmeformat konnte gestartet werden${lastError ? ` (${lastError.name})` : ''}. Versuche es mit 480p.`);
}
