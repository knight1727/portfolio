// Four classic circuits with their specifications. "level" lists the tolerances that can be bought, cheapest first.
import { ac, dc, size } from './simulator.js';
const R = [0.05, 0.01, 0.001], C = [0.2, 0.1, 0.05, 0.02], REF = [0.02, 0.005, 0.001], NPN = { is: 1e-14, va: 80 }, AMP = { gain: 2e5, pole: 5 };
export const DESIGNS = {
  amplifier: { name: 'Transistor amplifier', main: 0, parts: { R1: [47e3, R], R2: [10e3, R], RC: [4700, R], RE1: [160, R], RE2: [1000, R], C1: [10e-6, C], C2: [10e-6, C], CE: [100e-6, C] }, beta: [100, 300],
    specs: [{ name: 'Gain', unit: '', lo: 22, hi: 26, digits: 1 }, { name: 'Collector voltage', unit: 'V', lo: 5.5, hi: 7.5, digits: 2 }],
    test(v, e) { const p = [{ t: 'V', a: 1, b: 0, v: 12 }, { t: 'V', a: 2, b: 0, v: 0, ac: 1 }, { t: 'C', a: 2, b: 3, v: v.C1 }, { t: 'R', a: 1, b: 3, v: v.R1 }, { t: 'R', a: 3, b: 0, v: v.R2 }, { t: 'R', a: 1, b: 4, v: v.RC }, { t: 'Q', c: 4, b: 3, e: 5, beta: e.beta, ...NPN, is: NPN.is * 2 ** ((e.celsius - 25) / 5.5) }, { t: 'R', a: 5, b: 6, v: v.RE1 }, { t: 'R', a: 6, b: 0, v: v.RE2 }, { t: 'C', a: 6, b: 0, v: v.CE }, { t: 'C', a: 4, b: 7, v: v.C2 }, { t: 'R', a: 7, b: 0, v: 47e3 }], op = dc(p, e); return [size(ac(p, op, 1000, 7, e)), op.v(4)]; } },
  filter: { name: 'Low-pass filter, 1 kHz', main: 0, parts: { R1: [10.7e3, R], R2: [10.7e3, R], C1: [22e-9, C], C2: [10e-9, C] },
    specs: [{ name: 'Cut-off frequency', unit: 'Hz', lo: 950, hi: 1100, digits: 0 }, { name: 'Response at 500 Hz', unit: 'dB', lo: -0.5, hi: 0.5, digits: 2 }],
    test(v, e) { const p = [{ t: 'V', a: 1, b: 0, v: 0, ac: 1 }, { t: 'R', a: 1, b: 2, v: v.R1 }, { t: 'R', a: 2, b: 3, v: v.R2 }, { t: 'C', a: 2, b: 4, v: v.C1 }, { t: 'C', a: 3, b: 0, v: v.C2 }, { t: 'E', a: 4, b: 0, p: 3, m: 4, ...AMP }], op = dc(p, e), at = (f) => size(ac(p, op, f, 4)); let lo = 300, hi = 4000; for (let k = 0; k < 16; k++) { const m = Math.sqrt(lo * hi); if (at(m) > Math.SQRT1_2) lo = m; else hi = m; } return [Math.sqrt(lo * hi), 20 * Math.log10(at(500))]; } },
  difference: { name: 'Difference amplifier', main: 1, parts: { R1: [10e3, R], R2: [100e3, R], R3: [10e3, R], R4: [100e3, R] },
    specs: [{ name: 'Gain', unit: '', lo: 9.8, hi: 10.2, digits: 2 }, { name: 'Common-mode rejection', unit: 'dB', lo: 60, hi: Infinity, digits: 0 }],
    test(v, e) { const net = (p, m) => [{ t: 'V', a: 1, b: 0, v: 0, ac: m }, { t: 'V', a: 2, b: 0, v: 0, ac: p }, { t: 'R', a: 1, b: 3, v: v.R1 }, { t: 'R', a: 3, b: 5, v: v.R2 }, { t: 'R', a: 2, b: 4, v: v.R3 }, { t: 'R', a: 4, b: 0, v: v.R4 }, { t: 'E', a: 5, b: 0, p: 4, m: 3, ...AMP }], q = net(0.5, -0.5), op = dc(q, e), d = size(ac(q, op, 50, 5)), c = size(ac(net(1, 1), op, 50, 5)); return [d, 20 * Math.log10(d / Math.max(c, d * 1e-6))]; } },
  supply: { name: '5 V supply', main: 0, parts: { REF: [2.5, REF], R1: [10e3, R], R2: [10e3, R], RB: [470, R] }, beta: [60, 250],
    specs: [{ name: 'Output voltage', unit: 'V', lo: 4.9, hi: 5.1, digits: 3 }],
    test(v, e) { const p = [{ t: 'V', a: 1, b: 0, v: 9 }, { t: 'V', a: 2, b: 0, v: v.REF }, { t: 'E', a: 3, b: 0, p: 2, m: 5, ...AMP }, { t: 'R', a: 3, b: 6, v: v.RB }, { t: 'Q', c: 1, b: 6, e: 4, beta: e.beta, ...NPN }, { t: 'R', a: 4, b: 5, v: v.R1 }, { t: 'R', a: 5, b: 0, v: v.R2 }, { t: 'R', a: 4, b: 0, v: 50 }], op = dc(p, e); return [op.v(4)]; } },
};
