/* REKA — l'accueil en une seule scène.
   Les tableaux [data-scene] sont empilés dans une scène fixe ; le défilement (adouci par Lenis)
   les fait se succéder, tous sur le modèle de l'ouverture : titre coupé en deux, anneau de
   captures qui tourne au centre (gl.js), trois textes en escalier. */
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

  /* ---------- Sans scène (mouvement réduit) ---------- */

  if (!story || !stage || reduce) {
    if (story) story.classList.add("static");
    if (loader) loader.classList.add("done");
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
    if (typeof fitAll === "function" && N) fitAll();
  }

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

  var atlasImg = null, loaded = false, introStart = 0;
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
      if (img && renderer) { try { renderer.setAtlas(img, 4, 1024, 852); } catch (e) { renderer = null; root.classList.add("no-gl"); } }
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
  /* ---------- L'anneau de cartes ----------
     Un seul objet pour tout le site : l'anneau de l'ouverture. Il tourne avec le temps et le
     défilement, et se décale d'un tableau à l'autre pour laisser la place au contenu. */

  var N = 16;
  function tileOf(k) { return k % 16; }
  function base() { var w = Math.min(vh * .34, vw * (vw < 640 ? .42 : .22)); return { w: w, h: w * 852 / 1024 }; }

  /* L'anneau reste au centre ; sur téléphone il descend un peu sous le titre. */
  /* L'anneau se place dans l'espace libre entre le titre et les textes du bas, sans jamais
     les toucher : on mesure cet espace pour chaque tableau, puis on règle la taille et la
     hauteur de l'anneau pour que toutes ses cartes (quel que soit l'angle) y tiennent. */
  var GAP = 20;
  function project(c) {
    var D = (vh / 2) / Math.tan(15 * Math.PI / 180), k = D / (D - c.z);
    var hw = c.w / 2 * Math.abs(Math.cos(c.ry)) + Math.abs(Math.sin(c.ry)) * c.w * .08;
    var hh = c.h / 2 * Math.cos(c.rx) + Math.abs(Math.sin(c.ry)) * c.h * .06;
    return [(c.x - hw) * k, (c.x + hw) * k, (c.y - hh) * k, (c.y + hh) * k];
  }
  function bbox(sp) {
    var keep = spin, box = [1e9, -1e9, 1e9, -1e9];
    for (var a = 0; a < 12; a++) {
      spin = a / 12 * Math.PI * 2 / N;
      for (var k = 0; k < N; k++) {
        var r = project(ring(k, sp, 1));
        box[0] = Math.min(box[0], r[0]); box[1] = Math.max(box[1], r[1]);
        box[2] = Math.min(box[2], r[2]); box[3] = Math.max(box[3], r[3]);
      }
    }
    spin = keep;
    return box;
  }
  function fitScene(sc) {
    var sr = stage.getBoundingClientRect();
    var title = $(".hero-title", sc.node), texts = $(".hero-texts", sc.node);
    var top = title ? title.getBoundingClientRect().bottom - sr.top + GAP : vh * .2;
    var bottom = texts ? texts.getBoundingClientRect().top - sr.top - GAP : vh * .85;
    var m = parseFloat(getComputedStyle(root).fontSize) * (vw < 640 ? 1 : vw <= 1024 ? 2 : 4);
    var availW = vw - 2 * m, availH = Math.max(40, bottom - top);
    var sp = [0, 0, 1, 1];
    for (var i = 0; i < 5; i++) {
      var b = bbox(sp);
      var f = Math.min(availW / (b[1] - b[0]), availH / (b[3] - b[2]));
      sp[2] = Math.min(1.25, sp[2] * f);
      b = bbox(sp);
      sp[1] += ((top + bottom) / 2 - vh / 2 - (b[2] + b[3]) / 2) / vh;
    }
    sc.fit = sp;
  }
  function fitAll() { scenes.forEach(fitScene); }
  function spot(sc) { return (sc && sc.fit) || [0, 0, 1, 1]; }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitAll(); });
  document.addEventListener("reka:lang", function () { setTimeout(fitAll, 30); });

  var now = 0, spin = 0;
  function ring(k, sp, intro) {
    var R = Math.min(vw * .37, vh * .68) * sp[2];
    var a = k / N * Math.PI * 2 + spin;
    var tilt = -.32;
    var x = R * Math.sin(a), z0 = R * Math.cos(a);
    var y = -z0 * Math.sin(tilt) + vh * sp[1], z = z0 * Math.cos(tilt) - R * .95;
    var ii = ease(clamp(intro * 1.4 - k / N * .4));
    var b = base(), sc = lerp(.5, 1, ii) * sp[2];
    return { x: vw * sp[0] + x, y: lerp(vh * .9, y, ii), z: z, rx: tilt * .6, ry: a, rz: 0, w: b.w * sc, h: b.h * sc, o: ii * sp[3], tile: tileOf(k) };
  }

  /* ---------- Boucle ---------- */

  var cards = [];
  for (var c0 = 0; c0 < N; c0++) cards.push(null);
  var lastY = -1, lastW = 0, lastH = 0;

  function sceneT(s, y) { return (y - s.start) / s.L; }

  function frame(time) {
    now = time;
    if (lenis) lenis.raf(time);
    if (stage.clientWidth !== lastW || stage.clientHeight !== lastH) { lastW = stage.clientWidth; lastH = stage.clientHeight; layout(); }
    var y = scrollY - storyTop;
    var intro = loaded && introStart ? clamp((time - introStart) / 1600) : 0;

    /* Tableaux : visibilité et apparitions. */
    var current = null;
    scenes.forEach(function (s, i) {
      var t = sceneT(s, y);
      var w = s.w;
      var inV = i === 0 ? intro : smooth(w[0], w[1], t);
      var outV = smooth(w[2], w[3], t);
      if (i === 0 && t < 0) outV = 0;
      var on = (i === 0 ? t < w[3] + .02 : (t > w[0] - .02 && t < w[3] + .02)) && inV > 0;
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

    updateRuler(scrollY);

    /* L'anneau. */
    if (renderer) {
      spin = now * .00012 + y / vh * .55;
      var idx = 0;
      for (var i = 0; i < scenes.length; i++) if (y >= scenes[i].start) idx = i;
      var sa = scenes[idx], sb = null, m = 0;
      if (sa.t > sa.w[2] && scenes[idx + 1]) {
        sb = scenes[idx + 1];
        m = clamp((y - (sa.start + sa.w[2] * sa.L)) / (sb.start + sb.w[1] * sb.L - (sa.start + sa.w[2] * sa.L)));
      } else if (idx > 0 && sa.t < sa.w[1]) {
        sb = sa; sa = scenes[idx - 1];
        m = clamp((y - (sa.start + sa.w[2] * sa.L)) / (sb.start + sb.w[1] * sb.L - (sa.start + sa.w[2] * sa.L)));
      }
      var p0 = spot(sa), p1 = sb ? spot(sb) : p0, mm = easeIO(m);
      var sp = [lerp(p0[0], p1[0], mm), lerp(p0[1], p1[1], mm), lerp(p0[2], p1[2], mm), lerp(p0[3], p1[3], mm)];
      var poses = [];
      for (var k = 0; k < N; k++) poses.push(ring(k, sp, intro));
      renderer.draw(poses, null, clamp(velocity() * .0009, -.025, .025));
    }

    requestAnimationFrame(frame);
  }

  layout();
  if (location.hash) {
    var tgt = null;
    try { tgt = document.querySelector(location.hash); } catch (e) { tgt = null; }
    if (tgt) setTimeout(function () { var yy = tgt.getBoundingClientRect().top + scrollY; if (lenis) lenis.scrollTo(yy, { immediate: true }); else scrollTo(0, yy); }, 60);
  }
  requestAnimationFrame(frame);
})();
