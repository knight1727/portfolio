// Binary heap of [key, value] pairs stored in two typed arrays. push and pop take O(log n).
export class Heap {
  constructor(size = 1024) { this.key = new Float64Array(size); this.val = new Int32Array(size); this.n = 0; }
  push(k, v) {
    if (this.n === this.key.length) { const a = new Float64Array(this.n * 2), b = new Int32Array(this.n * 2); a.set(this.key); b.set(this.val); this.key = a; this.val = b; }
    let i = this.n++; while (i) { const p = (i - 1) >> 1; if (this.key[p] <= k) break; this.key[i] = this.key[p]; this.val[i] = this.val[p]; i = p; } this.key[i] = k; this.val[i] = v;
  }
  pop() {
    const out = this.val[0], k = this.key[--this.n], v = this.val[this.n]; let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= this.n) break; if (c + 1 < this.n && this.key[c + 1] < this.key[c]) c++; if (this.key[c] >= k) break; this.key[i] = this.key[c]; this.val[i] = this.val[c]; i = c; }
    this.key[i] = k; this.val[i] = v; return out;
  }
}
// Same interface, but the smallest entry is searched for every time. Used only for comparison.
export class PlainList { constructor() { this.a = []; } get n() { return this.a.length; } set n(v) { this.a.length = v; } push(k, v) { this.a.push([k, v]); } pop() { let b = 0; for (let i = 1; i < this.a.length; i++) if (this.a[i][0] < this.a[b][0]) b = i; const v = this.a[b][1]; this.a[b] = this.a.at(-1); this.a.pop(); return v; } }
// Union-find: tells whether the pads of a net are connected.
export class Groups { constructor(n) { this.p = Int32Array.from({ length: n }, (_, i) => i); } find(i) { while (this.p[i] !== i) { this.p[i] = this.p[this.p[i]]; i = this.p[i]; } return i; } join(a, b) { this.p[this.find(a)] = this.find(b); } }
