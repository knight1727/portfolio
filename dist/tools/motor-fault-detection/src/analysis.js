import { FS, N, BPFO, POLE_PAIRS } from './motor.js';

export function fft(re, im) { // in-place radix-2
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, h = len >> 1;
    for (let k = 0; k < h; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k);
      for (let i = k; i < n; i += len) { const x = re[i + h] * c - im[i + h] * s, y = re[i + h] * s + im[i + h] * c; re[i + h] = re[i] - x; im[i + h] = im[i] - y; re[i] += x; im[i] += y; }
    }
  }
}
// Hann-windowed amplitude spectrum in dB relative to the supply-frequency peak
export function spectrum(x) {
  const re = Float64Array.from(x, (v, i) => v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))), im = new Float64Array(N);
  fft(re, im);
  const mag = Float64Array.from({ length: N / 2 }, (_, i) => Math.hypot(re[i], im[i]));
  const df = FS / N; let k = Math.round(45 / df);
  for (let i = k; i < 55 / df; i++) if (mag[i] > mag[k]) k = i;
  const [a, b, c] = [mag[k - 1], mag[k], mag[k + 1]].map((v) => Math.log(v)), hz = (k + (a - c) / (2 * (a - 2 * b + c))) * df;
  return { df, hz, db: mag.map((v) => 20 * Math.log10(v / mag[k] + 1e-9)) };
}
// Where each fault should appear, from supply frequency and shaft speed
export function markers(hz, rpm) {
  const fr = rpm / 60, slip = 1 - (fr * POLE_PAIRS) / hz, fo = BPFO * fr;
  return { slip, bar: [(1 - 2 * slip) * hz, (1 + 2 * slip) * hz], imbalance: [hz - fr, hz + fr], bearing: [Math.abs(hz - fo), hz + fo] };
}
export const FEATURES = ['bar low', 'bar high', 'imbalance low', 'imbalance high', 'bearing low', 'bearing high', 'slip'];
export function features(x, rpm) {
  const s = spectrum(x), m = markers(s.hz, rpm);
  const peak = (f, w = 0.25) => { let v = -200; for (let i = Math.ceil((f - w) / s.df); i <= (f + w) / s.df; i++) v = Math.max(v, s.db[i]); return v; };
  return { spectrum: s, markers: m, x: [...m.bar, ...m.imbalance, ...m.bearing].map((f) => peak(f)).concat(m.slip * 100) };
}
