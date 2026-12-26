// Builds many virtual boards, counts the good ones and finds which parts must be precise.
export const random = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const names = (d) => Object.keys(d.parts);
export const cheapest = (d) => Object.fromEntries(names(d).map((k) => [k, 0]));
export const best = (d) => Object.fromEntries(names(d).map((k) => [k, d.parts[k][1].length - 1]));
// Every board keeps its own random numbers, so two choices of parts are compared on the same boards.
export function boards(d, count, seed) { const r = random(seed), n = names(d); return Array.from({ length: count }, () => ({ u: n.map(() => 2 * r() - 1), beta: d.beta ? d.beta[0] + (d.beta[1] - d.beta[0]) * r() : 100, celsius: 10 + 40 * r() })); }
export function measure(d, level, b, scale = null) { const v = {}; names(d).forEach((k, i) => { v[k] = d.parts[k][0] * (scale?.[k] ?? 1) * (1 + b.u[i] * d.parts[k][1][level[k]]); }); return d.test(v, b); }
export const passes = (d, m) => d.specs.every((s, i) => m[i] >= s.lo && m[i] <= s.hi);
export function build(d, level, list) { const results = list.map((b) => measure(d, level, b)); return { results, good: results.filter((m) => passes(d, m)).length / list.length }; }
// Start with the best of every part, then relax the part that costs least, while enough boards stay good.
export function plan(d, list, goal = 0.99) {
  let level = best(d), good = build(d, level, list).good; const top = good; if (good < goal) return { level, good, top, possible: false };
  for (;;) { let pick = null; for (const k of names(d)) { if (!level[k]) continue; const t = { ...level, [k]: level[k] - 1 }, g = build(d, t, list).good; if (g >= goal && (!pick || g > pick.g)) pick = { t, g }; } if (!pick) return { level, good, top, possible: true }; level = pick.t; good = pick.g; }
}
