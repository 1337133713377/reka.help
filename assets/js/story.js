/* REKA — l'accueil en une seule scène.
   Les tableaux [data-scene] sont empilés dans une scène fixe ; le défilement (adouci par Lenis)
   les fait se succéder. Titres lettre par lettre, cartes 3D (gl.js) qui changent de forme
   d'un tableau à l'autre, et petites démonstrations (Discord, casque, moteurs, styles). */
(function () {
  "use strict";

  var root = document.documentElement;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function lang() { return root.getAttribute("data-lang") === "en" ? "en" : "fr"; }
  function clamp(v, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, v) { var t = clamp((v - a) / (b - a || 1e-6)); return t * t * (3 - 2 * t); }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function easeIO(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  var story = $("#story");
  var stage = story && $(".story-stage", story);
  var nav = $(".nav");
  var loader = $(".loader");
  var count = loader && $("[data-count]", loader);

  /* ---------- Lettres ---------- */

  function splitChars(node) {
    var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
    var texts = [], t;
    while ((t = walker.nextNode())) {
      if (t.parentNode.closest(".mq")) continue;
      if (!t.nodeValue.trim()) continue;
      texts.push(t);
    }
    texts.forEach(function (tn) {
      var frag = document.createDocumentFragment();
      tn.nodeValue.split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        var w = document.createElement("span");
        w.className = "wd";
        Array.prototype.forEach.call(part, function (c) {
          var ch = document.createElement("span");
          ch.className = "ch";
          ch.textContent = c;
          w.appendChild(ch);
        });
        frag.appendChild(w);
      });
      tn.parentNode.replaceChild(frag, tn);
    });
    $$(".mq", node).forEach(function (m) { m.classList.add("ch"); });
  }

  /* ---------- Règle graduée ---------- */

  var ruler = $(".ruler"), ticks = [], lastTick = -1;
  if (ruler) for (var r = 0; r < 72; r++) ticks.push(ruler.appendChild(document.createElement("i")));
  function updateRuler(y) {
    if (!ticks.length) return;
    var max = root.scrollHeight - innerHeight;
    var at = Math.round(clamp(max > 0 ? y / max : 0) * (ticks.length - 1));
    if (at === lastTick) return;
    lastTick = at;
    ticks.forEach(function (tk, j) { var d = Math.abs(j - at); tk.className = d === 0 ? "at" : d < 4 ? "near" : ""; });
  }

  /* ---------- Apparitions hors de la scène ---------- */

  var ins = $$("[data-in]");
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -12% 0px" });
    ins.forEach(function (n, i) {
      var sib = n.parentNode ? $$(":scope > [data-in]", n.parentNode) : [];
      var k = sib.indexOf(n);
      if (k > 0) n.style.transitionDelay = (k * 90) + "ms";
      io.observe(n);
    });
  } else ins.forEach(function (n) { n.classList.add("in"); });

  /* ---------- Démonstrations des tableaux ---------- */

  var scenesByName = {};
  $$("[data-scene]").forEach(function (n) { scenesByName[n.getAttribute("data-scene")] = n; });

  /* Thèmes. */
  var tlist = $(".tlist"), themeItems = $$(".tlist li"), themeCap = $(".th-cap"), themeIdx = -1;
  function setTheme(i) {
    if (i === themeIdx) return;
    themeIdx = i;
    themeItems.forEach(function (li, j) { li.classList.toggle("on", j === i); li.style.setProperty("--d", Math.abs(j - i)); });
    captionTheme();
  }
  function captionTheme() { if (themeCap && themeItems[themeIdx]) themeCap.textContent = themeItems[themeIdx].getAttribute("data-" + lang()); }
  setTheme(0);

  /* Étapes de la console. */
  var stepItems = $$(".slist li"), figs = $$(".panel figure"), stepIdx = -1, figIdx = 0;
  function setStep(i, f) {
    if (i !== stepIdx) { stepIdx = i; stepItems.forEach(function (li, j) { li.classList.toggle("on", j === i); }); }
    if (f !== figIdx) { figIdx = f; figs.forEach(function (fg, j) { fg.classList.toggle("on", j === f); }); }
  }

  /* Moteurs. */
  var engNode = scenesByName.engines;
  var delays = {
    reaper: ["2 tampons ASIO + plugins", "2 ASIO buffers + plugins", .8, 2],
    reka: ["plugins seulement", "plugins only", .35, 1],
    fl: ["2 tampons ASIO + plugins", "2 ASIO buffers + plugins", .8, 3],
    apo: ["plugins seulement", "plugins only", .35, 4],
    none: ["aucun", "none", 0, 0]
  };
  var engBtns = engNode ? $$("button[data-engine]", engNode) : [];
  var engOrder = engBtns.map(function (b) { return b.getAttribute("data-engine"); });
  var engine = "reaper", engManual = false, amt = .8, amtTarget = .8;
  function setEngine(name) {
    if (!engNode || !delays[name]) return;
    engine = name;
    engBtns.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-engine") === name)); });
    $$(".eng-desc p[data-engine]", engNode).forEach(function (p) { p.classList.toggle("on", p.getAttribute("data-engine") === name); });
    var d = $("[data-delay]", engNode);
    if (d) d.textContent = delays[name][lang() === "en" ? 1 : 0];
    amtTarget = delays[name][2];
    var a = $(".ctrl-amount", engNode);
    if (a) a.style.setProperty("--amt", Math.max(.06, amtTarget));
  }
  engBtns.forEach(function (b) { b.addEventListener("click", function () { engManual = true; setEngine(b.getAttribute("data-engine")); }); });
  setEngine("reaper");

  /* Discord. */
  var syncNode = scenesByName.sync;
  var syncSteps = syncNode ? $$("[data-at]", syncNode) : [];
  var dcard = $(".discord-card"), cursor = syncNode && $(".cursor", syncNode);
  var cursorPath = [[0, 30, 70], [.22, 42, 40], [.4, 80, 66], [.55, 34, 74], [.75, 84, 62]];
  function runSync(p) {
    syncSteps.forEach(function (s) { s.classList.toggle("in", p >= parseFloat(s.getAttribute("data-at"))); });
    if (dcard) dcard.classList.toggle("muted", p >= .3 && p < .55);
    if (cursor) {
      var pt = cursorPath[0];
      cursorPath.forEach(function (c) { if (p >= c[0]) pt = c; });
      cursor.style.left = pt[1] + "%"; cursor.style.top = pt[2] + "%";
    }
  }

  /* Casque. */
  var typed = $("[data-typed]"), results = $(".hp-results"), rawPath = $(".hp-graph .raw"), curPath = $(".hp-graph .cur");
  var badges = $$("[data-badge]"), room = $("[data-room]");
  function bump(x, c, w, a) { return a * Math.exp(-Math.pow((x - c) / w, 2)); }
  function curve(k) {
    var d = "";
    for (var i = 0; i <= 80; i++) {
      var x = i / 80;
      var db = bump(x, .08, .12, 3.5) + bump(x, .42, .1, -2.6) + bump(x, .7, .06, 5.5) + bump(x, .86, .05, -4) + bump(x, .98, .06, -6);
      var y = 75 - db * 7 * k + Math.sin(x * 40) * .6 * k;
      d += (i ? "L" : "M") + (x * 400).toFixed(1) + " " + y.toFixed(1);
    }
    return d;
  }
  if (rawPath) rawPath.setAttribute("d", curve(1));
  var lastHp = -1;
  function runHp(p) {
    if (Math.abs(p - lastHp) < .002) return;
    lastHp = p;
    var model = "HD 600";
    if (typed) typed.textContent = model.slice(0, Math.round(clamp(p / .28) * model.length));
    if (results) results.classList.toggle("in", p > .3);
    if (curPath) curPath.setAttribute("d", curve(1 - ease(clamp((p - .4) / .35))));
    badges.forEach(function (b) { b.classList.toggle("on", p > (b.getAttribute("data-badge") === "eq" ? .55 : .8)); });
    if (room) room.classList.toggle("on", p > .8);
  }

  /* Styles. */
  var frames = $(".frames"), styleDesc = $("[data-style-desc]"), styleImg = $("[data-style-img]");
  function pick(group, onPick) {
    if (!group) return;
    var btns = $$(".pill", group);
    btns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        btns.forEach(function (o) { o.setAttribute("aria-pressed", String(o === btn)); });
        onPick(btn);
      });
    });
  }
  function describeStyle() {
    var on = $("[data-style-pick] .pill[aria-pressed='true']");
    if (on && styleDesc) styleDesc.textContent = on.getAttribute("data-" + lang());
  }
  pick($("[data-style-pick]"), function (b) {
    describeStyle();
    if (!styleImg) return;
    var slug = b.getAttribute("data-style");
    var src = slug === "reka" ? "assets/img/console-1034.webp" : "assets/img/styles/" + slug + ".webp";
    styleImg.classList.add("swap");
    var im = new Image();
    im.onload = im.onerror = function () { styleImg.src = src; styleImg.classList.remove("swap"); };
    im.src = src;
  });
  pick($(".seg[data-density]"), function (b) { if (frames) frames.setAttribute("data-density", b.getAttribute("data-v")); });
  pick($(".seg[data-orient]"), function (b) { if (frames) frames.setAttribute("data-orient", b.getAttribute("data-v")); });
  describeStyle();

  /* Fin : la console s'ouvre. */
  var opener = $(".opener");
  function runOpener(y, vh) {
    if (!opener) return;
    if (reduce) { opener.style.setProperty("--p", 1); opener.classList.add("done"); return; }
    var top = opener.offsetTop, span = opener.offsetHeight - vh;
    var p = span > 0 ? clamp((y - top + vh * .35) / (span + vh * .35)) : 1;
    opener.style.setProperty("--p", ease(p).toFixed(4));
    opener.classList.toggle("done", p > .97);
  }

  document.addEventListener("reka:lang", function () {
    captionTheme();
    describeStyle();
    setEngine(engine);
    lastHp = -1;
  });

  /* ---------- Sans scène (mouvement réduit) ---------- */

  if (!story || !stage || reduce) {
    if (story) story.classList.add("static");
    if (loader) loader.classList.add("done");
    runSync(1); runHp(1);
    if (opener) { opener.style.setProperty("--p", 1); opener.classList.add("done"); }
    addEventListener("scroll", function () { updateRuler(scrollY); }, { passive: true });
    return;
  }

  /* ---------- Chronologie ---------- */

  var scenes = $$("[data-scene]", stage).map(function (n, i) {
    var w = (n.getAttribute("data-w") || "0,.1,.9,1").split(",").map(parseFloat);
    var rv = $$("[data-rv]", n).map(function (e, k) {
      var own = e.getAttribute("data-rv-w");
      if (e.getAttribute("data-rv") === "chars") splitChars(e);
      return {
        el: e, chars: e.getAttribute("data-rv") === "chars" ? $$(".ch", e) : null,
        w: own ? own.split(",").map(parseFloat) : w, k: k, own: !!own, i: -1, x: -1
      };
    });
    return { node: n, name: n.getAttribute("data-scene"), len: parseFloat(n.getAttribute("data-len")) || 200, w: w, rv: rv, start: 0, L: 1, on: null, live: null };
  });
  var byName = {};
  scenes.forEach(function (s, i) { s.idx = i; byName[s.name] = s; });
  var anchors = $$(".anchor[data-for]", story);

  var vw = 1, vh = 1, storyTop = 0;
  function layout() {
    vw = stage.clientWidth || innerWidth;
    vh = stage.clientHeight || innerHeight;
    var acc = 0;
    scenes.forEach(function (s) { s.start = acc; s.L = s.len / 100 * vh; acc += s.L; });
    story.style.height = (acc + vh) + "px";
    storyTop = story.getBoundingClientRect().top + scrollY;
    anchors.forEach(function (a) {
      var s = byName[a.getAttribute("data-for")];
      if (s) a.style.top = Math.round(s.start + s.w[1] * s.L) + "px";
    });
    if (renderer) renderer.resize(vw, vh, Math.min(2, devicePixelRatio || 1));
    themeBtnsScroll();
  }

  /* Cliquer un thème ou une étape fait défiler jusqu'à lui. */
  function scrollToLocal(s, t) {
    var y = storyTop + s.start + t * s.L;
    if (lenis) lenis.scrollTo(y, { duration: 1.4 }); else scrollTo({ top: y, behavior: "smooth" });
  }
  function themeBtnsScroll() {}
  themeItems.forEach(function (li, i) {
    var b = $("button", li);
    if (b) b.addEventListener("click", function () { var s = byName.themes; if (s) scrollToLocal(s, .05 + (i + .5) / themeItems.length * .9); });
  });
  stepItems.forEach(function (li, i) {
    li.addEventListener("click", function () { var s = byName.console; if (s) scrollToLocal(s, .12 + (i + .5) / stepItems.length * .6); });
  });

  /* ---------- WebGL ---------- */

  var renderer = null;
  var canvas = $(".story-gl", stage);
  try { if (window.RekaGL && canvas) renderer = new RekaGL(canvas); } catch (e) { renderer = null; }
  if (!renderer) root.classList.add("no-gl");

  /* ---------- Lenis ---------- */

  var lenis = null;
  if (window.Lenis) {
    try { lenis = new Lenis({ lerp: .085, wheelMultiplier: 1, smoothWheel: true }); } catch (e) { lenis = null; }
  }
  function velocity() { return lenis ? lenis.velocity || 0 : 0; }

  /* Liens vers les ancres de la page. */
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    var href = a.getAttribute("href");
    var m = href.match(/^(?:\.\/|index\.html)?#(.+)$/);
    if (!m) return;
    var target = document.getElementById(m[1]);
    if (!target) return;
    e.preventDefault();
    if (history.pushState) history.pushState(null, "", "#" + m[1]);
    var y = target.getBoundingClientRect().top + scrollY - (target.classList.contains("anchor") ? 0 : 80);
    if (lenis) lenis.scrollTo(y, { duration: 1.6 }); else scrollTo({ top: y, behavior: "smooth" });
    document.body.classList.remove("menu-open");
  });

  /* ---------- Chargement ---------- */

  var atlasImg = null, photoImg = null, loaded = false, introStart = 0;
  function finishLoad() {
    if (loaded) return;
    loaded = true;
    if (count) count.textContent = "100";
    setTimeout(function () {
      if (loader) loader.classList.add("done");
      if (nav) nav.classList.remove("hide");
      introStart = performance.now();
    }, 260);
  }
  if (nav) nav.classList.add("hide");
  function loadImg(src, cb) { var im = new Image(); im.decoding = "async"; im.onload = function () { cb(im); }; im.onerror = function () { cb(null); }; im.src = src; }
  (function loadAtlas() {
    var shown = 0, real = 0;
    var tick = setInterval(function () {
      shown += (Math.min(real, 99) - shown) * .18 + .4;
      shown = Math.min(shown, real >= 100 ? 100 : 96);
      if (count) count.textContent = String(Math.floor(shown));
    }, 30);
    function done(img) {
      clearInterval(tick);
      atlasImg = img;
      if (img && renderer) { try { renderer.setAtlas(img, 6, 5); } catch (e) { renderer = null; root.classList.add("no-gl"); } }
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(finishLoad); else finishLoad();
      setTimeout(finishLoad, 1500);
    }
    var xhr = new XMLHttpRequest();
    xhr.open("GET", "assets/img/cards.webp");
    xhr.responseType = "blob";
    xhr.onprogress = function (e) { if (e.lengthComputable) real = e.loaded / e.total * 100; };
    xhr.onload = function () {
      real = 100;
      if (xhr.status >= 400 || !xhr.response) { loadImg("assets/img/cards.webp", done); return; }
      loadImg(URL.createObjectURL(xhr.response), done);
    };
    xhr.onerror = function () { loadImg("assets/img/cards.webp", done); };
    xhr.send();
    setTimeout(function () { if (!loaded) { real = 100; finishLoad(); } }, 7000);
  })();
  loadImg("assets/img/console.webp", function (im) {
    photoImg = im;
    if (im && renderer) { try { renderer.setPhoto(im); } catch (e) { /* l'image de secours reste */ } }
  });

  /* ---------- Cartes : dispositions ---------- */

  var N = 40;
  var THEME_TILES = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  function tileOf(k) { return (k * 7 + 3) % 30; }
  function base() { var w = Math.min(vh * .24, vw * (vw < 640 ? .34 : .17)); return { w: w, h: w * 1.25 }; }
  function P(x, y, z, rx, ry, rz, s, o, tile, clip) { var b = base(); return { x: x, y: y, z: z, rx: rx, ry: ry, rz: rz, w: b.w * s, h: b.h * s, o: o, tile: tile, clip: clip === undefined ? 1e5 : clip }; }

  /* Rotation d'un vecteur par les mêmes angles que la carte (Ry · Rx · Rz). */
  function rot(v, rx, ry, rz) {
    var x = v[0], y = v[1], z = v[2], c, s, t;
    c = Math.cos(rz); s = Math.sin(rz); t = x * c - y * s; y = x * s + y * c; x = t;
    c = Math.cos(rx); s = Math.sin(rx); t = y * c - z * s; z = y * s + z * c; y = t;
    c = Math.cos(ry); s = Math.sin(ry); t = x * c + z * s; z = -x * s + z * c; x = t;
    return [x, y, z];
  }

  var now = 0;
  var L = {};
  /* Anneau qui tourne (ouverture). */
  L.hero = function (k, t, intro) {
    var n = 18;
    if (k >= n) return P(0, vh * .1, -2000, 0, 0, 0, .6, 0, tileOf(k));
    var R = Math.min(vw * .34, vh * .62) * (vw < 640 ? 1.25 : 1);
    var a = k / n * Math.PI * 2 + now * .00012 + t * 1.6;
    var tilt = -.32;
    var x = R * Math.sin(a), z0 = R * Math.cos(a);
    var y = -z0 * Math.sin(tilt) + vh * (vw < 640 ? .1 : -.02), z = z0 * Math.cos(tilt) - R * .95;
    var ii = ease(clamp(intro * 1.4 - k / n * .4));
    return P(x, lerp(vh * .9, y, ii), z, tilt * .6, a, 0, lerp(.5, 1, ii), ii, tileOf(k));
  };
  /* Mur incliné coupé à mi-écran (bibliothèque). */
  L.library = function (k, t) {
    var cols = 6, b = base(), gx = b.w * 1.07, gy = b.h * 1.07;
    var c = k % cols, r = Math.floor(k / cols);
    var drift = (t - .5) * gy * 1.6;
    if (vw < 640) { cols = 4; c = k % cols; r = Math.floor(k / cols); if (r > 4) return P(0, -vh, -2400, 0, 0, 0, .5, 0, tileOf(k)); gx *= .75; gy *= .75; drift *= .5; }
    var u = (c - (cols - 1) / 2) * gx, v = (r - (vw < 640 ? 2 : 3)) * gy - drift;
    var rx = .18, ry = .62, rz = -.1;
    var p = rot([u, -v, 0], rx, ry, rz);
    var cx = vw < 640 ? 0 : -vw * .2;
    var cy = vw < 640 ? -vh * .24 : 0;
    return P(cx + p[0], cy - p[1], p[2] - b.w * 1.2, rx, ry, rz, vw < 640 ? .75 : 1, 1, tileOf(k + 5), vw < 640 ? 1e5 : vw * .5);
  };
  /* Thèmes : une disposition par thème, la carte du thème en grand. */
  function themeLayout(k, a, sub) {
    var mob = vw < 640;
    var cx = mob ? 0 : vw * .22, cy = mob ? vh * .18 : 0;
    var b = base(), feat = (k === 0);
    var big = mob ? 1.15 : 1.75;
    var tileFeat = THEME_TILES[a];
    if (feat) return P(cx, cy, 60, 0, -.12 + Math.sin(now * .0004) * .04, 0, big, 1, tileFeat);
    var j = k - 1, n = N - 1, h1 = hash(k), h2 = hash(k + 50), h3 = hash(k + 99);
    var tile = (tileFeat + 1 + j) % 30;
    switch (a % 9) {
      case 0: { // carrousel en arc derrière
        if (j >= 14) return P(cx, cy, -2400, 0, 0, 0, .5, 0, tile);
        var ang = (j - 6.5) / 14 * Math.PI * 1.1 + Math.sin(now * .0002) * .15;
        var R = b.w * 2.6;
        return P(cx + Math.sin(ang) * R, cy - b.h * .1, Math.cos(ang) * R - R - 200, 0, ang, 0, .9, .95, tile);
      }
      case 1: { // rosace : deux anneaux autour
        var ring = j < 12 ? 0 : j < 30 ? 1 : 2;
        if (ring === 2) return P(cx, cy, -2400, 0, 0, 0, .4, 0, tile);
        var cnt = ring ? 18 : 12, idx = ring ? j - 12 : j;
        var aa = idx / cnt * Math.PI * 2 + now * (ring ? -.00006 : .0001);
        var rr = b.w * (ring ? 3.1 : 2);
        return P(cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr, -300 - ring * 250, 0, 0, aa + Math.PI / 2, ring ? .7 : .8, .95, tile);
      }
      case 2: // une seule grande carte, les autres s'éloignent
        return P(cx + (h1 - .5) * vw * .8, cy + (h2 - .5) * vh, -2600 - h3 * 800, 0, 0, (h1 - .5), .8, 0, tile);
      case 3: { // rouleau autour de l'axe horizontal
        if (j >= 16) return P(cx, cy, -2400, 0, 0, 0, .5, 0, tile);
        var ar = j / 16 * Math.PI * 2 + now * .00025;
        var Rr = b.h * 2.3;
        return P(cx + (j % 2 ? 1 : -1) * b.w * .62, cy + Math.sin(ar) * Rr, Math.cos(ar) * Rr - Rr - 260, -ar, 0, 0, .85, smooth(-.9, .2, Math.cos(ar)), tile);
      }
      case 4: { // champ profond qui avance
        var zz = ((h3 + now * .00005) % 1);
        return P(cx + (h1 - .5) * vw * 1.1, cy + (h2 - .5) * vh * 1.1, lerp(-3200, 200, zz), 0, 0, (h2 - .5) * .3, .7, smooth(0, .25, zz) * (1 - smooth(.85, 1, zz)), tile);
      }
      case 5: { // pile en éventail
        if (j >= 10) return P(cx, cy, -2400, 0, 0, 0, .5, 0, tile);
        return P(cx + (j - 4.5) * b.w * .18 + b.w * .3, cy + (j - 4.5) * b.h * .05, -40 - j * 40, 0, 0, (j - 4.5) * .09, 1.2, .9, tile);
      }
      case 6: { // traînée vers le fond
        if (j >= 18) return P(cx, cy, -2400, 0, 0, 0, .5, 0, tile);
        var s = (j + 1) / 18;
        return P(cx + s * vw * .3, cy - s * vh * .35 + Math.sin(j + now * .001) * 8, -s * 2400, 0, -.3, .1, 1, 1 - s * .6, tile);
      }
      case 7: { // grille 3 × 3
        if (j >= 8) return P(cx, cy, -2400, 0, 0, 0, .5, 0, tile);
        var g = j < 4 ? j : j + 1;
        return P(cx + (g % 3 - 1) * b.w * 1.95, cy + (Math.floor(g / 3) - 1) * b.h * 1.5, -260, 0, 0, 0, .8, .95, tile);
      }
      default: { // cascade
        if (j >= 14) return P(cx, cy, -2400, 0, 0, 0, .5, 0, tile);
        var yy = (((j / 14) + now * .00006) % 1);
        return P(cx + (j % 3 - 1) * b.w * 1.25, cy + lerp(-vh * .75, vh * .75, yy), -300 - (j % 3) * 120, 0, 0, (j % 3 - 1) * .08, .8, smooth(0, .15, yy) * (1 - smooth(.85, 1, yy)), tile);
      }
    }
  }
  L.themes = function (k, t) {
    var n = THEME_TILES.length;
    var u = clamp((t - .05) / .9) * n;
    var a = Math.min(n - 1, Math.floor(u)), f = u - a;
    var p = themeLayout(k, a, f);
    if (f > .82 && a < n - 1) {
      var m = easeIO(clamp((f - .82) / .18 * 1.25 - hash(k + 7) * .25));
      p = mix(p, themeLayout(k, a + 1, 0), m);
    }
    return p;
  };
  /* Pile qui traverse la phrase. */
  L.shortcut = function (k, t) {
    if (k >= 9) return P(0, 0, -2600, 0, 0, 0, .5, 0, tileOf(k));
    var b = base();
    var x = lerp(vw * .75, -vw * .75, t) + (k - 4) * b.w * .28;
    return P(x, Math.sin(k * 1.7) * b.h * .12, -k * 30, 0, -.25, (k - 4) * .06, 1.25, 1, (k * 3 + 9) % 30);
  };
  /* Les cartes rentrent dans le panneau de la console. */
  function gather(k, o) {
    var pr = panelRect();
    return P(pr.x + (hash(k) - .5) * pr.w * .3, pr.y + (hash(k + 3) - .5) * pr.h * .3, -900, 0, 0, (hash(k + 5) - .5) * .4, .3, o, tileOf(k));
  }
  var panelEl = $(".panel");
  var pcache = null;
  function panelRect() {
    if (!pcache && panelEl) {
      var r = panelEl.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      pcache = { x: r.left - sr.left + r.width / 2 - vw / 2, y: r.top - sr.top + r.height / 2 - vh / 2, w: r.width, h: r.height };
    }
    return pcache || { x: 0, y: 0, w: vw, h: vh };
  }
  L.console = function (k) { return gather(k, 0); };
  function hidden(k) { return gather(k, 0); }

  function mix(a, b, m) {
    return {
      x: lerp(a.x, b.x, m), y: lerp(a.y, b.y, m), z: lerp(a.z, b.z, m),
      rx: lerp(a.rx, b.rx, m), ry: lerp(a.ry, b.ry, m), rz: lerp(a.rz, b.rz, m),
      w: lerp(a.w, b.w, m), h: lerp(a.h, b.h, m), o: lerp(a.o, b.o, m),
      tile: m < .5 ? a.tile : b.tile, clip: lerp(Math.min(a.clip, vw * 3), Math.min(b.clip, vw * 3), m)
    };
  }
  function poseFor(s, k, t, intro) {
    var f = s && L[s.name];
    return f ? f(k, t, intro) : hidden(k);
  }

  /* ---------- Image déformée (moteurs) ---------- */

  var modeNow = 2;

  /* ---------- Boucle ---------- */

  var cards = [];
  for (var c0 = 0; c0 < N; c0++) cards.push(null);
  var lastY = -1, lastW = 0, lastH = 0;

  function sceneT(s, y) { return (y - s.start) / s.L; }

  function frame(time) {
    now = time;
    if (lenis) lenis.raf(time);
    if (stage.clientWidth !== lastW || stage.clientHeight !== lastH) { lastW = stage.clientWidth; lastH = stage.clientHeight; pcache = null; layout(); }
    var y = scrollY - storyTop;
    var intro = loaded && introStart ? clamp((time - introStart) / 1600) : 0;

    /* Tableaux : visibilité et apparitions. */
    var current = null;
    scenes.forEach(function (s, i) {
      var t = sceneT(s, y);
      var w = s.w;
      var inV = i === 0 ? intro : smooth(w[0], w[1], t);
      var outV = i === scenes.length - 1 && t > 1 ? 1 : smooth(w[2], w[3], t);
      if (i === 0 && t < 0) outV = 0;
      var on = (i === 0 ? t < w[3] + .02 : (t > w[0] - .02 && t < w[3] + .02)) && inV > 0;
      if (i === scenes.length - 1 && t > 1) on = false;
      if (on !== s.on) { s.on = on; s.node.classList.toggle("on", on); }
      var live = on && inV > .5 && outV < .5;
      if (live !== s.live) { s.live = live; s.node.classList.toggle("live", live); }
      if (live) current = s;
      s.t = t;
      if (!on) return;
      s.rv.forEach(function (r) {
        var rw = r.w;
        var stag = r.own ? 0 : r.k * .025;
        var iv, xv;
        if (i === 0 && !r.own) iv = clamp(intro * 1.5 - r.k * .12);
        else iv = clamp((t - rw[0] - stag) / (rw[1] - rw[0] || 1e-6));
        xv = smooth(rw[2], rw[3], t);
        if (i === 0 && t < 0) xv = 0;
        if (r.chars) {
          if (Math.abs(iv - r.i) > .001) {
            r.i = iv;
            var n = r.chars.length || 1, spread = .7;
            for (var j = 0; j < r.chars.length; j++) {
              var ci = ease(clamp(iv * (1 + spread) - j / n * spread));
              r.chars[j].style.setProperty("--i", ci.toFixed(3));
            }
          }
          if (Math.abs(xv - r.x) > .001) { r.x = xv; r.el.style.setProperty("--x", xv.toFixed(3)); }
        } else if (Math.abs(iv - r.i) > .001 || Math.abs(xv - r.x) > .001) {
          r.i = iv; r.x = xv;
          r.el.style.setProperty("--i", ease(iv).toFixed(3));
          r.el.style.setProperty("--x", xv.toFixed(3));
        }
      });
    });

    /* Démonstrations. */
    var st;
    if ((st = byName.themes) && st.on) {
      var tu = clamp((st.t - .05) / .9) * themeItems.length;
      setTheme(Math.min(themeItems.length - 1, Math.max(0, Math.floor(tu))));
      if (tlist && themeItems[0]) {
        var fi = Math.min(themeItems.length - 1, Math.max(0, Math.floor(tu)));
        var fr = tu - fi, ff = fi + (fr > .82 && fi < themeItems.length - 1 ? easeIO((fr - .82) / .18) : 0);
        var step = themeItems.length > 1 ? themeItems[1].offsetTop - themeItems[0].offsetTop : 0;
        tlist.style.transform = "translateY(" + (-(ff + .5) * step + tlist.parentNode.clientHeight / 2 - themeItems[0].offsetTop).toFixed(1) + "px)";
      }
    }
    if ((st = byName.shortcut) && st.on) {
      var line = $(".short-line", st.node);
      if (line) {
        var travel = line.scrollWidth;
        line.style.transform = "translateX(" + lerp(vw * .55, -travel + vw * .3, clamp(st.t)).toFixed(1) + "px)";
      }
    }
    if ((st = byName.console) && st.on) {
      var u = clamp((st.t - .12) / .6);
      var si = Math.min(stepItems.length - 1, Math.floor(u * stepItems.length));
      setStep(si, st.t > .76 ? figs.length - 1 : si);
    }
    if ((st = byName.engines) && st.on && !engManual) {
      var ue = clamp((st.t - .12) / .76);
      var ei = Math.min(engOrder.length - 1, Math.floor(ue * engOrder.length));
      if (engOrder[ei] !== engine) setEngine(engOrder[ei]);
    }
    if ((st = byName.sync) && st.on) runSync(clamp((st.t - .08) / .8));
    if ((st = byName.hp) && st.on) runHp(clamp((st.t - .1) / .75));

    runOpener(scrollY, innerHeight);
    updateRuler(scrollY);

    /* Cartes. */
    if (renderer) {
      var poses = [];
      var idx = -1;
      for (var i = 0; i < scenes.length; i++) if (y >= scenes[i].start) idx = i;
      var a = scenes[Math.max(0, idx)];
      var bnext = null, m = 0;
      if (idx >= 0) {
        var prev = scenes[idx - 1];
        if (prev && a.t < a.w[1]) {
          var A0 = prev.start + prev.w[2] * prev.L, B0 = a.start + a.w[1] * a.L;
          m = clamp((y - A0) / (B0 - A0)); bnext = a; a = prev;
        } else if (a.t > a.w[2]) {
          var nx = scenes[idx + 1];
          var A1 = a.start + a.w[2] * a.L;
          var B1 = nx ? nx.start + nx.w[1] * nx.L : a.start + a.L;
          m = clamp((y - A1) / (B1 - A1)); bnext = nx || "end";
        }
      }
      var ta = a ? a.t : 0;
      for (var k = 0; k < N; k++) {
        var p0 = poseFor(a, k, clamp(ta), intro);
        if (bnext) {
          var mk = easeIO(clamp(m * 1.4 - (k / N) * .4));
          var p1 = bnext === "end" ? hidden(k) : poseFor(bnext, k, clamp(bnext.t), 1);
          p0 = mix(p0, p1, mk);
        }
        poses.push(p0);
      }
      if (y < 0 && scenes[0]) { /* au-dessus de la scène : rien */ }
      if (y > scenes[scenes.length - 1].start + scenes[scenes.length - 1].L) poses = [];

      /* Image des moteurs. */
      var se = byName.engines, photo = null;
      if (se && se.on) {
        var vis = smooth(se.w[0], se.w[1], se.t) * (1 - smooth(se.w[2], se.w[3], se.t));
        amt += (amtTarget - amt) * .06;
        modeNow = delays[engine][3];
        photo = { o: vis, mode: modeNow, amt: amt * (.85 + .15 * Math.sin(time * .0009)), fade: smooth(se.w[0], se.w[1] + .12, se.t), time: time * .001 };
      }
      var vel = velocity();
      renderer.draw(poses, photo, clamp(vel * .0009, -.025, .025));
    }

    requestAnimationFrame(frame);
  }

  addEventListener("resize", function () { pcache = null; });
  layout();
  if (location.hash) {
    var tgt = null;
    try { tgt = document.querySelector(location.hash); } catch (e) { tgt = null; }
    if (tgt) setTimeout(function () { var yy = tgt.getBoundingClientRect().top + scrollY; if (lenis) lenis.scrollTo(yy, { immediate: true }); else scrollTo(0, yy); }, 60);
  }
  requestAnimationFrame(frame);
})();
