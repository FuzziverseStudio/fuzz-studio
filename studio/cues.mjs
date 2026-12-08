export const cameraTypes = ['punch', 'shake', 'drift'];
export const effectTypes = ['energy', 'lightning', 'glitch', 'flash'];

export function validateCues(shot, path) {
  function check(condition, field) {
    if (!condition) throw new Error(`${path}.${field}: ungültiger Wert`);
  }
  for (const [field, types] of [['camera', cameraTypes], ['cues', effectTypes]]) {
    const items = shot[field];
    if (items === undefined) continue;
    check(Array.isArray(items) && items.length <= 24, field);
    for (const [index, item] of items.entries()) {
      check(item && types.includes(item.type) && Number.isFinite(item.start) && Number.isFinite(item.end)
        && item.start >= 0 && item.start < item.end && item.end <= shot.duration
        && Number.isFinite(item.intensity) && item.intensity >= 0 && item.intensity <= 1, `${field}[${index}]`);
    }
  }
  check(shot.background === undefined || ['black', 'gradient', 'vignette'].includes(shot.background), 'background');
  if (shot.focus !== undefined) {
    check(shot.focus && ['x', 'y'].every(axis => Number.isFinite(shot.focus[axis]) &&
      shot.focus[axis] >= 0 && shot.focus[axis] <= 1), 'focus');
  }
}

function envelope(item, time) {
  if (time < item.start || time >= item.end) return 0;
  const phase = (time - item.start) / (item.end - item.start);
  return Math.min(1, phase * 7, (1 - phase) * 7) * item.intensity;
}

export function cameraPose(cues = [], time, beat) {
  let zoom = 0;
  let x = 0;
  let y = 0;
  for (const cue of cues) {
    const strength = envelope(cue, time);
    if (!strength) continue;
    if (cue.type === 'punch') zoom += .45 * strength;
    if (cue.type === 'drift') {
      zoom += .09 * strength;
      x += Math.sin(time * 1.35) * .14 * strength;
    }
    if (cue.type === 'shake') {
      const amplitude = strength * (.075 + .09 * beat);
      x += Math.sin(time * 48) * amplitude;
      y += Math.cos(time * 67) * amplitude;
    }
  }
  return { zoom: Math.min(.65, zoom), x, y };
}

export function drawCues(ctx, cues = [], time, width, height) {
  for (const cue of cues) {
    const amount = envelope(cue, time);
    if (!amount) continue;
    ctx.save();
    if (cue.type === 'energy') {
      const field = ctx.createRadialGradient(width * .5, height * .48, 0, width * .5, height * .48, height * .6);
      field.addColorStop(0, `rgba(170,64,255,${amount * .65})`);
      field.addColorStop(1, 'rgba(170,64,255,0)');
      ctx.fillStyle = field;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = `rgba(231,188,255,${amount * .8})`;
      ctx.lineWidth = Math.max(2, width * .008);
      for (let i = 0; i < 3; i++) {
        const radius = width * (.08 + .47 * ((time * 1.8 + i / 3) % 1));
        ctx.beginPath();
        ctx.arc(width * .5, height * .48, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (cue.type === 'lightning') {
      const step = Math.floor(time * 12);
      ctx.strokeStyle = `rgba(232,196,255,${amount})`;
      ctx.lineWidth = Math.max(2, width * .009);
      for (let bolt = 0; bolt < 3; bolt++) {
        ctx.beginPath();
        for (let point = 0; point <= 7; point++) {
          const x = width * (.24 + bolt * .25 + Math.sin(step * 13 + point * 17 + bolt) * .1);
          const y = height * (point / 7);
          if (point === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else if (cue.type === 'glitch') {
      ctx.globalAlpha = amount * .72;
      for (let i = 0; i < 6; i++) {
        const top = ((i * 197 + time * 480) % height) | 0;
        const band = Math.max(3, height / 48);
        ctx.drawImage(ctx.canvas, 0, top, width, band, Math.sin(time * 125 + i) * width * .08, top, width, band);
        ctx.fillStyle = i % 2 ? '#f34bd2' : '#3f66f7';
        ctx.fillRect(0, top, width, band / 4);
      }
    } else {
      ctx.fillStyle = `rgba(231,194,255,${amount * .55})`;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }
}
