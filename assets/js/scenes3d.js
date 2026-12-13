/* REKA — scènes WebGL de l'accueil (three.js, chargé seulement si besoin).
   1. L'anneau de captures de l'ouverture : il tourne seul, suit le pointeur et s'accélère au défilement.
   2. Le micro de studio XLR, construit pièce par pièce, qui tourne au défilement en quatre étapes.
   Sans WebGL, avec les animations réduites ou si le chargement échoue, les images fixes restent. */

const root = document.documentElement;
const reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
const heroStage = document.querySelector(".hero-stage");
const micSection = document.querySelector(".mic");

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function webglOk() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch (e) {
    return false;
  }
}

let threeLoad = null;
function three() {
  if (!threeLoad) {
    threeLoad = import("../vendor/three.module.min.js").then((THREE) =>
      import("../vendor/RoomEnvironment.js").then((env) => ({ THREE, RoomEnvironment: env.RoomEnvironment })));
  }
  return threeLoad;
}

/* Lance fn quand l'élément approche de l'écran. */
function whenNear(node, margin, fn) {
  if (!("IntersectionObserver" in window)) { fn(); return; }
  const io = new IntersectionObserver((entries) => {
    if (!entries[0].isIntersecting) return;
    io.disconnect();
    fn();
  }, { rootMargin: margin });
  io.observe(node);
}

/* Boucle d'animation qui ne tourne que si la scène est visible. */
function loop(node, frame) {
  let running = 0, visible = false, last = 0;
  function tick(t) {
    running = 0;
    if (!visible || document.hidden) return;
    const dt = last ? Math.min((t - last) / 1000, 0.05) : 0.016;
    last = t;
    frame(t, dt);
    running = requestAnimationFrame(tick);
  }
  function kick() { if (!running && visible && !document.hidden) { last = 0; running = requestAnimationFrame(tick); } }
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; kick(); }).observe(node);
  document.addEventListener("visibilitychange", kick);
  return kick;
}

function makeRenderer(THREE, canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

/* Le pointeur, lissé, en -0.5 … 0.5 sur l'élément. */
function pointer(node) {
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  node.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const r = node.getBoundingClientRect();
    look.tx = (e.clientX - r.left) / r.width - 0.5;
    look.ty = (e.clientY - r.top) / r.height - 0.5;
  }, { passive: true });
  node.addEventListener("pointerleave", () => { look.tx = look.ty = 0; });
  look.step = () => { look.x += (look.tx - look.x) * 0.06; look.y += (look.ty - look.y) * 0.06; };
  return look;
}

if (!reduce && webglOk()) {
  if (heroStage) whenNear(heroStage, "200px 0px", () => three().then(buildRing).catch(() => {}));
  if (micSection) whenNear(micSection, "900px 0px", () => three().then(buildMic).catch(() => root.classList.remove("mic3d")));
} else {
  root.classList.remove("mic3d");
}

/* ======================================================================
   1. Anneau de captures
   ====================================================================== */

function buildRing({ THREE }) {
  const hero = heroStage.closest(".hero");
  const canvas = heroStage.querySelector(".ring-canvas");
  if (!canvas) return;
  let renderer;
  try { renderer = makeRenderer(THREE, canvas); } catch (e) { return; }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
  const ring = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.add(ring);
  scene.add(tilt);

  /* Coins arrondis : une seule texture alpha partagée. */
  const mask = document.createElement("canvas");
  mask.width = 256; mask.height = 212;
  const g = mask.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, 256, 212);
  g.fillStyle = "#fff";
  g.beginPath();
  if (g.roundRect) g.roundRect(0, 0, 256, 212, 14); else g.rect(0, 0, 256, 212);
  g.fill();
  const alpha = new THREE.CanvasTexture(mask);

  const files = ["console-1034", "theme-synthwave", "ecran-pulse-1000", "theme-braise", "theme-glace", "spectre",
    "theme-matrix", "theme-sakura", "reglages-audio", "theme-cyberpunk", "theme-arcade", "theme-dracula", "theme-neige", "effets"];
  const loader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const R = 7.2, W = 3.3;
  const cards = [];
  let loaded = 0, dirty = false;
  files.forEach((name, i) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, alphaMap: alpha, transparent: true, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, W * 860 / 1034), mat);
    loader.load("assets/img/" + name + ".webp", (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      /* Recadrage « cover » dans la carte. */
      const ia = tex.image.width / tex.image.height, ca = 1034 / 860;
      if (ia > ca) { tex.repeat.set(ca / ia, 1); tex.offset.set((1 - ca / ia) / 2, 0); }
      else { tex.repeat.set(1, ia / ca); tex.offset.set(0, (1 - ia / ca) / 2); }
      mat.map = tex;
      mat.needsUpdate = true;
      /* L'anneau remplace les captures fixes quand la plupart des textures sont là. */
      if (++loaded === Math.ceil(files.length * 0.6)) dirty = true;
    });
    const a = (i / files.length) * Math.PI * 2;
    mesh.position.set(Math.sin(a) * R, (i % 2 ? 0.35 : -0.35), Math.cos(a) * R);
    mesh.rotation.y = a;
    ring.add(mesh);
    cards.push(mesh);
  });

  /* Ombre douce au sol. */
  const shadowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d");
    const grd = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(0,0,0,.28)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = grd; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.6, R * 2.6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.6;
  tilt.add(floor);

  let width = 0, height = 0;
  function resize() {
    const r = heroStage.getBoundingClientRect();
    width = Math.max(1, Math.round(r.width));
    height = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    /* Recule la caméra juste assez pour que l'anneau remplisse la scène, en largeur comme en hauteur. */
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const halfW = R + W / 2, halfH = (W * 860 / 1034) / 2 + R * 0.42;
    const dist = Math.max(halfH / half, halfW / (half * camera.aspect)) * 0.92 + R * 0.55;
    camera.position.set(0, dist * 0.2, dist);
    camera.lookAt(0, -1.1, 0);
  }

  const look = pointer(hero);
  let spinV = 0, angle = 0, lastY = scrollY, scrollP = 0;
  addEventListener("scroll", () => {
    const d = scrollY - lastY;
    lastY = scrollY;
    spinV += d * 0.0009;
    scrollP = clamp(scrollY / Math.max(1, hero.offsetHeight), 0, 1);
    kick();
  }, { passive: true });

  const v = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  const kick = loop(heroStage, (t, dt) => {
    look.step();
    spinV *= Math.pow(0.04, dt);
    angle += dt * 0.16 + spinV;
    ring.rotation.y = angle;
    tilt.rotation.x = 0.12 + look.y * 0.25 + scrollP * 0.35;
    tilt.rotation.z = -0.06 + look.x * 0.08;
    tilt.rotation.y = look.x * 0.35;
    tilt.position.y = Math.sin(t * 0.0008) * 0.15 - scrollP * 1.5;
    /* Les cartes de dos s'assombrissent : la profondeur se lit tout de suite. */
    camera.getWorldDirection(camDir);
    cards.forEach((c) => {
      c.getWorldDirection(v);
      const facing = -v.dot(camDir);
      const k = 0.42 + 0.58 * clamp(facing, 0, 1);
      c.material.color.setScalar(k);
      c.material.opacity = 0.55 + 0.45 * clamp(facing + 0.3, 0, 1);
    });
    renderer.render(scene, camera);
    if (dirty) { dirty = false; hero.classList.add("ring-ready"); }
  });

  resize();
  addEventListener("resize", () => { resize(); kick(); });
  kick();
}

/* ======================================================================
   2. Micro de studio XLR
   ====================================================================== */

function buildMic({ THREE, RoomEnvironment }) {
  const section = micSection;
  const stage = section.querySelector(".mic-stage");
  const canvas = section.querySelector(".mic-canvas");
  const steps = Array.from(section.querySelectorAll(".mic-steps li"));

  let renderer;
  try { renderer = makeRenderer(THREE, canvas); } catch (e) { root.classList.remove("mic3d"); return; }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 1.0;
  const camera = new THREE.PerspectiveCamera(26, 1, 0.5, 400);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  function meshTexture(size, wire, diag) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, size, size);
    g.strokeStyle = "#fff"; g.lineWidth = wire; g.lineCap = "square";
    g.beginPath();
    if (diag) {
      for (let k = -1; k <= 1; k++) {
        g.moveTo(k * size, 0); g.lineTo(k * size + size, size);
        g.moveTo(k * size + size, 0); g.lineTo(k * size, size);
      }
    } else {
      g.moveTo(size / 2, 0); g.lineTo(size / 2, size);
      g.moveTo(0, size / 2); g.lineTo(size, size / 2);
    }
    g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  }
  const outerMesh = meshTexture(128, 38, true); outerMesh.repeat.set(70, 23);
  const innerMesh = meshTexture(64, 16, false); innerMesh.repeat.set(150, 56);

  const GREEN = 0x34c759, RED = 0xe5383b;
  const M = {
    chrome: new THREE.MeshStandardMaterial({ color: 0xe9ecf2, metalness: 1, roughness: 0.12 }),
    satin: new THREE.MeshPhysicalMaterial({ color: 0x1d1d1f, metalness: 0.55, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.2 }),
    grille: new THREE.MeshStandardMaterial({ color: 0xdfe3ea, metalness: 1, roughness: 0.26, alphaMap: outerMesh, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide }),
    gauze: new THREE.MeshStandardMaterial({ color: 0x7c8290, metalness: 1, roughness: 0.48, alphaMap: innerMesh, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide }),
    gold: new THREE.MeshPhysicalMaterial({ color: 0xf3c56a, metalness: 1, roughness: 0.14, iridescence: 0.85, iridescenceIOR: 1.45, iridescenceThicknessRange: [180, 760] }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc8963f, metalness: 1, roughness: 0.3 }),
    gun: new THREE.MeshStandardMaterial({ color: 0x8d939e, metalness: 1, roughness: 0.3 }),
    black: new THREE.MeshStandardMaterial({ color: 0x0d0f13, metalness: 0.2, roughness: 0.55 }),
    rubber: new THREE.MeshPhysicalMaterial({ color: 0x0b0c0f, metalness: 0, roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
    accent: new THREE.MeshStandardMaterial({ color: GREEN, emissive: GREEN, emissiveIntensity: 2.2, metalness: 0.2, roughness: 0.3 }),
    wave: new THREE.MeshBasicMaterial({ color: 0x1d1d1f, transparent: true, opacity: 0, depthWrite: false })
  };

  const lathe = (pts, seg, mat) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg || 128), mat);
  const torus = (r, tube, mat, y) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 20, 160), mat);
    m.rotation.x = Math.PI / 2;
    m.position.y = y;
    return m;
  };
  const arc = (cx, cy, r, from, to, n) => {
    const out = [];
    for (let i = 0; i <= n; i++) { const a = from + (to - from) * (i / n); out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return out;
  };

  const tilt = new THREE.Group();
  const spin = new THREE.Group();
  tilt.add(spin);
  scene.add(tilt);

  /* Tête : grille en losanges, toile fine, anneaux chromés. */
  const R = 2.72, HC = 3.4;
  const head = new THREE.Group();
  const headProfile = (r) => [[r, 0.2], [r, HC]].concat(arc(0, HC, r, 0, Math.PI / 2, 24).slice(1)).map(([x, y]) => [Math.max(x, 0.001), y]);
  head.add(lathe(headProfile(R), 144, M.grille));
  head.add(lathe(headProfile(R - 0.16), 144, M.gauze));
  head.add(torus(R + 0.03, 0.17, M.chrome, 0.2));
  head.add(torus(R + 0.01, 0.045, M.chrome, HC));
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), M.chrome);
  finial.position.y = HC + R;
  head.add(finial);
  spin.add(head);

  /* Capsule dorée à double membrane, sur son berceau. */
  const capsule = new THREE.Group();
  capsule.position.y = 3.15;
  for (const z of [-0.24, 0.24]) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 0.05, 96), M.gold);
    disc.rotation.x = Math.PI / 2; disc.position.z = z; capsule.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.1, 20, 96), M.brass);
    ring.position.z = z; capsule.add(ring);
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 24), M.brass);
    dot.rotation.x = Math.PI / 2; dot.position.z = z * 1.15; capsule.add(dot);
  }
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.74, 1.74, 0.48, 96, 1, true), M.black);
  band.rotation.x = Math.PI / 2; capsule.add(band);
  const cradle = new THREE.Mesh(new THREE.TorusGeometry(1.98, 0.075, 16, 96, Math.PI), M.chrome);
  cradle.rotation.z = Math.PI; capsule.add(cradle);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 1.3, 24), M.chrome);
  post.position.y = -2.55; capsule.add(post);
  spin.add(capsule);

  /* Corps : col chromé, fût satiné, anneau lumineux, logo, sélecteur. */
  spin.add(lathe([[0.001, 0.12], [2.62, 0.12], [2.76, 0.02], [2.78, -0.3], [2.7, -0.52], [0.001, -0.52]], 128, M.chrome));
  spin.add(lathe([[2.66, -0.52], [2.55, -0.7], [2.5, -1.4], [2.44, -4], [2.33, -8], [2.2, -11.2], [2.16, -12], [2.08, -12.35], [1.98, -12.45], [0.001, -12.45]], 160, M.satin));
  spin.add(torus(2.53, 0.06, M.accent, -1.05));

  const badgeTex = new THREE.TextureLoader().load("assets/img/reka-mark-324.webp");
  badgeTex.colorSpace = THREE.SRGBColorSpace;
  badgeTex.anisotropy = maxAniso;
  const badge = new THREE.Mesh(
    new THREE.CylinderGeometry(2.478, 2.452, 1.12, 48, 1, true, -0.5, 1.0),
    new THREE.MeshStandardMaterial({ map: badgeTex, transparent: true, metalness: 0.3, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  badge.position.y = -3.4;
  spin.add(badge);

  const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.15, 0.2), M.black);
  switchPlate.position.set(0, -6.4, 2.33); spin.add(switchPlate);
  const nub = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.22), M.chrome);
  nub.position.set(0, -6.15, 2.45); spin.add(nub);

  /* Embase XLR mâle et fiche femelle avec son câble. */
  spin.add(lathe([[1.97, -12.35], [1.98, -13.9], [1.86, -13.98], [1.84, -12.4]], 96, M.chrome));
  const insulator = new THREE.Mesh(new THREE.CylinderGeometry(1.84, 1.84, 0.2, 64), M.black);
  insulator.position.y = -12.75; spin.add(insulator);
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i * 2 * Math.PI) / 3;
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.95, 20), M.gold);
    pin.position.set(Math.cos(a) * 0.62, -13.3, Math.sin(a) * 0.62);
    spin.add(pin);
  }
  const plug = new THREE.Group();
  plug.add(lathe([[0.001, -14.05], [1.8, -14.05], [1.84, -14.2], [1.84, -15.4], [1.72, -15.7], [1.6, -17.1], [1.3, -17.6], [0.001, -17.6]], 128, M.gun));
  for (let i = 0; i < 6; i++) plug.add(torus(1.67 - i * 0.02, 0.05, M.chrome, -15.85 - i * 0.22));
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.7, 0.18), M.chrome);
  latch.position.set(0, -14.6, 1.86); plug.add(latch);
  plug.add(lathe([[1.18, -17.55], [1.05, -18.4], [0.82, -19.6], [0.62, -20.8], [0.5, -21.6], [0.001, -21.6]], 96, M.rubber));
  for (let i = 0; i < 5; i++) plug.add(torus(1.0 - i * 0.09, 0.05, M.rubber, -18.2 - i * 0.62));
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 60, 32, 1, true), M.rubber);
  cable.position.y = -51.4; plug.add(cable);
  spin.add(plug);

  const pulses = [];
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.13, 14, 48), M.accent.clone());
    p.rotation.x = Math.PI / 2; p.visible = false;
    plug.add(p); pulses.push(p);
  }
  const waves = [];
  for (let i = 0; i < 4; i++) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(1, 0.022, 8, 128), M.wave.clone());
    w.rotation.x = Math.PI / 2; w.position.y = 3.1;
    tilt.add(w); waves.push(w);
  }

  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-7, 9, 11);
  const rimA = new THREE.DirectionalLight(0x9be7ad, 3.2); rimA.position.set(-11, 3, -9);
  const rimB = new THREE.DirectionalLight(0xffffff, 3); rimB.position.set(11, 1, -7);
  const fill = new THREE.DirectionalLight(0xffffff, 0.8); fill.position.set(8, -6, 9);
  scene.add(key, rimA, rimB, fill);

  let width = 0, height = 0, wide = true;
  function resize() {
    const r = stage.getBoundingClientRect();
    width = Math.max(1, Math.round(r.width));
    height = Math.max(1, Math.round(r.height));
    wide = width / height > 1.05;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, wide ? 2 : 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  let progress = 0, shown = -1;
  function readScroll() {
    const r = section.getBoundingClientRect();
    const run = r.height - innerHeight;
    progress = run > 0 ? clamp(-r.top / run, 0, 1) : 0;
    const step = Math.min(steps.length - 1, Math.floor(progress * steps.length * 0.999));
    if (step !== shown) {
      shown = step;
      steps.forEach((s, i) => s.classList.toggle("on", i === step));
    }
  }

  const look = pointer(stage);
  const green = new THREE.Color(GREEN), red = new THREE.Color(RED), glowColor = new THREE.Color();
  let eased = 0, first = true;

  const kick = loop(section, (t, dt) => {
    eased += (progress - eased) * (1 - Math.pow(0.0015, dt));
    look.step();
    const q = eased;
    const plugged = smooth(0.02, 0.18, q);
    const open = smooth(0.27, 0.4, q) - smooth(0.5, 0.6, q);
    const mute = smooth(0.55, 0.62, q) - smooth(0.76, 0.8, q);
    const send = smooth(0.78, 0.86, q);
    const voice = smooth(0.1, 0.2, q) * (1 - mute) * (1 - open) * (1 - send);

    spin.rotation.y = -0.65 + q * Math.PI * 2 + t * 0.00006;
    tilt.rotation.z = (wide ? 0.13 : 0.08) - q * 0.05;
    tilt.rotation.x = 0.14 - Math.sin(q * Math.PI) * 0.22 + look.y * 0.18;
    tilt.rotation.y = look.x * 0.35;
    tilt.position.y = Math.sin(t * 0.0011) * 0.18;

    head.position.y = open * 5.6;
    head.rotation.y = open * 0.6;
    capsule.position.y = 3.15 + open * 1.4;
    capsule.rotation.y = open * Math.sin(t * 0.0009) * 0.25;
    plug.position.y = -(1 - plugged) * 3.6;

    glowColor.copy(green).lerp(red, mute);
    M.accent.color.copy(glowColor);
    M.accent.emissive.copy(glowColor);
    M.accent.emissiveIntensity = 2.2 + Math.sin(t * 0.004) * 0.4 * (1 - mute);

    waves.forEach((w, i) => {
      const k = (t * 0.00042 + i / waves.length) % 1;
      const s = mix(3.1, 9.5, k);
      w.scale.set(s, s, s);
      w.material.opacity = voice * (1 - k) * 0.35;
      w.visible = w.material.opacity > 0.003;
    });
    pulses.forEach((pl, i) => {
      const k = (t * 0.00055 + i / pulses.length) % 1;
      pl.position.y = mix(-21.4, -34, k);
      pl.material.color.copy(green);
      pl.material.emissive.copy(green);
      pl.material.emissiveIntensity = 4 * send * Math.sin(k * Math.PI);
      pl.scale.setScalar(0.6 + 0.6 * Math.sin(k * Math.PI));
      pl.visible = send > 0.01;
    });

    /* Le micro à gauche sur grand écran, en haut sur téléphone. */
    const dist = (wide ? 84 : 124) * (1 - open * 0.1 + send * 0.1);
    const visH = 2 * dist * Math.tan((camera.fov * Math.PI) / 360);
    const visW = visH * camera.aspect;
    tilt.position.x = wide ? -visW * 0.2 : 0;
    const aimY = mix(-6.5, 0, open) - send * 2.5 + (wide ? 0 : -visH * 0.07);
    camera.position.set(0, aimY + 9, dist);
    camera.lookAt(0, aimY, 0);

    renderer.render(scene, camera);
    if (first) { first = false; section.classList.add("ready"); }
  });

  resize();
  readScroll();
  eased = progress;
  addEventListener("resize", () => { resize(); readScroll(); kick(); });
  addEventListener("scroll", () => { readScroll(); kick(); }, { passive: true });
  kick();
}
