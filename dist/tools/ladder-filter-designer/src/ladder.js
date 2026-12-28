// Doubly terminated LC ladder filters: prototype values, frequency transformation, two-port analysis, real part values.
export const E = { E12: [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2], E24: [1, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2, 2.2, 2.4, 2.7, 3, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1] };
// Low-pass prototype g1..gn. ripple in dB; 0 means Butterworth. Chebyshev needs an odd order here, so both ends have the same resistance.
export function prototype(n, ripple) {
  if (!ripple) return Array.from({ length: n }, (_, k) => 2 * Math.sin((2 * k + 1) * Math.PI / (2 * n)));
  if (n % 2 === 0) throw new Error('A Chebyshev filter with equal end resistances needs an odd order');
  const beta = Math.log(1 / Math.tanh(ripple * Math.LN10 / 40)), gamma = Math.sinh(beta / (2 * n)), a = (k) => Math.sin((2 * k - 1) * Math.PI / (2 * n)), b = (k) => gamma ** 2 + Math.sin(k * Math.PI / n) ** 2, g = [2 * a(1) / gamma]; for (let k = 2; k <= n; k++) g.push(4 * a(k - 1) * a(k) / (b(k - 1) * g[k - 2])); return g;
}
// spec: { kind: 'low' | 'high' | 'band', n, ripple, R, f, width }. Result: arms, each { series: true/false, parts: [{ t: 'L' | 'C', v }] }.
export function design({ kind, n, ripple, R, f, width }) {
  const w = 2 * Math.PI * f, bw = 2 * Math.PI * (width ?? 0);
  return prototype(n, ripple).map((g, k) => { const series = k % 2 === 1, L = g * R, C = g / R; // the first arm goes to ground
    if (kind === 'low') return { series, parts: [series ? { t: 'L', v: L / w } : { t: 'C', v: C / w }] };
    if (kind === 'high') return { series, parts: [series ? { t: 'C', v: 1 / (L * w) } : { t: 'L', v: 1 / (C * w) }] };
    return { series, parts: series ? [{ t: 'L', v: L / bw }, { t: 'C', v: bw / (L * w * w) }] : [{ t: 'L', v: bw / (C * w * w) }, { t: 'C', v: C / bw }] }; });
}
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], inv = (a) => { const d = a[0] ** 2 + a[1] ** 2; return [a[0] / d, -a[1] / d]; };
// S21 and S11 at frequency f from the chain (ABCD) matrix. q: quality factor of the coils.
export function response(arms, R, f, q = Infinity) {
  const w = 2 * Math.PI * f; let A = [1, 0], B = [0, 0], C = [0, 0], D = [1, 0];
  for (const arm of arms) { const z = arm.parts.map((p) => (p.t === 'L' ? [w * p.v / q, w * p.v] : [0, -1 / (w * p.v)])); if (arm.series) { const Z = z.reduce(add); B = add(mul(A, Z), B); D = add(mul(C, Z), D); } else { const Y = z.map(inv).reduce(add); A = add(A, mul(B, Y)); C = add(C, mul(D, Y)); } }
  const b = [B[0] / R, B[1] / R], c = [C[0] * R, C[1] * R], den = inv(add(add(A, b), add(c, D))), s11 = mul([A[0] + b[0] - c[0] - D[0], A[1] + b[1] - c[1] - D[1]], den); return { s21: 2 * Math.hypot(...den), s11: Math.hypot(...s11) };
}
export const dB = (x) => 20 * Math.log10(Math.max(x, 1e-9));
export const round = (v, s) => { const e = 10 ** Math.floor(Math.log10(v)), l = [...E[s], 10].map((x) => x * e); return l.reduce((a, b) => (Math.abs(Math.log(b / v)) < Math.abs(Math.log(a / v)) ? b : a)); };
const around = (v, s) => { const c = round(v, s), e = 10 ** Math.floor(Math.log10(v) + 1e-9), l = [0.1, 1, 10].flatMap((m) => E[s].map((x) => x * e * m)), i = l.findIndex((x) => Math.abs(x / c - 1) < 1e-6); return l.slice(Math.max(0, i - 2), i + 3); };
// Limits: loss in the pass band (dB) and least attenuation in the stop band (dB). Points are spread over both bands.
export function limits(spec, pass, stop) {
  const { kind, f, width } = spec, edge = kind === 'band' ? [Math.sqrt(f * f + width * width / 4) - width / 2, Math.sqrt(f * f + width * width / 4) + width / 2] : null, m = 0.9, k = 2.5, p = [], s = [], n = 40;
  for (let i = 0; i <= n; i++) { const t = i / n; if (kind === 'low') { p.push(f * m * (0.02 + 0.98 * t)); s.push(f * k * 4 ** t); } else if (kind === 'high') { p.push(f / m * 6 ** t); s.push(f / k / 4 ** t); } else { const c = (edge[0] + edge[1]) / 2, h = (edge[1] - edge[0]) / 2; p.push(c + (2 * t - 1) * h * m); const d = width * k * 2 ** t, r = Math.sqrt(f * f + d * d / 4); s.push(r + d / 2, r - d / 2); } }
  return { pass, stop, p, s };
}
// Largest violation of the limits in dB. Zero or less means the filter passes.
export function worst(arms, R, lim, q) { let w = -Infinity; for (const f of lim.p) w = Math.max(w, -dB(response(arms, R, f, q).s21) - lim.pass); for (const f of lim.s) w = Math.max(w, (dB(response(arms, R, f, q).s21) + lim.stop) / 10); return w; }
export const nearest = (arms, series) => arms.map((a) => ({ ...a, parts: a.parts.map((p) => ({ ...p, v: round(p.v, series) })) }));
// Changes one part, then two parts at a time, to a neighbouring standard value while the worst violation gets smaller.
export function choose(arms, R, lim, series, q) {
  let best = nearest(arms, series), score = worst(best, R, lim, q), tried = 1; const slots = arms.flatMap((a, i) => a.parts.map((p, j) => [i, j, around(p.v, series)])), set = (list, ch) => list.map((a, i) => ({ ...a, parts: a.parts.map((p, j) => { const c = ch.find((x) => x[0] === i && x[1] === j); return c ? { ...p, v: c[2] } : p; }) }));
  for (let moved = true; moved;) { moved = false; let next = null; const test = (ch) => { const c = set(best, ch), s = worst(c, R, lim, q); tried++; if (s < score - 1e-6) { score = s; next = c; } };
    for (const [i, j, l] of slots) for (const v of l) test([[i, j, v]]); if (!next) for (let a = 0; a < slots.length; a++) for (let b = a + 1; b < slots.length; b++) for (const v of slots[a][2]) for (const u of slots[b][2]) test([[slots[a][0], slots[a][1], v], [slots[b][0], slots[b][1], u]]); if (next) { best = next; moved = true; } }
  return { arms: best, score, tried };
}
export const show = (v, t) => { for (const [m, p] of [[1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']]) if (v >= m * 0.9995) return `${+(v / m).toPrecision(3)} ${p}${t === 'L' ? 'H' : 'F'}`; return `${v.toExponential(1)} ${t === 'L' ? 'H' : 'F'}`; };
