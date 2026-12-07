const profiles = { Fuzzy: 1, Kage: .72, Nyx: .85 };
const parts = ['wingLeft', 'wingRight', 'body', 'earLeft', 'earRight', 'head', 'eyes', 'lids', 'mouth'];
const pivots = {
  wingLeft: [.45, .55], wingRight: [.55, .55], body: [.5, .82],
  earLeft: [.38, .35], earRight: [.62, .35], head: [.5, .55],
  eyes: [.5, .4], lids: [.5, .4], mouth: [.5, .5],
};

export function validateRig(rig, path, checkAsset) {
  function require(condition, field) {
    if (!condition) throw new Error(`${path}.${field}: ungültiger Figurenparameter`);
  }
  require(rig && typeof rig === 'object' && !Array.isArray(rig), 'Rig');
  require(Object.hasOwn(profiles, rig.profile), 'profile');
  require(Number.isFinite(rig.x) && rig.x >= 0 && rig.x <= 1, 'x');
  require(Number.isFinite(rig.y) && rig.y >= 0 && rig.y <= 1, 'y');
  require(Number.isFinite(rig.size) && rig.size >= .1 && rig.size <= .9, 'size');
  require(Number.isFinite(rig.intensity) && rig.intensity >= 0 && rig.intensity <= 1, 'intensity');
  require(typeof rig.parts?.head === 'string', 'parts.head');
  for (const [part, name] of Object.entries(rig.parts)) {
    require(parts.includes(part), 'parts.' + part);
    checkAsset(name, path + '.parts.' + part, ['image']);
  }
}

export function motionPose(time, { profile, intensity }, audio) {
  const strength = profiles[profile] * intensity;
  const blinkTime = (time + 1.1) % 3.8;
  return {
    blink: intensity > 0 && blinkTime > 3.62,
    gazeX: Math.sin(time * 1.35) * .014 * strength,
    gazeY: Math.sin(time * .82) * .009 * strength,
    head: Math.sin(time * 1.2) * .055 * strength,
    breath: 1 + Math.sin(time * 2.1) * .012 * strength,
    wing: Math.sin(time * 2.4) * .14 * strength,
    ear: Math.sin(time * 3.2) * .08 * strength,
    mouth: 1 + Math.min(1, audio.voice ?? audio.level ?? 0) * 1.5 * intensity,
  };
}

export function drawRig(ctx, rig, images, time, signal, width, height) {
  const head = images.get(rig.parts.head);
  const pose = motionPose(time, rig, signal);
  const scale = rig.size * Math.min(width / head.naturalWidth, height / head.naturalHeight);
  const w = head.naturalWidth * scale;
  const h = head.naturalHeight * scale;
  ctx.save();
  ctx.translate(rig.x * (width - w), rig.y * (height - h));
  function draw(part, angle = 0, sx = 1, sy = 1, dx = 0, dy = 0) {
    const file = rig.parts[part];
    if (!file) return;
    const image = images.get(file);
    const [x, y] = pivots[part];
    ctx.save();
    ctx.translate((x + dx) * w, (y + dy) * h);
    ctx.rotate(angle);
    ctx.scale(sx, sy);
    ctx.drawImage(image, -x * w, -y * h, w, h);
    ctx.restore();
  }
  draw('wingLeft', pose.wing);
  draw('wingRight', -pose.wing);
  draw('body', 0, pose.breath, pose.breath);
  ctx.save();
  ctx.translate(w * .5, h * .55);
  ctx.rotate(pose.head);
  ctx.translate(-w * .5, -h * .55);
  draw('earLeft', pose.ear);
  draw('earRight', -pose.ear);
  draw('head');
  if (pose.blink && rig.parts.lids) draw('lids');
  else draw('eyes', 0, 1, pose.blink ? .15 : 1, pose.gazeX, pose.gazeY);
  draw('mouth', 0, 1, pose.mouth);
  ctx.restore();
  ctx.restore();
}
