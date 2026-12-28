// Congestion control: each class decides how many packets may be on their way (w).
class Control { constructor() { this.w = 10; this.limit = Infinity; } ack() {} loss() {} timeout() { this.limit = Math.max(2, this.w / 2); this.w = 1; } }
export class Reno extends Control { ack() { this.w += this.w < this.limit ? 1 : 1 / this.w; } loss() { this.w = this.limit = Math.max(2, this.w / 2); } }
export class Cubic extends Control { // RFC 9438
  constructor() { super(); this.max = 0; this.start = -1; }
  ack(t, rtt) { if (this.w < this.limit) { this.w += 1; return; } if (this.start < 0) { this.start = t; this.origin = Math.max(this.max, this.w); this.k = Math.cbrt((this.origin - this.w) / 0.4); this.est = this.w; } const s = t - this.start, target = Math.min(1.5 * this.w, Math.max(this.w, this.origin + 0.4 * (s + rtt - this.k) ** 3)); this.est += (this.est < this.max ? 9 / 17 : 1) / this.w; this.w = Math.max(this.est, this.w + (target - this.w) / this.w); }
  loss() { this.max = this.w < this.max ? this.w * 0.85 : this.w; this.w = this.limit = Math.max(2, this.w * 0.7); this.start = -1; }
  timeout() { this.max = this.w; super.timeout(); this.start = -1; }
}
export class Delay extends Control { // Vegas idea: keep 2 to 4 packets waiting
  constructor() { super(); this.base = Infinity; this.next = 0; this.low = Infinity; }
  ack(t, rtt) { this.base = Math.min(this.base, rtt); this.low = Math.min(this.low, rtt); const slow = this.w < this.limit; if (slow) this.w += 0.5; if (t < this.next) return; const extra = this.w * (1 - this.base / this.low); if (slow) { if (extra > 2) { this.limit = this.w = Math.max(2, this.w - extra); } } else if (extra < 2) this.w += 1; else if (extra > 4) this.w = this.limit = Math.max(2, this.w - 1); this.low = Infinity; this.next = t + rtt; }
  loss() { this.w = this.limit = Math.max(2, this.w * 0.75); }
}
export const CONTROLS = { reno: Reno, cubic: Cubic, delay: Delay };
