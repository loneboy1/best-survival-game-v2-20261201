// WHITEOUT rendering: snowfields, pines, firelight, aurora, snowfall, HUD.
// All art is drawn in code — no images, no network.
import { CFG } from './config.js';
import { makeRng } from './random.js';
import { phaseProgress, clockLabel } from './world.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Decor that never moves: snow drifts and sparkles, fixed per world seed.
const decorCache = new WeakMap();
function decorFor(w) {
  let d = decorCache.get(w);
  if (d) return d;
  const rng = makeRng(w.seed + 999);
  d = { drifts: [], sparkles: [], grass: [] };
  for (let i = 0; i < 260; i++) {
    d.drifts.push({ x: rng.range(0, CFG.worldW), y: rng.range(0, CFG.worldH), r: rng.range(24, 90), a: rng.range(0.04, 0.12) });
  }
  for (let i = 0; i < 420; i++) {
    d.sparkles.push({ x: rng.range(0, CFG.worldW), y: rng.range(0, CFG.worldH), r: rng.range(1, 2.4) });
  }
  for (let i = 0; i < 180; i++) {
    d.grass.push({ x: rng.range(0, CFG.worldW), y: rng.range(0, CFG.worldH), s: rng.range(0.7, 1.3) });
  }
  decorCache.set(w, d);
  return d;
}

// Snowfall is screen-space and purely visual.
const flakes = [];
for (let i = 0; i < 260; i++) {
  flakes.push({ x: Math.random() * 1280, y: Math.random() * 800, s: 0.6 + Math.random() * 2.2, v: 30 + Math.random() * 70, drift: Math.random() * 20 });
}

let lightCanvas = null;

export function lightLevel(w) {
  // 1 = full daylight, ~0.16 = deep night.
  if (w.phase === 'day') return 1 - phaseProgress(w) * 0.25;
  return 0.16 + phaseProgress(w) * 0.35;
}

function drawGround(ctx, w) {
  const d = decorFor(w);
  ctx.fillStyle = '#dfe9f2';
  ctx.fillRect(w.cam.x - 40, w.cam.y - 40, CFG.viewW + 80, CFG.viewH + 80);
  // Drifts: soft white-blue blobs.
  for (const dr of d.drifts) {
    if (dr.x < w.cam.x - 100 || dr.x > w.cam.x + CFG.viewW + 100 || dr.y < w.cam.y - 100 || dr.y > w.cam.y + CFG.viewH + 100) continue;
    ctx.fillStyle = `rgba(255,255,255,${dr.a})`;
    ctx.beginPath();
    ctx.ellipse(dr.x, dr.y, dr.r, dr.r * 0.45, 0, 0, TAU);
    ctx.fill();
  }
  for (const g of d.grass) {
    if (g.x < w.cam.x - 20 || g.x > w.cam.x + CFG.viewW + 20 || g.y < w.cam.y - 20 || g.y > w.cam.y + CFG.viewH + 20) continue;
    ctx.strokeStyle = 'rgba(120,140,110,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(g.x, g.y);
    ctx.lineTo(g.x - 3 * g.s, g.y - 9 * g.s);
    ctx.moveTo(g.x + 2, g.y);
    ctx.lineTo(g.x + 4 * g.s, g.y - 8 * g.s);
    ctx.stroke();
  }
  // The frozen pond.
  const p = w.pond;
  ctx.fillStyle = '#a9cfe4';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#c4e0f0';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, p.rx * 0.82, p.ry * 0.78, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, TAU);
  ctx.stroke();
  // Ice cracks.
  ctx.strokeStyle = 'rgba(90,130,165,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(p.x - 120, p.y - 40); ctx.lineTo(p.x - 30, p.y + 10); ctx.lineTo(p.x + 60, p.y - 30);
  ctx.moveTo(p.x + 40, p.y + 60); ctx.lineTo(p.x + 130, p.y + 20);
  ctx.stroke();
  // Sparkles.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const s of d.sparkles) {
    if (s.x < w.cam.x || s.x > w.cam.x + CFG.viewW || s.y < w.cam.y || s.y > w.cam.y + CFG.viewH) continue;
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  // Footprints.
  for (const f of w.footprints) {
    ctx.fillStyle = `rgba(140,165,195,${0.35 * (f.t / 7)})`;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y, 5, 7, 0, 0, TAU);
    ctx.fill();
  }
  // Fishing holes.
  for (const h of w.holes) {
    ctx.fillStyle = '#16324a';
    ctx.beginPath();
    ctx.ellipse(h.x, h.y, 22, 13, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = h.cooldown > 0 ? 'rgba(255,255,255,0.35)' : '#9fd8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(h.x, h.y, 26, 16, 0, 0, TAU);
    ctx.stroke();
    if (h.cooldown <= 0) {
      ctx.fillStyle = '#9fd8ff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('~', h.x, h.y - 20);
    }
  }
}

function drawPine(ctx, t, time) {
  const shake = t.shakeT > 0 ? Math.sin(time * 40) * 3 * t.shakeT : 0;
  const x = t.x + shake, y = t.y;
  const s = t.size;
  if (t.kind === 'dead') {
    ctx.strokeStyle = '#5d4632';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 46 * s);
    ctx.moveTo(x, y - 18 * s); ctx.lineTo(x - 18 * s, y - 34 * s);
    ctx.moveTo(x, y - 28 * s); ctx.lineTo(x + 16 * s, y - 44 * s);
    ctx.moveTo(x, y - 38 * s); ctx.lineTo(x - 12 * s, y - 52 * s);
    ctx.stroke();
    return;
  }
  ctx.fillStyle = 'rgba(20,40,30,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 4, 26 * s, 9 * s, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(x - 3.5 * s, y - 12 * s, 7 * s, 14 * s);
  const layers = [[0, -14, 34], [0, -34, 27], [0, -52, 19]];
  for (const [dx, dy, r] of layers) {
    ctx.fillStyle = '#2c5d43';
    ctx.beginPath();
    ctx.moveTo(x + dx - r * s, y + dy * s);
    ctx.lineTo(x + dx, y + (dy - 26) * s);
    ctx.lineTo(x + dx + r * s, y + dy * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#eef6fb';
    ctx.beginPath();
    ctx.moveTo(x + dx - r * 0.55 * s, y + (dy - 8) * s);
    ctx.lineTo(x + dx, y + (dy - 26) * s);
    ctx.lineTo(x + dx + r * 0.55 * s, y + (dy - 8) * s);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRock(ctx, r, time) {
  const shake = r.shakeT > 0 ? Math.sin(time * 40) * 2 * r.shakeT : 0;
  const x = r.x + shake, y = r.y, s = r.size;
  ctx.fillStyle = 'rgba(20,40,30,0.2)';
  ctx.beginPath();
  ctx.ellipse(x, y + 6, 26 * s, 9 * s, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#8b98a8';
  ctx.beginPath();
  ctx.moveTo(x - 24 * s, y + 6 * s);
  ctx.lineTo(x - 14 * s, y - 18 * s);
  ctx.lineTo(x + 8 * s, y - 22 * s);
  ctx.lineTo(x + 24 * s, y + 2 * s);
  ctx.lineTo(x + 12 * s, y + 10 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f4f9fd';
  ctx.beginPath();
  ctx.moveTo(x - 14 * s, y - 18 * s);
  ctx.lineTo(x + 8 * s, y - 22 * s);
  ctx.lineTo(x + 2 * s, y - 12 * s);
  ctx.lineTo(x - 8 * s, y - 10 * s);
  ctx.closePath();
  ctx.fill();
}

function drawBush(ctx, b) {
  ctx.fillStyle = 'rgba(20,40,30,0.2)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 4, 22 * b.size, 8 * b.size, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#3d6b4f';
  ctx.beginPath();
  ctx.arc(b.x, b.y - 4, 15 * b.size, 0, TAU);
  ctx.arc(b.x - 10 * b.size, b.y, 10 * b.size, 0, TAU);
  ctx.arc(b.x + 10 * b.size, b.y, 10 * b.size, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#e23b5a';
  const n = Math.min(b.berries, 4);
  for (let i = 0; i < n; i++) {
    const a = (i / 4) * TAU + 0.6;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * 9 * b.size, b.y - 4 + Math.sin(a) * 6 * b.size, 3.2, 0, TAU);
    ctx.fill();
  }
}

function drawWall(ctx, s) {
  ctx.fillStyle = 'rgba(20,40,30,0.25)';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y + 10, 28, 9, 0, 0, TAU);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i % 2 ? '#7a5a38' : '#8a6a44';
    ctx.beginPath();
    ctx.roundRect(s.x - 26, s.y - 16 + i * 11, 52, 11, 5);
    ctx.fill();
  }
  ctx.fillStyle = '#f4f9fd';
  ctx.beginPath();
  ctx.roundRect(s.x - 26, s.y - 18, 52, 7, 3);
  ctx.fill();
  if (s.hp < CFG.wallHp * 0.6) {
    ctx.strokeStyle = 'rgba(60,30,20,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x - 14, s.y - 14); ctx.lineTo(s.x + 6, s.y + 8);
    ctx.moveTo(s.x + 12, s.y - 12); ctx.lineTo(s.x - 4, s.y + 6);
    ctx.stroke();
  }
}

function drawFire(ctx, f, time) {
  ctx.fillStyle = 'rgba(20,40,30,0.25)';
  ctx.beginPath();
  ctx.ellipse(f.x, f.y + 8, 34, 11, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#7d7468';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    ctx.beginPath();
    ctx.arc(f.x + Math.cos(a) * 24, f.y + Math.sin(a) * 12, 6, 0, TAU);
    ctx.fill();
  }
  if (!f.lit) {
    ctx.strokeStyle = '#5d4632';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(f.x - 14, f.y - 2); ctx.lineTo(f.x + 14, f.y + 2);
    ctx.moveTo(f.x - 12, f.y + 4); ctx.lineTo(f.x + 12, f.y - 4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(230,240,250,0.9)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('cold campfire — 2 wood to light', f.x, f.y - 30);
    return;
  }
  const flick = 1 + Math.sin(time * 11) * 0.12 + Math.sin(time * 23) * 0.07;
  ctx.fillStyle = '#ff9d2e';
  ctx.beginPath();
  ctx.moveTo(f.x - 12, f.y + 2);
  ctx.quadraticCurveTo(f.x - 8, f.y - 30 * flick, f.x, f.y - 38 * flick);
  ctx.quadraticCurveTo(f.x + 8, f.y - 30 * flick, f.x + 12, f.y + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(f.x - 7, f.y + 2);
  ctx.quadraticCurveTo(f.x - 4, f.y - 18 * flick, f.x, f.y - 24 * flick);
  ctx.quadraticCurveTo(f.x + 4, f.y - 18 * flick, f.x + 7, f.y + 2);
  ctx.closePath();
  ctx.fill();
  // Smoke: rising puffs, time-driven so they need no state.
  for (let i = 0; i < 4; i++) {
    const cyc = ((time * 0.25 + i * 0.25) % 1);
    ctx.fillStyle = `rgba(200,205,215,${0.28 * (1 - cyc)})`;
    ctx.beginPath();
    ctx.arc(f.x + Math.sin(time + i * 2) * 8 - cyc * 14, f.y - 40 - cyc * 55, 6 + cyc * 12, 0, TAU);
    ctx.fill();
  }
}

function drawHare(ctx, h, time) {
  const bob = Math.abs(Math.sin(time * 6 + h.x)) * 3;
  ctx.fillStyle = 'rgba(20,40,30,0.2)';
  ctx.beginPath();
  ctx.ellipse(h.x, h.y + 4, 14, 5, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f2f5f7';
  ctx.beginPath();
  ctx.ellipse(h.x, h.y - 4 - bob, 12, 8, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(h.x + 9, h.y - 8 - bob, 6, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#f2f5f7';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(h.x + 7, h.y - 13 - bob); ctx.lineTo(h.x + 5, h.y - 24 - bob);
  ctx.moveTo(h.x + 11, h.y - 13 - bob); ctx.lineTo(h.x + 11, h.y - 24 - bob);
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(h.x + 12, h.y - 9 - bob, 1.6, 0, TAU);
  ctx.fill();
}

function drawWolf(ctx, wolf, time) {
  const run = Math.sin(time * 10 + wolf.x) * 2;
  ctx.fillStyle = 'rgba(20,40,30,0.3)';
  ctx.beginPath();
  ctx.ellipse(wolf.x, wolf.y + 6, 24, 8, 0, 0, TAU);
  ctx.fill();
  const a = Math.atan2(wolf.y - 0, wolf.x - 0); // face handled by velocity below
  void a;
  ctx.fillStyle = '#6d7683';
  ctx.beginPath();
  ctx.ellipse(wolf.x, wolf.y, 22, 11, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(wolf.x + 20, wolf.y - 4, 10, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(wolf.x + 14, wolf.y - 12);
  ctx.lineTo(wolf.x + 17, wolf.y - 22);
  ctx.lineTo(wolf.x + 21, wolf.y - 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#565e6a';
  ctx.beginPath();
  ctx.moveTo(wolf.x - 20, wolf.y - 2);
  ctx.quadraticCurveTo(wolf.x - 34, wolf.y - 8 + run, wolf.x - 30, wolf.y + 6);
  ctx.quadraticCurveTo(wolf.x - 22, wolf.y + 4, wolf.x - 20, wolf.y - 2);
  ctx.fill();
  ctx.fillStyle = '#ff4b3e';
  ctx.beginPath();
  ctx.arc(wolf.x + 23, wolf.y - 6, 2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#2b2f36';
  ctx.beginPath();
  ctx.arc(wolf.x + 29, wolf.y - 2, 2.4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#6d7683';
  ctx.lineWidth = 3;
  for (const [lx, ly] of [[-12, 8], [-4, 10], [6, 10], [14, 8]]) {
    ctx.beginPath();
    ctx.moveTo(wolf.x + lx, wolf.y + ly);
    ctx.lineTo(wolf.x + lx, wolf.y + ly + 8 + run);
    ctx.stroke();
  }
}

function drawPlayer(ctx, w, time) {
  const p = w.player;
  const hurt = p.hurtT > 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = 'rgba(20,40,30,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 18, 7, 0, 0, TAU);
  ctx.fill();
  // Torch glow handled by the lighting pass; the flame itself is drawn here.
  ctx.rotate(p.facing);
  // Swing arc.
  if (p.swingT > 0) {
    const prog = 1 - p.swingT / 0.3;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 34, -0.9 + prog * 1.8, -0.3 + prog * 1.8);
    ctx.stroke();
  }
  // Body: bright orange parka, readable against the snow.
  ctx.fillStyle = hurt ? '#ff5a4a' : '#e8641f';
  ctx.beginPath();
  ctx.arc(0, 0, CFG.playerRadius, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f4f9fd';
  ctx.beginPath();
  ctx.arc(0, 0, CFG.playerRadius - 5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#2b2f36';
  ctx.beginPath();
  ctx.arc(7, 0, 5.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#e8641f';
  ctx.beginPath();
  ctx.arc(9, -5, 3.4, 0, TAU);
  ctx.arc(9, 5, 3.4, 0, TAU);
  ctx.fill();
  // Axe in hand.
  if (p.axe) {
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(12, 10);
    ctx.lineTo(26, 16);
    ctx.stroke();
    ctx.fillStyle = '#b9c4d0';
    ctx.beginPath();
    ctx.moveTo(26, 16);
    ctx.lineTo(34, 10);
    ctx.lineTo(34, 22);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Torch flame above the player.
  if (p.torchT > 0) {
    const flick = 1 + Math.sin(time * 13) * 0.15;
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.moveTo(p.x - 6, p.y - 18);
    ctx.quadraticCurveTo(p.x - 3, p.y - 32 * flick, p.x, p.y - 36 * flick);
    ctx.quadraticCurveTo(p.x + 3, p.y - 32 * flick, p.x + 6, p.y - 18);
    ctx.closePath();
    ctx.fill();
  }
  // Fishing progress ring.
  if (p.fishingHole && p.fishT > 0) {
    const frac = p.fishT / 3;
    ctx.strokeStyle = 'rgba(20,40,60,0.5)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 30, 14, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#9fd8ff';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 30, 14, -Math.PI / 2, -Math.PI / 2 + frac * TAU);
    ctx.stroke();
  }
}

function drawFloaters(ctx, w) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px system-ui, sans-serif';
  for (const f of w.floaters) {
    ctx.globalAlpha = clamp(f.t, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - (1.4 - f.t) * 30);
  }
  ctx.globalAlpha = 1;
}

function drawAurora(ctx, time, strength) {
  if (strength <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = strength;
  for (let band = 0; band < 3; band++) {
    const yBase = 60 + band * 70;
    const grad = ctx.createLinearGradient(0, yBase - 50, 0, yBase + 90);
    grad.addColorStop(0, 'rgba(80,255,170,0)');
    grad.addColorStop(0.5, band === 1 ? 'rgba(120,255,190,0.4)' : 'rgba(150,120,255,0.28)');
    grad.addColorStop(1, 'rgba(80,255,170,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, yBase + 40);
    for (let x = 0; x <= CFG.viewW; x += 32) {
      ctx.lineTo(x, yBase + Math.sin(x * 0.008 + time * 0.4 + band * 2) * 34 - band * 12);
    }
    ctx.lineTo(CFG.viewW, yBase + 90);
    ctx.lineTo(0, yBase + 90);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSnowfall(ctx, w, dt, time) {
  const blizz = w.blizzard.state === 'active';
  const warn = w.blizzard.state === 'warn';
  const count = blizz ? flakes.length : warn ? 200 : 130;
  const windX = blizz ? 260 : 30;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < count; i++) {
    const f = flakes[i];
    f.y += f.v * dt * (blizz ? 2.4 : 1);
    f.x += (Math.sin(time + i) * 12 + windX * dt * 0.6 + f.drift * dt) % 4;
    if (f.y > CFG.viewH + 4) { f.y = -4; f.x = Math.random() * CFG.viewW; }
    if (f.x > CFG.viewW + 4) f.x = -4;
    if (f.x < -4) f.x = CFG.viewW + 4;
    ctx.globalAlpha = 0.35 + (f.s / 2.8) * 0.6;
    ctx.fillRect(f.x, f.y, f.s, f.s);
  }
  ctx.globalAlpha = 1;
}

// ---- the frame ---------------------------------------------------------------
export function drawWorld(ctx, w, dt, time) {
  ctx.save();
  ctx.translate(-w.cam.x, -w.cam.y);
  drawGround(ctx, w);
  for (const b of w.bushes) drawBush(ctx, b);
  for (const r of w.rocks) drawRock(ctx, r, time);
  for (const s of w.walls) drawWall(ctx, s);
  for (const f of w.fires) drawFire(ctx, f, time);
  for (const h of w.hares) drawHare(ctx, h, time);
  for (const t of w.trees) drawPine(ctx, t, time);
  for (const wolf of w.wolves) drawWolf(ctx, wolf, time);
  drawPlayer(ctx, w, time);
  drawFloaters(ctx, w);
  ctx.restore();

  // Night darkness + firelight bubbles (a lighting canvas cut with destination-out).
  const lvl = lightLevel(w);
  if (lvl < 0.98) {
    if (!lightCanvas) {
      lightCanvas = document.createElement('canvas');
      lightCanvas.width = CFG.viewW;
      lightCanvas.height = CFG.viewH;
    }
    const lc = lightCanvas.getContext('2d');
    lc.clearRect(0, 0, CFG.viewW, CFG.viewH);
    lc.fillStyle = `rgba(8,16,38,${(1 - lvl) * 0.82})`;
    lc.fillRect(0, 0, CFG.viewW, CFG.viewH);
    lc.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a) => {
      const g = lc.createRadialGradient(x, y, 10, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = g;
      lc.beginPath();
      lc.arc(x, y, r, 0, TAU);
      lc.fill();
    };
    for (const f of w.fires) {
      if (f.lit) hole(f.x - w.cam.x, f.y - w.cam.y, f.r + 90, 0.95);
    }
    if (w.player.torchT > 0) hole(w.player.x - w.cam.x, w.player.y - w.cam.y, 190, 0.9);
    hole(w.player.x - w.cam.x, w.player.y - w.cam.y, 130, 0.55);
    lc.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
  }
  // Aurora on night skies, above the world, below the snow.
  if (w.phase === 'night') drawAurora(ctx, time, 0.85 + Math.sin(time * 0.3) * 0.15);
  drawSnowfall(ctx, w, dt, time);
  // Blizzard white-out wash.
  if (w.blizzard.state === 'active') {
    ctx.fillStyle = 'rgba(235,242,250,0.16)';
    ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  }
  // Cold / hurt vignettes.
  const p = w.player;
  if (p.warmth < 30) {
    const a = (0.3 - p.warmth / 100) * (0.7 + 0.3 * Math.sin(time * 4));
    ctx.strokeStyle = `rgba(80,160,255,${clamp(a, 0, 0.35)})`;
    ctx.lineWidth = 26;
    ctx.strokeRect(0, 0, CFG.viewW, CFG.viewH);
  }
  if (p.hp < 35) {
    const a = (0.35 - p.hp / 100) * (0.7 + 0.3 * Math.sin(time * 5));
    ctx.strokeStyle = `rgba(255,60,40,${clamp(a, 0, 0.4)})`;
    ctx.lineWidth = 30;
    ctx.strokeRect(0, 0, CFG.viewW, CFG.viewH);
  }
}

// ---- HUD, menus, title, ending ------------------------------------------------
function bar(ctx, x, y, wdt, frac, fill, label, value) {
  ctx.fillStyle = 'rgba(10,18,32,0.72)';
  ctx.beginPath();
  ctx.roundRect(x - 8, y - 8, wdt + 90, 36, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.roundRect(x, y, wdt, 10, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(4, wdt * clamp(frac, 0, 1)), 10, 5);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 25);
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.round(value)), x + wdt, y + 25);
  ctx.textAlign = 'left';
}

export function drawHUD(ctx, w, input) {
  const p = w.player;
  // Top-left vitals.
  ctx.save();
  bar(ctx, 24, 22, 190, p.hp / 100, '#ff5a4a', '♥ HEALTH', p.hp);
  bar(ctx, 24, 62, 190, p.warmth / 100, '#ff9d2e', '🔥 WARMTH', p.warmth);
  bar(ctx, 24, 102, 190, p.hunger / 100, '#7dd069', '🍖 HUNGER', p.hunger);
  ctx.fillStyle = 'rgba(10,18,32,0.72)';
  ctx.beginPath();
  ctx.roundRect(16, 142, 150, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(p.axe ? '🪓 Stone Axe' : '🖐 Bare hands', 26, 160);
  if (p.torchT > 0) {
    ctx.fillStyle = 'rgba(10,18,32,0.72)';
    ctx.beginPath();
    ctx.roundRect(16, 172, 150, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.fillText(`🔥 Torch ${Math.ceil(p.torchT)}s`, 26, 190);
  }
  ctx.restore();

  // Top-center: clock and phase.
  ctx.save();
  ctx.fillStyle = 'rgba(10,18,32,0.72)';
  ctx.beginPath();
  ctx.roundRect(CFG.viewW / 2 - 190, 12, 380, 52, 10);
  ctx.fill();
  ctx.textAlign = 'center';
  const phaseText = w.phase === 'day'
    ? (w.blizzard.state === 'active' ? '❄ BLIZZARD — get to the fire!' : w.blizzard.state === 'warn' ? '❄ BLIZZARD COMING — get to the fire!' : '☀ DAYLIGHT — gather before dark')
    : '☾ NIGHT — wolves are out. Stay near the fire.';
  ctx.fillStyle = w.phase === 'day' ? '#ffe9a8' : '#bcd2ff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(phaseText, CFG.viewW / 2, 34);
  ctx.fillStyle = '#fff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`${clockLabel(w)}  ·  Day ${w.day} / ${CFG.rescueDay}  ·  Score ${w.score}`, CFG.viewW / 2, 54);
  // Day progress.
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath();
  ctx.roundRect(CFG.viewW / 2 - 120, 58, 240, 5, 2);
  ctx.fill();
  ctx.fillStyle = w.phase === 'day' ? '#ffd23e' : '#7d9bff';
  ctx.beginPath();
  ctx.roundRect(CFG.viewW / 2 - 120, 58, 240 * phaseProgress(w), 5, 2);
  ctx.fill();
  ctx.restore();

  // Top-right: rescue countdown + minimap.
  ctx.save();
  ctx.fillStyle = 'rgba(10,18,32,0.72)';
  ctx.beginPath();
  ctx.roundRect(CFG.viewW - 216, 12, 200, 52, 10);
  ctx.fill();
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(`DAY ${w.day} / ${CFG.rescueDay}`, CFG.viewW - 28, 34);
  ctx.fillStyle = '#fff';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(w.day >= CFG.rescueDay - 1 ? 'Rescue at dawn — hold on!' : `${CFG.rescueDay - w.day} nights until rescue`, CFG.viewW - 28, 54);
  // Minimap.
  const mw = 200, mh = 116, mx = CFG.viewW - 216, my = 72;
  ctx.fillStyle = 'rgba(10,18,32,0.72)';
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 10);
  ctx.fill();
  const sx = mw / CFG.worldW, sy = mh / CFG.worldH;
  ctx.fillStyle = '#a9cfe4';
  ctx.beginPath();
  ctx.ellipse(mx + w.pond.x * sx, my + w.pond.y * sy, w.pond.rx * sx, w.pond.ry * sy, 0, 0, TAU);
  ctx.fill();
  for (const f of w.fires) {
    if (!f.lit) continue;
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.arc(mx + f.x * sx, my + f.y * sy, 4, 0, TAU);
    ctx.fill();
  }
  for (const wolf of w.wolves) {
    ctx.fillStyle = '#ff4b3e';
    ctx.beginPath();
    ctx.arc(mx + wolf.x * sx, my + wolf.y * sy, 3, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(mx + p.x * sx, my + p.y * sy, 4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(mx + p.x * sx, my + p.y * sy, 7, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Map — orange: fire, red: wolves', mx + 4, my + mh - 6);
  ctx.restore();

  // Bottom-center hotbar.
  const items = [
    ['Wood', w.inv.wood, '🪵'],
    ['Stone', w.inv.stone, '🪨'],
    ['Berries', w.inv.berries, '🫐'],
    ['Fish', w.inv.fish, '🐟'],
    ['Meat', w.inv.meat, '🍖'],
  ];
  const bw = 74, gap = 8, total = items.length * (bw + gap) - gap;
  let bx = (CFG.viewW - total) / 2;
  const by = CFG.viewH - 70;
  ctx.save();
  ctx.textAlign = 'center';
  for (const [name, count, icon] of items) {
    ctx.fillStyle = 'rgba(10,18,32,0.75)';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 60, 10);
    ctx.fill();
    ctx.fillStyle = count > 0 ? '#fff' : 'rgba(255,255,255,0.4)';
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText(icon, bx + bw / 2, by + 22);
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(String(count), bx + bw / 2, by + 42);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(name, bx + bw / 2, by + 55);
    bx += bw + gap;
  }
  ctx.restore();

  // Hint line above the hotbar.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px system-ui, sans-serif';
  const hintW = ctx.measureText(w.hint).width + 28;
  ctx.fillStyle = 'rgba(10,18,32,0.72)';
  ctx.beginPath();
  ctx.roundRect((CFG.viewW - hintW) / 2, CFG.viewH - 108, hintW, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(w.hint, CFG.viewW / 2, CFG.viewH - 89);
  ctx.restore();

  // Toasts, bottom-left.
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = '13px system-ui, sans-serif';
  let ty = CFG.viewH - 118;
  for (const t of [...w.toasts].reverse()) {
    ctx.globalAlpha = clamp(t.t, 0, 1);
    const tw = ctx.measureText(t.text).width + 20;
    ctx.fillStyle = 'rgba(10,18,32,0.72)';
    ctx.beginPath();
    ctx.roundRect(16, ty - 18, tw, 24, 7);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(t.text, 26, ty - 1);
    ty -= 30;
  }
  ctx.restore();

  // Banner.
  if (w.banner.t > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(w.banner.t, 0, 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,18,32,0.78)';
    const bw2 = 620;
    ctx.beginPath();
    ctx.roundRect((CFG.viewW - bw2) / 2, 84, bw2, 76, 12);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText(w.banner.title, CFG.viewW / 2, 116);
    ctx.fillStyle = '#fff';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(w.banner.sub, CFG.viewW / 2, 142);
    ctx.restore();
  }

  // Crafting panel.
  if (w.craftOpen) drawCraft(ctx, w);
  // Placing ghost.
  if (w.placing) {
    const wx = w.cam.x + input.mouse.x;
    const wy = w.cam.y + input.mouse.y;
    const ok = Math.hypot(wx - p.x, wy - p.y) <= 340;
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = ok ? '#7dd069' : '#ff5a4a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(wx, wy, w.placing === 'fire' ? 46 : 26, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = ok ? 'rgba(125,208,105,0.25)' : 'rgba(255,90,74,0.25)';
    ctx.fill();
    ctx.restore();
  }
  // The controls live on the title screen and in the hint line; no footer here,
  // so nothing ever collides with the hotbar.
}

function drawCraft(ctx, w) {
  const pw = 560, ph = 300, px = (CFG.viewW - pw) / 2, py = (CFG.viewH - ph) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,28,0.88)';
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('CRAFTING — press 1–5', px + 24, py + 34);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Stew needs a lit campfire nearby. Fire and wall are placed with a click.', px + 24, py + 56);
  let y = py + 84;
  for (const r of CFG.recipes) {
    const afford = Object.entries(r.cost).every(([k, v]) => (w.inv[k] || 0) >= v);
    const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    ctx.fillStyle = afford ? 'rgba(255,255,255,0.08)' : 'rgba(255,90,74,0.07)';
    ctx.beginPath();
    ctx.roundRect(px + 16, y - 20, pw - 32, 34, 8);
    ctx.fill();
    ctx.fillStyle = afford ? '#fff' : 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`[${r.key}] ${r.name}`, px + 28, y + 2);
    ctx.textAlign = 'right';
    ctx.fillStyle = afford ? '#7dd069' : '#ff8a7a';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(cost, px + pw - 28, y + 2);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(r.desc, px + 28, y + 18 - 6 + 12);
    y += 40;
  }
  ctx.restore();
}

export function drawTitle(ctx, w, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,16,38,0.55)';
  ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 92px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 24;
  ctx.fillText('WHITEOUT', CFG.viewW / 2, 250);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff';
  ctx.font = 'italic 26px Georgia, serif';
  ctx.fillText('Survive the Long Night. Four nights. One fire. Rescue at dawn.', CFG.viewW / 2, 296);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#dfe9f2';
  const lines = [
    'Gather wood, stone, berries and fish — chop pines, break rocks, pick bushes, fish the ice holes.',
    'Craft an axe, torches and a campfire. Raise snow walls. Cook stew at the fire.',
    'When night falls the wolves come — and the blizzard bites harder than any wolf.',
    'Keep your warmth up, your belly full, and live to see rescue at dawn of Day 5.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, CFG.viewW / 2, 350 + i * 26));
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('WASD move · Shift sprint · E gather / fight / fish · Q eat berries · F eat meat · C craft · M mute', CFG.viewW / 2, 486);
  const pulse = 0.65 + 0.35 * Math.sin(time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ff9d2e';
  ctx.beginPath();
  ctx.roundRect(CFG.viewW / 2 - 190, 520, 380, 58, 12);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#1c130a';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('▶  BEGIN — SURVIVE', CFG.viewW / 2, 557);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('or press Enter / Space', CFG.viewW / 2, 602);
  ctx.restore();
}

export function drawEnd(ctx, w, time) {
  ctx.save();
  if (w.won) {
    // Dawn gold washing over the snow.
    const gold = ctx.createRadialGradient(CFG.viewW / 2, 200, 40, CFG.viewW / 2, 300, 700);
    gold.addColorStop(0, 'rgba(255,200,90,0.5)');
    gold.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = 'rgba(20,28,10,0.45)';
    ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
    ctx.fillStyle = gold;
    ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  } else {
    ctx.fillStyle = 'rgba(8,12,26,0.72)';
    ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  }
  ctx.textAlign = 'center';
  if (w.won) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 76px Georgia, serif';
    ctx.fillText('RESCUED!', CFG.viewW / 2, 260);
    ctx.fillStyle = '#fff';
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillText('Dawn of Day 5 — the helicopter found your fire.', CFG.viewW / 2, 306);
  } else {
    ctx.fillStyle = '#bcd2ff';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('THE COLD TOOK YOU', CFG.viewW / 2, 260);
    ctx.fillStyle = '#fff';
    ctx.font = 'italic 22px Georgia, serif';
    ctx.fillText(w.endReason, CFG.viewW / 2, 306);
  }
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#dfe9f2';
  const rows = [
    `Days survived: ${w.day} of ${CFG.rescueDay}`,
    `Score: ${w.score}`,
    `Gathered: ${w.gathered} resources  ·  Wolves beaten: ${w.wolvesBeaten}  ·  Hares caught: ${w.haresCaught}`,
    `Crafted: ${w.stats.crafts} items`,
  ];
  rows.forEach((r, i) => ctx.fillText(r, CFG.viewW / 2, 360 + i * 30));
  const pulse = 0.65 + 0.35 * Math.sin(time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ff9d2e';
  ctx.beginPath();
  ctx.roundRect(CFG.viewW / 2 - 150, 510, 300, 54, 12);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#1c130a';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('↻  PLAY AGAIN  (R)', CFG.viewW / 2, 545);
  ctx.restore();
}

export function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,16,38,0.6)';
  ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('PAUSED', CFG.viewW / 2, CFG.viewH / 2 - 10);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#dfe9f2';
  ctx.fillText('Press P to keep surviving.', CFG.viewW / 2, CFG.viewH / 2 + 30);
  ctx.restore();
}
