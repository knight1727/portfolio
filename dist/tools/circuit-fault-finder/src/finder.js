// Bayesian fault search. Every possible fault predicts a set of node voltages with an uncertainty that comes
// from the part tolerance and the meter. Each reading updates the probability of every fault.
import { OPEN, SHORT, solve } from './network.js';
export const PART = 0.05, METER = 0.01; // part tolerance (limit) and meter error (standard deviation, V, plus 0.3% of the reading)
export const FAULTS = [['open', () => OPEN], ['short', () => SHORT]];
export const values = (c, fault) => c.r.map(([, , v], k) => (fault && fault.k === k ? FAULTS[fault.type][1](v) : v));
export function hypotheses(c) {
  const list = [null, ...c.r.flatMap((_, k) => FAULTS.map((_, type) => ({ k, type })))], prior = 1 / list.length;
  return list.map((fault) => { const v = values(c, fault), mean = solve(c, v), s = c.r.map((_, k) => { if (fault?.k === k) return null; const w = [...v]; w[k] *= 1.01; return solve(c, w).map((x, i) => (x - mean[i]) * 100 * (PART / Math.sqrt(3))); }).filter(Boolean); return { fault, prior, mean, slope: s }; });
}
const noise = (v) => METER ** 2 + (0.003 * v) ** 2;
// Log-likelihood of all readings together: the tolerances make neighbouring voltages move together.
function fit(h, readings) {
  const n = readings.length, L = Array.from({ length: n }, () => new Float64Array(n)), z = new Float64Array(n); let s = 0;
  for (let i = 0; i < n; i++) { let d = readings[i][1] - h.mean[readings[i][0]]; for (let j = 0; j <= i; j++) { let c = 0; for (const g of h.slope) c += g[readings[i][0]] * g[readings[j][0]]; if (i === j) c += noise(readings[i][1]); for (let k = 0; k < j; k++) c -= L[i][k] * L[j][k]; if (i === j) L[i][i] = Math.sqrt(Math.max(c, 1e-12)); else L[i][j] = c / L[j][j]; } for (let k = 0; k < i; k++) d -= L[i][k] * z[k]; z[i] = d / L[i][i]; s -= 0.5 * z[i] ** 2 + Math.log(L[i][i]); }
  return s;
}
export function posterior(hyp, readings) { const l = hyp.map((h) => Math.log(h.prior) + (readings.length ? fit(h, readings) : 0)), top = Math.max(...l), e = l.map((x) => Math.exp(x - top)), sum = e.reduce((a, b) => a + b); return e.map((x) => x / sum); }
export const entropy = (p) => -p.reduce((a, x) => a + (x > 0 ? x * Math.log2(x) : 0), 0);
// Expected number of bits learned by measuring a node: the average over what each fault would show there.
export function gains(c, hyp, readings) {
  const p = posterior(hyp, readings), now = entropy(p), live = p.map((x, i) => [x, i]).filter(([x]) => x > 1e-4), done = new Set(readings.map((r) => r[0])), out = [];
  for (let node = 2; node < c.at.length; node++) { if (done.has(node)) continue; let later = 0, w = 0; for (const [x, i] of live) { const h = hyp[i], sd = Math.sqrt(h.slope.reduce((a, g) => a + g[node] ** 2, 0) + noise(h.mean[node])); for (const [t, q] of [[-1.732, 1 / 6], [0, 2 / 3], [1.732, 1 / 6]]) { later += x * q * entropy(posterior(hyp, [...readings, [node, h.mean[node] + t * sd]])); w += x * q; } } out.push([node, now - later / w]); }
  return out.sort((a, b) => b[1] - a[1]);
}
// Faults that no voltage measurement can separate belong to one group.
export function groups(hyp) { const g = []; hyp.forEach((h, i) => { const same = g.find((l) => hyp[l[0]].mean.every((v, k) => Math.abs(v - h.mean[k]) < 0.002)); if (same) same.push(i); else g.push([i]); }); return g; }
// Measures until one group reaches the wanted probability. order: fixed list of nodes, or null for the best next node.
export function search(c, hyp, read, { order = null, sure = 0.95 } = {}) {
  const readings = [], g = groups(hyp); for (;;) { const p = posterior(hyp, readings), best = g.map((l) => [l.reduce((a, i) => a + p[i], 0), l]).sort((a, b) => b[0] - a[0])[0]; if (best[0] >= sure || readings.length === c.at.length - 2) return { group: best[1], sure: best[0], readings }; const node = order ? order[readings.length] : gains(c, hyp, readings)[0][0]; readings.push([node, read(node)]); }
}
