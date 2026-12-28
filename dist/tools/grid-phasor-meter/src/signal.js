// Test signals with a known phasor. RATE: 16 samples in each 50 Hz cycle.
export const F0 = 50, RATE = 800;
export function random(seed) { let s = seed; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// o: { f, amp, phase, ramp (Hz/s), harmonics: [[order, part]], noise (part of amp), swing: [part, Hz], step: { at, amp, phase } }. t = 0 is the middle.
export function wave({ f = F0, amp = 1, phase = 0, ramp = 0, harmonics = [], noise = 0, swing = [0, 1], step = null, seed = 1 }) {
  const r = random(seed), on = (t) => (step && t >= step.at ? step : { amp: 1, phase: 0 }), size = (t) => amp * on(t).amp * (1 + swing[0] * Math.cos(2 * Math.PI * swing[1] * t)), angle = (t) => 2 * Math.PI * ((f - F0) * t + ramp * t * t / 2) + phase + on(t).phase;
  return { at: (t) => { let v = size(t) * Math.cos(2 * Math.PI * F0 * t + angle(t)); for (const [k, h] of harmonics) v += amp * h * Math.cos(k * (2 * Math.PI * F0 * t + angle(t)) + k); return noise ? v + amp * noise * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()) : v; }, truth: (t) => ({ mag: size(t), angle: angle(t), f: f + ramp * t }) };
}
export const samples = (w, n, start) => Float64Array.from({ length: n }, (_, k) => w.at(start + k / RATE));
