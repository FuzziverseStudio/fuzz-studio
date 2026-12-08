import { drawVisualizer } from './vision.mjs';
import { cameraPose, drawCues } from './cues.mjs';
import { mediaKind, position, presets, timeline } from './project.mjs';
import { drawRig } from './motion.mjs';

function background(ctx, width, height, style) {
  if (style === 'black') {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    return;
  }
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#241136');
  gradient.addColorStop(.58, '#47226a');
  gradient.addColorStop(1, '#141023');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

function textBand(ctx, value, positionName, time, width, height, index, count) {
  const [start, end] = { top: [.11, .33], middle: [.35, .63], bottom: [.65, .86], ticker: [.88, .98] }[positionName];
  const slot = (end - start) * height / count;
  const size = Math.max(1, Math.floor(Math.min(slot * .5, Math.min(width, height) * (positionName === 'ticker' ? .04 : .063))));
  const padding = Math.round(size * .55);
  const x = width * .06;
  const maxWidth = width - 2 * x;
  const y = start * height + (index + .5) * slot;
  ctx.font = `700 ${size}px system-ui`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#090611df';
  const lines = [];
  if (positionName === 'ticker') lines.push(value);
  else {
    let line = '';
    for (const word of value.split(/\s+/)) {
      const proposed = line ? line + ' ' + word : word;
      if (line && ctx.measureText(proposed).width > maxWidth - padding * 2) {
        lines.push(line);
        line = word;
      } else line = proposed;
    }
    if (line) lines.push(line);
  }
  // Keep the entire band inside the visible frame, including wrapped text.
  const row = size * 1.28;
  const band = Math.min(slot * .95, row * lines.length + 2 * padding);
  const top = y - band / 2;
  ctx.fillRect(x, top, maxWidth, band);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + padding, top, maxWidth - padding * 2, band);
  ctx.clip();
  ctx.fillStyle = '#fff';
  if (positionName === 'ticker') {
    const cycle = Math.max(maxWidth, ctx.measureText(value).width + size * 3);
    const offset = (time * size * 2) % cycle;
    ctx.fillText(value, x + padding - offset, top + band / 2);
    ctx.fillText(value, x + padding - offset + cycle, top + band / 2);
  } else {
    // Scale tall text to the available height and long words to the safe width.
    const spacing = (band - padding * 2) / Math.max(1, lines.length);
    ctx.font = `700 ${Math.min(size, spacing * .8)}px system-ui`;
    lines.forEach((line, i) => ctx.fillText(line, x + padding, top + padding + spacing * (i + .5), maxWidth - padding * 2));
  }
  ctx.restore();
}

function effects(ctx, settings, time, width, height, signal) {
  const { particles, smoke, light, glitch } = presets[settings.preset];
  const intensity = settings.intensity;
  const beat = settings.reactive ? signal.beat : 0;
  if (smoke * intensity > 0) {
    for (let i = 0; i < 3; i++) {
      const radius = width * (.27 + i * .12);
      const x = width * (.5 + .32 * Math.sin(time * .32 + i * 2));
      const y = height * (.7 + .13 * Math.cos(time * .4 + i));
      const fog = ctx.createRadialGradient(x, y, 0, x, y, radius);
      fog.addColorStop(0, `rgba(158,116,226,${smoke * intensity * .23})`);
      fog.addColorStop(1, 'rgba(158,116,226,0)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, width, height);
    }
  }
  if (particles * intensity > 0) {
    ctx.fillStyle = '#ebcaff';
    ctx.globalAlpha = Math.min(.85, intensity * (.45 + beat * .4));
    for (let i = 0; i < 54 * particles; i++) {
      const x = (i * 137 + time * (8 + i % 11)) % width;
      const y = ((i * 97 - time * (11 + i % 17)) % height + height) % height;
      ctx.fillRect(x, y, Math.max(2, width / 420), Math.max(2, width / 420));
    }
    ctx.globalAlpha = 1;
  }
  if (glitch * intensity > 0 && (Math.sin(time * 9) > .975 || beat > .7)) {
    const size = Math.max(2, Math.floor(height * .012));
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = glitch * intensity * .7;
    for (let i = 0; i < 4; i++) {
      const y = (i * height * .21 + time * 90) % height;
      // Offset image slices and tint the two copies as an RGB-split effect.
      const offset = Math.max(2, width * .016);
      ctx.drawImage(ctx.canvas, 0, y, width, size, offset, y, width, size);
      ctx.fillStyle = '#ef245e';
      ctx.fillRect(offset, y, width, size / 3);
      ctx.drawImage(ctx.canvas, 0, y, width, size, -offset, y + size, width, size);
      ctx.fillStyle = '#27dcff';
      ctx.fillRect(-offset, y + size, width, size / 3);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  const pulse = intensity * light * (.06 + .13 * Math.pow(Math.sin(time * 1.4), 6) + beat * .25);
  if (pulse > 0) {
    ctx.fillStyle = `rgba(211,150,255,${pulse})`;
    ctx.fillRect(0, 0, width, height);
  }
}

export function renderer(canvas, project, media, onVideoError) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Das Gerät konnte keine Zeichenfläche erstellen.');
  const { width, height } = canvas;
  const entries = timeline(project.scenes);
  const previous = project.scenes.slice(1).some(scene => scene.transition.type === 'dissolve')
    ? document.createElement('canvas') : null;
  if (previous) { previous.width = width; previous.height = height; }
  const previousCtx = previous?.getContext('2d', { alpha: false });
  let active = -1;
  let playing;
  let intake = true;
  return {
    draw(time, signal = { beat: 0, bass: 0, level: 0 }, animate = true) {
      let index = entries.findIndex(entry => time < entry.end);
      if (index < 0) index = entries.length - 1;
      const entry = entries[index];
      const scene = entry.scene;
      const t = Math.min(scene.duration, time - entry.start);
      const incoming = media.backgrounds[index];
      if (animate && index !== active) {
        if (active >= 0 && scene.transition.type === 'dissolve') previousCtx?.drawImage(canvas, 0, 0);
        playing?.pause();
        playing = incoming instanceof HTMLVideoElement ? incoming : null;
        if (playing) playing.play().catch(error => {
          if (intake && active === index && error.name !== 'AbortError') onVideoError(scene.media);
        });
      }
      active = animate ? index : active;
      if (animate && playing?.readyState >= 2 && !playing.seeking) {
        const target = Math.min(t, playing.duration);
        if (Math.abs(playing.currentTime - target) > .25) playing.currentTime = target;
      }
      background(ctx, width, height, scene.background);
      const settings = scene.effects;
      const preset = presets[settings.preset];
      const amount = settings.intensity;
      const wave = (1 - Math.cos(t * .84)) / 2;
      const motion = settings.reactive ? signal.bass * .11 + signal.level * .06 : 0;
      const camera = cameraPose(scene.camera, t, signal.beat);
      const scale = 1 + preset.zoom * amount * wave + motion + camera.zoom;
      const pan = preset.pan * amount * Math.sin(t * .7) * .24;
      const manual = scene.fit === 'manual';
      const sourceWidth = incoming?.videoWidth || incoming?.naturalWidth;
      const sourceHeight = incoming?.videoHeight || incoming?.naturalHeight;
      if (sourceWidth && sourceHeight && (!(incoming instanceof HTMLVideoElement) || incoming.readyState >= 2)) {
        // Contain keeps logos and all of the source frame visible during camera moves.
        const safeScale = scene.fit === 'contain' ? Math.min(1, .84 * scale + (amount ? 0 : .16)) : scale;
        const box = position(sourceWidth, sourceHeight, width, height, scene.fit,
          (manual ? scene.x : 0) + pan + camera.x, (manual ? scene.y : 0) + camera.y,
          manual ? scene.scale * scale : (preset.zoom || motion || camera.zoom) ? safeScale : 1);
        if (scene.fit === 'cover' && scene.focus) {
          box[0] = Math.max(width - box[2], Math.min(0, width * .5 - scene.focus.x * box[2] + (pan + camera.x) * width));
          box[1] = Math.max(height - box[3], Math.min(0, height * .5 - scene.focus.y * box[3] + camera.y * height));
        }
        if (scene.fit === 'contain') {
          box[0] = Math.max(0, Math.min(width - box[2], box[0]));
          box[1] = Math.max(0, Math.min(height - box[3], box[1]));
        }
        ctx.drawImage(incoming, ...box);
      }
      effects(ctx, settings, t, width, height, signal);
      for (const layer of scene.layers) {
        if (t < layer.start || t >= layer.end) continue;
        const image = media.images.get(layer.media);
        const ratio = image.naturalWidth / image.naturalHeight;
        const w = Math.min(layer.width * width, height * .9 * ratio);
        const h = w / ratio;
        const dx = Math.sin(t * .8) * preset.parallax * amount * width * .18;
        ctx.globalAlpha = layer.opacity;
        const x = Math.max(0, Math.min(width - w, layer.x * (width - w) + dx));
        ctx.drawImage(image, x, layer.y * (height - h), w, h);
        ctx.globalAlpha = 1;
      }
      for (const rig of [scene.rig, ...(scene.rigs ?? [])].filter(Boolean)) {
        ctx.save();
        if (rig.followCamera) {
          const scale = 1 + camera.zoom * .42;
          const centerX = width * .5;
          const centerY = height * .48;
          ctx.translate(centerX + camera.x * width * .45, centerY + camera.y * height * .45);
          ctx.scale(scale, scale);
          ctx.translate(-centerX, -centerY);
        }
        drawRig(ctx, rig, media.images, t, signal, width, height);
        ctx.restore();
      }
      if (scene.background === 'vignette') {
        const tint = ctx.createRadialGradient(width / 2, height / 2, height * .15, width / 2, height / 2, Math.hypot(width, height) * .55);
        tint.addColorStop(0, 'transparent');
        tint.addColorStop(1, '#000c');
        ctx.fillStyle = tint;
        ctx.fillRect(0, 0, width, height);
      }
      drawCues(ctx, scene.cues, t, width, height);
      drawVisualizer(ctx, scene.visualizer, signal.visuals, width, height);
      const visibleTexts = new Map();
      for (const text of scene.texts) {
        if (t < text.start || t >= text.end) continue;
        if (!visibleTexts.has(text.position)) visibleTexts.set(text.position, []);
        visibleTexts.get(text.position).push(text.text);
      }
      for (const [positionName, texts] of visibleTexts) {
        texts.forEach((value, index) => textBand(ctx, value, positionName, t, width, height, index, texts.length));
      }
      if (scene.transition.type !== 'cut' && t < scene.transition.duration) {
        ctx.globalAlpha = Math.max(0, 1 - t / scene.transition.duration);
        if (scene.transition.type === 'dissolve' && index > 0 && previousCtx) ctx.drawImage(previous, 0, 0);
        else {
          ctx.fillStyle = '#0c0811';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.globalAlpha = 1;
      }
      if (project.satire) {
        ctx.font = `700 ${Math.round(Math.min(width, height) * .032)}px system-ui`;
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#08060bea';
        const label = 'FIKTIONALE SATIRE';
        const inset = width * .06;
        ctx.fillRect(inset, height * .045, ctx.measureText(label).width + inset * .45, height * .055);
        ctx.fillStyle = '#fff';
        ctx.fillText(label, inset * 1.2, height * .056);
      }
    },
    close() {
      intake = false;
      playing?.pause();
      if (previous) previous.width = previous.height = 1;
    },
  };
}

export async function loadMedia(project, assets, dispose, signal) {
  const urls = new Map();
  function url(name) {
    if (!urls.has(name)) {
      const address = URL.createObjectURL(assets.get(name));
      urls.set(name, address);
      dispose(() => URL.revokeObjectURL(address));
    }
    return urls.get(name);
  }
  function load(element, name, ready) {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const fail = () => reject(new Error(`„${name}“ konnte nicht geöffnet werden. Prüfe das Dateiformat.`));
      const timer = setTimeout(fail, 15000);
      function clear() {
        clearTimeout(timer);
        element.removeEventListener(ready, loaded);
        element.removeEventListener('error', fail);
      }
      function loaded() {
        clear();
        resolve(element);
      }
      dispose(() => {
        clear();
        reject(new DOMException('Abgebrochen', 'AbortError'));
        if (element instanceof HTMLVideoElement) {
          element.pause();
          element.removeAttribute('src');
          element.load();
        }
      });
      element.addEventListener(ready, loaded, { once: true });
      element.addEventListener('error', fail, { once: true });
      element.src = url(name);
    });
  }
  const images = new Map();
  const backgrounds = [];
  // Prepare one clip at a time to avoid starting all decoders concurrently on iPhone.
  for (const scene of project.scenes) {
    for (const name of [scene.media, ...scene.layers.map(layer => layer.media), ...Object.values(scene.rig?.parts ?? {}), ...(scene.rigs ?? []).flatMap(rig => Object.values(rig.parts))]) {
      if (name && mediaKind(assets.get(name)) === 'image' && !images.has(name)) {
        images.set(name, await load(new Image(), name, 'load'));
      }
    }
    if (scene.media && mediaKind(assets.get(scene.media)) === 'video') {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      backgrounds.push(await load(video, scene.media, 'loadedmetadata'));
    } else backgrounds.push(images.get(scene.media));
  }
  return { images, backgrounds };
}
