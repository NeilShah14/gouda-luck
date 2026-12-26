/* Gouda Luck: input, screens, saving and the main loop. */
(function () {
  const $ = i => document.getElementById(i), { Sim, bot, STEP } = GL;
  const KEY = 'gouda-luck-1'; let save = { xp: 0, best: 0, map: 'pizza', snd: true };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };
  /* what this player has met and learned. Anyone arriving from an older version keeps points, best and maps, and gets the new lessons. */
  if (!(save.v >= 4)) { if (save.v !== 3) { let old = 1; while (60 * (old + 1) * old <= save.xp) old++; save.sushi = old >= 3; } Object.assign(save, { v: 4, map: 'pizza', runs: 0, tickets: 0, short: 0, seen: [], learn: {}, hints: {}, pow: {}, course: 0 }); }
  /* version 5: cubes are saved from now on. Earlier ones weren't, so returning players start with a share of what their points say they earned.
     Fire, soy, water and dough work differently now, so those are taught once more. */
  if (save.v !== 5) { const old = ['fire', 'soy', 'wave', 'faucet', 'bounce']; Object.assign(save, { v: 5, cubes: Math.min(1500, Math.round(save.xp * 0.35)), own: [], fit: '', who: 'basil', look: {} }); save.seen = save.seen.filter(k => !old.includes(k)); for (const k of old) delete save.learn[k]; for (const k of ['deliver', 'wait']) delete save.hints[k]; }
  /* the bowling alley now rolls a bowling ball; its old free donut moved to the shop */
  if (save.look && save.look.bowl === 'berry' && !save.own.includes('bowl:berry')) delete save.look.bowl;
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
  /* two weeks away: every hint gets one more showing */
  if (save.last && Date.now() - save.last > 12096e5) { for (const k in save.learn) save.learn[k].ok = Math.min(1, save.learn[k].ok); for (const k in save.hints) save.hints[k] = Math.min(1, save.hints[k]); }
  /* rank n starts at 60 * n * (n - 1) xp; a run earns a tenth of its score */
  const need = n => 60 * n * (n - 1), level = x => { let n = 1; while (need(n + 1) <= x) n++; return n; };

  let view; try { view = new View($('c')); } catch (e) { $('play').textContent = 'This browser has no 3D graphics'; $('play').disabled = true; throw e; }
  const open = k => MAPS[k] && (MAPS[k].need <= level(save.xp) || !!save[k]); if (!open(save.map)) save.map = 'pizza'; view.setMap(save.map); Snd.set(save.snd); $('snd').textContent = save.snd ? 'Sound on' : 'Sound off';
  let m, state = 'title', acc = 0, last = 0, said = {};
  const seed = () => (Math.random() * 4294967295) >>> 0;
  const fresh = o => { for (const e of [...view.live.values()]) view.free(e); view.live.clear(); const old = m; view.follow(old); m = new Sim(seed(), { map: save.map, player: { runs: save.runs, tickets: save.tickets, seen: save.seen, gentle: save.short >= 3 }, ...o }); view.setWheel(m.wheel);
    if (old && old.mode === 'run' && !m.calm) { m.x = m.tx = Math.max(-1, Math.min(1, old.x)); if (old.y > 0.05 && !old.ground) { m.y = old.y; m.vy = old.vy; m.ground = false; } } };
  const demo = () => fresh({ god: true, keep: 42, calm: true }), dress = () => { view.dressUp(save.who, save.fit); view.looks(save.look); };
  const show = id => { for (const s of ['title', 'paused', 'over', 'shop']) $(s).hidden = s !== id; $('hud').hidden = state === 'title'; if (state !== 'run') { $('edge').className = ''; $('card').classList.remove('on'); } };

  const heart = '<svg viewBox="0 0 38 36"><path d="M19 32C2 20 3 5 12 5q5 0 7 5 2-5 7-5c9 0 10 15-7 27z" fill="#ff4f5e" stroke="#4a1f1a" stroke-width="3" stroke-linejoin="round"/><path d="M10 12q1-3 4-3" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>';
  const I = d => `<svg viewBox="0 0 32 32" aria-hidden="true">${d}</svg>`, st = 'stroke="#4a1f1a" stroke-width="2.500" stroke-linejoin="round"';
  const ICON = {
    olive: I(`<circle cx="16" cy="16" r="11.500" fill="#5d4a75" ${st}/><circle cx="16" cy="16" r="4" fill="#fff1d8" ${st}/>`), basil: I(`<path d="M16 28C4 24 4 12 14 6q6 8 2 22z" fill="#4caf50" ${st}/><path d="M16 28c-2-12 4-18 12-18 1 10-4 17-12 18z" fill="#7bd675" ${st}/>`),
    mushroom: I(`<path d="M12 16h8v9q-4 4-8 0z" fill="#fff" ${st}/><path d="M4 17Q5 5 16 5t12 12z" fill="#dcb98f" ${st}/>`), shrimp: I(`<path d="M25 25C8 28 3 12 14 6q10-3 13 6-7-2-9 3 1 5 7 5z" fill="#ff8a66" ${st}/><path d="M11 9l5 5M7 17l7-1M12 25l4-6" stroke="#fff1e6" stroke-width="2.500"/>`),
    cucumber: I(`<circle cx="16" cy="16" r="11.500" fill="#3f8f45" ${st}/><circle cx="16" cy="16" r="8" fill="#d3f0bf"/><g fill="#7cb868"><circle cx="16" cy="12" r="1.500"/><circle cx="12.500" cy="18" r="1.500"/><circle cx="19.500" cy="18" r="1.500"/></g>`), egg: I(`<rect x="4" y="9" width="24" height="15" rx="5" fill="#ffd24d" ${st}/><rect x="13" y="8" width="6" height="17" fill="#24453a" ${st}/>`),
    pepperoni: I(`<circle cx="16" cy="16" r="12" fill="#c93a24" ${st}/><g fill="#ffb199"><circle cx="12" cy="12" r="2"/><circle cx="20" cy="14" r="1.700"/><circle cx="13" cy="20" r="1.700"/><circle cx="19" cy="21" r="2"/></g>`), avocado: I(`<path d="M16 3q5 0 6 8t3 9q0 9-9 9t-9-9q2-1 3-9t6-8z" fill="#4d7a35" ${st}/><path d="M16 8q2 0 3 6t2 7q-1 5-5 5t-5-5q1-1 2-7t3-6z" fill="#dff0a0"/><circle cx="16" cy="20" r="3.600" fill="#8a5a34"/>`),
    cherry: I(`<circle cx="13" cy="20" r="8.500" fill="#e0203f" ${st}/><path d="M14 12q2-8 10-9" fill="none" stroke="#2f7f38" stroke-width="3" stroke-linecap="round"/><circle cx="10" cy="17" r="2" fill="#ff9db0"/>`), sprinkles: I(`<g stroke-width="5" stroke-linecap="round"><path d="M8 8l4 5" stroke="#ff5fa8"/><path d="M21 7l-3 5" stroke="#e0a010"/><path d="M8 21l5-2" stroke="#2f9fe0"/><path d="M20 18l5 3" stroke="#2fb45a"/><path d="M15 26l3-3" stroke="#8a5fe0"/></g>`),
    choc: I(`<path d="M16 4q3 8 9 15 3 9-9 9t-9-9q6-7 9-15z" fill="#6b3a22" ${st}/><path d="M13 14q-3 4-3 7" stroke="#b07a55" stroke-width="2.500" fill="none"/>`), cream: I(`<path d="M16 3q1 5 6 8 4 3 1 6 5 2 4 7-1 4-11 4T5 24q-1-5 4-7-3-3 1-6 5-3 6-8z" fill="#fffdf6" ${st}/>`),
    bumpers: I(`<path d="M7 4v24M25 4v24" stroke="#4a1f1a" stroke-width="8" stroke-linecap="round"/><path d="M7 4v24M25 4v24" stroke="#37d6c8" stroke-width="4" stroke-linecap="round"/><circle cx="16" cy="17" r="5" fill="#ff8fb8" ${st}/>`), lucky: I(`<path d="M16 4c4 0 4 5 3 8 3 5 4 8 1 16h-8c-3-8-2-11 1-16-1-3-1-8 3-8z" fill="#fffdf6" ${st}/><path d="M13 12h6" stroke="#e8402f" stroke-width="2.500"/><path d="M25 5l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="#ffcf3a"/>`),
    shield: I(`<circle cx="16" cy="16" r="10" fill="none" stroke="#4a1f1a" stroke-width="9"/><circle cx="16" cy="16" r="10" fill="none" stroke="#e79a48" stroke-width="5"/>`), string: I(`<path d="M10 3q-5 9 2 13t1 13M20 3q5 8-1 13t2 13" fill="none" stroke="#4a1f1a" stroke-width="7"/><path d="M10 3q-5 9 2 13t1 13M20 3q5 8-1 13t2 13" fill="none" stroke="#fff4d6" stroke-width="3.500"/>`),
    wrap: I(`<rect x="6" y="5" width="20" height="22" rx="3" fill="#2d5a4a" ${st}/><path d="M10 11h8M13 17h9M10 22h6" stroke="#6fa58e" stroke-width="2"/>`), ginger: I(`<path d="M5 20q0-12 11-13t11 11q-5-6-9-2t-6 9q-6 1-7-5z" fill="#ffb3c4" ${st}/>`),
  };
  const POWER = { shield: ['Crust shield', 'Blocks one hit.'], string: ['Mozzarella string', 'Saves you from one fall.'], wrap: ['Nori wrap', 'No unraveling for 14 seconds.'], ginger: ['Ginger', 'Slows everything for 7 seconds.'], bumpers: ['Bumpers up', 'No gutters for 20 seconds.'], lucky: ['Lucky roll', 'A much wider strike zone next time.'] };
  POWER.wrap[1] = 'Soy can\u2019t touch you for 14 seconds.';
  /* eight words at most. Shown until done safely twice, and again after two losses in a row to the same thing. */
  const HINT = {
    drag: 'Drag left and right to balance', jump: 'Tap or swipe up to jump', cruise: 'Steer around the shakers', traps: 'Jump over the traps', hop: 'Jump from disc to disc', slices: 'Pick a slice: left or right',
    pend: 'Steer away from the swing', fire: 'Fire makes you drip. Find ice', baguette: 'Thin path! Small moves', faucet: 'Water washes your toppings off', bounce: 'Bounce up high, or stay low', forks: 'Stay out of the red rings', sway: 'Land on the moving boards',
    balls: 'Dodge the rolling meatballs', cutter: 'Steer around the cutter', bridge: 'Keep hopping or it sinks', pin: 'Jump over the rolling pin', cleave: 'Switch sides between chops', toss: 'Ride the tossed pizzas', tray: 'Lean against the slope', knife: 'Thinnest path! Stay in the middle',
    belt: 'Arrows push you. Push back', plates: 'Jump from plate to plate', soy: 'Soy unrolls you with every jump', paw: 'Dodge the lucky cat', pour: 'Fizz washes your toppings off', spin: 'The tray turns. Steer against it',
    trio: 'Pins are good. Hit them!', rollers: 'Red lane? Ball from behind!', soda: 'Soda is sticky. Steer less', sweep: 'Jump over the sweeper', switch: 'Lane closed! Follow the arrows', oil: 'Aim before the oil', shoes: 'Dodge the stomping shoes', rail: 'Thin rail! Small moves', dark: 'Lights out! Follow the neon', pinch: 'Steer through the green gap', wasabi: 'Wasabi makes you fast!', wave: 'Jump over the soy wave', puffer: 'Go around the pufferfish', sticks: 'Thin path! Small moves', boat: 'Lean against the slope',
    tilt: 'Tilt to steer. Tap to jump', order: 'Collect the toppings on your ticket', grab: 'Toppings pull you sideways', deliver: 'Order ready! Roll through the counter', wait: 'Not ready? Steer around the counter', clear: 'Wrong topping! The counter clears it', wrong: 'Careful, only take what is ordered', earn: 'No hits, and you earn the fondue', earnB: 'No hits earns you aiming arrows', aim: 'Aim just beside the front pin', out: 'Gutter! Tap to hop out', boxes: 'Smash the boxes with your toppings', road: '',
  };
  /* what each challenge is called on the results screen */
  const CALLED = {
    cruise: 'salt shakers', traps: 'mousetraps', hop: 'pepperoni hops', slices: 'the sliced pizza', pend: 'the swinging salami', fire: 'burners and ice', baguette: 'the baguette', faucet: 'the leaky faucet', bounce: 'the dough trampoline', forks: 'falling forks', sway: 'the hanging boards', balls: 'runaway meatballs', cutter: 'the pizza cutter', bridge: 'the mozzarella bridge',
    pin: "the chef's rolling pin", cleave: "the chef's cleaver", toss: 'flying pizzas', tray: 'the tilting tray', knife: 'the knife edge', belt: 'conveyor belts', plates: 'plate hops', soy: 'soy puddles', pinch: 'giant chopsticks', wasabi: 'wasabi', wave: 'the soy wave', puffer: 'the pufferfish', sticks: 'the chopstick beam', boat: 'the tilting boat', paw: 'the lucky cat', pour: 'the giant ramune bottle', spin: 'the spinning tray',
    trio: 'loose pins', rollers: 'balls from behind', soda: 'sticky soda', sweep: 'the pin sweeper', switch: 'closing lanes', oil: 'lane oil', shoes: 'stomping shoes', rail: 'the ball rail', dark: 'lights out',
  }, COURSES = ['', 'Starters', 'Mains', "Chef's specials", 'Dessert'], RUSH = { pizza: "Chef's rush!", sushi: "Chef's rush!", bowl: 'League night rush!' };
  const menuOf = k => GL.MAPS[k].menu, met = k => menuOf(k).filter(q => save.seen.includes(q)).length;
  const needs = k => { const l = save.learn[k]; return !l || l.ok < 2 || l.bad >= 2; };
  const tip = k => { const n = save.hints[k] || 0; if (n < 2 && !said['t_' + k]) { said['t_' + k] = 1; save.hints[k] = n + 1; say(HINT[k], 1); } };
  function menu() {
    const L = level(save.xp);
    $('maps').innerHTML = Object.entries(MAPS).map(([k, d]) => `<button id="map-${k}" data-k="${k}" aria-pressed="${k === save.map}" ${open(k) ? '' : 'disabled'}>${d.name}<small>${!open(k) ? 'Rank ' + d.need : k === save.map ? 'Selected' : 'Play here'}</small></button>`).join('');
    $('purse').textContent = save.cubes.toLocaleString();
    document.querySelectorAll('.lv').forEach(e => e.textContent = 'Rank ' + L);
    document.querySelectorAll('.xb').forEach(e => e.style.transform = `scaleX(${(save.xp - need(L)) / (need(L + 1) - need(L))})`);
    document.querySelectorAll('.nx').forEach(e => e.textContent = save.best ? 'Best ' + save.best.toLocaleString() : '');
  }
  $('maps').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; save.map = b.dataset.k; store(); view.setMap(save.map); demo(); menu(); };

  function play() { later = null; Snd.start(); level0(); wake(tilting()); fresh({}); $('lives').innerHTML = heart.repeat(3); shown = {}; acc = 0; said = {}; lines = []; sayT = 0; slowT = 0; edge = ''; $('edge').className = ''; $('wash').className = ''; $('card').classList.remove('on'); $('say').classList.remove('pop'); $('pop').classList.remove('up'); state = 'run'; Snd.music(true); show(''); if (document.activeElement) document.activeElement.blur(); }
  /* cubes go into the purse as soon as a run stops for any reason, and only once */
  function bank() { if (state === 'title' || !m || m.calm) return; const n = m.coins - (m.banked || 0); if (n) { m.banked = m.coins; save.cubes = Math.max(0, save.cubes + n); store(); } }
  function title() { bank(); if (state === 'pause') commit(); state = 'title'; Snd.music(false); demo(); menu(); show('title'); }
  function pause() { if (state !== 'run') return; bank(); wake(false); state = 'pause'; Snd.music(false); show('paused'); }
  function resume() { Snd.start(); level0(); wake(tilting()); Snd.music(true); state = 'run'; last = 0; show(''); }
  /* remember what was learned; a run only counts as the first lesson once the lesson is finished */
  function commit() { if (m.t < 3) return; if (!m.lesson) save.runs++; save.tickets = Math.max(save.tickets, m.tickets); save.last = Date.now(); store(); }
  function over() {
    bank(); wake(false); state = 'over'; Snd.music(false); const sc = m.score, before = level(save.xp), record = sc > save.best; save.best = Math.max(save.best, sc); save.xp += Math.round(sc / 10); save.short = m.t < 25 ? (save.short || 0) + 1 : 0; const far = Math.max(1, m.reached), deep = far > (save.course || 0); save.course = Math.max(save.course || 0, far); commit(); const L = level(save.xp);
    const un = Object.entries(MAPS).find(([k, d]) => d.need > before && d.need <= L && !save[k]); if (L > before) Snd.play('level'); $('edge').className = '';
    $('oh').textContent = un ? 'New map unlocked!' : L > before ? 'Rank ' + L + '!' : record ? 'New best!' : 'Nice run!';
    $('os').textContent = sc.toLocaleString(); $('ob').textContent = un ? un[1].name + ' is open!' : `Taken out by ${m.cause}.`;
    { const all = menuOf(m.map), n = met(m.map), nx = all.find(q => !save.seen.includes(q)); $('metline').textContent = nx ? `${n} of ${all.length} tricks met. Next: ${CALLED[nx]}` : `You reached course ${far}${deep && far > 1 ? ', your furthest yet' : `. Furthest: ${save.course}`}`; $('metbar').hidden = !nx; $('metbar').firstChild.style.transform = `scaleX(${n / all.length})`; }
    { const nx = !save.all && SHOP.FITS.find(f => !save.own.includes(f.id)), short = nx ? nx.price - save.cubes : 0; $('wish').parentNode.hidden = !nx; $('wish').innerHTML = !nx ? '' : short > 0 ? `<b>${short.toLocaleString()}</b> more cubes for: ${nx.name}` : `You can buy: ${nx.name}!`; $('toshop').classList.toggle('hot', !!nx && short <= 0); }
    $('stats').innerHTML = [[Math.floor(m.s).toLocaleString(), 'metres'], ['+' + m.coins, 'cheese cubes'], m.map === 'bowl' ? [m.strikeN, m.strikeN === 1 ? 'strike' : 'strikes'] : [m.orders, m.orders === 1 ? 'order' : 'orders']].map(([a, b]) => `<div><b class="big">${a}</b>${b}</div>`).join(''); menu(); setTimeout(() => state === 'over' && show('over'), 1250);
  }
  $('relearn').onclick = () => { Object.assign(save, { runs: 0, tickets: 0, short: 0, seen: [], learn: {}, hints: {}, pow: {}, map: 'pizza' }); store(); view.setMap('pizza'); demo(); menu(); $('relearn').textContent = 'Lessons are ready. Press Roll!'; setTimeout(() => $('relearn').textContent = 'Replay lessons', 3000); };
  /* ---------- the shop: outfits for the mouse, looks for each map's wheel ---------- */
  let shop = false, tab = 'fits', eye = null, snaps = {}, todo = [];
  const goods = () => tab === 'fits' ? [{ id: '', name: 'Just the mouse', price: 0 }, ...SHOP.FITS] : Object.values(SHOP.LOOKS).flat(), key = g => g.map ? g.map + ':' + g.id : g.id, owns = g => !g.price || !!save.all || save.own.includes(key(g)), using = g => g.map ? (save.look[g.map] || SHOP.LOOKS[g.map][0].id) === g.id : save.fit === g.id;
  const face = g => g.map ? 'w:' + key(g) : save.who + ':' + g.id;
  function openShop() { if (state !== 'title') title(); shop = true; tab = 'fits'; eye = goods().find(using); show('shop'); shelf(); }
  function closeShop() { shop = false; $('code').hidden = $('gotcode').hidden = true; todo = []; dress(); view.setWheel(m.wheel); menu(); show('title'); }
  function shelf() {
    $('purse2').textContent = save.cubes.toLocaleString(); document.querySelectorAll('#shop [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === tab)); document.querySelectorAll('#shop [data-who]').forEach(b => b.setAttribute('aria-pressed', b.dataset.who === save.who)); $('who').style.visibility = tab === 'fits' ? '' : 'hidden';
    let last = ''; todo = []; $('goods').innerHTML = goods().map((g, i) => { const h = g.map && g.group !== last ? `<h3 data-map="${g.map}">${last = g.group}</h3>` : ''; const pic = snaps[face(g)]; if (!pic) todo.push([g, i]); return h + `<button data-i="${i}" aria-pressed="${eye && key(eye) === key(g)}" class="${owns(g) ? 'own' : save.cubes >= g.price ? 'can' : ''}"><img alt="" width="150" height="150"${pic ? ` src="${pic}"` : ''}><span>${g.name}</span><small>${using(g) ? 'On' : owns(g) ? 'Yours' : CUBE + g.price.toLocaleString()}</small></button>`; }).join(''); deal();
  }
  /* what the button under the shelf says, and what the mouse is trying on */
  function deal() {
    const g = eye, b = $('buy'); document.querySelectorAll('#goods button').forEach(q => q.setAttribute('aria-pressed', key(goods()[q.dataset.i]) === key(g))); const short = g.price - save.cubes;
    b.disabled = using(g) || (!owns(g) && short > 0); b.innerHTML = using(g) ? (g.map ? 'Rolling on it' : g.id ? 'Wearing it' : 'As nature intended') : owns(g) ? (g.map ? 'Use this wheel' : g.id ? 'Wear it' : 'Take it off') : short > 0 ? `${short.toLocaleString()} more cubes to go` : `Buy for ${g.price.toLocaleString()}`;
    if (g.map) { view.dressUp(save.who, save.fit); view.setWheel(GL.MAPS[g.map].wheel); view.looks({ ...save.look, [g.map]: g.id }); } else { view.setWheel(m.wheel); view.looks(save.look); view.dressUp(save.who, g.id); }
  }
  const CUBE = '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M4 9l10-5 10 5v11l-10 5-10-5z" fill="#ffc93a" stroke="#4a1f1a" stroke-width="2.500" stroke-linejoin="round"/><path d="M4 9l10 5 10-5M14 14v11" fill="none" stroke="#d98f17" stroke-width="2"/></svg>';
  $('goods').onclick = e => { const b = e.target.closest('button'); if (!b) return; Snd.start(); eye = goods()[b.dataset.i]; Snd.play('land', m); deal(); };
  $('buy').onclick = () => { Snd.start(); const g = eye, fresh = !owns(g); if (fresh) { if (save.cubes < g.price) return; save.cubes -= g.price; save.own.push(key(g)); } if (g.map) save.look[g.map] = g.id; else save.fit = g.id; store(); if (fresh) { Snd.play('level', m); view.burst(40, m.x, m.y + 2, -0.5, ['#ffcf3a', '#ff5fa8', '#4ff0e0', '#fff'], 6, 8, 0.12); } else Snd.play('fixed', m); const y = $('goods').scrollTop; shelf(); $('goods').scrollTop = y; };
  document.querySelectorAll('#shop [data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; eye = tab === 'fits' ? goods().find(using) : goods().find(g => g.map === save.map && using(g)); shelf(); const h = tab === 'looks' && document.querySelector(`#goods h3[data-map="${save.map}"]`), G = $('goods'); G.scrollTop = h ? h.offsetTop - G.offsetTop - 4 : 0; });
  document.querySelectorAll('#shop [data-who]').forEach(b => b.onclick = () => { save.who = b.dataset.who; store(); shelf(); });
  /* two portraits a frame, so opening the shop never freezes */
  function paint() { for (let k = 0; k < 2 && todo.length; k++) { const [g, i] = todo.shift(), f = face(g); if (!snaps[f]) snaps[f] = view.snap(g.map ? { map: g.map, look: g.id } : { who: save.who, fit: g.id }); const b = document.querySelector(`#goods button[data-i="${i}"] img`); if (b) b.src = snaps[f]; } }
  /* codes: capitals only. The word itself isn't written here, only its fingerprint. */
  const print = t => { let a = 0xdeadbeef, b = 0x41c6ce57; for (const c of 'gouda:' + t) { const k = c.charCodeAt(0); a = Math.imul(a ^ k, 2654435761); b = Math.imul(b ^ k, 1597334677); } a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
  const CODES = { '1z5o3ausjf8': 'all' };
  const codeSay = (t, ok) => { $('codemsg').textContent = t; $('codemsg').className = ok ? 'ok' : ''; }, codeBox = on => { $('code').hidden = !on; if (on) { $('codein').value = ''; codeSay(save.all ? 'The whole shop is already yours.' : 'Codes are in CAPITAL letters.', save.all); $('codein').focus(); } else { $('codein').blur(); scrollTo(0, 0); } };
  function redeem() {
    const t = $('codein').value.trim(); if (!t) return codeSay('Type a code first.'); const got = CODES[print(t)]; if (!got) { Snd.play('bonk', m); return codeSay(CODES[print(t.toUpperCase())] ? 'So close! Use CAPITAL letters.' : 'That code doesn\u2019t work.'); }
    save.all = true; store(); Snd.start(); codeBox(false); Snd.play('level', m); view.burst(60, m.x, m.y + 2, -0.5, ['#ffcf3a', '#ff5fa8', '#4ff0e0', '#fff'], 7, 9, 0.13); const y = $('goods').scrollTop; shelf(); $('goods').scrollTop = y; $('gotcode').hidden = false; setTimeout(() => $('gotcode').hidden = true, 2600);
  }
  $('codebtn').onclick = () => { Snd.start(); codeBox(true); }; $('codeno').onclick = () => codeBox(false); $('codeform').onsubmit = e => { e.preventDefault(); redeem(); };
  $('toshop0').onclick = $('toshop').onclick = openShop; $('leave').onclick = closeShop;
  $('play').onclick = $('again').onclick = roll; $('pause').onclick = pause; $('resume').onclick = resume; $('quit').onclick = $('menu').onclick = title;
  $('snd').onclick = () => { Snd.start(); save.snd = Snd.toggle(); store(); $('snd').textContent = save.snd ? 'Sound on' : 'Sound off'; };
  /* one message at a time. Hints go first; anything that waits too long is dropped. */
  let smashed = 0, later = null, lines = [], sayT = 0, slowT = 0, edge = '';
  function say(t, first) { const now = performance.now(); if (first) lines = lines.filter(l => l.first); if (lines.length < 2) lines.push({ t, first, at: now }); }
  function speak(dt) { if (slowT > 0) { sayT = 0; return; } sayT -= dt; if (sayT > 0 || !lines.length) return; const now = performance.now(); let l; while ((l = lines.shift()) && !l.first && now - l.at > 1500); if (!l) return; const e = $('say'); e.textContent = l.t; e.style.animationDuration = l.first ? '2.4s' : '1.5s'; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); sayT = l.first ? 2.3 : 1.3; }
  /* small score notes beside the wheel: close calls, smashes, a survived rush */
  function pop(t) { const e = $('pop'); e.textContent = t; e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); }
  const once = (k, t) => { if (!said[k]) { said[k] = 1; say(t); } };
  function wash(ok) { const e = $('wash'); $('washmark').setAttribute('d', ok ? 'M22 54l20 20 38-46' : 'M27 27l46 46M73 27L27 73'); e.className = ok ? '' : 'bad'; void e.offsetWidth; e.classList.add('go'); }
  /* the first two times a power-up is earned, slow down and say what it does */
  function power(p, heal) { const n = save.pow[p] || 0; if (n < 2) { save.pow[p] = n + 1; slowT = 2; lines = []; $('say').classList.remove('pop'); $('card').innerHTML = `${ICON[p]}<b>${POWER[p][0]}</b><span>${POWER[p][1]}${heal ? ' And a life back!' : ''}</span>`; $('card').classList.add('on'); } else say(POWER[p][0] + (heal ? ' and a life back!' : '!')); }

  /* one slot per topping: grey = still needed, green tick = on the wheel, red cross = shouldn't be there */
  function ticket() {
    const q = m.order, c = m.counts(), k = q ? q.id + ':' + q.need.join() + '|' + c.join() : ''; if (shown.t === k) return; const isNew = q && !String(shown.t || '').startsWith(q.id + ':'); shown.t = k; const e = $('ticket'); e.classList.toggle('on', !!q); if (!q) return;
    const T = MAPS[m.map].tops; e.innerHTML = '<b class="big">Order</b>' + q.need.map((n, i) => Array.from({ length: Math.max(n, c[i]) }, (_, j) => `<div class="slot ${j >= n ? 'no' : j < c[i] ? 'got' : ''}" role="img" aria-label="${T[i]}${j >= n ? ', not ordered' : j < c[i] ? ', collected' : ', needed'}">${ICON[T[i]]}</div>`).join('')).join('') + (q.slice && m.lives < 3 ? '<small>+1 life</small>' : ''); e.classList.remove('new', 'tick'); void e.offsetWidth; e.classList.add(isNew ? 'new' : 'tick');
  }
  function badges() {
    const a = []; if (m.shield) a.push(['shield', 1]); if (m.string) a.push(['string', 1]); if (m.wrap > 0) a.push(['wrap', m.wrap / 14]); if (m.slow > 0) a.push(['ginger', m.slow / 7]); if (m.bumpers > 0) a.push(['bumpers', m.bumpers / 20]); if (m.lucky) a.push(['lucky', 1]);
    const k = a.map(x => x[0]).join(); if (shown.b !== k) { shown.b = k; $('badges').innerHTML = a.map(([n]) => `<div data-p="${n}" role="img" aria-label="${POWER[n][0]}">${ICON[n]}<i></i></div>`).join(''); } a.forEach(([, v], i) => { $('badges').children[i].lastChild.style.transform = `scaleX(${v})`; });
  }

  /* ---------- controls ---------- */
  addEventListener('pointerdown', () => Snd.start(), { capture: true, once: true });
  /* Steering by tilt. The phone says which way is down; how far that leans to the left or right of how you were holding it
     when the run began sets how fast the wheel moves sideways. Jumping is the same in both modes. */
  const tilt = { on: false, seen: 0, a: 0, zero: 0, at: 0, p: 0 }, tilting = () => save.ctl === 'tilt' && tilt.seen > 0, rad = Math.PI / 180;
  function heard(e) {
    if (e.beta == null || e.gamma == null) return; const b = e.beta * rad, g = e.gamma * rad, o = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * rad;
    const side = Math.cos(b) * Math.sin(g) * Math.cos(o) + Math.sin(b) * Math.sin(o), a = Math.asin(Math.max(-1, Math.min(1, side))) / rad, now = performance.now();
    tilt.a = tilt.seen ? tilt.a + (a - tilt.a) * (1 - Math.exp(-(now - tilt.at) / 35)) : a; tilt.at = now; tilt.seen++;
  }
  const level0 = () => { tilt.zero = Math.max(-25, Math.min(25, tilt.a)); tilt.p = 0; };
  /* two things at once: every degree of lean moves the wheel 4 cm straight away, and holding the lean keeps it moving. Near the side of
     a track outward moves are gentler, because a wrist is less exact than a thumb. In simulated runs this mix lasted longest across beginners and adults. */
  const lean = () => { const a = tilt.a - tilt.zero, d = Math.min(16.5, Math.abs(a) - 1.5); if (d <= 0) return [0, 0]; const x = d / 16.5; return [Math.sign(a) * x * (0.6 + 0.4 * x) * 7, Math.sign(a) * d * 0.04]; };
  const tiltSteer = () => { const [v, p] = lean(), g = m.cur; let dx = v * STEP + p - tilt.p; tilt.p = p; if (g && m.ground && !g.par && !g.road && !g.up && !g.side) { const o = m.tx - g.x; if (Math.abs(o) > g.hw - 0.4 && o * dx > 0) dx *= 0.3; } m.steer(dx); };
  /* iPhones ask the player first, and only straight after a tap. Answers '' when tilt works, or a line saying why not. */
  async function sensor() {
    const D = window.DeviceOrientationEvent; if (tilt.seen) return ''; if (!D) return 'This device has no tilt sensor.';
    if (D.requestPermission) { let a = ''; try { a = await D.requestPermission(); } catch (e) {} if (a !== 'granted') return 'To use tilt, close the game, open it again and tap Allow.'; }
    if (!tilt.on) { tilt.on = true; addEventListener('deviceorientation', heard); } for (let i = 0; i < 16 && !tilt.seen; i++) await new Promise(f => setTimeout(f, 50));
    return tilt.seen ? '' : 'No tilt sensor answered, so thumb steering is on.';
  }
  let noteT = 0; const note = t => { $('ctlnote').textContent = t; $('ctlnote').hidden = !t; clearTimeout(noteT); if (t) noteT = setTimeout(() => note(''), 7000); };
  const mode = k => { save.ctl = k; store(); document.querySelectorAll('[data-ctl]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ctl === k)); $('tip').innerHTML = (k === 'tilt' ? 'Tilt left or right to balance.' : 'Drag to balance.') + '<br>Tap or swipe up to jump.'; };
  document.querySelectorAll('[data-ctl]').forEach(b => b.onclick = async () => { note(''); if (b.dataset.ctl === 'thumb') return mode('thumb'); const why = await sensor(); mode(why ? 'thumb' : 'tilt'); note(why); });
  let asking = false; async function roll() { if (asking) return; Snd.start(); let why = ''; if (save.ctl === 'tilt') { asking = true; why = await sensor(); asking = false; if (why) mode('thumb'); } if (state === 'run') return; play(); if (why) say('Tilt is off. Use your thumb', 1); else if (tilting()) tip('tilt'); }
  /* tilting means few touches, so ask the phone not to dim in the middle of a run */
  let awake = null; const wake = on => { try { if (on && navigator.wakeLock && !awake) navigator.wakeLock.request('screen').then(w => { awake = w; w.onrelease = () => awake = null; }).catch(() => {}); else if (!on && awake) { awake.release().catch(() => {}); awake = null; } } catch (e) {} };
  const fingers = new Map(), keys = {}; const cv = $('c');
  cv.addEventListener('pointerdown', e => { if (state !== 'run') return; try { cv.setPointerCapture(e.pointerId); } catch (x) {} if (fingers.size) m.jump(); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), j: fingers.size > 0 }); });
  cv.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f || state !== 'run') return; const w = Math.min(innerWidth, 520); if (!tilting()) m.steer((e.clientX - f.x) / w * 9.5); f.x = e.clientX;
    if (!f.j && f.y0 - e.clientY > 30) { m.jump(); f.j = true; } if (e.clientY > f.y0 || (f.j && e.clientY > f.y + 8)) { f.y0 = e.clientY; f.j = false; } f.y = f.j ? Math.min(f.y, e.clientY) : e.clientY; });
  const up = e => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (state === 'run' && e.type === 'pointerup' && !f.j && performance.now() - f.t < 230 && Math.hypot(e.clientX - f.x0, e.clientY - f.y0) < 14) m.jump(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  addEventListener('touchmove', e => { if (!(e.target.closest && e.target.closest('#goods'))) e.preventDefault(); }, { passive: false }); addEventListener('gesturestart', e => e.preventDefault());
  addEventListener('keydown', e => { if (e.target.closest && e.target.closest('input')) return; if (/^(Arrow| )/.test(e.key) && !(e.target.closest && e.target.closest('button'))) e.preventDefault(); if (e.repeat) return; keys[e.key] = 1; if (state === 'run' && [' ', 'ArrowUp', 'w'].includes(e.key)) m.jump(); if (e.key === 'Escape' || e.key === 'p') state === 'run' ? pause() : state === 'pause' && resume(); });
  addEventListener('keyup', e => { keys[e.key] = 0; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { bank(); pause(); Snd.sleep(); } last = 0; });
  addEventListener('resize', () => view.resize());
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); });

  /* ---------- loop: fixed steps for the rules, one draw per frame ---------- */
  let slow = 0, frames = 0, shown = {};
  const put = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } };
  function advance(real) {
    if (slowT > 0) { slowT -= real; if (slowT <= 0) $('card').classList.remove('on'); } const dt = slowT > 0 && state === 'run' ? real * 0.25 : real;
    if (state === 'run' || state === 'title') {
      acc += dt; while (acc >= STEP) { acc -= STEP;
        if (state === 'title' || window.__bot) bot(m, STEP); else { const k = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0); if (k) m.steer(k * 7.5 * STEP); else if (tilting()) tiltSteer(); }
        m.step(); if (state === 'title') m.t = Math.min(m.t, 60); }
      for (const e of m.ev) { view.event(e, m); if (state === 'run') { Snd.play(e[0], m, e[2]); if (navigator.vibrate && e[0] === 'hit') navigator.vibrate(60); const k = e[2];
        if (e[0] === 'near') { if (menuOf(m.map).includes(k) && !save.seen.includes(k)) save.seen.push(k); if (HINT[k] && !m.rush && needs(k)) say(m.map === 'bowl' && k === 'hop' ? 'Hop across the donuts' : k === 'drag' && tilting() ? 'Tilt left and right to balance' : HINT[k], 1); }
        else if (e[0] === 'rush') { say(RUSH[m.map], 1); tip(m.map === 'bowl' ? 'earnB' : 'earn'); }
        else if (e[0] === 'rushed') { pop(k ? 'Clean rush! +100' : m.map === 'bowl' ? 'Hit! No arrows this time' : 'Hit! No fondue this time'); }
        else if (e[0] === 'big') { lines = []; sayT = 0; say(m.wheel === 'roll' ? 'Jumbo roll! Smash everything!' : 'Big Cheese! Smash everything!', 1); smashed = 0; if (m.objs.some(o => o.type === 'stack' && o.t >= 0)) tip('boxes'); }
        else if (e[0] === 'dry') say('The fondue has gone cold!', 1); else if (e[0] === 'bonk') pop(k ? `Bonk! -${k} cubes` : 'Bonk!'); else if (e[0] === 'chunk') pop('Big chunk! +10 cubes'); else if (e[0] === 'heal') pop('A heart back!');
        else if (e[0] === 'doused') pop('Put out!'); else if (e[0] === 'washed') say('Toppings washed off!'); else if (e[0] === 'missed') { if (m.trouble) say('Missed it! One more ahead', 1); } else if (e[0] === 'frame') tip('aim'); else if (e[0] === 'gutter') tip('out');
        else if (e[0] === 'rack') { const n = e[3]; lines = []; sayT = 0; say(k === 'turkey' ? 'Turkey! Three strikes!' : k === 'strike' ? 'Strike!' : k === 'spare' ? 'Spare!' : k === 'split' ? 'Split!' : k === 'gutter' ? 'Gutter ball!' : e[1].go === 1 ? `${n} down. Get the rest!` : n ? `${n} more!` : 'Missed!', 1); if (e[4] && (save.pow[e[4]] || 0) < 2) later = [1.5, e[4]]; }
        else if (e[0] === 'smash') pop('Smash \u00d7' + ++smashed); else if (e[0] === 'close') pop('Close! +15'); else if (e[0] === 'course') say(`Course ${k}${COURSES[k] ? ': ' + COURSES[k] : ''}`, 1);
        else if (e[0] === 'free') { if (!said.free) { said.free = 1; lines = []; sayT = 0; say('First try is free!', 1); } }
        else if (e[0] === 'passed') { const l = save.learn[k] || (save.learn[k] = { ok: 0, bad: 0 }); l.ok++; l.bad = 0; }
        else if (e[0] === 'lost') { const l = save.learn[k] || (save.learn[k] = { ok: 0, bad: 0 }); l.bad++; }
        else if (e[0] === 'order') { tip('order'); if (m.order && !m.order.easy) tip('wrong'); }
        else if (e[0] === 'grab') { tip('grab'); if (m.spoiled) tip('clear'); }
        else if (e[0] === 'served') { wash(1); power(k, e[3]); }
        else if (e[0] === 'reject') { wash(0); say('Order cleared. Start again'); }
        else if (e[0] === 'splash') once('w', 'Slippery!'); else if (e[0] === 'fixed') say(m.wheel === 'roll' ? 'Rolled tight!' : m.wheel === 'ball' ? 'All clean!' : 'Firm again!');
        else if (e[0] === 'block') say('Shield saved you!'); else if (e[0] === 'swing') say('Mozzarella rescue!'); else if (e[0] === 'boost') say('Wasabi!'); else if (e[0] === 'bubble') say('Oopsie!'); else if (e[0] === 'dead') over(); } } m.ev.length = 0;
    }
    if (state === 'run') {
      if (later && (later[0] -= real) <= 0) { const p = later[1]; later = null; power(p); }
      speak(real); if (edge !== m.edge) { edge = m.edge; if (edge) $('edge').className = edge; else $('edge').classList.add('off'); const now = k => { const n = lines.length; tip(k); if (lines.length > n || said['t_' + k] === 1) { said['t_' + k] = 2; lines = lines.filter(l => l.t === HINT[k]); if (lines.length) sayT = 0; } }; if (edge === 'right') now('deliver'); else if (edge === 'bad' && !m.spoiled) now('wait'); } 
      put('score', m.score.toLocaleString()); $('score').style.fontSize = m.score > 99999 ? '30px' : ''; put('cubes', m.coins.toLocaleString()); ticket(); badges(); if (shown.l !== m.lives) { shown.l = m.lives; [...$('lives').children].forEach((e, i) => e.classList.toggle('off', i >= m.lives)); }
      $('meltbox').classList.toggle('on', !!m.trouble); $('meltbox').dataset.k = m.trouble || $('meltbox').dataset.k || ''; $('meltbar').firstChild.style.transform = `scaleX(${m.melt})`; if (m.trouble) put('meltword', m.missed > 1 ? 'Hurry!' : { burn: 'Dripping! Find the ice', loose: 'Unrolling! Jump less', gum: 'Sticky! Steer less' }[m.trouble]);
      Snd.tick(m.speed + m.rushK * 7 + m.big * 4);
    }
    if (shop && todo.length) paint(); view.draw(m, state === 'pause' ? 0 : dt, state === 'title', shop && tab);
  }
  function frame(now) { requestAnimationFrame(frame); const raw = last ? (now - last) / 1000 : 0.016; last = now; if (raw < 0.2) { frames++; if (raw > 0.024) slow++; } if (frames >= 150) { if (slow > 75) view.slower(); frames = slow = 0; } advance(Math.min(raw, 0.05)); }
  mode(save.ctl === 'tilt' ? 'tilt' : 'thumb'); dress(); title(); window.__g = { tilt, lean, roll, openShop, closeShop, busy: () => state === 'run' || state === 'pause', advance, play, get m() { return m; }, view, save, title, state: () => state };
  if (!/[?&]still/.test(location.search)) requestAnimationFrame(frame);
})();
