import type { Lawn } from '../grass';
import { clamp, noise2, sstep } from '../../core/noise';
import { landHeight, thuShore } from '../lands';
import { LAWN } from './isle-tone';
import { CLEARS, LAM, zones, ZONES, type Zone } from './lam';
import { isleTop, SHELF, type Isle } from './isles';
import type { soilMap } from './lam-set';

const S = 8, KEYS = Object.keys(ZONES) as Zone[], THICK: Record<Zone, [number, number]> = { co: [0.45, 0.6], nguyen: [1, 0], truc: [0.34, 0.7], dao: [0.8, 0], phong: [0.7, 0.3], tung: [0.62, 0.5], trach: [0.42, 0.4], ho: [1, 0] };
/** Chỗ nào trên đảo mọc cỏ: đất thoải, trên bãi cát, ngoài nền nhà và lối đi. `grid`: lưới đỉnh của mặt đất; đảo treo không có lưới thì đo lại. */
export function lawnOf(o: Isle, grid: { half: number; cell: number; n: number; H: Float32Array } | null, open: [number, number, number][], soil?: ReturnType<typeof soilMap>): Lawn | undefined {
  const lam = o.look === 'lam', T = lam ? null : LAWN[o.look]; if (!lam && !T) return; if (!grid) { const half = o.R * 1.3, cell = 1.6, n = Math.round((half * 2) / cell) + 1, H = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = Math.max(-30, isleTop(o, i * cell - half, j * cell - half)); grid = { half, cell, n, H }; }
  const { half, cell, n, H } = grid, m = new Uint8Array(n * n * 4), low = lam ? [0.9, 2.0] : SHELF.has(o.look) ? [5.4, 7.6] : [2.4, 5], tiles = new Map<number, [number, number]>(), pads = lam ? open.slice(CLEARS.length) : open;
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, y = H[k]; if (y < low[0]) continue; const gx = H[k + 1] - H[k - 1], gz = H[k + n] - H[k - n], ny = 1 / Math.hypot(gx / (2 * cell), gz / (2 * cell), 1); if (ny < 0.78) continue; const x = i * cell - half, z = j * cell - half;
    let d = sstep(0.78, 0.91, ny) * sstep(low[0], low[1], y), f = 0; if (lam) { const w = zones(x, z); let t = 0; KEYS.forEach((q, u) => { t += THICK[q][0] * w[u]; f += THICK[q][1] * w[u]; }); d *= t; if (thuShore(x + LAM.x, z + LAM.z) > 0.5 && landHeight(x + LAM.x, z + LAM.z) > y - 0.1) d = 0; } else { d *= T!.k; f = T!.f; }
    d *= clamp(0.66 + noise2(x * 0.06 + 11, z * 0.06) * 0.8, 0.25, 1); for (const q of pads) { const e = Math.hypot(x - q[0], z - q[1]); if (e < q[2]) d *= q[2] < 6 ? 0.25 + 0.75 * sstep(q[2] * 0.5, q[2], e) : sstep(q[2] * 0.72, q[2], e); } if (d < 0.03) continue;
    m[k * 4] = d * 255; m[k * 4 + 1] = f * 255; const c = Math.floor((z + half) / S) * 1000 + Math.floor((x + half) / S); for (const q of [c, c - 1, c - 1000]) { const t = tiles.get(q) ?? [1e9, -1e9]; if (q !== c && !tiles.has(q)) continue; t[0] = Math.min(t[0], y); t[1] = Math.max(t[1], y); tiles.set(q, t); }
  }
  const tn = soil?.n ?? 1, tint = soil ? soil.grass : new Uint8Array([...(T?.c ?? [1, 1, 1]).map(v => clamp(v * 127.5, 0, 255)), 255]);
  return { n, cell, half, h: H, m, tiles: new Float32Array([...tiles].flatMap(([k, [a, b]]) => [k % 1000, Math.floor(k / 1000), a, b])), tint: new Uint8Array(tint), tn, th: soil?.half ?? 1e4 };
}
