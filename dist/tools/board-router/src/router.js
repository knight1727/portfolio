// Two-layer grid router. A cell has the number layer * W * H + y * W + x.
import { Groups, Heap } from './heap.js';
export const VIA = 6, WRONG = 1.5; // extra cost of a via, and cost of a step against the preferred direction of a layer
export const random = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// board: { W, H, blocked: Uint8Array(2WH), nets: [[cell, cell, ...]] }. Pads go through both layers.
export function makeBoard(W, H, count, seed, walls = 3) {
  const r = random(seed), A = W * H, blocked = new Uint8Array(2 * A), used = new Set(), nets = [];
  for (let k = 0; k < walls; k++) { const w = 2 + Math.floor(r() * W * 0.15), h = 2 + Math.floor(r() * H * 0.15), x = 2 + Math.floor(r() * (W - w - 4)), y = 2 + Math.floor(r() * (H - h - 4)), l = Math.floor(r() * 2); for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) blocked[l * A + j * W + i] = 1; }
  const pad = (near) => { for (let k = 0; k < 4000; k++) { let x, y; if (near === undefined) { x = 1 + Math.floor(r() * (W - 2)); y = 1 + Math.floor(r() * (H - 2)); } else { const d = Math.max(W, H) * 0.4; x = Math.round(near % W + (r() * 2 - 1) * d); y = Math.round(Math.floor(near / W) + (r() * 2 - 1) * d); } if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; const c = y * W + x; if (blocked[c] || blocked[c + A]) continue; let free = true; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (used.has(c + j * W + i)) free = false; if (free) { used.add(c); return c; } } return -1; };
  for (let k = 0; k < count; k++) { const a = pad(), pins = [a]; if (a < 0) break; const more = r() < 0.25 ? 2 : 1; for (let j = 0; j < more; j++) { const p = pad(a); if (p >= 0) pins.push(p); } if (pins.length > 1) nets.push(pins); }
  return { W, H, blocked, nets };
}
export function makeSearch({ W, H, blocked, nets }, Queue = Heap) {
  const A = W * H, N = 2 * A, g = new Float64Array(N), from = new Int32Array(N), mark = new Int32Array(N), done = new Int32Array(N), owner = new Int32Array(A).fill(-1); let run = 0; nets.forEach((p, k) => p.forEach((c) => { owner[c] = k; }));
  // Shortest path from the cells in tree to the pad goal. cost(cell) >= 1 is the price of using a cell; Infinity closes it.
  const search = (tree, goal, net, cost, guide = true) => {
    run++; const q = new Queue(), gx = goal % W, gy = Math.floor(goal / W), h = (c) => { if (!guide) return 0; const p = c % A; return Math.abs(p % W - gx) + Math.abs(Math.floor(p / W) - gy); }; let opened = 0;
    for (const c of tree) { mark[c] = run; g[c] = 0; from[c] = -1; q.push(h(c), c); }
    while (q.n) {
      const c = q.pop(); if (done[c] === run) continue; done[c] = run; opened++; const layer = c >= A ? 1 : 0, p = c - layer * A, x = p % W, y = (p - x) / W;
      if (p === goal) { const path = []; for (let t = c; t >= 0; t = from[t]) path.push(t); return { path: path.reverse(), cost: g[c], opened }; }
      const step = (to, price) => { const pad = owner[to % A]; if (blocked[to] || done[to] === run || (pad >= 0 && pad !== net)) return; const w = cost(to); if (w === Infinity) return; const t = g[c] + price * w; if (mark[to] !== run || t < g[to]) { mark[to] = run; g[to] = t; from[to] = c; q.push(t + h(to), to); } };
      if (x > 0) step(c - 1, layer ? WRONG : 1); if (x < W - 1) step(c + 1, layer ? WRONG : 1); if (y > 0) step(c - W, layer ? 1 : WRONG); if (y < H - 1) step(c + W, layer ? 1 : WRONG); step(layer ? c - A : c + A, VIA);
    }
    return { path: null, cost: Infinity, opened };
  };
  // Connects all pads of one net as a tree.
  const connect = (net, cost, guide) => { const pins = nets[net], tree = new Set([pins[0], pins[0] + A]), rest = pins.slice(1).sort((a, b) => far(pins[0], a) - far(pins[0], b)), paths = []; let opened = 0; for (const p of rest) { const r = search(tree, p, net, cost, guide); opened += r.opened; if (!r.path) return { cells: null, paths: [], opened }; paths.push(r.path); r.path.forEach((c) => tree.add(c)); tree.add(p); tree.add(p + A); } return { cells: tree, paths, opened }; };
  const far = (a, b) => Math.abs(a % W - b % W) + Math.abs(Math.floor(a / W) - Math.floor(b / W));
  return { search, connect, far, A, N };
}
// One net after the other, shortest first. A finished track is never moved.
export function routeOnce(board, options = {}) {
  const s = makeSearch(board, options.Queue), taken = new Uint8Array(s.N), len = (k) => Math.max(...board.nets[k].slice(1).map((p) => s.far(board.nets[k][0], p))), order = board.nets.map((_, k) => k).sort((a, b) => len(a) - len(b)), routes = board.nets.map(() => null); let opened = 0;
  for (const k of order) { const r = s.connect(k, (c) => (taken[c] ? Infinity : 1), options.guide ?? true); opened += r.opened; if (r.cells) { routes[k] = r; for (const c of r.cells) taken[c] = 1; } }
  return { routes, failed: routes.filter((r) => !r).length, opened, rounds: 1 };
}
// Negotiation: tracks may overlap at first, and overlapped cells become more expensive until nobody shares a cell.
export function* negotiate(board, { rounds = 60 } = {}) {
  const s = makeSearch(board), use = new Int16Array(s.N), past = new Float64Array(s.N), routes = board.nets.map(() => null); let press = 0.5, opened = 0;
  for (let round = 1; round <= rounds; round++) {
    let impossible = 0;
    board.nets.forEach((_, k) => { const old = routes[k]; if (old && ![...old.cells].some((c) => use[c] > 1)) return; if (old) for (const c of old.cells) use[c]--; const r = s.connect(k, (c) => (1 + past[c]) * (1 + use[c] * press)); opened += r.opened; if (!r.cells) { routes[k] = null; impossible++; return; } routes[k] = r; for (const c of r.cells) use[c]++; });
    let clash = 0; for (let c = 0; c < s.N; c++) if (use[c] > 1) { clash++; past[c] += 0.4 * (use[c] - 1); } press *= 1.35;
    yield { round, clash, routes, use, opened, impossible }; if (!clash) return;
  }
}
export function routeAll(board, options) { let last; for (const step of negotiate(board, options)) last = step; const { use, routes } = last, out = [...routes]; // nets that still overlap are removed, longest first
  const bad = () => out.map((r, k) => [k, r ? [...r.cells].filter((c) => use[c] > 1).length : 0]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]); for (let b = bad(); b.length; b = bad()) { const k = b[0][0]; for (const c of out[k].cells) use[c]--; out[k] = null; } return { routes: out, failed: out.filter((r) => !r).length, opened: last.opened, rounds: last.round }; }
export const measure = ({ W, H }, routes) => { let length = 0, vias = 0; for (const r of routes) for (const p of r?.paths ?? []) for (let i = 1; i < p.length; i++) Math.abs(p[i] - p[i - 1]) === W * H ? vias++ : length++; return { length, vias }; };
// Independent check: every step is legal, no cell is shared, and every net is one connected piece.
export function check({ W, H, blocked, nets }, routes) {
  const A = W * H, who = new Int32Array(2 * A).fill(-1), errors = [];
  routes.forEach((r, k) => { if (!r) return; const g = new Groups(2 * A); for (const p of nets[k]) g.join(p, p + A); for (const p of r.paths) p.forEach((c, i) => { if (blocked[c]) errors.push(`net ${k} crosses a blocked cell`); if (i) { const b = p[i - 1], d = Math.abs(c - b); if (!(d === A || d === W || (d === 1 && Math.floor(c / W) === Math.floor(b / W)))) errors.push(`net ${k} jumps`); g.join(c, b); } }); for (const p of nets[k]) if (g.find(p) !== g.find(nets[k][0])) errors.push(`net ${k} is not connected`); for (const c of r.cells) { if (who[c] >= 0 && who[c] !== k) errors.push(`nets ${who[c]} and ${k} touch`); who[c] = k; } });
  return errors;
}
