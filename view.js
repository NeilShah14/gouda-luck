/* Gouda Luck: everything you see. Reads the sim, never changes it. */
(function () {
  const T = THREE, { lerp, clamp } = GL;
  const bend = { value: new T.Vector3() };

  /* The whole world curves away over the horizon. Patched into every material, shadows included. */
  T.ShaderChunk.common += '\nuniform vec3 uBend;\n';
  T.ShaderChunk.project_vertex = `
  vec4 wp = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
  wp = modelMatrix * wp; { float bz = min( wp.z, 0.0 ); wp.xy += uBend.xy * bz * bz; }
  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`;
  T.ShaderChunk.worldpos_vertex = `
  #if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
    vec4 worldPosition = wp;
  #endif`;
  T.Material.prototype.onBeforeCompile = function (sh) { sh.uniforms.uBend = bend; };

  /* ---------- small modelling kit: many coloured shapes baked into one mesh ---------- */
  const M = (o) => new T.MeshStandardMaterial({ roughness: 0.62, ...o });
  const paint = M({ vertexColors: true }), shiny = M({ vertexColors: true, roughness: 0.22, metalness: 0.35 }), glow = new T.MeshBasicMaterial({ vertexColors: true });
  const sph = (w = 14, h = 10) => new T.SphereGeometry(1, w, h), cyl = (a = 1, b = 1, n = 18, h = 1, open = false) => new T.CylinderGeometry(a, b, 1, n, h, open), box = () => new T.BoxGeometry(1, 1, 1), cone = (n = 14) => new T.ConeGeometry(1, 1, n), tor = (t = 0.2, arc = 6.2832, n = 20) => new T.TorusGeometry(1, t, 8, n, arc);
  const rbox = (r = 0.12) => { const s = new T.Shape(), a = 0.5 - r; s.absarc(a, a, r, 0, 1.5708); s.absarc(-a, a, r, 1.5708, 3.1416); s.absarc(-a, -a, r, 3.1416, 4.7124); s.absarc(a, -a, r, 4.7124, 6.2832); const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 4 }); g.translate(0, 0, -0.5); return g; };
  function bake(parts, mat = paint) {
    const pos = [], nor = [], col = [], m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), n3 = new T.Matrix3(), v = new T.Vector3(), c = new T.Color();
    for (const [geo, color, p = [0, 0, 0], s = 1, r = [0, 0, 0]] of parts) {
      const g = geo.index ? geo.toNonIndexed() : geo, S = Array.isArray(s) ? s : [s, s, s];
      m.compose(new T.Vector3(...p), q.setFromEuler(e.set(...r)), new T.Vector3(...S)); n3.getNormalMatrix(m); c.set(color);
      const P = g.attributes.position, N = g.attributes.normal;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const k = new T.Mesh(g, mat); k.castShadow = true; return k;
  }
  /* a sleepy little face, pointing at the camera (+z) */
  const face = (y, z, s = 1, x = 0) => [[sph(8, 6), '#3a2320', [x - 0.24 * s, y, z], 0.075 * s], [sph(8, 6), '#3a2320', [x + 0.24 * s, y, z], 0.075 * s], [sph(6, 5), '#fff', [x - 0.21 * s, y + 0.03 * s, z + 0.06 * s], 0.025 * s], [sph(6, 5), '#fff', [x + 0.27 * s, y + 0.03 * s, z + 0.06 * s], 0.025 * s],
    [tor(0.22, 3.1416, 8), '#3a2320', [x, y - 0.03 * s, z + 0.01], 0.08 * s, [0, 0, 3.1416]], [sph(8, 6), '#ff8f8a', [x - 0.4 * s, y - 0.1 * s, z - 0.03 * s], [0.09 * s, 0.055 * s, 0.03 * s]], [sph(8, 6), '#ff8f8a', [x + 0.4 * s, y - 0.1 * s, z - 0.03 * s], [0.09 * s, 0.055 * s, 0.03 * s]]];

  /* ---------- painted textures ---------- */
  function tex(w, h, draw, rep = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; return t; }
  let sd = 7; const rr = (a = 1, b) => { sd = (sd * 16807) % 2147483647; const k = sd / 2147483647; return b === undefined ? k * a : a + k * (b - a); };
  const blob = (g, x, y, r, c) => { g.fillStyle = c; for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); } };
  const woodTex = (a, b, l) => tex(256, 256, (g) => { for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 64, 0, 64, 256); g.strokeStyle = l; g.globalAlpha = 0.35; g.lineWidth = 2; for (let k = 0; k < 4; k++) { const x = i * 64 + rr(8, 56); g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 8, 80, x - 8, 170, x, 256); g.stroke(); } g.globalAlpha = 0.5; g.fillStyle = l; g.fillRect(i * 64, 0, 2.5, 256); g.globalAlpha = 1; } });
  const toppings = (base, spots, tops) => tex(256, 256, (g) => { g.fillStyle = base; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 26; i++) blob(g, rr(256), rr(256), rr(8, 26), spots[i % spots.length]); tops(g); });
  const TX = {
    wood: woodTex('#e2a868', '#d99a58', '#8a4f22'), pinkwood: woodTex('#c9704f', '#bd6343', '#6b2b1d'),
    pizza: toppings('#ffc94a', ['#ffdc7a', '#f7b035', '#ffe59a'], (g) => {
      for (const [x, y] of [[50, 50], [180, 40], [115, 125], [220, 150], [45, 190], [150, 220]]) { blob(g, x, y + 3, 28, '#a92c1c'); blob(g, x, y, 27, '#dd4a30'); blob(g, x - 8, y - 6, 5, '#f0765a'); blob(g, x + 9, y + 7, 4, '#b93320'); blob(g, x + 8, y - 11, 3, '#f0765a'); }
      for (const [x, y] of [[112, 40], [20, 120], [175, 175], [95, 235], [240, 90]]) { blob(g, x, y, 9, '#3f9a45'); blob(g, x + 9, y + 4, 8, '#57b95a'); } }),
    rice: toppings('#fff6ea', ['#fffdf8', '#f3e4d0', '#ffffff'], (g) => { for (const [x, y] of [[55, 60], [180, 45], [115, 140], [220, 175], [50, 210]]) { blob(g, x, y + 3, 30, '#d9532f'); blob(g, x, y, 29, '#ff8a5c'); blob(g, x - 6, y - 6, 9, '#ffb18f'); } for (let i = 0; i < 60; i++) blob(g, rr(256), rr(256), 2.5, i % 2 ? '#3b2a24' : '#e9c98f'); }),
    card: tex(256, 256, (g) => { g.fillStyle = '#e9c190'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#d63d2e'; for (let i = 0; i < 4; i++) g.fillRect(i * 64, 0, 32, 256); g.fillStyle = '#fff3dc'; g.beginPath(); g.arc(128, 128, 74, 0, 7); g.fill(); g.fillStyle = '#d63d2e'; g.beginPath(); g.moveTo(128, 180); g.lineTo(82, 92); g.quadraticCurveTo(128, 70, 174, 92); g.fill(); g.fillStyle = '#ffd35c'; g.beginPath(); g.moveTo(128, 164); g.lineTo(94, 100); g.quadraticCurveTo(128, 86, 162, 100); g.fill(); blob(g, 116, 112, 8, '#d63d2e'); blob(g, 138, 126, 8, '#d63d2e'); }),
    stove: tex(256, 256, (g) => { g.fillStyle = '#5b4a52'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#3c3037'; g.lineWidth = 12; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, i * 64 + 32); g.lineTo(256, i * 64 + 32); g.stroke(); } g.strokeStyle = '#77636c'; g.lineWidth = 4; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, i * 64 + 27); g.lineTo(256, i * 64 + 27); g.stroke(); } }),
    ice: tex(256, 256, (g) => { g.fillStyle = '#c9f0fb'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 18; i++) blob(g, rr(256), rr(256), rr(6, 24), i % 2 ? '#e8fbff' : '#aee2f4'); g.strokeStyle = '#fff'; g.lineWidth = 4; for (let i = 0; i < 6; i++) { const x = rr(30, 220), y = rr(30, 220); for (let k = 0; k < 3; k++) { const a = k * 1.047; g.beginPath(); g.moveTo(x - 16 * Math.cos(a), y - 16 * Math.sin(a)); g.lineTo(x + 16 * Math.cos(a), y + 16 * Math.sin(a)); g.stroke(); } } }),
    bread: tex(256, 256, (g) => { const l = g.createLinearGradient(0, 0, 256, 0); l.addColorStop(0, '#c57a33'); l.addColorStop(0.5, '#f0b765'); l.addColorStop(1, '#c57a33'); g.fillStyle = l; g.fillRect(0, 0, 256, 256); g.fillStyle = '#fde3b0'; for (const y of [64, 192]) { g.save(); g.translate(128, y); g.rotate(-0.35); g.beginPath(); g.ellipse(0, 0, 92, 17, 0, 0, 7); g.fill(); g.restore(); } }),
    lacquer: tex(256, 256, (g) => { g.fillStyle = '#c23a2e'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#8f231d'; g.fillRect(0, 0, 14, 256); g.fillRect(242, 0, 14, 256); g.fillStyle = '#f0b94a'; g.fillRect(18, 0, 5, 256); g.fillRect(233, 0, 5, 256); g.lineWidth = 6; g.strokeStyle = '#d95a48'; for (const [x, y] of [[80, 64], [176, 64], [128, 128], [80, 192], [176, 192], [128, 0], [128, 256]]) for (const r of [14, 28, 42]) { g.beginPath(); g.arc(x, y + 20, r, 3.1416, 6.2832); g.stroke(); } }),
    mat: tex(256, 256, (g) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#d9c078' : '#cdb166'; g.fillRect(0, i * 16, 256, 16); g.fillStyle = '#a88d48'; g.fillRect(0, i * 16, 256, 2); } g.fillStyle = '#7cab58'; for (const x of [40, 124, 208]) g.fillRect(x, 0, 7, 256); }),
    mozz: toppings('#fff4d6', ['#fffaf0', '#ffe9b8', '#fff'], (g) => { g.strokeStyle = '#f6d48c'; g.lineWidth = 5; for (let i = 0; i < 7; i++) { const x = 18 + i * 37; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 12, 90, x - 12, 170, x, 256); g.stroke(); } }),
    tray: tex(256, 256, (g) => { g.fillStyle = '#cfd6de'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#e6ebf0'; g.lineWidth = 7; for (let i = -4; i < 9; i++) { g.beginPath(); g.moveTo(i * 40, 0); g.lineTo(i * 40 + 90, 256); g.stroke(); } }),
    belt: (c, rot) => tex(256, 256, (g) => { g.fillStyle = '#4c5563'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#3f4754'; for (let i = 0; i < 8; i++) g.fillRect(0, i * 32, 256, 4); g.fillStyle = c; for (const [x, y] of [[74, 64], [182, 64], [74, 192], [182, 192]]) { g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); g.moveTo(0, -30); g.lineTo(32, 4); g.lineTo(13, 4); g.lineTo(13, 28); g.lineTo(-13, 28); g.lineTo(-13, 4); g.lineTo(-32, 4); g.fill(); g.restore(); } }),
    rollSide: tex(256, 256, (g) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 90; i++) { const a = rr(6.28), q = rr(50, 118); g.fillStyle = i % 3 ? '#f1e6d2' : '#fff'; g.save(); g.translate(128 + Math.cos(a) * q, 128 + Math.sin(a) * q); g.rotate(a); g.beginPath(); g.ellipse(0, 0, 9, 5, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#ff8559'; g.beginPath(); g.arc(104, 108, 34, 0, 7); g.fill(); g.fillStyle = '#ffb190'; g.fillRect(80, 100, 48, 6); g.fillRect(84, 116, 42, 5); g.fillStyle = '#7cc36a'; g.beginPath(); g.arc(156, 116, 27, 0, 7); g.fill(); g.fillStyle = '#c9ecb4'; g.beginPath(); g.arc(156, 116, 17, 0, 7); g.fill(); g.fillStyle = '#ffd24d'; g.beginPath(); g.arc(128, 160, 24, 0, 7); g.fill(); }, false),
    rollRim: tex(512, 64, (g) => { g.fillStyle = '#23493c'; g.fillRect(0, 0, 512, 64); for (let i = 0; i < 130; i++) { g.fillStyle = i % 2 ? '#1b3a30' : '#336152'; g.fillRect(rr(512), rr(64), rr(6, 22), 3); } g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 512, 6); g.fillRect(0, 58, 512, 6); g.fillRect(236, 0, 40, 64); }),
    check: (a, b) => tex(128, 128, (g) => { g.fillStyle = a; g.fillRect(0, 0, 128, 128); g.fillStyle = b; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); }),
    cheeseSide: tex(256, 256, (g) => { g.fillStyle = '#ffd24d'; g.fillRect(0, 0, 256, 256); for (const [x, y, r] of [[80, 90, 24], [170, 70, 16], [185, 160, 26], [95, 185, 18], [130, 128, 12], [52, 140, 11], [140, 212, 12]]) { g.fillStyle = '#d99518'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#f0ad2b'; g.beginPath(); g.arc(x + 2, y + 4, r * 0.82, 0, 7); g.fill(); } }, false),
    cheeseRim: tex(512, 64, (g) => { g.fillStyle = '#ffc93a'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#f08a24'; g.fillRect(0, 0, 512, 9); g.fillRect(0, 55, 512, 9); for (let i = 0; i < 16; i++) { const x = 16 + i * 32, y = 22 + (i * 13) % 22, r = 5 + (i * 7) % 6; g.fillStyle = '#d99518'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#eeab2a'; g.beginPath(); g.arc(x + 1, y + 2, r * 0.75, 0, 7); g.fill(); } }),
  };
  const mt = (t, o) => M({ map: t, ...o });
  const crust = M({ color: '#d98a3d' }), edge = { wood: M({ color: '#a8652f' }), card: M({ color: '#c99860' }), dark: M({ color: '#453840' }), ice: M({ color: '#8fd0e8' }), nori: M({ color: '#24453a' }), pep: M({ color: '#a92c1c' }) };

  /* ---------- maps: add a new one by adding an entry here ---------- */
  const MAPS = {
    pizza: { name: "Nonna's pizza shop", need: 1, check: ['#d8402f', '#fff1d8'], board: TX.wood, slab: TX.pizza, rim: crust, disc: '#dd4a30', discSpot: '#f0765a', discEdge: edge.pep, chef: 'bear', tops: ['olive', 'basil', 'mushroom', 'pepperoni'],
      sky: [['#ffb566', '#ffe3a8', '#fff0d0', 1.75], ['#ff7f5c', '#ffc27a', '#ffd19a', 1.6], ['#5a2f5e', '#d9655a', '#ffb98a', 1.15], ['#8fd0e8', '#ffe9c4', '#fff6e6', 1.7]] },
    sushi: { name: 'Midnight sushi bar', need: 4, check: ['#25607a', '#cfeee8'], board: TX.lacquer, slab: TX.rice, rim: edge.nori, disc: '#fffaf2', discSpot: '#5b9bd0', discEdge: M({ color: '#3d78b0' }), chef: 'cat', tops: ['shrimp', 'cucumber', 'egg', 'avocado'],
      sky: [['#2b4a86', '#f59ab0', '#ffe0e6', 1.5], ['#1d3569', '#7f6fc0', '#d9d4ff', 1.35], ['#3a6fa8', '#ffc9a8', '#fff0e0', 1.65], ['#143a4a', '#4fa3a0', '#d8fff4', 1.4]] },
  };

  /* ---------- scenery props ---------- */
  const leaf = (x, y, z, s, r) => [sph(8, 6), rr() < 0.5 ? '#4caf50' : '#3c9443', [x, y, z], [s, s * 0.35, s * 0.6], r];
  const PROPS = {
    tomato: () => bake([[sph(20, 14), '#ec4b35', [0, 1.7, 0], [2, 1.7, 2]], [cyl(0.4, 1), '#3f9a45', [0, 3.5, 0], [0.18, 0.7, 0.18]], ...[0, 1, 2, 3, 4].map(i => [cone(6), '#4caf50', [Math.cos(i * 1.26) * 0.6, 3.32, Math.sin(i * 1.26) * 0.6], [0.3, 1.3, 0.16], [0, -i * 1.26, 1.45]]), ...face(1.8, 1.96, 2)]),
    can: () => bake([[cyl(), '#d8dbe0', [0, 2.2, 0], [1.6, 4.4, 1.6]], [cyl(), '#d8402f', [0, 2.2, 0], [1.64, 3.4, 1.64]], [cyl(), '#fff1d8', [0, 2.2, 0], [1.67, 2, 1.67]], [tor(0.08), '#b9bec6', [0, 4.4, 0], 1.55, [1.571, 0, 0]], ...face(2.25, 1.66, 1.8)]),
    basil: () => bake([[cyl(1, 0.72), '#e07b4a', [0, 1.2, 0], [1.5, 2.4, 1.5]], [cyl(), '#c9622f', [0, 2.3, 0], [1.7, 0.5, 1.7]], ...Array.from({ length: 16 }, (_, i) => leaf(Math.cos(i * 2.4) * (0.4 + i % 4 * 0.42), 3 + (i % 5) * 0.42, Math.sin(i * 2.4) * (0.4 + i % 4 * 0.42), 0.85, [0.3, i, 0.4])), ...face(1.2, 1.32, 1.5)]),
    oil: () => bake([[cyl(), '#9aa82c', [0, 2, 0], [1.15, 4, 1.15]], [cyl(0.35, 1), '#9aa82c', [0, 4.6, 0], [1.15, 1.2, 1.15]], [cyl(), '#7f8d1f', [0, 5.8, 0], [0.4, 1.4, 0.4]], [cyl(), '#d9a066', [0, 6.7, 0], [0.34, 0.6, 0.34]], [cyl(), '#fff1d8', [0, 2.1, 0], [1.19, 1.9, 1.19]], ...face(2.1, 1.18, 1.4)]),
    boxes: () => bake([0, 1, 2, 3, 4, 5].flatMap(i => [[box(), i % 2 ? '#f0cb9a' : '#e2b57f', [(i % 3 - 1) * 0.18, 0.35 + i * 0.7, 0], [4, 0.62, 4], [0, (i % 3 - 1) * 0.12, 0]], [box(), '#d8402f', [(i % 3 - 1) * 0.18, 0.35 + i * 0.7, 2.01], [1.4, 0.3, 0.03]]])),
    mill: () => bake([[cyl(0.7, 1), '#7a3f22', [0, 1.2, 0], [1.2, 2.4, 1.2]], [sph(), '#8f4c2a', [0, 2.6, 0], [0.95, 0.6, 0.95]], [cyl(1, 0.7), '#7a3f22', [0, 3.5, 0], [0.9, 1.6, 0.9]], [sph(), '#8f4c2a', [0, 4.6, 0], 0.95], [sph(), '#e9c14f', [0, 5.6, 0], 0.26], ...face(1.4, 1.02, 1.2)]),
    cheese: () => bake([[cyl(), '#ffcf4a', [0, 0.8, 0], [2.2, 1.6, 2.2]], [cyl(), '#ffe08a', [0.2, 2.2, 0], [1.7, 1.2, 1.7]], ...[[1.4, 0.8, 1.7, 0.3], [-1.6, 1, 1.5, 0.22], [0.2, 2.2, 1.7, 0.2]].map(([x, y, z, r]) => [sph(8, 6), '#e0a024', [x, y, z], r]), ...face(0.8, 2.18, 1.5)]),
    nigiri: () => bake([[sph(18, 12), '#fffaf2', [0, 1, 0], [1.7, 1, 2.3]], [sph(18, 12), '#ff8559', [0, 1.75, 0], [1.9, 0.62, 2.6]], ...[-1, 0, 1].map(i => [box(), '#ffc0a0', [0, 2.33 - Math.abs(i) * 0.1, i * 0.9], [1.9, 0.06, 0.18]]), ...face(1, 2.22, 1.5)]),
    maki: () => bake([[cyl(), '#1f3d33', [0, 1.4, 0], [1.9, 2.8, 1.9]], [cyl(), '#fffaf2', [0, 2.82, 0], [1.66, 0.1, 1.66]], [cyl(), '#ff8559', [-0.3, 2.9, 0], [0.55, 0.1, 0.55]], [cyl(), '#7cc36a', [0.5, 2.9, 0.2], [0.45, 0.1, 0.45]], ...face(1.4, 1.9, 1.8).map((p, i) => i < 5 ? [p[0], i === 2 || i === 3 ? '#fff' : '#f6fff9', p[2], p[3], p[4]] : p)]),
    soy: () => bake([[cyl(0.75, 1), '#5a2a1c', [0, 1.6, 0], [1.3, 3.2, 1.3]], [cyl(), '#d8402f', [0, 3.6, 0], [0.8, 0.9, 0.8]], [cyl(0.4, 1), '#d8402f', [0.6, 4, 0], [0.24, 0.8, 0.24], [0, 0, -1]], [cyl(0.88, 1), '#fff1d8', [0, 1.5, 0], [1.24, 1.5, 1.24]], ...face(1.5, 1.2, 1.4)]),
    ramen: () => bake([[cyl(1, 0.6, 24), '#d8402f', [0, 1.1, 0], [2.1, 2.2, 2.1]], [cyl(1, 1, 24), '#fff1d8', [0, 2.05, 0], [2.14, 0.35, 2.14]], [cyl(1, 1, 24), '#f0b25a', [0, 2.2, 0], [1.9, 0.12, 1.9]], [cyl(), '#fffaf2', [-0.7, 2.35, 0.4], [0.62, 0.16, 0.62]], [cyl(), '#ffb02e', [-0.7, 2.44, 0.4], [0.32, 0.1, 0.32]], [box(), '#24453a', [0.9, 2.9, -0.4], [0.9, 1.3, 0.1], [0, 0.4, 0]], ...[-0.2, 0.2].map(x => [cyl(1, 1, 6), '#7a3f22', [x + 0.9, 3.2, 0.5], [0.07, 2.6, 0.07], [0.5, 0, -0.5]]), ...face(1.15, 1.72, 1.6)]),
    teapot: () => bake([[sph(20, 14), '#4fb3a5', [0, 1.5, 0], [1.8, 1.5, 1.8]], [sph(), '#3a8f84', [0, 3, 0], [0.8, 0.3, 0.8]], [sph(), '#ffd24d', [0, 3.4, 0], 0.26], [cyl(0.5, 1), '#4fb3a5', [2, 2, 0], [0.32, 1.7, 0.32], [0, 0, -0.9]], [tor(0.12), '#7a3f22', [-1.9, 1.7, 0], [0.8, 0.9, 0.8]], ...face(1.5, 1.72, 1.7)]),
    lantern: () => bake([[sph(18, 12), '#ff6b4a', [0, 3.4, 0], [1.6, 1.8, 1.6]], [cyl(), '#3a2320', [0, 5.1, 0], [0.8, 0.4, 0.8]], [cyl(), '#3a2320', [0, 1.7, 0], [0.8, 0.4, 0.8]], [cyl(), '#7a3f22', [0, 0.7, 0], [0.2, 1.6, 0.2]], ...face(3.4, 1.58, 1.8)]),
    cat: () => bake([[sph(18, 14), '#fffaf2', [0, 1.5, 0], [1.6, 1.6, 1.4]], [sph(18, 14), '#fffaf2', [0, 3.6, 0], [1.4, 1.2, 1.2]], [cone(4), '#ff9db0', [-0.8, 4.8, 0], [0.45, 0.8, 0.3]], [cone(4), '#ff9db0', [0.8, 4.8, 0], [0.45, 0.8, 0.3]], [cyl(), '#fffaf2', [1.5, 3.7, 0.2], [0.42, 1.8, 0.42]], [sph(), '#fffaf2', [1.5, 4.7, 0.3], 0.55], [tor(0.12), '#d8402f', [0, 2.55, 0], [1.15, 1.05, 1.15], [1.571, 0, 0]], [sph(), '#ffd24d', [0, 2.3, 1.2], 0.32], ...face(3.6, 1.18, 1.5)]),
  };
  const SETS = { pizza: ['tomato', 'can', 'boxes', 'basil', 'oil', 'cheese', 'mill'], sushi: ['nigiri', 'cat', 'maki', 'soy', 'lantern', 'ramen', 'teapot'] };

  /* ---------- obstacles ---------- */
  const steel = '#dfe5ec', group = (...a) => { const g = new T.Group(); a.forEach(x => g.add(x)); return g; };
  const flameGeo = () => bake([[sph(12, 10), '#ff7a1f', [0, 0.42, 0], [0.3, 0.55, 0.3]], [sph(10, 8), '#ffd23f', [0, 0.32, 0.05], [0.19, 0.38, 0.22]], [sph(8, 6), '#6fc8ff', [0, 0.1, 0], [0.28, 0.12, 0.28]]], glow);
  const OBJ = {
    /* cheese cubes: the same on every map */
    coin: () => bake([[rbox(0.14), '#ffd24d', [0, 0, 0], [0.6, 0.6, 0.6]], [box(), '#ffe68f', [0, 0.301, 0], [0.42, 0.02, 0.42]], ...[[0.14, 0.12, 0.31, 0.09], [-0.13, -0.1, 0.31, 0.11], [0.31, -0.1, 0.1, 0.1], [0.31, 0.13, -0.12, 0.08], [-0.31, 0.06, 0.08, 0.11], [-0.31, -0.14, -0.14, 0.07], [0.1, 0.1, -0.31, 0.11], [-0.14, -0.12, -0.31, 0.08]].map(([x, y, z, q]) => [sph(7, 5), '#e39a1c', [x, y, z], [Math.abs(x) > 0.3 ? 0.03 : q, q, Math.abs(z) > 0.3 ? 0.03 : q]])]),
    shaker: () => bake([[cyl(0.8, 1), '#ffffff', [0, 0.75, 0], [0.55, 1.5, 0.55]], [sph(14, 8), steel, [0, 1.5, 0], [0.47, 0.42, 0.47]], ...[[0, 0], [0.16, 0.1], [-0.16, 0.1], [0, -0.17]].map(([x, z]) => [sph(5, 4), '#56616e', [x, 1.9 - Math.abs(x) * 0.2, z], 0.045]), ...face(0.8, 0.5, 0.9)]),
    trap: () => bake([[rbox(), '#d9a066', [0, 0.1, 0], [4.2, 0.2, 1.1]], [box(), '#d8402f', [0, 0.215, 0.1], [3.4, 0.03, 0.2]], ...[-1.4, 0, 1.4].flatMap(x => [[tor(0.13, 3.1416), steel, [x, 0.22, -0.2], [0.5, 0.42, 0.5], [-0.5, 0, 0]], [cone(4), '#ffcf4a', [x, 0.36, 0.28], [0.22, 0.3, 0.22]]])]),
    pend: () => { const g = group(); g.sw = group(bake([[cyl(), '#a07a55', [0, 4.6, 0], [0.05, 7.5, 0.05]], [sph(16, 12), '#b23a2b', [0, 0, 0], [0.62, 0.85, 0.62]], [cyl(0.5, 1), '#e8d3a8', [0, 0.82, 0], [0.26, 0.25, 0.26]], ...[-0.4, 0, 0.4].map(y => [tor(0.05), '#f3e3c0', [0, y, 0], Math.sqrt(1 - (y / 0.85) ** 2) * 0.64, [1.571, 0, 0]]), ...face(0.1, 0.6, 0.95)])); g.sw.position.y = 1.05; g.add(g.sw); return g; },
    flame: () => { const g = group(bake([[cyl(), '#2f262b', [0, 0.05, 0], [1.05, 0.1, 1.05]], [tor(0.09), '#8a7a83', [0, 0.12, 0], 0.72, [1.571, 0, 0]]])); g.f = []; for (let i = 0; i < 7; i++) { const f = flameGeo(); f.castShadow = false; f.position.set(i ? Math.cos(i * 1.047) * 0.7 : 0, 0.08, i ? Math.sin(i * 1.047) * 0.7 : 0); g.add(f); g.f.push(f); } return g; },
    chill: () => { const g = group(); for (const s of [-1, 1]) { const f = bake([[cyl(), '#7fd4ee', [0, 0.9, 0], [0.12, 1.8, 0.12]], [tor(0.1), '#ffffff', [0, 2.3, 0], 0.85, [0, 1.571, 0]]]); const b = bake([0, 1, 2].map(i => [sph(8, 6), '#6cc6ea', [0, Math.sin(i * 2.094) * 0.4, Math.cos(i * 2.094) * 0.4], [0.07, 0.42, 0.2], [-i * 2.094 + 1.571, 0, 0]])); b.position.y = 2.3; const h = group(f, b); h.position.x = s * 2.75; h.b = b; g.add(h); } return g; },
    water: () => { const g = group(bake([[cyl(), steel, [0, 5.4, -0.9], [0.24, 2.2, 0.24]], [tor(0.27, 3.1416), steel, [0, 6.4, -0.45], [0.5, 0.5, 0.85], [0, 1.571, 0]], [cyl(), steel, [0, 6.1, 0], [0.3, 0.6, 0.3]], [box(), '#d8402f', [0, 5.6, -0.9], [1.2, 0.16, 0.2]]], shiny)); const m = new T.MeshStandardMaterial({ color: '#7fd6ff', transparent: true, opacity: 0.72, roughness: 0.1 }); g.st = new T.Mesh(new T.CylinderGeometry(0.3, 0.42, 1, 12), m); g.pd = new T.Mesh(new T.CylinderGeometry(1, 1, 0.05, 20), m); g.pd.position.y = 0.04; g.add(g.st, g.pd); return g; },
    dough: () => bake([[sph(20, 10), '#fbe6bf', [0, 0.05, 0], [2.1, 0.5, 1.25]], [sph(8, 6), '#fff6e0', [-0.8, 0.42, 0.2], [0.5, 0.12, 0.25]], ...face(0.42, 1.02, 1.3)]),
    fork: () => { const g = group(); g.fk = bake([[cyl(), steel, [0, 3.6, 0], [0.13, 4, 0.13]], [rbox(0.3), steel, [0, 1.45, 0], [1.05, 0.6, 0.2]], ...[-0.42, -0.14, 0.14, 0.42].map(x => [cyl(1, 0.4), steel, [x, 0.65, 0], [0.08, 1.3, 0.08]])], shiny); g.sh = new T.Mesh(new T.RingGeometry(0.5, 0.78, 24), new T.MeshBasicMaterial({ color: '#ff3b2f', transparent: true, opacity: 0.8 })); g.sh.rotation.x = -1.571; g.sh.position.y = 0.05; g.add(g.fk, g.sh); return g; },
    ball: () => { const g = group(); g.b = bake([[sph(16, 12), '#8f4a2b', [0, 0, 0], 0.72], ...Array.from({ length: 9 }, (_, i) => [sph(6, 5), i % 2 ? '#6e3319' : '#b5653d', [Math.cos(i * 2.4) * 0.6, Math.sin(i * 1.7) * 0.5, Math.sin(i * 2.4) * 0.5], 0.17]), [sph(12, 6), '#d8402f', [0, 0.42, 0], [0.55, 0.36, 0.55]]]); g.b.position.y = 0.72; g.add(g.b); return g; },
    cutter: () => { const g = group(); g.wh = bake([[cyl(1, 1, 28), steel, [0, 0, 0], [0.95, 0.07, 0.95], [1.571, 0, 0]], [cyl(), '#d8402f', [0, 0, 0], [0.24, 0.16, 0.24], [1.571, 0, 0]], [box(), '#aeb7c2', [0.6, 0, 0.05], [0.25, 0.05, 0.02]], [box(), '#aeb7c2', [-0.6, 0, 0.05], [0.25, 0.05, 0.02]]], shiny); g.wh.position.y = 0.95; g.add(g.wh, bake([[cyl(), '#d8402f', [0, 2.6, 0], [0.24, 1.9, 0.24]], [box(), '#aeb7c2', [0, 1.4, 0.12], [0.18, 1, 0.06]], ...face(2.7, 0.22, 0.6)])); return g; },
  };

  /* ---------- toppings, chef's hands and the sushi bar ---------- */
  const skin = '#fff6ea', glove = (side = 1, sleeve = '#ffffff', stripe = '#d8402f') => [[sph(16, 12), skin, [0, 0, 0], [0.75, 0.5, 0.7]], ...[-0.45, -0.15, 0.15, 0.45].map(x => [sph(8, 6), skin, [x, -0.05, 0.6], [0.17, 0.2, 0.32]]), [sph(8, 6), skin, [side * 0.72, 0, 0.15], [0.3, 0.2, 0.2]], [cyl(), stripe, [0, 0.62, -0.1], [0.62, 0.22, 0.62]], [cyl(1.15, 1), sleeve, [0, 2.6, -0.1], [0.78, 3.9, 0.78]]];
  const at = (parts, dx, dy, dz, k = 1) => parts.map(([g, c, p = [0, 0, 0], s = 1, r]) => [g, c, [p[0] * k + dx, p[1] * k + dy, p[2] * k + dz], Array.isArray(s) ? s.map(q => q * k) : s * k, r]);
  const TOPS = {
    olive: [[tor(0.55, 6.2832, 16), '#4b3a5e', [0, 0, 0], 0.27], [sph(6, 5), '#7a6694', [-0.12, 0.2, 0.16], 0.07]],
    basil: [[sph(12, 8), '#4caf50', [-0.13, 0, 0], [0.32, 0.2, 0.1], [0, 0, 0.6]], [sph(12, 8), '#6fce6a', [0.16, 0.06, 0.04], [0.3, 0.18, 0.1], [0, 0, -0.5]]],
    mushroom: [[sph(14, 10), '#e9cfae', [0, 0.12, 0], [0.38, 0.26, 0.24]], [cyl(), '#fff3df', [0, -0.16, 0], [0.13, 0.34, 0.13]]],
    shrimp: [[tor(0.42, 4.4, 14), '#ff8a66', [0, 0, 0], 0.26], [tor(0.44, 0.5, 5), '#fff1e6', [0, 0, 0], 0.26, [0, 0, 1.2]], [tor(0.44, 0.5, 5), '#fff1e6', [0, 0, 0], 0.26, [0, 0, 2.6]], [cone(4), '#ff5c3d', [0.3, -0.16, 0], [0.16, 0.26, 0.08], [0, 0, 2.6]]],
    cucumber: [[cyl(), '#3f8f45', [0, 0, 0], [0.36, 0.14, 0.36], [1.571, 0, 0]], [cyl(), '#c9ecb4', [0, 0, 0.02], [0.3, 0.14, 0.3], [1.571, 0, 0]], ...[0, 2.1, 4.2].map(a => [sph(5, 4), '#8fcb7a', [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.09], 0.05])],
    egg: [[rbox(0.2), '#ffd24d', [0, 0, 0], [0.62, 0.42, 0.3]], [rbox(0.2), '#ffe58f', [0, 0, 0.03], [0.44, 0.26, 0.3]], [box(), '#24453a', [0, 0, 0], [0.16, 0.46, 0.34]]],
  };
  TOPS.pepperoni = [[cyl(1, 1, 16), '#c93a24', [0, 0, 0], [0.38, 0.13, 0.38], [1.571, 0, 0]], [cyl(1, 1, 16), '#e4583c', [0, 0, 0.02], [0.32, 0.13, 0.32], [1.571, 0, 0]], ...[0.4, 2.2, 3.6, 5].map(a => [sph(5, 4), '#ffb199', [Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.09], 0.05])];
  TOPS.avocado = [[sph(14, 10), '#4d7a35', [0, 0, 0], [0.32, 0.42, 0.18]], [sph(14, 10), '#dff0a0', [0, 0, 0.05], [0.27, 0.36, 0.16]], [sph(10, 8), '#8a5a34', [0, -0.09, 0.17], [0.13, 0.13, 0.1]]];
  const halo = () => { const m = new T.Mesh(new T.TorusGeometry(0.62, 0.05, 6, 24), new T.MeshBasicMaterial({ color: '#fff' })); return m; };
  for (const k in TOPS) OBJ['top_' + k] = () => { const g = group(bake(at(TOPS[k], 0, 0, 0, 1.45)), halo()); return g; };
  Object.assign(OBJ, {
    /* the counter: posts, awning, one bell, and a floor pad that covers exactly half the track */
    serve: () => { const aw = []; for (let i = 0; i < 6; i++) aw.push([box(), i % 2 ? '#fff1d8' : '#d8402f', [-1.05 + i * 0.42, 3.15, 0.2], [0.42, 0.14, 1.2], [0.35, 0, 0]], [sph(8, 6), i % 2 ? '#fff1d8' : '#d8402f', [-1.05 + i * 0.42, 2.9, 0.76], [0.21, 0.2, 0.08]]);
      const g = group(bake([[box(), '#7a3f22', [-1.28, 1.6, 0], [0.16, 3.2, 0.16]], [box(), '#7a3f22', [1.28, 1.6, 0], [0.16, 3.2, 0.16]], ...aw]));
      g.bell = bake([[sph(16, 10), '#ffd24d', [0, 0, 0], [0.42, 0.38, 0.42]], [cyl(), '#e0a024', [0, -0.22, 0], [0.5, 0.09, 0.5]], [sph(8, 6), '#fff0b0', [0, -0.32, 0], 0.12], [sph(6, 5), '#fff', [-0.14, 0.14, 0.32], 0.07]]); g.bell.position.set(0, 3.75, 0.2);
      g.pad = new T.Mesh(new T.PlaneGeometry(2.4, 5), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.5, depthWrite: false })); g.pad.rotation.x = -1.571; g.pad.position.set(0, 0.05, 1.2); g.gate = new T.Mesh(new T.PlaneGeometry(2.4, 2.9), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.2, side: T.DoubleSide, depthWrite: false })); g.gate.position.y = 1.45; g.add(g.bell, g.pad, g.gate); return g; },
    pin: () => { const g = group(); g.b = bake([[cyl(1, 1, 20), '#e0aa66', [0, 0, 0], [0.5, 4.2, 0.5], [0, 0, 1.571]], ...[0, 1.571, 3.1416, 4.712].map(a => [box(), '#c98d4a', [0, Math.cos(a) * 0.48, Math.sin(a) * 0.48], [4, 0.06, 0.1], [a, 0, 0]]), [cyl(), '#a8652f', [-2.5, 0, 0], [0.2, 0.9, 0.2], [0, 0, 1.571]], [cyl(), '#a8652f', [2.5, 0, 0], [0.2, 0.9, 0.2], [0, 0, 1.571]]]); g.b.position.y = 0.5; g.add(g.b, bake([...at(glove(1), -2.75, 0.75, -0.1), ...at(glove(-1), 2.75, 0.75, -0.1)])); return g; },
    cleave: () => { const g = group(); g.fk = bake([[box(), '#e6ebf1', [0, 0.75, 0], [2.1, 1.5, 0.1]], [box(), '#ffffff', [0, 0.06, 0], [2.1, 0.14, 0.05]], [cyl(), '#b9c3cf', [0.75, 1.2, 0], [0.13, 0.12, 0.13], [1.571, 0, 0]], [rbox(0.3), '#7a3f22', [0, 1.75, 0], [1.5, 0.4, 0.34]], ...at(glove(1), 0, 2.05, -0.1)]); g.sh = new T.Mesh(new T.PlaneGeometry(2.2, 1.3), new T.MeshBasicMaterial({ color: '#ff3b2f', transparent: true, opacity: 0.5 })); g.sh.rotation.x = -1.571; g.sh.position.y = 0.04; g.add(g.fk, g.sh); return g; },
    pinch: () => { const g = group(); const st = s => { const h = group(bake([[cyl(0.55, 1, 8), '#d8402f', [s * 2.6, 0.95, 0], [0.2, 5.2, 0.2], [0, 0, s * 1.571]], [cyl(1, 1, 8), '#ffd24d', [s * 1.3, 0.95, 0], [0.19, 0.3, 0.19], [0, 0, 1.571]], [sph(8, 6), '#ff7a66', [0, 0.95, 0], 0.16], [cyl(0.55, 1, 8), '#d8402f', [s * 2.6, 1.75, 0.1], [0.2, 5.2, 0.2], [0, 0, s * 1.571]], [sph(8, 6), '#ff7a66', [0, 1.75, 0.1], 0.16]])); return h; }; g.l = st(-1); g.rr = st(1); g.gl = new T.Mesh(new T.PlaneGeometry(1, 1.3), new T.MeshBasicMaterial({ color: '#8dffb0', transparent: true, opacity: 0.45 })); g.gl.rotation.x = -1.571; g.gl.position.y = 0.04; g.add(g.l, g.rr, g.gl); return g; },
    wave: () => { const p = []; for (let i = 0; i < 9; i++) { const x = -2.4 + i * 0.6; p.push([sph(12, 9), i % 2 ? '#6b2f1c' : '#7d3a22', [x, 0.36 + (i % 2) * 0.07, 0], [0.46, 0.5, 0.55]], [sph(8, 6), '#e6b98a', [x, 0.78 + (i % 2) * 0.08, 0.15], [0.26, 0.11, 0.2]]); } return bake([...p, ...at(face(0.42, 0.56, 1), 0, 0, 0)]); },
    soy: () => { const g = bake([[sph(20, 8), '#5a2818', [0, 0.02, 0], [1.1, 0.07, 1.1]], [sph(14, 6), '#5a2818', [0.75, 0.02, 0.5], [0.5, 0.06, 0.45]], [sph(14, 6), '#5a2818', [-0.8, 0.02, -0.4], [0.45, 0.06, 0.5]], [sph(10, 6), '#a0623f', [-0.35, 0.07, -0.3], [0.32, 0.03, 0.14]]], shiny); g.castShadow = false; return g; },
    dry: () => group(),
    wasabi: () => bake([[cyl(1, 1, 24), '#a9d977', [0, 0.03, 0], [1.15, 0.05, 1.15]], [sph(16, 10), '#7fbf4d', [0, 0.1, 0], [0.75, 0.36, 0.75]], [sph(12, 8), '#93d15c', [0.1, 0.42, 0], [0.46, 0.27, 0.46]], [cone(8), '#a9e06f', [0.05, 0.75, 0], [0.22, 0.36, 0.22]], ...at(face(0.25, 0.68, 0.9), 0, 0, 0)]),
    puffer: () => { const sp = []; for (let i = 0; i < 26; i++) { const y = 1 - (i + 0.5) / 13, q = Math.sqrt(1 - y * y), a = i * 2.4; if (Math.sin(a) * q > 0.6) continue; const n = new T.Vector3(Math.cos(a) * q, y, Math.sin(a) * q), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), n)); sp.push([cone(5), '#fff1c9', [n.x * 1.04, n.y * 1.04, n.z * 1.04], [0.07, 0.24, 0.07], [e.x, e.y, e.z]]); } const g = group(); g.b = bake([[sph(22, 16), '#ffc93a', [0, 0, 0], 0.96], [sph(20, 14), '#fffaf0', [0, -0.16, 0.08], [0.88, 0.8, 0.9]], [cone(4), '#ff9a3c', [-1.02, 0.1, 0], [0.22, 0.5, 0.1], [0, 0, 1.3]], [cone(4), '#ff9a3c', [1.02, 0.1, 0], [0.22, 0.5, 0.1], [0, 0, -1.3]], ...sp, ...face(0.12, 0.92, 1.25)]); g.add(g.b); return g; },
    pendS: () => { const g = group(); g.sw = group(bake([[cyl(), '#3a2320', [0, 4.6, 0], [0.05, 7.4, 0.05]], [sph(16, 12), '#ff5a3d', [0, 0, 0], [0.66, 0.74, 0.66]], ...[-0.35, 0, 0.35].map(y => [tor(0.03), '#c93a26', [0, y, 0], Math.sqrt(1 - (y / 0.74) ** 2) * 0.67, [1.571, 0, 0]]), [cyl(), '#3a2320', [0, 0.72, 0], [0.32, 0.18, 0.32]], [cyl(), '#3a2320', [0, -0.72, 0], [0.32, 0.18, 0.32]], [cone(6), '#ffd24d', [0, -0.98, 0], [0.14, 0.4, 0.14]], ...face(0.05, 0.64, 1)])); g.sw.position.y = 1.2; g.add(g.sw); return g; },
  });

  /* the fondue pool that makes you huge, and the stacks you get to smash */
  const pool = (base, light, bub) => { const g = group(bake([[sph(28, 8), base, [0, 0.02, 0], [2.45, 0.09, 1.9]], [sph(16, 6), base, [1.5, 0.02, 1.1], [0.9, 0.07, 0.8]], [sph(16, 6), base, [-1.6, 0.02, -1], [0.85, 0.07, 0.8]], [tor(0.05, 5), light, [0, 0.1, 0], [1.5, 1.1, 0.5], [1.571, 0, 0.5]], [tor(0.07, 4.4), light, [0.1, 0.1, 0.1], [0.8, 0.6, 0.5], [1.571, 0, 2.6]]], glow)); g.b = [[-0.9, 0.5, 0.3], [0.7, -0.6, 0.36], [1.5, 0.7, 0.24], [-0.2, -0.2, 0.42], [-1.6, -0.6, 0.22]].map(([x, z, r]) => { const k = bake([[sph(12, 8), light, [0, 0, 0], r], [sph(6, 5), bub, [-r * 0.3, r * 0.5, r * 0.6], r * 0.2]]); k.position.set(x, 0.05, z); g.add(k); return k; }); g.traverse(o => { o.castShadow = false; }); return g; };
  Object.assign(OBJ, {
    pool: () => pool('#ffb81f', '#ffe27a', '#fffbe0'), poolS: () => pool('#f3cf7e', '#fff0c4', '#ffffff'),
    stack: () => bake([...[0, 1, 2, 3].flatMap(i => [[box(), i % 2 ? '#f0cb9a' : '#e2b57f', [(i % 3 - 1) * 0.06, 0.21 + i * 0.43, 0], [1.3, 0.38, 1.3], [0, (i % 3 - 1) * 0.16, 0]], [box(), '#d8402f', [(i % 3 - 1) * 0.06, 0.21 + i * 0.43, 0.655], [0.55, 0.16, 0.02], [0, (i % 3 - 1) * 0.1, 0]]]), ...at(face(0, 0, 1.1), 0, 1.08, 0.68)]),
    stackS: () => bake([...[0, 1, 2, 3, 4].flatMap(i => [[cyl(1, 0.6, 20), ['#5b9bd0', '#ff8559', '#fffaf2', '#7cc36a', '#ffd24d'][i], [(i % 3 - 1) * 0.05, 0.18 + i * 0.35, 0], [0.7, 0.32, 0.7]], [cyl(1, 1, 20), '#fffaf2', [(i % 3 - 1) * 0.05, 0.34 + i * 0.35, 0], [0.71, 0.05, 0.71]]]), ...at(face(0, 0, 1), 0, 0.92, 0.62)]),
  });

  /* ---------- the kitchen crew. 8 actions x 6 stations x 4 skies = 192 scenes; a director avoids recent repeats ---------- */
  const ACTIONS = ['toss', 'chop', 'stir', 'sprinkle', 'flip', 'roll', 'wave', 'taste'];
  const HELD = { toss: [[cyl(1, 1, 20), '#f6dfae', [0, 0.35, 0.3], [1.1, 0.14, 1.1]]], chop: [[box(), '#e6ebf1', [0, 0.1, 0.75], [0.14, 0.7, 1.3]], [cyl(), '#7a3f22', [0, 0.2, 0], [0.13, 0.7, 0.13], [1.571, 0, 0]]], stir: [[cyl(), '#a8652f', [0, -0.5, 0.2], [0.09, 2.2, 0.09]], [sph(), '#a8652f', [0, -1.6, 0.2], [0.3, 0.12, 0.3]]], sprinkle: [[cyl(0.8, 1), '#fff', [0, -0.3, 0.2], [0.3, 0.8, 0.3]], [sph(), steel, [0, -0.72, 0.2], [0.27, 0.2, 0.27]]],
    flip: [[cyl(1, 0.85, 20), '#3c3037', [0, 0, 1.3], [0.95, 0.22, 0.95]], [cyl(), '#7a3f22', [0, 0, 0.2], [0.1, 1.1, 0.1], [1.571, 0, 0]]], roll: [[cyl(), '#e0aa66', [-1, -0.2, 0.3], [0.32, 2.4, 0.32], [0, 0, 1.571]]], wave: [], taste: [[cyl(), '#a8652f', [0, 0.1, 0.3], [0.08, 1.4, 0.08], [1.2, 0, 0]], [sph(), '#ff8a3c', [0, 0.35, 0.95], [0.26, 0.15, 0.26]]] };
  function chef(kind) {
    const g = new T.Group(), bear = kind === 'bear', f = bear ? '#a8703f' : '#fffaf2', m = bear ? '#f3d9b0' : '#ffffff', inn = bear ? '#e0a878' : '#ff9db0';
    const hat = bear ? [[cyl(), '#ffffff', [0, 6.1, 0], [0.95, 0.8, 0.95]], ...[0, 1, 2, 3, 4].map(i => [sph(12, 9), '#ffffff', [Math.cos(i * 1.257) * 0.62, 6.9, Math.sin(i * 1.257) * 0.62], [0.75, 0.62, 0.75]]), [sph(), '#ffffff', [0, 7.2, 0], [0.8, 0.6, 0.8]]] : [[tor(0.13), '#ffffff', [0, 5.55, 0], [1.3, 1.2, 1.2], [1.571, 0, 0]], [sph(8, 6), '#d8402f', [0, 5.6, 1.32], [0.28, 0.24, 0.1]], [sph(8, 6), '#ffffff', [-1.4, 5.7, -0.4], [0.4, 0.16, 0.2], [0, 0, 0.6]]];
    const ears = bear ? [-1, 1].flatMap(s => [[sph(12, 9), f, [s * 1.1, 5.7, 0], [0.5, 0.5, 0.25]], [sph(10, 8), inn, [s * 1.1, 5.7, 0.15], [0.3, 0.3, 0.15]]]) : [-1, 1].flatMap(s => [[cone(4), f, [s * 0.9, 5.9, 0], [0.55, 1, 0.35], [0, 0, -s * 0.25]], [cone(4), inn, [s * 0.9, 5.85, 0.14], [0.32, 0.62, 0.25], [0, 0, -s * 0.25]]]);
    g.add(bake([[sph(20, 14), bear ? '#ffffff' : '#2f5f86', [0, 1.9, 0], [1.75, 2.1, 1.45]], [sph(18, 12), bear ? '#d8402f' : '#fff1d8', [0, 1.5, 0.35], [1.4, 1.5, 1.25]], [tor(0.2), bear ? '#3f9a45' : '#d8402f', [0, 3.35, 0], [0.95, 0.9, 0.95], [1.571, 0, 0]], [sph(22, 16), f, [0, 4.6, 0], [1.5, 1.25, 1.25]], [sph(14, 10), m, [0, 4.25, 0.85], [0.75, 0.5, 0.5]], [sph(8, 6), '#3a2320', [0, 4.5, 1.32], [0.2, 0.13, 0.12]], ...face(4.75, 1.17, 2.1).filter((_, i) => i !== 4), ...ears, ...hat]));
    const arm = s => { const a = group(bake([[sph(12, 9), bear ? '#ffffff' : '#2f5f86', [0, -0.3, 0.55], [0.46, 0.46, 1]], [sph(12, 9), f, [0, -0.3, 1.45], 0.46]])); a.position.set(s * 1.5, 2.9, 0.3); return a; };
    g.al = arm(-1); g.ar = arm(1); g.add(g.al, g.ar); g.held = {}; for (const k of ACTIONS) { const h = HELD[k].length ? bake(HELD[k]) : group(); h.position.set(k === 'toss' || k === 'roll' ? -1.5 : 0, -0.1, 1.6); g.held[k] = h; g.ar.add(h); }
    const co = (c, extra) => bake([[box(), c, [0, 0.6, 3], [6.4, 2.4, 1.8]], [box(), '#fff1d8', [0, 1.86, 3], [6.8, 0.22, 2.1]], ...extra]);
    g.st = [co('#c9622f', [[sph(18, 10), '#cf6440', [-2, 2, 2.8], [1.2, 1.2, 0.9]], [sph(12, 8), '#ffb02e', [-2, 2.1, 3.5], [0.6, 0.55, 0.3]]]), co('#3aa6a0', [[box(), '#e2a868', [0.6, 2.05, 3], [2.4, 0.18, 1.3]], [sph(), '#ec4b35', [-2, 2.35, 3], 0.45], [sph(), '#ec4b35', [-1.3, 2.3, 3.3], 0.36]]), co('#8f4c2a', [[cyl(), '#7d8794', [1, 2.6, 3], [0.95, 1.3, 0.95]], [cyl(), '#ff8a3c', [1, 3.22, 3], [0.85, 0.08, 0.85]], [cyl(), '#7d8794', [-1.8, 2.4, 3], [0.7, 0.9, 0.7]]]),
      co('#4f7fa8', [[tor(0.2, 3.1416), steel, [1.6, 2.9, 2.8], 0.55], [box(), '#7fd6ff', [1.4, 1.98, 3.1], [1.9, 0.08, 1.2]], ...[0, 1, 2].map(i => [sph(8, 6), '#ffffff', [0.9 + i * 0.5, 2.1, 3.2 + i % 2 * 0.3], 0.24])]), co('#d8402f', [0, 1, 2, 3].map(i => [cyl(), ['#ffd24d', '#6fce6a', '#ff8559', '#fff'][i], [-2 + i * 1.3, 2.5, 3], [0.42, 1, 0.42]])), co('#6b8f3f', [[cyl(1, 0.7), '#c98d4a', [-1.6, 2.35, 3], [0.9, 0.8, 0.9]], ...[0, 1, 2, 3].map(i => [sph(8, 6), i % 2 ? '#4caf50' : '#ec4b35', [-1.95 + i % 2 * 0.7, 2.8, 2.7 + (i >> 1) * 0.6], 0.38]), [cyl(), '#ffcf4a', [1.5, 2.3, 3], [0.9, 0.65, 0.9]]])];
    g.st.forEach(k => g.add(k)); g.traverse(o => { if (o.isMesh) o.castShadow = false; }); return g;
  }
  function act(g, t) {
    const L = g.al.rotation, R = g.ar.rotation, h = g.held[g.action], b = Math.sin(t * 5); L.set(0, 0.25, 0); R.set(0, -0.25, 0);
    switch (g.action) {
      case 'toss': { const u = Math.max(0, Math.sin(t * 3)); L.x = R.x = -0.5 - u * 0.5; h.position.y = -0.1 + u * 3.4; h.rotation.y = t * 9; break; }
      case 'chop': R.x = -0.5 + Math.abs(Math.sin(t * 8)) * -0.6; break;
      case 'stir': R.y = -0.3 + Math.sin(t * 4) * 0.35; R.x = Math.cos(t * 4) * 0.15 - 0.2; break;
      case 'sprinkle': R.x = -0.8 + Math.sin(t * 14) * 0.13; break;
      case 'flip': R.x = -0.2 - Math.max(0, Math.sin(t * 4)) * 0.6; break;
      case 'roll': L.x = R.x = 0.1; g.al.position.z = g.ar.position.z = 0.3 + Math.sin(t * 5) * 0.45; break;
      case 'wave': R.x = -1.9; R.y = Math.sin(t * 8) * 0.4; break;
      case 'taste': R.x = -0.55 - Math.max(0, Math.sin(t * 2)) * 0.75; R.y = -0.75; break;
    }
    g.position.y = g.by + Math.abs(b) * 0.16;
  }

  /* ---------- the star ---------- */
  function makeMouse() {
    const fur = '#f6d3a5', belly = '#fff3df', pink = '#ff9fa5', g = new T.Group();
    const body = bake([[sph(22, 16), fur, [0, 0.42, 0], [0.42, 0.46, 0.4]], [sph(18, 12), belly, [0, 0.4, -0.12], [0.33, 0.38, 0.32]],
      [cyl(1, 1, 22, 1, true), '#3aa6a0', [0, 0.34, 0], [0.435, 0.16, 0.415]], [cyl(1, 1, 22, 1, true), '#fff', [0, 0.34, 0], [0.438, 0.04, 0.418]],
      [sph(8, 6), '#3aa6a0', [-0.13, 0.37, 0.43], [0.14, 0.09, 0.05], [0, 0, 0.5]], [sph(8, 6), '#3aa6a0', [0.13, 0.37, 0.43], [0.14, 0.09, 0.05], [0, 0, -0.5]], [sph(8, 6), '#fff', [0, 0.35, 0.45], 0.05]]);
    const head = bake([[sph(24, 18), fur, [0, 0.3, 0], [0.5, 0.44, 0.46]], [sph(16, 12), belly, [0, 0.2, -0.3], [0.27, 0.2, 0.24]], [sph(10, 8), '#ff7f8c', [0, 0.27, -0.55], [0.075, 0.06, 0.06]],
      ...[-1, 1].flatMap(s => [[sph(18, 12), fur, [s * 0.42, 0.72, 0.05], [0.31, 0.31, 0.09], [0, s * -0.25, 0]], [sph(16, 10), pink, [s * 0.42, 0.72, -0.02], [0.22, 0.22, 0.07], [0, s * -0.25, 0]], [sph(16, 10), '#ffc0bd', [s * 0.43, 0.72, 0.11], [0.2, 0.2, 0.05], [0, s * -0.25, 0]],
        [sph(12, 10), '#2c1a1c', [s * 0.2, 0.36, -0.38], [0.095, 0.12, 0.06]], [sph(8, 6), '#fff', [s * 0.2 + 0.03, 0.41, -0.435], 0.034], [sph(6, 5), '#fff', [s * 0.2 - 0.025, 0.32, -0.435], 0.017], [sph(10, 8), '#ff9d9d', [s * 0.33, 0.22, -0.31], [0.09, 0.055, 0.05]],
        ...[-0.03, 0.05].map(y => [cyl(), '#a97a55', [s * 0.42, 0.2 + y, -0.38], [0.008, 0.36, 0.008], [0, s * 0.35, 1.571 + y * 4]])]),
      [cyl(), '#3c9443', [0, 0.8, 0], [0.025, 0.16, 0.025]], [sph(10, 8), '#57b95a', [-0.13, 0.9, 0], [0.17, 0.05, 0.1], [0, 0, -0.45]], [sph(10, 8), '#6fce6a', [0.13, 0.91, 0], [0.17, 0.05, 0.1], [0, 0, 0.45]]]);
    head.position.y = 0.72;
    const foot = () => bake([[sph(10, 8), pink, [0, 0, -0.06], [0.11, 0.07, 0.17]]]), hand = () => bake([[sph(10, 8), fur, [0, -0.12, 0], [0.09, 0.17, 0.09]], [sph(8, 6), pink, [0, -0.27, 0], 0.075]]);
    g.fl = foot(); g.fr = foot(); g.fl.position.x = -0.2; g.fr.position.x = 0.2; g.hl = hand(); g.hr = hand(); g.hl.position.set(-0.38, 0.62, 0); g.hr.position.set(0.38, 0.62, 0);
    g.tail = new T.Group(); let p = g.tail; g.tj = []; for (let i = 0; i < 7; i++) { const j = new T.Group(), b = bake([[sph(8, 6), pink, [0, 0, 0.08], [0.062 - i * 0.005, 0.062 - i * 0.005, 0.12]]]); j.add(b); j.position.z = i ? 0.15 : 0; p.add(j); g.tj.push(j); p = j; } g.tail.position.set(0, 0.2, 0.36);
    g.head = head; g.body = body; g.add(body, head, g.fl, g.fr, g.hl, g.hr, g.tail); return g;
  }
  /* ---------- wheels: add one by adding its two textures here and its rules in sim.js ---------- */
  const SKINS = { cheese: [TX.cheeseSide, TX.cheeseRim, '#ffe07a', '#e0480a'], roll: [TX.rollSide, TX.rollRim, '#fffaf0', '#5a2412'] };
  function makeWheel(kind) {
    const K = SKINS[kind], g = new T.Group(); g.v = []; g.kind = kind; g.tint = K[3]; const side = mt(K[0], { roughness: 0.5 }), rim = mt(K[1], { roughness: 0.5 }), cut = M({ color: K[2] });
    for (const a of [0.52, 0.27, 0]) { const len = 6.2832 * (1 - a), k = new T.Group(), c = new T.Mesh(new T.CylinderGeometry(0.8, 0.8, 0.86, 40, 1, false, 0, len), [rim, side, side]); c.castShadow = true; k.add(c);
      if (a) for (const th of [0, len]) { const p = new T.Mesh(new T.PlaneGeometry(0.8, 0.86), cut); p.material.side = T.DoubleSide; p.position.set(Math.sin(th) * 0.4, 0, Math.cos(th) * 0.4); p.rotation.y = th - 1.571; k.add(p); }
      k.rotation.z = 1.571; const h = new T.Group(); h.add(k); g.v.push(h); g.add(h); }
    g.mats = [side, rim];
    /* sticky toppings ride on the sides of the wheel */
    g.spin = new T.Group(); g.add(g.spin); g.stick = Array.from({ length: 8 }, (_, i) => { const h = new T.Group(), a = i * 2.4; h.a = a; h.v = {}; for (const k in TOPS) { const m = bake(at(TOPS[k], 0, 0, 0, 1.05)); m.visible = false; h.v[k] = m; h.add(m); } g.spin.add(h); return h; });
    /* a loose tail of nori that gets longer as the roll unravels */
    g.flap = []; if (kind === 'roll') { let p = new T.Group(); g.tail = p; p.position.set(0, 0.02, 0.62); g.add(p); for (let i = 0; i < 6; i++) { const j = new T.Group(), b = bake([[box(), i % 2 ? '#23493c' : '#2d5a4a', [0, 0, 0.17], [0.84, 0.04, 0.36]]]); j.add(b); j.position.z = i ? 0.34 : 0; p.add(j); g.flap.push(j); p = j; } }
    g.shell = new T.Group(); const sh = bake([[tor(0.17, 6.2832, 30), '#d98a3d', [0.5, 0, 0], 0.84, [0, 1.571, 0]], [tor(0.17, 6.2832, 30), '#d98a3d', [-0.5, 0, 0], 0.84, [0, 1.571, 0]], ...Array.from({ length: 8 }, (_, i) => [sph(8, 6), '#f0b765', [i % 2 ? 0.5 : -0.5, Math.cos(i * 0.785) * 0.9, Math.sin(i * 0.785) * 0.9], 0.13])]); g.shell.add(sh); g.add(g.shell);
    g.wrapped = new T.Mesh(new T.TorusGeometry(1.15, 0.07, 8, 32), new T.MeshBasicMaterial({ color: '#9dff9a', transparent: true, opacity: 0.85 })); g.wrapped.rotation.y = 1.571; g.add(g.wrapped);
    return g;
  }

  class View {
    constructor(canvas) {
      const R = this.R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.NoToneMapping;
      this.pr = Math.min(devicePixelRatio || 1, 2); this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(60, 1, 0.1, 260);
      this.scene.fog = new T.Fog('#ffe3a8', 45, 125); this.white = new T.Color('#fff');
      this.sky = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: new T.Color() }, b: { value: new T.Color() } }, vertexShader: 'varying float h; void main(){ h = position.y * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }', fragmentShader: 'varying float h; uniform vec3 a, b; void main(){ gl_FragColor = vec4(mix(b, a, smoothstep(0.62, 1.0, h)), 1.0);\n#include <colorspace_fragment>\n}' });
      const sk = new T.Mesh(new T.PlaneGeometry(2, 2), this.sky); sk.frustumCulled = false; sk.renderOrder = -10; this.scene.add(sk);
      this.hemi = new T.HemisphereLight('#fff', '#e0b49c', 1.7); this.sun = new T.DirectionalLight('#fff', 1.7); this.sun.position.set(-7, 16, 8); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.04;
      Object.assign(this.sun.shadow.camera, { left: -13, right: 13, top: 26, bottom: -12, near: 1, far: 60 }); this.sun.target.position.z = -10; this.scene.add(this.hemi, this.sun, this.sun.target);
      this.world = new T.Group(); this.scene.add(this.world); this.segPool = {}; this.objPool = {}; this.live = new Map();
      this.m = makeMouse(); this.wheels = { cheese: makeWheel('cheese'), roll: makeWheel('roll') }; this.w = this.wheels.cheese; this.hero = new T.Group(); this.hero.add(this.m, this.wheels.cheese, this.wheels.roll);
      this.cord = bake([[cyl(1, 1, 8), '#fff4d6', [0, 5, 0], [0.12, 10, 0.12]], [sph(12, 9), '#fff4d6', [0, 0, 0], [0.5, 0.3, 0.4]]]); this.scene.add(this.cord); this.scene.add(this.hero);
      this.bubble = new T.Mesh(sph(24, 18), new T.MeshStandardMaterial({ color: '#d8f6ff', transparent: true, opacity: 0.32, roughness: 0.05 })); this.bubble.scale.setScalar(1.95); this.scene.add(this.bubble);
      this.parts = new T.InstancedMesh(sph(7, 5), new T.MeshStandardMaterial({ roughness: 0.6 }), 90); this.parts.frustumCulled = false; this.P = Array.from({ length: 90 }, () => ({ l: 0 })); this.pi = 0; this.scene.add(this.parts);
      this.dead = 0; this.rk = 0; this.roll = 0; this.lean = 0; this.sq = 0; this.shake = 0; this.kf = 0; this.time = 0; this.camX = 0; this.dm = new T.Object3D(); this.col = new T.Color(); this.wt = 1;
      this.setMap('pizza'); this.resize();
    }
    resize() { const w = innerWidth, h = innerHeight; this.R.setPixelRatio(this.pr); this.R.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 64 : 50; this.cam.updateProjectionMatrix(); }
    slower() { if (this.pr > 1) { this.pr = Math.max(1, this.pr - 0.35); this.resize(); } else if (this.R.shadowMap.enabled) { this.R.shadowMap.autoUpdate = false; } }

    setWheel(k) { if (!this.wheels[k]) k = 'cheese'; this.w = this.wheels[k]; for (const q in this.wheels) this.wheels[q].visible = q === k; }
    setMap(key) {
      if (!this.belts) this.belts = { beltf: TX.belt('#8dffb0', 0), beltb: TX.belt('#ff9a8a', 3.1416), beltl: TX.belt('#ffd24d', -1.571), beltr: TX.belt('#ffd24d', 1.571) };
      if (this.key === key) return; this.key = key; const D = this.D = MAPS[key];
      for (const e of [...this.live.values()]) this.free(e); this.live.clear(); this.segPool = {};
      if (this.set) this.scene.remove(this.set); const S = this.set = new T.Group(); this.scene.add(S);
      this.floorT = TX.check(...D.check); this.floorT.repeat.set(16, 24); const fg = new T.PlaneGeometry(150, 240, 6, 40); fg.rotateX(-1.5708); const fl = new T.Mesh(fg, M({ map: this.floorT, roughness: 0.9 })); fl.position.set(0, -7, -90); S.add(fl);
      this.props = []; const names = SETS[key], proto = names.map(n => PROPS[n]());
      for (let i = 0; i < 30; i++) { const g = new T.Group(); g.v = proto.map(p => { const k = new T.Mesh(p.geometry, p.material); k.visible = false; g.add(k); return k; }); g.i = i; g.slot = null; S.add(g); this.props.push(g); }
      this.chefs = []; this.recent = []; for (let i = 0; i < 4; i++) { const c = chef(D.chef); c.slot = null; c.ph = i * 1.7; S.add(c); this.chefs.push(c); }
      /* strings of bulbs and pennants overhead */
      this.strings = []; const cols = key === 'pizza' ? ['#d8402f', '#fff1d8', '#3f9a45'] : ['#ff6b4a', '#ffd9e2', '#4fb3bf'];
      const pr = [], bl = []; for (let i = 0; i <= 18; i++) { const x = -14 + i * 1.556, y = 9.5 + (x / 14) ** 2 * 3.2; pr.push([cone(3), cols[i % 3], [x, y - 0.45, 0], [0.5, 0.9, 0.06], [3.1416, 0, 0]], [cyl(1, 1, 5), '#7a4a35', [x, y, 0], [0.035, 1.65, 0.035], [0, 0, 1.571 + x * 0.032]]); if (i % 2) bl.push([sph(8, 6), '#fff0b0', [x, y - 0.2, 0.2], 0.2]); }
      const a = bake(pr), b = bake(bl, glow); a.castShadow = b.castShadow = false; for (let i = 0; i < 5; i++) { const g = new T.Group(); g.add(new T.Mesh(a.geometry, a.material), new T.Mesh(b.geometry, b.material)); S.add(g); this.strings.push(g); }
      /* the thing on the horizon you are forever rolling towards */
      const far = new T.Group(); const nf = new T.MeshBasicMaterial({ vertexColors: true, fog: false });
      if (key === 'pizza') { const br = []; for (let i = 0; i <= 12; i++) { const an = i / 12 * 3.1416; br.push([box(), i % 2 ? '#e0764d' : '#cf6440', [Math.cos(an) * 21, Math.sin(an) * 21, 0], [6, 5.3, 4], [0, 0, an]]); } far.add(bake([[cyl(1, 1, 40), '#f7a15f', [0, 0, -3], [31, 2, 31], [1.571, 0, 0]], [cyl(1, 1, 40), '#ff8a2a', [0, 0, -1.8], [20, 1, 20], [1.571, 0, 0]], [cyl(1, 1, 40), '#ffc23d', [0, -3, -1.2], [15, 1, 15], [1.571, 0, 0]], [cyl(1, 1, 40), '#fff0a0', [0, -6, -0.6], [10, 1, 10], [1.571, 0, 0]], ...br], nf)); }
      else far.add(bake([[cyl(1, 1, 44), '#ffd9c9', [0, 14, -3], [22, 1, 22], [1.571, 0, 0]], [cyl(1, 1, 44), '#fff6ec', [0, 14, -2], [19, 1, 19], [1.571, 0, 0]], ...face(13, 0, 20)], nf));
      far.children[0].castShadow = false; far.position.set(0, -5, -150); this.far = far; S.add(far);
    }

    /* ---------- pooled track pieces ---------- */
    seg(g) {
      const D = this.D, k = g.kind, pool = this.segPool[k] || (this.segPool[k] = []); let e = pool.pop();
      if (!e) {
        e = new T.Group(); e.kind = k;
        const slab = (map, edgeM, th) => { const geo = new T.BoxGeometry(1, 1, 1, 1, 1, 14), m = new T.Mesh(geo, [edgeM, edgeM, mt(map), edgeM, edgeM, edgeM]); geo.uv0 = geo.attributes.uv.array.slice(); m.th = th; m.receiveShadow = true; e.top = m; e.add(m); return m; };
        const rails = (mat, r) => { e.rails = [-1, 1].map(s => { const c = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 10, 14), mat); c.rotation.x = 1.5708; c.r = r; c.s = s; c.receiveShadow = true; e.add(c); return c; }); e.ends = [-1, 1].map(s => { const c = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 10, 1), mat); c.rotation.z = 1.5708; c.r = r; c.s = s; e.add(c); return c; }); };
        if (k === 'pizza' || k === 'rice') { slab(D.slab, D.rim, 0.5); rails(D.rim, 0.36); }
        else if (k === 'slice') { slab(D.slab, D.rim, 0.5); rails(D.rim, 0.2); }
        else if (k === 'bridge') { slab(TX.mozz, M({ color: '#ffe3a0' }), 0.22); e.drip = bake([-1, 1].flatMap(x => [-0.4, -0.2, 0, 0.2, 0.4].map((z, i) => [cone(8), '#fff4d6', [x * 0.92, -0.6 - (i % 2) * 0.3, z], [0.13, 1.1 + (i % 2) * 0.7, 0.13], [3.1416, 0, 0]]))); e.add(e.drip); }
        else if (k === 'tray') { slab(this.key === 'sushi' ? TX.pinkwood : TX.tray, M({ color: this.key === 'sushi' ? '#6b2b1d' : '#9aa5b1' }), 0.25); rails(M({ color: this.key === 'sushi' ? '#8f4c2a' : '#b9c3cf' }), 0.17); }
        else if (k === 'mat') slab(TX.mat, M({ color: '#a88d48' }), 0.25);
        else if (k.startsWith('belt')) { slab(this.belts[k], M({ color: '#2f3641' }), 0.5); rails(M({ color: '#9aa5b1' }), 0.16); }
        else if (k === 'sticks') { const w = M({ color: '#d8402f' }), tip = M({ color: '#ffd24d' }); e.pair = [-1, 1].map(q => { const c = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 12, 14), w); c.rotation.x = 1.5708; c.s = q; c.receiveShadow = true; e.add(c); return c; }); e.band = [-1, 1].map(q => { const c = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 12, 1), tip); c.rotation.x = 1.5708; c.s = q; e.add(c); return c; }); }
        else if (k === 'toss') { e.disc = group(...[[cyl(1, 1, 36), D.rim, 0.42, -0.23, 1]].map(([ge, ma, h, y, r]) => { const m = new T.Mesh(ge, ma); m.scale.set(r, h, r); m.position.y = y; m.receiveShadow = true; return m; })); const pz = new T.Mesh(new T.CircleGeometry(0.9, 36), mt(TX.pizza)); pz.rotation.x = -1.571; pz.position.y = 0.01; pz.receiveShadow = true; e.disc.add(pz); e.add(e.disc); e.spin = 1; e.hand = bake(at(glove(1).map(([g, c, p, s, r]) => [g, c, [p[0], -p[1], p[2]], s, r]), 0, -1, 0, 1.5)); e.add(e.hand); }
        else if (k === 'box') slab(TX.card, edge.card, 0.7);
        else if (k === 'stove') slab(TX.stove, edge.dark, 0.8);
        else if (k === 'ice') { slab(TX.ice, edge.ice, 0.6); }
        else if (k === 'knife') { slab(null, M({ color: '#b9c3cf' }), 0.18); e.top.material[2] = M({ color: '#eef3f8', roughness: 0.18, metalness: 0.4 }); e.hd = bake([[rbox(0.3), '#7a3f22', [0, -0.1, 1.2], [1, 0.42, 2.6]], [sph(8, 6), '#e9c14f', [0, 0.12, 0.6], [0.14, 0.05, 0.14]], [sph(8, 6), '#e9c14f', [0, 0.12, 1.8], [0.14, 0.05, 0.14]]]); e.add(e.hd); }
        else if (k === 'baguette') { const geo = new T.CylinderGeometry(1, 1, 1, 20, 14, false); geo.rotateX(1.5708); const u = geo.attributes.uv, p = geo.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) * 0.5 + 0.5, u.getY(i)); geo.uv0 = u.array.slice(); e.top = new T.Mesh(geo, mt(TX.bread)); e.top.round = true; e.top.receiveShadow = true; e.add(e.top); e.caps = [-1, 1].map(s => { const c = new T.Mesh(sph(18, 12), M({ color: '#d08a40' })); c.s = s; e.add(c); return c; }); }
        else if (k === 'disc' || k === 'plate') { e.disc = group(...[[cyl(1, 1, 36), D.discEdge, 0.5, -0.25, 1], [cyl(1, 1, 36), M({ color: D.disc }), 0.05, -0.02, 0.94]].map(([ge, ma, h, y, r]) => { const m = new T.Mesh(ge, ma); m.scale.set(r, h, r); m.position.y = y; m.receiveShadow = true; return m; }), bake(Array.from({ length: 9 }, (_, i) => [sph(8, 5), i % 3 ? D.discSpot : '#fff1d8', [Math.cos(i * 2.4) * (0.2 + i * 0.075), 0, Math.sin(i * 2.4) * (0.2 + i * 0.075)], [0.09, 0.025, 0.09]]))); e.disc.children[2].castShadow = false; e.add(e.disc); }
        else { slab(D.board, edge.wood, 0.55); if (k === 'sway') { e.rope = bake([-1, 1].flatMap(x => [-0.42, 0.42].map(z => [cyl(1, 1, 5), '#f3dfb5', [x, 7, z], [0.06, 14, 0.06]]))); e.rope.castShadow = false; e.add(e.rope); } }
      }
      const L = g.len, W = g.hw * 2;
      if (e.disc) e.disc.scale.set(g.hw, 1, L / 2);
      if (e.pair) { e.pair.forEach(c => { c.scale.set(0.36, L, 0.36); c.position.set(c.s * 0.4, -0.35, 0); }); e.band.forEach(c => { c.scale.set(0.38, 0.8, 0.38); c.position.set(c.s * 0.4, -0.35, L / 2 - 1.2); }); }
      if (e.drip) e.drip.scale.set(g.hw, 1, L);
      if (e.top) { const t = e.top, uv = t.geometry.attributes.uv, a = uv.array, b = t.geometry.uv0, S = 4.6, n = Math.max(1, Math.round(L / S));
        if (t.round) { t.scale.set(g.hw, g.hw * 0.8, L - g.hw); t.position.y = -g.hw * 0.8 + 0.02; for (let i = 0; i < a.length; i += 2) a[i + 1] = b[i + 1] * n; e.caps.forEach(c => { c.scale.set(g.hw, g.hw * 0.8, g.hw); c.position.set(0, t.position.y, c.s * (L - g.hw) / 2); }); }
        else { t.scale.set(W, t.th, L); t.position.y = -t.th / 2; for (let i = 0; i < a.length; i += 2) a[i + 1] = b[i + 1] * n; }
        uv.needsUpdate = true; }
      if (e.rails) { e.rails.forEach(c => { c.scale.set(c.r, L, c.r); c.position.set(c.s * (g.hw + 0.12), -0.16, 0); }); e.ends.forEach(c => { c.scale.set(c.r, W + 0.24, c.r); c.position.set(0, -0.16, c.s * (L / 2)); }); }
      if (e.hd) e.hd.position.z = L / 2 - 0.2; if (e.rope) e.rope.scale.set(g.hw - 0.1, 1, L);
      return e;
    }
    free(e) { this.world.remove(e); const p = e.kind ? (this.segPool[e.kind] || (this.segPool[e.kind] = [])) : (this.objPool[e.type] || (this.objPool[e.type] = [])); if (p.length < 60) p.push(e); }
    burst(n, x, y, z, color, sp = 4, up = 4, size = 0.12) { for (let i = 0; i < n; i++) { const p = this.P[this.pi = (this.pi + 1) % this.P.length], a = Math.random() * 6.28, r = Math.random() * sp; Object.assign(p, { l: 1, d: 1.2 + Math.random(), x, y, z, vx: Math.cos(a) * r, vz: Math.sin(a) * r, vy: up * (0.4 + Math.random() * 0.8), s: size * (0.6 + Math.random()) }); this.parts.setColorAt(this.pi, this.col.set(Array.isArray(color) ? color[i % color.length] : color)); } if (this.parts.instanceColor) this.parts.instanceColor.needsUpdate = true; }

    event(e, m) {
      const o = e[1], z = o ? -(o.z - m.s) : 0, x = m.x, y = m.y;
      switch (e[0]) {
        case 'jump': this.sq = -0.28; this.burst(4, x, y + 0.1, 0.4, '#fff1d8', 2, 2); break;
        case 'land': this.sq = 0.3; this.burst(5, x, y + 0.1, 0.2, '#fff1d8', 3, 2); break;
        case 'boing': this.sq = -0.5; this.burst(10, x, 0.4, 0, ['#fff', '#fbe6bf'], 4, 6); break;
        case 'coin': this.burst(4, o.x, o.y, z, ['#ffe27a', '#fff'], 2.5, 3, 0.08); break;
        case 'heal': this.burst(18, x, y + 1.2, 0, ['#ff6f91', '#ffcf4a', '#fff'], 4, 6); break;
        case 'splash': this.burst(16, x, 0.5, 0, ['#7fd6ff', '#fff'], 5, 5); break;
        case 'grab': this.sq = 0.12; this.burst(e[2] ? 7 : 4, o.x, 1, z, e[2] ? ['#fff', '#ffe27a', '#8dffb0'] : ['#a58d80', '#d8c7ba'], 3, 4, 0.09); break;
        case 'reject': this.shake = 0.15; this.burst(14, x, y + 1, 0, ['#ff6a5a', '#fff1d8'], 5, 5, 0.13); break;
        case 'trouble': this.sq = 0.1; break;
        case 'fixed': this.sq = -0.42; this.burst(18, x, y + 0.9, 0, this.key === 'sushi' ? ['#c9e89a', '#fff'] : ['#bfeeff', '#fff'], 5, 5, 0.12); break;
        case 'served': this.burst(34, x, y + 1.6, 0, ['#ffe27a', '#8dffb0', '#ff9fa5', '#7fd6ff'], 6, 8, 0.14); break;
        case 'drop': this.burst(e[2] * 3, x, y + 0.9, 0, ['#4b3a5e', '#4caf50', '#e9cfae'], 5, 6, 0.15); break;
        case 'block': this.shake = 0.25; this.burst(22, x, y + 0.9, 0, ['#d98a3d', '#f0b765'], 6, 6, 0.17); break;
        case 'boost': this.sq = -0.4; this.burst(16, x, 0.5, 0, ['#93d15c', '#c9ecb4'], 5, 6); break;
        case 'snap': this.burst(16, x, y, 0, ['#fff4d6', '#ffe3a0'], 4, 5, 0.16); break;
        case 'hit': case 'melted': this.shake = 0.5; this.sq = 0.45; this.burst(18, x, y + 0.9, 0, m.wheel === 'roll' ? ['#fffaf0', '#23493c', '#ff8559'] : ['#ffcf4a', '#ffe59a', '#f0ad2b'], 5, 6, 0.17); break;
        case 'big': this.sq = -0.6; this.shake = 0.3; this.burst(34, x, 0.6, 0, this.key === 'sushi' ? ['#f3cf7e', '#fff0c4', '#fff'] : ['#ffb81f', '#ffe27a', '#fff'], 8, 9, 0.2); break;
        case 'small': this.sq = 0.4; this.burst(14, x, 1.4, 0, ['#ffe27a', '#fff'], 5, 5, 0.12); break;
        case 'smash': this.shake = Math.max(this.shake, 0.16); this.burst(12, o.x, 1, z - 0.6, ['#ffe27a', '#fff', '#e2b57f', '#ff8a5c'], 7, 7, 0.15); break;
        case 'close': this.burst(6, (x + m.ox(o)) / 2, y + 1, z, ['#fff', '#8dffb0'], 4, 3, 0.08); break;
        case 'rushed': case 'course': this.burst(26, x, y + 2.4, -3, ['#ffe27a', '#8dffb0', '#ff9fa5', '#7fd6ff'], 7, 7, 0.13); break;
        case 'dead': this.dead = 0.0001; this.dy = m.y; this.shake = 0.7; this.burst(30, x, 1.5, 0, ['#ffcf4a', '#ffe59a', '#ff9fa5'], 6, 8, 0.18); break;
      }
    }

    /* whatever is stuck to, wrapped round or peeling off the wheel */
    dress(m, t) {
      const w = this.w, D = this.D; w.spin.rotation.x = -this.roll; let l = 0, r = 0;
      w.stick.forEach((h, i) => { const k = m.stuck[i]; for (const q in h.v) h.v[q].visible = !!k && q === D.tops[k.t]; if (k) { const n = k.side < 0 ? l++ : r++, a = n * 1.9 + (k.side < 0 ? 0.6 : 0); h.position.set(k.side * (0.55 + (n % 2) * 0.12), Math.cos(a) * 0.52, Math.sin(a) * 0.52); h.rotation.y = k.side * 1.571; } });
      w.shell.visible = m.shield; w.shell.rotation.x = -this.roll; w.wrapped.visible = m.wrap > 0 && (m.wrap > 3 || Math.sin(t * 16) > 0); w.wrapped.rotation.x = t * 3;
      if (w.tail) { const k = m.melt; w.tail.visible = k > 0.06; w.tail.scale.set(1, 1, 0.3 + k * 1.1); w.flap.forEach((j, i) => { j.rotation.x = (i ? 0 : -0.35) + Math.sin(t * 13 - i * 0.9) * 0.2; }); }
      /* one look per state: orange drips = melting, blue drips = slippery, pale glow = being fixed */
      if (m.wheel === 'cheese' && m.melt > 0.25 && !m.cold && Math.random() < 0.25 + m.melt * 0.3) this.burst(1, m.x + (Math.random() - 0.5) * 0.9, m.y + 0.5, 0.5, '#ffae2b', 0.5, 0.4, 0.17);
      if (m.slip > 0 && Math.random() < 0.5) this.burst(1, m.x + (Math.random() - 0.5) * 0.9, m.y + 0.7, 0.5, ['#7fd6ff', '#d6f4ff'], 1.6, 1.4, 0.11);
      if (m.cold && this.key === 'pizza' && m.melt > 0.02 && Math.random() < 0.6) this.burst(1, m.x + (Math.random() - 0.5) * 1.1, m.y + 1.2, 0.3, '#fff', 0.8, 1, 0.09);
      if (m.boost > 0 && Math.random() < 0.8) this.burst(1, m.x + (Math.random() - 0.5) * 0.7, m.y + 0.5, 0.7, ['#93d15c', '#c9ecb4'], 1, 1.4, 0.16);
      if (m.slow > 0 && Math.random() < 0.2) this.burst(1, m.x + (Math.random() - 0.5) * 6, 1 + Math.random() * 3, -Math.random() * 12, '#ffc0d0', 0.6, 1, 0.09);
    }

    draw(m, dt, title) {
      this.time = (this.time + dt) % 6283.18; const t = this.time, w = this.world, s = m.s;
      for (const g of m.gone) { const e = this.live.get(g.id); if (e) { this.free(e); this.live.delete(g.id); } } m.gone.length = 0;
      for (const g of m.segs) { let e = this.live.get(g.id); if (!e) { e = this.seg(g); this.live.set(g.id, e); w.add(e); } const h = g.bob || g.load ? m.gh(g) : 0; e.position.set(g.x, g.snap ? e.position.y - dt * 9 : h, -(g.z0 + g.len / 2 - s)); e.rotation.z = g.tilt ? g.a : 0; if (e.spin) e.disc.rotation.y = 0, e.hand.position.y = 0; }
      for (const k in this.belts) { const b = this.belts[k].offset; if (k === 'beltf') b.y = (-t * 1.4) % 1; else if (k === 'beltb') b.y = (t * 1.4) % 1; else b.x = ((k === 'beltl' ? 1 : -1) * t * 0.8) % 1; }
      for (const o of m.objs) {
        let e = this.live.get(o.id); if (o.hit && 'coin top ball pin wave wasabi'.includes(o.type)) { if (e) e.visible = false; continue; }
        if (o.smash) { if (!e) continue; const q = m.t - o.smash, sd = o.x >= m.x ? 1 : -1; e.visible = q < 0.9; e.position.set(o.x + sd * q * 9, q * 10 - q * q * 13, -(o.z - s) - q * (m.speed + 9)); e.rotation.set(-q * 9, q * 5, -sd * q * 7); continue; }
        if (!e) { const ty = o.type === 'top' ? 'top_' + this.D.tops[o.t] : this.key === 'sushi' && (o.type === 'pend' || o.type === 'pool' || o.type === 'stack') ? o.type + 'S' : o.type, p = this.objPool[ty]; e = p && p.pop() || OBJ[ty](); e.type = ty; e.visible = true; e.rotation.set(0, 0, 0); e.scale.setScalar(1); this.live.set(o.id, e); w.add(e); }
        e.visible = true; e.position.set(m.ox(o), 0, -(o.z - s));
        switch (o.type) {
          case 'coin': e.position.y = o.y + Math.sin(t * 3 + o.z) * 0.07; e.rotation.y = t * 2.6 + o.z * 0.3; break;
          case 'top': e.position.y = 1.05 + Math.sin(t * 4 + o.z) * 0.12; e.rotation.z = Math.sin(t * 3 + o.z) * 0.2; { const q = m.order, nd = q && q.easy && m.counts()[o.t] < q.need[o.t]; e.children[1].visible = !!nd; if (nd) { e.children[1].material.color.set('#8dffb0'); e.children[1].scale.setScalar(1.05 + Math.sin(t * 7) * 0.09); } } break;
          case 'serve': { const st = o.rang ? (o.no ? 'bad' : 'right') : o.z - s < m.speed * 3.2 ? m.status : '', c = st === 'right' ? '#2fd16a' : st === 'bad' ? '#ff4a3a' : '#fff1d8', p = 0.5 + 0.5 * Math.sin(t * 5); e.pad.material.color.set(c); e.gate.material.color.set(c); e.pad.material.opacity = st ? 0.62 + p * 0.14 : 0.32; e.gate.material.opacity = st ? 0.26 + p * 0.1 : 0.1; e.pad.scale.x = e.gate.scale.x = o.r / 1.2; e.bell.rotation.z = st === 'right' ? Math.sin(t * 12) * 0.22 : 0; e.bell.scale.setScalar(st === 'right' ? 1.15 + p * 0.12 : 1); break; }
          case 'pin': e.b.rotation.x = -(s - o.z) * 1.4 + t * 6; break;
          case 'cleave': { const k = m.down(o); e.fk.position.y = (1 - k) * 4.2; e.sh.material.opacity = k > 0.9 ? 0.15 : 0.3 + 0.3 * Math.sin(t * 14); break; }
          case 'pinch': { const k = m.open(o); e.l.position.x = -k; e.rr.position.x = k; e.gl.scale.x = k * 2 - 0.3; break; }
          case 'wave': e.position.y = Math.sin(t * 7) * 0.06; e.scale.y = 1 + Math.sin(t * 9) * 0.08; break;
          case 'puffer': { const k = m.puff(o); e.b.scale.setScalar(k); e.b.position.y = k * 0.98; e.b.rotation.z = Math.sin(t * 3) * 0.08; break; }
          case 'wasabi': e.scale.y = 1 + Math.sin(t * 6) * 0.1; break;
          case 'pend': e.sw.rotation.z = -(m.ox(o) - o.x) * 0.09; break;
          case 'flame': e.f.forEach((f, i) => { const k = 0.9 + Math.sin(t * 13 + i * 2.1) * 0.2; f.scale.set(1.15, k * 1.25, 1.15); }); break;
          case 'chill': for (const h of e.children) h.b.rotation.x = t * 16; if (Math.random() < dt * 9 && Math.abs(o.z - s) < 30) this.burst(1, o.x + (Math.random() - 0.5) * 5, 2 + Math.random(), e.position.z + (Math.random() - 0.5) * 8, '#fff', 1.5, 0, 0.1); break;
          case 'water': { const k = m.down(o); e.st.visible = k > 0.02; const h = 5.8 * k; e.st.scale.set(1 + Math.sin(t * 20) * 0.06, Math.max(0.01, h), 1); e.st.position.y = 5.8 - h / 2; const q = 0.35 + 0.6 * k; e.pd.scale.set(q, 1, q); break; }
          case 'dough': e.scale.y = o.sq && m.t - o.sq < 0.8 ? 1 + Math.sin((m.t - o.sq) * 26) * 0.5 * (1 - (m.t - o.sq) / 0.8) : 1 + Math.sin(t * 4) * 0.08; break;
          case 'fork': { const k = m.down(o); e.fk.position.y = (1 - k) * 4.6 - 0.12; e.sh.material.opacity = k > 0.9 ? 0.25 : 0.45 + 0.4 * Math.sin(t * 14); break; }
          case 'ball': e.b.rotation.x = -(s - o.z) * 1.3 + t * 5; break;
          case 'cutter': e.wh.rotation.z = -(m.ox(o) - o.x) * 1.05; break;
          case 'pool': e.b.forEach((k, i) => { const u = (t * 0.9 + i * 0.37) % 1; k.scale.setScalar(0.35 + u * 0.75); k.position.y = 0.02 + u * 0.12; }); break;
          case 'stack': e.scale.y = 1 + Math.sin(t * 7 + o.z) * 0.03; break;
          case 'trap': if (o.hit) e.rotation.x = Math.sin(t * 30) * 0.06; break;
        }
      }
      /* the crew: one chef roughly every 30 metres, on alternating sides, each with a scene we haven't used lately */
      this.rk = lerp(this.rk, title ? 0 : m.rushK, 1 - Math.exp(-6 * dt)); this.chefs.forEach((c, i) => { c.ph += dt * this.rk * 1.3; const Q = 31, b = Math.floor((s - 12) / Q), sl = b + ((i - b) % 4 + 4) % 4; if (c.slot !== sl) { c.slot = sl; let a, q, key, n = 0; do { a = (Math.random() * 8) | 0; q = (Math.random() * 6) | 0; key = a * 6 + q; } while (this.recent.includes(key) && ++n < 40); this.recent.push(key); if (this.recent.length > 24) this.recent.shift(); c.action = ACTIONS[a]; for (const k in c.held) c.held[k].visible = k === c.action; c.st.forEach((k, j) => k.visible = j === q); const sd = sl % 2 ? 1 : -1; c.position.x = sd * 9.6; c.by = -5.2; c.rotation.y = -sd * 0.62; c.scale.setScalar(1.75); } c.position.z = -(sl * Q + 14 - s); c.visible = !title && c.position.z > -118; if (c.visible) act(c, t + c.ph); });
      /* scenery slots are a function of distance, so there is always more and never a pile-up */
      const G = 7.5, N = this.props.length / 2, back = title ? 40 : 10;
      this.props.forEach((p, i) => { const side = i % 2 ? 1 : -1, j = i >> 1, base = Math.floor((s - back) / G), slot = base + ((j - base) % N + N) % N; if (p.slot !== slot) { p.slot = slot; const h = Math.abs(Math.sin(slot * 12.9898 + side * 4.7) * 43758.5453) % 1, n = p.v.length, w2 = (((slot * 3 + (side > 0 ? 2 : 0)) % n) + n) % n; p.v.forEach((k, a) => k.visible = a === w2); p.position.x = side * (7.4 + h * 4.6); p.position.y = -7; p.rotation.y = -side * (0.25 + h * 0.3); p.b = 1.25 + h * 0.75; p.scale.setScalar(p.b); } p.position.z = -(slot * G - s); p.visible = !this.chefs.some(c => c.visible && c.position.x * side > 0 && Math.abs(c.position.z - p.position.z) < 8.5); p.scale.y = p.b * (1 + Math.sin(t * 5.2 + slot) * 0.035); });
      this.strings.forEach((g, i) => { const Q = 26, b = Math.floor((s - 8) / Q), sl = b + ((i - b) % 5 + 5) % 5; g.position.z = -(sl * Q - s); g.visible = title || g.position.z < -15; g.rotation.x = Math.sin(t * 1.4 + i) * 0.06; });
      this.floorT.offset.y = (s / 10) % 1;

      /* light drifts from lunch to sunset to evening and round again, just under every three minutes */
      const c = (m.t / 42) % 4, a = this.D.sky[c | 0], b = this.D.sky[((c | 0) + 1) % 4], k = GL.clamp(((c % 1) - 0.5) * 2, 0, 1);
      this.scene.fog.color.set(a[1]).lerp(this.col.set(b[1]), k); this.hemi.color.set(a[2]).lerp(this.col.set(b[2]), k).lerp(this.white, 0.5); this.sky.uniforms.a.value.set(a[0]).lerp(this.col.set(b[0]), k); this.sky.uniforms.b.value.copy(this.scene.fog.color); this.hemi.intensity = lerp(a[3], b[3], k) * 1.15; { const hot = this.key === 'sushi' ? ['#6a1f6e', '#ff7f9a'] : ['#b3261a', '#ff9458'], q = this.rk * 0.7; this.sky.uniforms.a.value.lerp(this.col.set(hot[0]), q); this.sky.uniforms.b.value.lerp(this.col.set(hot[1]), q); this.scene.fog.color.lerp(this.col, q); } this.sun.color.copy(this.hemi.color); this.sun.intensity = lerp(a[3], b[3], k) * 1.05;
      const cv = title ? 0 : Math.sin(s / 210) * 0.0016 + Math.sin(s / 77) * 0.0006; bend.value.set(cv, -0.0011, 0); this.far.position.y = 21; this.sun.position.z = title ? -14 : 8;

      /* hero */
      const H = this.hero, air = !m.ground, bub = m.mode === 'bubble'; this.sq = lerp(this.sq, 0, 1 - Math.exp(-9 * dt)); this.lean = lerp(this.lean, clamp(-m.vx * 0.055 - m.wob * 0.14, -0.6, 0.6), 1 - Math.exp(-12 * dt));
      H.position.set(m.x, m.y, 0); H.visible = m.mode === 'dead' || m.inv <= 0 || Math.sin(m.t * 32) > -0.35;
      const left = m.bigEnd ? (m.bigEnd - s) / m.speed : 9, B = 1 + 0.95 * m.big * m.big * (3 - 2 * m.big) * (left < 1 ? 0.9 + 0.1 * Math.cos(t * 22) : 1);
      this.roll = (this.roll + (m.mode === 'dead' ? 0 : m.speed) * dt / 0.8 / B * (bub ? 0.3 : 1)) % 6.2832; const vi = m.big > 0.3 ? 2 : clamp(m.lives - 1, 0, 2); this.w.v.forEach((v, i) => { v.visible = i === vi; v.rotation.x = -this.roll; }); this.dress(m, t);
      const me = m.wheel === 'roll' ? m.melt * 0.45 : m.melt, sy = 1 - me * 0.34 - this.sq * 0.35, sx = 1 + me * 0.42 + this.sq * 0.2; this.w.scale.set(sx * B, sy * B, (sx > 1 ? 1 + me * 0.2 : 1) * B); this.w.position.y = 0.8 * sy * B; H.rotation.z = this.lean;
      for (const q of this.w.mats) { const wet = m.slip > 0.05 && me < 0.2; q.emissive.set(m.big > 0.1 ? '#ffae00' : m.cold ? (this.key === 'sushi' ? '#8a7a30' : '#3aa0d8') : wet ? '#2f7fd0' : this.w.tint); q.emissiveIntensity = m.big > 0.1 ? m.big * (0.2 + 0.08 * Math.sin(t * 9)) : m.cold ? 0.5 : wet ? m.slip * 0.12 : me * (this.w.kind === 'roll' ? 0.9 : 0.7); q.roughness = wet ? 0.12 : 0.5; }
      if (m.hot && Math.random() < dt * 26) this.burst(1, m.x + (Math.random() - 0.5), 0.5, 0.4, ['#ffcf4a', '#ffb02e'], 1, 1, 0.16);
      if (m.big > 0.5 && Math.random() < dt * 40) this.burst(1, m.x + (Math.random() - 0.5) * 1.8, m.y + Math.random() * 2, 0.9, ['#ffe27a', '#ffb81f', '#fff'], 1.6, 2, 0.15);
      const o = this.m, top = 1.6 * sy * B + 0.04, r = t * 15; o.position.y = top + (air ? 0.08 : Math.abs(Math.sin(r)) * 0.07); o.scale.setScalar(1.08); o.rotation.z = -this.lean * 1.5; o.rotation.x = air ? 0.12 : -0.1;
      o.fl.position.set(-0.2, 0.05 + (air ? 0 : Math.max(0, Math.sin(r)) * 0.17), air ? -0.12 : Math.cos(r) * 0.2); o.fr.position.set(0.2, 0.05 + (air ? 0 : Math.max(0, -Math.sin(r)) * 0.17), air ? 0.12 : -Math.cos(r) * 0.2);
      const flap = air ? 2.3 + Math.sin(t * 26) * 0.4 : 0.9 + Math.abs(this.lean) * 2.2; o.hl.rotation.z = -flap - this.lean; o.hr.rotation.z = flap - this.lean; o.hl.rotation.x = Math.sin(r) * 0.35; o.hr.rotation.x = -Math.sin(r) * 0.35;
      o.head.rotation.z = Math.sin(r * 0.5) * 0.05 + this.lean * 0.5; o.head.rotation.y = title ? Math.sin(t * 0.7) * 0.25 : -m.vx * 0.04; o.head.position.y = 0.72 - this.sq * 0.12;
      o.tail.rotation.x = -0.5; o.tj.forEach((j, i) => { j.rotation.y = Math.sin(t * 6 - i * 0.7) * 0.24; j.rotation.x = -0.2; });
      /* losing is meant to be funny: the wheel goes flat, the mouse goes up, and it lands sitting down */
      if (m.mode === 'dead') {
        this.dead += dt; const q = this.dead, fell = this.dy < -1, u = Math.min(1, q / 0.85), pop = fell ? 13 * q - 5 * q * q : Math.max(0, 11 * q - 13 * q * q);
        if (fell) H.position.y = 0; const flat = lerp(1, 0.16, clamp(q * 7, 0, 1)); this.w.scale.set(1.5, flat, 1.45); this.w.position.y = fell ? -4 : 0.8 * flat; this.w.visible = !fell; H.rotation.z = 0; o.position.y = (fell ? -3.4 : 0.3) + pop; o.rotation.set(fell || u < 1 ? -q * 9 : -0.1, u < 1 ? q * 5 : 3.1416, 0); o.hl.rotation.z = -2.4 - Math.sin(t * 30) * 0.5; o.hr.rotation.z = 2.4 + Math.sin(t * 30) * 0.5;
        if (!fell && u >= 1) { o.hl.rotation.z = -0.5; o.hr.rotation.z = 0.5; o.head.rotation.z = Math.sin(t * 5) * 0.2; if (Math.random() < dt * 9) this.burst(1, m.x + Math.cos(t * 7) * 0.7, o.position.y + 2, Math.sin(t * 7) * 0.5, '#ffe27a', 0.3, 1, 0.13); }
      } else { this.dead = 0; this.w.visible = true; }
      this.bubble.visible = bub && !m.swing; this.cord.visible = bub && m.swing; this.cord.position.set(m.x, m.y + 3.4, 0); this.cord.rotation.z = Math.sin(t * 4) * 0.12; this.bubble.position.set(m.x, m.y + 1.4, 0); this.bubble.scale.setScalar(1.95 + Math.sin(t * 5) * 0.07);

      for (let i = 0; i < this.P.length; i++) { const p = this.P[i]; if (p.l > 0) { p.l -= dt * p.d; p.vy -= 13 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += (p.vz + m.speed * 0.45) * dt; } this.dm.position.set(p.x || 0, p.y || -50, p.z || 0); this.dm.scale.setScalar(p.l > 0 ? p.s * Math.min(1, p.l * 2) : 0.0001); this.dm.updateMatrix(); this.parts.setMatrixAt(i, this.dm.matrix); } this.parts.instanceMatrix.needsUpdate = true;

      /* camera */
      const C = this.cam; this.shake = Math.max(0, this.shake - dt); this.wt = title ? 1 : lerp(this.wt, 0, 1 - Math.exp(-3.2 * dt)); const W = this.wt, port = C.aspect < 1; this.camX = lerp(this.camX, m.x * 0.72, 1 - Math.exp(-8 * dt)); const sh = this.shake * 0.5;
      const gx = this.camX + Math.sin(t * 61) * sh, bg = title ? 0 : B - 1, gy = (port ? 8.6 : 6.6) + bg * 1.7 + m.y * 0.25 * (m.y > 0 ? 1 : 0) + Math.sin(t * 73) * sh, gz = (port ? 9.6 : 9) + bg * 2, sp = Math.sin(t * 0.35) * 0.5;
      C.position.set(lerp(gx, m.x + (port ? 2.9 : 3.8) + sp, W), lerp(gy, (port ? 3.1 : 2.6) + m.y * 0.9, W), lerp(gz, port ? -8 : -5.4, W));
      C.lookAt(lerp(this.camX * 0.9, m.x + (port ? 0 : 0.7), W), lerp(port ? 0.6 : 0.9, (port ? 0.95 : 1.4) + m.y * 0.9, W), lerp(-9.5, 0, W));
      this.kick = lerp(this.kick || 0, title ? 0 : this.rk * 5 + bg * 3 + (m.boost > 0 ? 5 : 0), 1 - Math.exp(-5 * dt)); const fv = (port ? 64 : 50) + this.kick; if (Math.abs(fv - C.fov) > 0.02) { C.fov = fv; C.updateProjectionMatrix(); }
      this.R.render(this.scene, C);
    }
  }
  window.View = View; window.MAPS = MAPS; window.TOP_NAMES = Object.keys(TOPS);
})();
