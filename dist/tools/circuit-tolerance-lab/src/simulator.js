// Circuit simulator: modified nodal analysis, Newton iteration for transistors and diodes, complex AC analysis.
// Parts: {t:'R',a,b,v} {t:'C',a,b,v} {t:'L',a,b,v} {t:'V',a,b,v,ac} {t:'I',a,b,v} {t:'D',a,b,is,n} {t:'Q',c,b,e,is,beta,va} {t:'E',a,b,p,m,gain,pole}. Node 0 is ground.
const K = 8.617333e-5;
function solveReal(a, n) { // augmented matrix, n rows of n + 1
  for (let c = 0; c < n; c++) { let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(a[i][c]) > Math.abs(a[p][c])) p = i; if (Math.abs(a[p][c]) < 1e-18) throw new Error('A node is not connected'); if (p !== c) [a[c], a[p]] = [a[p], a[c]]; const r = a[c]; for (let i = c + 1; i < n; i++) { const f = a[i][c] / r[c]; if (f) { const q = a[i]; for (let k = c; k <= n; k++) q[k] -= f * r[k]; } } }
  const x = new Float64Array(n); for (let i = n - 1; i >= 0; i--) { let s = a[i][n]; for (let k = i + 1; k < n; k++) s -= a[i][k] * x[k]; x[i] = s / a[i][i]; } return x;
}
const layout = (parts) => { let nodes = 0; for (const p of parts) for (const k of ['a', 'b', 'c', 'e', 'p', 'm']) if (Number.isInteger(p[k]) && !(k === 'e' && p.t !== 'Q')) nodes = Math.max(nodes, p[k]); let n = nodes; const row = parts.map((p) => (p.t === 'V' || p.t === 'E' || p.t === 'L' ? n++ : -1)); return { nodes, n, row }; };
const junction = (v, is, vt) => { const top = vt * Math.log(1 / is) , u = Math.min(v, top); const e = Math.exp(u / vt), g = is * e / vt; return [is * (e - 1) + (v > top ? g * (v - top) : 0), g + 1e-12]; };
function transistor(p, vbe, vbc, vt) { // Ebers-Moll with Early effect; reverse gain fixed at 2
  const [f, gf] = junction(vbe, p.is, vt), [r, gr] = junction(vbc, p.is, vt), early = 1 - vbc / p.va, ic = (f - r) * early - r / 2, ib = f / p.beta + r / 2;
  return { ic, ib, gm: gf * early, gmr: -gr * early - (f - r) / p.va - gr / 2, gpi: gf / p.beta, gmu: gr / 2 };
}
export function dc(parts, { celsius = 25, guess } = {}) {
  const { nodes, n, row } = layout(parts), vt = K * (celsius + 273.15); let x = guess ? Float64Array.from(guess) : new Float64Array(n); const v = (y, k) => (k ? y[k - 1] : 0); let last = new Map();
  for (let it = 0; it < 200; it++) {
    const a = Array.from({ length: n }, () => new Float64Array(n + 1)), g = (i, j, y) => { if (i && j) a[i - 1][j - 1] += y; }, src = (i, y) => { if (i) a[i - 1][n] += y; }, cond = (i, j, y) => { g(i, i, y); g(j, j, y); g(i, j, -y); g(j, i, -y); }; let limited = false; const next = new Map();
    const limit = (key, u) => { const o = last.get(key) ?? (key.endsWith('c') ? 0 : 0.6), crit = vt * Math.log(vt / 1e-14); let w = u; if (u > crit && Math.abs(u - o) > 2 * vt) { w = o > 0 ? (1 + (u - o) / vt > 0 ? o + vt * Math.log(1 + (u - o) / vt) : crit) : vt * Math.log(u / vt); limited = true; } else if (o > 0.3 && u < o - 0.1) { w = o - 0.1; limited = true; } next.set(key, w); return w; }; // keeps exponentials from running away
    for (let k = 1; k <= nodes; k++) g(k, k, 1e-12);
    parts.forEach((p, i) => { const r = row[i];
      if (p.t === 'R') cond(p.a, p.b, 1 / p.v); else if (p.t === 'I') { src(p.a, -p.v); src(p.b, p.v); }
      else if (r >= 0) { if (p.a) { a[p.a - 1][r] += 1; a[r][p.a - 1] += 1; } if (p.b) { a[p.b - 1][r] -= 1; a[r][p.b - 1] -= 1; } if (p.t === 'V') a[r][n] = p.v; if (p.t === 'E') { if (p.p) a[r][p.p - 1] -= p.gain; if (p.m) a[r][p.m - 1] += p.gain; } }
      else if (p.t === 'D') { const u = limit(`${i}`, v(x, p.a) - v(x, p.b)), [c, y] = junction(u, p.is, vt * p.n); cond(p.a, p.b, y); src(p.a, y * u - c); src(p.b, c - y * u); }
      else if (p.t === 'Q') { const be = limit(`${i}e`, v(x, p.b) - v(x, p.e)), bc = limit(`${i}c`, v(x, p.b) - v(x, p.c)), q = transistor(p, be, bc, vt); // currents into C and B, linearised in vbe and vbc
        const stamp = (node, s, ye, yc, c0) => { g(node, p.b, s * (ye + yc)); g(node, p.e, -s * ye); g(node, p.c, -s * yc); src(node, -s * c0); }; const c0 = q.ic - q.gm * be - q.gmr * bc, b0 = q.ib - q.gpi * be - q.gmu * bc; stamp(p.c, 1, q.gm, q.gmr, c0); stamp(p.b, 1, q.gpi, q.gmu, b0); stamp(p.e, -1, q.gm + q.gpi, q.gmr + q.gmu, c0 + b0); } });
    const y = solveReal(a, n); let move = 0; for (let k = 0; k < nodes; k++) move = Math.max(move, Math.abs(y[k] - x[k])); x = y; last = next; if (move < 1e-9 && !limited) return { x, v: (k) => v(x, k), it: it + 1, row };
  }
  throw new Error('The operating point was not found');
}
// AC response of node "out" for the sources marked with ac. Returns [real, imaginary].
export function ac(parts, op, hz, out, { celsius = 25 } = {}) {
  const { nodes, n, row } = layout(parts), w = 2 * Math.PI * hz, vt = K * (celsius + 273.15), v = (k) => op.v(k), N = 2 * n, a = Array.from({ length: N }, () => new Float64Array(N + 1));
  const put = (i, j, re, im) => { a[i][j] += re; a[i + n][j + n] += re; a[i][j + n] -= im; a[i + n][j] += im; }, g = (i, j, re, im = 0) => { if (i && j) put(i - 1, j - 1, re, im); }, cond = (i, j, re, im = 0) => { g(i, i, re, im); g(j, j, re, im); g(i, j, -re, -im); g(j, i, -re, -im); };
  for (let k = 1; k <= nodes; k++) g(k, k, 1e-12);
  parts.forEach((p, i) => { const r = row[i]; if (p.t === 'R') cond(p.a, p.b, 1 / p.v); else if (p.t === 'C') cond(p.a, p.b, 0, w * p.v);
    else if (r >= 0) { if (p.a) { put(p.a - 1, r, 1, 0); put(r, p.a - 1, 1, 0); } if (p.b) { put(p.b - 1, r, -1, 0); put(r, p.b - 1, -1, 0); } if (p.t === 'L') put(r, r, 0, -w * p.v); if (p.t === 'V') a[r][N] = p.ac ?? 0; if (p.t === 'E') { const f = p.pole ? hz / p.pole : 0, d = 1 + f * f, re = p.gain / d, im = -p.gain * f / d; if (p.p) put(r, p.p - 1, -re, -im); if (p.m) put(r, p.m - 1, re, im); } }
    else if (p.t === 'D') cond(p.a, p.b, junction(v(p.a) - v(p.b), p.is, vt * p.n)[1]);
    else if (p.t === 'Q') { const q = transistor(p, v(p.b) - v(p.e), v(p.b) - v(p.c), vt), s = (node, k, ye, yc) => { g(node, p.b, k * (ye + yc)); g(node, p.e, -k * ye); g(node, p.c, -k * yc); }; s(p.c, 1, q.gm, q.gmr); s(p.b, 1, q.gpi, q.gmu); s(p.e, -1, q.gm + q.gpi, q.gmr + q.gmu); } });
  const x = solveReal(a, N); return [x[out - 1], x[out - 1 + n]];
}
export const size = ([a, b]) => Math.hypot(a, b);
