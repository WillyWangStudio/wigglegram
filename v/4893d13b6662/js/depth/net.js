// One share of the depth network in a WebAssembly module of its own: all of it, or one of two halves that swap their sums after every step.
// No imports, no globals, works in a worker, a page or node. Source: research/single-photo-depth/kernel/dav2s.c
export const STEPS = 25, STAGES = 7; // of the body and of the head
const CUT = 1 << 21;
export class Share {
  /** module: a compiled dav2s*.wasm, numbers: Blob with the network's numbers */
  static async open(module, numbers, part = 0, parts = 1) { const s = new Share(); s.x = (await WebAssembly.instantiate(module, {})).exports; await s.pour(numbers, part, parts); return s; }
  /** Takes this part of the numbers, each straight to its place, two megabytes at a time. */
  async pour(numbers, part, parts) {
    const { x } = this, size = x.init(part, parts); if (size !== numbers.size) throw new Error(size ? `${numbers.size} bytes of numbers, not ${size}` : 'out of memory');
    const n = x.count(), at = new Uint32Array(x.memory.buffer, x.pieces(), n * 3).slice(), read = o => o < size ? numbers.slice(o, o + CUT).arrayBuffer() : null; let next = read(0); // at: from, length, to
    for (let o = 0, i = 0; o < size; o += CUT) {
      const b = new Uint8Array(await next), m = new Uint8Array(x.memory.buffer), end = o + b.length; next = read(o + CUT);
      for (; i < n; i++) { const from = at[i * 3], to = from + at[i * 3 + 1], a = Math.max(from, o), z = Math.min(to, end); if (a < z) m.set(b.subarray(a - o, z - o), at[i * 3 + 2] + a - from); if (to > end) break; }
    }
  }
  /** input: 14 ph x 14 pw x 3 floats, already normalised */
  begin(input, ph, pw) { const { x } = this, p = x.prepare(ph, pw); if (!p) throw new Error('out of memory'); new Float32Array(x.memory.buffer, p, input.length).set(input); this.w = pw * 14; this.n = (ph * pw + 1) * 384; }
  step(s) { this.x.step(s); }
  /** What this half has found in a step, in a buffer that can be sent away */
  mine(buffer) { const a = new Float32Array(buffer || this.n); a.set(new Float32Array(this.x.memory.buffer, this.x.outbox(), this.n)); return a.buffer; }
  /** What the other half has found. The next step needs both. */
  theirs(buffer) { new Float32Array(this.x.memory.buffer, this.x.inbox(), this.n).set(new Float32Array(buffer)); }
  stage(s) { this.x.head(s); }
  /** -> { at, rows }: this half's rows of the depth map and where they begin */
  result() { const { x, w } = this, p = x.result(); return { at: x.first() * w, rows: new Float32Array(x.memory.buffer, p, x.rows() * w).slice() }; }
}
