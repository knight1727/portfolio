// Squirrel-cage induction motor in the stationary alpha-beta frame, solved with RK4.
// A broken bar is modelled as extra rotor resistance along one axis that turns with the rotor.
// Imbalance and bearing damage act through the load torque. The current sidebands follow from the equations.
export const MOTORS = {
  A: { name: '4 kW', kw: 4, rs: 1.405, rr: 1.395, ll: 0.005839, lm: 0.1722, j: 0.0131, torque: 26.7 },
  B: { name: '7.5 kW', kw: 7.5, rs: 0.7384, rr: 0.7402, ll: 0.003045, lm: 0.1241, j: 0.0343, torque: 49.7 },
};
export const POLE_PAIRS = 2, BPFO = 3.585; // outer-race passes per turn of a 6205 bearing
export const FS = 1600, N = 16384; // 10.24 s record
export const FAULTS = ['healthy', 'bar', 'imbalance', 'bearing'];
export const FAULT_NAMES = { healthy: 'Healthy', bar: 'Broken rotor bar', imbalance: 'Load imbalance', bearing: 'Bearing fault' };

export function rng(seed) {
  let a = seed >>> 0;
  const u = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  u.range = (lo, hi) => lo + (hi - lo) * u();
  u.normal = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
  return u;
}

// One motor on one day: parameter spread, supply quality and the small defects every healthy machine has.
export function scenario(r, { motor = 'A', fault = 'healthy', severity = r(), load = r.range(0.15, 1) } = {}) {
  const grow = (lo, hi) => lo * (hi / lo) ** severity; // small faults are as common as large ones
  const m = MOTORS[motor], vary = (v, k) => v * r.range(1 - k, 1 + k);
  return {
    motor, fault, severity, load,
    rs: vary(m.rs, 0.1), rr: vary(m.rr, 0.1), ll: vary(m.ll, 0.1), lm: vary(m.lm, 0.05), j: m.j * r.range(2, 5), torque: m.torque * load,
    volts: 326.6 * r.range(0.96, 1.04), hz: r.range(49.8, 50.2), unbalance: r.range(0, 0.02), h5: r.range(0, 0.02), h7: r.range(0, 0.015),
    bar: fault === 'bar' ? grow(0.015, 0.3) : r.range(0, 0.015),
    imbalance: fault === 'imbalance' ? grow(0.012, 0.15) : r.range(0, 0.012),
    bearing: fault === 'bearing' ? grow(0.004, 0.15) : r.range(0, 0.004),
    wander: r.range(0, 0.01), noise: r.range(0.001, 0.01), pulse: r() < 0.3 ? r.range(0, 0.04) : 0, pulseHz: r.range(1, 6), seed: Math.floor(r() * 2 ** 31),
  };
}

export function simulate(c) {
  const SUB = 4, dt = 1 / (FS * SUB), settle = Math.round(1.6 / dt), total = settle + N * SUB;
  const ls = c.ll + c.lm, lr = ls, det = ls * lr - c.lm ** 2, w0 = 2 * Math.PI * c.hz, r = rng(c.seed);
  const out = new Float32Array(N), y = new Float64Array(6), k = [0, 1, 2, 3].map(() => new Float64Array(6)), tmp = new Float64Array(6);
  let slow = 0, turns = 0, drift = 0;
  y[4] = (w0 / POLE_PAIRS) * 0.97; // start near speed, then settle
  const f = (t, s, d) => {
    const [as, bs, ar, br, wm, th] = s;
    const ias = (lr * as - c.lm * ar) / det, ibs = (lr * bs - c.lm * br) / det, iar = (ls * ar - c.lm * as) / det, ibr = (ls * br - c.lm * bs) / det;
    const a = w0 * t, ramp = Math.min(1, t / 0.2);
    const va = c.volts * ramp * ((1 + c.unbalance) * Math.cos(a) + c.h5 * Math.cos(5 * a) + c.h7 * Math.cos(7 * a));
    const vb = c.volts * ramp * ((1 - c.unbalance) * Math.sin(a) - c.h5 * Math.sin(5 * a) + c.h7 * Math.sin(7 * a));
    const e = POLE_PAIRS * th, cs = Math.cos(e), sn = Math.sin(e), along = iar * cs + ibr * sn, extra = c.rr * c.bar * along;
    const we = POLE_PAIRS * wm;
    d[0] = va - c.rs * ias; d[1] = vb - c.rs * ibs;
    d[2] = -c.rr * iar - extra * cs - we * br; d[3] = -c.rr * ibr - extra * sn + we * ar;
    const te = 1.5 * POLE_PAIRS * (as * ibs - bs * ias);
    const phase = (th * BPFO + drift) / (2 * Math.PI), hit = Math.exp(-6 * (phase - Math.floor(phase))) * 6 - 1; // repeated impacts, zero mean
    d[4] = (te - c.torque * (ramp * (1 + slow) + c.pulse * Math.sin(2 * Math.PI * c.pulseHz * t) + c.imbalance * Math.sin(th) + c.bearing * hit)) / c.j;
    d[5] = wm;
  };
  for (let n = 0; n < total; n++) {
    const t = n * dt;
    slow += dt * (-2 * slow) + c.wander * Math.sqrt(4 * dt) * r.normal(); drift += 0.05 * Math.sqrt(dt) * r.normal();
    f(t, y, k[0]);
    for (let i = 0; i < 6; i++) tmp[i] = y[i] + (dt / 2) * k[0][i]; f(t + dt / 2, tmp, k[1]);
    for (let i = 0; i < 6; i++) tmp[i] = y[i] + (dt / 2) * k[1][i]; f(t + dt / 2, tmp, k[2]);
    for (let i = 0; i < 6; i++) tmp[i] = y[i] + dt * k[2][i]; f(t + dt, tmp, k[3]);
    for (let i = 0; i < 6; i++) y[i] += (dt / 6) * (k[0][i] + 2 * k[1][i] + 2 * k[2][i] + k[3][i]);
    if (n >= settle) { const m = n - settle; out[Math.floor(m / SUB)] += (lr * y[0] - c.lm * y[2]) / det / SUB; if (m === 0) turns = y[5]; }
  }
  const speed = (y[5] - turns) / (N / FS); // mean rad/s
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v));
  const lsb = (peak * 2.5) / 4096; // 12-bit converter
  for (let i = 0; i < N; i++) out[i] = Math.round((out[i] + c.noise * peak * r.normal()) / lsb) * lsb;
  return { current: out, rpm: ((speed * 60) / (2 * Math.PI)) * (1 + 0.0003 * r.normal()) }; // tachometer error
}
