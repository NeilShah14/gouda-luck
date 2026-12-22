/* All sound is synthesised, so there is nothing to download. The tune is an original little waltz. */
(function () {
  let A, out, music, on = true, next = 0, beat = 0, playing = false;
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  function start() { if (!A) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; A = new C(); out = A.createGain(); out.gain.value = on ? 0.5 : 0; out.connect(A.destination); music = A.createGain(); music.gain.value = 0.32; music.connect(out); } if (A.state !== 'running') A.resume().catch(() => {}); }
  function note(f, d, type = 'sine', v = 0.3, to = f, at = 0, dest = out) { if (!A) return; const t = Math.max(A.currentTime, at), o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(dest); o.start(t); o.stop(t + d + 0.03); }
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const CH = [[48, 64, 67], [45, 64, 69], [53, 65, 69], [55, 62, 71]], TUNE = [76, 0, 79, 84, 83, 79, 81, 0, 76, 72, 74, 76, 77, 81, 84, 81, 0, 77, 79, 83, 86, 83, 79, 74];
  const SFX = {
    jump: () => note(340, 0.18, 'triangle', 0.3, 720), land: () => note(150, 0.1, 'sine', 0.3, 80), boing: () => { note(180, 0.4, 'triangle', 0.4, 900); note(260, 0.3, 'sine', 0.2, 1100); },
    coin: m => note(hz(76 + SCALE[Math.min(10, m.streak >> 1)]), 0.16, 'triangle', 0.22), heal: () => [72, 76, 79, 84].forEach((n, i) => note(hz(n), 0.25, 'triangle', 0.25, hz(n), A && A.currentTime + i * 0.07)),
    splash: () => note(900, 0.25, 'sine', 0.2, 200), hit: () => { note(220, 0.25, 'square', 0.16, 70); note(1200, 0.2, 'triangle', 0.25, 500); }, melted: () => note(500, 0.5, 'sawtooth', 0.14, 90),
    fall: () => note(800, 0.5, 'triangle', 0.25, 120), bubble: () => note(300, 0.4, 'sine', 0.3, 900), dead: () => [67, 64, 60, 55].forEach((n, i) => note(hz(n), 0.35, 'triangle', 0.3, hz(n), A && A.currentTime + i * 0.16)),
    grab: m => note(hz(64 + m.stuck.length * 2), 0.14, 'triangle', 0.28, hz(71 + m.stuck.length * 2)), bank: () => [79, 84, 91].forEach((n, i) => note(hz(n), 0.35, 'sine', 0.28, hz(n), A && A.currentTime + i * 0.06)), served: () => [72, 76, 79, 84, 88].forEach((n, i) => note(hz(n), 0.25, 'triangle', 0.25, hz(n), A && A.currentTime + i * 0.07)),
    order: () => { note(1400, 0.3, 'sine', 0.2); note(1400, 0.4, 'sine', 0.2, 1400, A && A.currentTime + 0.14); }, block: () => { note(300, 0.2, 'triangle', 0.35, 500); note(140, 0.2, 'sine', 0.3, 90); }, swing: () => note(260, 0.6, 'triangle', 0.3, 1000), boost: () => note(220, 0.6, 'sawtooth', 0.13, 1300), snap: () => note(600, 0.3, 'triangle', 0.25, 160), drop: () => note(420, 0.3, 'triangle', 0.2, 140),
    level: () => [60, 64, 67, 72, 76].forEach((n, i) => note(hz(n), 0.3, 'triangle', 0.28, hz(n), A && A.currentTime + i * 0.08)),
  };
  /* tempo follows the game speed; notes are only ever queued a quarter second ahead */
  function tick(speed) { if (!A || !playing || A.state !== 'running') return; if (next < A.currentTime) next = A.currentTime + 0.05; while (next < A.currentTime + 0.25) { const st = 0.2 - (speed - 10) * 0.0045, bar = Math.floor(beat / 6) % 4, i = beat % 6, c = CH[bar]; if (i === 0) note(hz(c[0]), 0.28, 'triangle', 0.5, hz(c[0]), next, music); if (i === 2 || i === 4) { note(hz(c[1]), 0.14, 'triangle', 0.18, hz(c[1]), next, music); note(hz(c[2]), 0.14, 'triangle', 0.18, hz(c[2]), next, music); } const n = TUNE[beat % 24]; if (n && Math.floor(beat / 24) % 4 !== 3) note(hz(n - 12 * (Math.floor(beat / 48) % 2)), 0.22, 'sine', 0.3, hz(n - 12 * (Math.floor(beat / 48) % 2)), next, music); next += st; beat = (beat + 1) % 9600; } }
  window.Snd = { start, tick, play: (k, m) => A && on && SFX[k] && SFX[k](m), music: v => { playing = v; }, toggle: () => { on = !on; if (out) out.gain.value = on ? 0.5 : 0; return on; }, set: v => { on = v; }, sleep: () => A && A.suspend().catch(() => {}) };
})();
