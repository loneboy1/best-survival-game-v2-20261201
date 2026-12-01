// WHITEOUT — main loop, screens, and shot mode for screenshots.
import { CFG } from './config.js';
import { createWorld, updateWorld } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawWorld, drawHUD, drawTitle, drawEnd, drawPaused } from './render.js';
import { buildShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '7') || 7;
const audio = createAudio();
const input = createInput(canvas);

let world;
let mode; // 'title' | 'play' | 'end'
let paused = false;
let time = 0;
let last = performance.now();

if (shotName) {
  // Deterministic screenshot: no audio, no input, a fixed scene.
  const shot = buildShot(shotName, seed);
  world = shot.world;
  mode = shot.mode;
} else {
  world = createWorld(seed);
  mode = 'title';
}

function resize() {
  const w = Math.min(window.innerWidth, 1600);
  const h = Math.min(window.innerHeight, 1000);
  canvas.width = 1280;
  canvas.height = 800;
  void w; void h;
}
window.addEventListener('resize', resize);
resize();

function startGame() {
  audio.unlock();
  world = createWorld((Math.random() * 1e9) | 0);
  mode = 'play';
  paused = false;
}

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  time += dt;

  if (!shotName) {
    if (mode === 'title') {
      if (input.anyPressed(['Enter', 'Space']) || input.mouse.clicked) startGame();
    } else if (mode === 'play') {
      if (input.wasPressed('KeyP')) paused = !paused;
      if (!paused) {
        updateWorld(world, input, audio, dt);
        if (world.over) mode = 'end';
      }
      if (input.wasPressed('KeyR') && world.over) startGame();
    } else if (mode === 'end') {
      if (input.wasPressed('KeyR') || input.anyPressed(['Enter', 'Space'])) startGame();
    }
  }

  // Render.
  ctx.clearRect(0, 0, CFG.viewW, CFG.viewH);
  if (mode === 'title') {
    drawWorld(ctx, world, dt, time);
    drawTitle(ctx, world, time);
  } else if (mode === 'end') {
    drawWorld(ctx, world, dt, time);
    drawEnd(ctx, world, time);
  } else {
    drawWorld(ctx, world, dt, time);
    drawHUD(ctx, world, input);
    if (paused) drawPaused(ctx);
  }

  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
