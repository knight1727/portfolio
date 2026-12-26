// Stuck-at faults: list, simulation, test generation (PODEM) and diagnosis.
import { INVERT, KIND } from './circuit.js';
export const random = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return (t ^ (t >>> 14)) >>> 0; }; };

// A fault is on a net (gate -1) or on one input pin of a gate when the net feeds several gates.
export function faults(c) {
  const list = [], key = new Map(), add = (net, gate, pin, v) => { key.set(`${net}/${gate}/${pin}/${v}`, list.length); list.push({ net, gate, pin, v }); };
  for (let n = 0; n < c.N; n++) for (const v of [0, 1]) { if (c.users[n].length || c.isOut[n]) add(n, -1, 0, v); if (c.users[n].length + c.isOut[n] > 1) for (const [g, p] of c.users[n]) add(n, g, p, v); }
  const up = list.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  c.gates.forEach((g, k) => { const out = c.inputs + k, inv = INVERT[g.type] ?? 0, kind = KIND[g.type]; if (kind === 2) return; g.in.forEach((n, p) => { for (const v of [0, 1]) { if (kind !== 3 && v !== kind) continue; const a = key.get(`${n}/${k}/${p}/${v}`) ?? key.get(`${n}/-1/0/${v}`), b = key.get(`${out}/-1/0/${v ^ inv}`); if (a !== undefined && b !== undefined) up[root(a)] = root(b); } }); });
  const groups = new Map(); list.forEach((f, i) => { const r = root(i); if (!groups.has(r)) groups.set(r, { ...list[r], members: [] }); groups.get(r).members.push(list[i]); }); return { all: list.length, list: [...groups.values()] };
}
function gate(g, val, at = -1, forced = 0) { const kind = KIND[g.type]; let r = at === 0 ? forced : val[g.in[0]]; for (let p = 1; p < g.in.length; p++) { const x = p === at ? forced : val[g.in[p]]; r = kind === 0 ? r & x : kind === 1 ? r | x : r ^ x; } return INVERT[g.type] ? ~r : r; }
// words: one 32-bit word per input, 32 patterns at a time
export function good(c, words) { const v = new Int32Array(c.N); v.set(words); c.gates.forEach((g, k) => { v[c.inputs + k] = gate(g, v); }); return v; }
export function makeSim(c) { const bad = new Int32Array(c.N), dirty = new Uint8Array(c.gates.length);
  return (f, v, each) => { const touched = []; let last = -1, diff = 0; const stuck = f.v ? -1 : 0; const wake = (n) => { for (const [g] of c.users[n]) { dirty[g] = 1; if (g > last) last = g; } }, set = (n, x) => { bad[n] = x; touched.push(n); if (c.isOut[n]) { diff |= x ^ v[n]; each?.(n, x ^ v[n]); } wake(n); };
    bad.set(v); let from; if (f.gate < 0) { if (v[f.net] === stuck) return 0; set(f.net, stuck); from = Math.max(0, f.net - c.inputs + 1); } else { from = f.gate; dirty[from] = 1; last = from; }
    for (let k = from; k <= last; k++) if (dirty[k]) { dirty[k] = 0; const n = c.inputs + k, x = gate(c.gates[k], bad, k === f.gate ? f.pin : -1, stuck); if (x !== bad[n]) set(n, x); } return diff; }; }

// Rough effort to set each net to 0 or 1, used to guide the search.
function effort(c) { const e = [new Float64Array(c.N).fill(1), new Float64Array(c.N).fill(1)]; c.gates.forEach((g, k) => { const kind = KIND[g.type], inv = INVERT[g.type] ?? 0, n = c.inputs + k; let r; if (kind === 3) r = [e[0][g.in[0]], e[1][g.in[0]]]; else if (kind === 2) { r = [e[0][g.in[0]], e[1][g.in[0]]]; for (const i of g.in.slice(1)) r = [Math.min(r[0] + e[0][i], r[1] + e[1][i]), Math.min(r[0] + e[1][i], r[1] + e[0][i])]; } else { const easy = Math.min(...g.in.map((i) => e[kind][i])), hard = g.in.reduce((a, i) => a + e[1 - kind][i], 0); r = kind === 0 ? [easy, hard] : [hard, easy]; } e[inv][n] = r[0] + 1; e[1 - inv][n] = r[1] + 1; }); return e; }
const X = 2;
function three(g, val, at, forced) { const kind = KIND[g.type], inv = INVERT[g.type] ?? 0; let unknown = false, x = 0; for (let p = 0; p < g.in.length; p++) { const v = p === at ? forced : val[g.in[p]]; if (v === X) unknown = true; else if (kind < 2) { if (v === kind) return kind ^ inv; } else x ^= v; } return unknown ? X : (kind < 2 ? 1 - kind : x) ^ inv; }
export function makePodem(c, limit = 20000) {
  const e = effort(c), far = new Float64Array(c.N).fill(1e9); for (let n = c.N - 1; n >= 0; n--) { if (c.isOut[n]) far[n] = 0; for (const [g] of c.users[n]) far[n] = Math.min(far[n], far[c.inputs + g] + 1); }
  return (f) => { // -> {test}, {redundant} or {aborted}
    const a = new Uint8Array(c.N), b = new Uint8Array(c.N), pi = new Uint8Array(c.inputs).fill(X), stack = []; let backs = 0;
    const imply = () => { for (let n = 0; n < c.N; n++) { if (n < c.inputs) a[n] = b[n] = pi[n]; else { const g = c.gates[n - c.inputs]; a[n] = three(g, a, -1, 0); b[n] = three(g, b, n - c.inputs === f.gate ? f.pin : -1, f.v); } if (f.gate < 0 && n === f.net) b[n] = f.v; } };
    const differs = (n) => a[n] !== X && b[n] !== X && a[n] !== b[n], open = (n) => a[n] === X || b[n] === X;
    const status = () => { for (const o of c.outputs) if (differs(o)) return { done: true }; if (a[f.net] === f.v) return { dead: true }; if (a[f.net] === X) return { want: [f.net, 1 - f.v] };
      const ways = new Uint8Array(c.N); for (let n = c.N - 1; n >= 0; n--) if (open(n)) ways[n] = c.isOut[n] || c.users[n].some(([g]) => ways[c.inputs + g]) ? 1 : 0; let best = null; // can the difference still reach an output?
      for (let k = 0; k < c.gates.length; k++) { const o = c.inputs + k; if (!ways[o]) continue; const g = c.gates[k]; if (!(g.in.some(differs) || k === f.gate)) continue; if (!best || far[o] < far[c.inputs + best.k]) best = { k, g }; }
      if (!best) return { dead: true }; const kind = KIND[best.g.type], free = best.g.in.filter((n) => a[n] === X); return { want: free.length ? [free[0], kind < 2 ? 1 - kind : 0] : null }; };
    const trace = (want) => { if (want) { let [n, v] = want; while (n >= c.inputs) { const g = c.gates[n - c.inputs], kind = KIND[g.type], w = v ^ (INVERT[g.type] ?? 0), free = g.in.filter((i) => a[i] === X); if (!free.length) return null; if (kind === 2) { v = w; for (const i of g.in) if (a[i] !== X) v ^= a[i]; n = free[0]; } else { const all = kind < 2 && w !== kind; n = free.reduce((p, q) => ((e[w][q] < e[w][p]) !== all ? q : p)); v = w; } } if (pi[n] === X) return [n, v]; } const n = pi.indexOf(X); return n < 0 ? null : [n, 0]; };
    for (;;) { imply(); const s = status(); if (s.done) return { test: Uint8Array.from(pi) }; let next = s.dead ? null : trace(s.want);
      if (next) { pi[next[0]] = next[1]; stack.push({ n: next[0], tried: false }); continue; }
      while (stack.length && stack.at(-1).tried) pi[stack.pop().n] = X; if (!stack.length) return { redundant: true }; const t = stack.at(-1); t.tried = true; pi[t.n] = 1 - pi[t.n]; if (++backs > limit) return { aborted: true }; }
  };
}
export const pack = (c, tests) => { const o = []; for (let i = 0; i < tests.length; i += 32) { const w = new Int32Array(c.inputs); tests.slice(i, i + 32).forEach((t, b) => { for (let k = 0; k < c.inputs; k++) if (t[k] === 1) w[k] |= 1 << b; }); o.push({ words: w, count: Math.min(32, tests.length - i) }); } return o; };
const mask = (n) => (n === 32 ? -1 : (1 << n) - 1), low = (x) => 31 - Math.clz32(x & -x);
// For every fault: index of the first test that shows it, or -1.
export function grade(c, list, tests) { const sim = makeSim(c), first = new Int32Array(list.length).fill(-1); pack(c, tests).forEach(({ words, count }, b) => { const v = good(c, words); list.forEach((f, i) => { if (first[i] >= 0) return; const d = sim(f, v) & mask(count); if (d) first[i] = b * 32 + low(d); }); }); return first; }
export function generate(c, seed = 1) {
  const { all, list } = faults(c), podem = makePodem(c), sim = makeSim(c), rnd = random(seed), state = new Array(list.length).fill(''); let tests = [];
  list.forEach((f, i) => { if (state[i]) return; const r = podem(f); if (!r.test) { state[i] = r.redundant ? 'redundant' : 'aborted'; return; } const t = r.test.map((x) => (x === X ? rnd() & 1 : x)); tests.push(t); const v = good(c, pack(c, [t])[0].words); list.forEach((g, j) => { if (!state[j] && sim(g, v) & 1) state[j] = 'found'; }); });
  // Compaction: keep only the tests that find something new, first in reverse order and then in random orders.
  const target = list.filter((_, i) => state[i] === 'found'), keep = (order) => { const used = new Set(grade(c, target, order)); return order.filter((_, i) => used.has(i)); };
  tests = keep([...tests].reverse()); for (let k = 0; k < 20; k++) { const order = [...tests]; for (let i = order.length - 1; i > 0; i--) { const j = rnd() % (i + 1); [order[i], order[j]] = [order[j], order[i]]; } const t = keep(order); if (t.length <= tests.length) tests = t; }
  return { all, list, state, tests, count: (s) => state.filter((x) => x === s).length };
}
// Response of one fault to all tests: which outputs were wrong in which test.
export function signature(c, f, blocks, sim) { const s = []; blocks.forEach(({ v, count }, b) => { sim(f, v, (n, d) => { d &= mask(count); if (d) s.push(`${b}:${n}:${d}`); }); }); return s.sort().join(' '); }
export function dictionary(c, list, tests) { const sim = makeSim(c), blocks = pack(c, tests).map((p) => ({ v: good(c, p.words), count: p.count })); return list.map((f) => signature(c, f, blocks, sim)); }
export const randomTests = (c, n, seed) => { const r = random(seed); return Array.from({ length: n }, () => Uint8Array.from({ length: c.inputs }, () => (r() >>> 7) & 1)); };
