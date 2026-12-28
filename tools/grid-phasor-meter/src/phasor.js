// Three phasor methods. Each one gets samples x and gives { re, im, f } for the middle of its window.
// turn() then measures the phase against a perfect 50 Hz wave (synchrophasor).
import { F0, RATE } from './signal.js'; const N = RATE / F0;
const mix = (x, c, w) => { let a = 0, b = 0; for (let k = -w.length + 1; k < w.length; k++) { const v = x[c + k] * w[Math.abs(k)], p = 2 * Math.PI * F0 * k / RATE; a += v * Math.cos(p); b -= v * Math.sin(p); } return [a, b]; };
const TRI = Float64Array.from({ length: N }, (_, k) => 1 - k / N), GAIN = 2 / (2 * TRI.reduce((a, b) => a + b, 0) - 1); // two-cycle triangle, the P-class filter of IEEE C37.118.1
// Fourier filter over one cycle.
export function cycle(x, c) { let a = 0, b = 0; for (let k = 0; k < N; k++) { const j = k - N / 2 + 0.5, v = (x[c + k - N / 2] + x[c + k - N / 2 + 1]) / 2, p = 2 * Math.PI * F0 * j / RATE; a += v * Math.cos(p); b -= v * Math.sin(p); } const g = 2 / N / Math.cos(Math.PI * F0 / RATE); return { re: a * g, im: b * g, f: F0 }; }
// Triangle filter. The frequency comes from the turning speed of the phasor, and corrects the size.
export function triangle(x, c, step = 1) { const [a, b] = mix(x, c, TRI).map((v) => v * GAIN), [p, q] = mix(x, c - step, TRI), [r, s] = mix(x, c + step, TRI), f = Math.atan2(s * p - r * q, r * p + s * q) / (2 * Math.PI * 2 * step / RATE), g = gain(f - F0); return { re: a / g, im: b / g, f }; }
const gain = (d) => { let s = 1; for (let k = 1; k < N; k++) s += 2 * TRI[k] * Math.cos(2 * Math.PI * d * k / RATE); return s * GAIN / 2; };
// Adaptive: fits the wave and its harmonics at the measured frequency by least squares, and repeats with the better frequency.
export function adaptive(x, c, { orders = [1, 2, 3, 5, 7], half = N + N / 2, rounds = 3 } = {}) {
  let f = triangle(x, c).f, sol; const m = orders.length * 2 + 2, n = 2 * half + 1;
  for (let k = 0; k < rounds; k++) {
    const A = Array.from({ length: m }, () => new Float64Array(m + 1)), row = new Float64Array(m); for (let i = -half; i <= half; i++) { const t = i / RATE; orders.forEach((h, j) => { const p = 2 * Math.PI * f * h * t; row[2 * j] = Math.cos(p); row[2 * j + 1] = -Math.sin(p); }); row[m - 2] = -2 * Math.PI * t * Math.sin(2 * Math.PI * f * t); row[m - 1] = -2 * Math.PI * t * Math.cos(2 * Math.PI * f * t); for (let a = 0; a < m; a++) { for (let b = 0; b < m; b++) A[a][b] += row[a] * row[b]; A[a][m] += row[a] * x[c + i]; } }
    sol = solve(A, m); const [a, b, u, v] = [sol[0], sol[1], sol[m - 2], sol[m - 1]], d = (u * a + v * b) / (a * a + b * b); if (!Number.isFinite(d)) break; f += Math.max(-2, Math.min(2, d)); if (Math.abs(d) < 1e-7) break;
  } return { re: sol[0], im: sol[1], f, n };
}
function solve(A, m) { for (let i = 0; i < m; i++) { let p = i; for (let k = i + 1; k < m; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]]; for (let k = i + 1; k < m; k++) { const g = A[k][i] / A[i][i]; if (g) for (let j = i; j <= m; j++) A[k][j] -= g * A[i][j]; } } const x = new Float64Array(m); for (let i = m - 1; i >= 0; i--) { let s = A[i][m]; for (let j = i + 1; j < m; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i]; } return x; }
export const turn = (e, t) => { const c = Math.cos(2 * Math.PI * F0 * t), s = Math.sin(2 * Math.PI * F0 * t); return { re: e.re * c + e.im * s, im: e.im * c - e.re * s, f: e.f }; };
export const METHODS = { cycle, triangle, adaptive }, REACH = 2 * N;
// Total vector error in percent: distance between the measured and the true phasor.
export const tve = (e, t) => Math.hypot(e.re - t.mag * Math.cos(t.angle), e.im - t.mag * Math.sin(t.angle)) / t.mag * 100;
export function worst(method, w, { from = 0, to = 0.4, every = 5 } = {}) { const n = Math.round((to - from) * RATE), x = samplesOf(w, n + 2 * REACH + 1, from - REACH / RATE); let v = 0, f = 0; for (let k = 0; k <= n; k += every) { const t = from + k / RATE, e = turn(METHODS[method](x, REACH + k), t), q = w.truth(t); v = Math.max(v, tve(e, q)); f = Math.max(f, Math.abs(e.f - q.f)); } return { tve: v, f }; }
const samplesOf = (w, n, start) => Float64Array.from({ length: n }, (_, k) => w.at(start + k / RATE));
