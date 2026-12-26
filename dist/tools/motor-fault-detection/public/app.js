import { FAULTS, FAULT_NAMES, N } from '../src/motor.js';
const $ = (s) => document.querySelector(s), NS = 'http://www.w3.org/2000/svg';
const el = (t, a = {}, x) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); if (x !== undefined) n.textContent = x; return n; };
const h = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x !== undefined) n.textContent = x; return n; };
for (const f of FAULTS) { const l = h('label'), r = h('input'); r.type = 'radio'; r.name = 'fault'; r.value = f; r.checked = f === 'bar'; l.append(r, h('span', '', FAULT_NAMES[f])); $('#faults').append(l); }
let id = 0, seed = 11, last, timer;
const worker = new Worker('./worker.js', { type: 'module' });
const measure = () => {
  const fault = $('[name=fault]:checked').value; $('#size').disabled = fault === 'healthy';
  $('#sizeOut').textContent = fault === 'healthy' ? 'None' : `${$('#size').value}%`; $('#loadOut').textContent = `${$('#load').value}%`;
  clearTimeout(timer); timer = setTimeout(() => worker.postMessage({ id: ++id, seed, options: { fault, severity: $('#size').value / 100, load: $('#load').value / 100, motor: $('#motor').value } }), 80);
};
worker.onmessage = ({ data }) => { if (data.ready) measure(); else if (data.id === id) { last = data; draw(); } };
worker.onerror = () => { $('#verdict').textContent = 'The measurement could not be started. Reload the page.'; };
function draw() {
  if (!last) return;
  const { probs, pick, db, df, markers } = last, v = $('#verdict');
  v.className = pick ? 'bad' : ''; v.textContent = pick ? `${FAULT_NAMES[FAULTS[pick]]} suspected` : 'No fault found';
  $('#probs').replaceChildren(...FAULTS.map((f, i) => { const d = h('div', `prob${i === pick ? ' on' : ''}`), t = h('div', 'track'), b = h('i'); b.style.width = `${probs[i] * 100}%`; t.append(b); d.append(h('span', '', FAULT_NAMES[f]), t, h('b', '', `${Math.round(probs[i] * 100)}%`)); return d; }));
  const box = $('#plot'), W = Math.max(280, box.clientWidth), H = 330, L = 40, R = 10, T = 44, B = 40, lo = -110, px = (f) => L + (f / 150) * (W - L - R), py = (d) => T + (-Math.max(lo, Math.min(0, d)) / -lo) * (H - T - B);
  const root = el('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': 'Current spectrum from 0 to 150 hertz with the fault frequencies marked' });
  for (let d = 0; d >= lo; d -= 20) root.append(el('line', { class: 'grid', x1: L, x2: W - R, y1: py(d), y2: py(d) }), el('text', { x: L - 6, y: py(d) + 4, 'text-anchor': 'end' }, d));
  for (const f of [0, 25, 50, 75, 100, 125, 150]) root.append(el('text', { x: px(f), y: H - 20, 'text-anchor': 'middle' }, f));
  root.append(el('text', { x: 0, y: 12 }, 'Level (dB)'), el('text', { x: (L + W) / 2, y: H - 2, 'text-anchor': 'middle' }, 'Frequency (Hz)'));
  const short = { bar: 'Bar', imbalance: 'Imbalance', bearing: 'Bearing' };
  for (const k of ['bar', 'imbalance', 'bearing']) { const on = FAULTS[pick] === k ? ' on' : ''; markers[k].forEach((f, i) => { root.append(el('line', { class: `mark${on}`, x1: px(f), x2: px(f), y1: T, y2: H - B })); if (k !== 'bar' || i) root.append(el('text', { class: on, x: px(f) + (k === 'bar' ? (W < 520 ? 10 : -6) : 0), y: k === 'imbalance' && W < 520 ? 24 : 38, 'text-anchor': 'middle' }, short[k])); }); }
  const cols = Math.floor((W - L - R) * 1.5), pts = []; // highest level in each screen column, so narrow peaks stay visible
  for (let c = 0; c < cols; c++) { let m = -200; for (let i = Math.floor((c / cols) * 150 / df); i <= ((c + 1) / cols) * 150 / df; i++) m = Math.max(m, db[i]); pts.push(`${c ? 'L' : 'M'}${px(((c + 0.5) / cols) * 150).toFixed(1)} ${py(m).toFixed(1)}`); }
  root.append(el('path', { class: 'trace', d: pts.join('') })); box.replaceChildren(root);
}
for (const s of ['#size', '#load', '#motor']) $(s).addEventListener('input', measure);
$('#faults').addEventListener('change', measure);
$('#again').addEventListener('click', () => { seed++; measure(); });
$('#file').addEventListener('change', async (e) => {
  const file = e.target.files[0]; if (!file) return;
  const values = file.size > 2e7 ? [] : (await file.text()).trim().split(/[\s,;]+/).map(Number), rpm = +$('#rpm').value, v = $('#verdict');
  const problem = values.length < N ? `The file needs at least ${N} values.` : values.some((x) => !Number.isFinite(x)) ? 'The file must contain numbers only.' : !(rpm >= 1000 && rpm <= 1500) ? 'Enter a speed between 1000 and 1500 rpm.' : null;
  if (problem) { v.className = 'bad'; v.textContent = problem; return; }
  worker.postMessage({ id: ++id, current: Float32Array.from(values), rpm });
});
new ResizeObserver(draw).observe($('main'));
