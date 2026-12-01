// Keyboard + mouse, in canvas pixels. Edge-triggered presses are consumed per frame.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false, worldX: 0, worldY: 0 };
  const codeOf = (e) => e.code;

  const onKeyDown = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(codeOf(e));
    keys.add(codeOf(e));
  };
  const onKeyUp = (e) => keys.delete(codeOf(e));
  const rect = () => canvas.getBoundingClientRect();
  const onMove = (e) => {
    const r = rect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  };
  const onDown = (e) => { onMove(e); mouse.down = true; mouse.clicked = true; };
  const onUp = () => { mouse.down = false; };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('mousedown', onDown);
  window.addEventListener('mouseup', onUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    keys,
    mouse,
    down(code) { return keys.has(code); },
    // True once, on the frame the key went down.
    wasPressed(code) { return pressed.has(code); },
    anyPressed(codes) { return codes.some((c) => pressed.has(c)); },
    // World-space mouse, filled in by the main loop once the camera is known.
    endFrame() { pressed.clear(); mouse.clicked = false; },
  };
}
