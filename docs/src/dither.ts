// Riso prints: one WebGL fragment shader that draws a scene, then dithers it
// with an 8×8 Bayer matrix in two misregistered inks (lime + pink).
//
// Every page gets its own scene, so no two headers look alike. The ink is
// knocked out behind the copy (the shader is told where the text sits), so
// headlines never sit on top of dots.

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 uRes;       // canvas size in dither dots
uniform float uTime;
uniform vec2 uMouse;     // 0..1, y up
uniform vec2 uCenter;    // focus of the scene, 0..1, y up
uniform float uRadius;   // size of the focus, fraction of height
uniform sampler2D uMask; // soft mask of the copy's lines: 1 under text
uniform float uIntro;
uniform float uScroll;   // backdrop parallax, in viewport heights
uniform float uSide;     // backdrop: half-width of the content column, 0..0.5
uniform vec3 uInkA;
uniform vec3 uInkB;
uniform vec3 uBg;

float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm3(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}

float AR;   // aspect ratio, set in main

// a drifting topo field, used as the "paper" around most scenes
float field(vec2 p, float k, float t) {
  vec2 fp = p * vec2(AR, 1.0) * 2.4;
  float f = smoothstep(0.55, 0.98, fbm(fp + vec2(t * 0.04 + k * 0.3, -t * 0.02))) * 0.32;
  float lines = smoothstep(0.96, 1.0, abs(fract(fbm3(fp * 0.7 + t * 0.015) * 6.0 + k * 0.2) * 2.0 - 1.0)) * 0.24;
  return f + lines;
}

#ifdef S_planet
// 0 — lit planet with banded, rotating surface
float planet(vec2 p, float k, float t) {
  vec2 q = vec2((p.x - uCenter.x) * AR, p.y - uCenter.y) / uRadius;
  float d2 = dot(q, q);
  vec2 m = (uMouse - uCenter) * vec2(AR, 1.0);
  float a = t * 0.25 + k * 0.4;
  vec3 L = normalize(vec3(cos(a) * 0.6 + m.x * 1.6, sin(a) * 0.35 + m.y * 1.6, 0.75));
  if (d2 < 1.0) {
    vec3 n = vec3(q, sqrt(1.0 - d2));
    float lam = max(dot(n, L), 0.0);
    float lon = atan(n.x, n.z) + t * 0.12 + k * 0.05;
    float lat = asin(clamp(n.y, -1.0, 1.0));
    float w = fbm(vec2(lon * 1.6, lat * 2.2) + vec2(t * 0.03, 0.0));
    float bands = 0.5 + 0.5 * sin(lat * 9.0 + w * 6.0 + k);
    return lam * (0.35 + 0.75 * mix(w, bands, 0.45)) + pow(1.0 - n.z, 3.0) * 0.35;
  }
  float r = sqrt(d2);
  return exp(-(r - 1.0) * 5.0) * 0.22 + field(p, k, t);
}
#endif

#ifdef S_rings
// 1 — interfering ripples: one source at the focus, one at the pointer
float rings(vec2 p, float k, float t) {
  float d = length((p - uCenter) * vec2(AR, 1.0)) / uRadius;
  float d2 = length((p - uMouse) * vec2(AR, 1.0)) / uRadius;
  float w1 = 0.5 + 0.5 * cos(d * 13.0 - t * 2.2 + k * 0.6);
  float w2 = 0.5 + 0.5 * cos(d2 * 10.0 - t * 1.5);
  float core = smoothstep(0.3, 0.18, d) * 0.9;
  return max(core, (w1 * 0.7 + w1 * w2 * 0.45) * exp(-d * 0.75));
}
#endif

#ifdef S_rain
// 2 — falling glyph rain, blocky like terminal cells
float rain(vec2 p, float k, float t) {
  vec2 dp = p * uRes;
  float col = floor(dp.x / 5.0);
  float h = hash(vec2(col, 7.0));
  float on = step(0.42, hash(vec2(col, 3.0)));
  float cy = floor(dp.y / 5.0) * 5.0 / uRes.y;           // snap to a cell
  float u = cy * (1.4 + h * 1.6) + t * (0.12 + 0.3 * h) + h * 10.0;
  float tail = pow(1.0 - fract(u), 4.0);
  float flick = 0.75 + 0.25 * hash(vec2(col, floor(dp.y / 5.0) + floor(t * 8.0)));
  float focus = exp(-length((p - uCenter) * vec2(AR, 1.0)) / (uRadius * 2.0));
  return tail * on * flick * (0.3 + 0.8 * focus);
}
#endif

#ifdef S_horizon
// 3 — synth horizon: striped sun over a scrolling perspective grid.
// Grid lines are measured in screen dots so they stay one dot wide.
float horizon(vec2 p, float k, float t) {
  float hy = 0.24;
  if (p.y < hy) {
    float z = hy - p.y;                                   // 0 at the horizon
    float s = 0.35;
    float xw = (p.x - uCenter.x) * AR / z * s;            // world x
    float dx = abs(fract(xw + 0.5) - 0.5) * z / s / AR * uRes.x;
    float dw = s / z + t * 0.9 + k * 0.03;                // world depth
    float dz = abs(fract(dw + 0.5) - 0.5) * z * z / s * uRes.y;
    float lines = max(step(dx, 0.9), step(dz, 0.9));
    float fade = smoothstep(0.0, 0.12, z);
    return lines * (0.25 + 0.75 * fade) * smoothstep(0.004, 0.03, z) + exp(-z * 30.0) * 0.45;
  }
  float sr = 0.27;
  vec2 q = vec2((p.x - min(uCenter.x, 1.0 - 0.32 / AR)) * AR, p.y - (hy + sr * 0.55)) / sr;
  float d = length(q);
  if (d < 1.0) {
    // slats cut into the lower half, wider toward the horizon
    float sl = fract(q.y * 5.0 + t * 0.3);
    float cut = q.y < 0.2 ? step(1.0 - (0.2 - q.y) * 0.45, sl) : 0.0;
    return (0.62 + 0.35 * q.y) * (1.0 - cut);
  }
  return exp(-(d - 1.0) * 3.0) * 0.28 + field(p, k, t) * 0.6;
}
#endif

#ifdef S_waves
// 4 — flowing ribbons
float waves(vec2 p, float k, float t) {
  float x = (p.x - uCenter.x) * AR;
  float v = 0.0;
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float y0 = uCenter.y + (fi - 3.0) * uRadius * 0.2
      + uRadius * 0.38 * sin(x * 1.7 + t * 0.6 + fi * 0.55 + k * 0.12);
    float th = uRadius * (0.06 + 0.035 * sin(t * 0.8 + fi * 1.7));
    float shade = 0.55 + 0.45 * sin(x * 5.0 - t * 1.2 + fi * 1.3);
    v += smoothstep(th, 0.0, abs(p.y - y0)) * shade;
  }
  return min(v, 1.0) * exp(-abs(x) / (uRadius * 3.0)) + field(p, k, t) * 0.6;
}
#endif

#ifdef S_tunnel
// 5 — tunnel of rings and spokes, rushing forward
float tunnel(vec2 p, float k, float t) {
  vec2 q = (p - uCenter) * vec2(AR, 1.0) / uRadius;
  vec2 m = (uMouse - uCenter) * vec2(AR, 1.0) * 0.15;
  q -= m;
  float r = length(q);
  float a = atan(q.y, q.x);
  float z = 0.6 / (r + 0.04) + t * 1.1;
  float stripes = 0.5 + 0.5 * sin(z * 3.0 + k * 0.4);
  float spokes = 0.5 + 0.5 * sin(a * 8.0 + z * 0.5 + t * 0.3);
  return mix(stripes, stripes * spokes, 0.55) * smoothstep(0.08, 0.5, r) * exp(-r * 1.1) * 1.3;
}
#endif

#ifdef S_backdrop
// 6 — site backdrop: quiet topo field, mostly outside the content column
float backdrop(vec2 p, float k, float t) {
  vec2 sp = p + vec2(0.0, -uScroll * 0.35);
  float v = field(sp, k, t * 0.5) * 1.4;
  float side = smoothstep(uSide - 0.02, uSide + 0.1, abs(p.x - 0.5));
  return v * mix(0.3, 1.0, side);
}
#endif

float scene(vec2 p, float k) { return SCENE(p, k, uTime); }

void main() {
  AR = uRes.x / uRes.y;
  vec2 cell = floor(gl_FragCoord.xy);
  vec2 p = (cell + 0.5) / uRes;
  float th = bayer8(cell);
  float grain = (hash(cell + floor(uTime * 10.0)) - 0.5) * 0.08;

  vec2 off = vec2(2.0, -1.5) / uRes;          // misregistration of ink B
  // Under the copy the print keeps moving, just thinner and darker, so the
  // animation flows behind the text instead of stopping at a box.
  float m = texture2D(uMask, p).r;
  float mb = texture2D(uMask, p + off).r;
  float edge = 1.0;
#ifndef S_backdrop
  edge = smoothstep(0.0, 0.3, p.y); edge *= edge;          // melt into the page at the bottom
#endif
  float a = scene(p, 0.0) * uIntro * (1.0 - 0.6 * m) * edge;
  float b = scene(p + off, 1.0) * uIntro * 0.85 * (1.0 - 0.6 * mb) * edge;

  float inkA = step(max(th + grain, 0.03), a);
  float inkB = step(max(fract(th + 0.5) + grain, 0.03), b);

  vec3 col = uBg;
  col = mix(col, uInkB, inkB);
  col = mix(col, uInkA, inkA);
  col = mix(col, min(uInkA + uInkB, vec3(1.0)) * 0.95, inkA * inkB * 0.65);  // overprint
  col = mix(uBg, col, 1.0 - 0.86 * m);
  gl_FragColor = vec4(col, 1.0);
}
`;

const hex = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export const SCENES = ['planet', 'rings', 'rain', 'horizon', 'waves', 'tunnel', 'backdrop'] as const;
export type DitherScene = (typeof SCENES)[number];

/** Largest focus radius per scene, in canvas heights. */
const MAX_R: Record<DitherScene, number> = {
  planet: 0.4, rings: 0.5, rain: 0.6, horizon: 0.5, waves: 0.55, tunnel: 0.6, backdrop: 0.5,
};

export interface DitherOpts {
  still?: boolean;
  /** Animate at a calmer pace (prefers-reduced-motion). */
  calm?: boolean;
  scene?: DitherScene;
  /** Seconds added to the clock. */
  offset?: number;
  /** Element whose text must stay clear of ink. */
  copy?: HTMLElement | null;
  /** Fill the viewport (position: fixed) instead of the parent element. */
  fixed?: boolean;
  inkA?: string;
  inkB?: string;
  bg?: string;
}

/** Every line of text, plus buttons, pills and labels, in client px. */
function lineRects(copy: HTMLElement): DOMRect[] {
  const range = document.createRange();
  const out: DOMRect[] = [];
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent?.trim()) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) if (r.width && r.height) out.push(r);
  }
  copy.querySelectorAll('.btn, .pill, .label.fig').forEach((el) => out.push(el.getBoundingClientRect()));
  return out;
}

export function mountDither(canvas: HTMLCanvasElement, opts: DitherOpts = {}) {
  const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false, powerPreference: 'low-power' });
  if (!gl) return null;

  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  const sceneName = opts.scene ?? 'planet';
  const frag = `#define S_${sceneName}
#define SCENE ${sceneName}
` + FRAG;
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(prog);
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const U = (n: string) => gl.getUniformLocation(prog, n);
  const u = {
    res: U('uRes'), time: U('uTime'), mouse: U('uMouse'), center: U('uCenter'),
    radius: U('uRadius'), intro: U('uIntro'), scroll: U('uScroll'), side: U('uSide'),
  };
  gl.uniform3fv(U('uInkA'), hex(opts.inkA ?? '#d4ff3a'));
  gl.uniform3fv(U('uInkB'), hex(opts.inkB ?? '#ff2e88'));
  gl.uniform3fv(U('uBg'), hex(opts.bg ?? '#0a0a0b'));

  // One fragment per dither dot; CSS upscales with image-rendering: pixelated.
  const host = canvas.parentElement!;
  let center: [number, number] = [0.72, 0.5];
  let radius = 0.35;

  // the copy mask: line rects rasterised at dot resolution, then blurred
  const raw = document.createElement('canvas');
  const mask = document.createElement('canvas');
  const rawCtx = raw.getContext('2d')!;
  const maskCtx = mask.getContext('2d')!;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 1, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, new Uint8Array([0]));

  /** Where the text is, and so where the scene's focus can go. */
  const layout = () => {
    const cr = canvas.getBoundingClientRect();
    const W = cr.width || 1, H = cr.height || 1;
    const aspect = W / H;
    const rects = opts.copy ? lineRects(opts.copy) : [];
    const dw = canvas.width, dh = canvas.height;
    const sx = dw / W, sy = dh / H;
    raw.width = mask.width = dw;
    raw.height = mask.height = dh;
    rawCtx.fillStyle = '#fff';
    let x1 = 0, y1 = 0;                // right / top edge of the copy, 0..1, y up
    for (const r of rects) {
      const pad = 2;
      rawCtx.fillRect((r.left - pad - cr.left) * sx, (r.top - pad - cr.top) * sy, (r.width + pad * 2) * sx, (r.height + pad * 2) * sy);
      x1 = Math.max(x1, (r.right - cr.left) / W);
      y1 = Math.max(y1, 1 - (r.top - cr.top) / H);
    }
    maskCtx.fillStyle = '#000';
    maskCtx.fillRect(0, 0, dw, dh);
    // a wide, soft shadow rather than bars: two blurred passes stacked
    maskCtx.filter = `blur(${Math.max(3, 18 * sx)}px)`;
    maskCtx.drawImage(raw, 0, 0);
    maskCtx.drawImage(raw, 0, 0);
    maskCtx.filter = `blur(${Math.max(1.5, 6 * sx)}px)`;
    maskCtx.drawImage(raw, 0, 0);
    maskCtx.filter = 'none';
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, mask);
    const maxR = MAX_R[sceneName];
    if (!rects.length) {
      center = [0.72, 0.5];
      radius = maxR * 0.8;
      return;
    }
    const bar = 32 / H;
    const right = 1 - x1;            // free width right of the copy
    const above = 1 - bar - y1;      // free height above the copy
    if (innerWidth > 720) {
      // the scene sits just right of the copy and runs on behind it
      radius = Math.min(maxR, Math.max(0.36, right * aspect * 0.62));
      center = [Math.min(0.86, Math.max(0.66, x1 + right * 0.4)), 0.5 - bar / 2];
    } else {
      radius = Math.max(0.1, Math.min(maxR, above * 0.46, 0.5 * aspect));
      center = [0.64, y1 + above * 0.5];
    }
  };

  let lastW = -1, lastH = -1;
  const resize = () => {
    const cell = innerWidth > 1400 ? 4 : innerWidth > 720 ? 3 : 2.5;
    const w = opts.fixed ? innerWidth : host.clientWidth;
    const h = opts.fixed ? innerHeight : host.clientHeight;
    const cw = Math.max(1, Math.ceil(w / cell)), chh = Math.max(1, Math.ceil(h / cell));
    if (cw === lastW && chh === lastH) { layout(); return; }
    lastW = cw; lastH = chh;
    canvas.width = cw;
    canvas.height = chh;
    canvas.style.width = canvas.width * cell + 'px';
    canvas.style.height = canvas.height * cell + 'px';
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(u.side, Math.min(0.5, Math.min(1120, w) / 2 / Math.max(1, w)));
    layout();
  };
  resize();
  const ro = new ResizeObserver(() => {
    resize();
    if (opts.still) draw(performance.now());
  });
  ro.observe(opts.fixed ? document.documentElement : host);
  if (opts.fixed) addEventListener('resize', () => { resize(); draw(performance.now()); });
  // the headline scramble changes the copy box every frame: re-measure at most once a frame
  let pending = false;
  const cro = new ResizeObserver(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; layout(); });
  });
  if (opts.copy) cro.observe(opts.copy);
  // web fonts and the headline scramble move the text box after first paint
  const relayout = () => { layout(); if (opts.still) draw(performance.now()); };
  document.fonts?.ready.then(relayout);
  setTimeout(relayout, 2600);

  const target = { x: 0.7, y: 0.6 };
  const mouse = { x: 0.7, y: 0.6 };
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    target.x = (e.clientX - r.left) / r.width;
    target.y = 1 - (e.clientY - r.top) / r.height;
  };
  if (!opts.fixed) addEventListener('pointermove', onMove, { passive: true });

  const t0 = performance.now();
  let visible = true;
  const io = new IntersectionObserver((es) => (visible = es[0].isIntersecting));
  if (!opts.fixed) io.observe(canvas);

  const draw = (now: number) => {
    const t = (now - t0) / 1000;
    mouse.x += (target.x - mouse.x) * (opts.still ? 1 : 0.06);
    mouse.y += (target.y - mouse.y) * (opts.still ? 1 : 0.06);
    gl.uniform2f(u.res, canvas.width, canvas.height);
    const base = 8 + (opts.offset ?? 0);
    gl.uniform1f(u.time, opts.still ? base : t * (opts.calm ? 0.4 : 1) + base);
    gl.uniform2f(u.mouse, mouse.x, mouse.y);
    gl.uniform2f(u.center, center[0], center[1]);
    gl.uniform1f(u.radius, radius);
    gl.uniform1f(u.scroll, opts.still ? 0 : scrollY / Math.max(1, innerHeight));
    const intro = opts.still || opts.calm ? 1 : Math.min(1, t / 1.6);
    gl.uniform1f(u.intro, 1 - Math.pow(1 - intro, 3));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  let raf = 0;
  let last = 0;
  const loop = (now: number) => {
    // 30 fps is plenty for a dither and halves the GPU load
    if (visible && !document.hidden && now - last >= 32) {
      last = now;
      draw(now);
    }
    raf = requestAnimationFrame(loop);
  };
  if (opts.still) draw(performance.now());
  else raf = requestAnimationFrame(loop);

  return {
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      cro.disconnect();
      io.disconnect();
      removeEventListener('pointermove', onMove);
    },
  };
}
