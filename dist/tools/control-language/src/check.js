// Searches all reachable states for one that breaks a "never" rule, and returns the shortest way to it.
// Inputs are reduced to the values that matter: one below, on and above every constant they are compared with.
import { compile, interpret, machine } from './language.js';
export function inputValues(p) {
  const need = new Map(p.vars.filter((v) => v.role === 'input').map((v) => [v.slot, v.type === 'bool' ? [0, 1] : []])), other = new Set();
  const walk = (e) => { if (!e || e.k === 'const') return; if (e.k === 'var') { if (need.has(e.slot) && p.vars[e.slot].type === 'num') other.add(e.slot); return; } if (e.k === 'bin' && !['and', 'or', '+', '-', '*', '/'].includes(e.op)) { for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) if (a.k === 'var' && need.has(a.slot) && a.type === 'num' && b.k === 'const') { need.get(a.slot).push(b.v); return; } } walk(e.a); walk(e.b); };
  const st = (s) => { walk(s.e); walk(s.c); [...(s.body ?? []), ...(s.yes ?? []), ...(s.no ?? [])].forEach(st); }; p.rules.forEach(st); p.never.forEach((x) => walk(x.c));
  for (const [slot, l] of need) if (p.vars[slot].type === 'num') { const c = [...new Set(l)].sort((a, b) => a - b), v = c.length ? [c[0] - 1] : [0]; c.forEach((x, i) => { v.push(x, i < c.length - 1 ? (x + c[i + 1]) / 2 : x + 1); }); need.set(slot, v); } return { values: need, exact: !other.size };
}
export function check(text, { dt = 1, limit = 60000 } = {}) {
  const p = compile(text), { values, exact } = inputValues(p); if (!p.never.length) return { state: 'none' };
  const m = machine(p), holds = interpret(p).holds, slots = [...values.keys()], keep = p.vars.filter((v) => v.role !== 'input').map((v) => v.slot), sets = slots.reduce((a, s) => a.flatMap((x) => values.get(s).map((v) => [...x, v])), [[]]); if (sets.length > 4000) return { state: 'open', states: 0 };
  const key = () => keep.map((s) => m.mem[s]).join() + '|' + m.timers.join(), seen = new Map(), queue = [{ mem: m.mem.slice(), timers: m.timers.slice(), from: -1, input: null }]; seen.set(key(), 0);
  for (let q = 0; q < queue.length; q++) for (const input of sets) {
    m.mem.set(queue[q].mem); m.timers.set(queue[q].timers); slots.forEach((s, i) => { m.mem[s] = input[i]; }); m.scan(dt); const broken = p.never.find((x) => holds(x.c, m.mem));
    if (broken) { const path = [{ input, mem: m.mem.slice() }]; for (let k = q; queue[k].from >= 0; k = queue[k].from) path.unshift({ input: queue[k].input, mem: queue[k].mem }); return { state: 'broken', line: broken.line, states: queue.length, steps: path.map((s) => ({ in: Object.fromEntries(slots.map((x, i) => [p.vars[x].name, s.input[i]])), out: Object.fromEntries(keep.map((x) => [p.vars[x].name, s.mem[x]])) })) }; }
    const k = key(); if (!seen.has(k)) { if (queue.length >= limit) return { state: 'open', states: queue.length }; seen.set(k, queue.length); queue.push({ mem: m.mem.slice(), timers: m.timers.slice(), from: q, input }); } }
  return { state: exact ? 'proved' : 'open', states: queue.length };
}
