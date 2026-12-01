// Deterministic screenshot setups: each ?shot= builds one readable scene from the
// game's own world, so the four screenshots are real renders of the game itself.
import { CFG } from './config.js';
import { createWorld, setBanner, addToast } from './world.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function placeCamp(w, cx, cy) {
  // A lived-in camp: a lit fire, two walls, a torch, resources nearby.
  w.fires[0].lit = true;
  w.fires[0].x = cx;
  w.fires[0].y = cy;
  w.walls.push({ x: cx - 90, y: cy + 40, hp: CFG.wallHp });
  w.walls.push({ x: cx + 90, y: cy + 40, hp: CFG.wallHp });
  w.walls.push({ x: cx - 90, y: cy - 60, hp: CFG.wallHp });
  w.player.x = cx + 60;
  w.player.y = cy + 90;
  w.player.facing = -Math.PI / 2;
  w.cam.x = clamp(cx - CFG.viewW / 2, 0, CFG.worldW - CFG.viewW);
  w.cam.y = clamp(cy - CFG.viewH / 2, 0, CFG.worldH - CFG.viewH);
}

function clearWolvesNear(w, cx, cy, r) {
  w.wolves = w.wolves.filter((wolf) => Math.hypot(wolf.x - cx, wolf.y - cy) > r);
}

export function buildShot(name, seed) {
  const w = createWorld(seed);
  const p = w.player;
  if (name === 'start') {
    // Title over a dawn vista: camp lit, pines and hares around, full HUD hidden by title.
    placeCamp(w, 1400, 1000);
    p.inv = p.inv; // keep empty: a fresh start
    w.inv.wood = 2; w.inv.stone = 1;
    w.phase = 'day';
    w.timeInPhase = 8;
    w.hares.push({ x: 1290, y: 900, vx: 0, vy: 0, hopT: 0, dir: 0, fleeT: 0 });
    w.hares.push({ x: 1560, y: 880, vx: 0, vy: 0, hopT: 0, dir: 0, fleeT: 0 });
    return { world: w, mode: 'title' };
  }
  if (name === 'play') {
    // Mid-day action: player chopping a pine beside the camp, axe in hand,
    // walls up, hares and bushes close, a wolf watching from the treeline.
    placeCamp(w, 1400, 1000);
    p.axe = true;
    p.facing = -Math.PI / 2;
    p.x = 1400; p.y = 1060;
    w.inv.wood = 6; w.inv.stone = 4; w.inv.berries = 3; w.inv.fish = 1; w.inv.meat = 1;
    p.warmth = 82; p.hunger = 76; p.hp = 94;
    w.score = 340;
    w.phase = 'day';
    w.timeInPhase = 55;
    // A pine right in front of the player, already half-chopped.
    w.trees.push({ x: 1400, y: 990, hp: 1, size: 1.1, shakeT: 0.2, kind: 'pine' });
    w.bushes.push({ x: 1300, y: 1120, berries: 3, regrow: 0, size: 1.1 });
    w.hares.push({ x: 1520, y: 1150, vx: 0, vy: 0, hopT: 0, dir: 0, fleeT: 0 });
    w.wolves.push({ x: 1750, y: 820, hp: CFG.wolfHp, attackT: 0, strafe: 1, howlT: 0 });
    p.swingT = 0.16;
    p.swingKind = 'chop';
    setBanner(w, 'DAY 1 — GATHER BEFORE DARK', 'Chop pines, light the fire, raise walls. Night comes fast.');
    w.hint = 'E / Click — chop the pine.';
    clearWolvesNear(w, 1400, 1000, 0);
    return { world: w, mode: 'play' };
  }
  if (name === 'night') {
    // Night under the aurora: fire blazing, torch lit, three wolves circling,
    // blizzard rolling in at the edges, warmth low for drama.
    placeCamp(w, 1400, 1000);
    p.axe = true;
    p.torchT = 42;
    p.x = 1445; p.y = 1055;
    p.facing = Math.PI / 4;
    w.inv.wood = 9; w.inv.stone = 5; w.inv.berries = 2; w.inv.fish = 2; w.inv.meat = 0;
    p.warmth = 46; p.hunger = 58; p.hp = 81;
    w.score = 720;
    w.phase = 'night';
    w.day = 2;
    w.timeInPhase = 22;
    w.wolves.push({ x: 1180, y: 860, hp: CFG.wolfHp, attackT: 0, strafe: 1, howlT: 0 });
    w.wolves.push({ x: 1640, y: 880, hp: 22, attackT: 0, strafe: -1, howlT: 0 });
    w.wolves.push({ x: 1470, y: 1250, hp: CFG.wolfHp, attackT: 0, strafe: 1, howlT: 0 });
    w.hares.push({ x: 1300, y: 1180, vx: 0, vy: 0, hopT: 0, dir: 0, fleeT: 0 });
    w.blizzard.state = 'warn';
    w.blizzard.t = 3;
    setBanner(w, 'NIGHT 2 — WOLVES OUT', 'Stay in the firelight. The blizzard is coming.');
    w.hint = 'Night — stay in the firelight. Wolves fear it.';
    addToast(w, 'Night 2 — 3 wolves are hunting you!');
    return { world: w, mode: 'play' };
  }
  if (name === 'win') {
    // Dawn of Day 5: rescue. Golden light, fire still burning, flare in the sky.
    placeCamp(w, 1400, 1000);
    p.axe = true;
    p.x = 1400; p.y = 1000;
    w.inv.wood = 12; w.inv.stone = 8; w.inv.berries = 5; w.inv.fish = 3; w.inv.meat = 2;
    p.warmth = 96; p.hunger = 88; p.hp = 100;
    w.score = 4860;
    w.day = 5;
    w.phase = 'day';
    w.timeInPhase = 2;
    w.over = true;
    w.won = true;
    w.endReason = 'Rescue at dawn.';
    w.gathered = 148;
    w.wolvesBeaten = 7;
    w.haresCaught = 4;
    w.stats.crafts = 11;
    return { world: w, mode: 'end' };
  }
  return { world: w, mode: 'title' };
}
