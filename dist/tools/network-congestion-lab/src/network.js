// Event-driven simulation of several senders that share one link. Packets carry 1500 bytes.
// Every transmission has its own number, so a resent packet is simply the next number.
import { CONTROLS } from './control.js'; import { CoDel, Fifo } from './queue.js';
class Events { constructor() { this.a = []; this.n = 0; } push(t, f, x) { const a = this.a, e = { t, i: this.n++, f, x }; let k = a.push(e) - 1; while (k) { const p = (k - 1) >> 1; if (a[p].t < t || (a[p].t === t && a[p].i < e.i)) break; a[k] = a[p]; k = p; } a[k] = e; }
  pop() { const a = this.a, top = a[0], e = a.pop(); if (!a.length) return top; const less = (x, y) => x.t < y.t || (x.t === y.t && x.i < y.i); let k = 0; for (;;) { let c = 2 * k + 1; if (c >= a.length) break; if (c + 1 < a.length && less(a[c + 1], a[c])) c++; if (!less(a[c], e)) break; a[k] = a[c]; k = c; } a[k] = e; return top; } }
export const PACKET = 12000; // bits
// o: { rate (bit/s), buffer (packets), queue: 'fifo' | 'codel', loss, seconds, flows: [{ kind, rtt, start }], step, seed }
export function simulate({ rate, buffer, queue = 'fifo', loss = 0, seconds, flows, step = 0.25, seed = 1, window = null }) {
  let s = seed; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const ev = new Events(), F = flows.map((f) => ({ ...f, c: new CONTROLS[f.kind](), out: new Map(), next: 0, recover: -1, srtt: f.rtt, last: 0, sent: 0, got: 0, lost: 0, row: 0, w: [], thr: [] })), gap = PACKET / rate; let busy = false, drops = 0; const waits = [], delay = []; let sum = 0, num = 0;
  const q = new (queue === 'codel' ? CoDel : Fifo)(buffer, () => { drops++; });
  const send = (f, t) => { const w = window ?? Math.max(1, Math.floor(f.c.w)); while (f.out.size < w) { const p = { f, n: f.next++, at: t }; f.out.set(p.n, t); f.sent++; if (loss && rnd() < loss) { drops++; continue; } q.put(p, t); if (!busy) serve(t); } };
  const serve = (t) => { const p = q.take(t); if (!p) { busy = false; return; } busy = true; const w = t - p.in; sum += w; num++; waits.push(t, w); ev.push(t + gap, done, p); };
  const done = (t, p) => { ev.push(t + p.f.rtt, ack, p); serve(t); };
  const ack = (t, p) => { const f = p.f; if (!f.out.delete(p.n)) return; f.got++; f.row++; f.last = t; const rtt = t - p.at; f.srtt += (rtt - f.srtt) / 8; let hit = false; for (const n of f.out.keys()) { if (n > p.n - 3) break; f.out.delete(n); f.lost++; if (n > f.recover) hit = true; } if (hit) { f.recover = f.next - 1; f.c.loss(t); } else if (p.n > f.recover) f.c.ack(t, rtt); send(f, t); };
  const watch = (t, f) => { const rto = Math.max(0.2, 2 * f.srtt); if (f.out.size && t - f.last > rto) { f.lost += f.out.size; f.out.clear(); f.recover = f.next - 1; f.c.timeout(t); f.last = t; send(f, t); } ev.push(t + 0.05, watch, f); };
  for (const f of F) ev.push(f.start ?? 0, (t) => { f.last = t; send(f, t); ev.push(t + 0.05, watch, f); }); const sample = (t) => { for (const f of F) { f.w.push([t, f.c.w]); f.thr.push([t, f.row * PACKET / step / 1e6]); f.row = 0; } delay.push([t, num ? sum / num * 1000 : 0]); sum = num = 0; ev.push(t + step, sample); }; ev.push(step, sample);
  let events = 0; while (ev.a.length && ev.a[0].t <= seconds) { const e = ev.pop(); e.f(e.t, e.x); events++; }
  const half = seconds / 3, w = []; for (let i = 0; i < waits.length; i += 2) if (waits[i] > half) w.push(waits[i + 1] * 1000); w.sort((a, b) => a - b); const at = (p) => w[Math.min(w.length - 1, Math.floor(p * w.length))] ?? 0, tail = (l) => { const x = l.filter((v) => v[0] > half); return x.reduce((a, v) => a + v[1], 0) / x.length; };
  const rates = F.map((f) => tail(f.thr)), tot = rates.reduce((a, b) => a + b, 0);
  return { rates, use: tot * 1e6 / rate, fair: tot * tot / (rates.length * rates.reduce((a, b) => a + b * b, 0)), wait: at(0.5), wait95: at(0.95), drops, sent: F.reduce((a, f) => a + f.sent, 0), flows: F, delay, events, waiting: q.length };
}
