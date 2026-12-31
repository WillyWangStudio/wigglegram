// A work as one JSON file: pictures and typed arrays as base64. For storage that takes files, not structured data.
const KINDS = { f32: Float32Array, f64: Float64Array, u8: Uint8Array, u16: Uint16Array, i16: Int16Array, i32: Int32Array, u32: Uint32Array };
const nameOf = v => Object.keys(KINDS).find(k => v instanceof KINDS[k]);
export function toText(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); return btoa(s); }
export function toBytes(text) { const s = atob(text), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
const trim = v => Number.isFinite(v) && !Number.isInteger(v) ? +v.toPrecision(7) : v;
/** work: { frames: [{ blob, w, h, t }], analysis, extra } -> a Blob of type application/json */
export async function pack({ frames, analysis, extra = null }) {
  const keep = (k, v) => { const n = ArrayBuffer.isView(v) && nameOf(v); return n ? { $: n, d: toText(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) } : typeof v === 'number' ? Number.isFinite(v) ? trim(v) : { $: 'x', d: String(v) } : v; }, parts = ['{"v":1,"data":', JSON.stringify({ analysis, extra }, keep), ',"frames":['];
  for (const [i, f] of frames.entries()) parts.push(i ? ',' : '', JSON.stringify({ type: f.blob.type, w: f.w, h: f.h, t: f.t }).slice(0, -1), ',"d":"', toText(new Uint8Array(await f.blob.arrayBuffer())), '"}');
  parts.push(']}'); return new Blob(parts, { type: 'application/json' });
}
export function unpack(text) {
  const j = JSON.parse(text, (k, v) => v && typeof v === 'object' && v.$ ? v.$ === 'x' ? Number(v.d) : new KINDS[v.$](toBytes(v.d).buffer) : v); if (j.v !== 1) throw new Error('unknown pack');
  return { analysis: j.data.analysis, extra: j.data.extra, frames: j.frames.map(f => ({ blob: new Blob([toBytes(f.d)], { type: f.type }), w: f.w, h: f.h, t: f.t })) };
}
