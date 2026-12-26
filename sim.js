/* Gouda Luck: the rules of the game, with no drawing in here.
   Runs in the browser and in Node, so a 13 hour run can be simulated in seconds.
   Nothing in this file grows with time: track is built ahead and deleted behind.

   Where to change things
     WHEELS   what hurts each wheel
     MAPS     start speed, power-ups, and the menu: the order a new player meets each challenge
     SKILL    what the thumb has to do in each challenge; two of the same kind never come back to back
     COUSIN   harder relatives. They need no lesson, so they turn up as the second helping of a skill
     plan()   what a course is made of: new things, known things, the chef's rush, then the fondue
     PATTERNS one function per challenge; add a function, give it a SKILL, then list it in a menu
*/
(function (root) {
  const STEP = 1 / 120, WHEEL = 0.38, MAX_SPEED = 25, MAX_STUCK = 8;
  const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const slope = (g, z) => { if (!g.down) return 0; const u = clamp((z - (g.z0 + g.len - g.down)) / g.down, 0, 1); return u * u * (3 - 2 * u); };

  /* what goes wrong with each wheel. Burning cheese drips against the clock, a loose roll unrolls with every
     jump, a sticky bowling ball gets worse the more you steer. One patch of the cure turns up a moment later. */
  const WHEELS = { cheese: { trouble: 'burn' }, roll: { trouble: 'loose' }, ball: { trouble: 'gum' } };

  const MAPS = {
    pizza: {
      wheel: 'cheese', speed: 9.6, head: 0, rest: 'pizza', plain: ['board', 'box'], powers: ['shield', 'string'],
      menu: ['cruise', 'traps', 'fire', 'bounce', 'baguette', 'slices', 'pend', 'hop', 'tray', 'toss', 'faucet', 'balls', 'pin', 'sway', 'forks', 'bridge', 'cutter', 'knife', 'cleave'],
      mixes: ['slick', 'grill', 'alley', 'swings', 'slope'], finale: 'fondue',
    },
    sushi: {
      wheel: 'roll', speed: 10, head: 4, rest: 'rice', plain: ['lacquer'], powers: ['wrap', 'ginger'],
      menu: ['belt', 'plates', 'soy', 'paw', 'sticks', 'wave', 'pour', 'pinch', 'spin', 'pend', 'boat', 'puffer', 'wasabi', 'cleave'],
      mixes: ['omakase', 'fizz', 'paws', 'whirl'], finale: 'fondue',
    },
    /* the bowling alley turns the game round: here you aim. Gutters catch you, so leaving the lane costs a chance, not a heart. */
    bowl: {
      wheel: 'ball', speed: 10.4, head: 4, rest: 'lane', plain: ['lane'], powers: ['bumpers', 'lucky'],
      menu: ['trio', 'rollers', 'soda', 'sweep', 'switch', 'oil', 'hop', 'shoes', 'rail', 'bounce', 'dark'],
      mixes: ['hook', 'league', 'spill'], finale: 'frame',
    },
  };
  const SKILL = {
    cruise: 'dodge', pend: 'dodge', forks: 'dodge', balls: 'dodge', cutter: 'dodge', cleave: 'dodge', pinch: 'dodge', puffer: 'dodge',
    traps: 'jump', hop: 'jump', bounce: 'jump', pin: 'jump', plates: 'jump', wave: 'jump',
    baguette: 'balance', tray: 'balance', knife: 'balance', sticks: 'balance', boat: 'balance',
    slices: 'floor', sway: 'floor', toss: 'floor', bridge: 'floor', belt: 'floor',
    fire: 'wheel', faucet: 'wheel', soy: 'wheel', wasabi: 'wheel',
    paw: 'dodge', pour: 'wheel', spin: 'floor', trio: 'aim', rollers: 'dodge', soda: 'wheel', sweep: 'jump', switch: 'floor', oil: 'wheel', shoes: 'dodge', rail: 'balance', dark: 'mix',
    fizz: 'mix', paws: 'mix', whirl: 'mix', hook: 'mix', league: 'mix', spill: 'mix',
    slick: 'mix', grill: 'mix', alley: 'mix', swings: 'mix', slope: 'mix', omakase: 'mix',
  };
  const COUSIN = { cutter: ['pend', 2], knife: ['baguette', 3], cleave: ['forks', 3] }; /* relative, first course it may appear in */
  /* short enough to be thrown at you in a chef's rush */
  const QUICK = ['cruise', 'traps', 'hop', 'pend', 'bounce', 'baguette', 'balls', 'forks', 'pin', 'cutter', 'cleave', 'toss', 'knife', 'plates', 'pinch', 'wave', 'sticks', 'puffer', 'paw', 'trio', 'rollers', 'sweep', 'shoes', 'rail'];
  const CALM = 3, SMASH = 'shaker trap pend fork ball cutter pin cleave stack pinch puffer';
  /* someone who has seen everything; the browser passes the real player's record instead */
  const EXPERT = { runs: 99, tickets: 99, seen: null, gentle: false };

  /* left out behind the title screen, where they would block the view of the mouse */
  const TITLE = ['cruise', 'traps', 'pend', 'slices', 'fire', 'cutter', 'soy', 'wasabi', 'puffer', 'trio', 'oil', 'soda'];

  class Sim {
    constructor(seed = 1, opts = {}) {
      this.seed = seed >>> 0; this.god = !!opts.god; this.keep = opts.keep || 9; this.calm = !!opts.calm;
      const pl = this.pl = { ...EXPERT, ...(opts.player || {}) }; this.lesson = pl.runs < 1 && !this.calm; this.ordersOn = pl.tickets > 0 && !this.calm; this.known = new Set(pl.seen || Object.keys(SKILL)); this.marks = []; this.zones = []; this.queue = []; this.deck = []; this.tests = []; this.course = 0; this.reached = 1; this.lastP = ''; this.taughtOrder = pl.tickets > 0; this.rush = false; this.rushK = 0; this.bigEnd = 0; this.bigZ = 0; this.big = 0; this.smashes = 0; this.closes = 0; this.trouble = ''; this.missed = 0; this.freeT = false; this.coldT = 0; this.rushHit = false; this.gut = 0; this.gutters = 0; this.bumpers = 0; this.lucky = false; this.strikes = 0; this.strikeN = 0; this.spareN = 0; this.frames = 0; this.dark = false; this.turkeys = 0; this.tickets = pl.tickets; this.topZ = 0; this.edge = ''; this.rescued = false;
      this.ramp = pl.gentle ? 150 : pl.runs < 1 ? 120 : pl.runs < 4 ? 56 : 40;
      this.map = MAPS[opts.map] ? opts.map : 'pizza'; this.cfg = MAPS[this.map]; this.wheel = WHEELS[opts.wheel] ? opts.wheel : this.cfg.wheel; this.kind = WHEELS[this.wheel].trouble;
      this.s = 0; this.x = 0; this.tx = 0; this.vx = 0; this.y = 0; this.vy = 0;
      this.t = 0; this.v0 = this.cfg.speed * (pl.gentle ? 0.88 : pl.runs < 1 ? 1 : pl.runs < 4 ? 1.1 : 1.22); this.speed = this.v0; this.melt = 0; this.slip = 0; this.lives = 3; this.coins = 0; this.bonus = 0;
      this.inv = 0; this.mode = 'run'; this.ground = true; this.jumpBuf = 0; this.coyote = 0;
      this.bump = 0; this.wob = 0; this.streak = 0; this.streakT = 0; this.hot = false; this.cold = false;
      this.stuck = []; this.order = null; this.orders = 0; this.orderT = 5;
      this.shield = false; this.string = false; this.wrap = 0; this.slow = 0; this.boost = 0; this.belt = 0; this.swing = false; this.cause = '';
      this.segs = []; this.objs = []; this.ev = []; this.gone = []; this.id = 1;
      this.genZ = -40; this.cx = 0; this.lessonEnd = 0;
      if (this.lesson) this.firstLesson(); else { const v = this.speed; this.add(this.cfg.plain[0], 40 + v * (this.calm ? 7 : 3.4), 2.5, 0); this.coinLine(v * 1.1, v * 1.9, -1.1); this.coinLine(v * 2.2, v * 3, 1.1); }
      this.fill();
    }
    rnd() { let a = this.seed = (this.seed + 0x6D2B79F5) >>> 0; a = Math.imul(a ^ a >>> 15, a | 1); a ^= a + Math.imul(a ^ a >>> 7, a | 61); return ((a ^ a >>> 14) >>> 0) / 4294967296; }
    r(a, b) { return a + (b - a) * this.rnd(); }
    pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
    /* A first run speeds up gently until everything has been met (about 3 minutes), then catches up.
       Difficulty climbs quickly, then flattens: it never passes 1, so hour 13 is as fair as minute 10. */
    get diff() { return 1 - Math.exp(-(Math.max(0, this.t - CALM) + (this.pl.runs < 1 ? 1.6 * Math.max(0, this.t - 185) : 0) + this.cfg.head) / this.ramp); }
    get air() { return lerp(0.72, 0.5, clamp((this.speed - 10) / 15, 0, 1)); }
    /* '' = empty wheel, 'right' = exactly the ticket, 'bad' = something missing, wrong or extra */
    get status() { const q = this.order; if (!q || !this.stuck.length) return ''; const c = this.counts(); for (let i = 0; i < 4; i++) if (c[i] !== q.need[i]) return 'bad'; return 'right'; }
    get spoiled() { const q = this.order; if (!q) return false; const c = this.counts(); return c.some((n, i) => n > q.need[i]); }
    counts() { const c = [0, 0, 0, 0]; for (const k of this.stuck) c[k.t]++; return c; }
    get pull() { let p = 0; for (const k of this.stuck) p += k.side; return p; }
    get score() { return Math.floor(this.s) + Math.floor(this.bonus); }

    /* ---------- track building ---------- */
    add(kind, len, hw, x, o = {}) {
      const g = { id: this.id++, kind, z0: this.genZ, len, hw, cx: x, x, amp: 0, ph: 0, w: 1, bob: 0, tilt: 0, a: 0, load: 0, up: 0, gut: kind === 'lane' && hw >= 2, ...o };
      this.segs.push(g); this.genZ += len; this.cx = x; return g;
    }
    gap(sec) { this.genZ += sec * this.speed; }
    ob(type, z, o) { const b = { id: this.id++, type, z, x: 0, ph: this.rnd(), per: 2, ...o }; this.objs.push(b); return b; }
    coinLine(a, b, x, y = 0.75, x2 = x) { const n = Math.max(1, Math.round((b - a) / 2.6)); for (let i = 0; i <= n; i++) this.ob('coin', lerp(a, b, i / n), { x: lerp(x, x2, i / n), y }); }
    coinArc(a, b, x0, x1, h) { for (let i = 0; i <= 5; i++) { const k = i / 5; this.ob('coin', lerp(a, b, k), { x: lerp(x0, x1, k), y: 0.75 + 4 * h * k * (1 - k) }); } }
    nextX(m = 1.4) { let x = this.cx + this.r(-m, m); return clamp(x, -2.4, 2.4); }
    plain() { return this.pick(this.cfg.plain); }

    mark(name, z0, intro) { this.marks.push({ name, z0, z1: this.genZ, intro: !!intro, near: false, bad: false }); }
    zone(type, z0, z1, lead = 0, o = {}) { this.zones.push({ type, z0, z1, lead, on: false, ...o }); }
    /* the very first seconds: steer, then jump twice. About 8 seconds, and mistakes cost nothing. */
    firstLesson() {
      const v = this.speed, b = this.cfg.plain[0]; let z = this.genZ; this.add(b, 40 + v * 4.3, 2.6, 0); this.coinLine(v * 1.1, v * 2.2, -1.2); this.coinLine(v * 2.7, v * 3.7, 1.2); this.mark('drag', z);
      for (let i = 0; i < 2; i++) { z = this.genZ - v * 0.6; this.gap(0.18); this.coinArc(this.genZ - v * 0.5, this.genZ + v * 0.25, 0, 0, 1.1); this.add(b, v * (i ? 1.2 : 2), 2.5, 0); this.mark('jump', z); }
      this.lessonEnd = this.genZ;
    }

    /* ---------- a run is a meal, served in courses ----------
       Each course: a short rest, new challenges with known ones in between, then the chef's rush (tension)
       and the fondue (release). Whatever a player hasn't met yet always comes next, in this run or the following one. */
    get unseen() { return this.cfg.menu.filter(k => !this.known.has(k)); }
    plan() {
      const n = ++this.course, q = this.queue, first = this.pl.runs < 1 && n === 1, fresh = this.unseen.filter(k => !COUSIN[k]).slice(0, n === 1 ? 6 : 5);
      if (n > 1) q.push({ k: 'rest', n });
      if (!this.taughtOrder && !first) { this.taughtOrder = true; q.push({ k: 'ticket' }); }
      if (fresh.length) {
        fresh.forEach((p, i) => { q.push({ k: 'new', p }); if (first && i === 1) q.push({ k: 'finale', free: true }); else if (i < fresh.length - 1 && !(first && !i)) q.push({ k: 'card' }); });
        for (let i = fresh.length; i < 4; i++) q.push({ k: 'card' });
      } else for (let i = 0; i < Math.min(8, 5 + n); i++) q.push({ k: 'card' });
      q.push({ k: 'rush' }, { k: 'finale' });
    }
    /* Known challenges are dealt like cards: nothing repeats until everything has come up once.
       Harder cousins first, then whatever was taught a moment ago, then the deck. */
    card(next, quick) {
      const ok = k => SKILL[k] !== SKILL[this.lastP] && SKILL[k] !== next && (!quick || QUICK.includes(k)), take = a => { const i = a.findIndex(ok); return i < 0 ? null : a.splice(i, 1)[0]; };
      const cousin = !quick && this.cfg.menu.find(k => COUSIN[k] && !this.known.has(k) && this.known.has(COUSIN[k][0]) && this.course >= COUSIN[k][1] && ok(k)); if (cousin) return cousin;
      const t = !quick && take(this.tests); if (t) return t;
      let c = take(this.deck); if (c) return c;
      const all = this.cfg.menu.filter(k => this.known.has(k)).concat(this.unseen.length || this.course < 3 ? [] : this.cfg.mixes).filter(k => !this.deck.includes(k));
      for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
      this.deck.push(...all); c = take(this.deck); if (c) return c; next = ''; c = take(this.deck); if (c || !quick) return c; return this.pick(this.cfg.menu.filter(k => this.known.has(k) && (!quick || QUICK.includes(k))));
    }
    /* pieces either join up or leave a small gap to jump; gaps get more common as the run heats up */
    join(d) { if (this.rnd() >= (this.pl.gentle ? 0.7 : 0.5) * (1 - d)) this.gap(lerp(0.16, 0.28, d * this.rnd())); }
    fill() {
      while (this.genZ < this.s + 130) {
        const v = this.speed, d = this.diff;
        if (this.calm) { this.breather(v, 1.6); const p = this.pick(this.cfg.menu.filter(k => TITLE.includes(k) && k !== this.lastP)); this.lastP = p; PATTERNS[p].call(this, v, 0.2); continue; }
        if (!this.queue.length) this.plan();
        const c = this.queue.shift(), nx = this.queue[0];
        switch (c.k) {
          case 'rest': { const z = this.genZ; this.breather(v, 2.1); this.zone('course', z, this.genZ, 0, { n: c.n }); this.lastP = ''; break; }
          case 'new': this.breather(v, this.pl.runs < 1 ? 1.75 : 1.2); this.gap(0.18); this.dish(c.p, v, 0, true); if (!this.tests.includes(c.p)) this.tests.push(c.p); break;
          case 'card': { const p = this.card(nx && nx.k === 'new' ? SKILL[nx.p] : ''); if (!p) break; this.join(d); const intro = !this.known.has(p) && this.cfg.menu.includes(p); this.dish(p, v, intro ? 0.1 : clamp(d + 0.12, 0.2, 1), intro); break; }
          case 'rush': { this.breather(v, 1.3); const z = this.genZ, n = Math.min(5, 2 + this.course); this.rushing = true; for (let i = 0; i < n; i++) { this.gap(0.17); this.dish(this.card('', true), v, clamp(d + 0.1, 0.2, 1), false); } this.rushing = false; this.zone('rush', z, this.genZ, 1.2); break; }
          case 'finale': this[this.cfg.finale](v, c.free); break;
          case 'ticket': this.firstTicket(v); break;
        }
      }
    }
    dish(p, v, d, intro) { const z = this.genZ; PATTERNS[p].call(this, v, d); this.mark(p, z, intro); this.known.add(p); this.lastP = p; }
    breather(v, sec) { const L = v * sec, x = this.nextX(), z = this.genZ; this.add(this.cfg.rest, L, 2.6, x); this.coinLine(z + L * 0.2, z + L * 0.7, x - 1.2, 0.75, x + 1.2); }
    /* Roll into the pool and the wheel grows huge: nothing can hurt you, and every box you smash pays a cheese cube.
       It has to be earned with a clean rush. After a messy one the pool is dry and the same boxes are in your way. */
    fondue(v, free) {
      const secs = this.course > 3 ? 5.5 : 6.8, x = this.nextX(0.8), L = v * 1.5; this.add(this.cfg.rest, L, 2.6, x); const z = this.genZ - v * 0.5, end = this.genZ + v * secs;
      this.ob('pool', z, { x, r: 2.6, free: !!free }); let side = this.pick([-1, 1]); while (this.genZ < end - 1) this.add(this.cfg.plain[0], Math.min(v * 1.5, end - this.genZ), 2.6, x);
      for (let q = z + v * 1.15, i = 0; q < end - v * 0.7; q += v * 0.42, i++) {
        if (i % 4 === 3) for (const k of [-1.6, 1.6]) this.ob('stack', q, { x: x + k, r: 0.7, h: 2, t: -1 });
        else { this.ob('stack', q, { x: x + side * 1.2, r: 0.7, h: 2, t: -1 }); this.ob('coin', q, { x: x - side * 1.2, y: 0.75 }); side = -side; }
      }
      this.zone('fondue', z, end - v * 0.45, 0, { free: !!free }); this.lastP = '';
    }
    /* what's in the boxes: the toppings your ticket still needs, twice each, so missing one is fine */
    stock() {
      if (!this.ordersOn) return; if (!this.order) this.newOrder(); const q = this.order, c = this.counts(); if (this.spoiled) return;
      const want = []; for (let i = 0; i < 4; i++) for (let n = c[i] + this.objs.filter(o => o.type === 'top' && !o.hit && o.t === i && o.z > this.s).length; n < q.need[i]; n++) want.push(i, i);
      const box = this.objs.filter(o => o.type === 'stack' && !o.hit && o.z > this.s + this.speed * 1.5); const gap = Math.max(1, Math.floor(box.length / Math.max(1, want.length))); want.forEach((t, i) => { const b = box[i * gap + (i % 2 ? gap >> 1 : 0)]; if (b) b.t = t; });
    }
    /* ten pins at the end of the lane. The pocket beside the front pin is a strike; dead centre leaves a split. */
    frame(v) {
      const x = this.nextX(0.6), z = this.genZ; for (let i = 0; i < 4; i++) this.add('lane', v * 1.45, 2.6, x);
      /* the first racks stand still; further into a run they start to slide from side to side */
      const mv = { x, ph: this.rnd(), per: 3.6, amp: clamp((this.diff - 0.35) * 1.9, 0, 1.05) }, a = this.ob('rack', z + v * 2.7, { ...mv, r: 2, pins: Array(10).fill(1), go: 1 }), b = this.ob('rack', z + v * 4.7, { ...mv, r: 2, pins: null, go: 2 }); a.next = b;
      this.ob('aim', z + v * 1.5, { ...mv, r: 0 }); this.coinLine(z + v * 0.4, z + v * 1.2, x); this.zone('frame', z, this.genZ, 0); this.lastP = '';
    }
    /* which pins go down when the wheel comes through at dx from the middle */
    topple(dx, up, second) {
      const P = PINS, down = up.map(() => 0), live = i => up[i] && !down[i]; const a = Math.abs(dx);
      if (this.lucky && a < 0.85) return up.map(q => q ? 1 : 0); /* a lucky roll has a much wider strike zone */
      if (!second && a <= 0.8) { /* pocket = strike; too thin leaves a corner pin, dead centre leaves the 7-10 split, too wide leaves two on the far side */
        const far = dx > 0 ? [6, 3] : [9, 5], stay = a < 0.1 ? [6, 9] : a < 0.2 ? [far[0]] : a <= 0.5 ? [] : far; return up.map((q, i) => q && !stay.includes(i) ? 1 : 0); }
      for (let i = 0; i < 10; i++) if (live(i)) { if (Math.abs(dx - P[i][0]) < (second ? 0.74 : 0.6)) down[i] = 1; else for (let j = 0; j < i; j++) if (down[j] && P[i][1] > P[j][1] && Math.abs(P[i][0] - P[j][0]) < 0.42) { down[i] = 1; break; } }
      return down;
    }
    roll(o) {
      const out = this.gut, res = out ? o.pins.map(() => 0) : this.topple(this.x - this.ox(o), o.pins, o.go === 2), n = res.reduce((a, b) => a + b, 0), left = o.pins.map((q, i) => q && !res[i] ? 1 : 0), rest = left.reduce((a, b) => a + b, 0); o.hit = 1; o.fell = res; o.felt = this.t; if (n && this.lucky) this.lucky = false;
      this.bonus += n * 10; this.coins += n >> 1; let what = 'pins', pw = '';
      if (o.go === 1) { this.frames++; if (!rest) { what = 'strike'; this.strikes++; this.strikeN++; this.bonus += 200; this.coins += 15; pw = 'bumpers'; this.power(pw); if (this.strikes % 3 === 0) { what = 'turkey'; this.turkeys++; if (this.lives < 3) this.lives++; else this.coins += 35; } for (let i = 0; i < 9; i++) this.ob('coin', o.next.z + (i % 3) * 1.6, { x: o.x + ((i / 3 | 0) - 1) * 1.1, y: 0.75 }); o.next.hit = 1; } else { this.strikes = 0; o.next.pins = left; if (n === 8 && !res[6] && !res[9]) what = 'split'; } }
      else if (!rest) { what = 'spare'; this.spareN++; this.bonus += 100; this.coins += 8; }
      if (out && !n) what = 'gutter'; this.ev.push(['rack', o, what, n, pw]);
    }
    /* the first ticket ever: two toppings and a counter, laid out on a clear stretch */
    firstTicket(v) {
      const x = this.nextX(0.6), z = this.genZ, sd = this.pick([-1, 1]), o = this.makeOrder(), t = o.need.flatMap((n, i) => Array(n).fill(i)); this.add(this.cfg.plain[0], v * 3.5, 2.6, x); this.add(this.cfg.rest, v * 3, 2.6, x);
      this.ob('top', z + v * 1.8, { x: x - sd * 0.9, t: t[0] }); this.ob('top', z + v * 3.1, { x: x - sd * 0.9, t: t[1] }); this.coinLine(z + v * 2.2, z + v * 2.8, x - sd * 0.9);
      this.ob('serve', z + v * 5.3, { x: x + sd * 1.3, r: 1.3, zr: 0.7 }); this.zone('ticket', z, this.genZ, 0.6, { order: o }); this.lastP = '';
    }

    /* ---------- orders: toppings and counters are placed on finished track, a few seconds ahead ---------- */
    seated(z) { const g = this.segAt(z, 1e3) && this.segs.find(q => z >= q.z0 && z <= q.z0 + q.len); return g && g.hw >= 1.6 && !g.bob && !g.tilt && !g.amp && !g.side && !g.round && !g.up && !g.road && g.kind !== 'bridge' && z > g.z0 + 2 && z < g.z0 + g.len - 2 ? g : null; }
    clear(z, x, dz, pad) { for (const o of this.objs) { if (o.type === 'coin' || o.type === 'chill' || o.type === 'pool' || o.type === 'gift' || o.type === 'sign' || o.type === 'aim' || o.hit) continue; const run = this.vel(o) ? 14 : 0; if (o.z - z < dz + run && z - o.z < dz && (x === null || Math.abs(o.x - x) < (o.type === 'top' ? 1.1 : o.type === 'puffer' ? 1.5 : o.r || 0) + (o.amp || 0) + pad)) return false; } return true; }
    direct() {
      const q = this.order; if (!q) return; const v = this.speed, from = this.s + Math.max(42, v * 3), to = this.s + Math.max(62, v * 4.4); if (this.topZ < from) this.topZ = from;
      while (this.topZ < to) {
        const z = this.topZ, lesson = this.marks.find(k => k.intro && z > k.z0 - v && z < k.z1 + v * 0.5); if (lesson) { this.topZ = lesson.z1 + v * 0.6; continue; } const busy = this.zones.find(k => k.type !== 'course' && z > k.z0 - v && z < k.z1); if (busy) { this.topZ = busy.z1 + v * 0.3; continue; }
        const c = this.counts(), fly = [0, 0, 0, 0]; let win = false; for (const o of this.objs) if (!o.hit && o.z > this.s) { if (o.type === 'top') fly[o.t]++; else if (o.type === 'serve') win = true; }
        const rem = [0, 1, 2, 3].filter(i => q.need[i] > c[i] + fly[i]);
        /* the counter only comes once everything still needed is on the track, or to clear a spoiled wheel */
        if (!rem.length || this.spoiled) { if (win) return; const w = this.counterSpot(z + v * 0.5); if (!w) return; const sd = this.rnd() < 0.5 ? -1 : 1; this.ob('serve', w.z, { x: w.g.x + sd * w.g.hw / 2, r: w.g.hw / 2, zr: 0.7 }); this.topZ = w.z + v * 1.2; return; }
        const g = this.seated(z); if (!g) { this.topZ += 2; continue; }
        const x = g.x + this.r(-1, 1) * (g.hw - 0.75); if (!this.clear(z, x, v * 0.4, 1)) { this.topZ += 1.5; continue; }
        const t = this.pick(rem); this.ob('top', z, { x, t }); const wrong = [0, 1, 2, 3].filter(i => !q.need[i]);
        if (q.wrong && wrong.length && this.rnd() < q.wrong) { /* tougher tickets put the wrong one right beside the right one, always with room between */
          const x2 = x > g.x ? x - this.r(1.9, 2.4) : x + this.r(1.9, 2.4), z2 = q.n >= 4 ? z : z + v * 0.7; if (Math.abs(x2 - g.x) < g.hw - 0.5 && this.seated(z2) === g && this.clear(z2, x2, v * 0.35, 0.8)) this.ob('top', z2, { x: x2, t: this.pick(wrong) }); }
        this.topZ += v * this.r(1.25, 1.8);
      }
    }
    /* the cure: one patch a tile or two ahead, on the far side from you. At speed it often sits beside something nasty. */
    offer() {
      if (this.objs.some(o => o.type === 'cure' && !o.hit && o.z > this.s - 1)) return; const v = this.speed, to = Math.min(this.s + v * 6.5, this.genZ - 4);
      for (let z = this.s + v * (this.missed ? 1.9 : 2.6); z < to; z += 2) {
        const g = this.seated(z); if (!g || this.zones.some(k => (k.type === 'fondue' || k.type === 'frame') && z > k.z0 - v * 0.6 && z < k.z1)) continue;
        for (const sd of this.x > g.x ? [-1, 1] : [1, -1]) { const x = g.x + sd * (g.hw - 1.15) * this.r(0.7, 1); if (!this.clear(z, x, v * 0.3, 0.75)) continue; this.ob('cure', z, { x, r: 0.95, zr: 1.3 });
          const gx = x - sd * 1.8; if (this.diff > 0.42 && this.rnd() < 0.6 && this.clear(z, gx, v * 0.45, 0.6)) this.ob('shaker', z, { x: gx, r: 0.55, h: 1.7 }); return; }
      }
    }
    /* the prize on a high shelf is decided as it comes into view: a topping you need, a heart if you're on your last one, or a big chunk of cheese */
    gifts() { for (const o of this.objs) if (o.type === 'gift' && o.z - this.s < 50) { const q = this.order, c = this.counts(), rem = q && !this.spoiled ? [0, 1, 2, 3].filter(i => q.need[i] > c[i] + this.objs.filter(k => k.type === 'top' && !k.hit && k.t === i && k.z > this.s).length) : []; if (rem.length) { o.type = 'top'; o.t = this.pick(rem); } else o.type = this.lives < 2 ? 'heart' : 'chunk'; } }
    counterSpot(from) { const v = this.speed; for (const g of this.segs) { if (g.z0 + g.len < from || g.hw < 2.2 || g.belt || g.drag) continue; for (let z = Math.max(from, g.z0 + v * 0.5); z < Math.min(g.z0 + g.len - v * 0.35, this.s + 128); z += 2) if (this.seated(z) === g && this.clear(z, null, v * 0.7, 0) && !this.marks.some(k => k.intro && z > k.z0 - v && z < k.z1 + v * 0.3) && !this.zones.some(k => k.type !== 'course' && z > k.z0 - v * 0.5 && z < k.z1)) return { g, z }; } return null; }

    /* ---------- where things are at a given moment ---------- */
    ox(o, t = this.t) { return o.amp ? o.x + Math.sin((t / o.per + o.ph) * 6.28318) * o.amp : o.x; }
    down(o, t = this.t) { const k = (((t / o.per + o.ph) % 1) + 1) % 1; return k < 0.45 ? 0 : k < 0.55 ? (k - 0.45) * 10 : k < 0.85 ? 1 : 1 - (k - 0.85) / 0.15; }
    /* pufferfish radius, and half the opening between the chopsticks */
    puff(o, t = this.t) { return lerp(0.55, 1.45, 0.5 + 0.5 * Math.sin((t / o.per + o.ph) * 6.28318)); }
    open(o, t = this.t) { return lerp(0.95, 1.7, 0.5 + 0.5 * Math.sin((t / o.per * 1.7 + o.ph) * 6.28318)); }
    vel(o) { return o.type === 'ball' ? 4 : o.type === 'pin' || o.type === 'sweep' ? 3 : o.type === 'wave' ? 4 : 0; }
    segAt(z, x = this.x) { let b = null, bd = 1e9; for (const g of this.segs) if (z >= g.z0 && z <= g.z0 + g.len) { const d = Math.abs(x - g.x) - g.hw; if (d < bd) { bd = d; b = g; } } return b; }
    on(g, x, z) { if (!g || g.snap) return false; let hw = g.hw; if (g.round) { const k = (z - g.z0) / g.len * 2 - 1; hw *= Math.sqrt(Math.max(0, 1 - k * k * k * k)); } return Math.abs(x - g.x) <= hw + 0.12; }
    /* how far down its ramp a high shelf has come at z: 0 on the flat, 1 at the bottom, easing in and out */
    /* height of a piece of track under x: tossed pizzas bob, trays tilt, cheese bridges sag */
    gh(g, x = this.x, z = this.s) { return !g ? 0 : g.up ? g.up * (1 - slope(g, z)) : g.bob ? g.bob * (0.5 + 0.5 * Math.sin(this.t * 2.2 + g.ph)) : g.tilt ? (x - g.x) * Math.tan(g.a) : g.load ? -g.load * 0.8 : 0; }

    /* ---------- one tick ---------- */
    jump() { this.jumpBuf = 0.14; }
    steer(dx) { this.tx += dx; }
    step(dt = STEP) {
      if (this.mode === 'dead') return;
      if (this.slow > 0) { this.slow = Math.max(0, this.slow - dt); dt *= 0.62; }
      this.t += dt; const t = this.t;
      this.rushK += ((this.rush ? 1 : 0) - this.rushK) * Math.min(1, dt * 3); this.speed = Math.min(MAX_SPEED, this.v0 + (MAX_SPEED - this.v0) * this.diff) * (1 + 0.08 * this.rushK);
      this.big = clamp(this.big + (this.bigEnd ? 3.2 : -3.6) * dt, 0, 1); if (this.bigEnd && this.s > this.bigEnd) { this.bigEnd = 0; this.inv = Math.max(this.inv, 1.3); this.ev.push(['small']); }
      for (const g of this.segs) {
        if (g.tilt) g.a = g.tilt * Math.sin(t * g.w + g.ph);
        if (g.kind === 'bridge' && g !== this.cur) g.load = Math.max(0, g.load - dt * 2.4);
        let nx = g.x;
        if (g.amp) nx = g.cx + Math.sin(t * g.w + g.ph) * g.amp;
        else if (g.side) nx = g.cx + g.side * 0.62 * clamp((this.s + 14 - g.z0) / 12, 0, 1);
        if (nx !== g.x) { if (this.ground && g === this.cur) { this.x += nx - g.x; this.tx += nx - g.x; } g.x = nx; }
      }
      this.inv = Math.max(0, this.inv - dt); this.slip = Math.max(0, this.slip - dt * 0.55); this.bump = Math.max(0, this.bump - dt * 3); this.wrap = Math.max(0, this.wrap - dt); this.bumpers = Math.max(0, this.bumpers - dt); this.coldT = Math.max(0, this.coldT - dt); this.boost = Math.max(0, this.boost - dt * 5);
      this.jumpBuf -= dt; this.streakT -= dt; if (this.streakT < 0) this.streak = 0;
      if (this.ordersOn) { if (!this.order) { this.orderT -= dt; if (this.orderT <= 0) this.newOrder(); } if (!this.beat) this.direct(); }
      this.beat = ((this.beat || 0) + 1) % 12; if (!this.beat) { this.gifts(); if (this.trouble) this.offer(); }
      if (this.lesson && this.s > this.lessonEnd) { this.lesson = false; this.ev.push(['taught']); }
      while (this.marks.length && this.s > this.marks[0].z1 + 1) { const k = this.marks.shift(); if (k.near) this.ev.push([k.bad ? 'lost' : 'passed', null, k.name]); }
      for (const k of this.marks) { if (k.near) continue; if (this.s + this.speed * 2 < k.z0) break; k.near = true; this.ev.push(['near', null, k.name, k.intro]); }

      for (const z of this.zones) { if (!z.on && this.s > z.z0 - z.lead * this.speed) { z.on = true; this.enter(z); } }
      while (this.zones.length && this.s > this.zones[0].z1) { const z = this.zones.shift(); if (z.type === 'rush') { this.rush = false; this.ev.push(['rushed', null, !this.rushHit]); if (!this.rushHit) { this.bonus += 100; if (this.cfg.finale === 'fondue') this.stock(); } } else if (z.type === 'dark') { this.dark = false; this.ev.push(['light']); } }

      if (this.mode === 'bubble') {
        this.s += Math.max(this.speed, (this.safe.z0 + 2 - this.s) * 3) * dt; this.y = lerp(this.y, 2.2, 1 - Math.exp(-5 * dt));
        this.x = lerp(this.x, this.safe.x, 1 - Math.exp(-5 * dt)); this.tx = this.x; this.bub -= dt;
        if (this.s > this.safe.z0 + 1.5 && this.bub <= 0) { this.mode = 'run'; this.vy = 0; this.ground = false; this.inv = 1.8; this.swing = false; }
        this.tidy(); return;
      }
      if (this.bigEnd && this.cur) { const g = this.cur; this.tx = clamp(this.tx, g.x - g.hw + 0.3, g.x + g.hw - 0.3); this.melt = 0; this.slip = 0; this.trouble = ''; }
      this.s += (this.speed + this.belt + this.boost) * dt;

      let seg = this.cur = this.segAt(this.s), slide = false;
      /* two roads: anyone who ends up against the side of the high shelf slides down onto the low road */
      if (seg && (seg.up || seg.road) && (this.ground || this.vy <= 0)) { const lo = seg.up ? seg.low : seg, hi = lo.hi, by = hi && this.s >= hi.z0 && this.s <= hi.z0 + hi.len, wall = by ? Math.min(1.6, this.gh(hi) - 0.35) : this.ground ? -9 : 1.6; if (this.y < wall && (this.x - lo.x) * lo.sd > lo.hw - 0.1 && Math.abs(this.x - lo.x) < 3.9) { seg = this.cur = lo; slide = true; this.x += (lo.x + lo.sd * (lo.hw - 0.3) - this.x) * Math.min(1, dt * 14); this.tx = this.x; } }
      /* gutters: they catch the wheel and carry it along. Jump to hop out. */
      if (seg && seg.gut && !this.gut && this.y < 0.05 && this.vy <= 0 && !this.bigEnd) { const off = this.x - seg.x; if (Math.abs(off) > seg.hw + 0.1 && Math.abs(off) < seg.hw + 1.3) { this.gut = Math.sign(off); this.gutters++; this.vy = 0; this.ev.push(['gutter']); } }
      if (this.gut) {
        if (!seg || !seg.gut) this.gut = 0; else {
          const end = seg.z0 + seg.len - this.s, out = this.jumpBuf > 0 || end < this.speed * 0.14; this.x = lerp(this.x, seg.x + this.gut * (seg.hw + 0.5), Math.min(1, dt * 12)); this.tx = this.x; this.vx = 0; this.y = -0.42; this.ground = true;
          if (out) { const T = this.air; this.tx = seg.x + this.gut * (seg.hw - 0.8); this.gut = 0; this.y = 0; this.vy = 8 * 1.85 / (T * T) * T / 2; this.ground = false; this.jumpBuf = 0; this.coyote = 0; this.ev.push(['jump']); }
          else { this.tidy(); return; }
        }
      }
      const narrow = seg && seg.hw < 1.2 && !seg.side;
      const sup = slide || this.on(seg, this.x, this.s), h = this.gh(seg);
      /* balance: the wheel always wants to drift; thin tracks, water, missing slices and lopsided toppings make it worse */
      const amp = this.ground ? 0.25 + this.diff * 0.45 + Math.min(0.5, Math.max(0, this.t - 120) / 360) + this.slip * 1.3 + (3 - this.lives) * 0.12 + (narrow ? 0.35 : 0) + (this.wheel === 'roll' ? this.melt * 0.7 : 0) : 0;
      this.wob = (Math.sin(t * 1.27) + 0.6 * Math.sin(t * 2.83 + 1)) * amp;
      let drift = this.wob; this.belt = 0;
      if (this.ground) { drift += this.pull * 0.3; if (seg && seg.tilt) drift -= Math.sin(seg.a) * 9; if (seg && seg.belt) this.belt = seg.belt; if (seg && seg.drag) drift += seg.drag; if (seg && seg.turn) drift += seg.turn * ((this.s - seg.z0) / seg.len * 2 - 1); }
      this.tx += drift * dt; this.tx = clamp(this.tx, this.x - 3, this.x + 3);
      if (this.bumpers > 0 && seg && seg.gut) { const w = seg.hw - 0.25, off = this.x - seg.x; if (Math.abs(off) > w) { this.x = seg.x + Math.sign(off) * w; this.tx = seg.x + Math.sign(off) * (w - 0.5); this.vx *= -0.6; this.ev.push(['bump']); } }
      const gum = this.trouble === 'gum' ? this.melt : 0, k = this.slip > 0 ? 46 : lerp(150, 52, gum), c = this.slip > 0 ? 7 : lerp(21, 12.5, gum);
      this.vx += ((this.tx - this.x) * k - this.vx * c) * dt; this.x += this.vx * dt;

      const T = this.air, G = 8 * 1.85 / (T * T);
      if (this.ground) { if (!sup) { this.ground = false; this.coyote = this.pl.gentle || this.pl.runs < 4 ? 0.2 : 0.13; } else if (this.y - h > 0.3) { this.ground = false; this.vy = 0; this.coyote = 0; } else { this.y = h; if (seg.kind === 'bridge') { seg.load += dt / 1.45; if (seg.load >= 1) { seg.snap = 1; this.ev.push(['snap', seg]); } } } }
      if (!this.ground) this.coyote -= dt;
      if (this.jumpBuf > 0 && (this.ground || this.coyote > 0)) { this.vy = G * T / 2 * (1 - this.melt * 0.12); if (this.trouble === 'loose') { this.melt = Math.max(this.melt, Math.min(this.cap, this.melt + lerp(0.15, 0.22, this.diff))); this.ev.push(['peel']); } this.ground = false; this.coyote = 0; this.jumpBuf = 0; this.ev.push(['jump']); }
      if (!this.ground) {
        if (seg && seg.kind === 'bridge' && !seg.snap) seg.load = Math.max(0, seg.load - dt * 2.4);
        this.vy -= G * dt; const py = this.y; this.y += this.vy * dt;
        if (this.vy <= 0 && this.y <= h && py > h - 0.4 && sup) { this.y = h; this.vy = 0; this.ground = true; this.ev.push(['land']); }
        if (this.string && this.y < -0.9) { this.string = false; this.swing = true; this.float('swing'); if (this.rush) this.rushHit = true; this.tidy(); return; }
        if (this.y < -5) { this.ev.push(['fall']); this.cause = 'a long drop'; this.hurt(true); }
      }

      /* hazards and goodies */
      this.hot = this.cold = false; this.edge = ''; const s = this.s, y = this.y;
      for (const o of this.objs) {
        const mv = this.vel(o); if (mv && o.z - s < 34) { o.z -= mv * dt; if (o.z < o.min) o.hit = 1; }
        const dz = o.z - s; if (o.type === 'serve' && !o.hit && dz > -0.6 && dz < this.speed * 2) this.edge = this.status; if (dz > 8 || dz < -8 || o.hit) continue;
        if (this.bigEnd && Math.abs(dz) < 1.1 && SMASH.includes(o.type) && Math.abs(this.x - this.ox(o)) < (o.r || 1) + 0.95) { o.hit = 1; o.smash = t; this.smashes++; this.bonus += 20; if (o.type === 'stack') { this.coins++; if (o.t >= 0) { const q = this.order; if (q && !this.spoiled && this.counts()[o.t] < q.need[o.t]) { this.stuck.push({ t: o.t, side: this.stuck.length % 2 ? -1 : 1 }); for (const k of this.objs) if (k.type === 'top' && !k.hit && k.z > this.s + 20 && this.counts()[k.t] >= q.need[k.t] && q.need[k.t]) k.hit = 1; this.ev.push(['grab', o, true]); } } } this.ev.push(['smash', o]); continue; }
        const dx = Math.abs(this.x - this.ox(o)), az = Math.abs(dz);
        switch (o.type) {
          case 'coin': if (az < 0.9 && dx < (this.bigEnd ? 1.9 : 0.95) && Math.abs(y + 0.75 - o.y) < (this.bigEnd ? 1.8 : 1.1)) { o.hit = 1; this.coins += this.rush ? 2 : 1; this.bonus += this.rush ? 10 : 5; this.streak = Math.min(24, this.streak + 1); this.streakT = 1.2; this.ev.push(['coin', o]); } break;
          case 'top': if (az < 0.8 && dx < 0.85 && Math.abs(y - (o.up || 0)) < 1.1) this.grab(o); break;
          case 'heart': if (az < 0.9 && dx < 0.95 && Math.abs(y - (o.up || 0)) < 1.3) { o.hit = 1; this.lives = Math.min(3, this.lives + 1); this.ev.push(['heal', o]); } break;
          case 'chunk': if (az < 0.9 && dx < 0.95 && Math.abs(y - (o.up || 0)) < 1.3) { o.hit = 1; this.coins += 10; this.bonus += 50; this.ev.push(['chunk', o]); } break;
          case 'serve': if (dz < 0.2 && dx < o.r + 0.1 && this.stuck.length) { o.hit = 1; o.rang = t; if (this.status === 'right') this.served(o); else { o.no = 1; this.stuck.length = 0; this.ev.push(['reject', o]); } } else if (dz < -0.7) o.hit = 1; break;
          case 'flame': if (az < o.zr && dx < o.r && y < 0.9) this.hot = true; break;
          case 'soy': case 'soda': if (az < o.zr && dx < o.r && y < 0.5) this.hot = true; break;
          case 'cure': if (this.trouble && az < o.zr && dx < o.r + 0.15 && y < 0.6) { o.used = t; this.heal(); } else if (dz < -1.4) { o.hit = 1; if (this.trouble) { this.missed++; this.ev.push(['missed']); } } break;
          case 'oil': if (az < o.zr && dx < o.r && y < 0.3) { if (this.slip < 0.4) this.ev.push(['oily', o]); this.slip = 0.85; } break;
          case 'skit': if (az < 0.6 && dx < 0.72 && y < 1) { o.hit = 1; o.smash = t; this.coins++; this.bonus += 10; this.ev.push(['skit', o]); } break;
          case 'rack': if (dz <= 0.3 && o.pins) this.roll(o); break;
          case 'roller': if (az < this.speed * 0.055 && dx < o.r + 0.3 && y < 1.3 && this.inv <= 0 && !this.god) { this.cause = NAMES.roller; o.bang = 1; this.ev.push(['hit', o]); this.hurt(false); } break;
          case 'paw': if (az < 0.8 && y < 1.05 && this.inv <= 0 && !this.god && this.down(o) > 0.2 && (this.x - this.tip(o)) * o.sd > -0.45) { this.cause = NAMES.paw; this.ev.push(['hit', o]); this.hurt(false); } break;
          case 'stack': if (!this.bigEnd && az < 0.7 && dx < o.r + 0.25 && y < 1.6 && this.inv <= 0) { o.hit = 1; o.smash = t; const n = Math.min(5, this.coins); this.coins -= n; this.inv = 0.5; this.ev.push(['bonk', o, n]); } break;
          case 'water': if (az < o.zr && dx < o.r && this.down(o) > 0.5) { if (this.slip < 0.5) this.ev.push(['splash', o]); this.slip = 1; if (this.trouble) { this.heal('water'); } if (this.stuck.length) { this.ev.push(['washed', null, this.stuck.length]); this.stuck.length = 0; } } break;
          case 'wave': if (az < 0.7 && y < 0.75 && this.inv <= 0) { o.hit = 1; this.ev.push(['splash', o]); if (!this.wrap) { this.upset(); this.melt = Math.max(this.melt, Math.min(this.cap, this.melt + 0.3)); this.slip = Math.max(this.slip, 0.6); } } break;
          case 'wasabi': if (az < 1 && dx < o.r && y < 0.5) { o.hit = 1; this.boost = 7; this.ev.push(['boost', o]); } break;
          case 'dough': if (az < o.zr && dx < o.r + 0.3 && y < 0.25 && this.vy <= 0) { this.vy = G * T / 2 * 1.42; this.ground = false; this.coyote = 0; o.sq = t; this.ev.push(['boing', o]); } break;
          case 'pool': case 'gift': case 'sign': case 'aim': break;
          default: {
            if (dz <= 0 && !o.past) { o.past = 1; const m = dx - (o.type === 'puffer' ? this.puff(o) : o.r) - WHEEL * 0.8; if (m > 0 && m < 0.42 && o.type !== 'pinch' && this.inv <= 0 && (!o.h || y < o.h) && ((o.type !== 'fork' && o.type !== 'cleave' && o.type !== 'shoe') || this.down(o) > 0.5)) { this.closes++; this.bonus += 15; this.ev.push(['close', o]); } }
            let near = az < (o.type === 'trap' ? 0.42 : 0.7);
            if (near) near = o.type === 'pinch' ? dx > this.open(o) - 0.3 : dx < (o.type === 'puffer' ? this.puff(o) : o.r) + WHEEL * 0.8;
            if (near && (!o.h || y < o.h - 0.15) && ((o.type !== 'fork' && o.type !== 'cleave' && o.type !== 'shoe') || this.down(o) > 0.5)) { if (this.inv <= 0 && !this.god) { o.hit = 1; this.cause = (PLACE[this.map] || {})[o.type] || NAMES[o.type] || 'the kitchen'; this.ev.push(['hit', o]); this.hurt(false); } }
          }
        }
        if (this.mode !== 'run') break;
      }
      this.cold = this.coldT > 0; if (this.hot && !this.wrap && !this.bigEnd && this.inv <= 0) { this.upset(); this.melt = Math.max(this.melt, Math.min(this.cap, this.melt + dt)); }
      if (this.wrap && this.trouble) this.heal();
      if (this.trouble) { const d = this.diff, more = this.trouble === 'burn' ? dt / lerp(11.5, 8.5, d) : this.trouble === 'gum' ? Math.abs(this.vx) * dt * lerp(0.05, 0.07, d) + dt * 0.012 : dt * 0.015; this.melt = Math.max(this.melt, Math.min(this.cap, this.melt + more)); if (this.melt >= 1) { const free = this.freeT; this.trouble = ''; this.melt = 0; this.cause = { burn: 'the burners', loose: 'too much soy sauce', gum: 'a sticky soda spill' }[this.kind]; this.ev.push(['melted']); this.hurt(false, free); } }
      else this.melt = Math.max(0, this.melt - dt * (this.cold ? 2.4 : 0.6));
      this.tidy();
    }

    /* ---------- trouble with the wheel ----------
       The meter can't fill until two patches of the cure have gone by, so there are always two chances. */
    get cap() { return this.missed < 1 ? 0.62 : this.missed < 2 ? 0.93 : 1; }
    upset() { if (this.trouble) return; const k = this.marks.find(q => this.s < q.z1 + 1); this.trouble = this.kind; this.missed = 0; this.freeT = this.lesson || !!(k && k.intro && this.s > k.z0 - 2); this.melt = Math.max(this.melt, 0.14); this.ev.push(['trouble']); }
    heal(how) { this.trouble = ''; this.missed = 0; this.coldT = 0.8; this.bonus += 25; for (const o of this.objs) if (o.type === 'cure' && !o.hit) o.hit = 1; this.ev.push([how === 'water' ? 'doused' : 'fixed']); }
    /* the end of the cat's paw: resting off to one side, then right across the middle */
    tip(o, t) { return o.x + o.sd * (3.4 - this.down(o, t) * 3.6); }

    /* ---------- toppings and orders ---------- */
    grab(o) {
      o.hit = 1; let sd = Math.sign(o.x - this.x); if (Math.abs(o.x - this.x) < 0.1) sd = this.rnd() < 0.5 ? -1 : 1;
      const q = this.order, ok = !!q && this.counts()[o.t] < q.need[o.t]; if (this.stuck.length < MAX_STUCK) this.stuck.push({ t: o.t, side: sd });
      this.ev.push(['grab', o, ok]);
    }
    /* a player's first 3 tickets need 2 toppings, the next 3 need 3, then 4. Later runs open with an easy one. */
    newOrder() { this.order = this.makeOrder(); this.topZ = 0; this.ev.push(['order']); }
    makeOrder() {
      const T = this.tickets, warm = this.orders === 0 || T < 3, n = warm ? 2 : T < 6 ? 3 : 4, a = Math.floor(this.rnd() * 4), kinds = [a, (a + 1 + Math.floor(this.rnd() * 3)) % 4], need = [0, 0, 0, 0];
      if (n > 2) kinds.push([0, 1, 2, 3].filter(i => !kinds.includes(i))[Math.floor(this.rnd() * 2)]); for (let i = 0; i < n; i++) need[kinds[i % kinds.length]]++;
      return { need, n, easy: warm, wrong: warm ? 0 : n === 3 ? 0.4 : 0.7, slice: this.orders % 2 === 1, id: this.orders };
    }
    /* every order earns a power-up; every second order also brings back one lost life */
    served(o) {
      const q = this.order; this.order = null; this.orders++; this.tickets++; this.orderT = this.pl.runs < 1 && this.tickets === 1 ? 45 : this.tickets < 3 ? 11 : 4 + Math.min(8, this.orders); this.bonus += 50 + q.n * 25; this.stuck.length = 0; for (const k of this.objs) if (k.type === 'top' && !k.hit) k.hit = 1;
      const heal = q.slice && this.lives < 3; if (heal) this.lives++; const own = { shield: this.shield, string: this.string }, p = this.pick(this.cfg.powers.filter(k => !own[k]).concat(own.shield && own.string ? this.cfg.powers : [])); this.power(p); this.ev.push(['served', o, p, heal]);
    }
    power(p) { if (p === 'shield') this.shield = true; else if (p === 'string') this.string = true; else if (p === 'wrap') { this.wrap = 14; } else if (p === 'ginger') this.slow = 7; else if (p === 'bumpers') this.bumpers = 20; else if (p === 'lucky') this.lucky = true; }

    enter(z) {
      if (z.type === 'rush') { this.rush = true; this.rushHit = false; this.ev.push(['rush']); }
      else if (z.type === 'frame') this.ev.push(['frame']);
      else if (z.type === 'dark') { this.dark = true; this.ev.push(['dark']); }
      else if (z.type === 'course') { this.reached = z.n; this.ev.push(['course', null, z.n]); }
      else if (z.type === 'ticket') { this.ordersOn = true; if (!this.order) { this.order = z.order; this.topZ = z.z1; this.ev.push(['order']); } }
      else if (z.type === 'fondue' && this.rushHit && !z.free) this.ev.push(['dry']);
      else if (z.type === 'fondue') { this.trouble = ''; this.bigEnd = z.z1; this.bigZ = z.z0; this.melt = 0; this.slip = 0; this.rescued = false; this.ev.push(['big']); }
    }
    float(name) {
      this.safe = this.segs.find(g => g.z0 > this.s - 1 && g.hw > 1.5 && !g.amp && !g.bob && !g.tilt && !g.side && !g.belt && !g.drag && !g.turn && !g.up && !g.road && g.kind !== 'bridge' && g.len > this.speed * 1.1) || this.segs[this.segs.length - 1];
      this.mode = 'bubble'; this.bub = 0.9; this.vy = 0; this.vx = 0; this.slip = 0; this.boost = 0; this.belt = 0; this.gut = 0; this.trouble = ''; this.ev.push([name]);
    }
    hurt(fell, pardon) {
      if (this.shield && !fell) { this.shield = false; this.inv = 1.4; this.ev.push(['block']); return; }
      const k = this.marks.find(q => this.s < q.z1 + 1); if (k) k.bad = true;
      /* the first taste of anything is free: meeting something new never costs a heart */
      const free = pardon || this.lesson || !!this.bigEnd || !!(k && k.intro && this.s > k.z0 - this.speed * 0.5); if (free && !this.bigEnd) this.ev.push(['free']);
      if (!this.god && !free) { this.lives--; if (this.rush) this.rushHit = true; } this.bump = 1; this.streak = 0;
      if (this.stuck.length) { this.ev.push(['drop', null, this.stuck.length]); this.stuck.length = 0; }
      if (this.lives <= 0) { this.mode = 'dead'; this.ev.push(['dead']); return; }
      if (fell) { this.melt = 0; this.float('bubble'); } else this.inv = 1.6;
    }
    tidy() {
      const cut = this.s - this.keep;
      while (this.segs.length && this.segs[0].z0 + this.segs[0].len < cut) this.gone.push(this.segs.shift());
      if (this.objs.length && (this.sweep = ((this.sweep || 0) + 1) % 30) === 0) { const o = this.objs; let j = 0; for (let i = 0; i < o.length; i++) { if (o[i].z < cut && !(o[i].smash && this.t - o[i].smash < 0.9) && !(o[i].type === 'roller' && this.s - o[i].z < this.speed * 1.7) && !(o[i].type === 'rack' && this.s - o[i].z < this.speed * 1.3)) this.gone.push(o[i]); else o[j++] = o[i]; } o.length = j; }
      this.fill();
    }
  }
  /* sideways place and depth of each pin in the rack */
  const PINS = [0, 1, 1, 2, 2, 2, 3, 3, 3, 3].map((r, i) => [(i - r * (r + 1) / 2 - r / 2) * 0.72, r * 0.62]);
  const PLACE = { sushi: { shaker: 'a soy sauce bottle' }, bowl: { shaker: 'a wet floor cone', trap: 'a floor bumper' } }; /* same rule, different object */
  const NAMES = { roller: 'a runaway bowling ball', paw: 'the lucky cat', sweep: 'the pin sweeper', shoe: 'a giant bowling shoe', shaker: 'a salt shaker', trap: 'a mousetrap', pend: 'a swinging obstacle', fork: 'a fork', ball: 'a runaway meatball', cutter: 'a pizza cutter', pin: "the chef's rolling pin", cleave: "the chef's cleaver", pinch: 'chopsticks', puffer: 'a pufferfish' };

  /* ---------- challenges: v is the speed now, d the difficulty; lengths are in seconds times v so they stay fair as it speeds up ---------- */
  const PATTERNS = {
    /* shared */
    pend(v, d) {
      const n = 1 + Math.round(d * 2), x = this.nextX(), z = this.genZ; this.add(this.cfg.plain[0], v * (1.4 + n * 0.8), 2.4, x);
      for (let i = 0; i < n; i++) this.ob('pend', z + v * (0.85 + i * 0.8), { x, amp: 2.1, r: 0.62, per: lerp(3.2, 2.3, d) });
    },
    cleave(v, d) {
      const n = 2 + Math.round(d), x = this.nextX(), z = this.genZ; this.add(this.cfg.plain[0], v * (1.4 + n * 0.8), 2.4, x); let sd = this.pick([-1, 1]);
      for (let i = 0; i < n; i++) { this.ob('cleave', z + v * (0.9 + i * 0.8), { x: x + sd * 1.25, r: 1.1, per: 1.9 }); sd = -sd; }
    },
    tray(v, d) {
      const x = this.nextX(0.8), z = this.genZ, L = v * lerp(1.6, 2.4, d); this.add('tray', L, 2.1, x, { tilt: lerp(0.12, 0.19, d), w: lerp(1.3, 1.9, d), ph: this.r(0, 6.28) }); this.coinLine(z + v * 0.4, z + L - v * 0.3, x - 0.7, 0.75, x + 0.7);
    },
    /* pizza shop */
    cruise(v, d) {
      const L = v * 2.6, x = this.nextX(), z = this.genZ; this.add(this.plain(), L, 2.3, x);
      const n = 1 + Math.round(d * 1.4), side = this.rnd() < 0.5 ? -1 : 1;
      for (let i = 0; i < n; i++) { const q = z + v * (0.75 + i * 0.65), sd = i % 2 ? -side : side;
        this.ob('shaker', q, { x: x + sd * 1.15, r: 0.6, h: 1.7 }); this.ob('coin', q, { x: x - sd * 1.1, y: 0.75 }); }
    },
    traps(v, d) {
      const n = d > 0.45 && this.rnd() < 0.6 ? 2 : 1, x = this.nextX(), z = this.genZ; this.add('board', v * (1.5 + n * 0.95), 2.2, x);
      for (let i = 0; i < n; i++) { const q = z + v * (0.85 + i * 1); this.ob('trap', q, { x, r: 2.1, h: 0.45 }); this.coinArc(q - v * 0.22, q + v * 0.22, x, x, 1.1); }
    },
    hop(v, d) {
      const n = 3 + Math.floor(this.rnd() * (2 + d * 3));
      for (let i = 0; i < n; i++) { const len = v * (this.air - 0.08), x = this.nextX(0.6 + d * 0.8), z = this.genZ;
        this.add('disc', len, Math.min(len / 2, 2.3), x, { round: 1 }); this.ob('coin', z + len / 2, { x, y: 0.75 }); if (i < n - 1) this.gap(0.2); }
    },
    fire(v, d) {
      const x = this.nextX(), z = this.genZ, L = v * 2.2; this.add('stove', L, 2.4, x);
      const n = 2 + Math.round(d), sd = this.rnd() < 0.5 ? -1 : 1;
      for (let i = 0; i < n; i++) this.ob('flame', z + v * (0.65 + i * 0.45), { x: x + (i % 2 ? -sd : sd) * 0.95, r: 1.05, zr: 1.1 });
    },
    /* the pizza is cut as you reach it: the side with the cheese cubes may also hide a salt shaker */
    slices(v, d) {
      const x = this.nextX(0.8); this.add('pizza', v * 0.9, 2.5, x); const z = this.genZ, L = v * 1.7, sd = this.pick([-1, 1]);
      this.add('slice', L, 1.2, x - 1.25, { side: -1, cx: x - 1.25 }); this.genZ = z; this.add('slice', L, 1.2, x + 1.25, { side: 1, cx: x + 1.25 }); this.cx = x;
      this.coinLine(z + v * 0.4, z + L - v * 0.2, x + sd * 1.9); this.coinLine(z + v * 0.4, z + L - v * 0.2, x + sd * 0.75); if (d > 0.15) this.ob('shaker', z + v * 1.05, { x: x + sd * 1.25, r: 0.45, h: 1.7 });
      this.gap(0.18); this.add('board', v * 1.2, 2.5, x);
    },
    baguette(v, d) { const x = this.nextX(0.8), z = this.genZ, L = v * lerp(1.2, 2.1, d); this.add('baguette', L, lerp(1.05, 0.78, d), x); this.coinLine(z + v * 0.4, z + L - 1, x); },
    knife(v) { const x = this.nextX(0.6), z = this.genZ, L = v * 1.5; this.add('knife', L, 0.68, x); this.coinLine(z + v * 0.4, z + L - 1, x); },
    /* water does three things: puts out a dripping wheel, washes every topping off, and makes you slide towards the next obstacle */
    faucet(v, d) {
      const x = this.nextX(), z = this.genZ, n = 1 + Math.round(d), f = this.map === 'sushi' ? 'lacquer' : 'box'; this.add(f, v * (1.9 + n * 0.95), 2.4, x); let k = this.pick([-1, 1]);
      for (let i = 0; i < n; i++) { this.ob('water', z + v * (0.8 + i * 0.95), { x: x + k * (i ? 1.1 : 0.55), r: 0.85, zr: 0.9 }); this.ob('coin', z + v * (0.8 + i * 0.95), { x: x - k * 1.4, y: 0.75 }); k = -k; }
      const q = z + v * (1.15 + n * 0.95); this.ob('shaker', q, { x: x + k * 1.1, r: 0.6, h: 1.7 }); this.ob('coin', q, { x: x - k * 1.1, y: 0.75 });
    },
    pour(v, d) { PATTERNS.faucet.call(this, v, d); },
    /* a choice of two roads. Dough covers one side: bounce up to the shelf for the prize, or stay low and jump what's in the way. */
    bounce(v, d) {
      const x = this.nextX(), z = this.genZ, L = v * 1.35, sd = this.pick([-1, 1]), up = 2.4; this.add(this.cfg.plain[0], L, 2.4, x, { gut: false });
      this.ob('dough', z + L - 1.5, { x: x + sd * 1.25, r: 1.05, zr: 1.3 }); this.coinLine(z + v * 0.35, z + v * 0.95, x + sd * 1.2);
      const z2 = this.genZ, down = v * 0.85, R = v * 3.2, low = this.add(this.map === 'bowl' ? 'lanes' : 'board', R, 1.2, x - sd * 1.25, { road: 1, sd }); this.genZ = z2 + v * 0.3; low.hi = this.add('shelf', R - v * 0.3, 1.2, x + sd * 1.25, { up, low, sd, down }); this.genZ = z2 + R; this.cx = x;
      this.ob('trap', z2 + v * 1.1, { x: low.x, r: 1.1, h: 0.45, slim: 1 }); if (d > 0.4) this.ob('trap', z2 + v * 2.05, { x: low.x, r: 1.1, h: 0.45, slim: 1 });
      this.coinLine(z2 + v * 1, z2 + v * 1.9, x + sd * 1.25, up + 0.75); this.ob('gift', z2 + v * 2.2, { x: x + sd * 1.25, up, r: 0.6 }); this.add(this.cfg.plain[0], v * 1.3, 2.5, x);
    },
    /* chef's hands: a rolling pin comes at you, jump it */
    pin(v, d) {
      const n = d > 0.55 ? 2 : 1, x = this.nextX(), z = this.genZ; this.add('board', v * (1.9 + n), 2.3, x);
      for (let i = 0; i < n; i++) this.ob('pin', z + v * (1.4 + i * 1.15), { x, r: 2.4, h: 0.8, min: z + 1 });
    },
    forks(v, d) {
      const n = 2 + Math.round(d * 2), x = this.nextX(), z = this.genZ; this.add('pizza', v * (1.4 + n * 0.6), 2.4, x); let sd = this.pick([-1, 1]);
      for (let i = 0; i < n; i++) { this.ob('fork', z + v * (0.8 + i * 0.6), { x: x + sd * 1.15, r: 0.72, per: 1.7 }); sd = -sd; }
    },
    /* mozzarella bridge: sinks while you touch it, springs back while you're in the air */
    bridge(v, d) { const x = this.nextX(0.8), z = this.genZ, L = v * lerp(1.7, 2.6, d); this.add('bridge', L, 1.7, x); for (let q = z + v * 0.6; q < z + L - v * 0.3; q += v * 0.8) this.coinArc(q, q + v * 0.45, x, x, 1.1); },
    sway(v, d) {
      const n = 2 + Math.round(d * 2);
      for (let i = 0; i < n; i++) { const len = v * 0.85; this.add('sway', len, 1.7, clamp(this.cx, -1, 1), { amp: lerp(0.5, 1.25, d), ph: this.r(0, 6.28), w: lerp(0.9, 1.4, d) }); if (i < n - 1) this.gap(0.18); }
    },
    /* chef's hands: ride the pizzas being tossed */
    toss(v, d) {
      const n = 2 + Math.round(d * 2);
      for (let i = 0; i < n; i++) { const len = v * (this.air + 0.02), x = this.nextX(0.5 + d * 0.5), z = this.genZ; this.add('toss', len, 2.2, x, { round: 1, bob: lerp(0.4, 0.75, d), ph: this.r(0, 6.28) }); this.ob('coin', z + len / 2, { x, y: 1.2 }); if (i < n - 1) this.gap(0.18); }
    },
    balls(v, d) {
      const n = 2 + Math.round(d * 2), x = this.nextX(), z = this.genZ; this.add('board', v * (1.6 + n * 0.75), 2.4, x); let k = this.pick([-1, 0, 1]);
      for (let i = 0; i < n; i++) { this.ob('ball', z + v * (0.95 + i * 0.75), { x: x + k * 1.45, r: 0.72, h: 1.3, min: z }); k = k === 0 ? this.pick([-1, 1]) : this.pick([0, -k]); }
    },
    cutter(v, d) {
      const n = 1 + Math.round(d), x = this.nextX(), z = this.genZ; this.add('pizza', v * (1.5 + n * 0.85), 2.5, x);
      for (let i = 0; i < n; i++) this.ob('cutter', z + v * (0.9 + i * 0.85), { x, amp: 1.8, r: 0.5, per: lerp(3.4, 2.6, d) });
    },
    /* chef's mixes: two things the player already knows, at the same time */
    slick(v) {
      const x = this.nextX(), z = this.genZ, sd = this.pick([-1, 1]); this.add('box', v * 3.1, 2.5, x); this.ob('water', z + v * 0.75, { x, r: 0.85, zr: 0.9 });
      this.ob('shaker', z + v * 1.65, { x: x + sd * 1.25, r: 0.6, h: 1.7 }); this.ob('shaker', z + v * 2.5, { x: x - sd * 1.25, r: 0.6, h: 1.7 }); this.coinLine(z + v * 1.5, z + v * 1.8, x - sd * 1.1); this.coinLine(z + v * 2.35, z + v * 2.65, x + sd * 1.1);
    },
    grill(v) {
      const x = this.nextX(), z = this.genZ, sd = this.pick([-1, 1]); this.add('stove', v * 3, 2.4, x); this.ob('flame', z + v * 0.7, { x: x + sd * 0.95, r: 1.05, zr: 1.1 }); this.ob('trap', z + v * 1.5, { x, r: 2.1, h: 0.45 }); this.ob('flame', z + v * 2.3, { x: x - sd * 0.95, r: 1.05, zr: 1.1 });
    },
    alley(v) {
      const x = this.nextX(), z = this.genZ; this.add('pizza', v * 3.7, 2.5, x); let sd = this.pick([-1, 1]);
      for (let i = 0; i < 4; i++) { if (i % 2) this.ob('fork', z + v * (0.85 + i * 0.7), { x: x + sd * 1.15, r: 0.72, per: 1.7 }); else this.ob('shaker', z + v * (0.85 + i * 0.7), { x: x + sd * 1.15, r: 0.6, h: 1.7 }); this.ob('coin', z + v * (0.85 + i * 0.7), { x: x - sd * 1.2, y: 0.75 }); sd = -sd; }
    },
    swings(v) {
      const x = this.nextX(), z = this.genZ, ph = this.rnd(); this.add('board', v * 3.6, 2.5, x); this.ob('pend', z + v * 0.9, { x, amp: 2.1, r: 0.62, per: 2.7, ph }); this.ob('trap', z + v * 1.8, { x, r: 2.1, h: 0.45 }); this.coinArc(z + v * 1.58, z + v * 2.02, x, x, 1.1); this.ob('pend', z + v * 2.75, { x, amp: 2.1, r: 0.62, per: 2.7, ph: ph + 0.5 });
    },
    slope(v) { const x = this.nextX(0.8), z = this.genZ, L = v * 2.8; this.add('tray', L, 2.2, x, { tilt: 0.14, w: 1.5, ph: this.r(0, 6.28) }); this.ob('pend', z + v * 1, { x, amp: 1.9, r: 0.6, per: 2.9 }); this.ob('pend', z + v * 1.95, { x, amp: 1.9, r: 0.6, per: 2.9 }); },
    /* ---------- bowling alley ---------- */
    /* three loose pins: pins are always good, cones are always bad */
    trio(v, d) {
      const n = 1 + Math.round(d * 1.4), x = this.nextX(), z = this.genZ; this.add('lane', v * (1.3 + n * 0.95), 2.5, x); let sd = this.pick([-1, 1]);
      for (let i = 0; i < n; i++) { const q = z + v * (1.05 + i * 0.95), px = x + sd * 1.25; for (const [a, b] of [[0, 0], [-0.42, 0.75], [0.42, 0.75]]) this.ob('skit', q + b, { x: px + a, r: 0.3 }); if (d > 0.12) this.ob('shaker', q, { x: x - sd * 1.15, r: 0.55, h: 1.7 }); sd = -sd; }
    },
    /* balls from behind: the lane lights up, then something heavy comes past */
    rollers(v, d) {
      const n = 2 + Math.round(d * 2), x = this.nextX(), z = this.genZ; this.add('lane', v * (1.6 + n * 0.9), 2.6, x); let k = 0;
      for (let i = 0; i < n; i++) { const q = z + v * (1.6 + i * 0.9); this.ob('roller', q, { x: x + k * 1.55, r: 0.75 }); if (d > 0.6 && i % 2) this.ob('roller', q, { x: x + (k === 0 ? 1.55 : 0), r: 0.75 }); this.ob('coin', q, { x: x + (k > 0 ? -1.5 : k < 0 ? 1.5 : d > 0.6 && i % 2 ? -1.5 : this.pick([-1.5, 1.5])), y: 0.75 }); k = k ? 0 : this.pick([-1, 1]); }
    },
    soda(v, d) {
      const x = this.nextX(), z = this.genZ, n = 2 + Math.round(d), sd = this.pick([-1, 1]); this.add('lane', v * (1.4 + n * 0.45), 2.5, x);
      for (let i = 0; i < n; i++) this.ob('soda', z + v * (0.75 + i * 0.5), { x: x + (i % 2 ? -sd : sd) * 1, r: 1.05, zr: 1.1 });
    },
    sweep(v, d) {
      const n = d > 0.5 ? 2 : 1, x = this.nextX(), z = this.genZ; this.add('lane', v * (1.9 + n), 2.4, x);
      for (let i = 0; i < n; i++) this.ob('sweep', z + v * (1.4 + i * 1.15), { x, r: 2.5, h: 0.8, min: z + 1 });
    },
    /* one lane closes: cross over before it ends */
    switch(v, d) {
      const x = this.nextX(0.8), sd = this.pick([-1, 1]); this.add('lane', v * 0.9, 2.5, x); const z = this.genZ, two = d > 0.45;
      this.add('lanes', v * 1.3, 1.2, x - sd * 1.25, { par: 1 }); this.ob('sign', z + v * 1.3 - 0.6, { x: x - sd * 1.25, to: sd }); this.genZ = z; this.add('lanes', v * 2.4, 1.2, x + sd * 1.25, { par: 1 }); this.coinLine(z + v * 1.1, z + v * 2, x + sd * 1.25);
      if (two) { this.ob('sign', z + v * 2.4 - 0.6, { x: x + sd * 1.25, to: -sd }); this.genZ = z + v * 1.75; this.add('lanes', v * 2, 1.2, x - sd * 1.25, { par: 1 }); this.coinLine(z + v * 2.5, z + v * 3.4, x - sd * 1.25); }
      this.cx = x; this.add('lane', v * 1.1, 2.5, x);
    },
    /* aim before the oil, because nothing you do on it helps */
    oil(v, d) {
      const x = this.nextX(), z = this.genZ, sd = this.pick([-1, 1]), n = d > 0.4 ? 2 : 1; this.add('lane', v * (2.2 + n * 0.75), 2.5, x); this.ob('oil', z + v * 1, { x, r: 2.3, zr: v * 0.3 });
      for (let i = 0; i < n; i++) { const k = i % 2 ? -sd : sd; this.ob('shaker', z + v * (1.65 + i * 0.85), { x: x + k * 1.1, r: 0.6, h: 1.7 }); this.ob('coin', z + v * (1.65 + i * 0.85), { x: x - k * 1.1, y: 0.75 }); }
    },
    shoes(v, d) {
      const n = 2 + Math.round(d), x = this.nextX(), z = this.genZ; this.add('lane', v * (1.4 + n * 0.8), 2.5, x); let sd = this.pick([-1, 1]);
      for (let i = 0; i < n; i++) { this.ob('shoe', z + v * (0.9 + i * 0.8), { x: x + sd * 1.25, r: 1.05, per: 1.8 }); sd = -sd; }
    },
    rail(v, d) { const x = this.nextX(0.6), z = this.genZ, L = v * lerp(1.3, 2.1, d); this.add('rail', L, lerp(0.95, 0.72, d), x); this.coinLine(z + v * 0.4, z + L - 1, x); },
    /* the lights go out and only the neon is left. Whatever comes is something you already know. */
    dark(v, d) {
      const z = this.genZ, pool = ['rollers', 'shoes', 'sweep', 'trio'].filter(k => this.known.has(k)); let last = ''; if (!pool.length) pool.push('trio');
      for (let i = 0; i < 2; i++) { const p = this.pick(pool.filter(k => k !== last || pool.length === 1)); last = p; PATTERNS[p].call(this, v, d * 0.6); this.gap(0.17); } this.zone('dark', z, this.genZ, 0.6);
    },
    hook(v) {
      const x = this.nextX(), z = this.genZ, sd = this.pick([-1, 1]); this.add('lane', v * 3.6, 2.6, x); this.ob('oil', z + v * 1, { x, r: 2.3, zr: v * 0.3 });
      this.ob('shaker', z + v * 1.7, { x: x + sd * 1.5, r: 0.55, h: 1.7 }); this.ob('shaker', z + v * 1.7, { x: x + sd * 0.1, r: 0.55, h: 1.7 }); for (const [a, b] of [[0, 0], [-0.42, 0.75], [0.42, 0.75]]) this.ob('skit', z + v * 2.3 + b, { x: x - sd * 1.35 + a, r: 0.3 }); this.ob('shaker', z + v * 3, { x: x - sd * 1.2, r: 0.55, h: 1.7 });
    },
    league(v) {
      const x = this.nextX(), z = this.genZ, k = this.pick([-1, 1]); this.add('lane', v * 4.4, 2.6, x); this.ob('roller', z + v * 1.6, { x, r: 0.75 }); this.ob('sweep', z + v * 2.6, { x, r: 2.5, h: 0.8, min: z + 1 }); this.ob('roller', z + v * 3.4, { x: x + k * 1.55, r: 0.75 }); this.ob('roller', z + v * 3.4, { x, r: 0.75 }); this.ob('coin', z + v * 3.4, { x: x - k * 1.5, y: 0.75 });
    },
    spill(v) {
      const x = this.nextX(), z = this.genZ, sd = this.pick([-1, 1]); this.add('lane', v * 3.2, 2.5, x); this.ob('soda', z + v * 0.8, { x: x + sd, r: 1.05, zr: 1.1 }); this.ob('shoe', z + v * 1.6, { x: x - sd * 1.25, r: 1.05, per: 1.8 }); this.ob('soda', z + v * 2.3, { x: x - sd, r: 1.05, zr: 1.1 });
    },
    /* sushi bar */
    /* the lucky cat takes a swipe: get to the far side, or jump it */
    paw(v, d) {
      const n = 2 + Math.round(d), x = this.nextX(), z = this.genZ; this.add('lacquer', v * (1.4 + n * 0.95), 2.5, x); let sd = this.pick([-1, 1]);
      for (let i = 0; i < n; i++) { this.ob('paw', z + v * (0.95 + i * 0.95), { x, sd, r: 2.2, h: 1.2, per: lerp(2.6, 2, d) }); this.ob('coin', z + v * (0.95 + i * 0.95), { x: x - sd * 1.6, y: 0.75 }); if (this.rnd() < 0.7) sd = -sd; }
    },
    /* a turning tray carries you sideways, straight at the soy bottle, then back the other way */
    spin(v, d) {
      const n = 1 + Math.round(d); for (let i = 0; i < n; i++) { const len = v * 1.7, x = this.nextX(0.5), z = this.genZ, k = this.pick([-1, 1]); this.add('turn', len, 2.6, x, { round: 1, turn: k * lerp(3.6, 5.4, d) }); this.ob('shaker', z + len * 0.52, { x: x - k * 1.35, r: 0.6, h: 1.7 }); this.ob('coin', z + len * 0.52, { x: x + k * 1.1, y: 0.75 }); this.coinLine(z + len * 0.72, z + len * 0.85, x); if (i < n - 1) this.gap(0.18); }
    },
    fizz(v) { const x = this.nextX(), z = this.genZ; this.add('lacquer', v * 3.1, 2.5, x); this.ob('water', z + v * 0.8, { x, r: 0.85, zr: 0.9 }); this.ob('pinch', z + v * 2.1, { x, amp: 0.7, per: 3.2 }); },
    paws(v) { const x = this.nextX(), z = this.genZ, sd = this.pick([-1, 1]); this.add('lacquer', v * 3.7, 2.5, x); this.ob('paw', z + v * 0.95, { x, sd, r: 2.2, h: 1.2, per: 2.2 }); this.ob('soy', z + v * 1.8, { x: x - sd, r: 1.05, zr: 1.1 }); this.ob('paw', z + v * 2.7, { x, sd: -sd, r: 2.2, h: 1.2, per: 2.2 }); },
    whirl(v) { const x = this.nextX(0.5), z = this.genZ; this.add('turn', v * 2.4, 2.6, x, { round: 1, turn: this.pick([-1, 1]) * 3.4 }); this.ob('pend', z + v * 1.2, { x, amp: 2, r: 0.62, per: 2.8 }); },
    belt(v, d) {
      const n = 2 + Math.round(d), kinds = ['beltf', 'beltb', 'beltl', 'beltr']; let last = '';
      for (let i = 0; i < n; i++) { const k = this.pick(kinds.filter(q => q !== last)); last = k; const x = this.nextX(0.7), z = this.genZ, L = v * (k === 'beltf' ? 1.5 : 1.15), p = lerp(1.1, 2, d);
        this.add(k, L, 2.2, x, k === 'beltf' ? { belt: 4 } : k === 'beltb' ? { belt: -3.5 } : { drag: k === 'beltl' ? -p : p }); this.coinLine(z + v * 0.35, z + L - v * 0.25, x); if (i < n - 1) this.gap(0.16); }
    },
    plates(v, d) {
      const n = 3 + Math.floor(this.rnd() * (2 + d * 3));
      for (let i = 0; i < n; i++) { const len = v * (this.air - 0.08), x = this.nextX(0.6 + d * 0.9), z = this.genZ; this.add('plate', len, Math.min(len / 2, 2.2), x, { round: 1 }); this.ob('coin', z + len / 2, { x, y: 0.75 }); if (i < n - 1) this.gap(0.2); }
    },
    soy(v, d) {
      const x = this.nextX(), z = this.genZ; this.add('lacquer', v * 2.2, 2.4, x); const n = 2 + Math.round(d), sd = this.pick([-1, 1]);
      for (let i = 0; i < n; i++) this.ob('soy', z + v * (0.65 + i * 0.45), { x: x + (i % 2 ? -sd : sd) * 0.95, r: 1.05, zr: 1.1 });
    },
    pinch(v, d) {
      const n = 1 + Math.round(d * 1.6), x = this.nextX(), z = this.genZ; this.add('lacquer', v * (1.5 + n * 0.9), 2.5, x);
      for (let i = 0; i < n; i++) this.ob('pinch', z + v * (0.95 + i * 0.9), { x, amp: lerp(0.6, 1.1, d), per: lerp(3.6, 2.9, d) });
    },
    wasabi(v) {
      const x = this.nextX(), z = this.genZ, L = v * 3; this.add('lacquer', L, 2.5, x); const sd = this.pick([-1, 1]);
      this.ob('wasabi', z + v * 0.8, { x: x + sd * 0.8, r: 1.1 }); this.coinLine(z + v * 1.1, z + v * 1.9, x + sd * 0.8, 0.75, x - sd * 0.8); this.ob('puffer', z + v * 2.3, { x: x + sd * 1.5, per: 4 });
    },
    wave(v, d) {
      const n = d > 0.55 ? 2 : 1, x = this.nextX(), z = this.genZ; this.add('lacquer', v * (1.9 + n), 2.3, x);
      for (let i = 0; i < n; i++) this.ob('wave', z + v * (1.4 + i * 1.15), { x, r: 2.4, min: z + 1 });
    },
    puffer(v, d) {
      const n = 1 + Math.round(d * 1.5), x = this.nextX(), z = this.genZ; this.add('rice', v * (1.5 + n * 0.9), 2.6, x); let k = this.pick([-1, 1]);
      for (let i = 0; i < n; i++) { this.ob('puffer', z + v * (0.95 + i * 0.9), { x: x + k * 0.8, per: lerp(3.2, 2.4, d) }); k = -k; }
    },
    sticks(v, d) { const x = this.nextX(0.6), z = this.genZ, L = v * lerp(1.2, 1.8, d); this.add('sticks', L, 0.75, x); this.coinLine(z + v * 0.4, z + L - 1, x); },
    boat(v, d) { PATTERNS.tray.call(this, v, d); },
    omakase(v) {
      PATTERNS.sticks.call(this, v, 0.2); this.gap(0.18); PATTERNS.plates.call(this, v, 0.2); this.gap(0.2);
      const x = this.nextX(0.8), z = this.genZ; this.add('lacquer', v * 3, 2.5, x); this.ob('pinch', z + v * 0.95, { x, amp: 0.8, per: 3.2 }); this.ob('wave', z + v * 2.45, { x, r: 2.4, min: z + v * 1.7 });
    },
  };

  /* A player made of code. think() decides; bot() is a perfect player; human() is slow and clumsy. */
  const JUMPS = ['trap', 'pin', 'wave', 'sweep'], SKIP = ['trap', 'pin', 'wave', 'sweep', 'dough', 'wasabi', 'pool', 'gift', 'heart', 'chunk', 'sign', 'aim', 'oil', 'rack'];
  function think(m, look = 0.8, early = 0.06) {
    const v = m.speed + m.belt + m.boost, T = m.air, seg = m.segAt(m.s); let goal = m.x, best = 1e9, jump = false;
    const end = seg ? seg.z0 + seg.len - m.s : 0; let next = null; for (const g of m.segs) if (g.z0 > m.s && (!next || g.z0 < next.z0 || (g.z0 === next.z0 && Math.abs(g.x - m.x) < Math.abs(next.x - m.x)))) next = g;
    let tgt = seg; if ((!seg || end < v * 0.22) && next) tgt = next;
    if (!m.ground && !m.shy && (m.y > 1.2 || m.vy > 9)) { const u = m.segs.find(g => g.up && g.z0 < m.s + v * 0.9 && g.z0 + g.len > m.s + v * 0.3); if (u) tgt = u; }
    if (!tgt) return { goal, jump };
    if (m.bigEnd) { let c = null; for (const o of m.objs) if (o.type === 'stack' && !o.hit && o.z > m.s + 1 && (!c || o.z < c.z + (o.t >= 0 ? 6 : 0) && (o.t >= 0) > (c.t >= 0) || (!c || o.z < c.z) && (o.t >= 0) >= (c.t >= 0))) c = o; return { goal: c ? c.x : tgt.x, jump: false }; }
    for (const o of m.objs) if (o.type === 'rack' && !o.hit && o.pins && o.z > m.s && o.z - m.s < v * 1.9) { let gx = 0.38; if (o.go === 2) { let n = 0, sum = 0; o.pins.forEach((q, i) => { if (q) { n++; sum += PINS[i][0]; } }); gx = n === 2 && o.pins[6] && o.pins[9] ? 1.08 : n ? sum / n : 0; } return { goal: clamp(m.ox(o, m.t + (o.z - m.s) / v) + gx, o.x - 2, o.x + 2), jump: false }; }
    if (tgt.par && end < v * 0.95) { const o = m.segs.find(g => g !== tgt && g.par && g.z0 < m.s + end && g.z0 + g.len > tgt.z0 + tgt.len + 2); if (o) return { goal: m.s < o.z0 - v * 0.05 ? tgt.x + Math.sign(o.x - tgt.x) * 0.7 : o.x, jump: false }; }
    const lim = Math.max(0, tgt.hw - 0.5), later = tgt.amp ? tgt.cx + Math.sin((m.t + 0.12) * tgt.w + tgt.ph) * tgt.amp : tgt.x, st = m.status, cnt = m.counts(), want = !m.shy && m.order && !m.spoiled;
    for (let i = 0; i <= 14; i++) {
      const x = later + (i / 7 - 1) * lim; let c = Math.abs(x - later) * 0.25 + Math.abs(x - m.x) * 0.5;
      for (const o of m.objs) {
        const dz = o.z - m.s, eta = dz / (v + m.vel(o)); if (dz < -1.2 || eta > look || o.hit) continue;
        const w = 1.3 - eta;
        if (o.type === 'coin') { if (Math.abs(x - o.x) < 0.7) c -= 0.12; continue; }
        if (o.type === 'top') { const good = want && cnt[o.t] < m.order.need[o.t], d = Math.abs(x - o.x); if (good ? d < 0.7 : d < 1) c += good ? -3 : 7; continue; }
        if (o.type === 'serve') { const go = st === 'right' || m.spoiled, d = Math.abs(x - o.x); if (go ? d < o.r - 0.3 : st && d < o.r + 0.35) c += go ? -4 : 9; continue; }
        if (o.type === 'cure') { if (m.trouble && Math.abs(x - o.x) < 0.7) c -= 9; continue; }
        if (o.type === 'water' && (m.trouble || m.spoiled)) { if (Math.abs(x - o.x) < 0.5) c -= 3; continue; }
        if (o.type === 'skit') { if (Math.abs(x - o.x) < 0.5) c -= 0.5; continue; }
        if (o.type === 'dough') { if (!m.shy && Math.abs(x - o.x) < 0.9) c -= 1.5; continue; }
        if (o.type === 'paw') { const tp = Math.max((x - m.tip(o, m.t + eta)) * o.sd, (x - m.tip(o, m.t + eta - 0.12)) * o.sd, (x - m.tip(o, m.t + eta + 0.12)) * o.sd); if (tp > -0.75) c += (30 + (tp + 0.75) * 12) * w; continue; }
        if (SKIP.includes(o.type)) continue;
        if (o.type === 'fork' || o.type === 'cleave' || o.type === 'shoe') { if (m.down(o, m.t + eta) < 0.05 && m.down(o, m.t + eta + 0.1) < 0.05) continue; }
        const d = Math.abs(x - m.ox(o, m.t + eta));
        if (o.type === 'pinch') { const room = m.open(o, m.t + eta) - 0.5; if (d > room) c += (30 + (d - room) * 20) * w; continue; }
        const need = (o.type === 'puffer' ? Math.max(m.puff(o, m.t + eta), m.puff(o, m.t + eta + 0.1)) : o.r) + 0.55; if (d < need) c += (30 + (need - d) * 20) * w;
      }
      if (c < best) { best = c; goal = x; }
    }
    if (m.ground) {
      if (seg && end < v * early + 0.15 && !(next && next.z0 - (seg.z0 + seg.len) < 0.3)) jump = true;
      if (seg && seg.kind === 'bridge' && seg.load > 0.5 && end > v * T + 1.2) jump = true;
      if (seg && seg.kind === 'bridge' && seg.load > 0.96) jump = true;
      for (const o of m.objs) if (JUMPS.includes(o.type) && !o.hit) { const eta = (o.z - m.s) / (v + m.vel(o)); if (eta > 0 && eta < T * 0.48) jump = true; }
    }
    return { goal, jump };
  }
  function bot(m, dt) { if (m.mode !== 'run') return; const a = think(m), max = 9 * dt; m.steer(clamp(a.goal - m.tx, -max, max)); if (a.jump) m.jump(); }
  /* skill: react = seconds between decisions, aim = steering error in metres, slip = share of jumps missed */
  function human(m, dt, skill, rnd, mem) {
    if (m.mode !== 'run') { mem.goal = m.x; return; }
    mem.t = (mem.t || 0) - dt; if (mem.t <= 0) { mem.t = skill.react * (0.7 + rnd() * 0.6); mem.goal = think(m, 1.1).goal + (rnd() + rnd() - 1) * skill.aim; }
    const max = skill.hand * dt; m.steer(clamp(mem.goal - m.tx, -max, max));
    const j = think(m, 0.8, 0.2).jump; if (j && !mem.was) { mem.due = rnd() < skill.slip ? 0.2 : rnd() * skill.late; mem.go = true; } mem.was = j; if (mem.go) { mem.due -= dt; if (mem.due <= 0) { m.jump(); mem.go = false; } }
  }
  root.GL = { PINS, Sim, bot, human, think, STEP, MAPS, WHEELS, PATTERNS, SKILL, COUSIN, lerp, clamp };
  if (typeof module !== 'undefined') module.exports = root.GL;
})(typeof self !== 'undefined' ? self : globalThis);
