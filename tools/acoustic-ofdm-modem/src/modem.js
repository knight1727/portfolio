// OFDM modem for the audio band. A packet is: chirp, training symbol, header symbol, data symbols.
import { correlate, fft, random } from './dsp.js';
import { TAIL, crc16, decode, encode, toBits, toBytes } from './code.js';
export const RATE = 48000, N = 1024, CP = 384, FIRST = 32, COUNT = 97, MAX_BYTES = 200;
const SYM = N + CP, CHIRP = 4096, GAP = 1024, EARLY = 96;                 // EARLY: start the FFT inside the guard time
const all = Array.from({ length: COUNT }, (_, k) => FIRST + k), isPilot = (k) => (k - FIRST) % 6 === 0;
export const DATA = all.filter((k) => !isPilot(k)), PILOTS = all.filter(isPilot), BITS = DATA.length * 2;
const rnd = random(2021), phase = new Float64Array(N); for (const k of all) phase[k] = Math.floor(rnd() * 4) * Math.PI / 2 + Math.PI / 4;
const chirp = Float64Array.from({ length: CHIRP }, (_, i) => { const t = i / RATE, T = CHIRP / RATE, f0 = 1200, f1 = 6500; return Math.sin(2 * Math.PI * (f0 * t + (f1 - f0) * t * t / (2 * T))) * Math.sin(Math.PI * i / CHIRP) ** 0.5; });
const chirpEnergy = chirp.reduce((a, b) => a + b * b, 0);
// A block interleaver spreads neighbouring code bits over time and frequency.
const interleave = (n) => { const step = [61, 67, 71, 73, 79].find((p) => n % p !== 0); return Uint32Array.from({ length: n }, (_, i) => (i * step) % n); };

function symbol(set, out, at) { // set(k) -> [re, im] of carrier k
  const re = new Float64Array(N), im = new Float64Array(N); for (const k of all) { const [a, b] = set(k); re[k] = a; im[k] = b; re[N - k] = a; im[N - k] = -b; }
  fft(re, im, true); for (let i = -CP; i < N; i++) out[at + CP + i] = re[(i + N) % N] / Math.sqrt(2 * COUNT); return at + SYM;
}
const training = (k) => [Math.cos(phase[k]), Math.sin(phase[k])];
const qpsk = (bits, at) => (k) => { if (isPilot(k)) return training(k); const j = at + 2 * DATA.indexOf(k); return [bits[j] ? -Math.SQRT1_2 : Math.SQRT1_2, bits[j + 1] ? -Math.SQRT1_2 : Math.SQRT1_2]; };
export const symbols = (len) => Math.ceil(((len + 2) * 8 + TAIL) * 2 / BITS);

export function send(text) {
  const bytes = new TextEncoder().encode(text); if (!bytes.length || bytes.length > MAX_BYTES) throw new RangeError(`Message must be 1 to ${MAX_BYTES} bytes`);
  const crc = crc16(bytes), S = symbols(bytes.length), out = new Float64Array(CHIRP + GAP + (2 + S) * SYM + 512), peak = 3.2;
  chirp.forEach((v, i) => { out[i] = v * peak * 0.8; }); let at = symbol(training, out, CHIRP + GAP);
  const head = encode(toBits([bytes.length, crc16([bytes.length]) & 255])), hb = Uint8Array.from({ length: BITS }, (_, i) => head[i % head.length]); at = symbol(qpsk(hb, 0), out, at);
  const code = encode(toBits([...bytes, crc >> 8, crc & 255])), total = S * BITS, map = interleave(total), bits = new Uint8Array(total); for (let i = 0; i < total; i++) bits[map[i]] = i < code.length ? code[i] : i & 1;
  for (let s = 0; s < S; s++) at = symbol(qpsk(bits, s * BITS), out, at);
  return Float32Array.from(out, (v) => Math.max(-1, Math.min(1, v / peak)));
}

export function find(x) { // strongest chirp and how clear it is (1 = perfect copy)
  if (x.length < CHIRP + 1) return null; const c = correlate(x, chirp); let at = 0, best = 0; for (let i = 0; i < c.length; i++) if (Math.abs(c[i]) > best) { best = Math.abs(c[i]); at = i; }
  let e = 0; for (let i = 0; i < CHIRP; i++) e += x[at + i] ** 2; return { at, score: best / Math.sqrt(e * chirpEnergy + 1e-30) };
}
// options.track: follow clock drift with the pilots. options.soft: use confidence in the decoder. options.coded is always true on air.
export function receive(x, { track = true, soft = true, found = null } = {}) {
  const f = found ?? find(x); if (!f || f.score < 0.08) return { ok: false, reason: 'No signal found' };
  let at = f.at + CHIRP + GAP; const re = new Float64Array(N), im = new Float64Array(N);
  const spectrum = () => { for (let i = 0; i < N; i++) { re[i] = x[at + CP - EARLY + i] ?? 0; im[i] = 0; } fft(re, im); at += SYM; };
  spectrum(); const hr = new Float64Array(N), hi = new Float64Array(N); for (const k of all) { const [c, s] = training(k); hr[k] = re[k] * c + im[k] * s; hi[k] = im[k] * c - re[k] * s; }
  // Noise from carriers beside the band.
  let noise = 0; for (let k = FIRST + COUNT + 4; k < FIRST + COUNT + 36; k++) noise += re[k] ** 2 + im[k] ** 2; noise = noise / 32 + 1e-12;
  let a = 0, b = 0; const mid = FIRST + (COUNT - 1) / 2, points = [];
  const read = (keep) => { spectrum();
    if (track) { let w = 0, wk = 0, wkk = 0, y = 0, yk = 0; for (const k of PILOTS) { const [c, s] = training(k), g = k - mid, t = a + b * g, er = hr[k] * c - hi[k] * s, ei = hr[k] * s + hi[k] * c, rr = er * Math.cos(t) - ei * Math.sin(t), ri = er * Math.sin(t) + ei * Math.cos(t), p = Math.atan2(im[k] * rr - re[k] * ri, re[k] * rr + im[k] * ri), q = er * er + ei * ei; w += q; wk += q * g; wkk += q * g * g; y += q * p; yk += q * p * g; } const det = w * wkk - wk * wk; a += (y * wkk - yk * wk) / det; b += (yk * w - y * wk) / det; }
    const llr = new Float64Array(BITS); DATA.forEach((k, j) => { const t = a + b * (k - mid), er = hr[k] * Math.cos(t) - hi[k] * Math.sin(t), ei = hr[k] * Math.sin(t) + hi[k] * Math.cos(t), r = re[k] * er + im[k] * ei, i = im[k] * er - re[k] * ei; llr[2 * j] = soft ? r / noise : Math.sign(r); llr[2 * j + 1] = soft ? i / noise : Math.sign(i); if (keep) { const g = er * er + ei * ei; points.push([r / g, i / g]); } });
    return llr; };
  const h = read(false), hl = (16 + TAIL) * 2, hs = new Float64Array(hl); h.forEach((v, i) => { hs[i % hl] += v; }); const [len, check] = toBytes(decode(hs));
  if ((crc16([len]) & 255) !== check || !len || len > MAX_BYTES) return { ok: false, reason: 'Header was damaged', score: f.score };
  const S = symbols(len); if (at + S * SYM > x.length + CP) return { ok: false, reason: 'incomplete', need: at + S * SYM, score: f.score };
  const total = S * BITS, map = interleave(total), got = new Float64Array(total); for (let s = 0; s < S; s++) got.set(read(true), s * BITS);
  const bits = Float64Array.from({ length: ((len + 2) * 8 + TAIL) * 2 }, (_, i) => got[map[i]]), bytes = toBytes(decode(bits)), body = bytes.subarray(0, len), ok = crc16(body) === (bytes[len] << 8 | bytes[len + 1]);
  // Compare with the re-encoded message to count raw channel errors.
  let raw = 0; if (ok) encode(toBits(bytes)).forEach((v, i) => { if ((bits[i] < 0 ? 1 : 0) !== v) raw++; });
  return { ok, reason: ok ? '' : 'Message was damaged', text: ok ? new TextDecoder().decode(body) : '', points, score: f.score, raw: raw / bits.length, drift: b / (2 * Math.PI) * N / (S + 1) / SYM * 1e6, end: at };
}
