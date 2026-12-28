// DC circuits made of resistors and one voltage source, solved by node analysis.
// Node 0 is ground and node 1 is the supply. at: position of each node in the drawing.
export const CIRCUITS = [
  { name: 'Bridge', supply: 10, at: [[2, 4], [2, 0], [0.6, 2], [3.4, 2]], r: [[1, 2, 1000], [1, 3, 2200], [2, 0, 1500], [3, 0, 3300], [2, 3, 4700]] },
  { name: 'Ladder', supply: 12, at: [[4, 3], [0, 0], [2, 0], [4, 0], [6, 0], [8, 0]], ground: [[2, 3], [4, 3], [6, 3], [8, 3]], r: [[1, 2, 1000], [2, 3, 1000], [3, 4, 1000], [4, 5, 1000], [2, 0, 4700], [3, 0, 4700], [4, 0, 4700], [5, 0, 4700]] },
  { name: 'R-2R converter', supply: 5, at: [[4, 4], [4, 0], [1, 2], [3, 2], [5, 2], [7, 2]], ground: [[1, 4], [3, 4], [5, 4], [7, 4]], r: [[2, 3, 10000], [3, 4, 10000], [4, 5, 10000], [1, 2, 20000], [1, 3, 20000], [1, 5, 20000], [4, 0, 20000], [2, 0, 20000]] },
  { name: 'Resistor grid', supply: 9, at: [[8, 4], [0, 0], [2.67, 0], [5.33, 0], [8, 0], [0, 2], [2.67, 2], [5.33, 2], [8, 2], [0, 4], [2.67, 4], [5.33, 4]], r: [[1, 2, 1000], [2, 3, 2200], [3, 4, 1000], [1, 5, 1500], [2, 6, 1000], [3, 7, 3300], [4, 8, 1000], [5, 6, 2200], [6, 7, 1000], [7, 8, 1500], [5, 9, 1000], [6, 10, 4700], [7, 11, 1000], [8, 0, 2200], [9, 10, 1000], [10, 11, 1000], [11, 0, 1500]] }];
export const OPEN = 1e9, SHORT = 0.01; // ohms
// Returns all node voltages. values: resistances in ohms.
export function solve(c, values) {
  const n = c.at.length - 2, G = Array.from({ length: n }, () => new Float64Array(n + 1));
  c.r.forEach(([a, b], k) => { const g = 1 / values[k]; for (const [p, q] of [[a, b], [b, a]]) if (p > 1) { G[p - 2][p - 2] += g; if (q > 1) G[p - 2][q - 2] -= g; else if (q === 1) G[p - 2][n] += g * c.supply; } });
  for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(G[j][i]) > Math.abs(G[p][i])) p = j; [G[i], G[p]] = [G[p], G[i]]; for (let j = 0; j < n; j++) if (j !== i) { const f = G[j][i] / G[i][i]; if (f) for (let k = i; k <= n; k++) G[j][k] -= f * G[i][k]; } }
  return [0, c.supply, ...G.map((r, i) => r[n] / r[i])];
}
