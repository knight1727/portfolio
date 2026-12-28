// A disk in memory that can lose power. Only synced data is safe; the last writes may be cut at any byte.
export class MemoryDisk {
  constructor(files = {}) { this.safe = {}; this.files = {}; this.ops = []; for (const n in files) { this.safe[n] = files[n].slice(); this.files[n] = [files[n].slice()]; } }
  read(n) { const l = this.files[n] ?? []; if (l.length > 1) { const b = new Uint8Array(this.size(n)); let p = 0; for (const x of l) { b.set(x, p); p += x.length; } this.files[n] = [b]; } return this.files[n]?.[0] ?? new Uint8Array(0); }
  size(n) { return (this.files[n] ?? []).reduce((a, x) => a + x.length, 0); }
  append(n, b) { (this.files[n] ??= []).push(b.slice()); this.ops.push([n, b.slice()]); }
  truncate(n, size) { const b = this.read(n).slice(0, size); this.files[n] = [b]; this.ops.push([n, size]); }
  sync() { const s = {}; for (const n in this.files) s[n] = this.read(n); this.safe = s; this.ops = []; }
  close() {}
  get pending() { return this.ops.reduce((a, [, x]) => a + (typeof x === 'number' ? 1 : x.length), 0); }
  // The disk as it is after a power cut when only the first "bytes" of the unsynced writes arrived.
  cut(bytes) { const d = new MemoryDisk(this.safe); for (const [n, x] of this.ops) { if (bytes <= 0) break; if (typeof x === 'number') { d.files[n] = [d.read(n).slice(0, x)]; bytes--; } else { (d.files[n] ??= []).push(x.slice(0, bytes)); bytes -= x.length; } } d.sync(); return d; }
}
