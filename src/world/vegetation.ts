import * as THREE from 'three';
import { ISLETS, PADS, WALKS, padWeight, walkDist } from './layout';
import { builtUp, clearing } from './structures';
import { GH, GW, GX, GZ, type Ground } from './ground';
import { bamboo, blossom, camphor, ginkgo, maple, peach, pear, pine, shrub, vine, willow, type Cell, type TreeGeo } from './trees';
import { Forest, type Spot } from './forest';
import { stream } from './water';
import { swallowed } from './wild/lam';
import { DAIS, DENS, FIELDS, FLOATS, GLADES, LANDS, LODGE, POND, STEPS, rim } from './lands';
import { Flowers, Grass, type Clump } from './grass';
import { clamp, fbm2, noise2, rng, sstep } from '../core/noise';

export interface TreeTop { x: number; y: number; z: number; r: number }
type Species = 'peach' | 'pear' | 'pine' | 'wild' | 'maple' | 'camphor' | 'ginkgo' | 'bamboo' | 'willow' | 'azalea' | 'peony' | 'bush' | 'ivy' | 'wisteria';
interface Def { make: (() => TreeGeo)[]; gap: number; size: [number, number]; tint: () => THREE.Color; shade: number; fall?: THREE.Color; top: number }

let rand = rng(90125); const col = (r: number, g: number, b: number) => new THREE.Color(r, g, b), jit = (a: number, b: number) => a + (b - a) * rand();
/** Từng loài: các dáng cây, khoảng cách tối thiểu, cỡ, sắc độ, bóng mát, màu cánh hoặc lá rụng. */
const DEF: Record<Species, Def> = {
  peach: { make: [() => peach(1), () => peach(4), () => peach(6)], gap: 5.6, size: [0.95, 1.4], tint: () => { const k = rand(), v = jit(0.94, 1.1); return k < 0.22 ? col(1.06 * v, 1.12 * v, 1.12 * v) : col(1.06 * v, jit(0.86, 0.98) * v, jit(0.92, 1.0) * v); }, shade: 0.62, fall: col(0.98, 0.70, 0.79), top: 0.9 },
  pear: { make: [() => pear(2), () => pear(7)], gap: 5.6, size: [0.9, 1.35], tint: () => { const v = jit(0.92, 1.06); return col(v, 1.0 * v, 0.96 * v); }, shade: 0.62, fall: col(0.97, 0.96, 0.92), top: 0.9 },
  pine: { make: [() => pine(2, false), () => pine(7, false)], gap: 5.2, size: [0.8, 1.35], tint: () => { const v = jit(0.8, 1.08); return col(0.95 * v, 1.0 * v, jit(0.85, 1.02) * v); }, shade: 0.78, top: 0.95 },
  wild: { make: [() => pine(3, true), () => pine(9, true)], gap: 4.6, size: [0.75, 1.25], tint: () => { const v = jit(0.82, 1.08); return col(0.98 * v, 1.0 * v, 0.9 * v); }, shade: 0.55, top: 0.92 },
  maple: { make: [() => maple(2), () => maple(5)], gap: 6, size: [0.9, 1.35], tint: () => { const k = rand(), v = jit(0.9, 1.1); return k < 0.35 ? col(1.1 * v, 1.75 * v, 1.0 * v) : col(1.0 * v, jit(0.95, 1.3) * v, 1.0 * v); }, shade: 0.72, fall: col(0.80, 0.24, 0.10), top: 0.92 },
  camphor: { make: [() => camphor(1), () => camphor(3), () => camphor(8)], gap: 7.6, size: [0.75, 1.25], tint: () => { const v = jit(0.8, 1.1), k = rand(); return k < 0.16 ? col(1.35 * v, 1.1 * v, 0.6 * v) : col(jit(0.82, 1.06) * v, v, jit(0.75, 0.95) * v); }, shade: 0.85, top: 0.92 },
  ginkgo: { make: [() => ginkgo(1), () => ginkgo(4)], gap: 6.6, size: [0.85, 1.3], tint: () => { const v = jit(0.95, 1.12); return col(1.03 * v, jit(0.92, 1.03) * v, 0.92 * v); }, shade: 0.7, fall: col(0.93, 0.74, 0.18), top: 0.95 },
  bamboo: { make: [() => bamboo(1), () => bamboo(5)], gap: 3.1, size: [0.85, 1.3], tint: () => { const v = jit(0.85, 1.12); return col(jit(0.92, 1.15) * v, v, 0.85 * v); }, shade: 0.8, top: 0.9 },
  willow: { make: [() => willow(1), () => willow(3)], gap: 6.5, size: [0.9, 1.25], tint: () => { const v = jit(0.78, 0.98); return col(0.94 * v, v, 0.98 * v); }, shade: 0.7, top: 0.92 },
  azalea: { make: [() => blossom(1, 'azalea', 5, [0.42, 0.58], 'leaf1'), () => blossom(2, 'azalea', 4, [0.44, 0.62], 'leaf0')], gap: 1.7, size: [0.7, 1.35], tint: () => { const v = jit(0.9, 1.1), k = rand(); return k < 0.3 ? col(1.0 * v, 1.25 * v, 1.1 * v) : col(1.02 * v, 0.95 * v, v); }, shade: 0.4, top: 0 },
  peony: { make: [() => blossom(4, 'peony', 4, [0.46, 0.6], 'leaf1'), () => blossom(9, 'peony', 3, [0.48, 0.62], 'leaf1')], gap: 1.6, size: [0.75, 1.15], tint: () => { const v = jit(0.92, 1.08); return col(v, v, v); }, shade: 0.4, top: 0 },
  bush: { make: [() => shrub(6, ['leaf0', 'leaf1']), () => shrub(8, ['leaf1', 'fern'])], gap: 1.9, size: [0.7, 1.6], tint: () => { const v = jit(0.72, 1.05); return col(jit(0.85, 1.05) * v, v, 0.8 * v); }, shade: 0.45, top: 0 },
  ivy: { make: [() => vine(3, ['ivy'], HANG.wall, [0.9, 2.3], 7, 3.4, [1, -1]), () => vine(5, ['ivy'], HANG.wall, [0.6, 1.7], 6, 3.0, [1, -1])], gap: 1, size: [1, 1], tint: () => { const v = jit(0.8, 1.1); return col(v, v, 0.9 * v); }, shade: 0, top: 0 },
  wisteria: { make: [() => vine(2, ['wisteria'], HANG.eave, [0.8, 1.5], 7, 4.2, [1]), () => vine(7, ['wisteria', 'wisteria', 'ivy'], HANG.eave, [0.6, 1.3], 6, 3.8, [1])], gap: 1, size: [1, 1], tint: () => { const v = jit(0.92, 1.12); return col(v, v, v); }, shade: 0, top: 0 },
};
/** Chỗ treo dây leo (gốc toạ độ ở chân tường hoặc mặt sàn hành lang). */
const HANG = { wall: [[0.1, 3.95], [0.6, 3.52], [1.14, 2.98]] as [number, number][], eave: [[2.3, 3.72], [3.1, 3.42], [3.68, 3.14]] as [number, number][] };
/** Khu trồng: tâm, bán kính, tỉ lệ từng loài. Ngoài các khu này là rừng hỗn giao theo nhiễu. */
interface Zone { x: number; z: number; r: number; d: number; mix: Partial<Record<Species, number>> }
const ZONES: Zone[] = [
  { x: 0, z: 70, r: 118, d: 0.62, mix: { peach: 1 } }, { x: -14, z: 170, r: 52, d: 0.95, mix: { peach: 1 } }, { x: 118, z: 168, r: 74, d: 0.85, mix: { maple: 1, ginkgo: 0.12 } }, { x: 196, z: 48, r: 60, d: 0.8, mix: { maple: 0.7, pine: 0.4 } }, { x: 60, z: 150, r: 34, d: 0.9, mix: { pear: 1 } },
  { x: -165, z: 72, r: 44, d: 0.95, mix: { willow: 0.55, peach: 0.5, bamboo: 0.25 } }, { x: -108, z: 62, r: 34, d: 1, mix: { bamboo: 1 } }, { x: -92, z: 128, r: 40, d: 0.9, mix: { bamboo: 0.8, camphor: 0.3 } }, { x: 84, z: 6, r: 34, d: 1, mix: { bamboo: 0.9, maple: 0.2 } },
  { x: -70, z: 8, r: 46, d: 0.85, mix: { ginkgo: 0.7, maple: 0.35 } }, { x: 150, z: -20, r: 58, d: 0.9, mix: { camphor: 0.8, ginkgo: 0.12, pine: 0.4 } },
  { x: -30, z: 345, r: 70, d: 1, mix: { peach: 0.6, pear: 0.4, ginkgo: 0.12 } }, { x: -345, z: 100, r: 52, d: 1, mix: { peach: 0.6, willow: 0.25, maple: 0.3 } }, { x: 330, z: 390, r: 110, d: 1, mix: { maple: 0.8, ginkgo: 0.35, pine: 0.2 } }, { x: 440, z: -60, r: 105, d: 0.9, mix: { camphor: 0.6, maple: 0.25, pine: 0.4 } }, { x: -380, z: -200, r: 125, d: 1, mix: { pine: 0.9, camphor: 0.3, wild: 0.2 } }, { x: -270, z: 335, r: 55, d: 1, mix: { bamboo: 0.5, camphor: 0.4, peach: 0.3 } },
];

/** Số cây từng loài còn trồng thêm được lúc đang chơi: rừng các miền ngoài khơi và đảo lẻ quanh người. */
const ROOM: Partial<Record<Species, number>> = { pine: 1300, wild: 2200, peach: 1400, pear: 560, maple: 1300, ginkgo: 520, camphor: 1000, bamboo: 2600, willow: 620, azalea: 1600, peony: 1000, bush: 2100 };
/** Đất đã cày trong linh điền. */
const tilled = (x: number, z: number) => (FIELDS.some(f => Math.abs(x - f.x) < f.hw && Math.abs(z - f.z) < f.hd) ? 1 : 0);
/** Mặt hồ dưới chân thác. */
export const POOL = { x: PADS.basin.x, z: PADS.basin.z + 2, r: 27, y: PADS.basin.h + 0.35 };

export function buildVegetation(g: Ground, covered: (x: number, z: number, r: number, clear?: number) => boolean) {
  const spots: Spot[] = [], tops: TreeTop[] = [], group = new THREE.Group(), kinds: { sp: Species; geo: TreeGeo }[] = [], first = {} as Record<Species, number>;
  for (const sp of Object.keys(DEF) as Species[]) { first[sp] = kinds.length; for (const f of DEF[sp].make) kinds.push({ sp, geo: f() }); }
  // lưới tìm nhanh để cây không chen nhau
  const near = new Map<number, [number, number, number][]>(), C = 8, key = (i: number, j: number) => i * 4096 + j;
  const roomy = (x: number, z: number, r: number) => { const i = Math.floor((x + 1500) / C), j = Math.floor((z + 1500) / C); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const q of near.get(key(a, b)) ?? []) if (Math.hypot(q[0] - x, q[1] - z) < (q[2] + r) / 2) return false; return true; };
  const n = {} as Record<Species, number>;
  const put = (sp: Species, x: number, z: number, o: { size?: number; free?: boolean; steep?: number; clear?: number } = {}) => {
    const d = DEF[sp], s = o.size ?? jit(...d.size), y = g.height(x, z), big = d.top > 0; if (y < 3.2 || (y < POOL.y + 0.3 && Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 1.2) || stream(x, z)) return false;
    if (g.slope(x, z) > (o.steep ?? (big ? 0.8 : 1.0)) || covered(x, z, o.clear ?? (big ? 2.4 * s : 1.1)) || (big && walkDist(x, z).d < 5.6)) return false;
    if (!o.free && !roomy(x, z, d.gap * (big ? s : 1))) return false;
    const i = Math.floor((x + 1500) / C), j = Math.floor((z + 1500) / C), k = key(i, j); if (!near.has(k)) near.set(k, []); near.get(k)!.push([x, z, d.gap * s]);
    const v = first[sp] + Math.floor(rand() * d.make.length), geo = kinds[v].geo, spot = { kind: v, x, y: y - 0.1 - g.slope(x, z) * 0.25, z, s, yaw: rand() * 6.283, tilt: big ? 0.05 : 0.12, tint: d.tint(), up: g.normal(x, z) }; if (DENS.some(q => Math.hypot(x - q[0], z - q[1]) < q[2] * (big ? 1 : 0.75))) return true; spots.push(spot); // trảng của thú: tính như đã trồng để rừng chỗ khác không đổi
    n[sp] = (n[sp] ?? 0) + 1; g.shade(x, z, geo.R * s * (big ? 1.25 : 1), d.shade); if (d.fall) g.petals(x, z, geo.R * s * 1.45, d.fall, 0.8);
    if (big) tops.push({ x, y: y + geo.H * s * d.top, z, r: clamp(geo.R * s * 0.62, 1.6, 3.4) }); return true;
  };
  // 1. cây có chủ đích: sân chùa, hai bên cầu, quanh hồ
  for (const [x, z, s] of [[-26, 52, 1.35], [26, 52, 1.35], [-25, 24, 1.2], [25, 24, 1.2], [-54, 58, 1.3], [54, 58, 1.3], [-54, 104, 1.45], [54, 104, 1.45], [-12.5, 114, 1.25], [12.5, 114, 1.25], [-27, 98, 1.2], [27, 98, 1.2]]) for (let t = 0; t < 24; t++) if (put('peach', x + (rand() - 0.5) * t * 0.7, z + (rand() - 0.5) * t * 0.7, { size: s, clear: 2.6 })) break;
  for (const s of [-1, 1]) for (let t = 0; t < 30; t++) if (put('ginkgo', s * (17 + rand() * 3), 134 + rand() * 6, { size: 1.5 })) break;
  for (const [line, sp, step] of [[WALKS.south, 'peach', 7.5], [WALKS.cliff, 'maple', 9], [WALKS.gallery, 'ginkgo', 15]] as const) {
    const m = Math.round(line.getLength() / step), pts = line.getSpacedPoints(m); pts.forEach((p, i) => { const q = pts[Math.min(i + 1, m)], o = pts[Math.max(i - 1, 0)], tx = q.x - o.x, tz = q.z - o.z, l = Math.hypot(tx, tz); for (const s of [-1, 1]) for (let t = 0; t < 5; t++) { const d = 7 + rand() * 3.5, x = p.x - (tz / l) * d * s + (rand() - 0.5) * 3, z = p.z + (tx / l) * d * s + (rand() - 0.5) * 3; if (p.y - g.height(x, z) < 9 && put(sp, x, z)) break; } });
  }
  for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283, d = 27 + rand() * 7; put(i % 3 ? 'willow' : 'peach', PADS.basin.x + Math.cos(a) * d, PADS.basin.z + Math.sin(a) * d); }
  // 2. rừng: khu trồng trước, còn lại theo nhiễu; đỉnh và vách là tùng dáng nghiêng
  const pick = (m: Partial<Record<Species, number>>) => { let t = 0; for (const k in m) t += m[k as Species]!; let u = rand() * t; for (const k in m) if ((u -= m[k as Species]!) <= 0) return k as Species; return 'camphor' as Species; };
  const grow = (x: number, z: number) => {
    const y = g.height(x, z), sl = g.slope(x, z); if (y < 4 || stream(x, z)) return false;
    if (y > 88 || sl > 0.62) return sl < 1.5 && rand() < (y > 88 ? 0.85 : 0.4) && put(rand() < 0.75 ? 'wild' : 'bush', x, z, { steep: 1.5 });
    for (const q of ZONES) { const d = Math.hypot(x - q.x, z - q.z) / q.r + noise2(x * 0.04, z * 0.04) * 0.22; if (d < 1) { if (fbm2(x * 0.03 + q.x, z * 0.03, 2) * 0.9 + 0.5 > q.d + (rand() - 0.5) * 0.3) return false; return put(pick(q.mix), x, z); } }
    const f = fbm2(x * 0.017 + 5, z * 0.017, 3); if (f < -0.16 + (rand() - 0.5) * 0.14) return false; // chừa đồng cỏ
    // nền rừng xanh, điểm từng vạt phong đỏ, đào hồng, lê trắng
    const h = fbm2(x * 0.011 + 70, z * 0.011 + 31, 2), wood = rand() < clamp(0.34 + (y - 45) * 0.012, 0.2, 0.9) ? 'pine' : 'camphor';
    return put(h > 0.21 ? (rand() < 0.82 ? 'maple' : wood) : h < -0.22 ? (rand() < 0.8 ? 'peach' : wood) : h > 0.02 && h < 0.07 ? (rand() < 0.7 ? 'pear' : wood) : rand() < 0.02 ? 'ginkgo' : wood, x, z);
  };
  for (let t = 0, k = 0; k < 3600 && t < 90000; t++) { const a = rand() * 6.283, d = Math.sqrt(rand()) * 246; if (grow(Math.cos(a) * d, Math.sin(a) * d)) k++; }
  for (const i of ISLETS) { const want = i.R * i.R * 0.026 + 8; for (let t = 0, k = 0; t < 4000 && k < want; t++) { const a = rand() * 6.283, d = Math.sqrt(rand()) * i.R * 1.02, x = i.x + Math.cos(a) * d, z = i.z + Math.sin(a) * d; if (i.steep < 0.4 ? put(rand() < 0.8 ? 'wild' : 'azalea', x, z, { steep: 1.4 }) : grow(x, z)) k++; } }
  // 3. bụi hoa dưới tán và ven đường
  const scatter = (count: number, tries: number, f: (x: number, z: number) => boolean) => { for (let t = 0, k = 0; k < count && t < tries; t++) { const il = rand() < 0.26 ? ISLETS[Math.floor(rand() * ISLETS.length)] : null, a = rand() * 6.283, d = Math.sqrt(rand()) * (il ? il.R : 244); if (f((il ? il.x : 0) + Math.cos(a) * d, (il ? il.z : 0) + Math.sin(a) * d)) k++; } };
  scatter(620, 9000, (x, z) => { const y = g.height(x, z), v = noise2(x * 0.03 + 9, z * 0.03); if (y < 5 || walkDist(x, z).d < 4.4) return false; return v > 0.05 ? put('azalea', x, z, { steep: 1.25 }) : put('bush', x, z, { steep: 1.25 }); });
  for (let i = 0; i < 260; i++) { const w = [WALKS.south, WALKS.cliff][i % 2], p = w.getPointAt(rand()), a = rand() * 6.283, d = 4.6 + rand() * 4, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (Math.abs(p.y - g.height(x, z)) < 5) put(i % 2 ? 'azalea' : 'peony', x, z); }
  for (let i = 0; i < 420; i++) { const x = (rand() - 0.5) * 116, z = 14 + rand() * 112; if (padWeight(PADS.temple, x, z) > 0.9) put(rand() < 0.62 ? 'peony' : 'azalea', x, z, { clear: 1.2, size: jit(0.7, 1.0) }); }

  // dây leo phủ tường chùa, tử đằng rủ hai bên hiên hành lang
  const hang = (sp: Species, x: number, y: number, z: number, yaw: number) => { const d = DEF[sp]; spots.push({ kind: first[sp] + Math.floor(rand() * d.make.length), x, y, z, s: 1, yaw, tilt: 0, tint: d.tint() }); n[sp] = (n[sp] ?? 0) + 1; };
  const T = PADS.temple; for (const [x0, z0, x1, z1] of [[-60, -52, -9, -52], [9, -52, 60, -52], [-60, -52, -60, 50], [60, -52, 60, 50], [-60, 50, -10.5, 50], [10.5, 50, 60, 50]]) { const L = Math.hypot(x1 - x0, z1 - z0), m = Math.floor(L / 2.6); for (let i = 0; i < m; i++) { const f = (i + 0.5 + (rand() - 0.5) * 0.5) / m, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f; if (noise2(x * 0.09 + 4, z * 0.09) > -0.08) hang('ivy', T.x + x, T.h, T.z + z, Math.abs(x1 - x0) > 1 ? 0 : Math.PI / 2); } }
  { const m = Math.round(WALKS.gallery.getLength() / 3.4), q = WALKS.gallery.getSpacedPoints(m); for (let i = 1; i < m; i++) { const dx = q[i + 1 <= m ? i + 1 : i].x - q[i - 1].x, dz = q[i + 1 <= m ? i + 1 : i].z - q[i - 1].z, a = Math.atan2(-dz, dx); for (const s of [0, Math.PI]) if (noise2(i * 0.31 + s, 7.7) > -0.12) hang('wisteria', q[i].x, q[i].y, q[i].z, a + s); } }

  // các vùng đất mới gieo sau cùng bằng bộ số riêng, nên rừng cũ đứng yên chỗ
  const old = rand, before = spots.length; rand = rng(7741); plantLands(g, put); rand = old;
  for (let i = spots.length - 1; i >= before; i--) if (swallowed(spots[i].x, spots[i].y, spots[i].z)) spots.splice(i, 1); // phần rừng nới thêm vùi mất vách ven biển cũ

  // quanh tượng: bỏ cây sau khi đã gieo xong, nên cả rừng còn lại không đổi chỗ
  const free = <T extends { x: number; z: number }>(a: T[], r: (q: T) => number) => a.filter(q => !clearing(q.x, q.z, r(q)));
  const forest = new Forest(kinds.map(k => k.geo), free(spots, q => DEF[kinds[q.kind].sp].top > 0 ? 2.4 * q.s : 1.0), k => Math.round((ROOM[kinds[k].sp] ?? 0) / DEF[kinds[k].sp].make.length)); group.add(forest.group);

  // 4. mật độ cỏ
  const M = g.mask;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i, h = g.h[k]; if (h < 3.5) continue; const x = i + GX, z = j + GZ, sl = g.slope(x, z, 1);
    let d = (1 - sstep(0.5, 0.95, sl)) * sstep(3.5, 7, h); if (d <= 0) continue; if (h < POOL.y + 0.25 && Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 0.5 || stream(x, z)) continue;
    const w = walkDist(x, z), bridge = Math.abs(h - w.y) < 2.5 ? 1 - sstep(3.0, 5.0, w.d) : 0; if (covered(x, z, 0.5, 2.2)) d = 0;
    const yard = padWeight(PADS.temple, x, z) > 0.98 ? 0.55 : 1, patchy = 0.55 + 0.7 * sstep(-0.35, 0.3, noise2(x * 0.09, z * 0.09));
    const shade = M[k * 4 + 1] / 255; d *= clamp(patchy, 0, 1) * (1 - bridge) * yard * (1 - shade * 0.38);
    const soil = tilled(x, z); if (soil > 0.5 || (Math.hypot(x - POND.x, z - POND.z) < POND.r + 6 && g.height(x, z) < POND.y + 0.06)) d = 0; M[k * 4] = clamp(d, 0, 1) * 255; M[k * 4 + 2] = soil > 0.5 ? 255 : clamp(bridge + (yard < 1 ? 0.35 : 0) + (builtUp(x, z) > 0.96 && yard === 1 ? 0.25 : 0), 0, 1) * 255; M[k * 4 + 3] = clamp(0.35 + fbm2(x * 0.012 + 3, z * 0.012, 2) + shade * 0.35 + sstep(45, 20, Math.hypot(x + 165, z - 68)) * 0.6, 0, 1) * 255;
  }

  // 5. hoa dại mọc thành vạt; dương xỉ trong bóng râm; cỏ lau ven vách
  const list: Clump[] = [], add = (x: number, z: number, cell: Cell, s: number, t: [number, number, number] = [1, 1, 1]) => { list.push({ x, y: g.height(x, z), z, s, yaw: rand() * 6.283, cell, tint: t }); };
  scatter(30000, 420000, (x, z) => {
    const k = g.idx(x, z) * 4, d = M[k] / 255; if (d < 0.3) return false; const sh = M[k + 1] / 255, a = noise2(x * 0.021 + 31, z * 0.021 + 8), b = noise2(x * 0.085 + 3, z * 0.085), v = jit(0.88, 1.1), t: [number, number, number] = [v, v, v];
    if (sh > 0.45) { if (rand() < 0.10 + Math.max(0, b) * 0.4) { add(x, z, 'fern', jit(0.45, 0.85), [v * 0.9, v, v * 0.85]); return true; } if (a > 0.1 && b > 0.02) { add(x, z, rand() < 0.5 ? 'lily0' : 'lily1', jit(0.55, 0.8), t); return true; } return false; }
    if (b > 0.03 + Math.abs(a) * 0.15) { const c: Cell = a > 0.34 ? 'lily0' : a > 0.16 ? 'cosmos' : a > -0.02 ? 'daisy' : a > -0.18 ? 'violet' : a > -0.34 ? 'mum' : 'cosmos'; add(x, z, c === 'lily0' && rand() < 0.5 ? 'lily1' : c, c === 'cosmos' ? jit(0.55, 0.85) : c === 'daisy' ? jit(0.35, 0.55) : jit(0.45, 0.75), t); return true; }
    if (rand() < 0.10) { add(x, z, 'grass', jit(0.5, 0.95), [v * 0.85, v * 0.95, v * 0.7]); return true; } return false;
  });
  scatter(2600, 90000, (x, z) => { const y = g.height(x, z), sl = g.slope(x, z, 4); if (y < 5 || sl < 0.42 || sl > 1.5 || g.slope(x, z, 1) > 0.9 || stream(x, z) || walkDist(x, z).d < 4.5 || covered(x, z, 1, 3) || noise2(x * 0.05, z * 0.05 + 50) < 0.0) return false; const v = jit(0.85, 1.1); add(x, z, 'reed', jit(1.1, 1.9), [v, v, v]); return true; });
  { const keep = rand; rand = rng(5150); wildLands(g, add); rand = keep; }
  // sen mọc thành từng cụm trong hồ, chừa lối nước dưới chân thác
  for (let i = 0; i < 150; i++) { const a = rand() * 6.283, d = Math.sqrt(rand()) * 25, x = POOL.x + Math.cos(a) * d, z = POOL.z + Math.sin(a) * d; if (z < POOL.z - 6 || noise2(x * 0.11, z * 0.11) < 0.02) continue; const v = jit(0.85, 1.1), up = rand() < 0.72; list.push({ x, y: POOL.y, z, s: up ? jit(1.1, 1.7) : jit(0.6, 0.85), yaw: rand() * 6.283, cell: up ? 'lotusup' : 'lotus', tint: [v, v, v], sink: up ? 0.25 : 0.12 }); }
  for (let i = -22; i <= 22; i++) for (let j = -22; j <= 22; j++) if (clearing(PADS.statue.x + i, PADS.statue.z + j, 0.5)) M[g.idx(PADS.statue.x + i, PADS.statue.z + j) * 4] = 0;
  // sen ở hồ Linh Dược Cốc, dồn về bờ tây
  { const r = rng(616); for (let i = 0; i < 90; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 20, x = POND.x + Math.cos(a) * d, z = POND.z + Math.sin(a) * d; if (noise2(x * 0.12, z * 0.12) < 0.06 || g.height(x, z) > POND.y - 0.15) continue; const v = 0.88 + r() * 0.2, up = r() < 0.7; list.push({ x, y: POND.y, z, s: up ? 1.0 + r() * 0.5 : 0.6 + r() * 0.25, yaw: r() * 6.283, cell: up ? 'lotusup' : 'lotus', tint: [v, v, v], sink: up ? 0.25 : 0.12 }); } }
  const wild = free(list, () => 0.4), flowers = new Flowers(wild); g.upload(); const grass = new Grass(g); const isleFlowers = new Flowers([], 92, 9000), isleGrass = new Grass(null); group.add(grass.group, flowers.mesh, isleFlowers.mesh, isleGrass.group);
  return { group, first, forms: Object.fromEntries(Object.entries(DEF).map(([k, d]) => [k, d.make.length])) as Record<Species, number>, isle: isleFlowers, lawn: isleGrass, tops: free(tops, () => 2.4), forest, grass, flowers, count: n, blooms: wild.filter(c => c.cell !== 'fern' && c.cell !== 'grass' && c.cell !== 'reed') };
}

type Put = (sp: Species, x: number, z: number, o?: { size?: number; free?: boolean; steep?: number; clear?: number }) => boolean;
const mixed = (m: Partial<Record<Species, number>>) => { let t = 0; for (const k in m) t += m[k as Species]!; let u = rand() * t; for (const k in m) if ((u -= m[k as Species]!) <= 0) return k as Species; return 'camphor' as Species; };
/** Rải chừng `want` cây trong hình tròn quanh (cx, cz). */
const strew = (cx: number, cz: number, R: number, want: number, tries: number, f: (x: number, z: number, d: number) => boolean) => { for (let t = 0, k = 0; k < want && t < tries; t++) { const a = rand() * 6.283, d = Math.sqrt(rand()) * R; if (f(cx + Math.cos(a) * d, cz + Math.sin(a) * d, d)) k++; } };
const glade = (x: number, z: number, m: number) => GLADES.some(q => Math.hypot(x - q.x, z - q.z) < q.r + m);
const farm = (x: number, z: number, m: number) => [...FIELDS, LODGE].some(p => Math.abs(x - p.x) < p.hw + m && Math.abs(z - p.z) < p.hd + m) || Math.hypot(x - POND.x, z - POND.z) < POND.r + m;

/** Trồng cây ở các vùng đất mới. */
function plantLands(g: Ground, put: Put) {
  const { thu, thuoc, kiem } = LANDS;
  for (const i of STEPS) strew(i.x, i.z, i.R, 22, 900, (x, z) => put(rand() < 0.75 ? 'wild' : 'azalea', x, z, { steep: 1.4 }));
  // rừng thú: cổ thụ to gấp đôi ở tầng trên, tùng và phong xen vào, tầng dưới là bụi rậm; các trảng để trống
  strew(thu.x, thu.z, thu.R, 520, 9000, (x, z) => { if (glade(x, z, 5)) return false; const n = fbm2(x * 0.012 + 9, z * 0.012, 2); return put(n > 0.16 ? mixed({ maple: 0.6, camphor: 0.4 }) : n < -0.2 ? mixed({ pine: 1, camphor: 0.25 }) : mixed({ camphor: 1, ginkgo: 0.06 }), x, z, { size: jit(1.55, 2.5) }); });
  strew(thu.x, thu.z, thu.R, 700, 12000, (x, z) => { const y = g.height(x, z), sl = g.slope(x, z); if (glade(x, z, 3)) return false; return sl > 0.62 || y > 92 ? sl < 1.5 && put('wild', x, z, { steep: 1.5 }) : put(mixed({ camphor: 0.6, pine: 0.5, bamboo: 0.35, maple: 0.15 }), x, z); });
  strew(thu.x, thu.z, thu.R, 520, 9000, (x, z) => !glade(x, z, 1) && put(rand() < 0.86 ? 'bush' : 'azalea', x, z, { steep: 1.2, size: jit(0.9, 2.0) }));
  // dược cốc: vòng núi trồng tùng và lê, quanh hồ liễu rủ, bờ ruộng điểm đào
  for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, d = POND.r + 6 + rand() * 5, x = POND.x + Math.cos(a) * d, z = POND.z + Math.sin(a) * d; if (![...FIELDS, LODGE].some(p => Math.abs(x - p.x) < p.hw + 3 && Math.abs(z - p.z) < p.hd + 3)) put(i % 3 ? 'willow' : 'peach', x, z); }
  strew(thuoc.x, thuoc.z, thuoc.R, 620, 12000, (x, z, d) => { const y = g.height(x, z), sl = g.slope(x, z); if (farm(x, z, 5)) return false; if (sl > 0.62 || y > 84) return sl < 1.5 && put(rand() < 0.8 ? 'wild' : 'bush', x, z, { steep: 1.5 }); if (d < 95 && fbm2(x * 0.03, z * 0.03, 2) < 0.06) return false; return put(d < 95 ? mixed({ peach: 0.6, pear: 0.5, ginkgo: 0.15 }) : mixed({ pine: 0.6, pear: 0.35, camphor: 0.4, bamboo: 0.3 }), x, z); });
  strew(thuoc.x, thuoc.z, thuoc.R, 260, 5000, (x, z) => !farm(x, z, 1.5) && put(mixed({ peony: 0.5, azalea: 0.6, bush: 0.6 }), x, z, { steep: 1.1 }));
  // rừng kiếm: tùng dáng nghiêng bám vách, ít cây dưới chân
  strew(kiem.x, kiem.z, kiem.R, 560, 16000, (x, z, d) => d > DAIS.r + 4 && put(rand() < 0.8 ? 'wild' : 'bush', x, z, { steep: 1.7 }));
  // đảo treo: đào, lê, ngân hạnh nở quanh rìa; đảo nhỏ có một hai cây tùng già
  FLOATS.forEach((f, i) => strew(f.x, f.z, f.R, f.R * f.R * (i ? 0.028 : 0.016), 4000, (x, z, d) => { const q = d / rim(f, Math.atan2(z - f.z, x - f.x)); if (q > 0.9 || (f.flat && q < f.flat * 0.85)) return false; return put(q > 0.8 ? mixed({ azalea: 0.7, peony: 0.3 }) : i % 3 === 2 ? mixed({ pine: 0.6, wild: 0.5, azalea: 0.6 }) : mixed({ peach: 0.7, pear: 0.35, ginkgo: 0.15, azalea: 0.5 }), x, z); }));
  // mỏm đá trên núi treo: tùng già bám vách
  for (const f of FLOATS) for (const [cx, cz, r] of f.crag ?? []) strew(f.x + cx, f.z + cz, r * 0.92, r * 1.5, 1400, (x, z) => g.slope(x, z) > 0.75 && put('wild', x, z, { steep: 2.5, size: jit(0.7, 1.15) }));
}
/** Hoa dại, dương xỉ, cỏ lau ở các vùng đất mới. */
function wildLands(g: Ground, add: (x: number, z: number, cell: Cell, s: number, t?: [number, number, number]) => void) {
  const M = g.mask, at = (x: number, z: number) => { const k = g.idx(x, z) * 4; return [M[k] / 255, M[k + 1] / 255]; };
  strew(LANDS.thu.x, LANDS.thu.z, LANDS.thu.R, 9000, 60000, (x, z) => { const [d, sh] = at(x, z); if (d < 0.3) return false; const v = jit(0.8, 1.05), b = noise2(x * 0.085 + 3, z * 0.085); if (sh > 0.4) { if (rand() > 0.35 + b) return false; add(x, z, 'fern', jit(0.7, 1.35), [v * 0.85, v, v * 0.8]); return true; } if (b < 0.02) return false; add(x, z, noise2(x * 0.03, z * 0.03) > 0 ? 'grass' : 'violet', jit(0.5, 1.0), [v, v, v]); return true; });
  for (const l of [LANDS.thuoc, LANDS.kiem]) strew(l.x, l.z, l.R, l === LANDS.kiem ? 1800 : 9000, 70000, (x, z) => { const [d] = at(x, z); if (d < 0.3) return false; const a = noise2(x * 0.021 + 31, z * 0.021 + 8), b = noise2(x * 0.085 + 3, z * 0.085), v = jit(0.9, 1.1); if (b < 0.03 + Math.abs(a) * 0.15) return false; add(x, z, l === LANDS.kiem ? 'reed' : a > 0.25 ? 'lily0' : a > 0.05 ? 'cosmos' : a > -0.15 ? 'violet' : 'mum', jit(0.45, 0.8), [v, v, v]); return true; });
  for (const f of FLOATS) strew(f.x, f.z, f.R, f.R * f.R * 0.32, 9000, (x, z) => { const [d] = at(x, z); if (d < 0.25) return false; const a = noise2(x * 0.03, z * 0.03), v = jit(0.92, 1.12); if (noise2(x * 0.1, z * 0.1) < -0.05) return false; add(x, z, a > 0.15 ? 'lily1' : a > -0.12 ? 'daisy' : 'cosmos', jit(0.4, 0.7), [v, v, v]); return true; });
}
