import { rng, FAULTS } from './motor.js';
const K = FAULTS.length;
export const softmax = (z) => { const m = Math.max(...z), e = z.map((v) => Math.exp(v - m)), s = e.reduce((a, b) => a + b); return e.map((v) => v / s); };

// Small neural network: inputs, one tanh layer, softmax. Trained with Adam on cross-entropy.
export function train(X, Y, { hidden = 12, epochs = 300, lr = 0.01, decay = 1e-4, seed = 1 } = {}) {
  const D = X[0].length, mean = Array(D).fill(0), sd = Array(D).fill(0), r = rng(seed);
  for (const x of X) x.forEach((v, i) => (mean[i] += v / X.length));
  for (const x of X) x.forEach((v, i) => (sd[i] += (v - mean[i]) ** 2 / X.length));
  sd.forEach((v, i) => (sd[i] = Math.sqrt(v) || 1));
  const Z = X.map((x) => x.map((v, i) => (v - mean[i]) / sd[i])), n1 = hidden * (D + 1), P = Float64Array.from({ length: n1 + K * (hidden + 1) }, () => r.normal() * 0.3);
  const M = new Float64Array(P.length), V = new Float64Array(P.length), order = X.map((_, i) => i); let step = 0;
  for (let e = 0; e < epochs; e++) {
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    for (let b = 0; b < order.length; b += 32) {
      const G = new Float64Array(P.length), batch = order.slice(b, b + 32);
      for (const q of batch) {
        const z = Z[q], h = [];
        for (let u = 0; u < hidden; u++) { let s = P[u * (D + 1) + D]; for (let i = 0; i < D; i++) s += P[u * (D + 1) + i] * z[i]; h.push(Math.tanh(s)); }
        const o = []; for (let c = 0; c < K; c++) { const at = n1 + c * (hidden + 1); let s = P[at + hidden]; for (let u = 0; u < hidden; u++) s += P[at + u] * h[u]; o.push(s); }
        const err = softmax(o).map((p, c) => (p - (c === Y[q] ? 1 : 0)) / batch.length), back = Array(hidden).fill(0);
        for (let c = 0; c < K; c++) { const at = n1 + c * (hidden + 1); for (let u = 0; u < hidden; u++) { G[at + u] += err[c] * h[u]; back[u] += err[c] * P[at + u]; } G[at + hidden] += err[c]; }
        for (let u = 0; u < hidden; u++) { const g = back[u] * (1 - h[u] ** 2); for (let i = 0; i < D; i++) G[u * (D + 1) + i] += g * z[i]; G[u * (D + 1) + D] += g; }
      }
      step++; const rate = lr * (1 - 0.9 * (e / epochs));
      for (let i = 0; i < P.length; i++) { const g = G[i] + decay * P[i]; M[i] = 0.9 * M[i] + 0.1 * g; V[i] = 0.999 * V[i] + 0.001 * g * g; P[i] -= (rate * (M[i] / (1 - 0.9 ** step))) / (Math.sqrt(V[i] / (1 - 0.999 ** step)) + 1e-8); }
    }
  }
  return { hidden, mean, sd, weights: Array.from(P, (v) => +v.toFixed(5)) };
}
export function predict(net, x) {
  const D = x.length, { hidden: H, weights: P } = net, h = [], o = [], n1 = H * (D + 1);
  for (let u = 0; u < H; u++) { let s = P[u * (D + 1) + D]; for (let i = 0; i < D; i++) s += (P[u * (D + 1) + i] * (x[i] - net.mean[i])) / net.sd[i]; h.push(Math.tanh(s)); }
  for (let c = 0; c < K; c++) { const at = n1 + c * (H + 1); let s = P[at + H]; for (let u = 0; u < H; u++) s += P[at + u] * h[u]; o.push(s); }
  return softmax(o);
}
// Baseline without learning: the fault whose sidebands pass their limit by the largest margin.
const pairs = (x) => [Math.max(x[0], x[1]), Math.max(x[2], x[3]), Math.max(x[4], x[5])];
// Both methods get a decision limit that gives about 5% false alarms on separate healthy motors.
const top = (a) => a.indexOf(Math.max(...a));
export const quantile95 = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)];
export const suspicion = (net, x) => 1 - predict(net, x)[0];
export function decide(net, x) { const p = predict(net, x); return 1 - p[0] > net.limit ? 1 + top(p.slice(1)) : 0; }
export function fitRule(X) { // mean and spread of each sideband pair on healthy motors
  return [0, 1, 2].map((k) => { const v = X.map((x) => pairs(x)[k]), m = v.reduce((a, b) => a + b) / v.length; return [m, Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length)]; });
}
export const margins = (fit, x) => pairs(x).map((v, i) => (v - fit[i][0]) / fit[i][1]);
export function rule(fit, limit, x) { const m = margins(fit, x), b = top(m); return m[b] > limit ? b + 1 : 0; }
