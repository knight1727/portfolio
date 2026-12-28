// Places gateways, chooses the spreading factor of every sensor, and simulates all messages.
import { SENSITIVITY, SF, airtime, pathLoss } from './radio.js';
export function random(seed) { let s = seed; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
// Sensors stand in groups (villages, fields). The slow change of the signal is fixed for each path.
export function field({ size = 12000, sensors = 200, seed = 1, groups = 7 } = {}) { const r = random(seed), c = Array.from({ length: groups }, () => [(0.08 + 0.84 * r()) * size, (0.08 + 0.84 * r()) * size, (0.03 + 0.07 * r()) * size]), clip = (v) => Math.min(size * 0.98, Math.max(size * 0.02, v)); return { size, seed, sensors: Array.from({ length: sensors }, () => { if (r() < 0.25) return [clip(r() * size), clip(r() * size)]; const g = c[Math.floor(r() * groups)]; return [clip(g[0] + gauss(r) * g[2]), clip(g[1] + gauss(r) * g[2])]; }) }; }
function shade(seed, i, x, y) { const r = random((seed * 73856093) ^ (i * 19349663) ^ (Math.round(x / 50) * 83492791) ^ (Math.round(y / 50) * 6542989)); r(); return gauss(r) * 4; }
export const power = (f, i, [x, y], tx = 14) => tx - pathLoss(Math.hypot(f.sensors[i][0] - x, f.sensors[i][1] - y)) - shade(f.seed, i, x, y);
// Greedy placement: adds the place that connects most sensors, then moves each gateway while this helps.
export function place(f, count, { grid = 13, margin = 8 } = {}) {
  const sites = []; for (let a = 0; a < grid; a++) for (let b = 0; b < grid; b++) sites.push([(a + 0.5) / grid * f.size, (b + 0.5) / grid * f.size]); const P = sites.map((s) => f.sensors.map((_, i) => power(f, i, s))), value = (l) => { let v = 0; for (let i = 0; i < f.sensors.length; i++) { let b = -Infinity; for (const k of l) if (P[k][i] > b) b = P[k][i]; const m = b - margin; v += m >= SENSITIVITY[7] ? 1.2 : m >= SENSITIVITY[9] ? 1.1 : m >= SENSITIVITY[12] ? 1 : m >= SENSITIVITY[12] - margin ? 0.4 : 0; } return v; };
  const pick = []; for (let g = 0; g < count; g++) { let best = -1, bv = -1; sites.forEach((_, k) => { const v = value([...pick, k]); if (v > bv) { bv = v; best = k; } }); pick.push(best); } for (let moved = true, n = 0; moved && n < 10; n++) { moved = false; for (let g = 0; g < count; g++) { let bv = value(pick); sites.forEach((_, k) => { const t = [...pick]; t[g] = k; const v = value(t); if (v > bv + 1e-9) { bv = v; pick[g] = k; moved = true; } }); } } return pick.map((k) => sites[k]);
}
// Spreading factor: the fastest one with enough margin, or the slowest for everybody.
export function assign(f, gates, { rule = 'fast', margin = 8 } = {}) {
  return f.sensors.map((_, i) => { const p = Math.max(...gates.map((g) => power(f, i, g)), -999); return rule === 'slow' ? 12 : SF.find((s) => p - margin >= SENSITIVITY[s]) ?? 12; });
}
// Every message starts at a random time on a random channel. It is received when one gateway hears it,
// and no message with the same factor and channel overlaps it unless it is 6 dB stronger.
export function simulate(f, gates, sf, { bytes = 25, perDay = 24, channels = 8, hours = 24, seed = 1, fading = 3, always = false } = {}) {
  const r = random(seed), msgs = [], N = f.sensors.length, P = f.sensors.map((_, i) => gates.map((g) => power(f, i, g))), every = 86400 / perDay; for (let i = 0; i < N; i++) for (let t = -Math.log(1 - r()) * every; t < hours * 3600; t += -Math.log(1 - r()) * every) msgs.push({ i, t, end: t + airtime(sf[i], bytes), sf: sf[i], ch: Math.floor(r() * channels), p: P[i].map((v) => v + gauss(r) * fading), hit: false }); msgs.sort((a, b) => a.t - b.t);
  const lanes = new Map(); let ok = 0, weak = 0; const got = new Uint32Array(N), all = new Uint32Array(N); for (const m of msgs) { const k = m.sf * 100 + m.ch; if (!lanes.has(k)) lanes.set(k, []); lanes.get(k).push(m); }
  for (const l of lanes.values()) { let from = 0, longest = l.length ? l[0].end - l[0].t : 0; l.forEach((m, a) => { while (l[from].t + longest < m.t) from++; const others = []; for (let b = from; b < l.length && l[b].t < m.end; b++) if (b !== a && l[b].end > m.t) others.push(l[b]); let heard = false, good = false; for (let g = 0; g < gates.length; g++) { if (!always && m.p[g] < SENSITIVITY[m.sf]) continue; heard = true; if (others.every((o) => !always && m.p[g] - o.p[g] >= 6)) { good = true; break; } } all[m.i]++; if (good) { ok++; got[m.i]++; } else if (!heard) weak++; }); }
  return { sent: msgs.length, ok, share: ok / Math.max(1, msgs.length), weak: weak / Math.max(1, msgs.length), clash: (msgs.length - ok - weak) / Math.max(1, msgs.length), each: Array.from(got, (g, i) => (all[i] ? g / all[i] : 1)) };
}
