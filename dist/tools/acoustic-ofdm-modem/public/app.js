import { MAX_BYTES, RATE, find, receive, send } from '../src/modem.js';
import { room } from '../src/room.js';
const $ = (s) => document.querySelector(s), NS = 'http://www.w3.org/2000/svg';
const el = (t, a) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); return n; };
let audio, mic, timer; const context = () => (audio ??= new AudioContext({ sampleRate: RATE }));
function signal() { const n = new TextEncoder().encode($('#msg').value).length; $('#play').disabled = !n || n > MAX_BYTES; $('#sent').textContent = !n ? 'Write a message first.' : n > MAX_BYTES ? 'The message is too long. Shorten it a little.' : ''; return $('#play').disabled ? null : send($('#msg').value); }
$('#play').addEventListener('click', async () => {
  const x = signal(); if (!x) return; const c = context(); await c.resume(); const b = c.createBuffer(1, x.length, RATE); b.copyToChannel(x, 0); const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination);
  $('#play').disabled = true; $('#sent').textContent = 'Playing'; s.onended = () => { $('#play').disabled = false; $('#sent').textContent = 'Sent'; }; s.start(c.currentTime + 0.1);
});
function stop(note = '') { mic?.stream.getTracks().forEach((t) => t.stop()); mic?.node.disconnect(); clearInterval(mic?.timer); mic = null; $('#listen').textContent = 'Listen with microphone'; $('#state').textContent = note; }
$('#listen').addEventListener('click', async () => {
  if (mic) { stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }), c = context(); await c.resume(); await c.audioWorklet.addModule('./recorder.js');
    const node = new AudioWorkletNode(c, 'recorder'), buf = new Float32Array(RATE * 4); let n = 0; c.createMediaStreamSource(stream).connect(node);
    node.port.onmessage = ({ data }) => { if (n + data.length > buf.length) { buf.copyWithin(0, RATE * 2, n); n -= RATE * 2; } buf.set(data, n); n += data.length; };
    const look = () => { const x = buf.subarray(0, n), f = find(x); if (!f || f.score < 0.12 || n < f.at + 9000) return; const g = receive(x); if (g.reason === 'incomplete') return;
      if (g.ok) { $('#heard').textContent = g.text; $('#state').textContent = 'Message received. Still listening.'; } else $('#state').textContent = 'A message was heard but damaged. Move closer and send it again.'; const cut = Math.min(n, g.ok ? g.end : f.at + 9000); buf.copyWithin(0, cut, n); n -= cut; };
    mic = { stream, node, timer: setInterval(look, 250) }; $('#listen').textContent = 'Stop listening'; $('#state').textContent = 'Listening';
  } catch { stop('The microphone is not available. Allow it in the browser and try again.'); }
});
function test() {
  $('#noiseO').textContent = `${$('#noise').value} dB`; $('#echoO').textContent = `${$('#echo').value}%`; const x = signal(), v = $('#verdict'); if (!x) { v.textContent = ''; $('#sub').textContent = ''; $('#points').replaceChildren(); return; }
  const g = receive(room(x, { snr: +$('#noise').value, echo: $('#echo').value / 100, ppm: 60, seed: 4 })); v.className = g.ok ? 'good' : 'bad'; v.textContent = g.ok ? 'Message received' : 'Message lost';
  $('#sub').textContent = g.ok ? `${(g.raw * 100).toFixed(1)}% of the bits were wrong and all were corrected.` : 'Too many errors to correct.';
  const s = el('svg', { viewBox: '-2 -2 4 4', role: 'img', 'aria-label': 'Received symbols around four target points' }); s.append(el('line', { class: 'axis', x1: -2, x2: 2, y1: 0, y2: 0, 'stroke-width': 0.02 }), el('line', { class: 'axis', y1: -2, y2: 2, x1: 0, x2: 0, 'stroke-width': 0.02 }));
  for (const [a, b] of (g.points ?? []).slice(0, 700)) if (Math.abs(a) < 2 && Math.abs(b) < 2) s.append(el('circle', { class: 'dot', cx: a, cy: -b, r: 0.035 })); for (const a of [-1, 1]) for (const b of [-1, 1]) s.append(el('circle', { class: 'aim', cx: a * Math.SQRT1_2, cy: b * Math.SQRT1_2, r: 0.12, style: 'stroke-width:.03' })); $('#points').replaceChildren(s);
}
for (const id of ['msg', 'noise', 'echo']) $('#' + id).addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(test, 60); }); test();
