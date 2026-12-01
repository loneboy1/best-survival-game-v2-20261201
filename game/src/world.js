// WHITEOUT world: state, generation, and the whole survival simulation.
// Top-down arctic survival: warmth, hunger, wolves, blizzards, rescue at dawn of day 5.
import { CFG } from './config.js';
import { makeRng } from './random.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

export function createWorld(seed) {
  const rng = makeRng(seed);
  const w = {
    seed,
    rng,
    day: 1,
    phase: 'day',
    timeInPhase: 0,
    over: false,
    won: false,
    endReason: '',
    score: 0,
    gathered: 0,
    wolvesBeaten: 0,
    haresCaught: 0,
    blizzard: { state: 'none', t: 0, duration: 0, nextRoll: 25 },
    player: {
      x: 1400, y: 1000, facing: -Math.PI / 2, moving: false, sprinting: false,
      hp: 100, warmth: 100, hunger: 100, axe: false, torchT: 0,
      swingT: 0, swingKind: '', hurtT: 0, fishT: 0, fishingHole: null, stepT: 0,
    },
    inv: { wood: 0, stone: 0, berries: 0, fish: 0, meat: 0 },
    trees: [], rocks: [], bushes: [], hares: [], holes: [],
    fires: [], walls: [], wolves: [],
    footprints: [], floaters: [], toasts: [],
    banner: { title: '', sub: '', t: 0 },
    hint: '',
    placing: null,
    craftOpen: false,
    nightSpawned: false,
    shake: 0,
    cam: { x: 1400 - 640, y: 1000 - 400 },
    hareTimer: 20,
    stats: { chops: 0, crafts: 0 },
  };

  // Scatter helpers that keep nodes off the pond and off each other.
  const pond = { x: 980, y: 620, rx: 230, ry: 150 };
  const inPond = (x, y) => {
    const dx = (x - pond.x) / pond.rx, dy = (y - pond.y) / pond.ry;
    return dx * dx + dy * dy < 1.15;
  };
  const spots = [];
  function scatter(margin) {
    for (let tries = 0; tries < 40; tries++) {
      const x = rng.range(margin, CFG.worldW - margin);
      const y = rng.range(margin, CFG.worldH - margin);
      if (inPond(x, y)) continue;
      if (dist(x, y, 1400, 1000) < 150) continue;
      if (spots.some((s) => dist(x, y, s.x, s.y) < 70)) continue;
      spots.push({ x, y });
      return { x, y };
    }
    return { x: rng.range(200, 2600), y: rng.range(200, 1800) };
  }

  for (let i = 0; i < 110; i++) {
    const p = scatter(80);
    w.trees.push({ x: p.x, y: p.y, hp: CFG.chopHitsTree, size: rng.range(0.8, 1.25), shakeT: 0, kind: rng.pick(['pine', 'pine', 'pine', 'dead']) });
  }
  for (let i = 0; i < 52; i++) {
    const p = scatter(80);
    w.rocks.push({ x: p.x, y: p.y, hp: CFG.chopHitsRock, size: rng.range(0.8, 1.3), shakeT: 0 });
  }
  for (let i = 0; i < 46; i++) {
    const p = scatter(80);
    w.bushes.push({ x: p.x, y: p.y, berries: rng.int(2, 4), regrow: 0, size: rng.range(0.85, 1.2) });
  }
  for (let i = 0; i < 5; i++) {
    const p = scatter(120);
    w.hares.push({ x: p.x, y: p.y, vx: 0, vy: 0, hopT: rng.range(0, 1), dir: rng.range(0, TAU), fleeT: 0 });
  }
  // Three ice-fishing holes on the frozen pond.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    w.holes.push({ x: pond.x + Math.cos(a) * 120, y: pond.y + Math.sin(a) * 70, cooldown: 0 });
  }
  w.pond = pond;
  // The player starts at a dead campfire: the last survivor's fire, gone cold.
  w.fires.push({ x: 1400, y: 940, r: 150, age: 0, lit: false, kindling: 0 });
  setBanner(w, 'DAY 1 — STRANDED', 'Gather wood and stone. Light the old campfire before dark. Rescue comes at dawn of Day 5.');
  return w;
}

export function setBanner(w, title, sub) {
  w.banner = { title, sub, t: 5 };
}

export function addToast(w, text) {
  w.toasts.push({ text, t: 4 });
  if (w.toasts.length > 3) w.toasts.shift();
}

export function addFloater(w, x, y, text, color) {
  w.floaters.push({ x, y, text, color: color || '#ffe9a8', t: 1.4 });
  if (w.floaters.length > 24) w.floaters.shift();
}

function nearestNode(w, x, y, range) {
  let best = null, bestD = range;
  const consider = (list, kind, r) => {
    for (const n of list) {
      const d = dist(x, y, n.x, n.y);
      if (d < bestD + r) { best = { kind, node: n, d }; bestD = d - r; }
    }
  };
  consider(w.trees, 'tree', 24);
  consider(w.rocks, 'rock', 24);
  consider(w.bushes, 'bush', 22);
  consider(w.holes, 'hole', 20);
  consider(w.hares, 'hare', 20);
  consider(w.wolves, 'wolf', 26);
  return best;
}

function fireNear(w, x, y, extra) {
  for (const f of w.fires) {
    if (!f.lit) continue;
    if (dist(x, y, f.x, f.y) < f.r + (extra || 0)) return f;
  }
  return null;
}

function wallNear(w, x, y, range) {
  for (const s of w.walls) if (dist(x, y, s.x, s.y) < range) return s;
  return null;
}

// ---- gathering, fighting, fishing -------------------------------------------
function swingAt(w, audio) {
  const p = w.player;
  if (p.swingT > 0) return;
  p.swingT = 0.3;
  const target = nearestNode(w, p.x + Math.cos(p.facing) * 30, p.y + Math.sin(p.facing) * 30, CFG.gatherRange);
  if (!target) { p.swingKind = 'air'; return; }
  const n = target.node;
  if (target.kind === 'tree') {
    p.swingKind = 'chop';
    const hits = p.axe ? CFG.chopHitsTree - CFG.axeChopBonus : CFG.chopHitsTree;
    n.hp -= 1; n.shakeT = 0.25;
    audio.chop();
    if (n.hp <= 0) {
      const wood = p.axe ? 3 : 2;
      w.inv.wood += wood; w.gathered += wood; w.score += CFG.scorePerGather * wood;
      addFloater(w, n.x, n.y - 20, `+${wood} Wood`, '#ffd27a');
      w.trees.splice(w.trees.indexOf(n), 1);
      w.stats.chops++;
    } else {
      addFloater(w, n.x, n.y - 20, `${n.hp}/${hits} chops left`, '#e8eef7');
    }
  } else if (target.kind === 'rock') {
    p.swingKind = 'rock';
    n.hp -= 1; n.shakeT = 0.25;
    audio.rock();
    if (n.hp <= 0) {
      const stone = 2;
      w.inv.stone += stone; w.gathered += stone; w.score += CFG.scorePerGather * stone;
      addFloater(w, n.x, n.y - 20, `+${stone} Stone`, '#cfd8e6');
      w.rocks.splice(w.rocks.indexOf(n), 1);
    }
  } else if (target.kind === 'bush') {
    p.swingKind = 'pick';
    if (n.berries > 0) {
      w.inv.berries += n.berries; w.gathered += n.berries; w.score += CFG.scorePerGather * n.berries;
      addFloater(w, n.x, n.y - 20, `+${n.berries} Berries`, '#ff7d9c');
      audio.pickup();
      n.berries = 0; n.regrow = CFG.berryRegrow;
    } else {
      addToast(w, 'No berries here yet — they regrow.');
      audio.fail();
    }
  } else if (target.kind === 'hole') {
    p.swingKind = 'fish';
    // Fishing is a hold, not a swing; the swing just nudges the line.
    p.fishingHole = n;
  } else if (target.kind === 'hare') {
    p.swingKind = 'chop';
    audio.chop();
    w.inv.meat += 1; w.haresCaught += 1; w.score += CFG.scorePerHare;
    addFloater(w, n.x, n.y - 20, '+1 Meat', '#ffb08a');
    w.hares.splice(w.hares.indexOf(n), 1);
  } else if (target.kind === 'wolf') {
    p.swingKind = 'fight';
    const dmg = p.axe ? CFG.axeDamage : CFG.handDamage;
    n.hp -= dmg; audio.chop(); w.shake = Math.max(w.shake, 5);
    addFloater(w, n.x, n.y - 20, `-${dmg}`, '#ff6b5e');
    if (n.hp <= 0) {
      w.wolves.splice(w.wolves.indexOf(n), 1);
      w.wolvesBeaten += 1; w.score += CFG.scorePerWolf;
      addToast(w, 'Wolf driven off! +60');
      audio.wolfDie();
    }
  }
}

function tryCraft(w, audio, id) {
  const recipe = CFG.recipes.find((r) => r.id === id);
  if (!recipe) return;
  for (const [k, v] of Object.entries(recipe.cost)) {
    if ((w.inv[k] || 0) < v) { addToast(w, `Need ${v} ${k} for ${recipe.name}.`); audio.fail(); return; }
  }
  if (id === 'axe' && w.player.axe) { addToast(w, 'You already carry the Stone Axe.'); return; }
  if (id === 'stew' && !fireNear(w, w.player.x, w.player.y, 60)) {
    addToast(w, 'Cook stew at a lit campfire.'); audio.fail(); return;
  }
  if (id === 'fire' || id === 'wall') {
    w.placing = id;
    w.craftOpen = false;
    addToast(w, id === 'fire' ? 'Click the ground to place the campfire.' : 'Click the ground to raise the snow wall.');
    return;
  }
  for (const [k, v] of Object.entries(recipe.cost)) w.inv[k] -= v;
  if (id === 'axe') w.player.axe = true;
  if (id === 'torch') w.player.torchT = CFG.torchSeconds;
  if (id === 'stew') { w.player.hunger = clamp(w.player.hunger + CFG.foodStew, 0, 100); w.player.warmth = clamp(w.player.warmth + CFG.stewWarmth, 0, 100); }
  w.stats.crafts++;
  w.score += 20;
  addToast(w, `${recipe.name} ready.`);
  audio.craft();
}

function placeItem(w, audio, wx, wy) {
  const p = w.player;
  const id = w.placing;
  if (!id) return;
  if (dist(p.x, p.y, wx, wy) > 340) { addToast(w, 'Too far — place it closer.'); return; }
  const recipe = CFG.recipes.find((r) => r.id === id);
  for (const [k, v] of Object.entries(recipe.cost)) {
    if ((w.inv[k] || 0) < v) { addToast(w, `Need ${v} ${k}.`); audio.fail(); w.placing = null; return; }
  }
  for (const [k, v] of Object.entries(recipe.cost)) w.inv[k] -= v;
  if (id === 'fire') {
    w.fires.push({ x: wx, y: wy, r: 170, age: 0, lit: true, kindling: 0 });
    addToast(w, 'Campfire lit — warmth, healing, and wolves keep their distance.');
    addFloater(w, wx, wy - 30, 'Campfire lit!', '#ffb347');
  } else {
    w.walls.push({ x: Math.round(wx / 48) * 48, y: Math.round(wy / 48) * 48, hp: CFG.wallHp });
    addToast(w, 'Snow wall raised.');
  }
  w.stats.crafts++;
  w.score += 20;
  audio.craft();
  w.placing = null;
}

function eat(w, audio, kind) {
  const p = w.player;
  if (kind === 'berries' && w.inv.berries > 0) {
    w.inv.berries -= 1;
    p.hunger = clamp(p.hunger + CFG.foodBerries, 0, 100);
    addFloater(w, p.x, p.y - 30, `+${CFG.foodBerries} food`, '#ff7d9c');
    audio.eat();
  } else if (kind === 'meat') {
    if (w.inv.meat > 0) {
      w.inv.meat -= 1;
      p.hunger = clamp(p.hunger + CFG.foodMeat, 0, 100);
      addFloater(w, p.x, p.y - 30, `+${CFG.foodMeat} food`, '#ffb08a');
      audio.eat();
    } else if (w.inv.fish > 0) {
      w.inv.fish -= 1;
      p.hunger = clamp(p.hunger + CFG.foodFish, 0, 100);
      addFloater(w, p.x, p.y - 30, `+${CFG.foodFish} food (raw fish)`, '#9fd8ff');
      audio.eat();
    } else {
      addToast(w, 'Nothing to eat — gather berries, fish, or hunt hares.');
      audio.fail();
    }
  }
}

// ---- wolves, hares, weather --------------------------------------------------
function spawnNightWolves(w, audio) {
  const count = 1 + w.day;
  for (let i = 0; i < count; i++) {
    const a = w.rng.range(0, TAU);
    const r = w.rng.range(620, 780);
    const x = clamp(w.player.x + Math.cos(a) * r, 60, CFG.worldW - 60);
    const y = clamp(w.player.y + Math.sin(a) * r, 60, CFG.worldH - 60);
    w.wolves.push({ x, y, hp: CFG.wolfHp, attackT: 0, strafe: w.rng.pick([-1, 1]), howlT: 0 });
  }
  addToast(w, `Night ${w.day} — ${count} wolves are hunting you!`);
  audio.howl();
}

function updateWolves(w, audio, dt) {
  const p = w.player;
  for (const wolf of [...w.wolves]) {
    wolf.attackT -= dt;
    const d = dist(wolf.x, wolf.y, p.x, p.y);
    const fire = fireNear(w, wolf.x, wolf.y, 0);
    if (w.phase === 'day' && w.day > 1) {
      // Dawn: the pack melts back into the treeline.
      const a = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      wolf.x += Math.cos(a) * CFG.wolfSpeed * 1.2 * dt;
      wolf.y += Math.sin(a) * CFG.wolfSpeed * 1.2 * dt;
      if (dist(wolf.x, wolf.y, p.x, p.y) > 900) w.wolves.splice(w.wolves.indexOf(wolf), 1);
      continue;
    }
    if (fire && d < CFG.wolfFireRadius + 40) {
      // Circle the firelight, snarling, waiting for a gap.
      const a = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      const target = CFG.wolfFireRadius + 30;
      const radial = d < target ? 1 : -1;
      wolf.x += (Math.cos(a) * radial * 60 + Math.cos(a + Math.PI / 2) * wolf.strafe * 70) * dt;
      wolf.y += (Math.sin(a) * radial * 60 + Math.sin(a + Math.PI / 2) * wolf.strafe * 70) * dt;
      if (w.rng.chance(0.002)) wolf.strafe *= -1;
      continue;
    }
    // Chew through a wall that stands between wolf and prey.
    const wall = wallNear(w, wolf.x, wolf.y, 42);
    if (wall && d > 60) {
      wall.hp -= CFG.wallChewPerSec * dt;
      if (wall.hp <= 0) {
        w.walls.splice(w.walls.indexOf(wall), 1);
        addToast(w, 'A wolf broke through your wall!');
        audio.rock();
      }
      continue;
    }
    const a = Math.atan2(p.y - wolf.y, p.x - wolf.x);
    wolf.x += Math.cos(a) * CFG.wolfSpeed * dt;
    wolf.y += Math.sin(a) * CFG.wolfSpeed * dt;
    if (d < 30 && wolf.attackT <= 0) {
      wolf.attackT = CFG.wolfAttackCooldown;
      p.hp -= CFG.wolfDamage;
      p.hurtT = 0.4;
      w.shake = Math.max(w.shake, 7);
      const ka = Math.atan2(p.y - wolf.y, p.x - wolf.x);
      p.x += Math.cos(ka) * 26;
      p.y += Math.sin(ka) * 26;
      addFloater(w, p.x, p.y - 30, `-${CFG.wolfDamage}`, '#ff6b5e');
      audio.hurt();
    }
  }
}

function updateHares(w, dt) {
  const p = w.player;
  for (const h of w.hares) {
    h.hopT -= dt;
    const d = dist(h.x, h.y, p.x, p.y);
    if (d < 110) {
      const a = Math.atan2(h.y - p.y, h.x - p.x);
      h.x += Math.cos(a) * 260 * dt;
      h.y += Math.sin(a) * 260 * dt;
      h.fleeT = 0.5;
    } else if (h.hopT <= 0) {
      h.hopT = w.rng.range(0.6, 2.2);
      h.dir = w.rng.range(0, TAU);
      h.x += Math.cos(h.dir) * w.rng.range(10, 50);
      h.y += Math.sin(h.dir) * w.rng.range(10, 50);
    }
    h.x = clamp(h.x, 40, CFG.worldW - 40);
    h.y = clamp(h.y, 40, CFG.worldH - 40);
  }
  w.hareTimer -= dt;
  if (w.hareTimer <= 0 && w.hares.length < 6) {
    w.hareTimer = 18;
    const a = w.rng.range(0, TAU);
    w.hares.push({ x: clamp(p.x + Math.cos(a) * 500, 60, CFG.worldW - 60), y: clamp(p.y + Math.sin(a) * 500, 60, CFG.worldH - 60), vx: 0, vy: 0, hopT: 0, dir: 0, fleeT: 0 });
  }
}

function updateBlizzard(w, audio, dt) {
  const b = w.blizzard;
  if (b.state === 'none') {
    b.nextRoll -= dt;
    if (b.nextRoll <= 0) {
      b.nextRoll = w.rng.range(28, 55);
      if (w.rng.chance(0.55)) {
        b.state = 'warn';
        b.t = CFG.blizzardWarnSeconds;
        setBanner(w, 'BLIZZARD COMING', 'Get to a campfire or behind a wall — the cold bites hard out here.');
        audio.howl();
      }
    }
  } else if (b.state === 'warn') {
    b.t -= dt;
    if (b.t <= 0) {
      b.state = 'active';
      b.duration = w.rng.range(CFG.blizzardMinSeconds, CFG.blizzardMaxSeconds);
      b.t = b.duration;
    }
  } else {
    b.t -= dt;
    if (b.t <= 0) b.state = 'none';
  }
}

// ---- the frame ---------------------------------------------------------------
export function updateWorld(w, input, audio, dt) {
  const p = w.player;
  if (w.over) return;
  dt = Math.min(dt, 0.05);

  // Crafting menu.
  if (input.wasPressed('KeyC')) { w.craftOpen = !w.craftOpen; w.placing = null; audio.pickup(); }
  if (w.placing && input.wasPressed('Escape')) w.placing = null;
  if (w.craftOpen) {
    for (const r of CFG.recipes) {
      if (input.wasPressed(`Digit${r.key}`)) tryCraft(w, audio, r.id);
    }
    if (input.wasPressed('Escape')) w.craftOpen = false;
  }

  // Movement.
  let mx = 0, my = 0;
  if (input.down('KeyW') || input.down('ArrowUp')) my -= 1;
  if (input.down('KeyS') || input.down('ArrowDown')) my += 1;
  if (input.down('KeyA') || input.down('ArrowLeft')) mx -= 1;
  if (input.down('KeyD') || input.down('ArrowRight')) mx += 1;
  const wantSprint = (input.down('ShiftLeft') || input.down('ShiftRight')) && p.hunger > 5;
  p.sprinting = wantSprint && (mx !== 0 || my !== 0);
  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    mx /= len; my /= len;
    p.facing = Math.atan2(my, mx);
    p.moving = true;
    const speed = p.sprinting ? CFG.sprintSpeed : CFG.walkSpeed;
    p.x += mx * speed * dt;
    p.y += my * speed * dt;
    if (p.sprinting) p.hunger = clamp(p.hunger - CFG.sprintHungerPerSec * dt, 0, 100);
    p.stepT -= dt;
    if (p.stepT <= 0) {
      p.stepT = 0.14;
      w.footprints.push({ x: p.x, y: p.y, t: 7 });
      if (w.footprints.length > 140) w.footprints.shift();
    }
  } else {
    p.moving = false;
  }
  p.x = clamp(p.x, 30, CFG.worldW - 30);
  p.y = clamp(p.y, 30, CFG.worldH - 30);

  // Collide with solid nodes (trees, rocks, walls).
  const solids = [];
  for (const t of w.trees) solids.push({ x: t.x, y: t.y, r: 22 });
  for (const r of w.rocks) solids.push({ x: r.x, y: r.y, r: 24 });
  for (const s of w.walls) solids.push({ x: s.x, y: s.y, r: 26 });
  for (const s of solids) {
    const d = dist(p.x, p.y, s.x, s.y);
    const min = s.r + CFG.playerRadius - 4;
    if (d < min && d > 0.01) {
      p.x = s.x + ((p.x - s.x) / d) * min;
      p.y = s.y + ((p.y - s.y) / d) * min;
    }
  }

  // Face the mouse when it is held still-ish: facing follows movement, or the
  // nearest node when the player presses E / clicks.
  if (input.mouse.clicked && !w.craftOpen) {
    const wx = w.cam.x + input.mouse.x;
    const wy = w.cam.y + input.mouse.y;
    if (w.placing) {
      placeItem(w, audio, wx, wy);
    } else {
      p.facing = Math.atan2(wy - p.y, wx - p.x);
      swingAt(w, audio);
    }
  }
  if (input.wasPressed('KeyE')) swingAt(w, audio);
  if (input.wasPressed('KeyQ')) eat(w, audio, 'berries');
  if (input.wasPressed('KeyF')) eat(w, audio, 'meat');
  if (input.wasPressed('KeyM')) { audio.setMuted(!audio.isMuted()); addToast(w, audio.isMuted() ? 'Sound off.' : 'Sound on.'); }

  // Fishing: hold E beside a hole.
  const nearHole = w.holes.find((h) => dist(p.x, p.y, h.x, h.y) < 64 && h.cooldown <= 0);
  if (nearHole && input.down('KeyE')) {
    p.fishingHole = nearHole;
    p.fishT += dt;
    if (p.fishT >= CFG.fishTime) {
      p.fishT = 0;
      nearHole.cooldown = CFG.fishHoleCooldown;
      w.inv.fish += 1; w.gathered += 1; w.score += CFG.scorePerGather;
      addFloater(w, nearHole.x, nearHole.y - 24, '+1 Fish', '#9fd8ff');
      audio.splash();
    }
  } else {
    p.fishT = 0;
    p.fishingHole = null;
  }
  for (const h of w.holes) h.cooldown = Math.max(0, h.cooldown - dt);

  // The old campfire: light it with 2 wood the first time you stand by it.
  const oldFire = w.fires[0];
  if (oldFire && !oldFire.lit && dist(p.x, p.y, oldFire.x, oldFire.y) < 90) {
    if (w.inv.wood >= 2) {
      w.inv.wood -= 2;
      oldFire.lit = true;
      addToast(w, 'The old campfire is lit again. Stay close — the night is coming.');
      addFloater(w, oldFire.x, oldFire.y - 40, 'Fire lit!', '#ffb347');
      audio.craft();
    }
  }

  // Timers.
  p.swingT = Math.max(0, p.swingT - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);
  p.torchT = Math.max(0, p.torchT - dt);
  w.shake = Math.max(0, w.shake - dt * 22);
  w.banner.t = Math.max(0, w.banner.t - dt);
  for (const t of w.trees) t.shakeT = Math.max(0, t.shakeT - dt);
  for (const r of w.rocks) r.shakeT = Math.max(0, r.shakeT - dt);
  for (const b of w.bushes) {
    if (b.berries === 0) {
      b.regrow -= dt;
      if (b.regrow <= 0) b.berries = w.rng.int(2, 4);
    }
  }
  for (const f of w.footprints) f.t -= dt;
  w.footprints = w.footprints.filter((f) => f.t > 0);
  for (const f of w.floaters) f.t -= dt;
  w.floaters = w.floaters.filter((f) => f.t > 0);
  for (const t of w.toasts) t.t -= dt;
  w.toasts = w.toasts.filter((t) => t.t > 0);

  // Needs.
  const blizz = w.blizzard.state === 'active';
  const nearFire = fireNear(w, p.x, p.y, 30);
  const nearWall = wallNear(w, p.x, p.y, 150);
  let drain = w.phase === 'night' ? CFG.warmthDrainNight : CFG.warmthDrainDay;
  if (blizz) drain = CFG.warmthDrainBlizzard;
  p.warmth = clamp(p.warmth - drain * dt, 0, 100);
  if (nearFire) p.warmth = clamp(p.warmth + CFG.warmthNearFire * dt, 0, 100);
  if (nearWall && !nearFire) p.warmth = clamp(p.warmth + 8 * dt, 0, 100);
  if (p.torchT > 0) p.warmth = clamp(p.warmth + CFG.warmthTorch * dt, 0, 100);
  p.hunger = clamp(p.hunger - CFG.hungerDrain * dt, 0, 100);
  if (p.warmth <= 0) p.hp -= CFG.freezeHealthDrain * dt;
  if (p.hunger <= 0) p.hp -= CFG.starveHealthDrain * dt;
  if (nearFire && p.warmth > 55 && p.hp < 100) p.hp = clamp(p.hp + CFG.fireHealPerSec * dt, 0, 100);
  if (p.hp <= 0) {
    p.hp = 0;
    w.over = true;
    w.won = false;
    w.endReason = p.warmth <= 0 ? 'The cold took you on the white snow.' : 'Hunger took you before rescue came.';
    return;
  }

  // Day / night.
  w.timeInPhase += dt;
  const phaseLen = w.phase === 'day' ? CFG.dayLength : CFG.nightLength;
  if (w.timeInPhase >= phaseLen) {
    w.timeInPhase = 0;
    if (w.phase === 'day') {
      w.phase = 'night';
      w.nightSpawned = true;
      spawnNightWolves(w, audio);
      setBanner(w, `NIGHT ${w.day} — WOLVES OUT`, 'Stay in the firelight. Walls hold them back for a while.');
    } else {
      w.phase = 'day';
      w.day += 1;
      w.score += CFG.scorePerDay;
      if (w.day >= CFG.rescueDay) {
        w.over = true;
        w.won = true;
        w.endReason = 'Rescue at dawn.';
        return;
      }
      setBanner(w, `DAY ${w.day} — YOU MADE IT`, `Rescue comes at dawn of Day ${CFG.rescueDay}. ${CFG.rescueDay - w.day} night${CFG.rescueDay - w.day === 1 ? '' : 's'} left.`);
    }
  }

  updateBlizzard(w, audio, dt);
  updateWolves(w, audio, dt);
  updateHares(w, dt);

  // Hint line: the one action the player can take right now.
  const near = nearestNode(w, p.x, p.y, CFG.gatherRange + 40);
  if (w.placing) w.hint = 'Click the ground to place — right-click / C to cancel.';
  else if (w.craftOpen) w.hint = 'Press 1–5 to craft, C or Esc to close.';
  else if (nearHole && input.down('KeyE')) w.hint = `Fishing… ${Math.ceil(CFG.fishTime - p.fishT)}s — hold E.`;
  else if (nearHole) w.hint = 'Hold E — fish the ice hole.';
  else if (near && near.kind === 'tree') w.hint = 'E / Click — chop the pine.';
  else if (near && near.kind === 'rock') w.hint = 'E / Click — break the rock.';
  else if (near && near.kind === 'bush') w.hint = near.node.berries > 0 ? 'E / Click — pick berries.' : 'Berries regrow here.';
  else if (near && near.kind === 'hare') w.hint = 'E / Click — catch the hare.';
  else if (near && near.kind === 'wolf') w.hint = 'E / Click — fight! An axe hits harder.';
  else if (oldFire && !oldFire.lit && dist(p.x, p.y, oldFire.x, oldFire.y) < 130) w.hint = 'Stand by the cold campfire with 2 wood to light it.';
  else if (w.phase === 'night') w.hint = 'Night — stay in the firelight. Wolves fear it.';
  else if (blizz) w.hint = 'Blizzard! Get to the fire.';
  else w.hint = 'WASD move · E gather · Q eat berries · F eat meat · C craft';

  // Camera follows the player.
  const tx = clamp(p.x - CFG.viewW / 2, 0, CFG.worldW - CFG.viewW);
  const ty = clamp(p.y - CFG.viewH / 2, 0, CFG.worldH - CFG.viewH);
  w.cam.x += (tx - w.cam.x) * Math.min(1, dt * 6);
  w.cam.y += (ty - w.cam.y) * Math.min(1, dt * 6);
  if (w.shake > 0) {
    w.cam.x += (Math.random() - 0.5) * w.shake;
    w.cam.y += (Math.random() - 0.5) * w.shake;
  }

  // Wind audio follows the weather.
  audio.setWind(blizz ? 1 : w.phase === 'night' ? 0.45 : 0.22);
  audio.crackle(dt, !!nearFire);
}

export function phaseProgress(w) {
  const len = w.phase === 'day' ? CFG.dayLength : CFG.nightLength;
  return clamp(w.timeInPhase / len, 0, 1);
}

export function clockLabel(w) {
  // Day runs 06:00–18:00, night 18:00–06:00.
  const prog = phaseProgress(w);
  let mins;
  if (w.phase === 'day') mins = 6 * 60 + prog * 12 * 60;
  else mins = 18 * 60 + prog * 12 * 60;
  mins %= 24 * 60;
  const h = Math.floor(mins / 60);
  const m = Math.floor(mins % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
