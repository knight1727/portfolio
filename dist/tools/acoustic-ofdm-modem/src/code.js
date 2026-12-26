// Error control: CRC-16, the rate 1/2, K = 7 convolutional code (171, 133 octal) and a soft Viterbi decoder.
const G = [0o171, 0o133], STATES = 64, parity = (v) => { v ^= v >> 4; v ^= v >> 2; v ^= v >> 1; return v & 1; };
export const TAIL = 6;
export function crc16(bytes) { let c = 0xffff; for (const b of bytes) { c ^= b << 8; for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c; }
export const toBits = (bytes) => { const b = new Uint8Array(bytes.length * 8); bytes.forEach((v, i) => { for (let k = 0; k < 8; k++) b[i * 8 + k] = (v >> (7 - k)) & 1; }); return b; };
export const toBytes = (bits) => { const b = new Uint8Array(bits.length >> 3); for (let i = 0; i < b.length * 8; i++) b[i >> 3] |= bits[i] << (7 - (i & 7)); return b; };
export function encode(bits) { const out = new Uint8Array((bits.length + TAIL) * 2); let s = 0; for (let i = 0; i < bits.length + TAIL; i++) { s = ((s << 1) | (bits[i] ?? 0)) & 127; out[2 * i] = parity(s & G[0]); out[2 * i + 1] = parity(s & G[1]); } return out; }
const O0 = new Int8Array(128), O1 = new Int8Array(128); for (let s = 0; s < 128; s++) { O0[s] = parity(s & G[0]) ? -1 : 1; O1[s] = parity(s & G[1]) ? -1 : 1; }
// soft: positive means bit 0. Its size is the confidence.
export function decode(soft) {
  const n = soft.length >> 1, from = new Uint8Array(n * STATES); let m = new Float64Array(STATES).fill(-1e30), next = new Float64Array(STATES); m[0] = 0;
  for (let i = 0; i < n; i++) { const a = soft[2 * i], b = soft[2 * i + 1];
    for (let s = 0; s < STATES; s++) { const p = s >> 1, x = m[p] + a * O0[s] + b * O1[s], q = p | 32, y = m[q] + a * O0[s | 64] + b * O1[s | 64]; if (x >= y) next[s] = x; else { next[s] = y; from[i * STATES + s] = 1; } }
    [m, next] = [next, m]; }
  const bits = new Uint8Array(n); let s = 0; for (let i = n - 1; i >= 0; i--) { bits[i] = s & 1; s = (s >> 1) | (from[i * STATES + s] ? 32 : 0); }
  return bits.subarray(0, n - TAIL);
}
