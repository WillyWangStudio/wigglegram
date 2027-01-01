// A QR code of a short text, worked out here: no service is asked, so nobody learns what is passed on. Bytes, error correction M (some 15 of 100 may be dirty or covered), up to version 10 (213 bytes). ISO/IEC 18004.
const ALL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346], EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5]; // for each version: its bytes, those of a block that correct, the number of blocks
const SPOTS = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]; // where the small squares stand
const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => ((x / 3 | 0) + (y / 2 | 0)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2]; // a field is turned over where this is 0
const EXP = new Uint8Array(512), LOG = new Uint8Array(256); for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); }
const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
/** Reed-Solomon: the n bytes that correct these. */
function guard(data, n) {
  let g = [1]; for (let i = 0; i < n; i++) g = [...g, 0].map((v, k) => v ^ mul(g[k - 1] || 0, EXP[i]));
  const r = new Uint8Array(n); for (const d of data) { const f = d ^ r[0]; r.copyWithin(0, 1); r[n - 1] = 0; for (let i = 0; i < n; i++) r[i] ^= mul(g[i + 1], f); } return r;
}
/** The remainder that goes behind a number of the code itself (its version, its mask). */
const tail = (value, n, poly) => { let r = value; for (let i = 0; i < n; i++) r = r << 1 ^ (r >> n - 1) * poly; return value << n | r; };
/** How hard it is to read: long runs, squares, what looks like a corner, too much of one colour. */
function burden(m) {
  const n = m.length, rows = m.map(r => r.join('')), lines = [...rows, ...rows.map((_, x) => rows.map(r => r[x]).join(''))]; let sum = 0, dark = 0;
  for (const l of lines) { for (const run of l.match(/0{5,}|1{5,}/g) || []) sum += run.length - 2; sum += 40 * (l.match(/(?=10111010000|00001011101)/g) || []).length; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { dark += m[y][x]; if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) sum += 3; }
  return sum + 10 * Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n));
}
/** -> rows of 0 and 1, without the white border of four fields that belongs around it */
export function qr(text) {
  const bytes = new TextEncoder().encode(text), v = ALL.findIndex((n, i) => i && n - EC[i] * BLOCKS[i] >= bytes.length + (i < 10 ? 2 : 3)); if (v < 0) throw new Error('too long for a code');
  const ec = EC[v], parts = BLOCKS[v], data = new Uint8Array(ALL[v] - ec * parts), blocks = [], stream = []; let at = 0; const put = (value, n) => { while (n--) { if (value >> n & 1) data[at >> 3] |= 128 >> (at & 7); at++; } };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8); for (let i = Math.ceil(Math.min(at + 4, data.length * 8) / 8), odd = false; i < data.length; i++, odd = !odd) data[i] = odd ? 0x11 : 0xec;
  const small = Math.floor(ALL[v] / parts) - ec; for (let i = 0, k = 0; i < parts; i++) { const d = data.subarray(k, k += small + (i >= parts - ALL[v] % parts)); blocks.push([d, guard(d, ec)]); }
  for (let i = 0; i <= small; i++) for (const [d] of blocks) if (i < d.length) stream.push(d[i]); for (let i = 0; i < ec; i++) for (const [, e] of blocks) stream.push(e[i]);

  const n = 17 + 4 * v, grid = () => Array.from({ length: n }, () => Array(n).fill(0)), m = grid(), fixed = grid(), set = (x, y, on) => { if (x < 0 || y < 0 || x >= n || y >= n) return; m[y][x] = +on; fixed[y][x] = 1; };
  const square = (cx, cy, r, white) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) set(cx + x, cy + y, !white.includes(Math.max(Math.abs(x), Math.abs(y)))); };
  for (let i = 0; i < n; i++) { set(6, i, !(i % 2)); set(i, 6, !(i % 2)); } for (const [x, y] of [[3, 3], [n - 4, 3], [3, n - 4]]) square(x, y, 4, [2, 4]);
  for (const y of SPOTS[v]) for (const x of SPOTS[v]) if (![[6, 6], [6, n - 7], [n - 7, 6]].some(([a, b]) => a === x && b === y)) square(x, y, 2, [1]);
  if (v > 6) { const b = tail(v, 12, 0x1f25); for (let i = 0; i < 18; i++) for (const [x, y] of [[n - 11 + i % 3, i / 3 | 0], [i / 3 | 0, n - 11 + i % 3]]) set(x, y, b >> i & 1); }
  const name = k => { const b = tail(k, 10, 0x537) ^ 0x5412, bit = i => b >> i & 1; for (let i = 0; i < 15; i++) { set(i < 8 ? 8 : i < 9 ? 7 : 14 - i, i < 6 ? i : i < 8 ? i + 1 : 8, bit(i)); set(i < 8 ? n - 1 - i : 8, i < 8 ? 8 : n - 15 + i, bit(i)); } set(8, n - 8, 1); }; name(0);
  for (let right = n - 1, i = 0; right > 0; right -= 2) { if (right === 6) right = 5; for (let k = 0; k < n; k++) for (const x of [right, right - 1]) { const y = right + 1 & 2 ? k : n - 1 - k; if (!fixed[y][x] && i < stream.length * 8) { m[y][x] = stream[i >> 3] >> 7 - (i & 7) & 1; i++; } } }
  const turn = k => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && !MASKS[k](x, y)) m[y][x] ^= 1; name(k); }, sums = MASKS.map((_, k) => { turn(k); const s = burden(m); turn(k); return s; }); turn(sums.indexOf(Math.min(...sums))); return m;
}
/** The same as a picture, with its white border. */
export const qrPicture = text => { const m = qr(text), n = m.length + 8; return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#111" d="${m.map((r, y) => [...r.join('').matchAll(/1+/g)].map(a => `M${a.index + 4} ${y + 4}h${a[0].length}v1h-${a[0].length}z`).join('')).join('')}"/></svg>`; };
