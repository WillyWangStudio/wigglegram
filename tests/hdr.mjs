// The HDR conversion against known colours: SDR patch -> BT.2020 HLG (or PQ) as a camera writes it -> what an iPhone's canvas holds -> js/media/hdr.js -> the patch again. node tests/hdr.mjs
import { hdrToSdr } from '../site/js/media/hdr.js';
const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, TO2020 = [[.6274, .3293, .0433], [.0691, .9195, .0114], [.0164, .0880, .8956]];
const hlg = x => { const e = x * .26496; return e <= 1 / 12 ? Math.sqrt(3 * e) : .17883277 * Math.log(12 * e - .28466892) + .55991073; };          // diffuse white = 75 % (BT.2408)
const pq = x => { const y = (x * 203 / 10000) ** .1593017578125; return ((.8359375 + 18.8515625 * y) / (1 + 18.6875 * y)) ** 78.84375; };
const ycc = ([r, g, b], [kr, kb]) => { const y = kr * r + (1 - kr - kb) * g + kb * b; return [y, (b - y) / (2 - 2 * kb), (r - y) / (2 - 2 * kr)]; };
const rgb = ([y, u, v], [kr, kb]) => { const r = y + v * (2 - 2 * kr), b = y + u * (2 - 2 * kb); return [r, (y - kr * r - kb * b) / (1 - kr - kb), b]; };
const K709 = [.2126, .0722], K2020 = [.2627, .0593], clamp = v => Math.max(0, Math.min(255, Math.round(v * 255)));
const patches = { black: [0, 0, 0], shadow: [30, 28, 26], grey: [128, 128, 128], light: [200, 200, 200], skin: [224, 172, 140], 'dark skin': [115, 78, 60], brick: [150, 70, 50], leaf: [80, 120, 60], sky: [110, 160, 205], sea: [30, 90, 110], red: [180, 40, 40], blue: [40, 60, 160], yellow: [215, 185, 60], white: [250, 250, 250] };
let bad = 0;
for (const [name, oetf, transfer] of [['HLG', hlg, 'hlg'], ['PQ', pq, 'pq']]) for (const [how, frame] of [['labelled BT.709 (iPhone)', { transfer: 'bt709', matrix: 'bt709', primaries: 'bt709' }]]) {
  const fix = hdrToSdr({ transfer, primaries: 'bt2020', matrix: 'bt2020-ncl' }, frame), names = Object.keys(patches), d = new Uint8ClampedArray(names.length * 4).fill(255);
  names.forEach((n, i) => { const L = patches[n].map(lin), s = TO2020.map(r => oetf(r.reduce((a, k, j) => a + k * L[j], 0))); rgb(ycc(s, K2020), K709).forEach((v, k) => { d[i * 4 + k] = clamp(v); }); });
  const raw = d.slice(); fix({ getImageData: () => ({ data: d }), putImageData() {} }, names.length, 1);
  console.log(name, how); names.forEach((n, i) => { const a = patches[n], b = [...d.subarray(i * 4, i * 4 + 3)], off = Math.max(...a.map((v, k) => Math.abs(v - b[k]))), top = Math.max(...a) > 220; const ok = off <= (top ? 14 : transfer === 'pq' ? 7 : 3); bad += !ok; console.log(ok ? '  ok  ' : '  BAD ', n.padEnd(10), String(a).padEnd(12), 'canvas', String([...raw.subarray(i * 4, i * 4 + 3)]).padEnd(12), '->', String(b).padEnd(12), 'off', off); });
}
console.log(bad ? bad + ' bad' : 'all good'); process.exitCode = bad ? 1 : 0;
