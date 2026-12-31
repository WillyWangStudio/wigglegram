// film-look-gl.mjs - WebGL2 version of film-look-ref.mjs (same maths, same parameters; compared with it look by look in Chromium and WebKitGTK, numbers in film-look.md).
//
//   const film = createFilm(gl);  film.setLook(LOOKS[0]);  film.render(source, w, h, { frame: 0, target: null });
//
// source: ImageBitmap / canvas / video / image, or an SRGB8_ALPHA8 WebGLTexture of w x h pixels, first row = top of the picture.
// Passes: soft X -> soft Y + exposure (full size) -> highlights at 1/4 -> gate -> blurs -> composite + grain + LUT + dither.
import { lookParams, makeLut, makeGrainTile, wbGain, grainOffset, grainAmp, LUT_MAX } from './film-look-ref.mjs';

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
`;
const VERT = `#version 300 es
void main(){ gl_Position = vec4(vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.), 0., 1.); }`;
// E / D: storage of linear light in the render targets. Half float: as is. RGB10_A2 fallback: square root, range 0..4.
const store = half => half ? `#define E(v) (v)\n#define D(v) (v)\n` : `#define E(v) sqrt(clamp((v)*.25,0.,1.))\n#define D(v) ((v)*(v)*4.)\n`;

const SOFT_X = `uniform sampler2D t; uniform float sigma; out vec4 o;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); int W = textureSize(t,0).x - 1;
  if (sigma < .15) { o = vec4(E(texelFetch(t,p,0).rgb),1.); return; }
  int R = max(1, int(ceil(sigma*3.2))); vec3 s = vec3(0.); float n = 0.;
  for (int i = -R; i <= R; i++) { float k = exp(-float(i*i)/(2.*sigma*sigma)); s += k*texelFetch(t, ivec2(clamp(p.x+i,0,W),p.y),0).rgb; n += k; }
  o = vec4(E(s/n),1.); }`;
const SOFT_Y = `uniform sampler2D t, tSrc; uniform float sigma, sharpen, headroom, vig, flash; uniform vec3 gain; uniform vec2 size; out vec4 o;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); int H = int(size.y) - 1; vec3 x;
  if (sigma < .15) x = D(texelFetch(t,p,0).rgb);
  else { int R = max(1, int(ceil(sigma*3.2))); vec3 s = vec3(0.); float n = 0.;
    for (int i = -R; i <= R; i++) { float k = exp(-float(i*i)/(2.*sigma*sigma)); s += k*D(texelFetch(t, ivec2(p.x,clamp(p.y+i,0,H)),0).rgb); n += k; } x = s/n; }
  if (sharpen > 0.) { vec3 v = texelFetch(tSrc,p,0).rgb; x = max(vec3(0.), v + clamp(sharpen*(v-x), -.35*v, .35*v+.02)); }
  x *= gain * exp2(headroom*smoothstep(.55,1.,min(x.r,min(x.g,x.b))));                   // headroom for display whites, exposure, white balance
  vec2 d = gl_FragCoord.xy - size*.5; float r2 = dot(d,d)/(dot(size,size)*.25), v = 1. + vig*r2; x /= v*v;
  if (flash > 0.) x *= exp2(flash*(exp(-r2/.35)-.45));
  o = vec4(E(x),1.); }`;
const SMALL = `uniform sampler2D t; uniform int f; uniform float T; layout(location=0) out vec4 lamp; layout(location=1) out vec4 all; layout(location=2) out vec4 mask;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy)*f, m = textureSize(t,0); vec3 a = vec3(0.), b = vec3(0.); float h = 0., n = 0.;
  for (int j = 0; j < f; j++) for (int i = 0; i < f; i++) { ivec2 q = p + ivec2(i,j); if (q.x >= m.x || q.y >= m.y) continue; vec3 x = D(texelFetch(t,q,0).rgb);
    vec3 l = min(min(x,vec3(3.)), vec3(3.,1.5*x.rr)); a += l*smoothstep(vec3(T),vec3(T+.75),l); b += x; h += smoothstep(T,T+.75,max(x.r,max(x.g,x.b))); n += 1.; }
  lamp = vec4(E(a/n),1.); all = vec4(E(b/n),1.); mask = vec4(E(vec3(h/n)),1.); }`;
const SHRINK = `uniform sampler2D t; uniform int f; out vec4 o;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy)*f, m = textureSize(t,0); vec3 a = vec3(0.); float n = 0.;
  for (int j = 0; j < f; j++) for (int i = 0; i < f; i++) { ivec2 q = p + ivec2(i,j); if (q.x >= m.x || q.y >= m.y) continue; a += D(texelFetch(t,q,0).rgb); n += 1.; } o = vec4(E(a/n),1.); }`;
const GAUSS = `uniform sampler2D t; uniform float sigma; uniform ivec2 dir; out vec4 o;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(t,0) - 1; int R = max(1, int(ceil(sigma*3.2))); vec3 s = vec3(0.); float n = 0.;
  for (int i = -R; i <= R; i++) { float k = exp(-float(i*i)/(2.*sigma*sigma)); s += k*D(texelFetch(t, clamp(p+dir*i,ivec2(0),m),0).rgb); n += k; } o = vec4(E(s/n),1.); }`;
const UP = `vec3 up(sampler2D t, float f){ vec2 s = vec2(textureSize(t,0)); return D(texture(t, gl_FragCoord.xy/(f*s)).rgb); }\n`;
const GATE = UP + `uniform sampler2D tLamp, tWide, tAll; uniform float fWide; layout(location=0) out vec4 lamp; layout(location=1) out vec4 all;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); float g = 1. - min(1., up(tWide,fWide).r); vec3 l = D(texelFetch(tLamp,p,0).rgb)*(.5 + 5.5*g*g*g*g);     // small lamps count for more than a white sky
  lamp = vec4(E(l),1.); all = vec4(E(D(texelFetch(tAll,p,0).rgb) + .6*l),1.); }`;
const SUM = UP + `uniform sampler2D a, b, c; uniform vec3 f, k; uniform vec3 tint; out vec4 o; void main(){ o = vec4(E(tint*(k.x*up(a,f.x) + k.y*up(b,f.y) + k.z*up(c,f.z))),1.); }`;
const FINAL = `uniform sampler2D tScene, tRed, tVeil, tGrain, tSrc; uniform sampler3D tLut; uniform float f, T, bloom, lutN, strength, dither; uniform vec2 grain; uniform int digital, flip; uniform ivec2 size, off; uniform float seed; out vec4 o;
vec3 enc(vec3 v){ return mix(12.92*v, 1.055*pow(max(v,vec3(1e-9)),vec3(1./2.4))-.055, step(.0031308,v)); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 lut(vec3 x){                                                        // tetrahedral, log axis
  vec3 u = log(1. + 64.*clamp(x,0.,${LUT_MAX}.))*(${(1 / Math.log(1 + 64 * LUT_MAX)).toFixed(9)}*(lutN-1.)); ivec3 i = min(ivec3(u), ivec3(int(lutN)-2)); vec3 w = u - vec3(i);
  vec3 a = step(w.yzx,w), b = step(w.zxy,w);                             // a: x>=y, y>=z, z>=x     b: x>=z, y>=x, z>=y
  ivec3 p1 = ivec3(a.x*b.x > .5 ? 1 : 0, a.x*b.x <= .5 && a.y*(1.-a.x) > .5 ? 1 : 0, 0); p1.z = 1 - p1.x - p1.y;
  ivec3 lo = ivec3(0); float mn = min(w.x,min(w.y,w.z)), mx = max(w.x,max(w.y,w.z)), md = w.x+w.y+w.z-mn-mx;
  if (p1.x == 1) lo = w.y >= w.z ? ivec3(0,0,1) : ivec3(0,1,0); else if (p1.y == 1) lo = w.z > w.x ? ivec3(1,0,0) : ivec3(0,0,1); else lo = w.x >= w.y ? ivec3(0,1,0) : ivec3(1,0,0);
  return (1.-mx)*texelFetch(tLut,i,0).rgb + (mx-md)*texelFetch(tLut,i+p1,0).rgb + (md-mn)*texelFetch(tLut,i+1-lo,0).rgb + mn*texelFetch(tLut,i+1,0).rgb; }
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec2 uv = gl_FragCoord.xy; if (flip == 1) { p.y = size.y-1-p.y; uv.y = float(size.y)-uv.y; }
  vec3 x = D(texelFetch(tScene,p,0).rgb); float own = smoothstep(.6*T,T+.4,max(x.r,max(x.g,x.b))); vec2 q = uv/(f*vec2(textureSize(tRed,0)));
  x = x*(1.-bloom) + D(texture(tVeil,q).rgb) + D(texture(tRed,q).rgb)*(1.-own);      // what is bright itself keeps its colour, only the surroundings of a light go red
  vec4 g = (texelFetch(tGrain,(p+off)&511,0)*255.-128.)/31.75; vec3 n = g.a*grain.x + g.rgb*grain.y;
  if (digital == 1) x = max(vec3(0.), x + sqrt(.0002+.012*x)*n*vec3(1.,1.,1.5)); else x *= exp2(n);
  vec3 c = lut(x); if (strength < 1.) c = mix(enc(texelFetch(tSrc,p,0).rgb), c, strength);
  vec2 r = vec2(p) + seed*vec2(37.,17.); o = vec4(c + dither*(hash(r)+hash(r+91.7)-1.)*(.5/255.), 1.); }`;

export function createFilm(gl, { forceFallback = false } = {}) {
  const half = !forceFallback && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')), FMT = half ? gl.RGBA16F : gl.RGB10_A2;
  const compile = fs => {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, HEAD + store(half) + fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [a.type, gl.getUniformLocation(p, a.name)]; } return { p, u };
  };
  const P = { sx: compile(SOFT_X), sy: compile(SOFT_Y), small: compile(SMALL), shrink: compile(SHRINK), gauss: compile(GAUSS), gate: compile(GATE), sum: compile(SUM), final: compile(FINAL) };
  const vao = gl.createVertexArray(), fbo = gl.createFramebuffer(), pool = [];
  const tex = (target, filter, wrap) => { const t = gl.createTexture(); gl.bindTexture(target, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_WRAP_R, wrap]]) gl.texParameteri(target, k, v); return t; };
  const get = (w, h) => { let r = pool.find(q => !q.busy && q.w === w && q.h === h); if (!r) { r = { t: tex(gl.TEXTURE_2D, gl.LINEAR, gl.CLAMP_TO_EDGE), w, h }; gl.texStorage2D(gl.TEXTURE_2D, 1, FMT, w, h); pool.push(r); } r.busy = true; return r; }, free = (...a) => a.forEach(r => { r.busy = false; });
  function draw(prog, outs, w, h, uni) {                               // outs: array of targets, or null = canvas / caller's framebuffer
    if (outs) { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); for (let i = 0; i < 3; i++) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, outs[i] ? outs[i].t : null, 0); gl.drawBuffers(outs.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); }
    gl.viewport(0, 0, w, h); gl.useProgram(prog.p); gl.bindVertexArray(vao); let unit = 0;
    for (const k in uni) { const q = prog.u[k]; if (!q) continue; const [t, l] = q, v = uni[k];
      if (t === gl.SAMPLER_2D || t === gl.SAMPLER_3D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(t === gl.SAMPLER_2D ? gl.TEXTURE_2D : gl.TEXTURE_3D, v.t || v); gl.uniform1i(l, unit++); }
      else if (t === gl.FLOAT) gl.uniform1f(l, v); else if (t === gl.INT) gl.uniform1i(l, v); else if (t === gl.FLOAT_VEC2) gl.uniform2f(l, ...v); else if (t === gl.FLOAT_VEC3) gl.uniform3f(l, ...v); else if (t === gl.INT_VEC2) gl.uniform2i(l, ...v); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const blur = (t, sigma) => {                                         // returns { t, w, h, f }: a copy that is f times smaller for wide blurs
    const f = sigma > 6 ? 2 ** Math.floor(Math.log2(sigma / 3)) : 1; let a = t; const w = Math.ceil(t.w / f), h = Math.ceil(t.h / f);
    if (f > 1) { a = get(w, h); draw(P.shrink, [a], w, h, { t, f }); sigma = Math.sqrt(sigma * sigma / (f * f) - 0.25); }
    const b = get(w, h), c = get(w, h); draw(P.gauss, [b], w, h, { t: a, sigma, dir: [1, 0] }); draw(P.gauss, [c], w, h, { t: b, sigma, dir: [0, 1] }); free(b); if (f > 1) free(a); c.f = f; return c;
  };
  let look = null, lutT = null, lutN = 0; const tiles = new Map(), src = tex(gl.TEXTURE_2D, gl.NEAREST, gl.CLAMP_TO_EDGE);
  const grainTile = (sigma, clump) => {
    const k = sigma.toFixed(3) + '/' + clump; if (!tiles.has(k)) { const g = makeGrainTile(512, sigma, clump, 11), b = new Uint8Array(g.length); for (let i = 0; i < b.length; i++) b[i] = Math.max(0, Math.min(255, Math.round(128 + 31.75 * g[i]))); const t = tex(gl.TEXTURE_2D, gl.NEAREST, gl.REPEAT); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, b); tiles.set(k, t); } return tiles.get(k);
  };
  return {
    halfFloat: half,
    /** params: a look or tune(look, sliders). Pass lut: false when only spatial values changed. size 17 while a slider moves, 33 otherwise. */
    setLook(params, { size = 33, lut = true } = {}) {
      look = lookParams(params); if (!lut && lutT) return;
      const L = makeLut(look, size), d = new Float32Array(size ** 3 * 4); for (let i = 0, j = 0; i < d.length; i += 4, j += 3) { d[i] = L[j]; d[i + 1] = L[j + 1]; d[i + 2] = L[j + 2]; d[i + 3] = 1; }
      if (!lutT) lutT = tex(gl.TEXTURE_3D, gl.NEAREST, gl.CLAMP_TO_EDGE); gl.bindTexture(gl.TEXTURE_3D, lutT); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, size, size, size, 0, gl.RGBA, gl.FLOAT, d); lutN = size;
    },
    /** frame = index of the viewpoint (each one has its own fixed grain). target = framebuffer, null = canvas (flipped to be upright). */
    render(source, w, h, { frame = 0, target = null, dither = 1, flip = target ? 0 : 1 } = {}) {
      const L = look, W = Math.min(w, h), U = W / 1080, H = L.halation, B = L.bloom, G = L.grain, f = Math.max(1, Math.round(W / 270)), T = H.threshold; let s = source;
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
      if (!(source instanceof WebGLTexture)) { gl.bindTexture(gl.TEXTURE_2D, src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, source); s = src; }
      const a = get(w, h), scene = get(w, h), sig = L.sharpen > 0 ? 1.1 * U : L.soft * U, wb = wbGain(L.temp, L.tint), ev = 2 ** L.ev;
      draw(P.sx, [a], w, h, { t: s, sigma: sig }); draw(P.sy, [scene], w, h, { t: a, tSrc: s, sigma: sig, sharpen: L.sharpen, headroom: L.headroom, gain: wb.map(v => v * ev), vig: 2 ** (L.vignette / 2) - 1, flash: L.flash, size: [w, h] }); free(a);
      const qw = Math.ceil(w / f), qh = Math.ceil(h / f), red = get(qw, qh), veil = get(qw, qh);
      if (H.amount > 0 || B.amount > 0) {
        const l = get(qw, qh), al = get(qw, qh), m = get(qw, qh), l2 = get(qw, qh), al2 = get(qw, qh); draw(P.small, [l, al, m], qw, qh, { t: scene, f, T });
        const wide = blur(m, 0.045 * W / f); draw(P.gate, [l2, al2], qw, qh, { tLamp: l, tAll: al, tWide: wide, fWide: wide.f }); free(l, al, m, wide);
        const sum = (t, r, ms, k, tint, out) => { const q = ms.map(v => blur(t, Math.max(0.3, v * r * W / f))); draw(P.sum, [out], qw, qh, { a: q[0], b: q[1], c: q[2], f: q.map(v => v.f), k, tint }); free(...q); };
        sum(l2, H.radius, [0.45, 1, 2], [0.35, 0.40, 0.25], H.color.map(v => v * H.amount), red); sum(al2, B.radius, [1, 3, 8], [0.45, 0.33, 0.22], [B.amount, B.amount, B.amount], veil); free(l2, al2);
      } else { draw(P.sum, [red], qw, qh, { a: scene, b: scene, c: scene, f: [1, 1, 1], k: [0, 0, 0], tint: [0, 0, 0] }); draw(P.sum, [veil], qw, qh, { a: scene, b: scene, c: scene, f: [1, 1, 1], k: [0, 0, 0], tint: [0, 0, 0] }); }
      const q = L.bw ? 0 : G.color, amp = G.amount * grainAmp(G.size, U), g = grainTile(Math.max(0.35, G.size * U), G.clump); gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      draw(P.final, null, w, h, { tScene: scene, tRed: red, tVeil: veil, tGrain: g, tSrc: s, tLut: lutT, f, T, bloom: B.amount, lutN, strength: L.strength, dither, grain: [amp * Math.sqrt(1 - q), amp * Math.sqrt(q)], digital: G.digital ? 1 : 0, flip, size: [w, h], off: grainOffset(frame), seed: frame + 1 }); free(scene, red, veil);
    },
    /** Free the render targets, for example after an export at another size. */
    trim() { for (const r of pool) gl.deleteTexture(r.t); pool.length = 0; }
  };
}
