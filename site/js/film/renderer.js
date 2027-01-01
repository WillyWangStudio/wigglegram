// Aligned frames in, finished film pictures out. WebGL2, everything between the first and the last pass in linear light.
//   source frame -> mesh from the plan (geometry) -> softness, exposure, white balance, vignette -> halation and bloom
//   -> grain in stops -> 3D LUT (the film) -> dust, dither -> paper, border and date
//   -> words: laid over the finished picture each time it is shown or read, so that typing and dragging do not develop it anew
// Lengths in a recipe are for a picture 1080 px wide, so that a small preview and a large export look alike.
import { mapRay, rayAt } from '../engine/plan.js';
import { makeLut, lutKey, LUT_MAX, LUT_A, wbGain } from './colour.js';
import { paintDust, rng } from './grain.js';

const NX = 36, NY = 48, KEEP_BYTES = 110e6, TILE = 512;
const HEAD = `#version 300 es
precision highp float; precision highp int;
in vec2 uv; out vec4 o;
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec3 dec(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 enc(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
`;
const PACK = half => half ? `vec4 pack(vec3 c, float a) { return vec4(c, a); }\nvec3 unpack(vec4 t) { return t.rgb; }\n`
  : `vec4 pack(vec3 c, float a) { return vec4(sqrt(clamp(c, 0., 4.) * .25), a); }\nvec3 unpack(vec4 t) { return t.rgb * t.rgb * 4.; }\n`; // no float targets here: eight bits, square root
const FULL = `#version 300 es
out vec2 uv; void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;
const MESH = `#version 300 es
layout(location = 0) in vec2 src; out vec2 uv; out vec2 st; uniform vec2 n;
void main() { st = vec2(float(gl_VertexID % int(n.x + 1.)), float(gl_VertexID / int(n.x + 1.))) / n; uv = src; gl_Position = vec4(st.x * 2. - 1., 1. - st.y * 2., 0., 1.); }`;

const ZERO = [0, 0, 0];
const GEOMETRY = `in vec2 st; uniform sampler2D tex; uniform vec2 size, pic; uniform float ratio, chroma; uniform vec3 gain, bend, shadeX, shadeY;
vec3 cubic(vec2 p) { // Catmull-Rom in five bilinear taps, on the encoded values so that bright edges do not ring
  vec2 q = p * size, c = floor(q - .5) + .5, f = q - c, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
  vec2 a = (c - 1.) / size, b = (c + w2 / w12) / size, d = (c + 2.) / size;
  vec3 s = textureLod(tex, vec2(b.x, a.y), 0.).rgb * w12.x * w0.y + textureLod(tex, vec2(a.x, b.y), 0.).rgb * w0.x * w12.y + textureLod(tex, b, 0.).rgb * w12.x * w12.y + textureLod(tex, vec2(d.x, b.y), 0.).rgb * w3.x * w12.y + textureLod(tex, vec2(b.x, d.y), 0.).rgb * w12.x * w3.y;
  return s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y);
}
vec3 take(vec2 p, vec2 dx, vec2 dy) {
  if (ratio < 1.2) return cubic(p);
  float l = max(0., log2(ratio) - 1.); return .25 * (textureLod(tex, p + .125 * dx + .375 * dy, l).rgb + textureLod(tex, p - .375 * dx + .125 * dy, l).rgb + textureLod(tex, p + .375 * dx - .125 * dy, l).rgb + textureLod(tex, p - .125 * dx - .375 * dy, l).rgb);
}
void main() {
  vec2 dx = dFdx(uv), dy = dFdy(uv); vec3 c = take(uv, dx, dy);
  if (chroma > 0.) { vec2 r = (st - .5) * pic / length(pic) * 2., k = (st - .5) * dot(r, r) * chroma, s = vec2(dot(vec2(dx.x, -dy.x), k * pic), dot(vec2(dx.y, -dy.y), k * pic)); c.r = take(uv + s, dx, dy).r; c.b = take(uv - s, dx, dy).b; }
  vec2 p = uv * 2. - 1.; c = dec(clamp(c, 0., 1.)); o = pack(c * gain * exp(bend * log(max(c, .004) / .18) + shadeX * p.x + shadeY * p.y), 1.); // the light of this view brought to that of the others
}`;
const BLUR = `uniform sampler2D tex; uniform vec2 d; uniform float s; // d: one texel along the axis, s: sigma in texels
void main() { vec4 t = texture(tex, uv); float w = 1.; int n = int(ceil(s * 1.6)); // pairs of texels in one tap
  for (int i = 1; i <= n; i++) { float a = float(2 * i - 1), b = a + 1., p = exp(-a * a / (2. * s * s)), q = exp(-b * b / (2. * s * s)), m = p + q, k = (a * p + b * q) / m; t += m * (texture(tex, uv + d * k) + texture(tex, uv - d * k)); w += 2. * m; }
  o = t / w; }`;
const EXPOSE = `uniform sampler2D tex, soft, edge; uniform vec2 pic, axis; uniform vec3 gain; uniform float sharpen, share, headroom, vig, flash, tilt; // share: how much of the picture is the soft one, the rest stays sharp underneath
void main() { vec3 t = unpack(texture(tex, uv)), v = mix(t, unpack(texture(soft, uv)), share), x = v; if (sharpen > 0.) x = max(vec3(0.), v + clamp(sharpen * (t - unpack(texture(edge, uv))), -.3 * t, min(.4 * t + .02, .6 * max(vec3(0.), 1. - max(t, v))))); // on top of what is left of the film's own softness. Sharper makes no new light: an edge that went over white would glow
  x *= gain * exp2(headroom * smoothstep(.55, 1., min(v.r, min(v.g, v.b)))); // a clipped white gets back some of the light it had
  vec2 r = (uv - .5 - axis) * pic / length(pic) * 2.; float r2 = dot(r, r), q = 1. + vig * r2; x /= q * q; if (flash > 0.) x *= exp2(flash * (exp(-r2 / .35) - .45)); o = pack(x * (1. + tilt * r.x), 1.); }`;
const LIGHTS = `uniform sampler2D tex; uniform int f; uniform float from; // f times smaller; rgb = the lights as each layer sees them, a = how much of the place is light
void main() { ivec2 p = ivec2(gl_FragCoord.xy) * f, m = textureSize(tex, 0); vec3 c = vec3(0.); float h = 0., n = 0.;
  for (int j = 0; j < f; j++) for (int i = 0; i < f; i++) { ivec2 q = p + ivec2(i, j); if (q.x >= m.x || q.y >= m.y) continue; vec3 x = unpack(texelFetch(tex, q, 0)), l = min(min(x, vec3(3.)), vec3(3., 1.5 * x.rr)); c += l * smoothstep(vec3(from), vec3(from + .75), l); h += smoothstep(from, from + .75, max(x.r, max(x.g, x.b))); n += 1.; }
  o = pack(c / n, h / n); }`;
const SMALL = `uniform sampler2D tex; uniform int f; void main() { ivec2 p = ivec2(gl_FragCoord.xy) * f, m = textureSize(tex, 0); vec4 c = vec4(0.); float n = 0.;
  for (int j = 0; j < f; j++) for (int i = 0; i < f; i++) { ivec2 q = p + ivec2(i, j); if (q.x < m.x && q.y < m.y) { vec4 t = texelFetch(tex, q, 0); c += vec4(unpack(t), t.a); n += 1.; } } o = pack(c.rgb / n, c.a / n); }`;
const LAMPS = `uniform sampler2D tex, wide; void main() { float g = 1. - min(1., texture(wide, uv).a); g *= g; o = pack(unpack(texture(tex, uv)) * (.5 + 5.5 * g * g), 1.); }`; // small lamps count for more than a white sky
const VEIL = `uniform sampler2D tex, lamps; void main() { o = pack(unpack(texture(tex, uv)) + .6 * unpack(texture(lamps, uv)), 1.); }`;
const SUM = `uniform sampler2D a, b, c; uniform vec3 k, tint; void main() { o = pack(tint * (k.x * unpack(texture(a, uv)) + k.y * unpack(texture(b, uv)) + k.z * unpack(texture(c, uv))), 1.); }`;
const SHOW = `uniform sampler2D tex; void main() { o = vec4(texture(tex, uv).rgb, 1.); }`; // to the screen
const SHEET = `uniform sampler2D tex; void main() { o = texture(tex, vec2(uv.x, 1. - uv.y)); }`; // the words in front
const INSET = `#version 300 es
layout(location = 0) in vec2 src; out vec2 uv; out vec2 at; uniform vec2 n; uniform vec4 box;
void main() { vec2 st = vec2(float(gl_VertexID % int(n.x + 1.)), float(gl_VertexID / int(n.x + 1.))) / n; uv = src; at = box.xy + st * box.zw; gl_Position = vec4(at.x * 2. - 1., 1. - at.y * 2., 0., 1.); }`;
const BEHIND = `in vec2 at; uniform sampler2D tex, sheet; uniform vec2 lean, rise; // the words behind the subject: the fourth byte of a source says how near each point is (0..250, 255: nobody knows). From rise.x to rise.y it covers them
void main() { vec4 t = texture(sheet, at - lean); float z = texture(tex, uv).a * 1.02; o = z > 1.005 ? t : t * (1. - smoothstep(rise.x, rise.y, z)); }`;
const GRAIN = `uniform sampler2D a, b, c; uniform vec4 k; void main() { o = (k.x * texture(a, uv) + k.y * texture(b, uv) - k.z * texture(c, uv)) * k.w; }`;
const FILM = `uniform sampler2D tex, red, veil, grain, dust, lut; uniform vec2 pic, at; uniform float bloom, clear, from, amount, share, digital, dusty, leak, salt; uniform vec4 leakAt; uniform vec3 leakA, leakB; uniform bool bare;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 cell(ivec3 i) { return texelFetch(lut, ivec2(i.x, i.y + i.z * textureSize(lut, 0).x), 0).rgb; } // the layers of the table stand one below the other. A 3D texture would do the same, but not on every Android: there the film came out black (tests/android)
vec3 film(vec3 c) { // tetrahedral lookup keeps greys grey
  const float K = ${Math.log(1 + LUT_A * LUT_MAX).toFixed(9)}; float n = float(textureSize(lut, 0).x) - 1.; vec3 p = log(1. + ${LUT_A.toFixed(1)} * clamp(c, 0., ${LUT_MAX.toFixed(1)})) / K * n, f = min(floor(p), n - 1.); ivec3 i = ivec3(f); f = p - f;
  vec3 a = cell(i), d = cell(i + 1); ivec3 e, g; vec4 w;
  if (f.x > f.y) { if (f.y > f.z) { e = ivec3(1,0,0); g = ivec3(1,1,0); w = vec4(1. - f.x, f.x - f.y, f.y - f.z, f.z); } else if (f.x > f.z) { e = ivec3(1,0,0); g = ivec3(1,0,1); w = vec4(1. - f.x, f.x - f.z, f.z - f.y, f.y); } else { e = ivec3(0,0,1); g = ivec3(1,0,1); w = vec4(1. - f.z, f.z - f.x, f.x - f.y, f.y); } }
  else { if (f.z > f.y) { e = ivec3(0,0,1); g = ivec3(0,1,1); w = vec4(1. - f.z, f.z - f.y, f.y - f.x, f.x); } else if (f.z > f.x) { e = ivec3(0,1,0); g = ivec3(0,1,1); w = vec4(1. - f.y, f.y - f.z, f.z - f.x, f.x); } else { e = ivec3(0,1,0); g = ivec3(1,1,0); w = vec4(1. - f.y, f.y - f.x, f.x - f.z, f.z); } }
  return w.x * a + w.y * cell(i + e) + w.z * cell(i + g) + w.w * d;
}
void main() {
  vec3 c = unpack(texture(tex, uv)); vec2 px = floor(uv * pic); float n = hash(px + salt) + hash(px + salt + 71.7) - 1.;
  if (bare) { o = vec4(enc(c) + n * .5 / 255., 1.); return; }
  float own = smoothstep(.6 * from, from + .4, max(c.r, max(c.g, c.b))); vec3 mist = unpack(texture(veil, uv));
  if (clear > 0.) c *= exp2(clamp(clear * log2((lum(c) + .01) / (lum(mist) + .01)), -.9, .9)); // the opposite of mist: every place moves away from its surroundings
  c = c * (1. - bloom) + mist * bloom + unpack(texture(red, uv)) * (1. - own); // the lamp itself stays white, only what is around it goes red
  if (leak > 0.) { // light that got in at an edge: a wide and a narrow tongue
    vec2 p = vec2(uv.x, 1. - uv.y) - leakAt.xy, d = vec2(cos(leakAt.z), sin(leakAt.z)); float u = dot(p, d), v = dot(p, vec2(-d.y, d.x)), wob = .06 * sin(v * 7. + leakAt.w) + .03 * sin(v * 17. + leakAt.w * 2.3);
    c += leak * (leakA * exp(-pow(max(0., u + wob) / .26, 1.4) - v * v / .5) + leakB * exp(-pow(max(0., u + wob * .5) / .1, 1.3) - v * v / .22));
  }
  if (amount > 0.) { vec4 g = texture(grain, (px + .5) / ${TILE}. + at); vec3 t = amount * (g.a * sqrt(1. - share) + sqrt(share) * g.rgb); if (digital > .5) c = max(vec3(0.), c + sqrt(.0002 + .012 * c) * t * vec3(1., 1., 1.5)); else c *= exp2(t); }
  c = film(c);
  if (dusty > 0.) { vec4 d = texture(dust, vec2(uv.x, 1. - uv.y)); c = c * (1. - d.a * dusty) + d.rgb * dusty; }
  o = vec4(c + n * .5 / 255., 1.);
}`;
const PRINT = `uniform sampler2D pic, over; uniform vec4 box; uniform vec3 paper; uniform bool top; // box: x, y, w, h of the picture in the output, 0..1 from the top left
void main() { vec2 p = vec2(uv.x, 1. - uv.y), q = (p - box.xy) / box.zw; vec3 c = all(greaterThanEqual(q, vec2(0.))) && all(lessThanEqual(q, vec2(1.))) ? texture(pic, vec2(q.x, 1. - q.y)).rgb : paper; if (top) { vec4 t = texture(over, p); c = c * (1. - t.a) + t.rgb; } o = vec4(c, 1.); }`;

export class FilmRenderer {
  static ok() { try { const c = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(2, 2), g = c.getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } }

  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); if (!gl) throw Object.assign(new Error('WebGL2 is missing'), { code: 'webgl' });
    this.canvas = canvas; this.onLost = null; this.sources = new Map(); this.views = new Map(); this.pool = []; this.live = []; this.plan = null; this.recipe = null; this.layout = null; this.maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.lostHandler = e => { e.preventDefault?.(); this.lost = true; this.onLost?.(); }; canvas.addEventListener('webglcontextlost', this.lostHandler);
    gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_half_float_linear');
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.disable(gl.DITHER); gl.disable(gl.BLEND);
    const probe = this.target(4, 4, true); this.half = probe.complete; this.free(probe); this.pool = [];
    const P = PACK(this.half), one = (fs, vs = FULL) => this.program(vs, HEAD + P + fs); this.prog = { geometry: one(GEOMETRY, MESH), blur: one(BLUR), expose: one(EXPOSE), lights: one(LIGHTS), small: one(SMALL), lamps: one(LAMPS), veil: one(VEIL), sum: one(SUM), grain: one(GRAIN), film: one(FILM), show: one(SHOW), print: one(PRINT), sheet: one(SHEET), behind: one(BEHIND, INSET) };
    this.empty = gl.createVertexArray(); this.mesh = gl.createVertexArray(); gl.bindVertexArray(this.mesh); const ix = new Uint16Array(NX * NY * 6);
    for (let y = 0, i = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const a = y * (NX + 1) + x, b = a + 1, c = a + NX + 1, d = c + 1; ix.set([a, c, b, b, c, d], i); i += 6; }
    this.index = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); this.vertex = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vertex); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    this.lut = gl.createTexture(); this.over = null; this.words = null; this.black = this.texture(1, 1, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /* ---------- small GL helpers ---------- */
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram(), add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; }, a = add(gl.VERTEX_SHADER, vs), b = add(gl.FRAGMENT_SHADER, fs); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (gl.isContextLost()) return { p, u: {} }; throw Object.assign(new Error('Shader: ' + (gl.getShaderInfoLog(b) || gl.getShaderInfoLog(a) || gl.getProgramInfoLog(p))), { code: 'webgl' }); }
    gl.deleteShader(a); gl.deleteShader(b); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const x = gl.getActiveUniform(p, i); u[x.name] = { at: gl.getUniformLocation(p, x.name), type: x.type }; } return { p, u };
  }
  texture(w, h, half, wrap) {
    const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, half ? gl.RGBA16F : gl.RGBA8, w, h); this.sampler(gl.TEXTURE_2D, gl.LINEAR, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE); return t;
  }
  sampler(kind, filter, wrap) { const gl = this.gl; for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(kind, k, v); }
  /** A texture that can be drawn into, from the pool if one of that shape is free. */
  target(w, h, half = this.half, wrap = false) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); const i = this.pool.findIndex(t => t.w === w && t.h === h && t.half === half && t.wrap === wrap); if (i >= 0) { const t = this.pool.splice(i, 1)[0]; this.live.push(t); return t; }
    const gl = this.gl, tex = this.texture(w, h, half, wrap), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const t = { tex, fb, w, h, half, wrap, complete: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE }; this.live.push(t); return t;
  }
  give(...ts) { for (const t of ts) if (t && this.live.includes(t)) { this.live.splice(this.live.indexOf(t), 1); this.pool.push(t); } }
  free(t) { if (!t) return; const gl = this.gl; gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); for (const l of [this.pool, this.live]) { const i = l.indexOf(t); if (i >= 0) l.splice(i, 1); } }
  /** Draw with a program into a target (null = the canvas). Values: numbers, arrays, booleans, textures. */
  pass(name, to, values, mesh = false) {
    const gl = this.gl, { p, u } = this.prog[name]; gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, to ? to.w : this.canvas.width, to ? to.h : this.canvas.height); let unit = 0;
    for (const [k, v] of Object.entries(values)) {
      const x = u[k]; if (!x) continue;
      if (x.type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); gl.uniform1i(x.at, unit++); }
      else if (typeof v === 'number' || typeof v === 'boolean') x.type === gl.FLOAT ? gl.uniform1f(x.at, v) : gl.uniform1i(x.at, v); else gl['uniform' + v.length + 'fv'](x.at, v);
    }
    if (mesh) { gl.bindVertexArray(this.mesh); gl.drawElements(gl.TRIANGLES, NX * NY * 6, gl.UNSIGNED_SHORT, 0); } else { gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.bindVertexArray(null);
  }
  /** Gaussian blur of t into a new target; sigma in texels. Wide blurs are done on a smaller copy. */
  blur(t, sigma, wrap = false) {
    let from = t; if (sigma > 6 && !wrap) { const f = 2 ** Math.floor(Math.log2(sigma / 3)); from = this.shrink(t, f); sigma = Math.sqrt(sigma * sigma / (f * f) - .25); }
    const a = this.target(from.w, from.h, from.half, wrap), b = this.target(from.w, from.h, from.half, wrap); this.pass('blur', a, { tex: from, d: [1 / a.w, 0], s: sigma }); this.pass('blur', b, { tex: a, d: [0, 1 / a.h], s: sigma }); this.give(a); if (from !== t) this.give(from); return b;
  }
  shrink(t, f) { const s = this.target(Math.ceil(t.w / f), Math.ceil(t.h / f)); this.pass('small', s, { tex: t, f }); return s; }

  /* ---------- what to draw ---------- */
  setPlan(plan) { this.plan = plan; this.forget(); }
  setLayout(layout) {
    const gl = this.gl; this.layout = layout; const { width, height, overlay } = layout; if (this.canvas.width !== width || this.canvas.height !== height) { this.canvas.width = width; this.canvas.height = height; }
    if (this.over) { gl.deleteTexture(this.over); this.over = null; } if (overlay) this.over = this.sheet(overlay); this.setWords(null); // they were set for the size before
    this.forget(); for (const t of [...this.pool]) this.free(t); this.dropDust(); this.tileKey = '';
  }
  /** Words on the print, as canvases of its size: { under: the darker edge below them, top: in front, back: behind the subject, rise(k) -> [from, to]: how near something in view k is that covers them, lean(k) -> [x, y]: how far they move in view k, in shares of the print }. null: none */
  setWords(w) { const gl = this.gl, was = this.words; this.words = null; if (was) for (const t of [was.under, was.top, was.back]) if (t) gl.deleteTexture(t); if (w && (w.top || w.back) && !this.lost) this.words = { ...w, under: w.under && this.sheet(w.under), top: w.top && this.sheet(w.top), back: w.back && this.sheet(w.back) }; }
  /** A canvas with see-through parts as a texture. */
  sheet(c) { const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); this.sampler(gl.TEXTURE_2D, gl.LINEAR, gl.CLAMP_TO_EDGE); return t; }
  setRecipe(recipe, { draft = false } = {}) {
    const gl = this.gl, c = lutKey(recipe), n = draft && this.lutKey !== 33 + c ? 17 : 33, key = n + c; /* a slider that is not in the table leaves it as fine as it is, or the picture would jump when the finger comes and goes */ this.recipe = recipe; this.forget(); if (key === this.lutKey) return; this.lutKey = key;
    const L = makeLut(recipe, n), D = new Float32Array(n ** 3 * 4); for (let i = 0, j = 0; i < L.length; i += 3, j += 4) { D[j] = L[i]; D[j + 1] = L[i + 1]; D[j + 2] = L[i + 2]; D[j + 3] = 1; }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.lut); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, n, n * n, 0, gl.RGBA, gl.FLOAT, D); this.sampler(gl.TEXTURE_2D, gl.NEAREST, gl.CLAMP_TO_EDGE);
  }
  /** Up to iOS 27.3 what is painted while the app goes to the background is thrown away without a word (ANGLE: NotPermitted is not fatal). stage.js paints it anew. */
  touched() { this.fed = performance.now(); if (globalThis.document?.hidden) this.stale = true; }
  setSource(frame, image) { this.touched();
    const gl = this.gl, w = image.displayWidth || image.videoWidth || image.width, h = image.displayHeight || image.videoHeight || image.height; let s = this.sources.get(frame); gl.activeTexture(gl.TEXTURE0);
    if (s && (s.w !== w || s.h !== h)) { gl.deleteTexture(s.tex); s = null; } const fresh = !s; if (!s) { s = { tex: gl.createTexture(), w, h }; this.sources.set(frame, s); }
    gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); if (fresh) { this.sampler(gl.TEXTURE_2D, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } gl.generateMipmap(gl.TEXTURE_2D);
    this.plan?.views.forEach((v, k) => { if (v.frame === frame) this.forget(k); });
  }
  hasSource(frame) { return this.sources.has(frame); }
  dropSources(keep = []) { const k = new Set(keep); for (const [f, s] of this.sources) if (!k.has(f)) { this.gl.deleteTexture(s.tex); this.sources.delete(f); } }
  forget(k) { if (k !== undefined) { const v = this.views.get(k); if (v) { this.give(v); this.views.delete(k); } return; } for (const v of this.views.values()) this.give(v); this.views.clear(); }

  /* ---------- grain and dust ---------- */
  grainTile(size, clump, U) { // white noise, filtered to three sizes and put together with unit variance
    const s = Math.max(.35, size * U), key = [s.toFixed(3), clump].join(); if (key === this.tileKey) return this.tile; this.tileKey = key; const gl = this.gl;
    if (!this.noise) {
      this.noise = this.texture(TILE, TILE, true, true); const R = rng(11), D = new Float32Array(TILE * TILE * 4); for (let i = 0; i < D.length; i += 2) { const r = Math.sqrt(-2 * Math.log(1 - R())), a = 6.283185307 * R(); D[i] = r * Math.cos(a); D[i + 1] = r * Math.sin(a); } if (!this.half) this.white = D;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TILE, TILE, gl.RGBA, gl.FLOAT, D); }
    const kernel = z => { const n = Math.ceil(z * 1.35) * 2, k = []; let t = 0; for (let i = -n; i <= n; i++) t += k[i + n] = Math.exp(-i * i / (2 * z * z)); return i => Math.abs(i) > n ? 0 : k[i + n] / t; }, ks = [s, s * 2.2, s * 7].map(kernel), cov = (a, b) => { let t = 0; for (let i = -200; i <= 200; i++) t += ks[a](i) * ks[b](i); return t * t; };
    const sd = [0, 1, 2].map(i => Math.sqrt(cov(i, i))), k = [(1 - clump) / sd[0], clump / sd[1], .1 / sd[2]], v = k[0] ** 2 * cov(0, 0) + k[1] ** 2 * cov(1, 1) + k[2] ** 2 * cov(2, 2) + 2 * k[0] * k[1] * cov(0, 1) - 2 * k[0] * k[2] * cov(0, 2) - 2 * k[1] * k[2] * cov(1, 2);
    if (!this.half) { // this graphics card cannot draw into half floats: the same tile by hand
      const run = (S, z) => { const n = Math.ceil(z * 1.35) * 2, w = kernel(z), T = new Float32Array(S.length); for (let i = -n; i <= n; i++) { const f = w(i); for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) { const a = (x * TILE + y) * 4, b = (y * TILE + (x + i & TILE - 1)) * 4; T[a] += f * S[b]; T[a + 1] += f * S[b + 1]; T[a + 2] += f * S[b + 2]; T[a + 3] += f * S[b + 3]; } } return T; };
      const f = [s, s * 2.2, s * 7].map(z => run(run(this.white, z), z)), D = f[0], u = 1 / Math.sqrt(v); for (let i = 0; i < D.length; i++) D[i] = (k[0] * D[i] + k[1] * f[1][i] - k[2] * f[2][i]) * u;
      this.tile ||= this.texture(TILE, TILE, true, true); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tile); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TILE, TILE, gl.RGBA, gl.FLOAT, D); return this.tile;
    }
    const w = { tex: this.noise, w: TILE, h: TILE, half: true }, f = [s, s * 2.2, s * 7].map(z => this.blur(w, z, true)); this.free(this.tile); this.tile = this.target(TILE, TILE, true, true); this.pass('grain', this.tile, { a: f[0], b: f[1], c: f[2], k: [...k, 1 / Math.sqrt(v)] }); this.give(...f); return this.tile;
  }
  dustFor(k, w, h, seed, much) { const key = [k, w, h, seed, much].join(); if (this.dust?.has(key)) return this.dust.get(key); this.dust ||= new Map(); if (this.dust.size > 9) this.dropDust(true); const t = this.sheet(paintDust(w, h, seed * 97 + k * 13 + 5, much)); this.dust.set(key, t); return t; }
  dropDust(again) { for (const t of this.dust?.values() || []) this.gl.deleteTexture(t); this.dust = again ? new Map() : null; }

  /* ---------- drawing ---------- */
  /** For each knot of the mesh the place in the source of this view. */
  grid(v) {
    const { plan, gl } = this, xy = new Float32Array((NX + 1) * (NY + 1) * 2);
    for (let y = 0, i = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) { const m = mapRay(plan, v, ...rayAt(plan, x / NX * 2 - 1, y / NY * 2 - 1)); xy[i++] = m[0] * plan.F / plan.w + .5; xy[i++] = m[1] * plan.F / plan.h + .5; }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertex); gl.bufferData(gl.ARRAY_BUFFER, xy, gl.DYNAMIC_DRAW);
  }
  /** The finished view k as a target of the output size (kept while there is room). */
  view(k, bare = false) {
    const id = bare ? 'bare' + k : k; if (this.views.has(id)) return this.views.get(id); const { plan, recipe: R, layout: L, gl } = this, v = plan?.views[k] /* none yet: another work is just being opened */, s = v && this.sources.get(v.frame); if (!s || !R || !L) return null;
    const w = Math.round(L.pic.w), h = Math.round(L.pic.h), W = Math.min(w, h), U = W / 1080, [half, all, has] = plan.turn % 180 ? [plan.crop.hh, plan.h, s.h] : [plan.crop.hw, plan.w, s.w] /* what of the source runs along the width of the print */; this.grid(v);
    const r = rng((k + 1) * 7919), l = bare ? 0 : R.lens || 0, dev = () => (r() + r() - 1) * l, ratio = 2 * half * plan.F / all * has / w, org = this.target(w, h), hold = [org], keep = t => (hold.push(t), t), none = this.black; // every lens is a little different
    this.pass('geometry', org, { tex: s.tex, n: [NX, NY], size: [s.w, s.h], pic: [w, h], ratio, gain: v.gain, bend: v.tone ? v.tone.slice(0, 3) : ZERO, shadeX: v.tone ? v.tone.slice(3, 6) : ZERO, shadeY: v.tone ? v.tone.slice(6, 9) : ZERO, chroma: bare ? 0 : (R.chroma || 0) * .014 }, true);
    const f = this.target(w, h, false);
    if (bare) this.pass('film', f, { tex: org, bare: true, pic: [w, h], salt: 0, red: none, veil: none, grain: none, dust: none, lut: this.lut });
    else {
      const blurred = s => s * U > .15 ? keep(this.blur(org, s * U)) : org, soft = (R.share ?? 1) > 0 ? blurred(R.soft) : org, edge = R.sharpen > 0 ? blurred(R.edge || 1.1) : org, a = keep(this.target(w, h)), wb = wbGain(R.temp + dev() * .22, R.tint + dev() * .14), ev = 2 ** (R.ev + dev() * .35), H = R.halation, B = R.bloom, G = R.grain;
      this.pass('expose', a, { tex: org, soft, edge, pic: [w, h], axis: [dev() * .16, dev() * .16], gain: wb.map(x => x * ev), sharpen: R.sharpen, share: R.share ?? 1, headroom: R.headroom, vig: 2 ** ((R.vignette + Math.abs(dev()) * .5) / 2) - 1, flash: R.flash || 0, tilt: dev() * .12 });
      let red = none, veil = none;
      if (H.amount > 0 || B.amount > 0 || R.clear > 0) {
        const q = Math.max(1, Math.round(W / 270)), light = keep(this.target(Math.ceil(w / q), Math.ceil(h / q))), lamps = keep(this.target(light.w, light.h)); this.pass('lights', light, { tex: a, f: q, from: H.threshold }); const wide = this.blur(light, .045 * W / q); this.pass('lamps', lamps, { tex: light, wide }); this.give(wide);
        const sum = (t, radius, ms, ks, tint) => { const b = ms.map(m => this.blur(t, Math.max(.3, m * radius * W / q))), z = keep(this.target(light.w, light.h)); this.pass('sum', z, { a: b[0], b: b[1], c: b[2], k: ks, tint }); this.give(...b); return z; };
        if (H.amount > 0) red = sum(lamps, H.radius, [.45, 1, 2], [.35, .4, .25], H.color.map(x => x * H.amount));
        if (B.amount > 0 || R.clear > 0) { const all = this.shrink(a, q), t = this.target(light.w, light.h); this.pass('veil', t, { tex: all, lamps }); this.give(all); veil = sum(t, B.radius, [1, 3, 8], [.45, .33, .22], [1, 1, 1]); this.give(t); }
      }
      const q = rng((R.leakSeed || 1) * 7919 + 3), side = Math.floor(q() * 4), along = .15 + q() * .7, ang = [0, Math.PI, Math.PI / 2, -Math.PI / 2][side] + (q() - .5) * .9, leakAt = [[0, along], [1, along], [along, 0], [along, 1]][side], warm = q();
      this.pass('film', f, { tex: a, red, veil, bare: false, pic: [w, h], lut: this.lut, bloom: B.amount, clear: R.clear || 0, from: H.threshold, grain: G.amount > 0 ? this.grainTile(G.size, G.clump, U) : none, amount: G.amount * Math.sqrt((1 + .0796 / G.size ** 2) / (1 + .0796 / (G.size * U) ** 2)), share: R.bw ? 0 : G.color, digital: G.digital || 0, at: [r(), r()].map(v => Math.floor(v * TILE) / TILE), salt: k * 37 % 251,
        dust: R.dust > 0 ? this.dustFor(k, w, h, R.leakSeed || 1, R.dust) : none, dusty: R.dust > 0 ? Math.min(1, .35 + 1.3 * R.dust) : 0,
        leak: (R.leak || 0) * (1 + .35 * (r() - .5)), leakAt: [...leakAt, ang, q() * 6.28 + k * .25], leakA: warm < .75 ? [1.5, .42 + warm * .2, .06] : [1.2, .25, .55], leakB: [2.2, 1.3, .45] });
    }
    this.give(...hold); const plain = L.pic.x === 0 && L.pic.y === 0 && w === L.width && h === L.height && !this.over; let done = f;
    if (!plain) { done = this.target(L.width, L.height, false); this.pass('print', done, { pic: f, over: this.over || none, top: !!this.over, box: [L.pic.x / L.width, L.pic.y / L.height, L.pic.w / L.width, L.pic.h / L.height], paper: hex(L.paper || '#ffffff') }); this.give(f); }
    const room = Math.max(1, Math.floor(KEEP_BYTES / (L.width * L.height * 4))); while (this.views.size >= room) { const old = this.views.keys().next().value; this.forget(old); } this.views.set(id, done); return done;
  }
  /** The finished view on its way out, with the words on it. to: null = the canvas */
  out(k, t, to) {
    this.pass('show', to, { tex: t }); const w = this.words; if (!w) return; const { gl, plan, layout: L } = this, v = plan.views[k], s = this.sources.get(v?.frame); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (w.under) this.pass('sheet', to, { tex: w.under }); if (w.back && s) { this.grid(v); this.pass('behind', to, { tex: s.tex, sheet: w.back, n: [NX, NY], box: [L.pic.x / L.width, L.pic.y / L.height, L.pic.w / L.width, L.pic.h / L.height], lean: w.lean(k), rise: w.rise(k) }, true); }
    if (w.top) this.pass('sheet', to, { tex: w.top }); gl.disable(gl.BLEND);
  }
  draw(k, { bare = false } = {}) { if (this.lost) return false; const t = this.view(k, bare); if (!t) return false; bare ? this.pass('show', null, { tex: t }) : this.out(k, t, null); return true; } // a plain draw call: WebKit loses blits to a canvas whose size has changed
  /** The finished view very small and without its words: { rgba, width, height }, the first row at the bottom. For the colour of the ink */
  glance(k, across = 48) { const p = !this.lost && this.view(k); if (!p) return null; const gl = this.gl, f = Math.max(1, Math.round(p.w / across)), t = this.target(Math.ceil(p.w / f), Math.ceil(p.h / f), false), rgba = new Uint8Array(t.w * t.h * 4); this.pass('small', t, { tex: p, f }); gl.readPixels(0, 0, t.w, t.h, gl.RGBA, gl.UNSIGNED_BYTE, rgba); this.give(t); return gl.isContextLost() ? null : { rgba, width: t.w, height: t.h }; }
  read(k, { bare = false } = {}) { this.touched(); let t = !this.lost && this.view(k, bare); if (!t) throw Object.assign(new Error('nothing to read'), { code: this.lost ? 'lost' : 'webgl' }); if (this.words && !bare) { const o = this.target(t.w, t.h, false); this.out(k, t, o); this.give(o); t = o; } const gl = this.gl, rgba = new Uint8Array(t.w * t.h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.readPixels(0, 0, t.w, t.h, gl.RGBA, gl.UNSIGNED_BYTE, rgba); if (gl.isContextLost()) throw Object.assign(new Error('lost'), { code: 'lost' }); /* it went in this very moment: the picture is black */ return { rgba, width: t.w, height: t.h, flipY: true }; }
  /**
   * The same picture at another size, for a file, while the one on screen goes on as if nothing had happened. read(k) as above; close() gives the
   * memory back. image: a sharper source for this one view, because a smooth swing has only small ones on the card.
   */
  side(layout) {
    const mine = { layout, sources: this.sources, views: new Map(), over: null, words: null, dust: null, tile: null, tileKey: '' }, own = new Set(), swap = () => { for (const k in mine) [this[k], mine[k]] = [mine[k], this[k]]; };
    const inside = f => { const had = new Set([...this.pool, ...this.live]); swap(); try { return f(); } finally { swap(); for (const t of [...this.pool, ...this.live]) if (!had.has(t)) own.add(t); } }; // in one go: nothing else draws in between
    if (this.layout?.width !== layout.width || this.layout?.height !== layout.height) for (const t of [...this.pool]) this.free(t); // the loop on screen has its views and needs these only after the next change
    if ((layout.overlay || layout.words) && !this.lost) inside(() => { if (layout.overlay) this.over = this.sheet(layout.overlay); this.setWords(layout.words); });
    return {
      glance: k => inside(() => { try { return this.glance(k); } finally { this.forget(); } }),
      read: (k, image = null) => { if (image) mine.sources = new Map(); return inside(() => { try { if (image) this.setSource(this.plan.views[k].frame, image); return this.read(k); } finally { this.forget(); if (image) this.dropSources(); } }); },
      close: () => { inside(() => { this.forget(); this.dropDust(); if (this.over) this.gl.deleteTexture(this.over); this.over = null; this.setWords(null); if (this.half) this.free(this.tile); else if (this.tile) this.gl.deleteTexture(this.tile); this.tile = null; }); for (const t of own) if (this.pool.includes(t)) this.free(t); own.clear(); } // one that the screen has taken over meanwhile stays
    };
  }
  dispose() { this.onLost = null; this.canvas.removeEventListener('webglcontextlost', this.lostHandler); this.gl.getExtension('WEBGL_lose_context')?.loseContext(); this.sources.clear(); this.views.clear(); this.pool = []; this.live = []; }
}
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255);
