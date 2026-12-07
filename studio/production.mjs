import { dimensions, validate } from './project.mjs';
import { loadMedia, renderer } from './render.mjs';
import { prepareAudio } from './audio.mjs';
import { capture } from './record.mjs';

// The engine only requires a browser canvas and files. UI state belongs to the caller.
export function createProduction(canvas, update = () => {}) {
  let run;

  function complete(session, state, message, file = null) {
    if (run !== session) return;
    run = null;
    session.abort.abort();
    cancelAnimationFrame(session.frame);
    for (const dispose of session.resources.reverse()) {
      try { dispose(); } catch (error) { console.warn(error); }
    }
    const result = { state, message, file };
    session.resolve(result);
    update(result);
  }

  async function end(session, partial = false) {
    if (run !== session || session.finishing) return;
    if (!session.record) {
      complete(session, partial ? 'cancelled' : 'completed', partial ? 'Gestoppt.' : 'Vorschau beendet.');
      return;
    }
    session.finishing = true;
    cancelAnimationFrame(session.frame);
    update({ state: 'finalizing', message: 'Video wird fertiggestellt …' });
    const timer = setTimeout(() => complete(session, 'failed',
      'Der Browser hat die Aufnahme nicht abgeschlossen. Versuche es mit 480p.'), 15000);
    session.resources.push(() => clearTimeout(timer));
    try {
      session.visual.close();
      session.audio?.pause();
      const file = await session.record.finish();
      if (run !== session || !file) return;
      complete(session, 'completed', `${partial ? 'Teilvideo' : 'Video'} fertig · ${file.type.split('/')[1].toUpperCase()} · ${canvas.width} × ${canvas.height}`, file);
    } catch (error) {
      complete(session, 'failed', `Export fehlgeschlagen. ${error.message}`);
    }
  }

  async function prepare(session, model, assets) {
    const { exporting } = session;
    const dispose = callback => session.resources.push(callback);
    const fail = message => complete(session, 'failed', message);
    try {
      const duration = validate(model, assets);
      const signal = session.abort.signal;
      if (exporting && document.hidden) throw new Error('Öffne das Studio im Vordergrund und starte erneut.');
      if (exporting && (typeof canvas.captureStream !== 'function' || typeof MediaRecorder !== 'function')) {
        throw new Error('Dieser Browser kann keine Videos aufnehmen. Öffne das Studio direkt in aktuellem Safari.');
      }
      const timer = setTimeout(() => fail('Die Medien konnten nicht rechtzeitig vorbereitet werden. Versuche kleinere Dateien.'), 45000);
      dispose(() => clearTimeout(timer));
      const [audio, loaded] = await Promise.all([
        prepareAudio(model, assets, dispose, signal, exporting),
        loadMedia(model, assets, dispose, signal),
      ]);
      if (run !== session) return;
      clearTimeout(timer);
      session.audio = audio;
      const size = dimensions(model.export);
      canvas.width = size.width;
      canvas.height = size.height;
      session.visual = renderer(canvas, model, loaded, name => fail(`Der Clip „${name}“ konnte nicht abgespielt werden.`));
      dispose(() => session.visual.close());
      session.visual.draw(0, undefined, false);
      if (exporting) session.record = capture(canvas, audio?.track, model.export.resolution, dispose, fail);
      audio?.start();
      const started = performance.now();
      let lastStatus = -Infinity;
      let drawnFrame = -1;
      function frame() {
        if (run !== session || session.finishing) return;
        try {
          const wallTime = (performance.now() - started) / 1000;
          const elapsed = Math.min(duration, audio ? audio.time() : wallTime);
          if (wallTime > duration + 5) throw new Error('Die Audiowiedergabe ist stehen geblieben.');
          const frameIndex = Math.floor(elapsed * 30);
          if (frameIndex !== drawnFrame) {
            session.visual.draw(elapsed, audio?.sample(elapsed));
            drawnFrame = frameIndex;
          }
          if (elapsed - lastStatus >= .25 || elapsed >= duration) {
            update({ state: 'rendering', progress: elapsed / duration,
              message: `${exporting ? 'Export' : 'Vorschau'} ${elapsed.toFixed(1)} / ${duration.toFixed(1)} s` });
            lastStatus = elapsed;
          }
          if (elapsed >= duration) void end(session);
          else session.frame = requestAnimationFrame(frame);
        } catch (error) {
          fail(`Darstellung unterbrochen. ${error.message}`);
        }
      }
      frame();
    } catch (error) {
      fail(error.message);
    }
  }

  return {
    get busy() { return Boolean(run); },
    get finishing() { return Boolean(run?.finishing); },
    start(model, assets, { exporting = true } = {}) {
      if (run) return Promise.resolve({ state: 'failed', message: 'Eine Produktion läuft bereits.', file: null });
      return new Promise(resolve => {
        run = { exporting, resolve, abort: new AbortController(), resources: [] };
        update({ state: 'preparing', progress: 0, message: 'Medien werden vorbereitet …' });
        void prepare(run, model, assets);
      });
    },
    stop() { if (run) void end(run, true); },
    interrupt() {
      if (run?.exporting && !run.finishing) complete(run, 'cancelled',
        'Export unterbrochen. Lass das Studio im Vordergrund und starte erneut.');
    },
  };
}
