// The inner loops of the alignment engine for WebAssembly with SIMD. The same functions in JavaScript, for a browser that refuses this file, are in
// site/js/engine/kernels.js; tests/kernels.mjs compares the two. After a change here: research/kernels.sh
#include <wasm_simd128.h>
#define API(name) __attribute__((export_name(#name)))
#define ALWAYS static inline __attribute__((always_inline))
typedef v128_t V;
extern unsigned char __heap_base;
API(base) int base(void) { return ((int)&__heap_base + 15) & ~15; } // first free byte: everything behind it belongs to the caller

ALWAYS V f4(float v) { return wasm_f32x4_splat(v); }
ALWAYS V d2(double v) { return wasm_f64x2_splat(v); }
ALWAYS V load(const void *p) { return wasm_v128_load(p); }
#define mul4 wasm_f32x4_mul
#define add4 wasm_f32x4_add
#define sub4 wasm_f32x4_sub
#define mul wasm_f64x2_mul
#define add wasm_f64x2_add
#define sub wasm_f64x2_sub
#define div wasm_f64x2_div
ALWAYS float sum4(V a) { V b = add4(a, wasm_i32x4_shuffle(a, a, 2, 3, 0, 1)); return wasm_f32x4_extract_lane(b, 0) + wasm_f32x4_extract_lane(b, 1); }
ALWAYS double sum2(V a) { return wasm_f64x2_extract_lane(a, 0) + wasm_f64x2_extract_lane(a, 1); }

typedef struct { float *g; int w, h; } Level;

/* ---------- pictures ---------- */

// RGBA -> grey (w x h bytes), and the mean colour of every 4 x 4 pixels (w / 4 x h / 4 x 3 bytes)
API(reduce) void reduce(const unsigned char *px, int w, int h, unsigned char *gray, unsigned char *rgb) {
  int n = w * h, i = 0; const V r = wasm_u8x16_splat(77), g = wasm_u8x16_splat(150), b = wasm_u8x16_splat(29), half = wasm_u16x8_splat(128);
  for (; i + 16 <= n; i += 16) {
    const unsigned char *p = px + 4 * i; V p0 = load(p), p1 = load(p + 16), p2 = load(p + 32), p3 = load(p + 48);
    V rg0 = wasm_i8x16_shuffle(p0, p1, 0, 4, 8, 12, 16, 20, 24, 28, 1, 5, 9, 13, 17, 21, 25, 29), rg1 = wasm_i8x16_shuffle(p2, p3, 0, 4, 8, 12, 16, 20, 24, 28, 1, 5, 9, 13, 17, 21, 25, 29);
    V b0 = wasm_i8x16_shuffle(p0, p1, 2, 6, 10, 14, 18, 22, 26, 30, 2, 6, 10, 14, 18, 22, 26, 30), b1 = wasm_i8x16_shuffle(p2, p3, 2, 6, 10, 14, 18, 22, 26, 30, 2, 6, 10, 14, 18, 22, 26, 30);
#define GREY(rg, bb) wasm_u16x8_shr(wasm_i16x8_add(wasm_i16x8_add(wasm_u16x8_extmul_low_u8x16(rg, r), wasm_u16x8_extmul_high_u8x16(rg, g)), wasm_i16x8_add(wasm_u16x8_extmul_low_u8x16(bb, b), half)), 8)
    wasm_v128_store(gray + i, wasm_u8x16_narrow_i16x8(GREY(rg0, b0), GREY(rg1, b1)));
  }
  for (; i < n; i++) gray[i] = (px[4 * i] * 77 + px[4 * i + 1] * 150 + px[4 * i + 2] * 29 + 128) >> 8;
  for (int y = 0; y + 4 <= h; y += 4) for (int x = 0; x + 4 <= w; x += 4, rgb += 3) {
    V s = wasm_i32x4_const(0, 0, 0, 0); for (int v = 0; v < 4; v++) { V p = load(px + ((y + v) * w + x) * 4); s = wasm_i16x8_add(s, wasm_u16x8_extadd_pairwise_u8x16(wasm_i8x16_shuffle(p, p, 0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14, 3, 7, 11, 15))); }
    s = wasm_u32x4_shr(wasm_i32x4_add(wasm_u32x4_extadd_pairwise_u16x8(s), wasm_i32x4_splat(8)), 4); rgb[0] = wasm_i32x4_extract_lane(s, 0); rgb[1] = wasm_i32x4_extract_lane(s, 1); rgb[2] = wasm_i32x4_extract_lane(s, 2);
  }
}

// Bytes -> floats in the first level, then every level from the one before: 5-tap binomial blur, every second pixel. row: w + 4 floats
API(pyramid) void pyramid(const unsigned char *gray, const Level *lv, int levels, float *row) {
  int n = lv->w * lv->h, i = 0; float *g = lv->g;
  for (; i + 16 <= n; i += 16) {
    V b = load(gray + i), lo = wasm_u16x8_extend_low_u8x16(b), hi = wasm_u16x8_extend_high_u8x16(b);
    wasm_v128_store(g + i, wasm_f32x4_convert_i32x4(wasm_u32x4_extend_low_u16x8(lo))); wasm_v128_store(g + i + 4, wasm_f32x4_convert_i32x4(wasm_u32x4_extend_high_u16x8(lo)));
    wasm_v128_store(g + i + 8, wasm_f32x4_convert_i32x4(wasm_u32x4_extend_low_u16x8(hi))); wasm_v128_store(g + i + 12, wasm_f32x4_convert_i32x4(wasm_u32x4_extend_high_u16x8(hi)));
  }
  for (; i < n; i++) g[i] = gray[i];
  for (int L = 1; L < levels; L++) {
    const float *s = lv[L - 1].g; int w = lv[L - 1].w, h = lv[L - 1].h, W = lv[L].w, H = lv[L].h; float *o = lv[L].g;
    for (int y = 0; y < H; y++, o += W) {
      const float *c = s + 2 * y * w, *b = y ? c - w : c, *a = y ? b - w : c, *d = c + w, *e = 2 * y + 2 < h ? d + w : d; int x = 0;
      for (; x + 4 <= w; x += 4) wasm_v128_store(row + x, add4(add4(add4(load(a + x), load(e + x)), mul4(f4(4), add4(load(b + x), load(d + x)))), mul4(f4(6), load(c + x))));
      for (; x < w; x++) row[x] = a[x] + e[x] + 4 * (b[x] + d[x]) + 6 * c[x];
      const float *r = row; o[0] = (r[0] + r[2] + 4 * (r[0] + r[1]) + 6 * r[0]) / 256; x = 1;
      for (; x + 4 < W && 2 * x + 10 <= w; x += 4) {
        const float *p = r + 2 * x; V p0 = load(p - 2), p1 = load(p), p2 = load(p + 2), p3 = load(p + 4), p4 = load(p + 6);
        V A = wasm_i32x4_shuffle(p0, p2, 0, 2, 4, 6), B = wasm_i32x4_shuffle(p0, p2, 1, 3, 5, 7), C = wasm_i32x4_shuffle(p1, p3, 0, 2, 4, 6), D = wasm_i32x4_shuffle(p1, p3, 1, 3, 5, 7), E = wasm_i32x4_shuffle(p2, p4, 0, 2, 4, 6);
        wasm_v128_store(o + x, mul4(f4(1.f / 256), add4(add4(add4(A, E), mul4(f4(4), add4(B, D))), mul4(f4(6), C))));
      }
      for (; x < W; x++) { const float *p = r + 2 * x; o[x] = (p[-2] + (2 * x + 2 < w ? p[2] : p[1]) + 4 * (p[-1] + p[1]) + 6 * p[0]) / 256; }
    }
  }
}

// Where the smaller eigenvalue of the slopes in 5 x 5 pixels has a peak above max(12, 0.0008 of the best): their places y * w + x, in reading order. score: w x h floats, zeros at first; rows: 18 w floats. Returns how many
API(corners) int corners(const Level *im, int margin, float *score, float *rows, int *list, int max) {
  const float *g = im->g; int w = im->w, h = im->h, n = 0; float *xx = rows + 15 * w, *yy = xx + w, *xy = yy + w; V top = d2(0);
  for (int i = 0; i < 18 * w; i++) rows[i] = 0;
  for (int y = 1; y < h - 1; y++) { // the pixels are whole numbers below 256, so all these sums are exact
    float *a = rows + y % 5 * 3 * w, *b = a + w, *c = b + w; const float *p = g + y * w;
    for (int x = 1; x < w - 1; x += 4) {
      if (x > w - 5) x = w - 5; // the last four once more: what they add is already there, so nothing is added
      V dx = sub4(load(p + x + 1), load(p + x - 1)), dy = sub4(load(p + x + w), load(p + x - w)), A = mul4(dx, dx), B = mul4(dy, dy), C = mul4(dx, dy);
      wasm_v128_store(xx + x, add4(load(xx + x), sub4(A, load(a + x)))); wasm_v128_store(yy + x, add4(load(yy + x), sub4(B, load(b + x)))); wasm_v128_store(xy + x, add4(load(xy + x), sub4(C, load(c + x))));
      wasm_v128_store(a + x, A); wasm_v128_store(b + x, B); wasm_v128_store(c + x, C);
    }
    int to = y - 2; if (to < margin || to >= h - margin) continue; float *o = score + to * w;
#define FIVE(v) add4(add4(add4(load(v + x - 2), load(v + x - 1)), add4(load(v + x), load(v + x + 1))), load(v + x + 2))
#define HALF(half) ({ V p = half(A), q = half(B), r = half(C), d = mul(sub(p, q), d2(.125)), c = mul(r, d2(.25)), e = sub(mul(add(p, q), d2(.125)), wasm_f64x2_sqrt(add(mul(d, d), mul(c, c)))); top = wasm_f64x2_pmax(top, e); wasm_f32x4_demote_f64x2_zero(e); })
#define HIGH(v) wasm_f64x2_promote_low_f32x4(wasm_i32x4_shuffle(v, v, 2, 3, 2, 3))
    for (int x = margin; x < w - margin; x += 4) { if (x > w - margin - 4) x = w - margin - 4; V A = FIVE(xx), B = FIVE(yy), C = FIVE(xy); wasm_v128_store(o + x, wasm_i64x2_shuffle(HALF(wasm_f64x2_promote_low_f32x4), HALF(HIGH), 0, 2)); }
  }
  double best = wasm_f64x2_extract_lane(top, 0), b1 = wasm_f64x2_extract_lane(top, 1); if (b1 > best) best = b1; double limit = best * .0008 > 12 ? best * .0008 : 12;
  for (int y = margin; y < h - margin; y++) for (int x = margin, i = y * w + margin; x < w - margin; x++, i++) {
    float s = score[i]; if (s > limit && s >= score[i - 1] && s >= score[i + 1] && s >= score[i - w] && s >= score[i + w] && n < max) list[n++] = i;
  }
  return n;
}

/* ---------- tracking ---------- */

#define RAD 7
#define SIDE 15
#define AREA 225
#define PATCH 720 /* 15 rows of 16 floats, the last of each is 0: the patch, its slope to the right, its slope down */
#define FACTS 11  /* contrast, a, b, c, determinant, sums of T, X, Y, T X, T Y, mean */

// What n points (x, y pairs) look like on every level
API(templates) void templates(const Level *lv, int levels, int n, const double *at, float *data, double *facts) {
  for (int j = 0; j < n; j++, at += 2) for (int L = 0; L < levels; L++, data += PATCH, facts += FACTS) {
    const float *g = lv[L].g; int w = lv[L].w, h = lv[L].h, col[SIDE + 2]; double k = 1. / (1 << L), cx = (at[0] + .5) * k - .5, cy = (at[1] + .5) * k - .5, part[SIDE + 2], P[SIDE + 2][SIDE + 2];
    for (int c = 0; c < SIDE + 2; c++) { double x = cx + c - RAD - 1; x = x < 0 ? 0 : x > w - 1.001 ? w - 1.001 : x; col[c] = (int)x; part[c] = x - col[c]; } // beyond the border the last pixels go on
    for (int r = 0; r < SIDE + 2; r++) {
      double y = cy + r - RAD - 1; y = y < 0 ? 0 : y > h - 1.001 ? h - 1.001 : y; int y0 = (int)y; double fy = y - y0; const float *q = g + y0 * w;
      for (int c = 0; c < SIDE + 2; c++) { const float *p = q + col[c]; double fx = part[c]; P[r][c] = (p[0] * (1 - fx) + p[1] * fx) * (1 - fy) + (p[w] * (1 - fx) + p[w + 1] * fx) * fy; }
    }
    double mean = 0, v = 0, a = 0, b = 0, c = 0, t = 0, x = 0, y = 0, tx = 0, ty = 0;
    for (int r = 0; r < SIDE; r++) { for (int q = 0; q < SIDE; q++) mean += data[r * 16 + q] = P[r + 1][q + 1]; for (int k = 0; k < 3; k++) data[k * 240 + r * 16 + 15] = 0; }
    mean /= AREA;
    for (int r = 0; r < SIDE; r++) for (int q = 0; q < SIDE; q++) {
      float *o = data + r * 16 + q, T = o[0] -= mean, X = o[240] = (P[r + 1][q + 2] - P[r + 1][q]) / 2, Y = o[480] = (P[r + 2][q + 1] - P[r][q + 1]) / 2;
      v += (double)T * T; a += (double)X * X; b += (double)X * Y; c += (double)Y * Y; t += T; x += X; y += Y; tx += (double)T * X; ty += (double)T * Y;
    }
    facts[0] = __builtin_sqrt(v / AREA); facts[1] = a; facts[2] = b; facts[3] = c; facts[4] = a * c - b * b; facts[5] = t; facts[6] = x; facts[7] = y; facts[8] = tx; facts[9] = ty; facts[10] = mean;
  }
}

// Reads a patch between the pixels and sums it up against a template: v, v v, v T, v X, v Y, where v is counted from mid so that floats are exact enough
ALWAYS void compare(const float *g, int w, float fx, float fy, float mid, const float *t, double *o) {
  V a = f4((1 - fx) * (1 - fy)), b = f4(fx * (1 - fy)), c = f4((1 - fx) * fy), d = f4(fx * fy), m = f4(mid), s = f4(0), ss = s, st = s, sx = s, sy = s; const V last = wasm_i32x4_const(-1, -1, -1, 0);
  for (int r = 0; r < SIDE; r++, g += w, t += 16) for (int k = 0; k < 16; k += 4) {
    const float *p = g + k; V v = sub4(add4(add4(mul4(load(p), a), mul4(load(p + 1), b)), add4(mul4(load(p + w), c), mul4(load(p + w + 1), d))), m); if (k == 12) v = wasm_v128_and(v, last);
    s = add4(s, v); ss = add4(ss, mul4(v, v)); st = add4(st, mul4(v, load(t + k))); sx = add4(sx, mul4(v, load(t + 240 + k))); sy = add4(sy, mul4(v, load(t + 480 + k)));
  }
  o[0] = sum4(s); o[1] = sum4(ss); o[2] = sum4(st); o[3] = sum4(sx); o[4] = sum4(sy);
}

// Follows the points from..to of the templates into a picture. at: guesses, x and y; out: x, y and the likeness (-1..1, -2 when it left the picture)
API(follow) void follow(const Level *lv, int levels, int top, int from, int to, const float *data, const double *facts, const double *at, double *out) {
  for (int j = from; j < to; j++) {
    double x = at[2 * j], y = at[2 * j + 1], like = 0, S[5];
    for (int L = top; L >= 0; L--) {
      const double *f = facts + (j * levels + L) * FACTS, std = f[0], a = f[1], b = f[2], c = f[3], det = f[4], k = 1. / (1 << L); int w = lv[L].w, h = lv[L].h;
      double px = (x + .5) * k - .5, py = (y + .5) * k - .5, mid = f[10]; if (det < 1e-3 || std < .4) continue;
      for (int it = 0; it < 8; it++) {
        if (!(px > RAD && py > RAD && px < w - RAD - 2 && py < h - RAD - 2)) { if (L > 0) break; like = -2; goto next; }
        int x0 = (int)px, y0 = (int)py; compare(lv[L].g + (y0 - RAD) * w + x0 - RAD, w, px - x0, py - y0, mid, data + (j * levels + L) * PATCH, S);
        double mean = S[0] / AREA, own = S[1] - mean * S[0]; own = __builtin_sqrt((own > 0 ? own : 0) / AREA) + 1e-6; mid += mean; like = (S[2] - mean * f[5]) / AREA / (own * std);
        double s = std / own, ex = s * (S[3] - mean * f[6]) - f[8], ey = s * (S[4] - mean * f[7]) - f[9], dx = (c * ex - b * ey) / det, dy = (a * ey - b * ex) / det, m = __builtin_sqrt(dx * dx + dy * dy), part = m > 2 ? 2 / m : 1;
        px -= dx * part; py -= dy * part; if (m < .02) break;
      }
      x = (px + .5) / k - .5; y = (py + .5) / k - .5;
    }
    next: out[3 * j] = x; out[3 * j + 1] = y; out[3 * j + 2] = like;
  }
}

// Detail around n places at least 6 pixels from the border: squared differences between neighbours. at: every third number an x, then y
API(energy) void energy(const Level *im, int n, const double *at, double *out) {
  int w = im->w;
  for (int j = 0; j < n; j++) {
    double x = at[3 * j], y = at[3 * j + 1], e = 0; int x0 = (int)x, y0 = (int)y; if (!(x > 5 && y > 5 && x < w - 7 && y < im->h - 7)) { out[j] = 0; continue; }
    double fx = x - x0, fy = y - y0, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
    for (int v = -4; v <= 4; v += 2) for (int u = -4; u <= 4; u += 2) {
      const float *p = im->g + (y0 + v) * w + x0 + u, *q = p + w, *o = q + w, *t = p - w;
      double gx = (p[1] - p[-1]) * a + (p[2] - p[0]) * b + (q[1] - q[-1]) * c + (q[2] - q[0]) * d, gy = (q[0] - t[0]) * a + (q[1] - t[1]) * b + (o[0] - p[0]) * c + (o[1] - p[1]) * d; e += gx * gx + gy * gy;
    }
    out[j] = e;
  }
}

/* ---------- solving ---------- */
// m places for points, always an even number: the last one may be empty (weight 0, rho 1). A camera is 12 numbers: rotation by rows, then the shift. Observations
// of view i start at i * m: ox, oy, ow, where weight 0 means that the point was not seen. All in rays: pixels from the centre over the focal length.

// The k-th smallest of a[0..n-1] at its place, smaller ones before it, larger ones behind it
static double pick(double *a, int n, int k) {
  int lo = 0, hi = n - 1;
  while (lo < hi) {
    double p = a[k]; int i = lo, j = hi;
    do { while (a[i] < p) i++; while (p < a[j]) j--; if (i <= j) { double t = a[i]; a[i++] = a[j]; a[j--] = t; } } while (i <= j);
    if (j < k) lo = i; if (k < i) hi = j;
  }
  return a[k];
}
// The value below which the part p of n numbers lies, between two of them where need be. They come out in another order
API(quantile) double quantile(double *a, int n, double p) {
  if (!n) return 0; double k = (n - 1) * p, u = __builtin_inf(); int i = (int)k; for (int j = 0; j < n; j++) if (a[j] != a[j]) a[j] = u; double v = pick(a, n, i); if (i == k) return v;
  for (int j = i + 1; j < n; j++) if (a[j] < u) u = a[j]; return v + (u - v) * (k - i);
}

// Robust shift, turn and size that takes the places x, y to what one view saw of them: a, b, tx, ty in out, and in out[4], out[5] how far apart the rest lies along x and y (from the
// tenth part of the points to the ninth): parallax. noise: how exact the places are. tmp: 2 m numbers. Returns how many points the view has seen; fewer than 4 are not enough
API(parallax) int parallax(int m, const double *x, const double *y, const double *u, const double *v, const double *w, double noise, double *tmp, double *out) {
  double *e = tmp + m, a = 1, b = 0, tx, ty; int n;
#define SEEN(f) (n = 0, ({ for (int j = 0; j < m; j++) if (w[j] > 0) tmp[n++] = f; }), n)
  if (SEEN(u[j] - x[j]) < 4) return n; tx = quantile(tmp, n, .5); ty = quantile(tmp, SEEN(v[j] - y[j]), .5);
#define REST V X = load(x + j), Y = load(y + j), U = load(u + j), W = load(v + j), p = sub(U, add(sub(mul(d2(a), X), mul(d2(b), Y)), d2(tx))), q = sub(W, add(add(mul(d2(b), X), mul(d2(a), Y)), d2(ty)))
  for (int it = 0; it < 12; it++) {
    for (int j = 0; j < m; j += 2) { REST; wasm_v128_store(e + j, wasm_f64x2_sqrt(add(mul(p, p), mul(q, q)))); }
    double s = 1.48 * quantile(tmp, SEEN(e[j]), .5); if (s < noise) s = noise; V is = d2(1 / (2 * s * s)), S = d2(0), mx = S, my = S, mu = S, mv = S, nn = S, P = S, Q = S;
    for (int j = 0; j < m; j += 2) { V r = load(e + j), k = wasm_v128_and(div(d2(1), add(d2(1), mul(mul(r, r), is))), wasm_f64x2_gt(load(w + j), d2(0))); wasm_v128_store(e + j, k); S = add(S, k); mx = add(mx, mul(k, load(x + j))); my = add(my, mul(k, load(y + j))); mu = add(mu, mul(k, load(u + j))); mv = add(mv, mul(k, load(v + j))); }
    double W = sum2(S), cx = sum2(mx) / W, cy = sum2(my) / W, cu = sum2(mu) / W, cv = sum2(mv) / W;
    for (int j = 0; j < m; j += 2) { V k = load(e + j), X = sub(load(x + j), d2(cx)), Y = sub(load(y + j), d2(cy)), U = sub(load(u + j), d2(cu)), T = sub(load(v + j), d2(cv)); nn = add(nn, mul(k, add(mul(X, X), mul(Y, Y)))); P = add(P, mul(k, add(mul(X, U), mul(Y, T)))); Q = add(Q, mul(k, sub(mul(X, T), mul(Y, U)))); }
    a = sum2(P) / sum2(nn); b = sum2(Q) / sum2(nn); tx = cu - a * cx + b * cy; ty = cv - b * cx - a * cy;
  }
  out[0] = a; out[1] = b; out[2] = tx; out[3] = ty;
  SEEN(u[j] - (a * x[j] - b * y[j] + tx)); out[4] = quantile(tmp, n, .9) - quantile(tmp, n, .1); SEEN(v[j] - (b * x[j] + a * y[j] + ty)); out[5] = quantile(tmp, n, .9) - quantile(tmp, n, .1); return n;
}

typedef struct { V R[9], t[3]; } Cam;
ALWAYS Cam camera(const double *c) { Cam q; for (int k = 0; k < 9; k++) q.R[k] = d2(c[k]); for (int k = 0; k < 3; k++) q.t[k] = d2(c[9 + k]); return q; }
#define LOOK(c, x, y, r) V ax = add(add(mul(c.R[0], x), mul(c.R[1], y)), c.R[2]), ay = add(add(mul(c.R[3], x), mul(c.R[4], y)), c.R[5]), az = add(add(mul(c.R[6], x), mul(c.R[7], y)), c.R[8]), \
  iz = div(d2(1), add(az, mul(c.t[2], r))), u = mul(add(ax, mul(c.t[0], r)), iz), v = mul(add(ay, mul(c.t[1], r)), iz) /* where the camera sees a point */

// Natural logarithm of 1 and more, exact to about the last digit
ALWAYS V log2x(V x) {
  V t = wasm_i64x2_sub(x, wasm_i64x2_splat(0x3fe6a09e667f3bcdLL)), k = wasm_i32x4_shr(wasm_i32x4_shuffle(t, t, 1, 3, 1, 3), 20), m = wasm_i64x2_sub(x, wasm_v128_and(t, wasm_i64x2_splat(0xfff0000000000000ULL)));
  V f = div(sub(m, d2(1)), add(m, d2(1))), s = mul(f, f), p = d2(1. / 19);
  for (int n = 17; n > 0; n -= 2) p = add(mul(p, s), d2(1. / n));
  return add(mul(add(f, f), p), mul(wasm_f64x2_convert_low_i32x4(k), d2(0.69314718055994530942)));
}

// Robust misfit of n views: s2 log(1 + error^2 / s2) with the weights ow, and prior (rho - 1)^2, a weak pull of the depths to the mean
API(cost) double cost(int n, int m, const double *cams, const double *x, const double *y, const double *rho, const double *ox, const double *oy, const double *ow, double s2, double prior) {
  V sum = d2(0), is = d2(1 / s2), pull = sum;
  for (int j = 0; j < m; j += 2) { V r = sub(load(rho + j), d2(1)); pull = add(pull, mul(r, r)); }
  for (int i = 0; i < n; i++, cams += 12, ox += m, oy += m, ow += m) {
    Cam c = camera(cams);
    for (int j = 0; j < m; j += 2) { LOOK(c, load(x + j), load(y + j), load(rho + j)); V p = sub(load(ox + j), u), q = sub(load(oy + j), v); sum = add(sum, mul(load(ow + j), log2x(add(d2(1), mul(add(mul(p, p), mul(q, q)), is))))); }
  }
  return s2 * sum2(sum) + prior * sum2(pull);
}
// Distances between where the points are and where they should be, one after the other. Those that were not seen are left out, or -1 with gaps. Returns how many
API(errors) int errors(int n, int m, const double *cams, const double *x, const double *y, const double *rho, const double *ox, const double *oy, const double *ow, int gaps, double *out) {
  int k = 0;
  for (int i = 0; i < n; i++, cams += 12, ox += m, oy += m, ow += m) {
    Cam c = camera(cams);
    for (int j = 0; j < m; j += 2) { LOOK(c, load(x + j), load(y + j), load(rho + j)); V p = sub(load(ox + j), u), q = sub(load(oy + j), v), e = wasm_f64x2_sqrt(add(mul(p, p), mul(q, q))); if (ow[j] > 0) out[k++] = wasm_f64x2_extract_lane(e, 0); else if (gaps) out[k++] = -1; if (ow[j + 1] > 0) out[k++] = wasm_f64x2_extract_lane(e, 1); else if (gaps) out[k++] = -1; }
  }
  return k;
}

// The linear system of one step. Per view: A (36, lower half) and b (6), turn first, then shift. Per point: C and d. E: 6 n rows of m, how the two hang together; 0: the depths are not asked for
API(equations) void equations(int n, int m, const double *cams, const double *x, const double *y, const double *rho, const double *ox, const double *oy, const double *ow, double s2, double prior, double *A, double *b, double *E, double *C, double *d) {
  if (E) for (int j = 0; j < m; j++) { C[j] = prior; d[j] = prior * (1 - rho[j]); }
  for (int i = 0; i < n; i++, cams += 12, ox += m, oy += m, ow += m, A += 36, b += 6) {
    Cam c = camera(cams); V a[21], g[6], is = d2(1 / s2); for (int k = 0; k < 21; k++) a[k] = d2(0); for (int k = 0; k < 6; k++) g[k] = d2(0);
    for (int j = 0; j < m; j += 2) {
      V r = load(rho + j); LOOK(c, load(x + j), load(y + j), r); V p = sub(load(ox + j), u), q = sub(load(oy + j), v), w = div(load(ow + j), add(d2(1), mul(add(mul(p, p), mul(q, q)), is)));
      // how the place (u, v) moves with a turn (0..2) and a shift (3..5) of the camera; the shift along x does not move v, the one along y not u
      V uz = mul(u, iz), vz = mul(v, iz), s = mul(r, iz), U0 = wasm_f64x2_neg(mul(ay, uz)), U1 = add(mul(az, iz), mul(ax, uz)), U2 = wasm_f64x2_neg(mul(ay, iz)), V0 = wasm_f64x2_neg(add(mul(az, iz), mul(ay, vz))), V1 = mul(ax, vz), V2 = mul(ax, iz), U5 = wasm_f64x2_neg(mul(uz, r)), V5 = wasm_f64x2_neg(mul(vz, r));
      V wU0 = mul(w, U0), wU1 = mul(w, U1), wU2 = mul(w, U2), wV0 = mul(w, V0), wV1 = mul(w, V1), wV2 = mul(w, V2), ws = mul(w, s), wU5 = mul(w, U5), wV5 = mul(w, V5);
#define PUT(k, v) a[k] = add(a[k], v)
      PUT(0, add(mul(wU0, U0), mul(wV0, V0))); PUT(1, add(mul(wU1, U0), mul(wV1, V0))); PUT(2, add(mul(wU1, U1), mul(wV1, V1))); PUT(3, add(mul(wU2, U0), mul(wV2, V0))); PUT(4, add(mul(wU2, U1), mul(wV2, V1))); PUT(5, add(mul(wU2, U2), mul(wV2, V2)));
      PUT(6, mul(ws, U0)); PUT(7, mul(ws, U1)); PUT(8, mul(ws, U2)); PUT(9, mul(ws, s)); PUT(10, mul(ws, V0)); PUT(11, mul(ws, V1)); PUT(12, mul(ws, V2));
      PUT(15, add(mul(wU5, U0), mul(wV5, V0))); PUT(16, add(mul(wU5, U1), mul(wV5, V1))); PUT(17, add(mul(wU5, U2), mul(wV5, V2))); PUT(18, mul(wU5, s)); PUT(19, mul(wV5, s)); PUT(20, add(mul(wU5, U5), mul(wV5, V5)));
      g[0] = add(g[0], add(mul(wU0, p), mul(wV0, q))); g[1] = add(g[1], add(mul(wU1, p), mul(wV1, q))); g[2] = add(g[2], add(mul(wU2, p), mul(wV2, q))); g[3] = add(g[3], mul(ws, p)); g[4] = add(g[4], mul(ws, q)); g[5] = add(g[5], add(mul(wU5, p), mul(wV5, q)));
      if (!E) continue;
      V ku = mul(sub(c.t[0], mul(u, c.t[2])), iz), kv = mul(sub(c.t[1], mul(v, c.t[2])), iz); double *e = E + j;
      wasm_v128_store(e, add(mul(wU0, ku), mul(wV0, kv))); wasm_v128_store(e + m, add(mul(wU1, ku), mul(wV1, kv))); wasm_v128_store(e + 2 * m, add(mul(wU2, ku), mul(wV2, kv)));
      wasm_v128_store(e + 3 * m, mul(ws, ku)); wasm_v128_store(e + 4 * m, mul(ws, kv)); wasm_v128_store(e + 5 * m, add(mul(wU5, ku), mul(wV5, kv)));
      wasm_v128_store(C + j, add(load(C + j), mul(w, add(mul(ku, ku), mul(kv, kv))))); wasm_v128_store(d + j, add(load(d + j), mul(w, add(mul(ku, p), mul(kv, q)))));
    }
    a[13] = d2(0); a[14] = a[9]; for (int p = 0, k = 0; p < 6; p++) { b[p] = sum2(g[p]); for (int q = 0; q <= p; q++) A[p * 6 + q] = sum2(a[k++]); }
    if (E) E += 6 * m;
  }
}

// Takes the depths out (Schur complement): G = sum of E E' / C (lower half of D x D), g = sum of E d / C. F: scratch, D x m
API(schur) void schur(int D, int m, const double *E, const double *C, const double *d, double *F, double *G, double *g) {
  double *z = F + D * m; for (int j = 0; j < m; j += 2) wasm_v128_store(z + j, div(d2(1), wasm_f64x2_sqrt(load(C + j))));
  for (int p = 0; p < D; p++) { V s = d2(0); for (int j = 0; j < m; j += 2) { V f = mul(load(E + p * m + j), load(z + j)); wasm_v128_store(F + p * m + j, f); s = add(s, mul(f, mul(load(d + j), load(z + j)))); } g[p] = sum2(s); }
  for (int k = 0; k < D * D; k++) G[k] = 0;
  for (int from = 0; from < m; from += 64) { // as many points at a time as fit into the fastest memory
    int to = from + 64 < m ? from + 64 : m;
    for (int p = 0; p < D; p += 2) for (int q = 0; q <= p; q += 2) { // two rows against two
      const double *a = F + p * m, *b = a + m, *c = F + q * m, *e = c + m; V s = d2(0), t = s, u = s, v = s;
      for (int j = from; j < to; j += 2) { V A = load(a + j), B = load(b + j), c0 = load(c + j), e0 = load(e + j); s = add(s, mul(A, c0)); t = add(t, mul(A, e0)); u = add(u, mul(B, c0)); v = add(v, mul(B, e0)); }
      G[p * D + q] += sum2(s); G[p * D + q + 1] += sum2(t); G[p * D + D + q] += sum2(u); G[p * D + D + q + 1] += sum2(v);
    }
  }
}

// Solves (A with its diagonal times 1 + l, plus tiny, minus G / (1 + l)) s = b - g / (1 + l) for D unknowns, A in blocks of 6 (Cholesky). G = 0: without G and g. S: scratch, D x D. 0: not positive definite
API(solve) int solve(int D, const double *A, const double *b, const double *G, const double *g, double l, double tiny, double *S, double *s) {
  double k = 1 / (1 + l);
  for (int p = 0; p < D; p++) { for (int q = 0; q <= p; q++) S[p * D + q] = G ? -G[p * D + q] * k : 0; s[p] = G ? b[p] - g[p] * k : b[p]; int o = p / 6 * 6; for (int q = o; q <= p; q++) S[p * D + q] += A[o * 6 + (p - o) * 6 + q - o] * (p == q ? 1 + l : 1); S[p * D + p] += tiny; }
  for (int j = 0; j < D; j++) {
    double *r = S + j * D, d = r[j]; for (int k = 0; k < j; k++) d -= r[k] * r[k]; if (!(d > 1e-14)) return 0; d = r[j] = __builtin_sqrt(d); int i = j + 1;
    for (; i + 1 < D; i += 2) { // two rows at a time
      double *a = S + i * D, *b = a + D; V u = d2(0), v = u; int k = 0; for (; k + 2 <= j; k += 2) { V q = load(r + k); u = add(u, mul(load(a + k), q)); v = add(v, mul(load(b + k), q)); }
      double x = a[j] - sum2(u), y = b[j] - sum2(v); if (k < j) { x -= a[k] * r[k]; y -= b[k] * r[k]; } a[j] = x / d; b[j] = y / d;
    }
    for (; i < D; i++) { double *a = S + i * D, x = a[j]; for (int k = 0; k < j; k++) x -= a[k] * r[k]; a[j] = x / d; }
  }
  for (int i = 0; i < D; i++) { double x = s[i]; for (int k = 0; k < i; k++) x -= S[i * D + k] * s[k]; s[i] = x / S[i * D + i]; }
  for (int i = D - 1; i >= 0; i--) { double x = s[i] /= S[i * D + i]; for (int k = 0; k < i; k++) s[k] -= S[i * D + k] * x; }
  return 1;
}

// The new depths after a step s of the cameras
API(depths) void depths(int D, int m, const double *rho, const double *E, const double *C, const double *d, const double *s, double l, double *out) {
  for (int j = 0; j < m; j++) out[j] = d[j];
  for (int p = 0; p < D; p++) { V x = d2(s[p]); for (int j = 0; j < m; j += 2) wasm_v128_store(out + j, sub(load(out + j), mul(load(E + p * m + j), x))); }
  V k = d2(1 / (1 + l)); for (int j = 0; j < m; j += 2) wasm_v128_store(out + j, wasm_f64x2_pmin(wasm_f64x2_pmax(add(load(rho + j), mul(div(load(out + j), load(C + j)), k)), d2(-.2)), d2(6)));
}
