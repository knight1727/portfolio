// Bit streams, the Rice code for small integers, and CRC-32.
export class BitWriter { constructor() { this.b = new Uint8Array(256); this.n = 0; } bit(v) { if (this.n >> 3 >= this.b.length) { const c = new Uint8Array(this.b.length * 2); c.set(this.b); this.b = c; } if (v) this.b[this.n >> 3] |= 128 >> (this.n & 7); this.n++; } bits(v, k) { for (let i = k - 1; i >= 0; i--) this.bit(Math.floor(v / 2 ** i) % 2); } bytes() { return this.b.slice(0, (this.n + 7) >> 3); } }
export class BitReader { constructor(b) { this.b = b; this.n = 0; } bit() { if (this.n >> 3 >= this.b.length) throw new RangeError('End of block'); const v = this.b[this.n >> 3] >> (7 - (this.n & 7)) & 1; this.n++; return v; } bits(k) { let v = 0; for (let i = 0; i < k; i++) v = v * 2 + this.bit(); return v; } }
const zig = (v) => (v >= 0 ? 2 * v : -2 * v - 1), zag = (u) => (u % 2 ? -(u + 1) / 2 : u / 2), LONG = 20;
// Rice code: quotient in unary, k low bits. Very large values use an escape and 53 plain bits.
export function putInt(w, v, k) { const u = zig(v), q = Math.floor(u / 2 ** k); if (q < LONG) { for (let i = 0; i < q; i++) w.bit(1); w.bit(0); w.bits(u % 2 ** k, k); } else { for (let i = 0; i < LONG; i++) w.bit(1); w.bits(u, 53); } }
export function getInt(r, k) { let q = 0; while (q < LONG && r.bit()) q++; return zag(q < LONG ? q * 2 ** k + r.bits(k) : r.bits(53)); }
export const bestK = (list) => { let s = 0; for (const v of list) s += Math.min(zig(v), 2 ** 40); const m = s / Math.max(1, list.length); return m < 1 ? 0 : Math.min(40, Math.floor(Math.log2(m * 0.7 + 1))); };
const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
