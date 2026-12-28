import { $, el } from './ui.js'; import { makeBoard, measure, negotiate, routeAll, routeOnce } from '../src/router.js';
const S = 14, W = 60, H = 44, A = W * H; let board, seed = 1004, job = 0;
const pos = (c) => [(c % A % W + 0.5) * S, (Math.floor(c % A / W) + 0.5) * S];
function draw(routes, use) {
  const s = el('svg', { viewBox: `0 0 ${W * S} ${H * S}`, role: 'img', 'aria-label': 'Drawing of the board' });
  for (let l = 0; l < 2; l++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (board.blocked[l * A + y * W + x] && !board.blocked[l * A + y * W + x - 1]) { let w = 1; while (board.blocked[l * A + y * W + x + w]) w++; s.append(el('rect', { class: 'wall', x: x * S, y: y * S, width: w * S, height: S })); }
  for (const layer of [1, 0]) for (const r of routes) for (const p of r?.paths ?? []) { let d = ''; p.forEach((c, i) => { if ((c >= A ? 1 : 0) !== layer) return; const same = i && (p[i - 1] >= A ? 1 : 0) === layer; d += `${same ? 'L' : 'M'}${pos(c).join(' ')}`; }); if (d) s.append(el('path', { class: `track ${layer ? 'bottom' : 'top'}`, d })); }
  routes.forEach((r, k) => { if (!r) for (const p of board.nets[k].slice(1)) { const [x1, y1] = pos(board.nets[k][0]), [x2, y2] = pos(p); s.append(el('line', { class: 'miss', x1, y1, x2, y2 })); } });
  for (const r of routes) for (const p of r?.paths ?? []) p.forEach((c, i) => { if (i && Math.abs(c - p[i - 1]) === A) { const [cx, cy] = pos(c); s.append(el('circle', { class: 'via', cx, cy, r: 4 })); } });
  for (const n of board.nets) for (const c of n) { const [cx, cy] = pos(c); s.append(el('circle', { class: 'pad', cx, cy, r: 5 })); }
  if (use) for (let c = 0; c < 2 * A; c++) if (use[c] > 1) { const [x, y] = pos(c); s.append(el('rect', { class: 'clash', x: x - S / 2, y: y - S / 2, width: S, height: S })); }
  $('#board').replaceChildren(s);
}
const say = (t, u, bad) => { $('#verdict').textContent = t; $('#verdict').className = bad ? 'bad' : ''; $('#sub').textContent = u; };
function finish(r, how) { draw(r.routes); const m = measure(board, r.routes), n = board.nets.length; say(r.failed ? `${r.failed} of ${n} connections have no track` : `All ${n} connections are routed`, `${how}. ${m.length} cells of track, ${m.vias} vias.`, r.failed); }
async function run() { const id = ++job; if (matchMedia('(prefers-reduced-motion: reduce)').matches) return finish(routeAll(board), 'Negotiated'); for (const step of negotiate(board)) { draw(step.routes, step.use); say(step.clash ? `${step.clash} conflicts left` : 'No conflicts left', `Round ${step.round}`, step.clash); await new Promise((r) => setTimeout(r, 220)); if (id !== job) return; if (!step.clash) break; } finish(routeAll(board), 'Negotiated'); }
function once() { job++; finish(routeOnce(board), 'One by one'); }
function fresh() { board = makeBoard(W, H, +$('#size').value, seed); run(); }
$('#go').addEventListener('click', run); $('#once').addEventListener('click', once); $('#new').addEventListener('click', () => { seed++; fresh(); }); $('#size').addEventListener('change', fresh); fresh();
