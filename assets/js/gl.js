/* REKA — rendu WebGL de l'accueil, sans bibliothèque.
   Des cartes (captures de REKA, tirées d'un atlas) posées dans l'espace devant une caméra
   en perspective où 1 unité = 1 pixel CSS au plan z = 0, et une image plein écran déformée
   (pli, prisme, halo, ondes) pour la scène des moteurs. */
(function () {
  "use strict";

  var VS_CARD = [
    "attribute vec2 a;",
    "uniform mat4 uM;",
    "varying vec2 vUv;",
    "void main(){ vUv = a + .5; gl_Position = uM * vec4(a.x, -a.y, 0., 1.); }"
  ].join("\n");

  var FS_CARD = [
    "precision mediump float;",
    "varying vec2 vUv;",
    "uniform sampler2D uTex;",
    "uniform vec4 uTile;",      // x, y, w, h dans l'atlas (0..1)
    "uniform vec2 uSize;",      // taille de la carte en px
    "uniform float uR;",        // rayon des coins en px
    "uniform float uO;",        // opacité
    "uniform float uShift;",    // décalage RVB (vitesse de défilement)
    "uniform float uClip;",     // bord droit visible, en px de l'écran (pixels du canvas)
    "vec3 tex(vec2 uv){ return texture2D(uTex, uTile.xy + clamp(uv, .002, .998) * uTile.zw).rgb; }",
    "void main(){",
    "  if (gl_FragCoord.x > uClip) discard;",
    "  vec2 p = (vUv - .5) * uSize;",
    "  vec2 q = abs(p) - (uSize * .5 - uR);",
    "  float d = length(max(q, 0.)) - uR;",
    "  float m = clamp(.5 - d, 0., 1.);",
    "  vec3 c;",
    "  c.r = tex(vUv + vec2(uShift, 0.)).r;",
    "  c.g = tex(vUv).g;",
    "  c.b = tex(vUv - vec2(uShift, 0.)).b;",
    "  float a = m * uO;",
    "  gl_FragColor = vec4(c * a, a);",
    "}"
  ].join("\n");

  var VS_FULL = [
    "attribute vec2 a;",
    "varying vec2 vUv;",
    "void main(){ vUv = a + .5; gl_Position = vec4(a * 2., 0., 1.); }"
  ].join("\n");

  var FS_FULL = [
    "precision mediump float;",
    "varying vec2 vUv;",
    "uniform sampler2D uTex;",
    "uniform vec2 uRes;",       // taille de l'écran
    "uniform vec2 uImg;",       // taille de l'image
    "uniform float uMode;",     // 0 aucun, 1 pli, 2 prisme, 3 halo, 4 ondes
    "uniform float uAmt;",
    "uniform float uFade;",     // gris → image
    "uniform float uO;",
    "uniform float uTime;",
    "vec2 cover(vec2 uv){",
    "  float rs = uRes.x / uRes.y, ri = uImg.x / uImg.y;",
    "  vec2 s = rs > ri ? vec2(1., ri / rs) : vec2(rs / ri, 1.);",
    "  return (uv - .5) * s + .5;",
    "}",
    "vec3 img(vec2 uv){ uv = cover(uv); return texture2D(uTex, vec2(uv.x, 1. - uv.y)).rgb; }",
    "void main(){",
    "  vec2 uv = vUv;",
    "  vec2 c = uv - .5;",
    "  float r = length(c * vec2(uRes.x / uRes.y, 1.));",
    "  vec3 col;",
    "  if (uMode < .5) { col = img(uv); }",
    "  else if (uMode < 1.5) {",
    "    float k = uAmt * .35;",
    "    vec2 b = c * (1. + k * r * r * 1.6);",
    "    b.y += sin(c.x * 3.1416 + uTime * .6) * k * .12;",
    "    col = img(b * (1. - k * .3) + .5);",
    "  }",
    "  else if (uMode < 2.5) {",
    "    float k = uAmt * .03;",
    "    vec2 w = vec2(sin(uv.y * 18. + uTime * 1.4), cos(uv.x * 14. - uTime)) * k * .25;",
    "    vec2 dir = normalize(c + 1e-4) * k;",
    "    col = vec3(img(uv + w + dir).r, img(uv + w).g, img(uv + w - dir).b);",
    "  }",
    "  else if (uMode < 3.5) {",
    "    col = img(uv);",
    "    vec2 lp = vec2(.72 + sin(uTime * .4) * .08, .3);",
    "    vec2 d = (uv - lp) * vec2(uRes.x / uRes.y, 1.);",
    "    float g = .03 / (length(d) + .03);",
    "    float a = atan(d.y, d.x);",
    "    float rays = pow(max(0., sin(a * 9. + uTime * .3)), 18.) * .5 / (1. + length(d) * 6.);",
    "    col += vec3(1., .82, .6) * (g * g * 1.6 + rays) * uAmt;",
    "    col += vec3(.6, .7, 1.) * .12 * uAmt * smoothstep(.02, 0., abs(dot(normalize(lp - .5), c) - .1));",
    "  }",
    "  else {",
    "    float k = uAmt * .012;",
    "    vec2 o = normalize(c + 1e-4) * sin(r * 46. - uTime * 3.) * k;",
    "    col = img(uv + o);",
    "  }",
    "  float gray = dot(col, vec3(.299, .587, .114));",
    "  col = mix(vec3(gray * .25 + .55), col, uFade);",
    "  gl_FragColor = vec4(col * uO, uO);",
    "}"
  ].join("\n");

  function compile(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(gl, vs, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, "a");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
    return { p: p, u: u };
  }
  function texture(gl, img) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    var pow2 = (img.width & (img.width - 1)) === 0 && (img.height & (img.height - 1)) === 0;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, pow2 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (pow2) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }

  /* Matrices 4×4 en colonnes, comme WebGL les attend. */
  function mul(a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  /* Modèle : translation · rotY · rotX · rotZ · échelle (w, h). L'axe y de l'écran descend : on le retourne ici. */
  function model(c) {
    var cx = Math.cos(c.rx), sx = Math.sin(c.rx), cy = Math.cos(c.ry), sy = Math.sin(c.ry), cz = Math.cos(c.rz), sz = Math.sin(c.rz);
    // R = Ry · Rx · Rz
    var m00 = cy * cz + sy * sx * sz, m01 = -cy * sz + sy * sx * cz, m02 = sy * cx;
    var m10 = cx * sz, m11 = cx * cz, m12 = -sx;
    var m20 = -sy * cz + cy * sx * sz, m21 = sy * sz + cy * sx * cz, m22 = cy * cx;
    var w = c.w, h = c.h;
    return new Float32Array([
      m00 * w, m10 * w, m20 * w, 0,
      m01 * h, m11 * h, m21 * h, 0,
      m02, m12, m22, 0,
      c.x, -c.y, c.z, 1
    ]);
  }

  function RekaGL(canvas) {
    var gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" });
    if (!gl) throw new Error("webgl");
    this.gl = gl;
    this.canvas = canvas;
    this.card = program(gl, VS_CARD, FS_CARD);
    this.full = program(gl, VS_FULL, FS_FULL);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, -.5, .5, -.5, -.5, .5, -.5, .5, .5, -.5, .5, .5]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    this.atlas = null;
    this.photo = null;
    this.w = 1; this.h = 1; this.dpr = 1;
  }
  /* tw, th : taille d'une tuile en pixels de l'atlas. */
  RekaGL.prototype.setAtlas = function (img, cols, tw, th) {
    var gl = this.gl;
    this.atlas = texture(gl, img);
    var ext = gl.getExtension("EXT_texture_filter_anisotropic") || gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    this.cols = cols; this.tw = tw / img.width; this.th = th / img.height;
  };
  RekaGL.prototype.setPhoto = function (img) {
    this.photo = texture(this.gl, img);
    this.photoSize = [img.width, img.height];
  };
  RekaGL.prototype.resize = function (w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    var fov = 30 * Math.PI / 180, D = (h / 2) / Math.tan(fov / 2);
    this.D = D;
    var f = 1 / Math.tan(fov / 2), near = 10, far = D * 8, asp = w / h;
    var proj = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
    var view = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -D, 1]);
    this.pv = mul(proj, view);
  };
  /* cards : [{x, y, z, rx, ry, rz, w, h, o, tile, clip}] — x, y en px depuis le centre de l'écran (y vers le bas).
     photo : null ou {o, mode, amt, fade, time}. */
  RekaGL.prototype.draw = function (cards, photo, shift) {
    var gl = this.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (photo && photo.o > .001 && this.photo) {
      var F = this.full;
      gl.useProgram(F.p);
      gl.bindTexture(gl.TEXTURE_2D, this.photo);
      gl.uniform1i(F.u.uTex, 0);
      gl.uniform2f(F.u.uRes, this.w, this.h);
      gl.uniform2f(F.u.uImg, this.photoSize[0], this.photoSize[1]);
      gl.uniform1f(F.u.uMode, photo.mode);
      gl.uniform1f(F.u.uAmt, photo.amt);
      gl.uniform1f(F.u.uFade, photo.fade);
      gl.uniform1f(F.u.uO, photo.o);
      gl.uniform1f(F.u.uTime, photo.time);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    if (!this.atlas || !cards.length) return;
    var C = this.card, D = this.D;
    gl.useProgram(C.p);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.uniform1i(C.u.uTex, 0);
    gl.uniform1f(C.u.uShift, shift || 0);
    var list = cards.filter(function (c) { return c.o > .003 && c.z < D * .92; });
    list.sort(function (a, b) { return a.z - b.z; });
    var tw = this.tw, th = this.th, dpr = this.dpr;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var col = c.tile % this.cols, row = Math.floor(c.tile / this.cols);
      gl.uniformMatrix4fv(C.u.uM, false, mul(this.pv, model(c)));
      gl.uniform4f(C.u.uTile, col * tw, row * th, tw, th);
      gl.uniform2f(C.u.uSize, c.w, c.h);
      gl.uniform1f(C.u.uR, Math.min(c.w, c.h) * .035);
      gl.uniform1f(C.u.uO, Math.min(1, c.o));
      gl.uniform1f(C.u.uClip, (c.clip === undefined ? 1e5 : c.clip) * dpr);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  };

  window.RekaGL = RekaGL;
})();
