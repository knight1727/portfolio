import { CIRCUITS, parse } from '../src/circuit.js';
import { dictionary, generate } from '../src/atpg.js';
const $ = (s) => document.querySelector(s), NS = 'http://www.w3.org/2000/svg'; const el = (t, a = {}, x) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); if (x !== undefined) n.textContent = x; return n; };
let c, g, dict, nodes = []; CIRCUITS.forEach(([n], i) => $('#which').append(new Option(n, i)));
const place = (m) => (m.gate >= 0 ? c.inputs + m.gate : m.net), name = (n) => c.names[n];
function load(text) {
  c = parse(text); if (c.gates.length > 600) throw new Error('The browser tool accepts up to 600 gates'); g = generate(c); dict = dictionary(c, g.list, g.tests); const lost = g.count('redundant'), stop = g.count('aborted');
  const v = $('#verdict'); v.className = ''; v.textContent = `${g.tests.length} tests find ${lost + stop ? 'all detectable faults' : 'every fault'}`;
  if (stop) v.textContent = `${g.tests.length} tests find ${(g.count('found') / g.list.length * 100).toFixed(1)}% of the faults`;
  $('#sub').textContent = `${c.gates.length} gate${c.gates.length > 1 ? 's' : ''}, ${g.all} possible faults.${lost ? ` ${lost} fault${lost > 1 ? 's' : ''} can never change an output.` : ''}`; $('#found').textContent = 'Select a gate in the drawing.'; draw();
}
function draw() {
  const box = $('#draw'); nodes = []; if (c.gates.length > 130) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = 'This circuit is too large to draw. Use a random fault.'; box.replaceChildren(p); $('#found').textContent = ''; return; }
  const last = Math.max(...c.level), col = Array.from(c.level, (l, n) => (n >= c.inputs && c.isOut[n] && !c.users[n].length ? last : l)), cols = []; for (let n = 0; n < c.N; n++) (cols[col[n]] ??= []).push(n); for (let k = 0; k <= last; k++) cols[k] ??= []; const pos = new Float64Array(c.N); cols.forEach((l) => l.forEach((n, i) => { pos[n] = (i + 0.5) / l.length; }));
  for (let k = 0; k < 8; k++) { const by = (l, near) => { const key = new Map(l.map((n) => { const a = near(n); return [n, a.length ? a.reduce((s, x) => s + pos[x], 0) / a.length : pos[n]]; })); l.sort((a, b) => key.get(a) - key.get(b)); l.forEach((n, i) => { pos[n] = (i + 0.5) / l.length; }); }; cols.slice(1).forEach((l) => by(l, (n) => c.gates[n - c.inputs].in)); [...cols].reverse().slice(1).forEach((l) => by(l, (n) => c.users[n].map(([u]) => c.inputs + u))); }
  const rows = Math.max(...cols.map((l) => l.length)), small = c.gates.length > 60, w = small ? 40 : 52, h = small ? 20 : 26, gx = small ? 74 : 104, H = Math.max(180, rows * (h + (small ? 7 : 16)) + 10), W = 60 + cols.length * gx, at = (n) => [30 + col[n] * gx, 5 + pos[n] * (H - 10)];
  const s = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H }); for (let k = 0; k < c.gates.length; k++) { const [x, y] = at(c.inputs + k); c.gates[k].in.forEach((n, p, all) => { const [u, v] = at(n), yy = y + (p - (all.length - 1) / 2) * h * 0.4, x0 = u + (n < c.inputs ? 14 : w / 2), x1 = x - w / 2, m = Math.min(26, (x1 - x0) / 2); s.append(el('path', { class: 'wire', d: `M${x0} ${v}C${x0 + m} ${v} ${x1 - m} ${yy} ${x1} ${yy}` })); }); }
  for (let n = 0; n < c.N; n++) { const [x, y] = at(n); if (n < c.inputs) { nodes[n] = el('text', { class: 'pin', x, y: y + 4 }, name(n)); s.append(nodes[n]); continue; } const type = c.gates[n - c.inputs].type, q = el('g', { class: 'gate', tabindex: 0, role: 'button', 'aria-label': `${type} gate ${name(n)}` }); q.append(el('rect', { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 4 }), el('text', { x, y: y + 4 }, type === 'BUF' ? name(n) : type)); const go = () => broken({ net: n, gate: -1, pin: 0, v: +$('[name=v]:checked').value }); q.addEventListener('click', go); q.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); nodes[n] = q; s.append(q); } box.replaceChildren(s);
}
function broken(m) {
  for (const n of nodes) n?.classList.remove('broken', 'suspect'); const i = g.list.findIndex((f) => f.members.some((x) => x.net === m.net && x.gate === m.gate && x.pin === m.pin && x.v === m.v)), say = $('#found'), where = place(m); nodes[where]?.classList.add('broken');
  if (i < 0 || !dict[i]) { say.textContent = `${name(where)} stuck at ${m.v}: no input can show this fault.`; return; }
  const hit = new Set(); dict.forEach((d, k) => { if (d === dict[i]) g.list[k].members.forEach((x) => hit.add(place(x))); }); for (const n of hit) if (n !== where) nodes[n]?.classList.add('suspect');
  const tests = new Set(dict[i].split(' ').flatMap((t) => { const [b, , d] = t.split(':').map(Number); return Array.from({ length: 32 }, (_, k) => ((d >> k) & 1 ? b * 32 + k + 1 : 0)).filter(Boolean); })); const f = Math.min(...tests);
  say.textContent = `${name(where)} stuck at ${m.v}: test ${f} fails. ${hit.size === 1 ? 'The fault is found exactly.' : `${hit.size} suspects out of ${c.N} places.`}`;
}
const start = (text) => { try { load(text); } catch (e) { $('#verdict').className = 'bad'; $('#verdict').textContent = 'The file could not be read'; $('#sub').textContent = `${e.message}.`; $('#draw').replaceChildren(); $('#found').textContent = ''; c = null; } };
$('#which').addEventListener('change', () => start(CIRCUITS[$('#which').value][1])); $('#any').addEventListener('click', () => { if (!c) return; const f = g.list[Math.floor(Math.random() * g.list.length)]; broken(f.members[Math.floor(Math.random() * f.members.length)]); });
$('#file').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) start(f.size > 200000 ? '' : await f.text()); e.target.value = ''; }); $('#which').value = 1; start(CIRCUITS[1][1]);
