// All sound is synthesized with WebAudio: wind, fire crackle, chops, howls, blips.
// Nothing is loaded, nothing leaves the page. Fails silent when audio is unavailable.
export function createAudio() {
  let ctx = null;
  let master = null;
  let windSrc = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;
  let crackleTimer = 0;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      // Looping wind: white noise through a low-pass filter.
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      windSrc = ctx.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 320;
      windGain = ctx.createGain();
      windGain.gain.value = 0.05;
      windSrc.connect(windFilter).connect(windGain).connect(master);
      windSrc.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function blip(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    try {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      g.gain.setValueAtTime(vol, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      o.connect(g).connect(master);
      o.start();
      o.stop(ctx.currentTime + dur);
    } catch { /* sound is decoration */ }
  }

  function noiseBurst(dur, vol, freq) {
    if (!ensure() || muted) return;
    try {
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = vol;
      src.connect(f).connect(g).connect(master);
      src.start();
    } catch { /* sound is decoration */ }
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; },
    isMuted() { return muted; },
    setWind(level) {
      if (!ensure()) return;
      try {
        windGain.gain.setTargetAtTime(0.02 + level * 0.16, ctx.currentTime, 0.4);
        windFilter.frequency.setTargetAtTime(240 + level * 700, ctx.currentTime, 0.4);
      } catch { /* ignore */ }
    },
    chop() { noiseBurst(0.09, 0.5, 900); blip(120, 0.08, 'sine', 0.4, 60); },
    rock() { noiseBurst(0.07, 0.4, 500); blip(90, 0.07, 'triangle', 0.35, 55); },
    pickup() { blip(660, 0.09, 'sine', 0.3, 990); },
    eat() { blip(300, 0.12, 'sine', 0.3, 420); blip(420, 0.1, 'sine', 0.2, 560); },
    craft() { blip(520, 0.1, 'triangle', 0.3, 780); blip(780, 0.12, 'triangle', 0.25, 1040); },
    fail() { blip(180, 0.18, 'sawtooth', 0.2, 120); },
    hurt() { blip(200, 0.2, 'sawtooth', 0.35, 90); noiseBurst(0.12, 0.3, 600); },
    wolfDie() { blip(300, 0.3, 'sawtooth', 0.25, 60); },
    howl() {
      // A rising-falling wolf howl: two detuned sines sliding up and down.
      if (!ensure() || muted) return;
      try {
        [620, 631].forEach((f0) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sine';
          const t = ctx.currentTime;
          o.frequency.setValueAtTime(f0, t);
          o.frequency.linearRampToValueAtTime(f0 * 1.35, t + 0.5);
          o.frequency.linearRampToValueAtTime(f0 * 0.9, t + 1.4);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.12, t + 0.3);
          g.gain.linearRampToValueAtTime(0.0001, t + 1.5);
          o.connect(g).connect(master);
          o.start(t);
          o.stop(t + 1.6);
        });
      } catch { /* ignore */ }
    },
    splash() { noiseBurst(0.25, 0.35, 1200); blip(500, 0.2, 'sine', 0.2, 900); },
    // Called every frame: random fire pops when the player is near a campfire.
    crackle(dt, nearFire) {
      if (!ensure() || muted || !nearFire) return;
      crackleTimer -= dt;
      if (crackleTimer <= 0) {
        crackleTimer = 0.08 + Math.random() * 0.35;
        noiseBurst(0.03 + Math.random() * 0.04, 0.1 + Math.random() * 0.15, 2400);
      }
    },
  };
}
