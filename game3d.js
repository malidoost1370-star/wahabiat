/* ============================================================
   بازی سه‌بعدی «گفت‌وگو در ارتفاع»
   - مرحله‌ی ۱: گفت‌وگو با ربایند در کابین (دوربین بین شخصیت‌ها می‌چرخد)
   - مرحله‌ی ۲: فرود دستی روی باند (ارتفاع، سرعت، فلپ، چرخ‌ها)
   محتوای متنی در game-data.js است.
   ============================================================ */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  if (typeof THREE === 'undefined') { $('nogl').hidden = false; return; }

  // ---------- ثابت‌ها و ابزارها ----------
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, G = 9.81;
  const FT = 3.28084, KT = 1.94384, FPM = 196.85;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const fa = n => Math.round(n).toLocaleString('fa-IR');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const wrapPI = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

  const LOITER = { cx: 0, cz: 3000, r: 6000, alt: 1800 };   // مسیر دایره‌ای هنگام گفت‌وگو
  const RWY = { half: 1500, w: 28, touch: 1100, glide: 3.8 };  // باند
  const GEAR_OFF = 3.8, BELLY_OFF = 2.2;                       // فاصله‌ی مرکز هواپیما تا زمین

  // ---------- رندر ----------
  const canvas = $('gl');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true });
  } catch (e) { $('nogl').hidden = false; return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  const scene = new THREE.Scene();
  const HORIZON = 0xe0a070;
  scene.fog = new THREE.Fog(HORIZON, 4500, 75000);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 160000);
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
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

  // ---------- آسمان، خورشید، نور ----------
  const SKY_R = 100000;
  const sky = (function () {
    const geo = new THREE.SphereGeometry(SKY_R, 28, 18);
    const pos = geo.attributes.position, col = [];
    const top = new THREE.Color(0x13224a), mid = new THREE.Color(0x6a5f93);
    const hor = new THREE.Color(0xf0a86a), below = new THREE.Color(0x3a2d28);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / SKY_R;
      const c = new THREE.Color();
      if (y >= 0) {
        const t = Math.pow(y, 0.5);
        c.copy(hor).lerp(mid, clamp(t * 2, 0, 1)).lerp(top, clamp(t * 2 - 1, 0, 1));
      } else c.copy(hor).lerp(below, clamp(-y * 5, 0, 1));
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    m.renderOrder = -2; scene.add(m); return m;
  })();
  const SUN_DIR = V3(0.35, 0.07, -1).normalize();
  const sun = (function () {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,245,215,1)'); g.addColorStop(0.12, 'rgba(255,214,150,.9)');
    g.addColorStop(0.4, 'rgba(255,160,90,.25)'); g.addColorStop(1, 'rgba(255,140,80,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true }));
    s.scale.set(26000, 26000, 1); s.renderOrder = -1; scene.add(s); return s;
  })();
  scene.add(new THREE.HemisphereLight(0xffd7ae, 0x3d3226, 0.95));
  const dirLight = new THREE.DirectionalLight(0xffc48a, 0.9);
  dirLight.position.copy(SUN_DIR).multiplyScalar(1000); scene.add(dirLight);

  // ---------- زمین ----------
  (function () {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    const cols = ['#3b4a2f', '#2f3b26', '#4a4a30', '#3d4f35', '#52533a', '#2c3a2a', '#44503a'];
    for (let gx = 0; gx < 4; gx++) for (let gy = 0; gy < 4; gy++) {
      x.fillStyle = cols[(Math.random() * cols.length) | 0]; x.fillRect(gx * 64, gy * 64, 64, 64);
    }
    x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, 256); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(256, i * 64); x.stroke(); }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(500, 500); tex.anisotropy = 4;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(200000, 200000), new THREE.MeshLambertMaterial({ map: tex }));
    g.rotation.x = -Math.PI / 2; scene.add(g);
  })();

  // ---------- کوه‌ها و ابرها ----------
  const mountains = [];
  (function () {
    const mat = new THREE.MeshStandardMaterial({ color: 0x59606f, flatShading: true, roughness: 1, metalness: 0 });
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * Math.PI * 2, d = 14000 + Math.random() * 36000;
      const h = 700 + Math.random() * 2300, r = 900 + Math.random() * 2600;
      const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mat);
      const x = LOITER.cx + Math.cos(a) * d, z = LOITER.cz + Math.sin(a) * d;
      m.position.set(x, h / 2, z); m.rotation.y = Math.random() * 3; scene.add(m);
      mountains.push({ x, z, r, h });
    }
  })();
  (function () {
    const mat = new THREE.MeshLambertMaterial({ color: 0xffe0c8, transparent: true, opacity: 0.78, depthWrite: false });
    for (let i = 0; i < 46; i++) {
      const g = new THREE.Group();
      const n = 4 + ((Math.random() * 4) | 0);
      for (let k = 0; k < n; k++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(140 + Math.random() * 220, 10, 8), mat);
        s.scale.y = 0.5; s.position.set((k - n / 2) * 200 + Math.random() * 80, Math.random() * 60, Math.random() * 160);
        g.add(s);
      }
      const a = Math.random() * Math.PI * 2, d = Math.random() * 22000;
      g.position.set(LOITER.cx + Math.cos(a) * d, 700 + Math.random() * 2200, LOITER.cz + Math.sin(a) * d);
      scene.add(g);
    }
  })();

  // ---------- فرودگاه ----------
  const papi = [], flashers = [];
  let beacon;
  (function () {
    const rw = box(60, 0.2, RWY.half * 2, B(0x55575f), 0, -0.05, 0, scene);
    const white = B(0xf0f0f0);
    for (let z = -1400; z <= 1300; z += 60) box(1.2, 0.05, 30, white, 0, 0.08, z, scene);
    for (let i = 0; i < 8; i++) { const x = -26 + i * 7.4 + (i > 3 ? 4 : 0); box(2, 0.05, 26, white, x, 0.08, RWY.half - 20, scene); box(2, 0.05, 26, white, x, 0.08, -RWY.half + 20, scene); }
    [1100, 800, 500].forEach((z, k) => { for (const s of [-1, 1]) { box(3, 0.05, 22 - k * 4, white, s * (10 + k * 1.5), 0.08, z, scene); box(3, 0.05, 22 - k * 4, white, s * (15 + k * 1.5), 0.08, z, scene); } });
    box(0.5, 0.05, RWY.half * 2 - 30, white, -29, 0.08, 0, scene); box(0.5, 0.05, RWY.half * 2 - 30, white, 29, 0.08, 0, scene);
    // چراغ‌های لبه‌ی باند
    const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 1.6, 2.2), B(0xffe6a0), 2 * 61);
    const d = new THREE.Object3D(); let n = 0;
    for (let i = 0; i <= 60; i++) for (const s of [-1, 1]) { d.position.set(s * 31.5, 0.35, -RWY.half + i * 50); d.updateMatrix(); lights.setMatrixAt(n++, d.matrix); }
    scene.add(lights);
    // چراغ‌های آغاز باند (سبز) و پایان (قرمز)
    for (let i = -6; i <= 6; i++) { box(2.0, 1.2, 2.0, B(0x40ff70), i * 5, 0.6, RWY.half + 2, scene); box(2.0, 1.2, 2.0, B(0xff3030), i * 5, 0.6, -RWY.half - 2, scene); }
    // چراغ‌های چشمک‌زن مسیر نزدیک‌شدن
    for (let i = 0; i < 24; i++) { const m = box(4, 4, 4, B(0xffffff), 0, 2.2, RWY.half + 30 + i * 32, scene); flashers.push(m); box(16, 1.2, 1.2, B(0xffe6a0), 0, 1.0, RWY.half + 30 + i * 32, scene); }
    // PAPI
    for (let i = 0; i < 4; i++) { const m = box(4, 2.2, 4, B(0xffffff), -44 - i * 11, 1.2, RWY.touch + 80, scene); papi.push(m); }
    // برج و ترمینال
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(4, 5.2, 40, 12), L(0xb7b3aa)); tw.position.set(190, 20, 260); scene.add(tw);
    box(15, 6, 15, B(0x9fd0e8), 190, 43, 260, scene); box(17, 1.2, 17, L(0x444), 190, 46.5, 260, scene);
    beacon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 8), B(0xff4030)); beacon.position.set(190, 48.5, 260); scene.add(beacon);
    box(70, 16, 300, L(0x8a8c92), 240, 8, -150, scene); box(71, 1.6, 298, B(0xffd890), 240, 6, -150, scene);
    box(120, 0.2, 520, L(0x3a3a40), 150, -0.04, -150, scene);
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

  let pilot, copilot, hijacker, attendant, yokes = [], levers = [], adiTex, adiCtx;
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
    box(2.8, 0.85, 0.9, panel, 0, 0.42, -1.35, cockpit);
    const slope = box(2.6, 0.06, 0.7, panel, 0, 0.92, -1.05, cockpit); slope.rotation.x = -0.45;
    box(2.8, 0.08, 0.4, L(0x0e0f12), 0, 0.9, -1.66, cockpit);
    for (const x of [-1.3, -0.65, 0, 0.65, 1.3]) box(0.09, 1.3, 0.09, metal, x, 1.55, -1.8, cockpit);
    box(2.8, 0.12, 0.12, metal, 0, 2.1, -1.8, cockpit);
    // صفحه‌ی افق مصنوعی
    const ac = document.createElement('canvas'); ac.width = ac.height = 128; adiCtx = ac.getContext('2d'); adiTex = new THREE.CanvasTexture(ac);
    for (const x of [-0.6, 0.6]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: adiTex })); m.position.set(x, 0.99, -1.0); m.rotation.x = -1.2; cockpit.add(m); }
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), B(0x1b4a3a)); sc.position.set(0, 0.99, -1.05); sc.rotation.x = -1.2; cockpit.add(sc);
    for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.04), B(i % 2 ? 0xff5030 : 0x40e070)); l.position.set(-0.3 + i * 0.12, 1.0, -1.28); cockpit.add(l); warnLights.push(l); }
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
    hijacker.group.position.set(0.2, 0, 1.05); hijacker.group.rotation.y = 0.28; cockpit.add(hijacker.group);
    attendant = makePerson({ shirt: 0x1a2a52, pants: 0x1a2a52, skin: 0xe1b48c, hair: 0x4a2c1a, bun: true, scarf: 0xc0392b });
    attendant.group.position.set(-0.1, 0, 1.55); cockpit.add(attendant.group);
  })();

  function drawADI(pitch, bank) {
    const c = adiCtx, S = 128, R = 60;
    c.save(); c.clearRect(0, 0, S, S); c.beginPath(); c.arc(S / 2, S / 2, R, 0, 7); c.clip();
    c.translate(S / 2, S / 2); c.rotate(bank); c.translate(0, pitch * R2D * 2.2);
    c.fillStyle = '#3d74b8'; c.fillRect(-120, -240, 240, 240); c.fillStyle = '#7a5a36'; c.fillRect(-120, 0, 240, 240);
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-120, 0); c.lineTo(120, 0); c.stroke();
    for (let k = -3; k <= 3; k++) if (k) { c.beginPath(); c.moveTo(-14, -k * 22); c.lineTo(14, -k * 22); c.stroke(); }
    c.restore();
    c.strokeStyle = '#ffd24a'; c.lineWidth = 3; c.beginPath(); c.moveTo(34, 64); c.lineTo(54, 64); c.moveTo(74, 64); c.lineTo(94, 64); c.moveTo(64, 64); c.lineTo(64, 58); c.stroke();
    c.strokeStyle = '#111'; c.lineWidth = 5; c.beginPath(); c.arc(S / 2, S / 2, R, 0, 7); c.stroke();
    adiTex.needsUpdate = true;
  }

  // ---------- وضعیت پرواز ----------
  const ac = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0, v: 120, throttle: 60, flaps: 0, flapsPos: 0, gearT: 0, gearPos: 0, vs: 0, onGround: false, stallSink: 0 };
  const inp = { pitch: 0, bank: 0, thr: 0 };
  let apTimer = 0, apHold = false, apTarget = LOITER.alt, loiterAngle = 0;
  const state = { tension: 30, trust: 10 };
  let mode = 'intro';          // intro | talk | land | roll | end
  let t = 0, run = 0, speaking = false, talkActive = false;
  let touch = null;

  function resetAircraft() {
    loiterAngle = 0;
    ac.x = LOITER.cx - LOITER.r; ac.z = LOITER.cz; ac.y = LOITER.alt; ac.yaw = 0; ac.pitch = 0; ac.bank = 13 * D2R;
    ac.v = 125; ac.throttle = 62; ac.flaps = 0; ac.flapsPos = 0; ac.gearT = 0; ac.gearPos = 0; ac.vs = 0; ac.onGround = false;
    apTimer = 0; apHold = false; apTarget = LOITER.alt; touch = null;
  }
  resetAircraft();

  function stepFlight(dt) {
    // گاز
    ac.throttle = clamp(ac.throttle + inp.thr * 38 * dt, 0, 100);
    ac.flapsPos += clamp(ac.flaps - ac.flapsPos, -dt * 0.8, dt * 0.8);
    ac.gearPos += clamp(ac.gearT - ac.gearPos, -dt * 0.4, dt * 0.4);
    const stall = 52 - ac.flapsPos * 4;
    const vTarget = 45 + ac.throttle * 1.4 - ac.flapsPos * 6 - ac.gearPos * 4;
    if (ac.onGround) {
      ac.pitch += (0 - ac.pitch) * Math.min(1, dt * 2);
      ac.bank += (0 - ac.bank) * Math.min(1, dt * 4);
      ac.v = Math.max(0, ac.v - (mode === 'roll' ? 5.8 : 0) * dt);
      ac.yaw += (-wrapPI(ac.yaw) * 0.6 - inp.bank * 0.12) * dt;
      ac.x += -Math.sin(ac.yaw) * ac.v * dt; ac.z += -Math.cos(ac.yaw) * ac.v * dt;
      ac.vs = 0; return;
    }
    ac.v += ((vTarget - ac.v) * 0.22 - G * Math.sin(ac.pitch) * 0.7) * dt;
    ac.v = clamp(ac.v, 20, 230);
    ac.stallSink = ac.v < stall ? (stall - ac.v) * 0.9 : 0;

    // میل دماغه
    if (mode === 'talk' || mode === 'intro') {
      if (inp.pitch !== 0) { ac.pitch = clamp(ac.pitch + inp.pitch * 7 * D2R * dt, -15 * D2R, 15 * D2R); apTimer = 1.6; apHold = false; }
      else {
        apTimer -= dt;
        if (apTimer <= 0) {
          if (!apHold) { apTarget = ac.y; apHold = true; }
          const desVs = clamp((apTarget - ac.y) * 0.25, -9, 9);
          const target = Math.asin(clamp((desVs + ac.stallSink) / Math.max(ac.v, 40), -0.3, 0.3));
          ac.pitch += clamp(target - ac.pitch, -3 * D2R * dt, 3 * D2R * dt);
        }
      }
    } else {
      ac.pitch = clamp(ac.pitch + inp.pitch * 7 * D2R * dt, -15 * D2R, 18 * D2R);
    }
    ac.vs = ac.v * Math.sin(ac.pitch) - ac.stallSink;
    ac.y += ac.vs * dt;
    const vh = ac.v * Math.cos(ac.pitch);

    // مسیر افقی
    if (mode === 'talk' || mode === 'intro') {
      const w = vh / LOITER.r;
      ac.yaw -= w * dt; ac.bank = Math.atan(vh * w / G);
      ac.y = clamp(ac.y, 520, 3600);
    } else {
      const bt = inp.bank * 28 * D2R;
      ac.bank += clamp(bt - ac.bank, -(inp.bank ? 32 : 22) * D2R * dt, (inp.bank ? 32 : 22) * D2R * dt);
      ac.yaw -= (G * Math.tan(ac.bank) / Math.max(ac.v, 30)) * dt;
      // تلاطم به‌خاطر تنش
      const tb = state.tension / 100;
      if (tb > 0.15) {
        ac.bank += Math.sin(t * 2.3) * Math.sin(t * 0.9 + 1) * tb * 6 * D2R * dt;
        ac.pitch += Math.sin(t * 3.1 + 2) * tb * 1.6 * D2R * dt;
      }
    }
    ac.x += -Math.sin(ac.yaw) * vh * dt; ac.z += -Math.cos(ac.yaw) * vh * dt;
  }

  function applyPlaneTransform() {
    plane.position.set(ac.x, ac.y, ac.z);
    plane.rotation.set(ac.pitch, ac.yaw, -ac.bank, 'YXZ');
    const gp = ac.gearPos;
    gearGroups.forEach(g => { g.scale.y = Math.max(0.001, gp); g.visible = gp > 0.02; });
    flapMeshes.forEach(h => { h.rotation.x = ac.flapsPos / 3 * 0.6; });
  }

  // ---------- دوربین ----------
  let curShot = null, shotT = 0, curInterior = null, curFrame = null, hidePilot = false;
  const fade = $('fade');
  function blink() {
    fade.style.transition = 'none'; fade.style.opacity = '0.9';
    void fade.offsetWidth;
    fade.style.transition = 'opacity .35s'; fade.style.opacity = '0';
  }
  const SH = {
    fp:      { f: 'plane', in: true,  pos: ck(-0.6, 1.3, 0.1), look: ck(-0.6, 1.22, -8), fov: 68, hide: true },
    wide:    { f: 'plane', in: true,  pos: ck(-1.15, 1.8, 1.5), look: ck(0.1, 1.0, -0.3), fov: 64, drift: 0.04 },
    hjA:     { f: 'plane', in: true,  pos: ck(0.1, 1.5, -0.6), look: ck(0.15, 1.5, 1.1), fov: 44, drift: 0.07 },
    hjB:     { f: 'plane', in: true,  pos: ck(-0.9, 1.45, 0.8), look: ck(0.2, 1.52, 1.15), fov: 38, drift: 0.05 },
    pov:     { f: 'plane', in: true,  pos: ck(-0.6, 1.3, 0.1), look: ck(0.2, 1.5, 1.2), fov: 54, hide: true },
    pilot:   { f: 'plane', in: true,  pos: ck(0.55, 1.38, -0.9), look: ck(-0.6, 1.28, 0.15), fov: 40, drift: 0.05 },
    copilot: { f: 'plane', in: true,  pos: ck(-0.55, 1.38, -0.9), look: ck(0.6, 1.28, 0.15), fov: 40, drift: 0.05 },
    cabin:   { f: 'plane', in: true,  pos: ck(0.15, 1.5, 0.45), look: ck(-0.1, 1.45, 1.6), fov: 46, drift: 0.04 },
    orbit:   { f: 'plane', in: false, fn: tt => ({ pos: V3(Math.sin(tt * 0.3) * 54, 7 + 3 * Math.sin(tt * 0.2), Math.cos(tt * 0.3) * 54), look: V3(0, 0, -3), fov: 50 }) },
    orbitLow:{ f: 'plane', in: false, fn: tt => ({ pos: V3(Math.sin(tt * 0.25 + 2) * 36, -1.5, -22 + Math.cos(tt * 0.25 + 2) * 20), look: V3(0, 0, 4), fov: 58 }) },
    chase:   { f: 'plane', in: false, pos: V3(0, 7, 38), look: V3(0, 1, -25), fov: 58, drift: 0.0 },
    tower:   { f: 'world', in: false, fn: () => ({ pos: V3(140, 9, 760), look: V3(ac.x, ac.y, ac.z), fov: 34 }) }
  };
  function cutTo(key, withBlink, force) {
    if (window.__hold && !force) return;
    const s = SH[key]; if (!s) return;
    if (curShot !== s) { curShot = s; shotT = 0; if (withBlink !== false) blink(); }
  }
  const tmpP = V3(0, 0, 0), tmpL = V3(0, 0, 0), tmpUp = V3(0, 1, 0);
  function updateCamera(dt) {
    if (!curShot) { curShot = SH.orbit; shotT = 0; }
    const s = curShot; shotT += dt;
    const o = s.fn ? s.fn(t) : s;
    const pos = o.pos, look = o.look;
    plane.updateMatrixWorld(true);
    if (s.in !== curInterior) { exterior.visible = !s.in; cockpit.visible = s.in; curInterior = s.in; }
    pilot.group.visible = !s.hide;
    if (s.f === 'plane') { tmpP.copy(pos); plane.localToWorld(tmpP); tmpL.copy(look); plane.localToWorld(tmpL); }
    else { tmpP.copy(pos); tmpL.copy(look); }
    if (s.drift) { tmpUp.copy(tmpL).sub(tmpP).normalize(); tmpP.addScaledVector(tmpUp, Math.min(shotT * s.drift, 0.6)); }
    // لرزش دوربین بر اساس تنش
    let amp = 0;
    if (mode === 'talk' || mode === 'land') amp = clamp((state.tension - 35) / 65, 0, 1) * (s.in ? 0.035 : 0.25);
    if (amp > 0 && !reduce) tmpP.add(V3((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp));
    camera.position.copy(tmpP);
    if (s.in) camera.up.set(0, 1, 0).applyQuaternion(plane.quaternion); else camera.up.set(0, 1, 0);
    camera.lookAt(tmpL);
    const speedFov = s === SH.fp ? clamp((ac.v - 70) * 0.08, 0, 8) : 0;
    const fv = (o.fov || 60) + speedFov;
    if (Math.abs(camera.fov - fv) > 0.01) { camera.fov = lerp(camera.fov, fv, Math.min(1, dt * 5)); camera.updateProjectionMatrix(); }
    sky.position.copy(camera.position);
    sun.position.copy(camera.position).addScaledVector(SUN_DIR, 90000);
  }

  // ---------- ورودی (کیبورد و لمس) ----------
  const keys = new Set(), tbtn = new Set();
  const down = k => keys.has(k) || tbtn.has(k);
  function readInput() {
    if (window.__drive) { const d = window.__drive(ac, mode); inp.pitch = d.pitch || 0; inp.bank = d.bank || 0; inp.thr = d.thr || 0; return; }
    inp.pitch = (down('ArrowUp') || down('pitchUp') ? 1 : 0) - (down('ArrowDown') || down('pitchDown') ? 1 : 0);
    inp.bank = (down('ArrowRight') || down('bankRight') ? 1 : 0) - (down('ArrowLeft') || down('bankLeft') ? 1 : 0);
    inp.thr = (down('w') || down('W') || down('thrUp') ? 1 : 0) - (down('s') || down('S') || down('thrDown') ? 1 : 0);
  }
  function actionKey(k) {
    if (mode === 'land' || mode === 'roll') {
      if (k === 'g' || k === 'G' || k === 'gear') { ac.gearT = ac.gearT ? 0 : 1; blip(660, 0.08); }
      if (k === 'f' || k === 'F' || k === 'flaps') { ac.flaps = (Math.round(ac.flaps) + 1) % 4; blip(520, 0.08); }
    }
    if ((mode === 'land' || mode === 'roll') && (k === 'v' || k === 'V' || k === 'cam')) cycleView();
  }
  window.addEventListener('keydown', e => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!keys.has(e.key)) { keys.add(e.key); actionKey(e.key); }
    if (pending && ['1', '2', '3'].includes(e.key)) pending(parseInt(e.key, 10) - 1);
    if (nextPending && (e.key === 'Enter')) nextPending();
  });
  window.addEventListener('keyup', e => keys.delete(e.key));
  window.addEventListener('blur', () => { keys.clear(); tbtn.clear(); });
  document.querySelectorAll('#controls button').forEach(b => {
    const k = b.dataset.k;
    const press = e => { e.preventDefault(); initAudio(); b.classList.add('down'); if (['gear', 'flaps', 'cam'].includes(k)) actionKey(k); else tbtn.add(k); };
    const rel = e => { e.preventDefault(); b.classList.remove('down'); tbtn.delete(k); };
    b.addEventListener('pointerdown', press); b.addEventListener('pointerup', rel); b.addEventListener('pointerleave', rel); b.addEventListener('pointercancel', rel);
  });
  const VIEWS = ['fp', 'chase', 'tower', 'orbit']; let viewIdx = 0;
  function cycleView() { viewIdx = (viewIdx + 1) % VIEWS.length; cutTo(VIEWS[viewIdx]); }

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
    engGain.gain.value = muted ? 0 : 0.05 + ac.throttle / 100 * 0.2;
    engFilter.frequency.value = 280 + ac.throttle * 9 + ac.v;
  }
  $('snd').addEventListener('click', () => { initAudio(); muted = !muted; $('snd').textContent = muted ? 'صدا: خاموش' : 'صدا: روشن'; });

  // ---------- رابط کاربری ----------
  const lineEl = $('line'), choicesBox = $('choices'), afterBox = $('after'), tipEl = $('tip'), nextBtn = $('next'), whoEl = $('who');
  const dialog = $('dialog'), capEl = $('caption'), warnEl = $('warn'), alarmEl = $('alarm'), hintEl = $('hint');
  let pending = null, nextPending = null, typer = null, skipFn = null, warnTimer = 0, alarmTimer = 0, hintTimer = 0;

  function setMeters() {
    $('tension-fill').style.width = state.tension + '%'; $('trust-fill').style.width = state.trust + '%';
    $('tension-num').textContent = fa(state.tension); $('trust-num').textContent = fa(state.trust);
  }
  function caption(text, ms) {
    capEl.textContent = text; capEl.classList.add('on');
    return new Promise(r => setTimeout(() => { capEl.classList.remove('on'); r(); }, ms));
  }
  function warn(text, ms) { warnEl.textContent = text; warnEl.classList.add('on'); warnTimer = (ms || 1800) / 1000; }
  function showHint(text, ms) { hintEl.textContent = text; hintEl.hidden = false; hintTimer = ms / 1000; }
  function typeLine(text) {
    return new Promise(res => {
      clearInterval(typer); lineEl.textContent = ''; speaking = true;
      const done = () => { clearInterval(typer); speaking = false; skipFn = null; res(); };
      if (reduce) { lineEl.textContent = text; done(); return; }
      let i = 0; skipFn = () => { lineEl.textContent = text; done(); };
      typer = setInterval(() => { i++; lineEl.textContent = text.slice(0, i); if (i >= text.length) done(); }, 30);
    });
  }
  lineEl.addEventListener('click', () => { if (skipFn) skipFn(); });
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; }
  function pickChoice(choices) {
    return new Promise(res => {
      choicesBox.innerHTML = '';
      const arr = shuffle(choices);
      const finish = i => { pending = null; choicesBox.innerHTML = ''; res(arr[i]); };
      arr.forEach((c, i) => {
        const b = document.createElement('button'); b.className = 'choice'; b.type = 'button'; b.textContent = c.text;
        b.addEventListener('click', () => finish(i)); choicesBox.append(b);
      });
      pending = finish;
    });
  }
  function waitNext(label) {
    return new Promise(res => {
      nextBtn.textContent = label; afterBox.hidden = false;
      const go = () => { nextPending = null; afterBox.hidden = true; nextBtn.onclick = null; res(); };
      nextBtn.onclick = go; nextPending = go;
    });
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // ---------- جریان بازی ----------
  async function talkFlow(tok) {
    const alive = () => tok === run;
    mode = 'talk'; state.tension = gameInfo.startTension; state.trust = gameInfo.startTrust; setMeters();
    $('topbar').hidden = false; $('hud').hidden = false; $('ils').hidden = true;
    const ctl = $('controls'); ctl.hidden = false; ctl.className = 'talk';
    dialog.hidden = true;
    cutTo('orbit'); await caption('هواپیما بر فراز شهر است... ربایند وارد کابین شده است.', 3200); if (!alive()) return;
    const kicks = ['hjA', 'hjB'];
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i];
      cutTo('wide'); dialog.hidden = false; afterBox.hidden = true; choicesBox.innerHTML = ''; whoEl.textContent = 'ربایند'; lineEl.textContent = '';
      await sleep(900); if (!alive()) return;
      talkActive = true; cutTo(kicks[i % 2]);
      await typeLine(sc.claim); if (!alive()) return;
      cutTo('pov');
      const c = await pickChoice(sc.choices); if (!alive()) return;
      state.trust = clamp(state.trust + c.trust, 0, 100); state.tension = clamp(state.tension + c.tension, 0, 100); setMeters();
      cutTo(kicks[(i + 1) % 2]); whoEl.textContent = 'ربایند';
      await typeLine(c.reply); if (!alive()) return;
      talkActive = false;
      cutTo(c.trust > 0 ? 'copilot' : (state.tension >= 70 ? 'cabin' : 'pilot'));
      tipEl.textContent = 'نکته: ' + c.tip;
      await waitNext(i === scenes.length - 1 ? 'پایان گفت‌وگو' : 'ادامه'); if (!alive()) return;
      if (state.tension >= gameInfo.failTension) { return endGame(false, endings.fail.title, endings.fail.text, ''); }
      if (i < scenes.length - 1) { dialog.hidden = true; cutTo(i % 2 ? 'orbit' : 'orbitLow'); await sleep(2600); if (!alive()) return; }
    }
    const kind = state.trust >= gameInfo.winTrust ? 'good' : 'neutral';
    cutTo('hjA'); dialog.hidden = false; afterBox.hidden = true; choicesBox.innerHTML = ''; talkActive = true; whoEl.textContent = 'ربایند';
    await typeLine(finale[kind]); await sleep(1100); if (!alive()) return;
    talkActive = false; dialog.hidden = true;
    startLanding(kind, tok);
  }

  const called = {};
  function startLanding(kind, tok) {
    fade.style.transition = 'opacity .5s'; fade.style.opacity = '1';
    setTimeout(() => {
      if (tok !== run) return;
      mode = 'land'; landKind = kind; for (const k in called) delete called[k];
      ac.x = 0; ac.z = RWY.touch + 9300; ac.yaw = 0; ac.bank = 0; ac.pitch = -3.8 * D2R; ac.v = 92; ac.throttle = 40;
      ac.y = 9300 * Math.tan(RWY.glide * D2R) + 40; ac.flaps = 0; ac.flapsPos = 0; ac.gearT = 0; ac.gearPos = 0; ac.onGround = false;
      $('controls').className = ''; $('controls').hidden = false; $('ils').hidden = false; dialog.hidden = true;
      viewIdx = 0; curShot = null; cutTo('chase', false); blink();
      setTimeout(() => { if (tok === run && mode === 'land') cutTo('fp'); }, 2200);
      showHint('چرخ‌ها را پایین بیاور (G) و فلپ بزن (F). لوزی سبز را وسط نگه دار. نرخ نزول را کم کن.', 11000);
      fade.style.opacity = '0';
    }, 650);
  }
  let landKind = 'good';

  function endGame(win, title, text, reason) {
    mode = 'end'; talkActive = false; speaking = false;
    const e = $('end'); e.className = 'overlay ' + (win ? 'win' : 'lose'); e.hidden = false;
    $('end-title').textContent = title; $('end-text').textContent = text; $('end-reason').textContent = reason || '';
    $('end-stats').textContent = touch ? ('سرعت هنگام فرود: ' + fa(touch.kt) + ' گره  |  نرخ نزول: ' + fa(touch.fpm) + ' فوت/دقیقه  |  اعتماد: ' + fa(state.trust) + '  |  تنش: ' + fa(state.tension))
      : ('اعتماد: ' + fa(state.trust) + '  |  تنش: ' + fa(state.tension));
    dialog.hidden = true; $('controls').hidden = true; $('ils').hidden = true; hintEl.hidden = true;
  }
  function failLanding(reason) {
    if (mode === 'end') return;
    mode = 'end'; ac.v = 0;
    fade.style.transition = 'opacity 1.1s'; fade.style.opacity = '1';
    setTimeout(() => { fade.style.opacity = '0'; mode = 'land'; endGame(false, results.fail.title, results.fail.text, results.reasons[reason]); }, 1200);
  }
  function winLanding() {
    if (mode === 'end') return;
    const good = landKind === 'good'; const r = good ? results.win_good : results.win_neutral;
    setTimeout(() => endGame(true, r.title, r.text, ''), 600);
    mode = 'end';
  }

  function checkLanding() {
    // برخورد با کوه
    for (const m of mountains) {
      const d = Math.hypot(ac.x - m.x, ac.z - m.z);
      if (ac.y < m.h && d < m.r * (1 - ac.y / m.h)) return failLanding('mountain');
    }
    const off = lerp(BELLY_OFF, GEAR_OFF, ac.gearPos);
    if (!ac.onGround && ac.y - off <= 0) {
      const sink = -ac.vs, yawErr = Math.abs(wrapPI(ac.yaw)) * R2D, bank = Math.abs(ac.bank) * R2D;
      const onRwy = Math.abs(ac.x) <= RWY.w - 2 && ac.z <= RWY.half && ac.z >= -RWY.half;
      if (ac.z > RWY.half && Math.abs(ac.x) < 400) return failLanding('short');
      if (!onRwy) return failLanding('off');
      if (ac.gearPos < 0.95) return failLanding('gear');
      if (sink > 6.5) return failLanding('hard');
      if (ac.v > 98) return failLanding('fast');
      if (bank > 12 || yawErr > 15) return failLanding('side');
      touch = { kt: ac.v * KT, fpm: Math.max(0, sink) * FPM };
      ac.onGround = true; mode = 'roll'; ac.y = off;
      cutTo(Math.random() < 0.5 ? 'tower' : 'chase'); blink();
      warn(sink < 3 ? 'فرود نرم!' : 'فرود سالم', 2200);
    }
    if (mode === 'roll') {
      ac.y = lerp(BELLY_OFF, GEAR_OFF, ac.gearPos);
      if (ac.z < -RWY.half - 10) return failLanding('overshoot');
      if (ac.v < 7) winLanding();
    }
  }

  // ---------- HUD ----------
  let hudN = 0;
  function updateHUD(dt) {
    if (warnTimer > 0) { warnTimer -= dt; if (warnTimer <= 0) warnEl.classList.remove('on'); }
    if (hintTimer > 0) { hintTimer -= dt; if (hintTimer <= 0) hintEl.hidden = true; }
    let alarm = false;
    const agl = ac.y - lerp(BELLY_OFF, GEAR_OFF, ac.gearPos);
    if (mode === 'talk' && ac.y <= 540) { alarm = true; warn('ارتفاع کم است', 900); }
    if (mode === 'land') {
      if (ac.v < 52 - ac.flapsPos * 4 + 6) { alarm = true; warn('سرعت کم! (خطر واماندگی)', 900); }
      if (agl < 300 && ac.gearPos < 0.9 && ac.z < RWY.half + 3000) { alarm = true; warn('چرخ‌ها را پایین بیاور!', 900); }
      if (agl < 60 && ac.vs < -7) { alarm = true; warn('نرخ نزول زیاد!', 900); }
      const ft = agl * FT;
      if (ft < 520 && !called.a) { called.a = 1; warn('۵۰۰ فوت', 1400); }
      if (ft < 120 && !called.b) { called.b = 1; warn('فلر! دماغه را کمی بالا بیاور', 1800); }
    }
    alarmEl.classList.toggle('on', alarm || state.tension >= 85);
    if ((++hudN % 4) !== 0) return;
    if (mode === 'intro') return;
    $('h-spd').textContent = fa(ac.v * KT); $('h-alt').textContent = fa(Math.max(0, agl) * FT / (mode === 'land' || mode === 'roll' ? 1 : 1));
    $('h-vs').textContent = fa(ac.vs * FPM); $('h-hdg').textContent = fa(((-ac.yaw * R2D) % 360 + 360) % 360);
    $('h-thr').textContent = fa(ac.throttle) + '٪'; $('h-flp').textContent = fa(Math.round(ac.flapsPos));
    $('h-gear').textContent = ac.gearPos > 0.95 ? 'پایین' : (ac.gearPos < 0.05 ? 'بالا' : '...');
    $('h-spd').parentNode.classList.toggle('bad', ac.v < 52 - ac.flapsPos * 4 + 6);
    $('h-gear').parentNode.classList.toggle('bad', mode === 'land' && agl < 300 && ac.gearPos < 0.9);
    if (mode === 'land') {
      const dist = ac.z - RWY.touch, des = Math.max(0, dist) * Math.tan(RWY.glide * D2R);
      const dev = ac.y - GEAR_OFF - des;
      $('ils-vd').style.top = (60 - clamp(dev / 60, -1, 1) * 54) + 'px';
      $('ils-hd').style.left = (60 + clamp(ac.x / 120, -1, 1) * 54) + 'px';
      $('h-dist').textContent = fa(Math.max(0, dist) / 100) .replace(/(.*)(.)$/, '$1٫$2') + ' کم';
      const a = Math.atan2(Math.max(1, ac.y - 2), Math.max(1, Math.hypot(ac.x + 54, ac.z - (RWY.touch + 80)))) * R2D;
      const thr = [-0.75, -0.25, 0.25, 0.75];
      papi.forEach((m, i) => m.material.color.set(a > RWY.glide + thr[i] ? 0xffffff : 0xff2a1a));
    }
  }

  // ---------- حلقه‌ی اصلی ----------
  function animatePeople(dt) {
    const k = Math.min(1, dt * 3);
    // پیکرهای بی‌حرکت: نفس
    for (const p of [pilot, copilot, hijacker, attendant]) p.torso.scale.y = 1 + 0.012 * Math.sin(t * 1.8 + p.group.position.x);
    // ربایند
    const sp = speaking && talkActive;
    hijacker.jaw.scale.y = sp ? 0.4 + 1.3 * Math.abs(Math.sin(t * 16)) : 0.5;
    hijacker.neck.rotation.x = sp ? 0.06 * Math.sin(t * 5) : 0;
    hijacker.armL.p.rotation.x = 0.25 + (sp ? 0.5 * Math.sin(t * 2.7) : 0.04 * Math.sin(t));
    hijacker.armR.p.rotation.x = 0.3 + (sp ? 0.55 * Math.sin(t * 2.2 + 1) : 0.04 * Math.cos(t));
    hijacker.armL.fore.rotation.x = sp ? 0.6 + 0.4 * Math.sin(t * 3.1) : 0.15;
    hijacker.armR.fore.rotation.x = sp ? 0.6 + 0.4 * Math.sin(t * 2.4) : 0.15;
    // چرخش سر خلبان‌ها به سمت ربایند
    pilot.neck.rotation.y += ((talkActive ? -0.95 : 0.15 * Math.sin(t * 0.5)) - pilot.neck.rotation.y) * k;
    copilot.neck.rotation.y += ((talkActive ? 0.85 : -0.1 * Math.sin(t * 0.4)) - copilot.neck.rotation.y) * k;
    attendant.neck.rotation.y += ((talkActive ? 0.3 : 0) - attendant.neck.rotation.y) * k;
    // فرمان و اهرم گاز
    yokes.forEach(y => { y.rotation.z += ((-inp.bank * 0.7) - y.rotation.z) * k; y.position.z += ((-0.5 + inp.pitch * 0.07) - y.position.z) * k; });
    levers.forEach(l => { l.position.z = -0.25 - ac.throttle / 100 * 0.45; });
    warnLights.forEach((l, i) => { l.visible = ((Math.floor(t * 2 + i) % 3) !== 0); });
  }

  let last = performance.now(), adiN = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    readInput();
    if (mode !== 'end') stepFlight(dt); else stepFlight(dt * 0.2);
    if (mode === 'land' || mode === 'roll') checkLanding();
    applyPlaneTransform();
    animatePeople(dt);
    if (curInterior && (++adiN % 3) === 0) drawADI(ac.pitch, ac.bank);
    // چراغ‌ها
    const fi = Math.floor(t * 4) % flashers.length;
    flashers.forEach((m, i) => { m.visible = (i === fi || i === (fi + 1) % flashers.length); });
    strobe.visible = (Math.floor(t * 1.7) % 6) === 0; beacon.visible = (Math.floor(t * 1.2) % 2) === 0;
    updateCamera(dt); updateHUD(dt); updateAudio();
    renderer.render(scene, camera);
  }

  // ---------- شروع و تلاش دوباره ----------
  function startGame() {
    initAudio();
    run++; const tok = run;
    $('intro').hidden = true; $('end').hidden = true;
    resetAircraft(); curShot = null; mode = 'talk'; speaking = false; talkActive = false;
    hintEl.hidden = true; warnEl.classList.remove('on'); fade.style.opacity = '0';
    talkFlow(tok);
  }
  $('start').addEventListener('click', startGame);
  $('retry').addEventListener('click', startGame);
  $('game-title').textContent = gameInfo.title;
  $('game-intro').textContent = gameInfo.intro;
  $('age-note').textContent = gameInfo.ageNote;

  cutTo('orbit', false);
  requestAnimationFrame(loop);

  // برای آزمایش
  window.__game = { ac, state, scenes, startLanding: kind => { run++; $('intro').hidden = true; $('topbar').hidden = false; $('hud').hidden = false; mode = 'talk'; startLanding(kind, run); }, get mode() { return mode; }, cutTo: (k) => cutTo(k, false, true), SH };
})();
