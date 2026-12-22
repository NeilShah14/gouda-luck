/* Gouda Luck: input, screens, saving and the main loop. */
(function () {
  const $ = i => document.getElementById(i), { Sim, bot, STEP } = GL;
  const KEY = 'gouda-luck-1'; let save = { xp: 0, best: 0, map: 'pizza', snd: true };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };
  /* level n starts at 60 * n * (n - 1) xp; a run earns a tenth of its score */
  const need = n => 60 * n * (n - 1), level = x => { let n = 1; while (need(n + 1) <= x) n++; return n; };

  let view; try { view = new View($('c')); } catch (e) { $('play').textContent = 'This browser has no 3D graphics'; $('play').disabled = true; throw e; }
  if (!MAPS[save.map] || MAPS[save.map].need > level(save.xp)) save.map = 'pizza'; view.setMap(save.map); Snd.set(save.snd); $('snd').textContent = save.snd ? 'Sound on' : 'Sound off';
  let m, state = 'title', acc = 0, last = 0, said = {}, mile = 0;
  const seed = () => (Math.random() * 4294967295) >>> 0;
  const fresh = o => { for (const e of [...view.live.values()]) view.free(e); view.live.clear(); m = new Sim(seed(), { map: save.map, ...o }); view.setWheel(m.wheel); };
  const demo = () => fresh({ god: true, keep: 42, calm: true });
  const show = id => { for (const s of ['title', 'paused', 'over']) $(s).hidden = s !== id; $('hud').hidden = state === 'title'; };

  const cheese = '<svg viewBox="0 0 38 36"><path d="M3 21 27 5q8 3 8 14v4z" fill="#ffd75e" stroke="#4a1f1a" stroke-width="3" stroke-linejoin="round"/><path d="M3 21h32v10H3z" fill="#ffc02e" stroke="#4a1f1a" stroke-width="3" stroke-linejoin="round"/><circle cx="13" cy="26" r="2.6" fill="#d98f17"/><circle cx="25" cy="15" r="2.8" fill="#e5a024"/><circle cx="27" cy="27" r="2" fill="#d98f17"/></svg>';
  const maki = '<svg viewBox="0 0 38 36"><circle cx="19" cy="18" r="15.5" fill="#23493c" stroke="#4a1f1a" stroke-width="3"/><circle cx="19" cy="18" r="11" fill="#fffaf0"/><circle cx="16" cy="16" r="4.4" fill="#ff8559"/><circle cx="23" cy="17" r="3.6" fill="#7cc36a"/><circle cx="19" cy="22.500" r="3.200" fill="#ffd24d"/></svg>';
  const I = d => `<svg viewBox="0 0 32 32" aria-hidden="true">${d}</svg>`, st = 'stroke="#4a1f1a" stroke-width="2.500" stroke-linejoin="round"';
  const ICON = {
    olive: I(`<circle cx="16" cy="16" r="11.500" fill="#5d4a75" ${st}/><circle cx="16" cy="16" r="4" fill="#fff1d8" ${st}/>`), basil: I(`<path d="M16 28C4 24 4 12 14 6q6 8 2 22z" fill="#4caf50" ${st}/><path d="M16 28c-2-12 4-18 12-18 1 10-4 17-12 18z" fill="#7bd675" ${st}/>`),
    mushroom: I(`<path d="M12 16h8v9q-4 4-8 0z" fill="#fff" ${st}/><path d="M4 17Q5 5 16 5t12 12z" fill="#dcb98f" ${st}/>`), shrimp: I(`<path d="M25 25C8 28 3 12 14 6q10-3 13 6-7-2-9 3 1 5 7 5z" fill="#ff8a66" ${st}/><path d="M11 9l5 5M7 17l7-1M12 25l4-6" stroke="#fff1e6" stroke-width="2.500"/>`),
    cucumber: I(`<circle cx="16" cy="16" r="11.500" fill="#3f8f45" ${st}/><circle cx="16" cy="16" r="8" fill="#d3f0bf"/><g fill="#7cb868"><circle cx="16" cy="12" r="1.500"/><circle cx="12.500" cy="18" r="1.500"/><circle cx="19.500" cy="18" r="1.500"/></g>`), egg: I(`<rect x="4" y="9" width="24" height="15" rx="5" fill="#ffd24d" ${st}/><rect x="13" y="8" width="6" height="17" fill="#24453a" ${st}/>`),
    shield: I(`<circle cx="16" cy="16" r="10" fill="none" stroke="#4a1f1a" stroke-width="9"/><circle cx="16" cy="16" r="10" fill="none" stroke="#e79a48" stroke-width="5"/>`), string: I(`<path d="M10 3q-5 9 2 13t1 13M20 3q5 8-1 13t2 13" fill="none" stroke="#4a1f1a" stroke-width="7"/><path d="M10 3q-5 9 2 13t1 13M20 3q5 8-1 13t2 13" fill="none" stroke="#fff4d6" stroke-width="3.500"/>`),
    wrap: I(`<rect x="6" y="5" width="20" height="22" rx="3" fill="#2d5a4a" ${st}/><path d="M10 11h8M13 17h9M10 22h6" stroke="#6fa58e" stroke-width="2"/>`), ginger: I(`<path d="M5 20q0-12 11-13t11 11q-5-6-9-2t-6 9q-6 1-7-5z" fill="#ffb3c4" ${st}/>`),
  };
  const POWER = { shield: ['Crust shield', 'Blocks one hit'], string: ['Mozzarella string', 'Saves your next fall'], wrap: ['Nori wrap', 'No unraveling'], ginger: ['Ginger', 'Everything slows down'] };
  function menu() {
    const L = level(save.xp);
    $('maps').innerHTML = Object.entries(MAPS).map(([k, d]) => `<button id="map-${k}" data-k="${k}" aria-pressed="${k === save.map}" ${d.need > L ? 'disabled' : ''}>${d.name}<small>${d.need > L ? 'Unlocks at level ' + d.need : k === save.map ? 'Selected' : 'Tap to choose'}</small></button>`).join('');
    document.querySelectorAll('.lv').forEach(e => e.textContent = 'Level ' + L);
    document.querySelectorAll('.xb').forEach(e => e.style.transform = `scaleX(${(save.xp - need(L)) / (need(L + 1) - need(L))})`);
    document.querySelectorAll('.nx').forEach(e => e.textContent = save.best ? 'Best ' + save.best.toLocaleString() : '');
  }
  $('maps').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; save.map = b.dataset.k; store(); view.setMap(save.map); demo(); menu(); };

  function play() { Snd.start(); fresh({}); $('lives').innerHTML = (save.map === 'sushi' ? maki : cheese).repeat(3); shown = {}; acc = 0; said = {}; mile = 0; state = 'run'; Snd.music(true); show(''); say('Drag to balance'); if (document.activeElement) document.activeElement.blur(); }
  function title() { state = 'title'; Snd.music(false); demo(); menu(); show('title'); }
  function pause() { if (state !== 'run') return; state = 'pause'; Snd.music(false); show('paused'); }
  function resume() { Snd.start(); Snd.music(true); state = 'run'; last = 0; show(''); }
  function over() {
    state = 'over'; Snd.music(false); const sc = m.score, before = level(save.xp), record = sc > save.best; save.best = Math.max(save.best, sc); save.xp += Math.round(sc / 10); save.runs = (save.runs || 0) + 1; store(); const L = level(save.xp);
    const un = Object.values(MAPS).find(d => d.need > before && d.need <= L); if (L > before) Snd.play('level');
    $('oh').textContent = un ? 'New map unlocked!' : L > before ? 'Level up!' : record ? 'New best!' : 'Nothing but crumbs';
    $('os').textContent = sc.toLocaleString(); $('ob').textContent = un ? un.name + ' is waiting in the menu.' : `Taken out by ${m.cause}.`;
    $('stats').innerHTML = [[Math.floor(m.s).toLocaleString(), 'metres'], [m.coins, 'crumbs'], [m.banked, 'toppings'], [m.orders, m.orders === 1 ? 'order' : 'orders']].map(([a, b]) => `<div><b class="big">${a}</b>${b}</div>`).join(''); menu(); setTimeout(() => state === 'over' && show('over'), 900);
  }
  $('play').onclick = $('again').onclick = play; $('pause').onclick = pause; $('resume').onclick = resume; $('quit').onclick = $('menu').onclick = title;
  $('snd').onclick = () => { Snd.start(); save.snd = Snd.toggle(); store(); $('snd').textContent = save.snd ? 'Sound on' : 'Sound off'; };
  function say(t) { const e = $('say'); e.textContent = t; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }
  const once = (k, t) => { if (!said[k]) { said[k] = 1; say(t); } };

  function ticket() {
    const q = m.order, k = q ? q.id + ':' + q.need.join() : ''; if (shown.t === k) return; const isNew = q && !String(shown.t || '').startsWith(q.id + ':'); shown.t = k; const e = $('ticket'); e.classList.toggle('on', !!q); if (!q) return;
    e.innerHTML = `<b class="big">Order</b>${q.need.map((n, i) => n ? `<span>${ICON[MAPS[m.map].tops[i]]}${n}</span>` : '').join('')}${q.slice ? '<small>+1 life</small>' : ''}`; e.classList.remove('new', 'tick'); void e.offsetWidth; e.classList.add(isNew ? 'new' : 'tick');
  }
  function badges() {
    const a = []; if (m.shield) a.push(['shield', 1]); if (m.string) a.push(['string', 1]); if (m.wrap > 0) a.push(['wrap', m.wrap / 14]); if (m.slow > 0) a.push(['ginger', m.slow / 7]);
    const k = a.map(x => x[0]).join(); if (shown.b !== k) { shown.b = k; $('badges').innerHTML = a.map(([n]) => `<div data-p="${n}" role="img" aria-label="${POWER[n][0]}">${ICON[n]}<i></i></div>`).join(''); } a.forEach(([, v], i) => { $('badges').children[i].lastChild.style.transform = `scaleX(${v})`; });
    const c = m.stuck.length ? 'x' + m.mult.toFixed(2).replace(/0$/, '') + ' points' : ''; if (shown.c !== c) { shown.c = c; $('carry').textContent = c; $('carry').hidden = !c; }
    document.body.classList.toggle('slow', m.slow > 0);
  }

  /* ---------- controls ---------- */
  const fingers = new Map(), keys = {}; const cv = $('c');
  cv.addEventListener('pointerdown', e => { if (state !== 'run') return; try { cv.setPointerCapture(e.pointerId); } catch (x) {} if (fingers.size) m.jump(); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), j: fingers.size > 0 }); });
  cv.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f || state !== 'run') return; const w = Math.min(innerWidth, 520); m.steer((e.clientX - f.x) / w * 9.5); f.x = e.clientX;
    if (!f.j && f.y0 - e.clientY > 30) { m.jump(); f.j = true; } if (e.clientY > f.y0 || (f.j && e.clientY > f.y + 8)) { f.y0 = e.clientY; f.j = false; } f.y = f.j ? Math.min(f.y, e.clientY) : e.clientY; });
  const up = e => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (state === 'run' && e.type === 'pointerup' && !f.j && performance.now() - f.t < 230 && Math.hypot(e.clientX - f.x0, e.clientY - f.y0) < 14) m.jump(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  addEventListener('touchmove', e => e.preventDefault(), { passive: false }); addEventListener('gesturestart', e => e.preventDefault());
  addEventListener('keydown', e => { if (/^(Arrow| )/.test(e.key) && !(e.target.closest && e.target.closest('button'))) e.preventDefault(); if (e.repeat) return; keys[e.key] = 1; if (state === 'run' && [' ', 'ArrowUp', 'w'].includes(e.key)) m.jump(); if (e.key === 'Escape' || e.key === 'p') state === 'run' ? pause() : state === 'pause' && resume(); });
  addEventListener('keyup', e => { keys[e.key] = 0; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); Snd.sleep(); } last = 0; });
  addEventListener('resize', () => view.resize());
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); });

  /* ---------- loop: fixed steps for the rules, one draw per frame ---------- */
  let slow = 0, frames = 0, shown = {};
  const put = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } };
  function advance(dt) {
    if (state === 'run' || state === 'title') {
      acc += dt; while (acc >= STEP) { acc -= STEP;
        if (state === 'title' || window.__bot) bot(m, STEP); else { const k = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0); if (k) m.steer(k * 7.5 * STEP); }
        m.step(); if (state === 'title') m.t = Math.min(m.t, 60); }
      for (const e of m.ev) { view.event(e, m); if (state === 'run') { Snd.play(e[0], m); if (navigator.vibrate && e[0] === 'hit') navigator.vibrate(60); if (e[0] === 'splash') once('w', 'Soggy! Hold steady'); if (e[0] === 'grab') { once('g', 'Toppings pull you sideways'); } if (e[0] === 'bank') say('Served! +' + e[2]); if (e[0] === 'order' && !m.orders) once('o', 'New order! Grab the toppings');
        if (e[0] === 'served') say(POWER[e[2]][0] + (e[3] ? ' and a life back!' : '!')); if (e[0] === 'block') say('Shield saved you!'); if (e[0] === 'swing') say('Mozzarella rescue!'); if (e[0] === 'boost') say('Wasabi!'); if (e[0] === 'bubble') say('Oopsie!'); if (e[0] === 'dead') over(); } } m.ev.length = 0;
    }
    if (state === 'run') {
      if (m.s > 32) once('j', 'Swipe up to jump'); const k = Math.floor(m.s / 1000); if (k > mile) { mile = k; say(k + ' km!'); }
      put('score', m.score.toLocaleString()); $('score').style.fontSize = m.score > 99999 ? '30px' : ''; put('coins', m.coins + ' crumbs'); ticket(); badges(); if (m.stuck.length > 2) once('v', 'Roll through a serving window to cash in'); if (shown.l !== m.lives) { shown.l = m.lives; [...$('lives').children].forEach((e, i) => e.classList.toggle('off', i >= m.lives)); }
      $('meltbox').classList.toggle('on', m.melt > 0.12); $('meltbar').firstChild.style.transform = `scaleX(${m.melt})`; put('meltword', m.wheel === 'roll' ? (m.cold ? 'Rolling back up' : m.hot ? 'Unraveling!' : 'Loose') : m.cold ? 'Firming up' : m.hot ? 'Melting!' : 'Gooey');
      Snd.tick(m.speed);
    }
    view.draw(m, state === 'pause' ? 0 : dt, state === 'title');
  }
  function frame(now) { requestAnimationFrame(frame); const raw = last ? (now - last) / 1000 : 0.016; last = now; advance(Math.min(raw, 0.05)); if (raw < 0.2) { frames++; if (raw > 0.024) slow++; } if (frames >= 150) { if (slow > 75) view.slower(); frames = slow = 0; } }
  title(); window.__g = { busy: () => state === 'run' || state === 'pause', advance, play, get m() { return m; }, view, save, title, state: () => state };
  if (!/[?&]still/.test(location.search)) requestAnimationFrame(frame);
})();
