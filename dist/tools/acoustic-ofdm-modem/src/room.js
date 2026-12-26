// Simulated room: echoes, loudspeaker response, background noise and different sound-card clocks.
import { random } from './dsp.js';
export function room(x, { snr = 15, echo = 0.3, ppm = 0, seed = 1, pad = 6000 } = {}) {
  const r = random(seed), g = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()), taps = [[0, 1]];
  for (let k = 0; k < 24; k++) { const d = 20 + r() * 700; taps.push([Math.round(d), echo * g() * Math.exp(-d / 220)]); }          // up to 15 ms
  const n = x.length + pad * 2, y = new Float64Array(n), step = 1 + ppm * 1e-6, z = 1000, w = new Float64Array(x.length + 2 * z); w.set(x, z);
  // Echoes first (at the sender's clock), then cubic resampling to the receiver's clock.
  const e = new Float64Array(w.length); for (const [d, a] of taps) for (let i = d; i < w.length; i++) e[i] += a * w[i - d];
  for (let i = 0; i < n; i++) { const p = (i - pad) * step + z, j = Math.floor(p), u = p - j; if (j < 1 || j > e.length - 3) continue; const m1 = e[j - 1], c = e[j], p1 = e[j + 1], p2 = e[j + 2]; y[i] = c + 0.5 * u * (p1 - m1 + u * (2 * m1 - 5 * c + 4 * p1 - p2 + u * (3 * (c - p1) + p2 - m1))); }
  let energy = 0; for (let i = pad; i < pad + x.length; i++) energy += y[i] ** 2; const s = Math.sqrt(energy / x.length / 10 ** (snr / 10)); // SNR over the full 24 kHz bandwidth
  return Float32Array.from(y, (v) => v + s * g());
}
