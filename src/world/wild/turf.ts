import type { Lawn } from '../grass';
import { clamp, mix, noise2, rng, sstep } from '../../core/noise';
import { CLUMPS, type Clump } from './isle-set';
import { FRONT } from './regions';
import { triPath } from './khu';

/** Cỏ và hoa dại của hai miền xanh: Dao Trì, Kiến Mộc. `k`: dày; `f`: phần lá rừng; `c`: màu nhân vào cỏ; `n`: số khóm hoa cỏ; `tint`: màu lá của khóm. */
const TURF = {
  tri: { k: 0.95, f: 0.05, c: [1.06, 1.12, 0.86], n: 17000, herbs: { grass: 1, violet: 0.35, lily1: 0.3, cosmos: 0.35, daisy: 0.4, lily0: 0.25 }, tint: [0.95, 0.98, 0.9] },
  moc: { k: 0.70, f: 0.45, c: [0.84, 1.04, 0.74], n: 24000, herbs: { fern: 1.4, grass: 0.8, violet: 0.25, lily1: 0.12 }, tint: [0.86, 1.02, 0.8] },
} as const;
export const grassy = (id: string): id is keyof typeof TURF => id in TURF;
const S = 8;
/** Dựng ở luồng nền. `H`, `M`: độ cao và `mark` ở từng đỉnh lưới mặt đất; `open`: sân bãi; `bare`: chỗ khác không cho mọc. */
export function turfOf(id: keyof typeof TURF, g: { half: number; cell: number; n: number; H: Float32Array; M: Uint8Array }, open: { x: number; z: number; r: number }[], bare: (x: number, z: number) => boolean): { lawn: Lawn; herbs: Float32Array; bins: Float32Array } {
  const T = TURF[id], F = FRONT[id], { half, cell, n, H, M } = g, m = new Uint8Array(n * n * 4), tiles = new Map<number, [number, number]>(), flat = (k: number) => 1 / Math.hypot((H[k + 1] - H[k - 1]) / (2 * cell), (H[k + n] - H[k - n]) / (2 * cell), 1);
  const way = (x: number, z: number) => id === 'tri' && Math.abs(z * F.x - x * F.z - triPath(x * F.x + z * F.z)) < 3.4, wet = (k: number) => M[k] > 12 || M[k + 1] > 12 || M[k - 1] > 12 || M[k + n] > 12 || M[k - n] > 12;
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, y = H[k]; if (y < 2.4 || wet(k)) continue; const ny = flat(k); if (ny < 0.76) continue; const x = i * cell - half, z = j * cell - half; if (way(x, z) || bare(x, z)) continue;
    let d = sstep(0.76, 0.9, ny) * sstep(2.4, 5, y) * T.k * clamp(0.66 + noise2(x * 0.06 + 11, z * 0.06) * 0.8, 0.25, 1); for (const q of open) { const e = Math.hypot(x - q.x, z - q.z); if (e < q.r) d *= sstep(q.r * 0.72, q.r, e); } if (d < 0.03) continue;
    m[k * 4] = d * 255; m[k * 4 + 1] = T.f * 255; const c = Math.floor((z + half) / S) * 1000 + Math.floor((x + half) / S); for (const q of [c, c - 1, c - 1000]) { const t = tiles.get(q) ?? [1e9, -1e9]; if (q !== c && !tiles.has(q)) continue; t[0] = Math.min(t[0], y); t[1] = Math.max(t[1], y); tiles.set(q, t); }
  }
  const r = rng(id.length * 131 + id.charCodeAt(0)), L = Object.entries(T.herbs) as [Clump, number][], total = L.reduce((s, q) => s + q[1], 0), cells = new Map<number, number[]>();
  for (let t = 0, c = 0; t < T.n * 9 && c < T.n; t++) {
    const x = (r() * 2 - 1) * half * 0.96, z = (r() * 2 - 1) * half * 0.96, u = (x + half) / cell, v = (z + half) / cell, i = Math.floor(u), j = Math.floor(v), k = j * n + i, a = m[k * 4], b = m[k * 4 + 1 * 4], e = m[(k + n) * 4], f = m[(k + n + 1) * 4]; if (!a || !b || !e || !f || way(x, z)) continue;
    const y = mix(mix(H[k], H[k + 1], u - i), mix(H[k + n], H[k + n + 1], u - i), v - j); let w = clamp(0.5 + noise2(x * 0.045, z * 0.045) * 0.62 + (r() - 0.5) * 0.24, 0, 0.9999) * total, s = L[0][0]; for (const [q, p] of L) { s = q; if ((w -= p) <= 0) break; }
    const o = 0.84 + r() * 0.24, leaf = s === 'grass' || s === 'fern', h = s === 'grass' ? 0.5 + r() * 0.6 : s === 'fern' ? 0.7 + r() * 0.9 : 0.42 + r() * 0.4, key = Math.floor((z + 1200) / 12) * 1000 + Math.floor((x + 1200) / 12); (cells.get(key) ?? cells.set(key, []).get(key)!).push(x, y - 0.06, z, h, r() * 6.283, CLUMPS.indexOf(s), Math.round((leaf ? o * T.tint[0] * 0.9 : o) * 100) + (leaf ? o * T.tint[1] : o) * 0.4, leaf ? o * T.tint[2] * 0.8 : o); c++;
  }
  const herbs = new Float32Array([...cells.values()].reduce((s, q) => s + q.length, 0)), bins: number[] = []; let at = 0; for (const [k, q] of cells) { let y0 = 1e9, y1 = -1e9; for (let i = 0; i < q.length; i += 8) { y0 = Math.min(y0, q[i + 1]); y1 = Math.max(y1, q[i + 1] + q[i + 3]); } bins.push(k, at / 8, q.length / 8, y0, y1); herbs.set(q, at); at += q.length; }
  return { lawn: { n, cell, half, h: H, m, tiles: new Float32Array([...tiles].flatMap(([k, [a, b]]) => [k % 1000, Math.floor(k / 1000), a, b])), tint: new Uint8Array([...T.c.map(v => clamp(v * 127.5, 0, 255)), 255]), tn: 1, th: 1e4 }, herbs, bins: new Float32Array(bins) };
}
