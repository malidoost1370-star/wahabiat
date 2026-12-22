/* ============================================================
   بازی سه‌بعدی «گفت‌وگو در آسمان»
   بازیکن خلبان است: برخاستن، پرواز از میان دروازه‌ها، گفت‌وگوی هم‌زمان
   با ربایند، و فرود دستی روی باند.
   متن‌ها در game-data.js هستند.
   ============================================================ */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  if (typeof THREE === 'undefined') { $('nogl').hidden = false; return; }

  // ---------- ثابت‌ها ----------
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, G = 9.81;
  const FT = 3.28084, KT = 1.94384, FPM = 196.85;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const fa = n => Math.round(n).toLocaleString('fa-IR');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const wrapPI = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  if (isTouch) document.body.classList.add('touch');

  const RWY = { half: 1500, w: 28, touch: 1100, glide: 3.8 };
  const GEAR_OFF = 3.8, BELLY_OFF = 2.2;

  // ---------- رندر ----------
  const canvas = $('gl');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true });
  } catch (e) { $('nogl').hidden = false; return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 1.75));
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  const HORIZON = 0xe3a272;
  scene.fog = new THREE.Fog(HORIZON, 5000, 70000);
  const camera = new THREE.PerspectiveCamera(66, 1, 0.2, 160000);
  const hud2d = $('hud2d'), hctx = hud2d.getContext('2d');
  function resize() {
    const w = window.innerWidth, h = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    hud2d.width = w * dpr; hud2d.height = h * dpr; hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize); resize();

  const L = c => new THREE.MeshLambertMaterial({ color: c });
  const B = c => new THREE.MeshBasicMaterial({ color: c });
  function box(w, h, d, mat, x, y, z, parent) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (parent) parent.add(m);
    return m;
  }

  // ---------- نویز و ارتفاع زمین ----------
  function hash(ix, iz) {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, z) {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, z, oct) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); n += a; f *= 2; a *= 0.5; } return s / n; }
  const CEN = { x: -2800, z: 2600 };
  const DEP = { x: 0, z: 33000 };            // فرودگاه مبدأ (محل برخاستن)؛ فرودگاه مقصد در مبدأ مختصات است
  function terrainH(x, z) {
    const dA = Math.hypot(x, z), dD = Math.hypot(x - DEP.x, z - DEP.z), dF = Math.min(dA, dD), dC = Math.hypot(x - CEN.x, z - CEN.z);
    let h = 0;
    const mt = smooth(15000, 28000, dC) * smooth(4500, 10000, Math.abs(x));
    if (mt > 0) {
      const n = fbm(x / 9000 + 10, z / 9000 + 5, 5), r = 1 - Math.abs(fbm(x / 5200, z / 5200, 4) * 2 - 1);
      h += mt * (Math.pow(n, 1.7) * 3000 + r * r * 1000);
    }
    const am = smooth(2800, 7000, dF);
    h += (fbm(x / 2600 + 3, z / 2600 + 7, 4) - 0.5) * 90 * am;
    const lake = fbm(x / 3600 + 20, z / 3600 - 9, 3);
    const lakeMask = smooth(2400, 4200, Math.abs(x)) * smooth(2800, 7000, dF);
    h -= smooth(0.40, 0.30, lake) * 75 * lakeMask;
    return h;
  }

  // ---------- آسمان ----------
  const SKY_R = 100000;
  const sky = (function () {
    const geo = new THREE.SphereGeometry(SKY_R, 28, 18);
    const pos = geo.attributes.position, col = [];
    const top = new THREE.Color(0x0f1d44), mid = new THREE.Color(0x6a5f93);
    const hor = new THREE.Color(0xf4ae70), below = new THREE.Color(0x3a2d28);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / SKY_R, c = new THREE.Color();
      if (y >= 0) { const t = Math.pow(y, 0.45); c.copy(hor).lerp(mid, clamp(t * 2, 0, 1)).lerp(top, clamp(t * 2 - 1, 0, 1)); }
      else c.copy(hor).lerp(below, clamp(-y * 5, 0, 1));
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    m.renderOrder = -3; scene.add(m);
    // ستاره‌ها
    const sp = [];
    for (let i = 0; i < 450; i++) { const a = Math.random() * 6.283, e = Math.random() * 1.2 + 0.25, r = SKY_R * 0.95; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7, depthWrite: false }));
    stars.renderOrder = -2; m.add(stars);
    return m;
  })();
  const SUN_DIR = V3(0.35, 0.075, -1).normalize();
  const sun = (function () {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,248,225,1)'); g.addColorStop(0.1, 'rgba(255,222,160,.95)');
    g.addColorStop(0.35, 'rgba(255,165,95,.3)'); g.addColorStop(1, 'rgba(255,140,80,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true }));
    s.scale.set(30000, 30000, 1); s.renderOrder = -1; scene.add(s); return s;
  })();
  scene.add(new THREE.HemisphereLight(0xffd7ae, 0x45392c, 1.0));
  const dirLight = new THREE.DirectionalLight(0xffc48a, 1.0);
  dirLight.position.copy(SUN_DIR).multiplyScalar(1000); scene.add(dirLight);

  // ---------- زمین، آب ----------
  const TSIZE = 78000, TSEG = 300;
  (function () {
    const geo = new THREE.PlaneGeometry(TSIZE, TSIZE, TSEG, TSEG); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, n = pos.count, Hh = new Float32Array(n);
    for (let i = 0; i < n; i++) { const h = terrainH(pos.getX(i), pos.getZ(i)); Hh[i] = h; pos.setY(i, h); }
    const cell = TSIZE / TSEG, col = new Float32Array(n * 3), stride = TSEG + 1;
    const grassA = new THREE.Color(0x56703a), grassB = new THREE.Color(0x3c5a2c), dry = new THREE.Color(0x8a7a4a),
      earth = new THREE.Color(0x6b5a3e), rock = new THREE.Color(0x77736d), snow = new THREE.Color(0xf1ece4), bed = new THREE.Color(0x2b3a3a);
    const tmp = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = Hh[i];
      const r = i % stride, q = (i / stride) | 0;
      const hx = Hh[clamp(r + 1, 0, TSEG) + q * stride] - Hh[clamp(r - 1, 0, TSEG) + q * stride];
      const hz = Hh[r + clamp(q + 1, 0, TSEG) * stride] - Hh[r + clamp(q - 1, 0, TSEG) * stride];
      const slope = Math.hypot(hx, hz) / (2 * cell);
      const patch = Math.floor(vnoise(x / 1100 + 4, z / 1100 + 9) * 5) / 5;
      tmp.copy(grassA).lerp(grassB, fbm(x / 420, z / 420, 3)).lerp(dry, patch * 0.55);
      if (h < 2) tmp.lerp(bed, smooth(2, -40, h));
      tmp.lerp(earth, smooth(500, 1300, h) * 0.8);
      tmp.lerp(rock, clamp(smooth(0.3, 0.8, slope) + smooth(1300, 2000, h), 0, 1));
      tmp.lerp(snow, smooth(2100, 2500, h) * (1 - smooth(0.9, 1.4, slope)));
      const v = 0.88 + fbm(x / 90, z / 90, 2) * 0.24;
      col[i * 3] = tmp.r * v; col[i * 3 + 1] = tmp.g * v; col[i * 3 + 2] = tmp.b * v;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    // بافت جزئیات
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const id = x.createImageData(128, 128);
    for (let i = 0; i < 128 * 128; i++) { const v = 190 + Math.random() * 65; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
    x.putImageData(id, 0, 0);
    const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(TSIZE / 90, TSIZE / 90); tex.anisotropy = 4;
    scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: tex })));
    const water = new THREE.Mesh(new THREE.PlaneGeometry(TSIZE, TSIZE), new THREE.MeshPhongMaterial({ color: 0x28506e, specular: 0xffc890, shininess: 110, transparent: true, opacity: 0.88 }));
    water.rotation.x = -Math.PI / 2; water.position.y = -6; scene.add(water);
  })();

  // ---------- درخت‌ها و شهرها ----------
  (function () {
    const N = isTouch ? 5500 : 9000;
    const trees = new THREE.InstancedMesh(new THREE.ConeGeometry(5, 18, 5), L(0x2c4426), N);
    const d = new THREE.Object3D(); let k = 0, tries = 0;
    while (k < N && tries < N * 8) {
      tries++;
      const x = (Math.random() * 2 - 1) * 9500, z = -2500 + Math.random() * 38500;
      if (Math.abs(x) < 170 && ((z > -1900 && z < 12500) || (z > DEP.z - 2000 && z < DEP.z + 2000))) continue;
      if (Math.hypot(x - 200, z) < 700 && Math.abs(z) < 2000) continue;
      if (fbm(x / 1400 + 50, z / 1400, 3) < 0.5) continue;
      const h = terrainH(x, z); if (h < 4 || h > 700) continue;
      const s = 0.8 + Math.random() * 1.4;
      d.position.set(x, h + 9 * s, z); d.scale.set(s, s, s); d.rotation.y = Math.random() * 3; d.updateMatrix(); trees.setMatrixAt(k++, d.matrix);
    }
    trees.count = k; scene.add(trees);
    const TOWNS = [[-3200, 6800], [-6800, -1800], [2600, -4300], [-5200, 11800], [-2600, 20500], [3200, 25800], [-3800, 16500]];
    const NB = TOWNS.length * 160, bl = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), NB);
    let b = 0; const cc = new THREE.Color();
    for (const t of TOWNS) for (let i = 0; i < 160; i++) {
      const a = Math.random() * 6.283, r = Math.pow(Math.random(), 0.7) * 560;
      const x = t[0] + Math.cos(a) * r, z = t[1] + Math.sin(a) * r, h = terrainH(x, z);
      if (h < 2) { bl.setMatrixAt(b, new THREE.Matrix4().makeScale(0, 0, 0)); b++; continue; }
      const w = 14 + Math.random() * 26, hh = 8 + Math.random() * (r < 220 ? 46 : 18);
      d.position.set(x, h + hh / 2, z); d.scale.set(w, hh, w * (0.8 + Math.random() * 0.6)); d.rotation.y = Math.random() * 1.5; d.updateMatrix();
      bl.setMatrixAt(b, d.matrix); const g = 0.45 + Math.random() * 0.4; cc.setRGB(g, g * 0.95, g * 0.9); bl.setColorAt(b, cc); b++;
    }
    scene.add(bl);
  })();

  // ---------- ابرها (اسپرایت نرم) ----------
  const ROUTE = [
    { x: 0, y: 850, z: 29500 }, { x: 1000, y: 950, z: 26500 }, { x: 1500, y: 1000, z: 23500 }, { x: 800, y: 1000, z: 20500 },
    { x: -300, y: 950, z: 17500 }, { x: -700, y: 850, z: 14500 }, { x: -200, y: 690, z: 11300 }
  ];
  (function () {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    for (let i = 0; i < 26; i++) {
      const px = 30 + Math.random() * 68, py = 34 + Math.random() * 60, r = 18 + Math.random() * 26;
      const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    function cloud(cx, cy, cz, sc, tint) {
      const n = 7 + ((Math.random() * 5) | 0);
      for (let k = 0; k < n; k++) {
        const m = new THREE.SpriteMaterial({ map: tex, color: tint, transparent: true, opacity: 0.6 + Math.random() * 0.3, depthWrite: false });
        const s = new THREE.Sprite(m); const w = (500 + Math.random() * 700) * sc;
        s.scale.set(w, w * 0.6, 1);
        s.position.set(cx + (Math.random() - 0.5) * 900 * sc, cy + (Math.random() - 0.5) * 160 * sc, cz + (Math.random() - 0.5) * 900 * sc);
        scene.add(s);
      }
    }
    for (let i = 0; i < 52; i++) { cloud((Math.random() * 2 - 1) * 12000, 1700 + Math.random() * 1600, -3000 + Math.random() * 40000, 1.2, 0xffe2c6); }
    for (let i = 0; i < 22; i++) {
      const p = ROUTE[(Math.random() * ROUTE.length) | 0], a = Math.random() * 6.283, d = 1100 + Math.random() * 1900;
      cloud(p.x + Math.cos(a) * d, 450 + Math.random() * 900, p.z + Math.sin(a) * d, 0.7, 0xffd9bd);
    }
  })();

  // ---------- فرودگاه ----------
  const papi = [], flashers = [];
  let beacon;
  const airG = new THREE.Group(); scene.add(airG);
  (function () {
    // بافت باند
    const cw = 256, ch = 2048, c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d');
    const px = 256 / 60, pz = 2048 / 3000, rowOf = z => (z + 1500) * pz;
    x.fillStyle = '#5a5c64'; x.fillRect(0, 0, cw, ch);
    for (let i = 0; i < 9000; i++) { const g = 70 + Math.random() * 40; x.fillStyle = 'rgba(' + g + ',' + g + ',' + (g + 6) + ',.35)'; x.fillRect(Math.random() * cw, Math.random() * ch, 2, 2); }
    x.fillStyle = 'rgba(25,25,28,.28)'; for (const zz of [1150, 900, -1150, -900]) { x.fillRect(cw / 2 - 40, rowOf(zz) - 30, 22, 90); x.fillRect(cw / 2 + 18, rowOf(zz) - 30, 22, 90); }
    x.fillStyle = '#f2f2ee';
    x.fillRect(2, 0, 3, ch); x.fillRect(cw - 5, 0, 3, ch);
    for (let z = -1400; z < 1400; z += 60) x.fillRect(cw / 2 - 2, rowOf(z), 4, 30 * pz);
    for (const end of [1, -1]) {
      for (let i = 0; i < 8; i++) { const bx = (6 + i * 3.1 + (i > 3 ? 4 : 0)) * px; x.fillRect(bx, end > 0 ? rowOf(1470) - 26 * pz : rowOf(-1470), 2 * px, 26 * pz); x.fillRect(cw - bx - 2 * px, end > 0 ? rowOf(1470) - 26 * pz : rowOf(-1470), 2 * px, 26 * pz); }
    }
    for (const zz of [1200, 900, 600, 300, -300, -600, -900, -1200]) {
      const L1 = zz === 1200 || zz === -1200 ? 45 : 22; for (const s of [-1, 1]) { x.fillRect(cw / 2 + s * 10 * px - 2 * px, rowOf(zz) - L1 / 2 * pz, 4 * px, L1 * pz); }
    }
    x.font = 'bold 74px sans-serif'; x.textAlign = 'center'; x.fillStyle = '#f2f2ee';
    x.fillText('36', cw / 2, rowOf(1330));
    x.save(); x.translate(cw / 2, rowOf(-1330)); x.rotate(Math.PI); x.fillText('18', 0, 0); x.restore();
    const tex = new THREE.CanvasTexture(c); tex.anisotropy = 8;
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(60, 3000), new THREE.MeshLambertMaterial({ map: tex, emissive: 0x2a2a2e }));
    rw.rotation.x = -Math.PI / 2; rw.position.y = 0.06; airG.add(rw);
    box(120, 0.2, 520, L(0x4a4b52), 150, 0.02, -150, airG);
    // چراغ‌ها
    const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 1.6, 2.2), B(0xffe6a0), 2 * 61);
    const d = new THREE.Object3D(); let n = 0;
    for (let i = 0; i <= 60; i++) for (const s of [-1, 1]) { d.position.set(s * 31.5, 0.8, -RWY.half + i * 50); d.updateMatrix(); lights.setMatrixAt(n++, d.matrix); }
    airG.add(lights);
    for (let i = -6; i <= 6; i++) { box(2.0, 1.2, 2.0, B(0x40ff70), i * 5, 0.8, RWY.half + 2, airG); box(2.0, 1.2, 2.0, B(0xff3030), i * 5, 0.8, -RWY.half - 2, airG); }
    for (let i = 0; i < 24; i++) { const m = box(4, 4, 4, B(0xffffff), 0, 2.4, RWY.half + 30 + i * 32, airG); flashers.push(m); box(16, 1.2, 1.2, B(0xffe6a0), 0, 1.2, RWY.half + 30 + i * 32, airG); }
    for (let i = 0; i < 4; i++) papi.push(box(4, 2.2, 4, B(0xffffff), -44 - i * 11, 1.3, RWY.touch + 80, scene));
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(4, 5.2, 40, 12), L(0xb7b3aa)); tw.position.set(190, 20, 260); airG.add(tw);
    box(15, 6, 15, B(0x9fd0e8), 190, 43, 260, airG); box(17, 1.2, 17, L(0x444444), 190, 46.5, 260, airG);
    beacon = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 8), B(0xff4030)); beacon.position.set(190, 48.5, 260); airG.add(beacon);
    box(70, 16, 300, L(0x8a8c92), 240, 8, -150, airG); box(71, 1.6, 298, B(0xffd890), 240, 6, -150, airG);
    for (let i = 0; i < 4; i++) box(36, 14, 50, L(0x7a7d84), 140, 7, -520 - i * 70, airG);
  })();
  // فرودگاه مبدأ: کپی همان فرودگاه در ۳۳ کیلومتری جنوب (بدون چراغ‌های چشمک‌زن و PAPI)
  (function () {
    const dep = airG.clone(true); dep.position.set(DEP.x, 0, DEP.z); scene.add(dep);
    const rm = [];
    dep.children.forEach(ch => {
      const p = ch.position;
      if (Math.abs(p.x) < 1 && p.z > RWY.half + 25 && p.z < RWY.half + 900) rm.push(ch);              // چراغ‌های مسیر نزدیک‌شدن
      if (p.x < -40 && p.x > -100 && Math.abs(p.z - (RWY.touch + 80)) < 2) rm.push(ch);               // PAPI
    });
    rm.forEach(ch => dep.remove(ch));
  })();

  // ---------- هواپیما (بیرونی) ----------
  const plane = new THREE.Group(); scene.add(plane);
  const exterior = new THREE.Group(); plane.add(exterior);
  const flapMeshes = [], gearGroups = [];
  let strobe;
  (function () {
    const white = L(0xf4f2ec), gold = L(0xc9a24b), grey = L(0x8e949c), wing = L(0xdfe2e6), dark = L(0x1a1e26);
    const fus = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 28, 22), white); fus.rotation.x = Math.PI / 2; exterior.add(fus);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(2, 22, 14), white); nose.scale.set(1, 1, 2.4); nose.position.z = -14; exterior.add(nose);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(2, 12, 22), white); tail.rotation.x = Math.PI / 2; tail.position.z = 20; exterior.add(tail);
    box(2.8, 0.55, 2.2, dark, 0, 0.9, -16.4, exterior).rotation.x = 0.35;
    for (const s of [-1, 1]) {
      box(0.06, 0.38, 26, gold, s * 2.01, 0.1, 0, exterior);
      for (let wz = -9; wz < 15; wz += 0.95) box(0.05, 0.26, 0.42, dark, s * 2.0, 0.65, wz, exterior);
      box(0.3, 2.2, 1.6, wing, s * 17.8, 0.3, 7.6, exterior);
      const w = box(17, 0.45, 6.2, wing, s * 9.5, -0.9, 3, exterior); w.rotation.y = -s * 0.38;
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.0, 4.6, 16), grey); eng.rotation.x = Math.PI / 2; eng.position.set(s * 7.6, -2.0, 0.6); exterior.add(eng);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.95, 16), dark); disc.position.set(s * 7.6, -2.0, -1.72); exterior.add(disc);
      const stab = box(8, 0.3, 3, wing, s * 4.4, 0.8, 20.5, exterior); stab.rotation.y = -s * 0.3;
      const hinge = new THREE.Group(); hinge.position.set(s * 12, -0.95, 7.0); exterior.add(hinge);
      const fl = box(7.5, 0.28, 1.7, grey, 0, 0, 0.8, hinge); flapMeshes.push(hinge);
      const nl = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), B(s < 0 ? 0xff2020 : 0x20ff50)); nl.position.set(s * 17.4, -0.5, 6.4); exterior.add(nl);
    }
    const fin = box(0.5, 6.2, 5, gold, 0, 5.0, 17.8, exterior); fin.rotation.x = 0.38;
    strobe = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), B(0xffffff)); strobe.position.set(0, 8.2, 20.5); exterior.add(strobe);
    // چرخ‌ها
    function gear(x, y, z, len) {
      const g = new THREE.Group(); g.position.set(x, y, z);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, len, 8), grey); st.position.y = -len / 2; g.add(st);
      for (const dz of (x === 0 ? [0] : [-0.8, 0.8])) for (const dx of [-0.45, 0.45]) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.32, 14), dark);
        wh.rotation.z = Math.PI / 2; wh.position.set(dx, -len - 0.0, dz); g.add(wh);
      }
      exterior.add(g); gearGroups.push(g);
    }
    gear(0, -2.0, -10.5, 1.25); gear(-3.6, -1.8, 3, 1.45); gear(3.6, -1.8, 3, 1.45);
  })();

  // ---------- کابین و شخصیت‌ها ----------
  const cockpit = new THREE.Group(); cockpit.position.set(0, -0.9, -13); plane.add(cockpit);
  const CK = V3(0, -0.9, -13);
  const ck = (x, y, z) => V3(x + CK.x, y + CK.y, z + CK.z);

  function makePerson(o) {
    const g = new THREE.Group();
    const seated = !!o.seated, hipY = seated ? 0.5 : 0.92;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.6, 0.26), L(o.shirt)); torso.position.y = hipY + 0.32; g.add(torso);
    const neck = new THREE.Group(); neck.position.y = hipY + 0.66; g.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), L(o.skin)); head.position.y = 0.15; neck.add(head);
    for (const s of [-1, 1]) box(0.03, 0.03, 0.03, B(0x111111), s * 0.055, 0.18, -0.135, neck);
    const jaw = box(0.09, 0.03, 0.03, B(0x3a1515), 0, 0.085, -0.14, neck);
    if (o.cap) {
      const cr = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.17, 0.09, 16), L(o.cap)); cr.position.y = 0.285; neck.add(cr);
      box(0.3, 0.02, 0.15, L(o.cap), 0, 0.245, -0.17, neck);
      box(0.06, 0.03, 0.02, L(0xc9a24b), 0, 0.29, -0.17, neck);
    } else {
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.158, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), L(o.hair)); hair.position.y = 0.17; neck.add(hair);
      if (o.hood) { const hd = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), L(o.hood)); hd.position.y = 0.14; hd.position.z = 0.085; neck.add(hd); }
      if (o.bun) { const bn = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), L(o.hair)); bn.position.set(0, 0.3, 0.12); neck.add(bn); }
    }
    const mkArm = s => {
      const p = new THREE.Group(); p.position.set(s * 0.29, hipY + 0.58, 0);
      const up = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.3, 8), L(o.shirt)); up.position.y = -0.15; p.add(up);
      const fore = new THREE.Group(); fore.position.y = -0.3; p.add(fore);
      const lo = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.28, 8), L(o.shirt)); lo.position.y = -0.14; fore.add(lo);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), L(o.skin)); hand.position.y = -0.3; fore.add(hand);
      g.add(p); return { p, fore };
    };
    const armL = mkArm(-1), armR = mkArm(1);
    if (seated) {
      for (const s of [-1, 1]) {
        box(0.17, 0.14, 0.48, L(o.pants), s * 0.12, 0.5, -0.2, g);
        box(0.15, 0.5, 0.14, L(o.pants), s * 0.12, 0.25, -0.43, g);
        box(0.15, 0.07, 0.26, L(0x15171b), s * 0.12, 0.04, -0.5, g);
      }
    } else {
      for (const s of [-1, 1]) { box(0.18, 0.9, 0.18, L(o.pants), s * 0.12, 0.45, 0, g); box(0.18, 0.07, 0.3, L(0x15171b), s * 0.12, 0.04, -0.05, g); }
    }
    if (o.epaulettes) for (const s of [-1, 1]) { box(0.14, 0.03, 0.08, L(0xc9a24b), s * 0.22, hipY + 0.64, 0, g); box(0.14, 0.015, 0.08, L(0xe8d29a), s * 0.22, hipY + 0.66, 0, g); }
    if (o.scarf) { const sc = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 6, 12), L(o.scarf)); sc.rotation.x = Math.PI / 2; sc.position.y = hipY + 0.64; g.add(sc); }
    return { group: g, neck, jaw, armL, armR, torso };
  }

  let pilot, copilot, hijacker, attendant, yokes = [], levers = [], pfdTex, pfdCtx, eicasTex, eicasCtx;
  const warnLights = [];
  (function () {
    const metal = L(0x2a2d33), panel = L(0x15171b), trim = L(0x3b3f47);
    box(2.8, 0.1, 3.6, L(0x24262b), 0, -0.05, 0, cockpit);
    box(2.8, 0.1, 3.6, L(0x45484f), 0, 2.15, 0, cockpit);
    box(0.1, 2.2, 3.6, trim, -1.4, 1.05, 0, cockpit); box(0.1, 2.2, 3.6, trim, 1.4, 1.05, 0, cockpit);
    box(0.95, 2.2, 0.1, trim, -0.925, 1.05, 1.75, cockpit); box(0.95, 2.2, 0.1, trim, 0.925, 1.05, 1.75, cockpit); box(0.9, 0.3, 0.1, trim, 0, 2.0, 1.75, cockpit);
    // راهرو‌ی کابین مسافران پشت در
    box(1.8, 0.1, 3.5, L(0x33353b), 0, -0.05, 3.6, cockpit); box(1.8, 0.1, 3.5, L(0x55585f), 0, 2.15, 3.6, cockpit);
    box(0.1, 2.2, 3.5, L(0x6b6e75), -0.9, 1.05, 3.6, cockpit); box(0.1, 2.2, 3.5, L(0x6b6e75), 0.9, 1.05, 3.6, cockpit); box(1.8, 2.2, 0.1, L(0x4d5057), 0, 1.05, 5.4, cockpit);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { box(0.35, 0.55, 0.4, L(0x2f4f86), s * 0.62, 0.5, 2.6 + i * 0.9, cockpit); box(0.35, 0.7, 0.1, L(0x2f4f86), s * 0.62, 0.95, 2.78 + i * 0.9, cockpit); }
    const cl = new THREE.PointLight(0xffe2b8, 0.9, 12); cl.position.set(0, 1.9, 2.4); cockpit.add(cl);
    // داشبورد
    box(2.8, 0.7, 0.9, panel, 0, 0.35, -1.35, cockpit);
    const slope = box(2.6, 0.06, 0.7, panel, 0, 0.77, -1.05, cockpit); slope.rotation.x = -0.45;
    box(2.8, 0.08, 0.4, L(0x0e0f12), 0, 0.75, -1.66, cockpit);
    for (const x of [-1.3, -0.65, 0, 0.65, 1.3]) box(0.09, 1.45, 0.09, metal, x, 1.48, -1.8, cockpit);
    box(2.8, 0.12, 0.12, metal, 0, 2.1, -1.8, cockpit);
    // صفحه‌های نمایش (PFD و موتور)
    const pc = document.createElement('canvas'); pc.width = pc.height = 256; pfdCtx = pc.getContext('2d'); pfdTex = new THREE.CanvasTexture(pc);
    const ec = document.createElement('canvas'); ec.width = 256; ec.height = 160; eicasCtx = ec.getContext('2d'); eicasTex = new THREE.CanvasTexture(ec);
    for (const x of [-0.62, 0.62]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: pfdTex })); m.position.set(x, 0.88, -1.02); m.rotation.x = -1.18; cockpit.add(m); }
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.29), new THREE.MeshBasicMaterial({ map: eicasTex })); sc.position.set(0, 0.88, -1.06); sc.rotation.x = -1.18; cockpit.add(sc);
    for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.04), B(i % 2 ? 0xff5030 : 0x40e070)); l.position.set(-0.3 + i * 0.12, 0.84, -1.28); cockpit.add(l); warnLights.push(l); }
    // صندلی‌ها
    for (const x of [-0.6, 0.6]) {
      box(0.52, 0.12, 0.52, trim, x, 0.42, 0.12, cockpit); box(0.52, 0.8, 0.12, trim, x, 0.88, 0.42, cockpit); box(0.3, 0.2, 0.1, trim, x, 1.4, 0.44, cockpit);
      const y = new THREE.Group(); y.position.set(x, 0.96, -0.5); cockpit.add(y);
      box(0.06, 0.06, 0.55, metal, 0, 0, -0.25, y);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.022, 8, 16), L(0x0d0e10)); wheel.position.z = 0.05; y.add(wheel);
      yokes.push(y);
    }
    box(0.34, 0.12, 0.9, panel, 0, 0.62, -0.35, cockpit);
    for (const s of [-1, 1]) { const lv = box(0.05, 0.2, 0.05, L(0xc9a24b), s * 0.07, 0.76, -0.5, cockpit); levers.push(lv); }
    // آدم‌ها
    pilot = makePerson({ seated: true, shirt: 0xf1f1ee, pants: 0x1a2236, skin: 0xd9a77c, cap: 0x1a2236, epaulettes: true });
    pilot.group.position.set(-0.6, 0, 0.12); cockpit.add(pilot.group);
    copilot = makePerson({ seated: true, shirt: 0xf1f1ee, pants: 0x1a2236, skin: 0x9a6a47, cap: 0x1a2236, epaulettes: true });
    copilot.group.position.set(0.6, 0, 0.12); cockpit.add(copilot.group);
    for (const p of [pilot, copilot]) { p.armL.p.rotation.x = 1.15; p.armR.p.rotation.x = 1.15; p.armL.fore.rotation.x = 0.35; p.armR.fore.rotation.x = 0.35; }
    hijacker = makePerson({ shirt: 0x2c2f35, pants: 0x1d1f24, skin: 0xc79870, hair: 0x1a1410, hood: 0x2c2f35 });
    hijacker.group.position.set(0.2, 0, 3.0); hijacker.group.rotation.y = 0.28; hijacker.group.visible = false; cockpit.add(hijacker.group);
    attendant = makePerson({ shirt: 0x1a2a52, pants: 0x1a2a52, skin: 0xe1b48c, hair: 0x4a2c1a, bun: true, scarf: 0xc0392b });
    attendant.group.position.set(-0.1, 0, 1.55); cockpit.add(attendant.group);
  })();


  // ---------- صفحه‌های نمایش کابین ----------
  function drawPFD(pitch, bank, v, alt, vs) {
    const c = pfdCtx, S = 256, R = 118;
    c.save(); c.clearRect(0, 0, S, S); c.fillStyle = '#05080c'; c.fillRect(0, 0, S, S);
    c.beginPath(); c.rect(36, 24, 184, 190); c.clip();
    c.translate(S / 2, 118); c.rotate(bank); c.translate(0, pitch * R2D * 4);
    c.fillStyle = '#3d74b8'; c.fillRect(-300, -600, 600, 600); c.fillStyle = '#7a5a36'; c.fillRect(-300, 0, 600, 600);
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-300, 0); c.lineTo(300, 0); c.stroke();
    c.fillStyle = '#fff'; c.font = '12px monospace'; c.textAlign = 'center';
    for (let k = -4; k <= 4; k++) if (k) { const y = -k * 40, w = k % 2 ? 22 : 40; c.beginPath(); c.moveTo(-w, y); c.lineTo(w, y); c.stroke(); if (!(k % 2)) c.fillText(String(Math.abs(k) * 5), w + 14, y + 4); }
    c.restore();
    c.fillStyle = '#ffd24a'; c.fillRect(100, 116, 22, 4); c.fillRect(134, 116, 22, 4); c.fillRect(126, 112, 4, 8);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, 24, 36, 190); c.fillRect(220, 24, 36, 190);
    c.fillStyle = '#7dff9a'; c.font = 'bold 15px monospace'; c.textAlign = 'center';
    c.fillText(String(Math.round(v * KT)), 18, 124); c.fillText(String(Math.round(alt * FT / 10) * 10), 238, 124);
    c.font = '11px monospace'; c.fillText('KT', 18, 40); c.fillText('FT', 238, 40);
    c.fillStyle = vs < -1 ? '#ffb347' : '#7dff9a'; c.fillText((vs >= 0 ? '+' : '') + Math.round(vs * FPM / 50) * 50, 128, 236);
    pfdTex.needsUpdate = true;
  }
  function drawEICAS() {
    const c = eicasCtx; c.fillStyle = '#05080c'; c.fillRect(0, 0, 256, 160);
    c.strokeStyle = '#7dff9a'; c.lineWidth = 1; c.strokeRect(4, 4, 248, 152);
    c.fillStyle = '#7dff9a'; c.font = '13px monospace'; c.textAlign = 'left';
    c.fillText('N1', 16, 26); c.fillStyle = '#18331f'; c.fillRect(16, 34, 104, 12); c.fillStyle = '#7dff9a'; c.fillRect(16, 34, 104 * ac.throttle / 100, 12);
    c.fillStyle = '#7dff9a'; c.fillText('THR ' + Math.round(ac.throttle) + '%', 16, 66);
    c.fillText('FLAP ' + Math.round(ac.flapsPos), 140, 26); c.fillStyle = ac.gearPos > 0.95 ? '#7dff9a' : (ac.gearPos < 0.05 ? '#888' : '#ffb347');
    c.fillText('GEAR ' + (ac.gearPos > 0.95 ? 'DOWN' : (ac.gearPos < 0.05 ? 'UP' : '...')), 140, 46);
    c.fillStyle = '#7dff9a'; c.fillText('HDG ' + String(Math.round(((-ac.yaw * R2D) % 360 + 360) % 360)).padStart(3, '0'), 140, 66);
    c.fillStyle = '#9fd0ff'; c.fillText('FUEL  ' + Math.max(5, 100 - Math.round(t / 6)) + '%', 16, 100);
    c.fillStyle = '#ffd24a'; c.fillText(mode === 'land' ? 'APPROACH' : (mode === 'takeoff' ? 'TAKEOFF' : 'CRUISE'), 16, 134);
    eicasTex.needsUpdate = true;
  }

  // ---------- وضعیت پرواز ----------
  const ac = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0, v: 0, throttle: 0, flaps: 0, flapsPos: 0, gearT: 1, gearPos: 1, vs: 0, onGround: true, stallSink: 0, groundH: 0 };
  const inp = { pitch: 0, bank: 0, thr: 0, thrSet: null };
  const state = { tension: 30, trust: 10, active: false };
  let mode = 'intro';          // intro | takeoff | cruise | land | roll | end
  let t = 0, run = 0, speaking = false, talkActive = false, landKind = 'good', touch = null;

  function spawnTakeoff() {
    ac.x = DEP.x; ac.z = DEP.z + RWY.half - 150; ac.y = GEAR_OFF; ac.yaw = 0; ac.pitch = 0; ac.bank = 0; ac.v = 0; ac.throttle = 0;
    ac.flaps = 0; ac.flapsPos = 0; ac.gearT = 1; ac.gearPos = 1; ac.vs = 0; ac.onGround = true; ac.stallSink = 0;
    touch = null; state.tension = gameInfo.startTension; state.trust = gameInfo.startTrust; state.active = false;
  }
  spawnTakeoff();

  function stepFlight(dt) {
    if (inp.thrSet !== null) ac.throttle += clamp(inp.thrSet * 100 - ac.throttle, -70 * dt, 70 * dt);
    else ac.throttle = clamp(ac.throttle + inp.thr * 38 * dt, 0, 100);
    ac.flapsPos += clamp(ac.flaps - ac.flapsPos, -dt * 0.8, dt * 0.8);
    ac.gearPos += clamp(ac.gearT - ac.gearPos, -dt * 0.4, dt * 0.4);
    const off = lerp(BELLY_OFF, GEAR_OFF, ac.gearPos);
    ac.groundH = terrainH(ac.x, ac.z);
    if (mode === 'intro') { ac.y = off; return; }

    if (ac.onGround) {
      if (mode === 'takeoff') {
        ac.v += (ac.throttle / 100 * 3.6 - 0.18 - ac.v * 0.012) * dt;
        if (ac.throttle < 8) ac.v -= 1.5 * dt;
        ac.v = Math.max(0, ac.v);
        if (ac.v > 52) ac.pitch = clamp(ac.pitch + inp.pitch * 8 * D2R * dt, 0, 14 * D2R); else ac.pitch += (0 - ac.pitch) * Math.min(1, dt * 3);
        if (ac.v >= 66 && ac.pitch > 3 * D2R) { ac.onGround = false; ac.vs = ac.v * Math.sin(ac.pitch); }
      } else {
        ac.v = Math.max(0, ac.v - 5.8 * dt);
        ac.pitch += (0 - ac.pitch) * Math.min(1, dt * 2);
      }
      ac.bank += (0 - ac.bank) * Math.min(1, dt * 4);
      ac.yaw += (-inp.bank * 0.25 * clamp(ac.v / 30, 0, 1) - wrapPI(ac.yaw) * 0.45) * dt;
      ac.x += -Math.sin(ac.yaw) * ac.v * dt; ac.z += -Math.cos(ac.yaw) * ac.v * dt;
      ac.y = off + ac.groundH; ac.vs = ac.onGround ? 0 : ac.vs;
      return;
    }
    const stall = 52 - ac.flapsPos * 4;
    const vTarget = 45 + ac.throttle * 1.4 - ac.flapsPos * 6 - ac.gearPos * 4;
    ac.v += ((vTarget - ac.v) * 0.22 - G * Math.sin(ac.pitch) * 0.8) * dt;
    ac.v = clamp(ac.v, 20, 230);
    ac.stallSink = ac.v < stall ? (stall - ac.v) * 0.9 : 0;
    ac.pitch = clamp(ac.pitch + inp.pitch * 9 * D2R * dt, -16 * D2R, 20 * D2R);
    ac.vs = ac.v * Math.sin(ac.pitch) - ac.stallSink;
    ac.y += ac.vs * dt;
    const vh = ac.v * Math.cos(ac.pitch);
    const bt = inp.bank * 35 * D2R, rate = (inp.bank ? 34 : 24) * D2R * dt;
    ac.bank += clamp(bt - ac.bank, -rate, rate);
    ac.yaw -= (G * Math.tan(ac.bank) / Math.max(ac.v, 30)) * dt;
    const tb = 0.04 + (state.active ? state.tension / 100 * 0.8 : 0);
    ac.bank += Math.sin(t * 2.3) * Math.sin(t * 0.9 + 1) * tb * 6 * D2R * dt;
    ac.pitch += Math.sin(t * 3.1 + 2) * tb * 1.5 * D2R * dt;
    ac.x += -Math.sin(ac.yaw) * vh * dt; ac.z += -Math.cos(ac.yaw) * vh * dt;
  }

  function applyPlaneTransform() {
    plane.position.set(ac.x, ac.y, ac.z);
    plane.rotation.set(ac.pitch, ac.yaw, -ac.bank, 'YXZ');
    const gp = ac.gearPos;
    gearGroups.forEach(g => { g.scale.y = Math.max(0.001, gp); g.visible = gp > 0.02; });
    flapMeshes.forEach(h => { h.rotation.x = ac.flapsPos / 3 * 0.6; });
  }

  // ---------- مسیر و دروازه‌ها ----------
  const gates = [];
  (function buildGates() {
    const pts = ROUTE.map(p => ({ c: V3(p.x, p.y, p.z), r: 130 }));
    for (const z of [8300, 6300, 4500, 2900]) pts.push({ c: V3(0, (z - RWY.touch) * Math.tan(RWY.glide * D2R) + 8, z), r: 60 });
    pts.forEach((g, i) => {
      const prev = i === 0 ? V3(DEP.x, 60, DEP.z + RWY.half - 100) : pts[i - 1].c;
      g.n = g.c.clone().sub(prev).normalize();
      if (i >= ROUTE.length) g.n.set(0, 0, -1);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(g.r, g.r > 80 ? 5.5 : 2.8, 10, 56), B(0xffd24a)); ring.material.fog = false;
      ring.position.copy(g.c); ring.lookAt(g.c.clone().add(g.n)); ring.visible = false; scene.add(ring);
      const glow = new THREE.Mesh(new THREE.TorusGeometry(g.r, g.r > 80 ? 16 : 9, 8, 56), new THREE.MeshBasicMaterial({ color: 0xffb030, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      glow.position.copy(g.c); glow.lookAt(g.c.clone().add(g.n)); glow.visible = false; scene.add(glow);
      g.ring = ring; g.glow = glow; g.state = 0;   // 0 در انتظار، 1 رد شد، 2 از دست رفت
    });
    pts.forEach(g => {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(g.r > 80 ? 9 : 5, g.r > 80 ? 9 : 5, 1400, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      beam.position.set(g.c.x, g.c.y + 600, g.c.z); beam.visible = false; scene.add(beam); g.beam = beam;
      gates.push(g);
    });
  })();
  let gateIdx = 0, gatesOn = false, gatePassed = 0;
  function setGatesOn(on) { gatesOn = on; updateGateVisuals(); }
  function updateGateVisuals() {
    gates.forEach((g, i) => {
      const show = gatesOn && i >= gateIdx && i < gateIdx + 3;
      g.ring.visible = g.glow.visible = show;
      g.beam.visible = gatesOn && i >= gateIdx && i < gateIdx + 2;
      if (show) { const cur = i === gateIdx; g.ring.material.color.set(cur ? 0xffe27a : 0xb8963a); g.glow.material.opacity = cur ? 0.3 : 0.1; }
    });
  }
  const pcur = V3(0, 0, 0);
  function resolveGate(g, side, penalize) {
    const lateral = pcur.clone().addScaledVector(g.n, -side).length();
    if (lateral <= g.r * 1.05) { g.state = 1; gatePassed++; addTension(-3); addTrust(2); warn('دروازه ' + fa(gateIdx + 1) + ' ✓', 900); blip(880, 0.12); }
    else { g.state = 2; if (penalize) { addTension(5); warn('دروازه را از دست دادی', 1200); blip(220, 0.2); } }
    g.prevSide = undefined; gateIdx++; updateGateVisuals();
  }
  // دروازه‌ی بعدی هیچ‌وقت گیر نمی‌کند: اگر هواپیما از قبل آن‌سوی صفحه‌ی دروازه باشد، بدون جریمه رد می‌شود
  function updateGates() {
    if (!gatesOn) return;
    for (let guard = 0; guard < 4 && gateIdx < gates.length; guard++) {
      const g = gates[gateIdx]; pcur.set(ac.x, ac.y, ac.z).sub(g.c);
      const side = pcur.dot(g.n);
      if (g.prevSide === undefined) {
        if (side >= 0) { resolveGate(g, side, false); continue; }
        g.prevSide = side; break;
      }
      if (g.prevSide < 0 && side >= 0) { resolveGate(g, side, true); continue; }
      g.prevSide = side; break;
    }
    autoFinal();
  }
  // اگر خلبان خودش به‌سمت باند آمد، بازی هم او را وارد مرحله‌ی فرود می‌کند
  function autoFinal() {
    if (mode !== 'cruise') return;
    if (gateIdx >= ROUTE.length) { beginFinal(); return; }
    if (gateIdx >= 2 && ac.z > 1600 && ac.z < 11500 && Math.abs(ac.x) < 1800 && Math.abs(wrapPI(ac.yaw)) < 40 * D2R && ac.y < 1100) {
      while (gateIdx < ROUTE.length) { gates[gateIdx].state = 2; gates[gateIdx].prevSide = undefined; gateIdx++; }
      updateGateVisuals(); beginFinal();
    }
  }

  const TAIL = [2000, 1500, 1250, 1100].map(z => V3(0, (z - RWY.touch) * Math.tan(RWY.glide * D2R) + 8, z));
  const runwayBeam = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 3000, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x9dffb0, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  runwayBeam.position.set(0, 1400, RWY.touch + 200); runwayBeam.visible = false; scene.add(runwayBeam);
  // ---------- فلش جهت: چسبیده به دوربین (بدون لرزش)، همیشه به‌سمت مقصد می‌چرخد ----------
  scene.add(camera);
  const navArrow = new THREE.Group(), navInner = new THREE.Group(), navMats = [];
  (function () {
    const mk = (geo, color, op, sc) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthTest: false, depthWrite: false, fog: false, blending: op < 0.5 ? THREE.AdditiveBlending : THREE.NormalBlending }));
      m.renderOrder = 20; m.scale.setScalar(sc); navInner.add(m); navMats.push(m.material); return m;
    };
    const shaft = new THREE.CylinderGeometry(0.62, 0.62, 4.2, 14); shaft.rotateX(Math.PI / 2); shaft.translate(0, 0, -1.4);
    const head = new THREE.ConeGeometry(1.75, 3.6, 18); head.rotateX(Math.PI / 2); head.translate(0, 0, 2.5);
    const o1 = mk(shaft, 0x000000, 0.6, 1.14), o2 = mk(head, 0x000000, 0.6, 1.14); o1.renderOrder = o2.renderOrder = 19;
    mk(shaft, 0xffd24a, 0.97, 1); mk(head, 0xffd24a, 0.97, 1);          // navMats[2], navMats[3]
    mk(shaft, 0xffb030, 0.12, 1.35); mk(head, 0xffb030, 0.12, 1.35);    // هاله‌ی نورانی
    navInner.rotation.y = Math.PI; navArrow.add(navInner);   // نوکِ فلش به‌سمت -Z (جلو) تا حالت «مستقیم» پایدار باشد
    navArrow.position.set(0, 1.9, -17); navArrow.scale.setScalar(0.55); navArrow.visible = false; camera.add(navArrow);
  })();
  const Z_AXIS = V3(0, 0, -1), navQs = new THREE.Quaternion(), qDes = new THREE.Quaternion(), qInv = new THREE.Quaternion(), navT = V3(0, 0, 0), navW = V3(0, 0, 0), navD = V3(0, 0, 0), navL = V3(0, 0, 0);
  const navBox = $('nav'), navTxt = $('nav-t'), navDist = $('nav-d');
  let navYaw = 0, navPit = 0, navState = '', navN = 0, navInit = false;
  function navTarget() { return gateIdx < gates.length ? gates[gateIdx].c : (TAIL.find(p => p.z < ac.z - 80) || TAIL[TAIL.length - 1]); }
  const NAV_MSG = { ok: 'مستقیم برو ✓', back: 'دور بزن! مقصد پشت سرت است', R1: 'به راست بچرخ  ➜', R2: 'تند به راست بچرخ  ➜', L1: '⬅  به چپ بچرخ', L2: '⬅  تند به چپ بچرخ', U: 'کمی بالا برو  ⬆', D: 'کمی پایین بیا  ⬇' };
  function updateArrow(dt) {
    const on = gatesOn && (mode === 'cruise' || mode === 'land') && curShot === SH.fp;
    runwayBeam.visible = gatesOn && (mode === 'cruise' || mode === 'land');
    navArrow.visible = on; navBox.hidden = !on;
    if (!on) { navInit = false; return; }
    plane.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    navT.copy(navTarget());
    // جهتِ فلش در چارچوب دوربین، با هموارسازی
    navW.copy(navArrow.position); camera.localToWorld(navW);
    if (!navInit) navQs.copy(camera.quaternion); else navQs.slerp(camera.quaternion, 1 - Math.exp(-dt * 1.4));   // وضعیت هموارشده‌ی هواپیما (بدون نوسان تلاطم)
    navD.copy(navT).sub(navW); qInv.copy(navQs).invert(); navD.applyQuaternion(qInv).normalize();
    qDes.setFromUnitVectors(Z_AXIS, navD);
    if (!navInit) { navArrow.quaternion.copy(qDes); navInit = true; } else navArrow.quaternion.slerp(qDes, 1 - Math.exp(-dt * 6));
    // زاویه‌ی مقصد نسبت به دماغه (برای متن)، هموار و با هیسترزیس
    navL.copy(navT); plane.worldToLocal(navL);
    const yaw = Math.atan2(navL.x, -navL.z) * R2D, pit = Math.atan2(navL.y - 0.4, Math.hypot(navL.x, navL.z)) * R2D, k = 1 - Math.exp(-dt * 3.5);
    navYaw += (yaw - navYaw) * k; navPit += (pit - navPit) * k;
    const ay = Math.abs(navYaw), ap = Math.abs(navPit);
    let st = navState;
    if (st === 'ok') { if (ay > 13 || ap > 9) st = ''; } else if (ay < 7 && ap < 5) st = 'ok';
    if (st !== 'ok') {
      if (ay > 110) st = 'back';
      else if (ay > 9 && ay >= ap * 1.2) st = (navYaw > 0 ? 'R' : 'L') + (ay > 45 ? '2' : '1');
      else st = navPit > 0 ? 'U' : 'D';
    }
    if (st !== navState) {
      navState = st; navTxt.textContent = NAV_MSG[st];
      const col = st === 'ok' ? 0x6dff8e : (st === 'back' ? 0xff7a5e : 0xffd24a);
      navMats[2].color.setHex(col); navMats[3].color.setHex(col);
      navTxt.style.color = st === 'ok' ? '#6dff8e' : (st === 'back' ? '#ff7a5e' : '#ffd24a');
    }
    navArrow.scale.setScalar(0.55 * (1 + 0.05 * Math.sin(t * 5)));
    if ((navN++ % 10) === 0) {
      const d = Math.hypot(ac.x - navT.x, ac.y - navT.y, ac.z - navT.z);
      navDist.textContent = (gateIdx < gates.length ? 'دروازه‌ی ' + fa(gateIdx + 1) + ' از ' + fa(gates.length) : 'باند') + ' · ' + fa(d / 100).replace(/(.*)(.)$/, '$1٫$2') + ' کم';
    }
  }
  function addTension(d) { if (!state.active) return; state.tension = clamp(state.tension + d, 0, 100); setMeters(); if (state.tension >= gameInfo.failTension && mode !== 'end') failGame('tension'); }
  function addTrust(d) { if (!state.active) return; state.trust = clamp(state.trust + d, 0, 100); setMeters(); }

  // ---------- دوربین‌ها و تصویر کوچک (PIP) ----------
  let curShot = null, shotT = 0, curInterior = null;
  const fade = $('fade');
  function blink() {
    fade.style.transition = 'none'; fade.style.opacity = '0.9'; void fade.offsetWidth;
    fade.style.transition = 'opacity .35s'; fade.style.opacity = '0';
  }
  const SH = {
    fp:      { f: 'plane', in: true, pos: ck(-0.6, 1.32, 0.1), look: ck(-0.6, 1.24, -8), fov: 70, hide: true },
    wide:    { f: 'plane', in: true, pos: ck(-1.15, 1.8, 1.5), look: ck(0.1, 1.0, -0.3), fov: 64, drift: 0.04 },
    hjA:     { f: 'plane', in: true, pos: ck(0.1, 1.5, -0.6), look: ck(0.15, 1.5, 1.1), fov: 44, drift: 0.07 },
    cabin:   { f: 'plane', in: true, pos: ck(0.15, 1.5, 0.45), look: ck(-0.1, 1.45, 1.8), fov: 52, drift: 0.04 },
    orbit:   { f: 'plane', in: false, fn: tt => ({ pos: V3(Math.sin(tt * 0.3) * 54, 7 + 3 * Math.sin(tt * 0.2), Math.cos(tt * 0.3) * 54), look: V3(0, 0, -3), fov: 50 }) },
    chase:   { f: 'plane', in: false, pos: V3(0, 7, 38), look: V3(0, 1, -25), fov: 58 },
    tower:   { f: 'world', in: false, fn: () => ({ pos: V3(140, 9, 760), look: V3(ac.x, ac.y, ac.z), fov: 34 }) },
    towerGround: { f: 'world', in: false, fn: () => ({ pos: V3(90, 6, 300), look: V3(ac.x, ac.y + 3, ac.z), fov: 38 }) }
  };
  const PIPS = {
    hijacker: { pos: ck(0.1, 1.52, -0.55), look: ck(0.15, 1.5, 1.1), name: 'ربایند' },
    copilot:  { pos: ck(-0.55, 1.38, -0.9), look: ck(0.6, 1.28, 0.15), name: 'کمک‌خلبان' },
    attendant:{ pos: ck(0.15, 1.5, 0.5), look: ck(-0.5, 1.4, 1.4), name: 'مهماندار' }
  };
  let pipOn = false, pipWho = 'hijacker';
  const pipCam = new THREE.PerspectiveCamera(38, 1.5, 0.1, 60), pipEl = $('pip');
  function showPip(who) { pipWho = who; pipOn = !!who; pipEl.hidden = !who; if (who) $('pip-name').textContent = PIPS[who].name; }

  function cutTo(key, withBlink) {
    if (window.__hold) return;
    const s = SH[key]; if (!s) return;
    if (curShot !== s) { curShot = s; shotT = 0; if (withBlink !== false) blink(); }
  }
  const tmpP = V3(0, 0, 0), tmpL = V3(0, 0, 0), tmpU = V3(0, 1, 0);
  function updateCamera(dt) {
    if (!curShot) { curShot = SH.orbit; shotT = 0; }
    const s = curShot; shotT += dt;
    const o = s.fn ? s.fn(t) : s;
    plane.updateMatrixWorld(true);
    if (s.in !== curInterior) { exterior.visible = !s.in; cockpit.visible = s.in; curInterior = s.in; }
    pilot.group.visible = !s.hide;
    if (s.f === 'plane') { tmpP.copy(o.pos); plane.localToWorld(tmpP); tmpL.copy(o.look); plane.localToWorld(tmpL); }
    else { tmpP.copy(o.pos); tmpL.copy(o.look); }
    if (s.drift) { tmpU.copy(tmpL).sub(tmpP).normalize(); tmpP.addScaledVector(tmpU, Math.min(shotT * s.drift, 0.6)); }
    let amp = 0.0015;
    if (mode === 'cruise' || mode === 'land') amp += clamp((state.tension - 30) / 70, 0, 1) * (s.in ? 0.03 : 0.25);
    if (ac.onGround && ac.v > 5) amp += 0.003;
    if (!reduce) tmpP.add(V3((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp));
    camera.position.copy(tmpP);
    if (s.in) camera.up.set(0, 1, 0).applyQuaternion(plane.quaternion); else camera.up.set(0, 1, 0);
    camera.lookAt(tmpL);
    const fv = (o.fov || 60) + (s === SH.fp ? clamp((ac.v - 70) * 0.07, 0, 7) : 0);
    if (Math.abs(camera.fov - fv) > 0.01) { camera.fov = lerp(camera.fov, fv, Math.min(1, dt * 5)); camera.updateProjectionMatrix(); }
    sky.position.copy(camera.position);
    sun.position.copy(camera.position).addScaledVector(SUN_DIR, 90000);
  }
  function renderPIP() {
    if (!pipOn || !curInterior || pipEl.hidden) return;
    const r = pipEl.getBoundingClientRect(); if (r.width < 10) return;
    const p = PIPS[pipWho];
    tmpP.copy(p.pos); plane.localToWorld(tmpP); tmpL.copy(p.look); plane.localToWorld(tmpL);
    pipCam.position.copy(tmpP); pipCam.up.set(0, 1, 0).applyQuaternion(plane.quaternion); pipCam.lookAt(tmpL);
    pipCam.aspect = r.width / r.height; pipCam.updateProjectionMatrix();
    pilot.group.visible = true;
    renderer.setScissorTest(true);
    renderer.setViewport(r.left, window.innerHeight - r.bottom, r.width, r.height);
    renderer.setScissor(r.left, window.innerHeight - r.bottom, r.width, r.height);
    renderer.clearDepth(); renderer.render(scene, pipCam);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    pilot.group.visible = !curShot.hide;
  }
  const VIEWS = ['fp', 'chase', 'tower', 'orbit']; let viewIdx = 0;
  function cycleView() { viewIdx = (viewIdx + 1) % VIEWS.length; cutTo(VIEWS[viewIdx]); if (viewIdx !== 0) showPip(null); }

  // ---------- ورودی ----------
  const keys = new Set(), joy = { x: 0, y: 0, on: false };
  const down = k => keys.has(k);
  function readInput() {
    if (window.__drive) { const d = window.__drive(ac, mode); inp.pitch = d.pitch || 0; inp.bank = d.bank || 0; inp.thr = d.thr || 0; inp.thrSet = null; return; }
    const kp = (down('ArrowUp') ? 1 : 0) - (down('ArrowDown') ? 1 : 0), kb = (down('ArrowRight') ? 1 : 0) - (down('ArrowLeft') ? 1 : 0);
    inp.pitch = joy.on ? -joy.y : kp; inp.bank = joy.on ? joy.x : kb;
    inp.thr = (down('w') || down('W') ? 1 : 0) - (down('s') || down('S') ? 1 : 0);
    if (inp.thr !== 0) inp.thrSet = null;
  }
  function actionKey(k) {
    if (mode === 'intro' || mode === 'end') return;
    if (k === 'g' || k === 'G' || k === 'gear') { ac.gearT = ac.gearT ? 0 : 1; blip(660, 0.08); }
    if (k === 'f' || k === 'F' || k === 'flaps') { ac.flaps = (Math.round(ac.flaps) + 1) % 4; blip(520, 0.08); }
    if (k === 'v' || k === 'V' || k === 'cam') cycleView();
  }
  window.addEventListener('keydown', e => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!keys.has(e.key)) { keys.add(e.key); actionKey(e.key); }
    if (pending && ['1', '2', '3'].includes(e.key)) pending(parseInt(e.key, 10) - 1);
  });
  window.addEventListener('keyup', e => keys.delete(e.key));
  window.addEventListener('blur', () => { keys.clear(); joy.on = false; });
  // جوی‌استیک و لغزنده‌ی گاز
  (function () {
    const j = $('joy'), kn = $('knob'), th = $('thr'), tf = $('thr-fill');
    const R = 52;
    function jm(e) { const r = j.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; } joy.x = dx / R; joy.y = dy / R; joy.on = true; kn.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; }
    j.addEventListener('pointerdown', e => { e.preventDefault(); j.setPointerCapture(e.pointerId); initAudio(); jm(e); });
    j.addEventListener('pointermove', e => { if (joy.on) jm(e); });
    const jr = () => { joy.on = false; joy.x = joy.y = 0; kn.style.transform = ''; };
    j.addEventListener('pointerup', jr); j.addEventListener('pointercancel', jr);
    function tm(e) { const r = th.getBoundingClientRect(); inp.thrSet = clamp(1 - (e.clientY - r.top) / r.height, 0, 1); }
    th.addEventListener('pointerdown', e => { e.preventDefault(); th.setPointerCapture(e.pointerId); initAudio(); tm(e); });
    th.addEventListener('pointermove', e => { if (e.buttons || e.pressure > 0) tm(e); });
    th.addEventListener('pointerup', () => { inp.thrSet = null; });
    document.querySelectorAll('#touch button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); initAudio(); actionKey(b.dataset.k); }));
    $('camBtn').addEventListener('click', () => actionKey('cam'));
    document.querySelectorAll('#ctl button').forEach(b => b.addEventListener('click', () => { initAudio(); actionKey(b.dataset.k); }));
    window.__thrFill = v => { tf.style.height = v + '%'; };
  })();

  // ---------- صدا ----------
  let actx = null, engGain, engFilter, muted = false;
  function initAudio() {
    if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      const len = actx.sampleRate * 2, buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = actx.createBufferSource(); src.buffer = buf; src.loop = true;
      engFilter = actx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 500;
      engGain = actx.createGain(); engGain.gain.value = 0;
      src.connect(engFilter); engFilter.connect(engGain); engGain.connect(actx.destination); src.start();
    } catch (e) { actx = null; }
  }
  function blip(f, d) {
    if (!actx || muted) return;
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = f; o.type = 'sine'; g.gain.value = 0.08; o.connect(g); g.connect(actx.destination);
    o.start(); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + d); o.stop(actx.currentTime + d + 0.02);
  }
  function updateAudio() {
    if (!actx || !engGain) return;
    engGain.gain.value = muted ? 0 : 0.04 + ac.throttle / 100 * 0.2 + (ac.onGround ? 0 : Math.min(ac.v, 200) / 200 * 0.05);
    engFilter.frequency.value = 260 + ac.throttle * 9 + ac.v;
  }
  $('snd').addEventListener('click', () => { initAudio(); muted = !muted; $('snd').textContent = muted ? 'صدا: خاموش' : 'صدا: روشن'; });

  // ---------- رابط کاربری ----------
  const lineEl = $('line'), choicesBox = $('choices'), tipEl = $('tip'), whoEl = $('who'), timerEl = $('timer');
  const dialog = $('dialog'), capEl = $('caption'), warnEl = $('warn'), alarmEl = $('alarm'), hintEl = $('hint');
  let pending = null, typer = null, skipFn = null, warnTimer = 0, hintTimer = 0, curHint = '';
  function setMeters() {
    $('tension-fill').style.width = state.tension + '%'; $('trust-fill').style.width = state.trust + '%';
    $('tension-num').textContent = fa(state.tension); $('trust-num').textContent = fa(state.trust);
  }
  function caption(text, ms) { capEl.textContent = text; capEl.classList.add('on'); return new Promise(r => setTimeout(() => { capEl.classList.remove('on'); r(); }, ms)); }
  function warn(text, ms) { warnEl.textContent = text; warnEl.classList.add('on'); warnTimer = (ms || 1800) / 1000; }
  function showHint(text, ms) { if (hintEl.textContent !== text) hintEl.textContent = text; hintEl.hidden = false; hintTimer = ms ? ms / 1000 : 0; }
  function clearHint() { hintEl.hidden = true; hintTimer = 0; curHint = ''; }
  function typeLine(text) {
    return new Promise(res => {
      clearInterval(typer); lineEl.textContent = ''; speaking = true;
      const done = () => { clearInterval(typer); speaking = false; skipFn = null; res(); };
      if (reduce) { lineEl.textContent = text; done(); return; }
      let i = 0; skipFn = () => { lineEl.textContent = text; done(); };
      typer = setInterval(() => { i++; lineEl.textContent = text.slice(0, i); if (i >= text.length) done(); }, window.__fastUI ? 2 : 26);
    });
  }
  lineEl.addEventListener('click', () => { if (skipFn) skipFn(); });
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; }
  function pickChoiceTimed(choices, ms) {
    return new Promise(res => {
      choicesBox.innerHTML = ''; const arr = shuffle(choices); let done = false, tm;
      const finish = c => { if (done) return; done = true; clearInterval(tm); pending = null; choicesBox.innerHTML = ''; timerEl.hidden = true; res(c); };
      arr.forEach((c, i) => {
        const b = document.createElement('button'); b.className = 'choice'; b.type = 'button'; b.textContent = c.text;
        b.addEventListener('click', () => finish(c)); choicesBox.append(b);
      });
      pending = i => finish(arr[i]);
      timerEl.hidden = false; timerEl.classList.remove('low'); const t0 = performance.now(), fill = $('timer-fill');
      tm = setInterval(() => {
        const p = 1 - (performance.now() - t0) / ms; fill.style.width = Math.max(0, p * 100) + '%'; timerEl.classList.toggle('low', p < 0.3);
        if (p <= 0) finish(silence);
      }, 100);
    });
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms * (window.__fastUI ? 0.08 : 1)));
  const waiters = [];
  function waitFor(cond) { return new Promise(res => waiters.push({ cond, res, tok: run })); }
  function pollWaiters() { for (let i = waiters.length - 1; i >= 0; i--) { const w = waiters[i]; if (w.tok !== run) { waiters.splice(i, 1); continue; } if (w.cond()) { waiters.splice(i, 1); w.res(); } } }

  // ---------- جریان بازی ----------
  async function runScene(i, tok) {
    const sc = scenes[i], alive = () => tok === run;
    showPip('hijacker'); dialog.hidden = false; tipEl.hidden = true; choicesBox.innerHTML = ''; whoEl.textContent = 'ربایند'; lineEl.textContent = '';
    talkActive = true; await typeLine(sc.claim); if (!alive()) return;
    const c = await pickChoiceTimed(sc.choices, 16000 * (window.__fastUI ? 0.4 : 1)); if (!alive()) return;
    addTrust(c.trust); addTension(c.tension);
    await typeLine(c.reply); if (!alive()) return;
    talkActive = false;
    tipEl.textContent = 'نکته: ' + c.tip; tipEl.hidden = false;
    await sleep(3800); if (!alive()) return;
    dialog.hidden = true; showPip(null);
  }
  async function hijackEvent(tok) {
    state.active = true; $('topbar').hidden = false; setMeters();
    hijacker.group.visible = true; hijacker.enter = 0;
    warn('هشدار: ربایند وارد کابین شد!', 2600); blip(300, 0.3); setTimeout(() => blip(300, 0.3), 400);
    cutTo('cabin'); await sleep(2300); if (tok !== run) return;
    cutTo('hjA'); await sleep(1700); if (tok !== run) return;
    cutTo('fp');
    showHint('آرام بمان و پرواز را ادامه بده. از میان دروازه‌های طلایی بگذر و هم‌زمان با ربایند حرف بزن.', 7000);
  }
  async function mainFlow(tok) {
    const alive = () => tok === run;
    spawnTakeoff(); mode = 'takeoff'; gateIdx = 0; gatePassed = 0; setGatesOn(false);
    gates.forEach(g => { g.state = 0; g.prevSide = undefined; });
    hijacker.group.visible = false; hijacker.enter = 1; attendant.group.position.set(-0.1, 0, 1.55);
    $('hud').hidden = false; $('hud').classList.add('fp'); $('topbar').hidden = true; if (isTouch) $('touch').hidden = false;
    viewIdx = 0; curShot = null; cutTo('fp', false); blink();
    await waitFor(() => !ac.onGround && ac.gearPos < 0.2 && ac.y > 120); if (!alive()) return;
    clearHint(); mode = 'cruise'; setGatesOn(true);
    showHint('عالی! حالا دروازه‌های طلایی را دنبال کن (به ◆ نگاه کن) و ارتفاع بگیر.', 7000);
    await waitFor(() => gateIdx >= 1); if (!alive()) return;
    await hijackEvent(tok); if (!alive()) return;
    for (let i = 0; i < scenes.length; i++) {
      if (i > 0) { await waitFor(() => gateIdx >= [1, 2, 3, 5][i]); if (!alive()) return; }
      await runScene(i, tok); if (!alive()) return;
    }
    await waitFor(() => gateIdx >= ROUTE.length - 1); if (!alive()) return;
    landKind = state.trust >= gameInfo.winTrust ? 'good' : 'neutral';
    showPip('hijacker'); dialog.hidden = false; tipEl.hidden = true; choicesBox.innerHTML = ''; whoEl.textContent = 'ربایند'; talkActive = true;
    await typeLine(finale[landKind]); await sleep(1500); if (!alive()) return;
    talkActive = false; dialog.hidden = true; showPip(null);
  }
  function beginFinal() {
    if (mode !== 'cruise') return;
    mode = 'land'; $('ils').hidden = false; for (const k in called) delete called[k];
    showHint(isTouch ? 'مسیر فرود: دکمه‌ی «چرخ» را بزن تا چرخ‌ها پایین بیایند، «فلپ» را باز کن و سرعت را حدود ۱۵۰ گره نگه دار.' : 'مسیر فرود: کلید G (یا دکمه‌ی «چرخ‌ها» سمت راست) برای پایین‌آوردن چرخ‌ها، F برای فلپ؛ سرعت حدود ۱۵۰ گره.', 12000);
  }
  const called = {};

  function endGame(win, title, text, reason) {
    mode = 'end'; talkActive = false; speaking = false; state.active = false;
    const e = $('end'); e.className = 'overlay ' + (win ? 'win' : 'lose'); e.hidden = false;
    $('end-title').textContent = title; $('end-text').textContent = text; $('end-reason').textContent = reason || '';
    $('end-stats').textContent = (touch ? ('سرعت لمس باند: ' + fa(touch.kt) + ' گره | نرخ نزول: ' + fa(touch.fpm) + ' فوت/دقیقه | ') : '') +
      'دروازه‌ها: ' + fa(gatePassed) + ' | اعتماد: ' + fa(state.trust) + ' | تنش: ' + fa(state.tension);
    dialog.hidden = true; $('touch').hidden = true; $('ils').hidden = true; clearHint(); showPip(null); $('wp').hidden = true; hctx.clearRect(0, 0, innerWidth, innerHeight);
  }
  function failGame(reason) {
    if (mode === 'end') return;
    const tok = run; mode = 'end'; ac.v *= 0.3;
    fade.style.transition = 'opacity 1.1s'; fade.style.opacity = '1';
    setTimeout(() => {
      if (tok !== run) return; fade.style.opacity = '0';
      if (reason === 'tension') endGame(false, endings.fail.title, endings.fail.text, results.reasons.tension);
      else endGame(false, results.fail.title, results.fail.text, results.reasons[reason] || '');
    }, 1200);
  }
  function winGame() {
    if (mode === 'end') return;
    const r = state.trust >= gameInfo.winTrust ? results.win_good : results.win_neutral;
    const tok = run; mode = 'end'; setTimeout(() => { if (tok === run) endGame(true, r.title, r.text, ''); }, 700);
  }

  // ---------- قواعد برخورد، فرود و پایداری ----------
  function checkGround() {
    if (mode === 'intro' || mode === 'end') return;
    const off = lerp(BELLY_OFF, GEAR_OFF, ac.gearPos);
    if (mode === 'takeoff' && ac.onGround && (Math.abs(ac.x - DEP.x) > RWY.w + 14 || ac.z < DEP.z - RWY.half)) return failGame('toff');
    if (mode === 'roll') {
      ac.y = off; if (Math.abs(ac.x) > RWY.w + 10) return failGame('off');
      if (ac.z < -RWY.half - 10) return failGame('overshoot'); if (ac.v < 7) winGame(); return;
    }
    if (ac.onGround || ac.y - off > ac.groundH || ac.vs > 0.2) return;
    const sink = -ac.vs, yawErr = Math.abs(wrapPI(ac.yaw)) * R2D, bank = Math.abs(ac.bank) * R2D;
    const onRwy = Math.abs(ac.x) <= RWY.w - 2 && ac.z <= RWY.half && ac.z >= -RWY.half;
    const onDep = Math.abs(ac.x - DEP.x) <= RWY.w - 2 && ac.z <= DEP.z + RWY.half && ac.z >= DEP.z - RWY.half;
    if (mode === 'takeoff') { if (onDep && sink < 5) { ac.onGround = true; ac.y = off; ac.vs = 0; return; } return failGame('ground'); }
    if (mode === 'land') {
      if (ac.z > RWY.half && Math.abs(ac.x) < 500) return failGame('short');
      if (!onRwy) return failGame('off');
      if (ac.gearPos < 0.95) return failGame('gear');
      if (sink > 6.5) return failGame('hard'); if (ac.v > 98) return failGame('fast');
      if (bank > 12 || yawErr > 15) return failGame('side');
      touch = { kt: ac.v * KT, fpm: Math.max(0, sink) * FPM };
      ac.onGround = true; mode = 'roll'; ac.y = off; ac.vs = 0;
      cutTo(Math.random() < 0.5 ? 'tower' : 'chase'); blink(); showPip(null); $('ils').hidden = true; clearHint();
      warn(sink < 3 ? 'فرود نرم!' : 'فرود سالم', 2400); return;
    }
    failGame('ground');
  }
  function rules(dt) {
    if (!state.active || mode === 'end' || (mode !== 'cruise' && mode !== 'land')) return;
    const agl = ac.y - ac.groundH, stall = 52 - ac.flapsPos * 4;
    const unsafe = Math.abs(ac.bank) > 52 * D2R || ac.v > 212 || ac.v < stall + 1 || (mode === 'cruise' && agl < 150);
    addTension(unsafe ? 2.4 * dt : -0.2 * dt);
    if (state.tension < 8) state.tension = 8;
  }
  function takeoffHints() {
    let h;
    if (ac.onGround && ac.throttle < 85 && ac.v < 30) h = isTouch ? 'گاز را تا آخر بالا بکش (لغزنده‌ی سمت راست).' : 'گاز را تا آخر بده: کلید W را نگه دار.';
    else if (ac.onGround) h = isTouch ? 'سرعت که به حدود ۱۳۰ گره رسید، جوی‌استیک را بالا ببر تا دماغه بلند شود.' : 'سرعت که به حدود ۱۳۰ گره رسید، کلید ↑ را بزن تا دماغه بلند شود.';
    else if (ac.gearPos > 0.1) h = isTouch ? 'چرخ‌ها را جمع کن (دکمه‌ی «چرخ»).' : 'عالی! چرخ‌ها را جمع کن: کلید G.';
    else h = 'صعود کن... ارتفاع بگیر.';
    if (h !== curHint) { curHint = h; showHint(h, 0); }
  }

  // ---------- نمایشگر سرِ بالا (HUD) و نشانگرها ----------
  function drawHUD2D() {
    const W = window.innerWidth, H = window.innerHeight; hctx.clearRect(0, 0, W, H);
    if (curShot !== SH.fp || mode === 'intro' || mode === 'end') return;
    const f = (H / 2) / Math.tan(camera.fov * D2R / 2), cx = W / 2, cy = H * 0.47, col = '#8dff9f';
    hctx.strokeStyle = col; hctx.fillStyle = col; hctx.lineWidth = 2; hctx.shadowColor = 'rgba(0,0,0,.8)'; hctx.shadowBlur = 4;
    hctx.font = '600 13px "Noto Kufi Arabic", monospace'; hctx.textAlign = 'center';
    hctx.save(); hctx.translate(cx, cy); hctx.rotate(-ac.bank);
    for (let a = -10; a <= 10; a += 5) {
      const y = -f * Math.tan(a * D2R - ac.pitch); if (Math.abs(y) > H * 0.4) continue;
      const half = a === 0 ? W * 0.28 : (a % 10 === 0 ? 70 : 38);
      hctx.beginPath(); hctx.moveTo(-half, y); hctx.lineTo(-20, y); hctx.moveTo(20, y); hctx.lineTo(half, y);
      if (a === 0) { hctx.moveTo(-half, y); hctx.lineTo(half, y); }
      if (a !== 0) { hctx.moveTo(-half, y); hctx.lineTo(-half, y + (a > 0 ? 8 : -8)); hctx.moveTo(half, y); hctx.lineTo(half, y + (a > 0 ? 8 : -8)); }
      hctx.stroke();
      if (a !== 0 && a % 10 === 0) { hctx.fillText(String(Math.abs(a)), -half - 16, y + 4); hctx.fillText(String(Math.abs(a)), half + 16, y + 4); }
    }
    hctx.restore();
    // نماد هواپیما و بردار مسیر
    const gam = Math.asin(clamp(ac.vs / Math.max(ac.v, 20), -0.6, 0.6)), fy = cy - f * Math.tan(gam - ac.pitch);
    hctx.beginPath(); hctx.arc(cx, clamp(fy, 40, H - 40), 9, 0, 7); hctx.moveTo(cx - 24, clamp(fy, 40, H - 40)); hctx.lineTo(cx - 9, clamp(fy, 40, H - 40)); hctx.moveTo(cx + 9, clamp(fy, 40, H - 40)); hctx.lineTo(cx + 24, clamp(fy, 40, H - 40)); hctx.moveTo(cx, clamp(fy, 40, H - 40) - 9); hctx.lineTo(cx, clamp(fy, 40, H - 40) - 17); hctx.stroke();
    hctx.strokeStyle = '#ffd24a'; hctx.beginPath(); hctx.moveTo(cx - 14, cy); hctx.lineTo(cx - 5, cy); hctx.moveTo(cx + 5, cy); hctx.lineTo(cx + 14, cy); hctx.stroke(); hctx.strokeStyle = col;
    // سرعت و ارتفاع و جهت
    const agl = Math.max(0, ac.y - ac.groundH);
    const bx = Math.max(60, W * 0.2), by = cy;
    box2(bx - 40, by - 14, 80, 28, fa(ac.v * KT), 'سرعت (گره)');
    box2(W - bx - 40, by - 14, 80, 28, fa(ac.y * FT), 'ارتفاع (فوت)');
    box2(W - bx - 40, by + 26, 80, 22, (ac.vs >= 0 ? '+' : '') + fa(ac.vs * FPM), 'نرخ');
    box2(cx - 28, 104, 56, 24, fa(((-ac.yaw * R2D) % 360 + 360) % 360), 'جهت');
    if (agl < 150 && !ac.onGround) { hctx.fillStyle = '#ffd24a'; hctx.fillText('RA ' + fa(agl * FT), cx, cy + f * 0.55); }
  }
  function box2(x, y, w, h, txt, lab) {
    hctx.strokeStyle = '#8dff9f'; hctx.strokeRect(x, y, w, h); hctx.fillStyle = '#8dff9f'; hctx.font = '700 15px "Noto Kufi Arabic", monospace'; hctx.textAlign = 'center';
    hctx.fillText(txt, x + w / 2, y + h / 2 + 5); hctx.font = '500 10px "Noto Kufi Arabic", sans-serif'; hctx.fillText(lab, x + w / 2, y - 4);
  }
  const wpEl = $('wp'), wpD = $('wp-d'), flare = $('flare'), tv = V3(0, 0, 0);
  const rwEl = $('rw'), rwD = $('rw-d');
  function project(v, el, dEl, label) {
    const W = window.innerWidth, H = window.innerHeight; tv.copy(v).project(camera);
    if (tv.z > 1) { tv.x = -tv.x; tv.y = -tv.y; }
    const m = Math.max(Math.abs(tv.x) / 0.86, Math.abs(tv.y) / 0.8); if (m > 1) { tv.x /= m; tv.y /= m; }
    el.hidden = false; el.style.left = ((tv.x * 0.5 + 0.5) * W) + 'px'; el.style.top = ((-tv.y * 0.5 + 0.5) * H) + 'px';
    const d = Math.hypot(ac.x - v.x, ac.y - v.y, ac.z - v.z); dEl.textContent = label + fa(d / 100).replace(/(.*)(.)$/, '$1٫$2') + ' کم';
  }
  const rwPoint = V3(0, 25, RWY.touch + 150);
  function updateWaypoint() {
    const fp = curShot === SH.fp && mode !== 'end' && gatesOn;
    if (fp && gateIdx < gates.length) project(gates[gateIdx].c, wpEl, wpD, ''); else wpEl.hidden = true;
    const dRw = Math.hypot(ac.x, ac.z - RWY.touch);
    if (fp && (mode === 'cruise' || mode === 'land') && dRw > 1300) project(rwPoint, rwEl, rwD, 'فرودگاه مقصد ');
    else rwEl.hidden = true;
  }
  function updateFlare() {
    if (curShot !== SH.fp && curShot !== SH.chase) { flare.style.opacity = 0; return; }
    tv.copy(camera.position).addScaledVector(SUN_DIR, 1000).project(camera);
    const W = window.innerWidth, H = window.innerHeight;
    if (tv.z > 1 || Math.abs(tv.x) > 1.2 || Math.abs(tv.y) > 1.2) { flare.style.opacity = 0; return; }
    const sx = (tv.x * 0.5 + 0.5) * W, sy = (-tv.y * 0.5 + 0.5) * H; flare.style.opacity = 0.85;
    const is = flare.children; [0.0, 0.45, 0.9].forEach((k, i) => { is[i].style.left = lerp(sx, W / 2, k) + 'px'; is[i].style.top = lerp(sy, H / 2, k) + 'px'; });
  }

  let hudN = 0;
  function updateHUD(dt) {
    if (warnTimer > 0) { warnTimer -= dt; if (warnTimer <= 0) warnEl.classList.remove('on'); }
    if (hintTimer > 0) { hintTimer -= dt; if (hintTimer <= 0) hintEl.hidden = true; }
    let alarm = false;
    const off = lerp(BELLY_OFF, GEAR_OFF, ac.gearPos), agl = ac.y - off - ac.groundH;
    if (mode === 'cruise' || mode === 'land') {
      if (!ac.onGround && ac.v < 52 - ac.flapsPos * 4 + 6) { alarm = true; warn('سرعت کم! (خطر واماندگی)', 900); }
      if (mode === 'cruise' && agl < 150) { alarm = true; warn('ارتفاع کم است!', 900); }
      if (ac.v > 205) { alarm = true; warn('سرعت زیاد است!', 900); }
    }
    if (mode === 'land') {
      if (agl < 300 && ac.gearPos < 0.9 && ac.z < RWY.half + 3000) { alarm = true; warn(isTouch ? 'چرخ‌ها را پایین بیاور! (دکمه‌ی «چرخ»)' : 'چرخ‌ها را پایین بیاور! (کلید G)', 900); }
      if (agl < 60 && ac.vs < -7) { alarm = true; warn('نرخ نزول زیاد!', 900); }
      const ft = agl * FT;
      if (ft < 520 && !called.a) { called.a = 1; warn('۵۰۰ فوت', 1400); }
      if (ft < 120 && !called.b) { called.b = 1; warn('فلر! دماغه را کمی بالا بیاور', 1800); }
    }
    alarmEl.classList.toggle('on', alarm || (state.active && state.tension >= 85));
    if ((++hudN % 4) !== 0 || mode === 'intro') return;
    $('h-spd').textContent = fa(ac.v * KT); $('h-alt').textContent = fa(Math.max(0, ac.y) * FT);
    $('h-thr').textContent = fa(ac.throttle) + '٪'; $('h-flp').textContent = fa(Math.round(ac.flapsPos));
    $('h-gear').textContent = ac.gearPos > 0.95 ? 'پایین' : (ac.gearPos < 0.05 ? 'بالا' : '...');
    $('h-gate').textContent = fa(Math.min(gateIdx + 1, gates.length)) + '/' + fa(gates.length);
    $('h-gear').parentNode.classList.toggle('bad', mode === 'land' && agl < 300 && ac.gearPos < 0.9);
    if (window.__thrFill) window.__thrFill(ac.throttle);
    const showCtl = mode === 'takeoff' || mode === 'cruise' || mode === 'land' || mode === 'roll';
    $('ctl').hidden = !showCtl;
    if (showCtl) {
      const gtxt = ac.gearPos > 0.95 ? 'پایین ✓' : (ac.gearPos < 0.05 ? 'بالا' : 'در حال حرکت...');
      $('c-gear').textContent = gtxt; $('c-flaps').textContent = fa(Math.round(ac.flaps));
      const dRw = Math.hypot(ac.x, ac.z - RWY.touch), needGear = mode === 'land' && ac.gearT < 0.5 && (agl < 700 || dRw < 9000);
      const needFlap = mode === 'land' && Math.round(ac.flaps) < 1 && dRw < 7000;
      $('c-gear-b').classList.toggle('need', needGear); $('c-flaps-b').classList.toggle('need', needFlap);
      const tg = document.querySelector('#right button[data-k=gear]'), tf = document.querySelector('#right button[data-k=flaps]');
      if (tg) { tg.classList.toggle('need', needGear); tg.textContent = ac.gearT ? 'چرخ ▼' : 'چرخ ▲'; }
      if (tf) { tf.classList.toggle('need', needFlap); tf.textContent = 'فلپ ' + fa(Math.round(ac.flaps)); }
    }
    if (mode === 'land') {
      const dist = ac.z - RWY.touch, des = Math.max(0, dist) * Math.tan(RWY.glide * D2R), dev = ac.y - GEAR_OFF - des;
      $('ils-vd').style.top = (60 - clamp(dev / 60, -1, 1) * 54) + 'px';
      $('ils-hd').style.left = (60 + clamp(ac.x / 120, -1, 1) * 54) + 'px';
      $('h-dist').textContent = fa(Math.max(0, dist) / 100).replace(/(.*)(.)$/, '$1٫$2') + ' کم';
      const a = Math.atan2(Math.max(1, ac.y - 2), Math.max(1, Math.hypot(ac.x + 54, ac.z - (RWY.touch + 80)))) * R2D;
      [-0.75, -0.25, 0.25, 0.75].forEach((th, i) => papi[i].material.color.set(a > RWY.glide + th ? 0xffffff : 0xff2a1a));
    }
  }

  // ---------- انیمیشن شخصیت‌ها ----------
  function animatePeople(dt) {
    const k = Math.min(1, dt * 3);
    for (const p of [pilot, copilot, hijacker, attendant]) p.torso.scale.y = 1 + 0.012 * Math.sin(t * 1.8 + p.group.position.x);
    if (hijacker.enter < 1) {
      hijacker.enter = Math.min(1, hijacker.enter + dt / 1.8); const e = 1 - Math.pow(1 - hijacker.enter, 3);
      hijacker.group.position.z = lerp(3.0, 1.05, e); attendant.group.position.x += (-0.95 - attendant.group.position.x) * k; attendant.group.position.z += (1.25 - attendant.group.position.z) * k;
    }
    const sp = speaking && talkActive;
    hijacker.jaw.scale.y = sp ? 0.4 + 1.3 * Math.abs(Math.sin(t * 16)) : 0.5;
    hijacker.neck.rotation.x = sp ? 0.06 * Math.sin(t * 5) : 0;
    hijacker.armL.p.rotation.x = 0.25 + (sp ? 0.5 * Math.sin(t * 2.7) : 0.04 * Math.sin(t));
    hijacker.armR.p.rotation.x = 0.3 + (sp ? 0.55 * Math.sin(t * 2.2 + 1) : 0.04 * Math.cos(t));
    hijacker.armL.fore.rotation.x = sp ? 0.6 + 0.4 * Math.sin(t * 3.1) : 0.15;
    hijacker.armR.fore.rotation.x = sp ? 0.6 + 0.4 * Math.sin(t * 2.4) : 0.15;
    pilot.neck.rotation.y += ((talkActive ? -0.95 : 0.12 * Math.sin(t * 0.5)) - pilot.neck.rotation.y) * k;
    copilot.neck.rotation.y += ((talkActive ? 0.85 : -0.1 * Math.sin(t * 0.4)) - copilot.neck.rotation.y) * k;
    attendant.neck.rotation.y += ((talkActive ? 0.3 : 0) - attendant.neck.rotation.y) * k;
    yokes.forEach(y => { y.rotation.z += ((-inp.bank * 0.7) - y.rotation.z) * k; y.position.z += ((-0.5 + inp.pitch * 0.07) - y.position.z) * k; });
    levers.forEach(l => { l.position.z = -0.25 - ac.throttle / 100 * 0.45; });
    warnLights.forEach((l, i) => { l.visible = ((Math.floor(t * 2 + i) % 3) !== 0); });
  }

  // ---------- حلقه‌ی اصلی ----------
  let last = performance.now(), fN = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    const steps = window.__fast || 1;
    for (let si = 0; si < steps; si++) {
      readInput();
      if (mode !== 'end') stepFlight(dt); else stepFlight(dt * 0.2);
      checkGround(); updateGates(); rules(dt); pollWaiters();
      if (si) t += dt;
    }
    if (mode === 'takeoff') takeoffHints();
    applyPlaneTransform(); animatePeople(dt);
    if (curInterior && (++fN % 3) === 0) { drawPFD(ac.pitch, ac.bank, ac.v, ac.y, ac.vs); if (fN % 9 === 0) drawEICAS(); }
    const fi = Math.floor(t * 4) % flashers.length;
    flashers.forEach((m, i) => { m.visible = (i === fi || i === (fi + 1) % flashers.length); });
    beacon.visible = (Math.floor(t * 1.2) % 2) === 0;
    gates.forEach(g => { if (g.ring.visible) g.glow.scale.setScalar(1 + 0.03 * Math.sin(t * 4)); });
    updateCamera(dt); updateArrow(dt);
    renderer.clear(); renderer.render(scene, camera); renderPIP();
    drawHUD2D(); updateWaypoint(); updateFlare(); updateHUD(dt); updateAudio();
  }

  // ---------- شروع و تلاش دوباره ----------
  function startGame() {
    initAudio(); run++; const tok = run;
    $('intro').hidden = true; $('end').hidden = true; dialog.hidden = true; showPip(null); timerEl.hidden = true;
    speaking = false; talkActive = false; clearHint(); warnEl.classList.remove('on'); fade.style.opacity = '0'; pending = null;
    mode = 'takeoff'; mainFlow(tok);
  }
  $('start').addEventListener('click', startGame);
  $('retry').addEventListener('click', startGame);
  $('game-title').textContent = gameInfo.title;
  $('game-intro').textContent = gameInfo.intro;
  $('age-note').textContent = gameInfo.ageNote;

  hijacker.enter = 1; curShot = SH.orbit;
  requestAnimationFrame(loop);

  window.__game = {
    ac, state, gates, inp, navArrow,
    get mode() { return mode; }, get gateIdx() { return gateIdx; }, get landKind() { return landKind; },
    cutTo: k => { const s = SH[k]; curShot = s; shotT = 0; }, SH,
    skipTo: gi => { gateIdx = gi; updateGateVisuals(); }, setMode: m => { mode = m; },
    jump: gi => {   // فقط برای آزمایش: قرار دادن هواپیما کمی قبل از دروازه‌ی gi
      const g = gates[gi], prev = gi ? gates[gi - 1].c : V3(DEP.x, 120, DEP.z + RWY.half - 300);
      const dir = g.c.clone().sub(prev).setY(0).normalize();
      ac.x = g.c.x - dir.x * 1300; ac.z = g.c.z - dir.z * 1300; ac.y = g.c.y; ac.yaw = Math.atan2(-dir.x, -dir.z); ac.pitch = 0; ac.bank = 0; ac.v = gi >= 5 ? 90 : 125;
      ac.onGround = false; ac.gearT = ac.gearPos = gi >= 5 ? 1 : 0; ac.flaps = ac.flapsPos = gi >= 5 ? 2 : 0; ac.throttle = gi >= 5 ? 40 : 62;
      mode = gi >= ROUTE.length ? 'land' : 'cruise'; gateIdx = gi; gates.forEach((q, i) => { q.prevSide = undefined; }); setGatesOn(true);
      state.active = true; $('topbar').hidden = false; $('hud').hidden = false; $('hud').classList.add('fp'); $('intro').hidden = true; setMeters();
      if (mode === 'land') $('ils').hidden = false; viewIdx = 0; curShot = SH.fp;
    }
  };
})();
