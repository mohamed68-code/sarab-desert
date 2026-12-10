/* سَرَاب — مشهد صحراوي بالشيدر. WebGL 2 خام، بلا أي مكتبة. */
(function () {
  'use strict';

  var canvas = document.getElementById('gl');
  var sandCanvas = document.getElementById('sand');
  var hudFps = document.getElementById('hudFps');
  var hudScale = document.getElementById('hudScale');
  var rail = document.getElementById('rail');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var isSmall = Math.min(window.innerWidth, window.innerHeight) < 620;

  function ready() {
    document.body.classList.remove('is-loading');
    document.body.classList.add('is-ready');
  }
  function fail(reason) {
    document.documentElement.classList.add('no-gl');
    ready();
    if (window.console && console.warn) console.warn('[sarab] fallback:', reason);
  }

  var gl = null;
  try {
    gl = canvas.getContext('webgl2', {
      antialias: false, alpha: false, depth: false, stencil: false,
      powerPreference: 'high-performance', preserveDrawingBuffer: false
    });
  } catch (e) { gl = null; }
  if (!gl) { fail('webgl2 unavailable'); return; }

  /* ---------- الشيدرات ---------- */
  var VS = [
    '#version 300 es',
    'in vec2 aPos;',
    'void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }'
  ].join('\n');

  var FS = [
    '#version 300 es',
    'precision highp float;',
    'out vec4 fragColor;',
    'uniform vec2 uRes;',
    'uniform float uTime;',
    'uniform float uScroll;',
    'uniform vec2 uMouse;',
    'uniform float uSteps;',
    'uniform float uStepK;',
    '',
    'const vec3 SUN0 = vec3(-0.5000, 0.1550, 0.8520);',
    '',
    'float hash21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }',
    'float vnoise(vec2 p){',
    '  vec2 i = floor(p), f = fract(p);',
    '  f = f*f*(3.0-2.0*f);',
    '  float a = hash21(i), b = hash21(i+vec2(1.0,0.0)), c = hash21(i+vec2(0.0,1.0)), d = hash21(i+vec2(1.0,1.0));',
    '  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);',
    '}',
    'float fbm3(vec2 p){ float s=0.0,a=0.55; for(int i=0;i<3;i++){ s+=a*vnoise(p); p=p*2.03+vec2(3.7,1.3); a*=0.5; } return s; }',
    'float fbm4(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.05+vec2(1.7,4.1); a*=0.5; } return s; }',
    '',
    'float fbm2(vec2 p){ float s=0.0,a=0.62; for(int i=0;i<2;i++){ s+=a*vnoise(p); p=p*2.07+vec2(5.1,2.3); a*=0.45; } return s; }',
    'float crest(float u){',
    '  u = fract(u);',
    '  float wind = smoothstep(0.0, 0.82, u);',
    '  float lee  = smoothstep(0.82, 1.0, u);',
    '  return wind - lee*1.12;',
    '}',
    'float duneH(vec2 p, float fine){',
    '  vec2 q = p*0.019;',
    '  float w = fbm2(q*0.85 + 3.1)*2.2;',
    '  float u  = q.x*0.55 + q.y*0.30 + w*0.11;',
    '  float h  = crest(u)*12.0;',
    '  h += crest(u*2.6 + 0.31 + w*0.22)*5.4;',
    '  h += crest(u*5.7 + 0.77 + w*0.30)*1.8;',
    '  float ds = dot(p - vec2(-78.0, 165.0), vec2(0.78, 0.62));',
    '  h += 9.5 * exp(-ds*ds*0.00022);',
    '  h += fbm2(q*1.5 + 11.0)*1.1;',
    '  if(fine > 0.5) h += vnoise(p*0.06)*0.25;',
    '  return h;',
    '}',
    'float tLQ(vec2 p){ return duneH(p, 0.0); }',
    'float tHQ(vec2 p){ return duneH(p, 1.0); }',
    'vec3 normalAt(vec2 p, float e){',
    '  float hl = tHQ(p-vec2(e,0.0)), hr = tHQ(p+vec2(e,0.0));',
    '  float hd = tHQ(p-vec2(0.0,e)), hu = tHQ(p+vec2(0.0,e));',
    '  return normalize(vec3(hl-hr, 2.0*e, hd-hu));',
    '}',
    '',
    'void main(){',
    '  vec2 uv = (gl_FragCoord.xy - 0.5*uRes)/uRes.y;',
    '  float aspect = uRes.x/uRes.y;',
    '  float narrow = clamp(1.0 - aspect, 0.0, 1.0);',
    '  uv *= mix(1.0, 1.35, narrow);',
    '  vec3 SUN = normalize(vec3(SUN0.x * mix(1.0, 0.50, narrow), SUN0.y, SUN0.z));',
    '',
    '  float shimAmt = 1.0 - smoothstep(0.0, 0.30, uv.y);',
    '  uv.x += (vnoise(vec2(uv.y*46.0, uTime*1.5)) - 0.5) * 0.0032 * shimAmt;',
    '  uv.y += (vnoise(vec2(uv.x*38.0 + 11.0, uTime*1.1)) - 0.5) * 0.0016 * shimAmt;',
    '',
    '  float travel = uScroll * 120.0;',
    '  float groundY = tLQ(vec2(uMouse.x*2.2, travel)) * 0.85;',
    '  float back = narrow * 7.5;',
    '  vec3 ro = vec3(uMouse.x*2.2, groundY + 9.0 + back + sin(uScroll*3.14159)*1.2, travel - back*0.6);',
    '  vec3 fwd = normalize(vec3(uMouse.x*0.22 - 0.41*narrow, -0.115 - 0.215*narrow + uMouse.y*0.06, 1.0));',
    '  vec3 right = normalize(cross(vec3(0.0,1.0,0.0), fwd));',
    '  vec3 up = cross(fwd, right);',
    '  vec3 rd = normalize(fwd + uv.x*right*1.45 + uv.y*up*1.45);',
    '',
    '  float sunAmt = max(dot(rd, SUN), 0.0);',
    '',
    '  vec3 skyLo = vec3(1.02, 0.55, 0.24);',
    '  vec3 skyHi = vec3(0.13, 0.11, 0.24);',
    '  vec3 sky = mix(skyLo, skyHi, pow(clamp(rd.y*1.7, 0.0, 1.0), 0.62));',
    '  sky += vec3(1.0,0.70,0.36) * (pow(sunAmt, 1400.0)*14.0 + pow(sunAmt, 70.0)*0.5 + pow(sunAmt, 6.0)*0.10);',
    '  float ang = atan(rd.x, rd.z + 1e-4);',
    '  float streak = fbm3(vec2(ang*7.5, uTime*0.05));',
    '  sky += vec3(1.0,0.62,0.30) * pow(sunAmt, 16.0) * 0.26 * (0.25 + 0.95*streak);',
    '  float dLayer = fbm3(vec2(uv.x*2.2 + uTime*0.06, uv.y*7.0 - uTime*0.03));',
    '  sky += vec3(1.0,0.72,0.45) * dLayer * 0.10 * (1.0 - smoothstep(0.0, 0.45, abs(uv.y+0.02)));',
    '',
    '  float t = 0.08; float tPrev = t; bool hit = false; vec3 p = ro;',
    '  for(int i=0;i<160;i++){',
    '    if(float(i) >= uSteps) break;',
    '    p = ro + rd*t;',
    '    float d = p.y - tLQ(p.xz);',
    '    if(d < 0.009 + 0.0012*t){ hit = true; break; }',
    '    tPrev = t;',
    '    t += clamp(d*0.42, 0.035, 0.45 + t*0.006) * uStepK;',
    '    if(t > 240.0) break;',
    '    if(rd.y > 0.03 && t > 90.0) break;',
    '  }',
    '',
    '  if(hit){',
    '    float dLo = ro.y + rd.y*tPrev - tLQ(ro.xz + rd.xz*tPrev);',
    '    float dHi = ro.y + rd.y*t   - tLQ(ro.xz + rd.xz*t);',
    '    float tt = (dLo > dHi) ? tPrev + (t - tPrev)*(dLo/(dLo - dHi + 1e-5)) : t;',
    '    float span = max(0.05, 0.035*tt);',
    '    float lo = max(tPrev, tt - span);',
    '    float hi = tt + span;',
    '    for(int j=0;j<3;j++){',
    '      float mid = 0.5*(lo+hi);',
    '      if(ro.y + rd.y*mid - tHQ(ro.xz + rd.xz*mid) <= 0.0){ hi = mid; } else { lo = mid; }',
    '    }',
    '    t = 0.5*(lo+hi);',
    '    p = ro + rd*t;',
    '  }',
    '',
    '  vec3 col;',
    '  if(hit){',
    '    vec3 n = normalAt(p.xz, 0.07 + t*0.003);',
    '    float rip = sin(p.x*2.3 + fbm3(p.xz*0.7)*3.0 + uTime*0.35) * 0.018 * exp(-t*0.02);',
    '    n = normalize(n + vec3(rip, 0.0, rip*0.6));',
    '    float dif = max(dot(n, SUN), 0.0);',
    '    float sh = 1.0; float st = 0.35;',
    '    for(int j=0;j<3;j++){',
    '      vec3 q = p + SUN*st;',
    '      sh = min(sh, clamp((q.y - tLQ(q.xz))*0.6 + 0.55, 0.0, 1.0));',
    '      st *= 2.4;',
    '    }',
    '    vec3 sandA = vec3(0.98,0.74,0.47);',
    '    vec3 sandB = vec3(0.50,0.28,0.16);',
    '    vec3 albedo = mix(sandB, sandA, smoothstep(0.0, 0.75, dif));',
    '    float hemi = 0.5 + 0.5*n.y;',
    '    vec3 amb = mix(vec3(0.16,0.11,0.15), vec3(0.55,0.40,0.42), hemi);',
    '    float ripple = sin(p.x*0.30 + p.z*0.19 + fbm2(p.xz*0.12)*7.0);',
    '    float tint = 0.90 + 0.16*fbm2(p.xz*0.05 + 21.0);',
    '    albedo *= tint * (1.0 + ripple*0.075);',
    '    col = albedo * (amb*2.7 + dif*1.85) * sh;',
    '    col += albedo * vec3(1.0,0.58,0.30) * pow(max(dot(rd, SUN), 0.0), 2.5) * 0.55 * (0.4 + 0.6*sh);',
    '    col += albedo * vec3(1.0,0.56,0.34) * 0.34 * exp(-t*0.010);',
    '    col += vec3(1.0,0.86,0.62) * pow(1.0 - clamp(n.y, 0.0, 1.0), 5.0) * dif * 0.45;',
    '    vec3 hv = normalize(SUN - rd);',
    '    float spec = pow(max(dot(n,hv),0.0), 64.0);',
    '    col += vec3(1.0,0.88,0.66) * spec * 0.55 * exp(-t*0.02);',
    '    float blow = vnoise(p.xz*0.55 + vec2(-uTime*1.5, uTime*0.35));',
    '    col += vec3(1.0,0.86,0.62) * pow(blow, 7.0) * 0.42 * exp(-t*0.03) * smoothstep(0.30,0.90,n.y);',
    '    float drift = vnoise(p.xz*1.7 + vec2(uTime*0.7, uTime*0.25));',
    '    col += vec3(1.0,0.80,0.55) * pow(drift, 10.0) * 0.28 * exp(-t*0.035);',
    '    float fog = 1.0 - exp(-t*0.0115);',
    '    vec3 hazeCol = mix(sky, vec3(1.05,0.72,0.42), 0.55);',
    '    col = mix(col, hazeCol, clamp(fog, 0.0, 0.95));',
    '    col += vec3(1.0,0.68,0.34) * pow(max(dot(n,SUN),0.0), 2.5) * 0.30 * smoothstep(0.05,0.55,fog);',
    '  } else {',
    '    col = sky;',
    '  }',
    '',
    '  col *= 1.0 - 0.22*length(uv*vec2(0.72,0.95));',
    '  col += (hash21(gl_FragCoord.xy + fract(uTime)*97.0) - 0.5) * 0.016;',
    '  col = col / (col + vec3(0.92));',
    '  col = pow(max(col, 0.0), vec3(0.92));',
    '  col += (hash21(gl_FragCoord.xy*1.7 + fract(uTime)*53.0) - 0.5) * (1.7/255.0);',
    '  fragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error('shader: ' + log);
    }
    return s;
  }

  var prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(prog));
  } catch (err) {
    fail(err.message);
    return;
  }
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  var U = {
    res: gl.getUniformLocation(prog, 'uRes'),
    time: gl.getUniformLocation(prog, 'uTime'),
    scroll: gl.getUniformLocation(prog, 'uScroll'),
    mouse: gl.getUniformLocation(prog, 'uMouse'),
    steps: gl.getUniformLocation(prog, 'uSteps'),
    stepK: gl.getUniformLocation(prog, 'uStepK')
  };

  /* ---------- الجودة ---------- */
  var q = {
    scale: isSmall ? 1.0 : 0.9,
    min: 0.55,
    max: 1.0,
    steps: isSmall ? 72 : 96,
    minSteps: 30,
    maxSteps: isSmall ? 56 : 96
  };
  var frozen = false;

  function resize() {
    var w = Math.max(1, window.innerWidth);
    var h = Math.max(1, window.innerHeight);
    canvas.width = Math.max(1, Math.round(w * q.scale));
    canvas.height = Math.max(1, Math.round(h * q.scale));
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform1f(U.steps, q.steps);
    gl.uniform1f(U.stepK, Math.min(3.2, (isSmall ? 72 : 96) / q.steps));
  }
  resize();

  /* ---------- الحالة ---------- */
  var state = {
    scroll: 0, scrollTarget: 0,
    mx: 0, my: 0, mxT: 0, myT: 0,
    time: 0
  };

  function readScroll() {
    var max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    state.scrollTarget = Math.min(1, Math.max(0, window.scrollY / max));
    if (rail) rail.style.width = (state.scrollTarget * 100).toFixed(2) + '%';
  }
  readScroll();
  window.addEventListener('scroll', readScroll, { passive: true });
  window.addEventListener('scroll', function () { if (frozen) staticFrame(); }, { passive: true });

  /* ---------- الهيدر: يختفي عند النزول ويعود عند الصعود ---------- */
  var hdr = document.querySelector('.hdr');
  var lastY = window.scrollY || 0;
  if (hdr) {
    window.addEventListener('scroll', function () {
      var y = window.scrollY || 0;
      if (y > 90 && y > lastY + 2) hdr.classList.add('is-hidden');
      else if (y < lastY - 2 || y < 90) hdr.classList.remove('is-hidden');
      if (y > 90) hdr.classList.add('is-scrolled'); else hdr.classList.remove('is-scrolled');
      lastY = y;
    }, { passive: true });
  }

  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    state.mxT = (e.clientX / window.innerWidth) * 2 - 1;
    state.myT = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  /* ---------- رمل يُنثَر بالسحب ---------- */
  var sctx = sandCanvas ? sandCanvas.getContext('2d') : null;
  var parts = [];
  var MAXP = isSmall ? 110 : 190;

  function sizeSand() {
    if (!sctx) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    sandCanvas.width = Math.round(window.innerWidth * dpr);
    sandCanvas.height = Math.round(window.innerHeight * dpr);
    sandCanvas.style.width = window.innerWidth + 'px';
    sandCanvas.style.height = window.innerHeight + 'px';
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  sizeSand();

  function burst(x, y, vx, vy, n) {
    if (reduce || !sctx) return;
    for (var i = 0; i < n && parts.length < MAXP; i++) {
      parts.push({
        x: x, y: y,
        vx: vx * (0.35 + Math.random() * 0.9) + (Math.random() - 0.5) * 2.4,
        vy: vy * (0.35 + Math.random() * 0.9) - Math.random() * 2.2,
        life: 0.55 + Math.random() * 0.75,
        age: 0,
        r: 0.7 + Math.random() * 1.9
      });
    }
  }

  var drag = { active: false, x: 0, y: 0, lx: 0, ly: 0, t: 0 };
  window.addEventListener('pointerdown', function (e) {
    drag.active = true; drag.x = drag.lx = e.clientX; drag.y = drag.ly = e.clientY; drag.t = performance.now();
  }, { passive: true });
  window.addEventListener('pointerup', function () { drag.active = false; }, { passive: true });
  window.addEventListener('pointercancel', function () { drag.active = false; }, { passive: true });
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') {
      state.mxT = (e.clientX / window.innerWidth) * 2 - 1;
      state.myT = (e.clientY / window.innerHeight) * 2 - 1;
    }
    if (!drag.active) return;
    var now = performance.now();
    var dt = Math.max(8, now - drag.t) / 1000;
    var vx = (e.clientX - drag.lx) / dt * 0.06;
    var vy = (e.clientY - drag.ly) / dt * 0.06;
    var dist = Math.hypot(e.clientX - drag.lx, e.clientY - drag.ly);
    if (dist > 2) burst(e.clientX, e.clientY, vx, vy, Math.min(9, Math.round(dist / 4) + 2));
    drag.lx = e.clientX; drag.ly = e.clientY; drag.t = now;
  }, { passive: true });

  function drawSand(dt) {
    if (!sctx) return;
    sctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (!parts.length) return;
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.age += dt;
      if (p.age > p.life) { parts.splice(i, 1); continue; }
      p.vy += 24 * dt;
      p.vx *= 0.985;
      p.x += p.vx * dt * 60;
      p.y += p.vy * dt * 60;
      var a = 1 - p.age / p.life;
      sctx.beginPath();
      sctx.arc(p.x, p.y, p.r, 0, 6.2832);
      sctx.fillStyle = 'rgba(255, 214, 160, ' + (a * 0.55).toFixed(3) + ')';
      sctx.fill();
    }
  }

  /* ---------- الحلقة ---------- */
  var last = performance.now();
  var frames = 0, acc = 0, samples = [], adjustAt = 0;
  var started = false;

  function stats() {
    if (!samples.length) return null;
    var s = samples.slice().sort(function (a, b) { return a - b; });
    var sum = 0;
    for (var i = 0; i < s.length; i++) sum += s[i];
    return { avg: sum / s.length, p95: s[Math.floor(s.length * 0.95)] };
  }

  function publish() {
    var st = stats();
    var avg = st ? st.avg : 0;
    var fps = avg > 0 ? 1000 / avg : 0;
    window.__sarab = {
      avgMs: +avg.toFixed(2), fps: +fps.toFixed(1), p95: st ? +st.p95.toFixed(2) : 0,
      scale: +q.scale.toFixed(2), steps: q.steps, frames: frames, frozen: frozen
    };
    if (hudFps && !reduce && !frozen) hudFps.textContent = fps ? Math.round(fps) + ' fps' : '— fps';
    if (hudScale) hudScale.textContent = Math.round(q.scale * 100) + '% · ' + q.steps + ' steps';
  }

  function adapt(now) {
    var st = stats();
    if (!st) return;
    if (st.avg > 40 && q.scale <= q.min + 0.001 && q.steps <= q.minSteps + 1) {
      // الجهاز أبطأ من أن يحمل الحركة: نثبّت المشهد ونعيد رسمه عند التمرير فقط
      frozen = true;
      cancelAnimationFrame(rafId);
      if (hudFps) hudFps.textContent = 'وضع ثابت';
      if (hudScale) hudScale.textContent = Math.round(q.scale * 100) + '% · ' + q.steps + ' steps';
      publish();
      return;
    }
    var changed = false;
    if (st.avg > 55) {
      q.scale = Math.max(q.min, q.scale * 0.68);
      q.steps = Math.max(q.minSteps, q.steps - 20);
      changed = true;
    } else if (st.avg > 28) {
      q.scale = Math.max(q.min, q.scale * 0.82);
      q.steps = Math.max(q.minSteps, q.steps - 8);
      changed = true;
    } else if (st.avg < 13.5 && q.scale < q.max) {
      q.scale = Math.min(q.max, q.scale * 1.06);
      q.steps = Math.min(q.maxSteps, q.steps + 4);
      changed = true;
    }
    if (changed) { resize(); samples.length = 0; }
    adjustAt = now;
  }

  var rafId = 0;
  function frame(now) {
    rafId = requestAnimationFrame(frame);
    var dt = now - last;
    last = now;

    if (dt > 0 && dt < 900) {
      frames++; acc += dt; samples.push(dt);
      if (samples.length > 60) samples.shift();
    }

    state.time += Math.min(dt, 120) / 1000;
    var k = 1 - Math.exp(-Math.min(dt, 120) / 220);
    state.scroll += (state.scrollTarget - state.scroll) * k;
    state.mx += (state.mxT - state.mx) * (1 - Math.exp(-Math.min(dt, 120) / 140));
    state.my += (state.myT - state.my) * (1 - Math.exp(-Math.min(dt, 120) / 140));

    gl.uniform1f(U.time, state.time);
    gl.uniform1f(U.scroll, state.scroll);
    gl.uniform2f(U.mouse, state.mx, state.my);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    drawSand(Math.min(dt, 120) / 1000);

    if (!started) { started = true; ready(); }

    if (frames > 4 && now - adjustAt > 500 && frames % 6 === 0) adapt(now);
    if (frames % 12 === 0) publish();
  }

  function staticFrame() {
    state.time = 2.4;
    state.scroll = state.scrollTarget;
    gl.uniform1f(U.time, state.time);
    gl.uniform1f(U.scroll, state.scroll);
    gl.uniform2f(U.mouse, state.mx, state.my);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!started) { started = true; ready(); }
    if (hudFps) hudFps.textContent = 'وضع ثابت';
    if (hudScale) hudScale.textContent = Math.round(q.scale * 100) + '% · ' + q.steps + ' steps';
    publish();
  }

  window.addEventListener('resize', function () {
    resize(); sizeSand();
    if (reduce) staticFrame();
  });

  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); fail('context lost'); });

  /* ---------- ظهور العناصر ---------- */
  var io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.15 });
    document.querySelectorAll('[data-reveal]').forEach(function (el) { io.observe(el); });

    var io2 = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        var poem = en.target.hasAttribute('data-poem') ? en.target : en.target.querySelector('[data-poem]');
        if (poem) poem.classList.add('is-in');
        io2.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -18% 0px', threshold: 0.25 });
    document.querySelectorAll('[data-poem]').forEach(function (el) {
      io2.observe(el.closest('.panel') || el);
    });
  } else {
    document.querySelectorAll('[data-reveal]').forEach(function (el) { el.classList.add('in'); });
    document.querySelectorAll('[data-poem]').forEach(function (el) { el.classList.add('is-in'); });
  }

  window.__sarabAPI = {
    renderAt: function (t, s) {
      state.time = t;
      if (typeof s === 'number') state.scroll = s;
      gl.uniform1f(U.time, state.time);
      gl.uniform1f(U.scroll, state.scroll);
      gl.uniform2f(U.mouse, state.mx, state.my);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    bench: function (n) {
      n = n || 24;
      this.renderAt(0, 0.15); gl.finish();
      var t0 = performance.now();
      for (var i = 0; i < n; i++) this.renderAt(i * 0.016, 0.15 + (i / n) * 0.5);
      gl.finish();
      return (performance.now() - t0) / n;
    },
    info: function () { return { w: canvas.width, h: canvas.height, scale: q.scale, steps: q.steps }; },
    force: function (sc, st) {
      if (typeof sc === 'number') q.scale = sc;
      if (typeof st === 'number') q.steps = st;
      resize(); samples.length = 0; adjustAt = performance.now() + 1e6;
      return this.info();
    }
  };

  if (reduce) {
    staticFrame();
    var t = null;
    window.addEventListener('scroll', function () {
      clearTimeout(t);
      t = setTimeout(staticFrame, 80);
    }, { passive: true });
  } else {
    requestAnimationFrame(frame);
  }
})();
