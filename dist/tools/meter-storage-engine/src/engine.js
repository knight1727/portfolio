// Storage for meter readings: a write log for safety and compressed blocks for size.
// commit() returns only after the readings are synced. checkpoint() moves them to blocks and empties the log.
import { BitReader, BitWriter, bestK, crc32, getInt, putInt } from './bits.js';
const HEAD = 48, FRAME = 8; // block header, log frame: length and CRC
export function pack(ts, vs) { // times: change of the interval; values: change from the last reading
  const dt = [], dv = []; for (let i = 1, step = 0; i < ts.length; i++) { const d = ts[i] - ts[i - 1]; dt.push(d - step); step = d; dv.push(vs[i] - vs[i - 1]); } const w = new BitWriter(), kt = bestK(dt), kv = bestK(dv); w.bits(kt, 6); w.bits(kv, 6); for (let i = 0; i < dt.length; i++) { putInt(w, dt[i], kt); putInt(w, dv[i], kv); } return w.bytes(); }
export function unpack(b, n, t, v) { const r = new BitReader(b), kt = r.bits(6), kv = r.bits(6), ts = new Float64Array(n), vs = new Float64Array(n); ts[0] = t; vs[0] = v; for (let i = 1, step = 0; i < n; i++) { step += getInt(r, kt); t += step; v += getInt(r, kv); ts[i] = t; vs[i] = v; } return [ts, vs]; }
export class Engine {
  #disk; #scale; #index = new Map(); #hot = new Map(); #batch = []; #logged = 0; #size; #file = null;
  constructor(disk, { decimals = 1, block = 1024 } = {}) { this.#disk = disk; this.#scale = 10 ** decimals; this.block = block; this.report = this.#recover(); }
  #entry(m) { let e = this.#index.get(m); if (!e) this.#index.set(m, (e = [])); return e; }
  #last(m) { const h = this.#hot.get(m); return h?.t.length ? h.t.at(-1) : this.#index.get(m)?.at(-1)?.t1 ?? -Infinity; }
  #push(m, t, v) { let h = this.#hot.get(m); if (!h) this.#hot.set(m, (h = { t: [], v: [] })); h.t.push(t); h.v.push(v); }
  #recover() {
    const b = this.#disk.read('blocks'), d = new DataView(b.buffer, b.byteOffset, b.length); let p = 0, points = 0; const cut = { blocks: 0, log: 0 };
    while (p + HEAD <= b.length) { const len = d.getUint32(p, true); if (len < HEAD || p + len > b.length || crc32(b.subarray(p + 8, p + len)) !== d.getUint32(p + 4, true)) break; const n = d.getUint32(p + 12, true), e = { at: p, len, n, t0: d.getFloat64(p + 16, true), t1: d.getFloat64(p + 24, true), sum: d.getFloat64(p + 32, true), min: d.getInt32(p + 40, true), max: d.getInt32(p + 44, true) }; this.#entry(d.getUint32(p + 8, true)).push(e); points += n; p += len; }
    if (p < b.length) { cut.blocks = b.length - p; this.#disk.truncate('blocks', p); } this.#size = p;
    const l = this.#disk.read('log'), g = new DataView(l.buffer, l.byteOffset, l.length); let q = 0; while (q + FRAME <= l.length) { const len = g.getUint32(q, true); if (!len || q + FRAME + len > l.length || crc32(l.subarray(q + FRAME, q + FRAME + len)) !== g.getUint32(q + 4, true)) break; for (let i = q + FRAME; i < q + FRAME + len; i += 16) { const m = g.getUint32(i, true), v = g.getInt32(i + 4, true), t = g.getFloat64(i + 8, true); if (t > this.#last(m)) { this.#push(m, t, v); this.#logged++; points++; } } q += FRAME + len; }
    if (q < l.length) { cut.log = l.length - q; this.#disk.truncate('log', q); } if (cut.blocks || cut.log) this.#disk.sync(); return { points, cut };
  }
  add(meter, time, value) { if (!Number.isInteger(meter) || meter < 0 || meter > 0xffffffff) throw new RangeError('The meter number is not valid'); const v = Math.round(value * this.#scale); if (!Number.isSafeInteger(time) || !(Math.abs(v) < 2 ** 31)) throw new RangeError('The time or value is not valid'); this.#batch.push([meter, time, v]); }
  commit() {
    if (!this.#batch.length) return 0; const seen = new Map(); for (const [m, t] of this.#batch) { if (t <= (seen.get(m) ?? this.#last(m))) { this.#batch = []; throw new RangeError(`Meter ${m}: readings must be in time order`); } seen.set(m, t); }
    const n = this.#batch.length, b = new Uint8Array(FRAME + n * 16), d = new DataView(b.buffer); this.#batch.forEach(([m, t, v], i) => { d.setUint32(FRAME + i * 16, m, true); d.setInt32(FRAME + i * 16 + 4, v, true); d.setFloat64(FRAME + i * 16 + 8, t, true); }); d.setUint32(0, n * 16, true); d.setUint32(4, crc32(b.subarray(FRAME)), true); this.#disk.append('log', b); this.#disk.sync(); for (const r of this.#batch) this.#push(...r); this.#batch = []; this.#logged += n; return n;
  }
  checkpoint() {
    const parts = []; let at = this.#size; const fresh = []; for (const [m, h] of [...this.#hot].sort((a, b) => a[0] - b[0])) for (let i = 0; i < h.t.length; i += this.block) { const t = h.t.slice(i, i + this.block), v = h.v.slice(i, i + this.block), z = pack(t, v), len = HEAD + 8 + z.length, b = new Uint8Array(len), d = new DataView(b.buffer), e = { at, len, n: t.length, t0: t[0], t1: t.at(-1), sum: v.reduce((a, x) => a + x, 0), min: Math.min(...v), max: Math.max(...v) }; d.setUint32(0, len, true); d.setUint32(8, m, true); d.setUint32(12, e.n, true); d.setFloat64(16, e.t0, true); d.setFloat64(24, e.t1, true); d.setFloat64(32, e.sum, true); d.setInt32(40, e.min, true); d.setInt32(44, e.max, true); d.setInt32(48, v[0], true); b.set(z, HEAD + 8); d.setUint32(4, crc32(b.subarray(8)), true); parts.push(b); fresh.push([m, e]); at += len; }
    if (!parts.length) return; for (const b of parts) this.#disk.append('blocks', b); this.#disk.sync(); this.#disk.truncate('log', 0); this.#disk.sync(); for (const [m, e] of fresh) this.#entry(m).push(e); this.#hot.clear(); this.#logged = 0; this.#size = at; this.#file = null;
  }
  #load(e) { this.#file ??= this.#disk.read('blocks'); const b = this.#file.subarray(e.at, e.at + e.len), d = new DataView(b.buffer, b.byteOffset, b.length); return unpack(b.subarray(HEAD + 8), e.n, e.t0, d.getInt32(48, true)); }
  #from(l, a) { let i = 0, j = l.length; while (i < j) { const k = (i + j) >> 1; if (l[k].t1 < a) i = k + 1; else j = k; } return i; }
  range(meter, a, b) { const out = [], l = this.#index.get(meter) ?? []; for (let i = this.#from(l, a); i < l.length && l[i].t0 <= b; i++) { const [t, v] = this.#load(l[i]); for (let k = 0; k < t.length; k++) if (t[k] >= a && t[k] <= b) out.push([t[k], v[k] / this.#scale]); } const h = this.#hot.get(meter); if (h) h.t.forEach((t, k) => { if (t >= a && t <= b) out.push([t, h.v[k] / this.#scale]); }); return out; }
  // Mean, lowest and highest value. Blocks that lie fully inside the range are answered from their header.
  summary(meter, a, b) { let n = 0, sum = 0, min = Infinity, max = -Infinity; const one = (v) => { n++; sum += v; if (v < min) min = v; if (v > max) max = v; }, l = this.#index.get(meter) ?? []; for (let i = this.#from(l, a); i < l.length && l[i].t0 <= b; i++) { const e = l[i]; if (e.t0 >= a && e.t1 <= b) { n += e.n; sum += e.sum; min = Math.min(min, e.min); max = Math.max(max, e.max); } else { const [t, v] = this.#load(e); for (let k = 0; k < t.length; k++) if (t[k] >= a && t[k] <= b) one(v[k]); } } const h = this.#hot.get(meter); if (h) h.t.forEach((t, k) => { if (t >= a && t <= b) one(h.v[k]); }); const s = this.#scale; return n ? { n, mean: sum / n / s, min: min / s, max: max / s } : null; }
  get inLog() { return this.#logged; } get blocks() { return [...this.#index].flatMap(([m, l]) => l.map((e) => ({ meter: m, ...e }))); }
}
