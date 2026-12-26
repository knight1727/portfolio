import { DESIGNS } from '../src/designs.js';
import { boards, build, cheapest, names } from '../src/tolerance.js';
import { drawing } from '../src/draw.js';
const $ = (s) => document.querySelector(s), NS = 'http://www.w3.org/2000/svg', el = (t, a = {}, x) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); if (x !== undefined) n.textContent = x; return n; };
const COUNT = 1000; let key, d, level, list, res, id = 0; for (const k in DESIGNS) $('#which').append(new Option(DESIGNS[k].name, k));
function open(k) {
  key = k; d = DESIGNS[k]; level = cheapest(d); list = boards(d, COUNT, 5); id++; $('#plan').disabled = false; $('#plan').textContent = 'Suggest parts';
  const g = drawing(k, d), s = new DOMParser().parseFromString(`<svg xmlns="${NS}" viewBox="0 0 ${g.width} ${g.height}" role="img" aria-label="Circuit diagram: ${d.name}">${g.body}</svg>`, 'image/svg+xml').documentElement; $('#draw').replaceChildren(s);
  $('#list').replaceChildren(...names(d).map((n) => { const r = document.createElement('div'), l = document.createElement('label'), q = document.createElement('select'); r.className = 'row'; r.dataset.row = n; l.htmlFor = `t-${n}`; l.textContent = n === 'REF' ? 'Reference' : n; q.id = `t-${n}`; d.parts[n][1].forEach((t, i) => q.append(new Option(`± ${+(t * 100).toFixed(1)}%`, i))); q.addEventListener('change', () => { level[n] = +q.value; update(); }); r.append(l, q); return r; })); update();
}
function update(note) {
  res = build(d, level, list); const tight = names(d).filter((n) => level[n]); for (const n of names(d)) { $(`#t-${n}`).value = level[n]; $(`[data-row="${n}"]`).classList.toggle('tight', !!level[n]); $(`[data-part="${n}"]`).classList.toggle('tight', !!level[n]); }
  const good = Math.round(res.good * COUNT); $('#verdict').textContent = `${good} of ${COUNT} boards pass`; $('#sub').textContent = note ?? (tight.length ? `${tight.length} of ${names(d).length} parts are better than the cheapest grade.` : 'All parts are the cheapest grade.'); chart();
}
function chart() {
  if (!res) return; const s = d.specs[d.main], box = $('#chart'), W = Math.max(260, box.clientWidth), H = 220, l = 6, r = 6, t = 22, b = 40, fin = Number.isFinite(s.hi), lo = fin ? s.lo - (s.hi - s.lo) : 30, hi = fin ? s.hi + (s.hi - s.lo) : 100, n = Math.min(60, Math.floor(W / 11)), h = Array.from({ length: n }, () => 0); for (const m of res.results) h[Math.max(0, Math.min(n - 1, Math.floor((m[d.main] - lo) / (hi - lo) * n)))]++;
  $('#histT').textContent = `${s.name}${s.unit ? ` (${s.unit})` : ''}`; const top = Math.max(...h), px = (x) => l + (x - lo) / (hi - lo) * (W - l - r), py = (c) => t + (1 - c / top) * (H - t - b), g = el('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': `${s.name} of ${COUNT} boards` }), bw = (W - l - r) / n;
  h.forEach((c, i) => { const mid = lo + (i + 0.5) / n * (hi - lo); if (c) g.append(el('rect', { class: mid >= s.lo && mid <= s.hi ? 'ok' : 'no', x: l + i * bw + 1, y: Math.min(H - b - 2, py(c)), width: Math.max(1, bw - 2), height: Math.max(2, H - b - py(c)) })); }); g.append(el('line', { class: 'axis', x1: l, x2: W - r, y1: H - b, y2: H - b }));
  for (const v of fin ? [s.lo, s.hi] : [s.lo]) g.append(el('line', { class: 'lim', x1: px(v), x2: px(v), y1: t - 6, y2: H - b }), el('text', { x: px(v), y: H - b + 18, 'text-anchor': 'middle' }, v)); g.append(el('text', { x: (px(s.lo) + px(fin ? s.hi : hi)) / 2, y: 12, 'text-anchor': 'middle' }, 'Allowed')); box.replaceChildren(g);
}
const worker = new Worker('./worker.js', { type: 'module' }); worker.onmessage = ({ data }) => { if (data.id !== id) return; $('#plan').disabled = false; $('#plan').textContent = 'Suggest parts'; level = data.level; const n = names(d).filter((k) => level[k]).length; update(`Only ${n} of ${names(d).length} parts must be better than the cheapest grade.`); if (n === names(d).length) $('#sub').textContent = 'Every part must be better than the cheapest grade.'; };
$('#plan').addEventListener('click', () => { $('#plan').disabled = true; $('#plan').textContent = 'Calculating'; worker.postMessage({ id, key }); }); $('#low').addEventListener('click', () => { level = cheapest(d); update(); }); $('#which').addEventListener('change', () => open($('#which').value)); new ResizeObserver(chart).observe($('main')); open('amplifier');
