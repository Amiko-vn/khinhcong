import * as THREE from 'three';
import type { Builder } from '../builder';
import { gate } from '../sites';
import { CLUMPS, GAP, lantern, seat, type Clump, type IsleSet, type Mix } from './isle-set';
import { BRIDGE, CLEARS, LAKE, LAM, lamHeight, river, ZONES, zones, type Zone } from './lam';
import type { PropSpot, TreeSpot } from './sites';
import { landHeight } from '../lands';
import { clamp, fbm2, noise2, rng } from '../../core/noise';

/** Cây cỏ, cầu, đình trong phần nới của Vạn Thú Lâm; chỉ chạy ở luồng nền. */
const V = THREE.Vector3, TAU = 6.28318, KEYS = Object.keys(ZONES) as Zone[];
/** `n`: dày thưa (0 tới 1); `s`: cỡ cây; `low`, `m`: bụi thấp; `herbs`, `k`: khóm hoa cỏ; `leaf`, `bed`, `grass`: màu lá phủ đất, phần lá mục, đất trần, cát và màu cỏ như trong `Turf`. */
const FLORA: Record<Zone, { trees: Mix; n: number; s: [number, number]; low: Mix; m: number; herbs: Partial<Record<Clump, number>>; k: number; leaf: [number, number, number, number]; bed: [number, number, number]; grass: [number, number, number]; steep: number; tint?: [number, number, number] }> = {
  co: { trees: { camphor: 1, pine: 0.3, maple: 0.08 }, n: 0.85, s: [1.3, 2.3], low: { bush: 1, azalea: 0.1 }, m: 0.6, herbs: { fern: 1, grass: 0.5, violet: 0.2 }, k: 0.9, leaf: [0.24, 0.17, 0.05, 0.3], bed: [0.62, 0, 0], grass: [0.9, 1.0, 0.75], steep: 0.95 },
  nguyen: { trees: { ginkgo: 0.45, pear: 0.4, camphor: 0.25 }, n: 0.05, s: [1.4, 2.1], low: { peony: 0.6, azalea: 0.7, bush: 0.4 }, m: 0.2, herbs: { grass: 1.6, daisy: 0.5, cosmos: 0.45, lily1: 0.3, violet: 0.25 }, k: 1, leaf: [0.85, 0.62, 0.3, 0.12], bed: [0, 0, 0], grass: [1.12, 1.16, 0.82], steep: 0.7 },
  truc: { trees: { bamboo: 1 }, n: 1, s: [1.5, 2.3], low: { bush: 1 }, m: 0.28, herbs: { fern: 1, grass: 0.4 }, k: 0.7, leaf: [0.36, 0.31, 0.10, 0.5], bed: [0.7, 0, 0], grass: [0.82, 1.02, 0.8], steep: 0.95 },
  dao: { trees: { peach: 1, pear: 0.25, willow: 0.08 }, n: 0.7, s: [1.3, 2.1], low: { azalea: 0.7, peony: 0.5 }, m: 0.45, herbs: { grass: 1, violet: 0.4, lily0: 0.3 }, k: 0.9, leaf: [0.86, 0.42, 0.50, 0.85], bed: [0, 0, 0], grass: [1.05, 1.1, 0.9], steep: 1.0 },
  phong: { trees: { maple: 1, pine: 0.14 }, n: 0.9, s: [1.35, 2.2], low: { bush: 1 }, m: 0.4, herbs: { grass: 1, mum: 0.4, fern: 0.3 }, k: 0.8, leaf: [0.50, 0.075, 0.018, 0.62], bed: [0.42, 0, 0], grass: [1.18, 0.95, 0.68], steep: 1.05 },
  tung: { trees: { pine: 0.9, wildpine: 0.8 }, n: 0.95, s: [1.3, 2.2], low: { bush: 1 }, m: 0.4, herbs: { grass: 1, fern: 0.7 }, k: 0.7, leaf: [0.2, 0.12, 0.05, 0.35], bed: [0.5, 0.1, 0], grass: [0.82, 0.92, 0.8], steep: 1.3 },
  trach: { trees: { willow: 0.5, camphor: 0.25 }, n: 0.08, s: [0.9, 1.3], low: { bush: 1 }, m: 0.2, herbs: { reed: 1, fern: 0.35 }, k: 0.75, leaf: [0.1, 0.08, 0.03, 0.4], bed: [0.5, 0.95, 0], grass: [0.50, 0.58, 0.40], steep: 0.8, tint: [0.72, 0.74, 0.62] },
  ho: { trees: { willow: 1, peach: 0.3 }, n: 0.3, s: [1.2, 1.8], low: { peony: 0.3, bush: 0.6 }, m: 0.2, herbs: { reed: 0.9, grass: 1, lily0: 0.35, lily1: 0.35 }, k: 0.95, leaf: [0.85, 0.5, 0.56, 0.12], bed: [0, 0, 0], grass: [1.0, 1.1, 0.85], steep: 0.8 },
};
/** Chỗ dựng cổng, tháp, đình. */
const GATE: [number, number] = [-220, 296], TOWER: [number, number] = [26, 142];

export function dressLam(b: Builder): IsleSet {
  const r = rng(81277), R = LAM.R, H = (x: number, z: number) => Math.max(-28, lamHeight(x, z)), props: PropSpot[] = [], trees: TreeSpot[] = [], open: [number, number, number][] = CLEARS.map(([x, z, q]) => [x, z, q + 2]), slope = (x: number, z: number) => Math.hypot(H(x + 1.5, z) - H(x - 1.5, z), H(x, z + 1.5) - H(x, z - 1.5)) / 3;
  const yaw = Math.atan2(Math.cos(LAM.a), Math.sin(LAM.a));
  // cổng vào từ rừng cũ, hai hàng đèn đá dẫn xuống hồ
  { const [x, z] = GATE, y = H(x, z); b.at(x, y + 0.1, z, yaw, () => gate(b, 15, 12)); open.push([x, z, 13]); for (let i = 1; i < 12; i++) { const t = i / 12, X = x + (LAKE.x - 40 - x) * t + Math.sin(t * 7) * 12, Z = z + (LAKE.z + 84 - z) * t; open.push([X, Z, 5.5]); if (i % 2) for (const s of [-1, 1]) lantern(b, X + s * 3.4, H(X + s * 3.4, Z + s * 2), Z + s * 2, 1.15); } }
  { const [x, z] = TOWER, y = H(x, z); b.at(x, y + 0.2, z, yaw, () => { b.cyl('stone', 11, 12, 8, 0, -8, 0, 8); b.tile = 'glaze'; b.hall({ w: 11, d: 11, tiers: 5, base: 1.8, fh: 4.8, over: 2.2, shrink: 0.9, square: true, roofH: 8, lamps: 6 }); b.tile = 'roof'; }); open.push([x, z, 16]); }
  // đình giữa hồ và cầu đá vào bờ phía tây; cầu bắc qua sông
  const kx = 22, kz = -32, ky = Math.max(2.2, H(kx, kz) + 0.5); seat(b, kx, ky, kz, 0.9, Math.PI / 2, 12); { let t = 12; while (t < 130 && H(kx - t, kz + t * 0.12) < ky + 0.4) t += 1; const e = t + 3, E = new V(kx - e, Math.max(ky + 0.6, H(kx - e, kz + e * 0.12) + 0.2), kz + e * 0.12); b.walkway(new THREE.CatmullRomCurve3([new V(kx - 7.4, ky + 0.6, kz), new V(kx - e * 0.5, ky + 2.0, kz + 12), E]), 3.6, H); open.push([E.x, E.z, 8]); }
  { const c = Math.cos(BRIDGE.a), s = Math.sin(BRIDGE.a), side = (g: number) => { let t = 4; while (t < 46 && H(BRIDGE.x + c * t * g, BRIDGE.z + s * t * g) < 3.4) t += 0.5; t += 2; const x = BRIDGE.x + c * t * g, z = BRIDGE.z + s * t * g; open.push([x, z, 7]); return new V(x, H(x, z) + 0.2, z); }, A = side(-1), B = side(1); b.walkway(new THREE.CatmullRomCurve3([A, new V((A.x + B.x) / 2, Math.max(A.y, B.y) + 3.2, (A.z + B.z) / 2), B]), 4.4, H); }
  for (let i = 0, t = 0; i < 46 && t < 3000; t++) { const x = ZONES.trach.x + (r() - 0.5) * 240, z = ZONES.trach.z + (r() - 0.5) * 240, y = H(x, z); if (y < -1.5 || y > 12 || slope(x, z) > 0.6 || zones(x, z)[KEYS.indexOf('trach')] < 0.6 || open.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2])) continue; props.push({ p: 'khocthu', x, y: y - 0.6, z, yaw: r() * TAU, s: 6 + r() * 9 }); i++; }
  { const x = -326, z = 30; props.push({ p: 'longcot', x, y: H(x, z) - 1.4, z, yaw: 0.7, s: 30 }); open.push([x, z, 20]); }
  // cây: chọn khu theo phần nặng nhẹ nên ranh giới tự đan vào nhau
  const zone = (x: number, z: number) => { const w = zones(x, z); let u = r(); for (let i = 0; i < w.length; i++) if ((u -= w[i]) <= 0) return KEYS[i]; return KEYS[0]; }, grid = new Map<number, [number, number, number][]>(), room = (x: number, z: number, g: number) => { const i = Math.floor(x / 8), j = Math.floor(z / 8); for (let u = i - 1; u <= i + 1; u++) for (let v = j - 1; v <= j + 1; v++) for (const q of grid.get(u * 4096 + v) ?? []) if (Math.hypot(q[0] - x, q[1] - z) < (q[2] + g) / 2) return false; const k = i * 4096 + j; (grid.get(k) ?? grid.set(k, []).get(k)!).push([x, z, g]); return true; };
  const pick = (m: Mix) => { let t = 0; for (const k in m) t += m[k as TreeSpot['sp']]!; let u = r() * t; for (const k in m) if ((u -= m[k as TreeSpot['sp']]!) <= 0) return k as TreeSpot['sp']; return 'bush' as const; }, buried = (x: number, y: number, z: number) => landHeight(x + LAM.x, z + LAM.z) > y - 0.3;
  const sow = (tries: number, low: boolean, max: number) => { for (let t = 0, n = 0; t < tries && n < max; t++) { const a = r() * TAU, d = Math.sqrt(r()) * R * 1.2, x = Math.cos(a) * d, z = Math.sin(a) * d, F = FLORA[zone(x, z)]; if (r() > (low ? F.m : F.n) * (0.35 + 1.3 * clamp(0.5 + fbm2(x * 0.022, z * 0.022 + 31, 2), 0, 1))) continue; const y = H(x, z); if (y < 1.6 || open.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2]) || buried(x, y, z)) continue; const sl = slope(x, z); if (sl > F.steep * (low ? 1.15 : 1)) continue; const sp = pick(low ? F.low : F.trees), k = low ? 0.75 + r() * 0.8 : F.s[0] + r() * (F.s[1] - F.s[0]); if (!room(x, z, (GAP[sp] ?? 5) * k)) continue; trees.push({ sp, x, y: y - 0.15 - sl * 0.25, z, s: k, yaw: r() * TAU, tint: [1, 1, 1] }); n++; } };
  sow(36000, false, 3000); sow(9000, true, 1000);
  const cells = new Map<number, number[]>(); for (let t = 0, n = 0; t < 110000 && n < 46000; t++) {
    const a = r() * TAU, d = Math.sqrt(r()) * R * 1.2, x = Math.cos(a) * d, z = Math.sin(a) * d, F = FLORA[zone(x, z)]; if (r() > F.k) continue; const y = H(x, z); if (y < 0.7 || buried(x, y, z) || open.some((q, i) => i >= CLEARS.length && Math.hypot(q[0] - x, q[1] - z) < q[2] * 0.72)) continue; if (Math.hypot(H(x + 0.8, z) - y, H(x, z + 0.8) - y) > 0.72) continue;
    const L = Object.entries(F.herbs) as [Clump, number][], total = L.reduce((s, q) => s + q[1], 0); let u = clamp(0.5 + noise2(x * 0.045, z * 0.045) * 0.62 + (r() - 0.5) * 0.24, 0, 0.9999) * total, c = L[0][0]; for (const [k, w] of L) { c = k; if ((u -= w) <= 0) break; } if (y < 3.2 && river(x, z) < 9 && r() < 0.6) c = 'reed';
    const v = 0.80 + r() * 0.22, g = c === 'grass' ? 0.5 + r() * 0.6 : c === 'reed' ? 0.9 + r() * 0.9 : c === 'fern' ? 0.6 + r() * 0.7 : 0.42 + r() * 0.4, tn = F.tint ?? [0.9, 0.9, 0.9], leaf = c === 'grass' || c === 'reed' || c === 'fern', key = Math.floor((z + 1200) / 12) * 1000 + Math.floor((x + 1200) / 12);
    (cells.get(key) ?? cells.set(key, []).get(key)!).push(x, y - 0.04, z, g, r() * TAU, CLUMPS.indexOf(c), Math.round((leaf ? v * tn[0] * 0.9 : v) * 100) + (leaf ? v * tn[1] : v) * 0.4, leaf ? v * tn[2] * 0.8 : v); n++;
  }
  const size = [...cells.values()].reduce((s, q) => s + q.length, 0), herbs = new Float32Array(size), bins: number[] = []; let at = 0; for (const [k, q] of cells) { let y0 = 1e9, y1 = -1e9; for (let i = 0; i < q.length; i += 8) { y0 = Math.min(y0, q[i + 1]); y1 = Math.max(y1, q[i + 1] + q[i + 3]); } bins.push(k, at / 8, q.length / 8, y0, y1); herbs.set(q, at); at += q.length; }
  return { props, trees, stones: [], herbs, bins: new Float32Array(bins), spot: [kx, ky + 0.8, kz], open, dens: [] };
}
/** Bản đồ màu đất: ba tấm `n` × `n` phủ kín khu, mỗi ô là trung bình các khu theo phần nặng nhẹ. */
export function soilMap(n = 160, half = LAM.R * 1.34) {
  const leaf = new Uint8Array(n * n * 4), bed = new Uint8Array(n * n * 4), grass = new Uint8Array(n * n * 4), byte = (v: number) => clamp(v, 0, 1) * 255;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const w = zones(((i + 0.5) / n * 2 - 1) * half, ((j + 0.5) / n * 2 - 1) * half), L = [0, 0, 0, 0], B = [0, 0, 0], G = [0, 0, 0]; KEYS.forEach((k, q) => { const F = FLORA[k], v = w[q]; for (let t = 0; t < 3; t++) { L[t] += v * F.leaf[t] * F.leaf[3]; B[t] += v * F.bed[t]; G[t] += v * F.grass[t]; } L[3] += v * F.leaf[3]; }); const o = (j * n + i) * 4; for (let t = 0; t < 3; t++) { leaf[o + t] = byte(Math.sqrt(L[t] / Math.max(L[3], 0.01))); bed[o + t] = byte(B[t]); grass[o + t] = byte(G[t] / 2); } leaf[o + 3] = byte(L[3]); bed[o + 3] = grass[o + 3] = 255; }
  return { n, half, leaf, bed, grass };
}
