/* Gouda Luck: the rules of the game, with no drawing in here.
   Runs in the browser and in Node, so a 13 hour run can be simulated in seconds.
   Nothing in this file grows with time: track is built ahead and deleted behind.

   Where to change things
     WHEELS   what hurts each wheel
     MAPS     start speed, difficulty, power-ups and which challenges each map uses
     PATTERNS one function per challenge; add a function, then list its name in a map
*/
(function (root) {
  const STEP = 1 / 120, WHEEL = 0.38, MAX_SPEED = 22, MAX_STUCK = 8;
  const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* heat and wet: how fast the damage meter fills per second in a flame or in soy sauce */
  const WHEELS = { cheese: { heat: 2.1, wet: 0.5 }, roll: { heat: 1.2, wet: 2.0 } };

  /* patterns: [name, difficulty from 0 to 1 at which it first appears] */
  const MAPS = {
    pizza: {
      wheel: 'cheese', speed: 10, head: 0, rest: 'pizza', plain: ['board', 'box'], powers: ['shield', 'string'],
      patterns: [['cruise', 0], ['traps', 0], ['hop', 0], ['pend', 0.06], ['fire', 0.1], ['slices', 0.12], ['baguette', 0.14], ['faucet', 0.18], ['bounce', 0.2], ['pin', 0.22],
        ['forks', 0.26], ['bridge', 0.28], ['sway', 0.32], ['toss', 0.35], ['balls', 0.38], ['cleave', 0.42], ['cutter', 0.44], ['tray', 0.48], ['knife', 0.5], ['gauntlet', 0.62]],
    },
    sushi: {
      wheel: 'roll', speed: 11, head: 22, rest: 'rice', plain: ['lacquer'], powers: ['wrap', 'ginger'],
      patterns: [['belt', 0], ['plates', 0], ['soy', 0], ['pend', 0.22], ['pinch', 0.24], ['wasabi', 0.26], ['wave', 0.3], ['puffer', 0.34], ['sticks', 0.38], ['cleave', 0.42], ['boat', 0.46], ['omakase', 0.62]],
    },
  };

  /* left out behind the title screen, where they would block the view of the mouse */
  const BUSY = ['pin', 'cleave', 'toss', 'bounce', 'gauntlet', 'pinch', 'omakase', 'wave', 'balls', 'faucet', 'forks'];

  class Sim {
    constructor(seed = 1, opts = {}) {
      this.seed = seed >>> 0; this.god = !!opts.god; this.keep = opts.keep || 9; this.calm = !!opts.calm;
      this.map = MAPS[opts.map] ? opts.map : 'pizza'; this.cfg = MAPS[this.map]; this.wheel = WHEELS[opts.wheel] ? opts.wheel : this.cfg.wheel; this.wc = WHEELS[this.wheel];
      this.s = 0; this.x = 0; this.tx = 0; this.vx = 0; this.y = 0; this.vy = 0;
      this.t = 0; this.speed = this.cfg.speed; this.melt = 0; this.slip = 0; this.lives = 3; this.coins = 0; this.bonus = 0;
      this.inv = 0; this.mode = 'run'; this.ground = true; this.jumpBuf = 0; this.coyote = 0;
      this.bump = 0; this.wob = 0; this.streak = 0; this.streakT = 0; this.hot = false; this.cold = false;
      this.stuck = []; this.banked = 0; this.order = null; this.orders = 0; this.orderT = 5;
      this.shield = false; this.string = false; this.wrap = 0; this.slow = 0; this.boost = 0; this.belt = 0; this.swing = false; this.cause = '';
      this.segs = []; this.objs = []; this.ev = []; this.gone = []; this.id = 1;
      this.genZ = -12; this.cx = 0; this.count = 0; this.last = ''; this.last2 = '';
      this.add(this.cfg.plain[0], 52, 2.4, 0); this.coinLine(18, 44, 0);
      this.fill();
    }
    rnd() { let a = this.seed = (this.seed + 0x6D2B79F5) >>> 0; a = Math.imul(a ^ a >>> 15, a | 1); a ^= a + Math.imul(a ^ a >>> 7, a | 61); return ((a ^ a >>> 14) >>> 0) / 4294967296; }
    r(a, b) { return a + (b - a) * this.rnd(); }
    pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
    /* Difficulty climbs quickly, then flattens: it never passes 1, so hour 13 is as fair as minute 10. */
    get diff() { return 1 - Math.exp(-(this.t + this.cfg.head) / 100); }
    get air() { return lerp(0.72, 0.54, clamp((this.speed - 10) / 12, 0, 1)); }
    get mult() { return 1 + this.stuck.length * 0.25; }
    get pull() { let p = 0; for (const k of this.stuck) p += k.side; return p; }
    get score() { return Math.floor(this.s) + Math.floor(this.bonus); }

    /* ---------- track building ---------- */
    add(kind, len, hw, x, o = {}) {
      const g = { id: this.id++, kind, z0: this.genZ, len, hw, cx: x, x, amp: 0, ph: 0, w: 1, bob: 0, tilt: 0, a: 0, load: 0, ...o };
      this.segs.push(g); this.genZ += len; this.cx = x; return g;
    }
    gap(sec) { this.genZ += sec * this.speed; }
    ob(type, z, o) { const b = { id: this.id++, type, z, x: 0, ph: this.rnd(), per: 2, ...o }; this.objs.push(b); return b; }
    coinLine(a, b, x, y = 0.75, x2 = x) { const n = Math.max(1, Math.round((b - a) / 2.6)); for (let i = 0; i <= n; i++) this.ob('coin', lerp(a, b, i / n), { x: lerp(x, x2, i / n), y }); }
    coinArc(a, b, x0, x1, h) { for (let i = 0; i <= 5; i++) { const k = i / 5; this.ob('coin', lerp(a, b, k), { x: lerp(x0, x1, k), y: 0.75 + 4 * h * k * (1 - k) }); } }
    nextX(m = 1.4) { let x = this.cx + this.r(-m, m); return clamp(x, -2.4, 2.4); }
    plain() { return this.pick(this.cfg.plain); }

    fill() {
      while (this.genZ < this.s + 130) {
        const d = this.diff, v = this.speed;
        this.count++;
        this.gap(lerp(0.16, 0.28, d * this.rnd()));
        if (this.count % 5 === 0) { this.breather(v); continue; }
        const P = this.cfg.patterns.filter(p => p[1] <= d && p[0] !== this.last && p[0] !== this.last2 && !(this.calm && BUSY.includes(p[0])));
        const p = this.pick(P)[0], n = this.segs.length; this.last2 = this.last; this.last = p; PATTERNS[p].call(this, v, d); this.sprinkle(n);
      }
    }
    /* toppings go near the edges of whatever was just built; about two in three are ones the order needs */
    sprinkle(from) {
      for (let i = from; i < this.segs.length; i++) { const g = this.segs[i]; if (g.hw < 1.1 || g.bob || g.kind === 'bridge' || g.len < 6 || this.rnd() > 0.62) continue;
        const need = this.order ? [0, 1, 2].filter(k => this.order.need[k] > 0) : []; const t = need.length && this.rnd() < 0.66 ? this.pick(need) : Math.floor(this.rnd() * 3);
        const sd = this.rnd() < 0.5 ? -1 : 1; this.ob('top', g.z0 + g.len * this.r(0.3, 0.75), { x: g.x + sd * (g.hw - 0.75) * this.r(0.5, 1), t }); }
    }
    breather(v) {
      const L = v * 2.1, x = this.nextX(), z = this.genZ, sd = this.rnd() < 0.5 ? -1 : 1; this.add(this.cfg.rest, L, 2.6, x);
      this.ob('serve', z + L * 0.68, { x: x + sd * 1.2, r: 1.3, zr: 0.7 });
      this.coinLine(z + L * 0.15, z + L * 0.45, x - 1.2, 0.75, x + 1.2);
      this.ob('top', z + L * 0.3, { x: x - sd * 1.5, t: Math.floor(this.rnd() * 3) });
    }

    /* ---------- where things are at a given moment ---------- */
    ox(o, t = this.t) { return o.amp ? o.x + Math.sin((t / o.per + o.ph) * 6.28318) * o.amp : o.x; }
    down(o, t = this.t) { const k = (((t / o.per + o.ph) % 1) + 1) % 1; return k < 0.45 ? 0 : k < 0.55 ? (k - 0.45) * 10 : k < 0.85 ? 1 : 1 - (k - 0.85) / 0.15; }
    /* pufferfish radius, and half the opening between the chopsticks */
    puff(o, t = this.t) { return lerp(0.55, 1.45, 0.5 + 0.5 * Math.sin((t / o.per + o.ph) * 6.28318)); }
    open(o, t = this.t) { return lerp(0.95, 1.7, 0.5 + 0.5 * Math.sin((t / o.per * 1.7 + o.ph) * 6.28318)); }
    vel(o) { return o.type === 'ball' ? 4 : o.type === 'pin' ? 3 : o.type === 'wave' ? 4 : 0; }
    segAt(z, x = this.x) { let b = null, bd = 1e9; for (const g of this.segs) if (z >= g.z0 && z <= g.z0 + g.len) { const d = Math.abs(x - g.x) - g.hw; if (d < bd) { bd = d; b = g; } } return b; }
    on(g, x, z) { if (!g || g.snap) return false; let hw = g.hw; if (g.round) { const k = (z - g.z0) / g.len * 2 - 1; hw *= Math.sqrt(Math.max(0, 1 - k * k * k * k)); } return Math.abs(x - g.x) <= hw + 0.12; }
    /* height of a piece of track under x: tossed pizzas bob, trays tilt, cheese bridges sag */
    gh(g, x = this.x) { return !g ? 0 : g.bob ? g.bob * (0.5 + 0.5 * Math.sin(this.t * 2.2 + g.ph)) : g.tilt ? (x - g.x) * Math.tan(g.a) : g.load ? -g.load * 0.8 : 0; }

    /* ---------- one tick ---------- */
    jump() { this.jumpBuf = 0.14; }
    steer(dx) { this.tx += dx; }
    step(dt = STEP) {
      if (this.mode === 'dead') return;
      if (this.slow > 0) { this.slow = Math.max(0, this.slow - dt); dt *= 0.62; }
      this.t += dt; const t = this.t;
      this.speed = Math.min(MAX_SPEED, this.cfg.speed + (MAX_SPEED - this.cfg.speed) * this.diff);
      for (const g of this.segs) {
        if (g.tilt) g.a = g.tilt * Math.sin(t * g.w + g.ph);
        if (g.kind === 'bridge' && g !== this.cur) g.load = Math.max(0, g.load - dt * 2.4);
        let nx = g.x;
        if (g.amp) nx = g.cx + Math.sin(t * g.w + g.ph) * g.amp;
        else if (g.side) nx = g.cx + g.side * 0.62 * clamp((this.s + 14 - g.z0) / 12, 0, 1);
        if (nx !== g.x) { if (this.ground && g === this.cur) { this.x += nx - g.x; this.tx += nx - g.x; } g.x = nx; }
      }
      this.inv = Math.max(0, this.inv - dt); this.slip = Math.max(0, this.slip - dt * 0.55); this.bump = Math.max(0, this.bump - dt * 3); this.wrap = Math.max(0, this.wrap - dt); this.boost = Math.max(0, this.boost - dt * 5);
      this.jumpBuf -= dt; this.streakT -= dt; if (this.streakT < 0) this.streak = 0;
      if (!this.order) { this.orderT -= dt; if (this.orderT <= 0) this.newOrder(); }

      if (this.mode === 'bubble') {
        this.s += Math.max(this.speed, (this.safe.z0 + 2 - this.s) * 3) * dt; this.y = lerp(this.y, 2.2, 1 - Math.exp(-5 * dt));
        this.x = lerp(this.x, this.safe.x, 1 - Math.exp(-5 * dt)); this.tx = this.x; this.bub -= dt;
        if (this.s > this.safe.z0 + 1.5 && this.bub <= 0) { this.mode = 'run'; this.vy = 0; this.ground = false; this.inv = 1.8; this.swing = false; }
        this.tidy(); return;
      }
      this.s += (this.speed + this.belt + this.boost) * dt;

      const seg = this.cur = this.segAt(this.s), narrow = seg && seg.hw < 1.2 && !seg.side;
      const sup = this.on(seg, this.x, this.s), h = this.gh(seg);
      /* balance: the wheel always wants to drift; thin tracks, water, missing slices and lopsided toppings make it worse */
      const amp = this.ground ? 0.25 + this.diff * 0.45 + this.slip * 1.3 + (3 - this.lives) * 0.12 + (narrow ? 0.35 : 0) + (this.wheel === 'roll' ? this.melt * 0.7 : 0) : 0;
      this.wob = (Math.sin(t * 1.27) + 0.6 * Math.sin(t * 2.83 + 1)) * amp;
      let drift = this.wob; this.belt = 0;
      if (this.ground) { drift += this.pull * 0.3; if (seg && seg.tilt) drift -= Math.sin(seg.a) * 9; if (seg && seg.belt) this.belt = seg.belt; if (seg && seg.drag) drift += seg.drag; }
      this.tx += drift * dt; this.tx = clamp(this.tx, this.x - 3, this.x + 3);
      const k = this.slip > 0 ? 46 : 150, c = this.slip > 0 ? 7 : 21;
      this.vx += ((this.tx - this.x) * k - this.vx * c) * dt; this.x += this.vx * dt;

      const T = this.air, G = 8 * 1.85 / (T * T);
      if (this.ground) { if (!sup) { this.ground = false; this.coyote = 0.09; } else { this.y = h; if (seg.kind === 'bridge') { seg.load += dt / 1.45; if (seg.load >= 1) { seg.snap = 1; this.ev.push(['snap', seg]); } } } }
      if (!this.ground) this.coyote -= dt;
      if (this.jumpBuf > 0 && (this.ground || this.coyote > 0)) { this.vy = G * T / 2 * (1 - this.melt * 0.12); this.ground = false; this.coyote = 0; this.jumpBuf = 0; this.ev.push(['jump']); }
      if (!this.ground) {
        if (seg && seg.kind === 'bridge' && !seg.snap) seg.load = Math.max(0, seg.load - dt * 2.4);
        this.vy -= G * dt; const py = this.y; this.y += this.vy * dt;
        if (this.vy <= 0 && this.y <= h && py > h - 0.4 && sup) { this.y = h; this.vy = 0; this.ground = true; this.ev.push(['land']); }
        if (this.string && this.y < -0.9) { this.string = false; this.swing = true; this.float('swing'); this.tidy(); return; }
        if (this.y < -5) { this.ev.push(['fall']); this.cause = 'a long drop'; this.hurt(true); }
      }

      /* hazards and goodies */
      this.hot = this.cold = false; const s = this.s, y = this.y;
      for (const o of this.objs) {
        const mv = this.vel(o); if (mv && o.z - s < 34) { o.z -= mv * dt; if (o.z < o.min) o.hit = 1; }
        const dz = o.z - s; if (dz > 8 || dz < -8 || o.hit) continue;
        const dx = Math.abs(this.x - this.ox(o)), az = Math.abs(dz);
        switch (o.type) {
          case 'coin': if (az < 0.9 && dx < 0.95 && Math.abs(y + 0.75 - o.y) < 1.1) { o.hit = 1; this.coins++; this.bonus += 5 * this.mult; this.streak = Math.min(24, this.streak + 1); this.streakT = 1.2; this.ev.push(['coin', o]); } break;
          case 'top': if (az < 0.8 && dx < 0.85 && y < 1.1) this.grab(o); break;
          case 'serve': if (az < o.zr && dx < o.r && this.stuck.length) { const n = this.stuck.length, pts = Math.round(10 * n * this.mult); this.bonus += pts; this.banked += n; this.stuck.length = 0; o.rang = t; this.ev.push(['bank', o, pts]); } break;
          case 'flame': if (az < o.zr && dx < o.r && y < 0.9) this.hot = 'heat'; break;
          case 'soy': if (az < o.zr && dx < o.r && y < 0.5) this.hot = 'wet'; break;
          case 'chill': case 'dry': if (az < o.zr) this.cold = true; break;
          case 'water': if (az < o.zr && dx < o.r && this.down(o) > 0.5) { if (this.slip < 0.5) this.ev.push(['splash', o]); this.slip = 1; } break;
          case 'wave': if (az < 0.7 && y < 0.75 && this.inv <= 0) { o.hit = 1; this.ev.push(['splash', o]); if (!this.wrap) { this.melt = Math.min(1, this.melt + this.wc.wet * 0.3); this.slip = Math.max(this.slip, 0.6); this.cause = 'a soy sauce wave'; } } break;
          case 'wasabi': if (az < 1 && dx < o.r && y < 0.5) { o.hit = 1; this.boost = 7; this.ev.push(['boost', o]); } break;
          case 'dough': if (az < o.zr && dx < o.r + 0.3 && y < 0.25 && this.vy <= 0) { this.vy = G * T / 2 * 1.42; this.ground = false; this.coyote = 0; o.sq = t; this.ev.push(['boing', o]); } break;
          default: {
            let near = az < (o.type === 'trap' ? 0.42 : 0.7);
            if (near) near = o.type === 'pinch' ? dx > this.open(o) - 0.3 : dx < (o.type === 'puffer' ? this.puff(o) : o.r) + WHEEL * 0.8;
            if (near && (!o.h || y < o.h - 0.15) && ((o.type !== 'fork' && o.type !== 'cleave') || this.down(o) > 0.5)) { if (this.inv <= 0 && !this.god) { o.hit = 1; this.cause = NAMES[o.type] || 'the kitchen'; this.ev.push(['hit', o]); this.hurt(false); } }
          }
        }
        if (this.mode !== 'run') break;
      }
      const rate = this.hot && !this.wrap ? this.wc[this.hot] : this.cold ? -1.6 : -0.05;
      this.melt = this.wrap > 0 ? Math.max(0, this.melt - dt * 2) : clamp(this.melt + rate * dt, 0, 1);
      if (this.melt >= 1) { this.melt = 0.35; if (this.inv <= 0) { this.cause = this.hot === 'heat' ? 'the burners' : this.wheel === 'roll' ? 'too much soy sauce' : 'the burners'; this.ev.push(['melted']); this.hurt(false); } }
      this.tidy();
    }

    /* ---------- toppings and orders ---------- */
    grab(o) {
      o.hit = 1; let sd = Math.sign(o.x - this.x); if (Math.abs(o.x - this.x) < 0.1) sd = this.rnd() < 0.5 ? -1 : 1;
      if (this.stuck.length < MAX_STUCK) this.stuck.push({ t: o.t, side: sd }); else this.bonus += 25;
      this.ev.push(['grab', o]);
      const q = this.order; if (q && q.need[o.t] > 0) { q.need[o.t]--; q.left--; if (q.left === 0) this.served(); }
    }
    newOrder() { const n = Math.min(5, 2 + (this.orders >> 1)), need = [0, 0, 0], a = Math.floor(this.rnd() * 3), b = (a + 1 + Math.floor(this.rnd() * 2)) % 3; for (let i = 0; i < n; i++) need[i % 2 ? b : a]++; this.order = { need, left: n, slice: this.orders % 2 === 1, id: this.orders }; this.ev.push(['order']); }
    /* every order earns a power-up; every second order also brings back one lost slice */
    served() {
      const q = this.order; this.order = null; this.orders++; this.orderT = 5; this.bonus += 50;
      const heal = q.slice && this.lives < 3; if (heal) this.lives++; const p = this.pick(this.cfg.powers); this.power(p); this.ev.push(['served', null, p, heal]);
    }
    power(p) { if (p === 'shield') this.shield = true; else if (p === 'string') this.string = true; else if (p === 'wrap') { this.wrap = 14; } else if (p === 'ginger') this.slow = 7; }

    float(name) {
      this.safe = this.segs.find(g => g.z0 > this.s - 1 && g.hw > 1.5 && !g.amp && !g.bob && !g.tilt && !g.side && !g.belt && !g.drag && g.kind !== 'bridge' && g.len > this.speed * 1.1) || this.segs[this.segs.length - 1];
      this.mode = 'bubble'; this.bub = 0.9; this.vy = 0; this.vx = 0; this.slip = 0; this.boost = 0; this.belt = 0; this.ev.push([name]);
    }
    hurt(fell) {
      if (this.shield && !fell) { this.shield = false; this.inv = 1.4; this.ev.push(['block']); return; }
      if (!this.god) this.lives--; this.bump = 1; this.streak = 0;
      if (this.stuck.length) { this.ev.push(['drop', null, this.stuck.length]); this.stuck.length = 0; }
      if (this.lives <= 0) { this.mode = 'dead'; this.ev.push(['dead']); return; }
      if (fell) { this.melt = 0; this.float('bubble'); } else this.inv = 1.6;
    }
    tidy() {
      const cut = this.s - this.keep;
      while (this.segs.length && this.segs[0].z0 + this.segs[0].len < cut) this.gone.push(this.segs.shift());
      if (this.objs.length && (this.sweep = ((this.sweep || 0) + 1) % 30) === 0) { const o = this.objs; let j = 0; for (let i = 0; i < o.length; i++) { if (o[i].z < cut) this.gone.push(o[i]); else o[j++] = o[i]; } o.length = j; }
      this.fill();
    }
  }
  const NAMES = { shaker: 'a salt shaker', trap: 'a mousetrap', pend: 'something swinging', fork: 'a fork', ball: 'a runaway meatball', cutter: 'a pizza cutter', pin: "the chef's rolling pin", cleave: "the chef's cleaver", pinch: 'chopsticks', puffer: 'a pufferfish' };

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
      this.gap(0.18); const z2 = this.genZ, x2 = this.nextX(0.8); this.add('ice', v * 1.3, 2.4, x2);
      this.ob('chill', z2 + v * 0.65, { x: x2, r: 2.4, zr: v * 0.5 }); this.coinLine(z2 + v * 0.4, z2 + v * 1, x2);
    },
    /* the pizza is cut as you reach it: pick the crumbs or the topping */
    slices(v) {
      const x = this.nextX(0.8); this.add('pizza', v * 0.9, 2.5, x); const z = this.genZ, L = v * 1.7, sd = this.pick([-1, 1]);
      this.add('slice', L, 1.2, x - 1.25, { side: -1, cx: x - 1.25 }); this.genZ = z; this.add('slice', L, 1.2, x + 1.25, { side: 1, cx: x + 1.25 }); this.cx = x;
      this.coinLine(z + v * 0.5, z + L - v * 0.3, x + sd * 1.85); this.ob('top', z + v * 0.7, { x: x - sd * 1.6, t: Math.floor(this.rnd() * 3) }); this.ob('top', z + v * 1.2, { x: x - sd * 2.1, t: Math.floor(this.rnd() * 3) });
      this.gap(0.18); this.add('board', v * 1.2, 2.5, x);
    },
    baguette(v, d) { const x = this.nextX(0.8), z = this.genZ, L = v * lerp(1.2, 2.1, d); this.add('baguette', L, lerp(1.05, 0.78, d), x); this.coinLine(z + v * 0.4, z + L - 1, x); },
    knife(v) { const x = this.nextX(0.6), z = this.genZ, L = v * 1.5; this.add('knife', L, 0.68, x); this.coinLine(z + v * 0.4, z + L - 1, x); },
    faucet(v, d) {
      const x = this.nextX(), z = this.genZ, n = 1 + Math.round(d); this.add('box', v * (1.5 + n * 0.8), 2.4, x);
      for (let i = 0; i < n; i++) this.ob('water', z + v * (0.8 + i * 0.8), { x: x + this.pick([-1.1, 0, 1.1]), r: 0.85, zr: 0.9 });
    },
    bounce(v) {
      const x = this.nextX(), z = this.genZ, L = v * 1.3; this.add('board', L, 2.2, x); const q = z + L - 1.6;
      this.ob('dough', q, { x, r: 2.1, zr: 1.3 }); const x2 = this.nextX(1);
      this.gap(0.62); this.coinArc(q + 1, q + v * 0.95, x, x2, 2.9); this.add('pizza', v * 1.7, 2.6, x2);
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
    gauntlet(v) {
      PATTERNS.baguette.call(this, v, 0.4); this.gap(0.18); PATTERNS.hop.call(this, v, 0.2); this.gap(0.2);
      const x = this.nextX(0.8), z = this.genZ; this.add('board', v * 2.3, 2.3, x);
      this.ob('trap', z + v * 0.8, { x, r: 2.1, h: 0.45 }); this.ob('pend', z + v * 1.65, { x, amp: 2, r: 0.62, per: 2.8 });
    },
    /* sushi bar */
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
      this.gap(0.18); const z2 = this.genZ, x2 = this.nextX(0.8); this.add('mat', v * 1.3, 2.4, x2); this.ob('dry', z2 + v * 0.65, { x: x2, r: 2.4, zr: v * 0.5 }); this.coinLine(z2 + v * 0.4, z2 + v * 1, x2);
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

  /* A player made of code: used behind the title screen and for the long test runs. */
  const JUMPS = 'trap pin wave', SKIP = 'trap pin wave dough chill dry wasabi';
  function bot(m, dt) {
    if (m.mode !== 'run') return;
    const v = m.speed + m.belt + m.boost, T = m.air, seg = m.segAt(m.s); let goal = m.x, best = 1e9;
    const end = seg ? seg.z0 + seg.len - m.s : 0; let next = null; for (const g of m.segs) if (g.z0 > m.s && (!next || g.z0 < next.z0 || (g.z0 === next.z0 && Math.abs(g.x - m.x) < Math.abs(next.x - m.x)))) next = g;
    let tgt = seg; if ((!seg || end < v * 0.22) && next) tgt = next;
    if (!tgt) return;
    const lim = Math.max(0, tgt.hw - 0.5), later = tgt.amp ? tgt.cx + Math.sin((m.t + 0.12) * tgt.w + tgt.ph) * tgt.amp : tgt.x;
    for (let i = 0; i <= 14; i++) {
      const x = later + (i / 7 - 1) * lim; let c = Math.abs(x - later) * 0.25 + Math.abs(x - m.x) * 0.5;
      for (const o of m.objs) {
        const dz = o.z - m.s, eta = dz / (v + m.vel(o)); if (dz < -1.2 || eta > 0.8 || o.hit) continue;
        const w = 1.3 - eta;
        if (o.type === 'coin') { if (Math.abs(x - o.x) < 0.7) c -= 0.12; continue; }
        if (o.type === 'top') { if (Math.abs(x - o.x) < 0.7 && !m.shy) c -= 0.9; continue; }
        if (o.type === 'serve') { if (Math.abs(x - o.x) < 1 && m.stuck.length) c -= 1.6; continue; }
        if (SKIP.includes(o.type)) continue;
        if (o.type === 'fork' || o.type === 'cleave') { if (m.down(o, m.t + eta) < 0.05 && m.down(o, m.t + eta + 0.1) < 0.05) continue; }
        const d = Math.abs(x - m.ox(o, m.t + eta));
        if (o.type === 'pinch') { const room = m.open(o, m.t + eta) - 0.5; if (d > room) c += (30 + (d - room) * 20) * w; continue; }
        const need = (o.type === 'puffer' ? Math.max(m.puff(o, m.t + eta), m.puff(o, m.t + eta + 0.1)) : o.r) + 0.55; if (d < need) c += (30 + (need - d) * 20) * w;
      }
      if (c < best) { best = c; goal = x; }
    }
    const max = 9 * dt; m.steer(clamp(goal - m.tx, -max, max));
    if (m.ground) {
      if (seg && end < v * 0.06 + 0.15 && !(next && next.z0 - (seg.z0 + seg.len) < 0.3)) m.jump();
      if (seg && seg.kind === 'bridge' && seg.load > 0.5 && end > v * T + 1.2) m.jump();
      if (seg && seg.kind === 'bridge' && seg.load > 0.96) m.jump();
      for (const o of m.objs) if (JUMPS.includes(o.type) && !o.hit) { const eta = (o.z - m.s) / (v + m.vel(o)); if (eta > 0 && eta < T * 0.48) m.jump(); }
    }
  }
  root.GL = { Sim, bot, STEP, MAPS, WHEELS, PATTERNS, lerp, clamp };
  if (typeof module !== 'undefined') module.exports = root.GL;
})(typeof self !== 'undefined' ? self : globalThis);
