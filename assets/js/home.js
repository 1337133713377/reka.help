/* REKA — animations de l'accueil.
   Chaque scène [data-scene] reçoit --p (0 → 1) selon le défilement ; les scènes hautes
   (data-h) gardent leur contenu épinglé pendant qu'on fait défiler. Aucune dépendance. */
(function () {
  "use strict";

  var root = document.documentElement;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function lang() { return root.getAttribute("data-lang") === "en" ? "en" : "fr"; }
  function clamp(v, a, b) { return v < (a || 0) ? (a || 0) : v > (b === undefined ? 1 : b) ? (b === undefined ? 1 : b) : v; }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function el(tag, cls, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }

  /* ---------- Ouverture ---------- */

  var hero = $(".hero");
  if (hero) requestAnimationFrame(function () { requestAnimationFrame(function () { hero.classList.add("in"); }); });

  /* ---------- Mots qui roulent entre parenthèses ---------- */

  function letters(word) {
    var s = el("span");
    Array.prototype.forEach.call(word, function (c, i) {
      var ch = el("span", "ch", s);
      ch.textContent = c === " " ? " " : c;
      ch.style.transitionDelay = (i * 35) + "ms";
    });
    return s;
  }
  $$(".roll[data-words]").forEach(function (roll, k) {
    var words = roll.getAttribute("data-words").split("|");
    var i = 0;
    roll.innerHTML = "";
    var cur = letters(words[0]);
    cur.className = "on";
    roll.appendChild(cur);
    if (reduce || words.length < 2) return;
    setTimeout(function tick() {
      if (roll.offsetParent !== null) {
        i = (i + 1) % words.length;
        var next = letters(words[i]);
        next.className = "in";
        roll.appendChild(next);
        void next.offsetWidth;
        cur.className = "out";
        next.className = "on";
        var old = cur;
        cur = next;
        setTimeout(function () { old.remove(); }, 900);
      }
      setTimeout(tick, 2600);
    }, 2200 + k * 400);
  });

  /* ---------- Règle graduée ---------- */

  var ruler = $(".ruler");
  var ticks = [];
  if (ruler) {
    for (var t = 0; t < 72; t++) ticks.push(el("i", "", ruler));
  }
  var lastTick = -1;
  function updateRuler() {
    if (!ticks.length) return;
    var max = document.documentElement.scrollHeight - innerHeight;
    var at = Math.round(clamp(max > 0 ? scrollY / max : 0) * (ticks.length - 1));
    if (at === lastTick) return;
    lastTick = at;
    ticks.forEach(function (tk, j) {
      var d = Math.abs(j - at);
      tk.className = d === 0 ? "at" : d < 4 ? "near" : "";
    });
  }

  /* ---------- Scènes ---------- */

  var scenes = [];
  function scene(name, fn, map) {
    var node = $('[data-scene="' + name + '"]');
    if (!node) return null;
    var s = { node: node, fn: fn, map: map, p: -1 };
    scenes.push(s);
    return s;
  }
  function progress(s) {
    if (reduce) return 1;
    var r = s.node.getBoundingClientRect();
    var vh = innerHeight;
    if (s.map) return clamp(s.map(r, vh));
    var total = r.height - vh;
    if (total > 1 && !reduce) return clamp(-r.top / total);
    return clamp((vh - r.top) / (vh + r.height));
  }

  /* Mosaïque inclinée de captures. */
  var shots = ["theme-synthwave", "console-1034", "theme-braise", "theme-glace", "ecran-pulse-1000", "theme-matrix",
    "theme-sakura", "theme-arcade", "spectre", "theme-cyberpunk", "theme-dracula", "reglages-audio",
    "theme-neige", "effets", "reglages-themes", "master", "reglages-interface", "interfaces-galerie"];
  var grid = $(".mosaic-grid");
  if (grid) {
    for (var m = 0; m < 42; m++) {
      var f = el("figure", "", grid);
      var img = el("img", "", f);
      img.loading = "lazy";
      img.decoding = "async";
      img.alt = "";
      img.src = "assets/img/" + shots[(m * 7 + Math.floor(m / 6)) % shots.length] + ".webp";
      f.style.setProperty("--z", Math.round(40 + 160 * Math.abs(Math.sin(m * 1.7))));
    }
  }
  scene("mosaic", function (p, n) {
    n.style.setProperty("--a", ease(clamp((p - .04) / .56)).toFixed(4));
    n.style.setProperty("--t", clamp((p - .42) / .28).toFixed(4));
  });

  /* Thèmes : la flèche descend la liste. */
  var themeScene = $('[data-scene="themes"]');
  var themeItems = $$(".tlist li");
  var themeBig = $(".tstage .big");
  var themeStage = $(".tstage");
  var themeCap = $(".tcap");
  var themeIdx = -1;
  var themeImgs = [];
  var chips = [];
  var orbit = $(".orbit");
  themeItems.forEach(function (li, i) {
    var name = li.getAttribute("data-img");
    var big = el("img", "", themeBig);
    big.src = "assets/img/theme-" + name + ".webp";
    big.alt = li.textContent.trim();
    big.loading = "lazy";
    themeImgs.push(big);
    var c = el("span", "chip", orbit || themeStage);
    var ci = el("img", "", c);
    ci.src = big.src; ci.alt = ""; ci.loading = "lazy";
    c.style.setProperty("--ang", (i * 360 / themeItems.length) + "deg");
    chips.push(c);
    li.querySelector("button").addEventListener("click", function () { goTo(themeScene, i, themeItems.length, setTheme); });
  });
  function setTheme(i) {
    if (i === themeIdx) return;
    themeIdx = i;
    themeItems.forEach(function (li, j) {
      li.classList.toggle("on", j === i);
      li.style.setProperty("--d", Math.abs(j - i));
    });
    themeImgs.forEach(function (im, j) { im.classList.toggle("on", j === i); });
    chips.forEach(function (c, j) { c.classList.toggle("on", j === i); });
    if (orbit) orbit.style.setProperty("--rot", (-i * 360 / themeItems.length) + "deg");
    captionTheme();
  }
  function captionTheme() {
    if (themeCap && themeItems[themeIdx]) themeCap.textContent = themeItems[themeIdx].getAttribute("data-" + lang());
  }
  scene("themes", function (p) {
    if (!themeItems.length) return;
    setTheme(Math.min(themeItems.length - 1, Math.floor(p * themeItems.length * .999)));
  });
  if (themeItems.length) setTheme(0);

  /* Un clic dans une liste épinglée fait défiler jusqu'à l'élément. */
  function goTo(node, i, n, set) {
    var total = node.offsetHeight - innerHeight;
    if (reduce || total < 2) { set(i); return; }
    var top = node.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + total * (i + .5) / n, behavior: "smooth" });
  }

  /* Phrase horizontale. */
  var line = $(".marquee-line");
  scene("marquee", function (p) {
    if (!line) return;
    var travel = line.scrollWidth - innerWidth * .82;
    line.style.setProperty("--x", (p * Math.max(0, travel)).toFixed(1));
  });

  /* Étapes de la console. */
  var stepScene = $('[data-scene="steps"]');
  var stepItems = $$(".slist li");
  var stepFigs = $$(".steps-stage figure");
  var stepIdx = 0;
  function setStep(i) {
    if (i === stepIdx) return;
    stepIdx = i;
    stepItems.forEach(function (li, j) { li.classList.toggle("on", j === i); });
    coverflow();
  }
  function coverflow() {
    stepFigs.forEach(function (f, j) {
      var o = j - stepIdx;
      f.classList.toggle("on", o === 0);
      f.style.setProperty("--o", o);
      f.style.setProperty("--ao", Math.abs(o));
      f.toggleAttribute("data-far", Math.abs(o) > 2);
    });
  }
  coverflow();
  stepItems.forEach(function (li, i) {
    li.addEventListener("click", function () { goTo(stepScene, i, stepItems.length, setStep); });
  });
  scene("steps", function (p) {
    if (stepItems.length) setStep(Math.min(stepItems.length - 1, Math.floor(p * stepItems.length * .999)));
  });

  /* Micro : les quatre étapes suivent le défilement, même sans WebGL. */
  var micSteps = $$(".mic-steps li");
  scene("mic", function (p) {
    var k = Math.min(micSteps.length - 1, Math.floor(p * micSteps.length * .999));
    micSteps.forEach(function (li, j) { li.classList.toggle("on", j === k); });
  });

  /* Lettres éparpillées qui se rassemblent. */
  function rand(a, b) { return a + Math.random() * (b - a); }
  $$("[data-split]").forEach(function (h) {
    var text = h.textContent;
    h.setAttribute("aria-label", text);
    h.textContent = "";
    text.split(" ").forEach(function (word, wi) {
      if (wi) h.appendChild(document.createTextNode(" "));
      var w = el("span", "w", h);
      w.setAttribute("aria-hidden", "true");
      Array.prototype.forEach.call(word, function (c) {
        var ch = el("span", "ch", w);
        ch.textContent = c;
        ch.style.setProperty("--dx", rand(-38, 38).toFixed(1));
        ch.style.setProperty("--dy", rand(-45, 45).toFixed(1));
        ch.style.setProperty("--r", rand(-120, 120).toFixed(0));
        ch.style.setProperty("--dz", rand(-900, 500).toFixed(0));
        ch.style.setProperty("--rx", rand(-180, 180).toFixed(0));
        ch.style.setProperty("--ry", rand(-180, 180).toFixed(0));
      });
    });
  });
  scene("gather", function (p, n) {
    n.style.setProperty("--a", ease(clamp(p / .62)).toFixed(4));
  });

  /* Discord : la conversation avance avec le défilement. */
  var syncNode = $('[data-scene="sync"]');
  var syncSteps = syncNode ? $$("[data-at]", syncNode) : [];
  var dcard = $(".discord-card");
  var cursor = $("[data-cursor]");
  var cursorPath = [[.0, 26, 70], [.22, 40, 38], [.4, 78, 62], [.55, 30, 72], [.75, 82, 60]];
  scene("sync", function (p) {
    syncSteps.forEach(function (s) { s.classList.toggle("in", p >= parseFloat(s.getAttribute("data-at"))); });
    if (dcard) dcard.classList.toggle("muted", p >= .26 && p < .52);
    if (cursor) {
      var pt = cursorPath[0];
      cursorPath.forEach(function (c) { if (p >= c[0]) pt = c; });
      cursor.style.left = pt[1] + "%";
      cursor.style.top = pt[2] + "%";
    }
  });

  /* Casque : on tape le modèle, puis la courbe se redresse. */
  var typed = $("[data-typed]");
  var results = $(".hp-results");
  var raw = $(".hp-graph .raw");
  var cur = $(".hp-graph .cur");
  var badges = $$("[data-badge]");
  var room = $("[data-room]");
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
  if (raw) raw.setAttribute("d", curve(1));
  scene("hp", function (p) {
    var model = "HD 600";
    if (typed) typed.textContent = model.slice(0, Math.round(clamp(p / .28) * model.length));
    if (results) results.classList.toggle("in", p > .3);
    var a = ease(clamp((p - .4) / .35));
    if (cur) cur.setAttribute("d", curve(1 - a));
    badges.forEach(function (b) {
      b.classList.toggle("on", p > (b.getAttribute("data-badge") === "eq" ? .55 : .8));
    });
    if (room) room.classList.toggle("on", p > .8);
  });

  /* Écran Pulse : la capture grandit en entrant. */
  scene("pulse", function (p, n) {
    n.style.setProperty("--p", p.toFixed(4));
  }, function (r, vh) { return (vh - r.top) / (vh * .85); });

  var ticking = false;
  function update() {
    ticking = false;
    var vh = innerHeight;
    scenes.forEach(function (s) {
      var r = s.node.getBoundingClientRect();
      if (r.bottom < -vh && s.p >= 0) return;
      if (r.top > vh * 2 && s.p >= 0) return;
      var p = progress(s);
      if (Math.abs(p - s.p) < .0005) return;
      s.p = p;
      var name = s.node.getAttribute("data-scene");
      if (reduce && (name === "themes" || name === "steps" || name === "mic")) return;
      if (name !== "pulse") s.node.style.setProperty("--p", p.toFixed(4));
      s.fn(p, s.node);
    });
    updateRuler();
  }
  function request() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  addEventListener("scroll", request, { passive: true });
  addEventListener("resize", function () { scenes.forEach(function (s) { s.p = -1; }); request(); });
  update();

  /* ---------- Apparitions ---------- */

  var reveals = $$(".reveal");
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -12% 0px" });
    reveals.forEach(function (r) { io.observe(r); });
  } else {
    reveals.forEach(function (r) { r.classList.add("in"); });
  }

  /* ---------- Moteurs d'effets ---------- */

  var engines = $(".engines");
  var delays = {
    reaper: ["2 tampons ASIO + plugins", "2 ASIO buffers + plugins"],
    reka: ["plugins seulement", "plugins only"],
    fl: ["2 tampons ASIO + plugins", "2 ASIO buffers + plugins"],
    apo: ["plugins seulement", "plugins only"],
    none: ["aucun", "none"]
  };
  var bars = $(".engine-bars");
  if (bars) {
    for (var b = 0; b < 28; b++) {
      var i2 = el("i", "", bars);
      i2.style.animationDelay = (-Math.random() * 1.2).toFixed(2) + "s";
      i2.style.animationDuration = (.6 + Math.random() * .8).toFixed(2) + "s";
    }
  }
  var enginePills = engines ? $$(".pill[data-engine]", engines) : [];
  var engineOrder = enginePills.map(function (b) { return b.getAttribute("data-engine"); });
  var engineAuto = !reduce;
  function setEngine(name) {
    if (!engines) return;
    engines.setAttribute("data-engine", name);
    enginePills.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-engine") === name)); });
    $$("article[data-engine]", engines).forEach(function (a) { a.classList.toggle("on", a.getAttribute("data-engine") === name); });
    var d = $("[data-delay]", engines);
    if (d) d.textContent = delays[name][lang() === "en" ? 1 : 0];
    if (bars) bars.style.opacity = name === "none" ? ".25" : "1";
  }
  enginePills.forEach(function (b) {
    b.addEventListener("click", function () { engineAuto = false; setEngine(b.getAttribute("data-engine")); });
  });
  if (engines) {
    setEngine("reaper");
    var engineVisible = false;
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) { engineVisible = en[0].isIntersecting; }, { threshold: .5 }).observe(engines);
    }
    setInterval(function () {
      if (!engineAuto || !engineVisible) return;
      var k = engineOrder.indexOf(engines.getAttribute("data-engine"));
      setEngine(engineOrder[(k + 1) % engineOrder.length]);
    }, 3200);
  }

  /* ---------- Styles d'interface ---------- */

  var frames = $(".frames");
  var styleDesc = $("[data-style-desc]");
  function pick(group, onPick) {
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
  var gStyle = $("[data-style-pick]"), gDensity = $("[data-density]"), gOrient = $("[data-orient]");
  if (gStyle) pick(gStyle, describeStyle);
  if (gDensity && frames) pick(gDensity, function (b) { frames.setAttribute("data-density", b.getAttribute("data-v")); });
  if (gOrient && frames) pick(gOrient, function (b) { frames.setAttribute("data-orient", b.getAttribute("data-v")); });
  describeStyle();

  /* ---------- Mot-symbole du pied de page ---------- */

  var foot = $(".foot"), extrude = $(".extrude");
  if (foot && extrude && !reduce) {
    foot.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      var r = foot.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      extrude.style.setProperty("--ry", (x * 28).toFixed(1) + "deg");
      extrude.style.setProperty("--rx", (-y * 22).toFixed(1) + "deg");
    }, { passive: true });
    foot.addEventListener("pointerleave", function () {
      extrude.style.setProperty("--rx", "8deg");
      extrude.style.setProperty("--ry", "-10deg");
    });
  }

  /* ---------- Langue ---------- */

  document.addEventListener("reka:lang", function () {
    captionTheme();
    describeStyle();
    if (engines) setEngine(engines.getAttribute("data-engine"));
    scenes.forEach(function (s) { s.p = -1; });
    request();
  });
})();
