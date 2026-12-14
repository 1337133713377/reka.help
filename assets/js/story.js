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

  /* Place de l'anneau pour chaque tableau : centre (en fraction de l'écran), taille, opacité. */
  var SPOT = {
    hero:     [0, -.02, 1, 1],
    library:  [-.24, 0, .82, 1],
    themes:   [.22, 0, .85, 1],
    shortcut: [0, 0, 1, 1],
    console:  [-.2, .02, .9, 1],
    engines:  [.18, .04, .82, 1],
    sync:     [.22, .2, .55, .9],
    hp:       [0, .05, .92, 1],
    pulse:    [-.05, .1, .82, 1],
    styles:   [.25, 0, .72, 1]
  };
  var SPOT_M = { hero: [0, .06, 1.08, 1], library: [0, -.24, .9, 1], themes: [0, .2, .9, 1], console: [0, -.1, .9, .6], sync: [0, -.05, .9, .5], styles: [0, .22, .9, .7] };
  function spot(s) {
    var name = s && s.name;
    if (vw < 640 && SPOT_M[name]) return SPOT_M[name];
    return SPOT[name] || [0, 0, 1, vw < 640 ? .6 : 1];
  }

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
      var last = scenes[scenes.length - 1];
      if (y > last.start + last.L) poses = [];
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
