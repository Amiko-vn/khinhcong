import * as THREE from 'three';
import type { Builder, MatName } from '../builder';
import { swordParts } from '../sword';
import { floatTop } from '../lands';
import { kiosk, planted } from '../sites';
import { buildHeaven } from './heaven';
import { FRONT, HEAVEN, HOLD, REGION, YARDS, lay, mark, wildHeight, type Theme } from './regions';
import { kienMoc, MOC, triPath } from './khu';
import { rng } from '../../core/noise';

const V = THREE.Vector3;
/** Vật lớn dựng từ khối 3D riêng (cổng quỷ, tượng ma, xương rồng, cây khô, tinh thể băng, bia mộ), đặt ở đâu trong miền. */
export type PropName = 'quymon' | 'matuong_da' | 'longcot' | 'khocthu' | 'bangtinh' | 'mobia' | 'phuong' | 'nam' | 'sanho' | 'trai' | 'longtru' | 'tauma';
export interface PropSpot { p: PropName; x: number; y: number; z: number; yaw: number; s: number; tilt?: number }
export interface TreeSpot { sp: 'pine' | 'wildpine' | 'peach' | 'pear' | 'maple' | 'camphor' | 'ginkgo' | 'bamboo' | 'willow' | 'azalea' | 'peony' | 'bush'; x: number; y: number; z: number; s: number; yaw: number; tint: [number, number, number] }

const slope = (id: Exclude<Theme, 'thien'>, x: number, z: number) => Math.hypot(wildHeight(id, x + 2, z) - wildHeight(id, x - 2, z), wildHeight(id, x, z + 2) - wildHeight(id, x, z - 2)) / 4;
/** Sàn gỗ ôm trên lưng cành Kiến Mộc: dầm toả tròn, lan can sơn đỏ chừa hai lối dọc cành (trục X), thanh chống tì vào sườn cành. */
function treeDeck(b: Builder) {
  const P = (a: number, d: number, y: number) => new THREE.Vector3(Math.cos(a) * d, y, Math.sin(a) * d), N = 24, da = 6.28318530718 / N; b.cyl('timber', 11.6, 11.6, 0.42, 0, 0.18, 0, N);
  for (let i = 0; i < N; i++) { const a = i * da; b.beam('column', P(a, 11.5, 0.02), P(a + da, 11.5, 0.02), 0.5, 0.62); if (i % 2 === 0) b.beam('timber', P(a, 1.5, -0.08), P(a, 11.3, -0.08), 0.42, 0.5); if (Math.abs(Math.sin(a + da / 2)) > 0.34) for (const y of [1.0, 1.62]) b.beam('column', P(a, 11.2, y), P(a + da, 11.2, y), y > 1.3 ? 0.2 : 0.1, y > 1.3 ? 0.16 : 0.1); if (Math.abs(Math.sin(a)) > 0.3) b.beam('column', P(a, 11.2, 0.5), P(a, 11.2, 1.9), 0.24, 0.24); }
  for (const s of [-1, 1]) for (const x of [-6, 0, 6]) b.beam('column', new THREE.Vector3(x, -0.1, s * (x ? 9.4 : 10.9)), new THREE.Vector3(x * 0.8, -4.6, s * 3.9), 0.5, 0.5);
}
/** Cổng hai tầng mái, bề ngang trong lòng `w`. */
const arch = (b: Builder, w: number, h: number) => {
  for (const s of [-1, 1]) for (const [x, k] of [[w / 2, 1], [w / 2 + 4.6, 0.78]]) { b.cyl('column', 0.62 * k, 0.52 * k, h * k, s * x, -0.8, 0, 12); b.cyl('stone', 1.25 * k, 1.0 * k, 1.7, s * x, -0.8, 0, 8); }
  b.painted(w + 1.6, 0.9, 0.7, 0, h - 1.7, 0, 'x', 4, 2); b.painted(w + 1.0, 0.6, 0.5, 0, h - 3.1, 0, 'x', 4, 0); b.tile = 'glaze'; b.roof(h - 0.8, w / 2 + 3, 2.9, w / 2 + 0.6, 0.15, 2.5, 1.3, true, 2.2);
  for (const s of [-1, 1]) b.at(s * (w / 2 + 2.6), 0, 0, 0, () => { b.painted(4.4, 0.6, 0.5, 0, h * 0.78 - 1.8, 0, 'x', 2, 1); b.roof(h * 0.78 - 1.2, 3.8, 2.3, 1.9, 0.15, 1.7, 1.0, true, 1.6); }); b.tile = 'roof'; for (const s of [-1, 1]) b.lamp(s * w * 0.28, h - 3.2, 0, 1.2);
};
const lantern = (b: Builder, x: number, y: number, z: number, k = 1) => b.at(x, y, z, 0, () => { b.cyl('stone', 0.42 * k, 0.3 * k, 0.5 * k, 0, -0.1, 0, 6); b.cyl('stone', 0.17 * k, 0.15 * k, 1.4 * k, 0, 0.3 * k, 0, 6); b.box('lantern', 0.54 * k, 0.56 * k, 0.54 * k, 0, 1.68 * k, 0); b.lathe('stone', [[0.78, 0], [0.4, 0.3], [0.12, 0.45], [0, 0.78]].map(q => q.map(v => v * k)), 0, 2.2 * k, 0, 6); });
/** Lan can chạy quanh sân tròn, hở lối ra ở các góc `gaps`. */
const circle = (b: Builder, r: number, y: number, gaps: number[], gap = 0.16) => {
  const n = Math.round((r * 6.283) / 2.3); let run: THREE.Vector3[] = []; const end = () => { if (run.length > 1) b.balustrade(run, 0); run = []; };
  for (let i = 0; i <= n; i++) { const a = (i / n) * 6.28318, cut = gaps.some(g => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < gap); if (cut) { end(); continue; } run.push(new V(Math.sin(a) * r, y, Math.cos(a) * r)); } end();
};
const tower = (b: Builder, x: number, y: number, z: number, w: number, tiers: number, yaw = 0) => b.at(x, y, z, yaw, () => { b.tile = 'glaze'; b.hall({ w, d: w, tiers, base: 1.4, fh: 4.4, over: 2.2, shrink: Math.min(1.7, (w * 0.32) / tiers), square: true, roofH: w * 0.62, lamps: tiers }); b.tile = 'roof'; });
/** Cột đá gãy của điện đài xưa. */
const stump = (b: Builder, r: () => number, x: number, y: number, z: number, h: number) => b.at(x, y - 1, z, r() * 3, () => { b.cyl('stone', 1.6, 1.5, 1.7, 0, 0, 0, 8); b.cyl('stone', 1.12, 1.0, h, 0, 1.5, 0, 14); if (h > 8) b.cyl('stone', 1.5, 1.3, 0.8, 0, h + 1.4, 0, 8); });

/** Cất cung điện, cổng, kiếm cắm của một miền vào `b` (gốc toạ độ ở tâm miền), trả về chỗ đặt vật lớn và cây. */
export function furnish(id: Theme, b: Builder): { props: PropSpot[]; trees: TreeSpot[] } {
  const r = rng(id.charCodeAt(1) * 991 + 17), F = FRONT[id], yaw = F.yaw, props: PropSpot[] = [], trees: TreeSpot[] = [];
  if (id === 'thien') {
    const f = HEAVEN[0]; b.at(f.x, f.top, f.z, yaw, () => {
      b.box('pave', 104, 3.2, 118, 0, -3, 4); b.tile = 'glaze'; b.at(0, 0.2, -30, 0, () => b.hall({ w: 48, d: 30, tiers: 4, base: 4.6, fh: 6, over: 3.6, shrink: 3.6, rail: true, lamps: 2 }));
      for (const s of [-1, 1]) { b.at(s * 38, 0.2, 14, (s * -Math.PI) / 2, () => b.hall({ w: 26, d: 13, tiers: 2, base: 1.4, fh: 4.6, shrink: 2.8, lamps: 1 })); b.at(s * 40, 0.2, -36, 0, () => b.hall({ w: 12, d: 12, tiers: 4, base: 1.4, fh: 4.2, shrink: 1.2, square: true, roofH: 8, lamps: 4 })); }
      b.tile = 'roof'; b.at(0, 0.2, 60, 0, () => arch(b, 15, 13)); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) lantern(b, s * 10, 0.2, 2 + i * 8, 1.35);
      for (const s of [-1, 1]) { const line = (p: number[], q: number[]) => { const A = new V(p[0], 0.22, p[1]), B = new V(q[0], 0.22, q[1]), n = Math.round(A.distanceTo(B) / 2.3); return Array.from({ length: n + 1 }, (_, i) => A.clone().lerp(B, i / n)); }; b.balustrade(line([s * 51.4, -54], [s * 51.4, 42]), 0); b.balustrade(line([s * 51.4, 51], [s * 51.4, 62.4]), 0); b.balustrade(line([s * 16, 62.4], [s * 51.4, 62.4]), 0); } for (const s of [-1, 1]) b.balustrade(Array.from({ length: 21 }, (_, i) => new V(s * (4.5 + (i / 20) * 46.9), 0.22, -54.4)), 0); // hở hai bên và phía sau để ra các cầu mây
      for (const [x0, z0, x1, z1] of [[-51, 46.5, -86, 38], [-85, 37, -148, 62.3], [51, 46.5, 88, 15], [87, 13, 138, 20], [0, -54, 3.8, -150.4], [0, 62, -8.1, 132.6]]) b.at((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), () => b.box('pave', 6.4, 1, Math.hypot(x1 - x0, z1 - z0) + 1, 0, -0.94, 0));
    });
    HEAVEN.slice(1, 6).forEach((g, i) => b.at(g.x, g.top + 0.1, g.z, Math.atan2(-g.x, -g.z), () => (i % 2 ? kiosk(b, 1.15) : (b.cyl('pave', 19, 18.4, 3, 0, -2.6, 0, 8), circle(b, 17.4, 0.42, [0], 0.24), tower(b, 0, 0.3, -2, 14, 3 + (i >> 1))))));
    const free = buildHeaven(b); for (const [k, g] of HEAVEN.entries()) for (let i = 0, t = 0; i < (k ? 5 + g.R / 9 : 34) && t < 400; t++) { const a = r() * 6.283, d = Math.sqrt(r()) * g.R * 0.9, x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d, y = floatTop(g, x, z); if (y < 0 || !free(k, x, z)) continue; trees.push({ sp: r() < 0.6 ? 'pine' : 'wildpine', x, y: y - 0.15, z, s: 0.85 + r() * 0.7, yaw: r() * 6.28, tint: [1, 1, 1] }); i++; }
    return { props, trees };
  }
  const H = (x: number, z: number) => wildHeight(id, x, z), Y = YARDS[id], at = (i: number) => { const p = lay(id, Y[i].t, Y[i].s); return { ...p, h: Y[i].h, r: Y[i].r }; };
  /** Rải vật ngẫu nhiên: thử tối đa `n * 40` chỗ, chỗ nào `ok` thì đặt. */
  const scatter = (n: number, put: (x: number, y: number, z: number, sl: number) => boolean) => { for (let i = 0, t = 0; i < n && t < n * 40; t++) { const a = r() * 6.283, d = Math.sqrt(r()) * REGION[id].R * 0.93, x = Math.cos(a) * d, z = Math.sin(a) * d, y = H(x, z); if (y < 4) continue; if (put(x, y, z, slope(id, x, z))) i++; } };
  const clear = (x: number, z: number, m: number) => Y.every((y, i) => { const p = at(i); return Math.hypot(x - p.x, z - p.z) > y.r + m; });
  if (id === 'huyet') {
    b.at(0, HOLD.h, 0, yaw, () => {
      b.cyl('pave', 61, 60, 3, 0, -2.7, 0, 48); b.tile = 'glaze'; b.at(0, 0.3, -20, 0, () => b.hall({ w: 40, d: 24, tiers: 4, base: 4.4, fh: 5.4, over: 3.4, shrink: 2.9, rail: true, lamps: 2 })); b.tile = 'roof';
      for (const s of [-1, 1]) { tower(b, s * 38, 0.3, -20, 11, 5); tower(b, s * 41, 0.3, 14, 8, 3); } circle(b, 59.4, 0.32, [0], 0.15); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) lantern(b, s * 8.4, 0.3, 6 + i * 9, 1.5);
    });
    const g = lay(id, 292, 0); props.push({ p: 'quymon', x: g.x, y: H(g.x, g.z) - 0.6, z: g.z, yaw, s: 44 }); for (const s of [-1, 1]) { const p = lay(id, 40, s * 34); props.push({ p: 'matuong_da', x: p.x, y: HOLD.h + 0.2, z: p.z, yaw: yaw - s * 0.5, s: 19 }); const q = lay(id, 330, s * 30); props.push({ p: 'matuong_da', x: q.x, y: H(q.x, q.z) - 0.6, z: q.z, yaw: yaw - s * 0.3, s: 24 }); }
    for (let t = 90; t < 285; t += 24) for (const s of [-1, 1]) { const p = lay(id, t, s * 7.6); b.at(p.x, H(p.x, p.z), p.z, yaw, () => { b.cyl('stone', 0.9, 0.7, 5.6, 0, -1.4, 0, 6); b.box('lantern', 0.95, 1.0, 0.95, 0, 4.2, 0); b.lathe('stone', [[1.35, 0], [0.7, 0.5], [0.2, 0.8], [0, 1.5]], 0, 5.15, 0, 6); }); }
    scatter(58, (x, y, z, sl) => { if (sl > 0.7 || mark > 0.05 || !clear(x, z, 4) || Math.hypot(x, z) < 300) return false; props.push({ p: 'khocthu', x, y: y - 0.5, z, yaw: r() * 6.28, s: 7 + r() * 9 }); return true; });
    for (const i of [2, 3]) { const p = at(i); b.at(p.x, p.h, p.z, Math.atan2(p.x, p.z), () => { b.cyl('pave', 17, 16.4, 2.4, 0, -2.1, 0, 8); tower(b, 0, 0.2, -8, 9, 3); for (const s of [-1, 1]) lantern(b, s * 9, 0.2, 8, 1.4); }); }
  } else if (id === 'minh') {
    const T = at(0); b.at(T.x, T.h, T.z, yaw, () => {
      b.cyl('pave', 50, 49, 3, 0, -2.7, 0, 40); b.at(0, 0.3, -16, 0, () => b.hall({ w: 34, d: 20, tiers: 3, base: 3.4, fh: 5, over: 3.2, shrink: 3.8, rail: true, lamps: 1 })); for (const s of [-1, 1]) { tower(b, s * 33, 0.3, -12, 9, 6); for (let i = 0; i < 5; i++) lantern(b, s * 7, 0.3, 4 + i * 8, 1.3); } circle(b, 48.4, 0.32, [0], 0.2);
    });
    for (let t = -170; t < 440; t += 76) { const s = Math.sin(t * 0.0125 + 0.6) * 74, p = lay(id, t, s), y = H(p.x, p.z), c = Math.cos(t * 0.0125 + 0.6) * 0.92; if (y < 2) continue; b.at(p.x, y, p.z, yaw - Math.atan(c) * 0.9, () => arch(b, 9.5, 9)); }
    scatter(92, (x, y, z, sl) => { if (sl > 0.32 || y > 24 || y < 5 || !clear(x, z, -10)) return false; const k = 3.4 + r() * 2.2; props.push({ p: 'mobia', x, y: y - 0.25, z, yaw: yaw + (r() - 0.5) * 1.6, s: k, tilt: (r() - 0.5) * 0.22 }); return true; });
    scatter(120, (x, y, z, sl) => { if (sl > 0.55 || y < 5 || !clear(x, z, -4)) return false; props.push({ p: 'khocthu', x, y: y - 0.4, z, yaw: r() * 6.28, s: 6 + r() * 10 }); return true; });
    scatter(80, (x, y, z, sl) => { if (sl > 0.4 || y > 22) return false; lantern(b, x, y, z, 1.1); return true; });
  } else if (id === 'bang') {
    const T = at(0); b.at(T.x, T.h, T.z, yaw, () => {
      b.cyl('pave', 60, 59, 4, 0, -3.7, 0, 48); b.tile = 'glaze'; b.at(0, 0.3, -20, 0, () => b.hall({ w: 38, d: 23, tiers: 4, base: 4.2, fh: 5.6, over: 3.5, shrink: 2.8, rail: true, lamps: 1 })); for (const s of [-1, 1]) b.at(s * 36, 0.3, 6, (s * -Math.PI) / 2, () => b.hall({ w: 22, d: 12, tiers: 2, base: 1.4, fh: 4.4, shrink: 2.6, lamps: 1 })); b.tile = 'roof';
      circle(b, 58.4, 0.32, [0], 0.17); b.at(0, 0.3, 52, 0, () => arch(b, 13, 11)); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) lantern(b, s * 8, 0.3, 2 + i * 9, 1.4);
    });
    { const P = at(1); for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283 + r() * 0.2, d = 96 + r() * 26, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (z * F.z + x * F.x < 110) continue; props.push({ p: 'bangtinh', x, y: H(x, z) - 1.4, z, yaw: r() * 6.28, s: 9 + r() * 16, tilt: (r() - 0.5) * 0.3 }); } }
    scatter(86, (x, y, z, sl) => { if (sl > 1.3 || !clear(x, z, -2)) return false; props.push({ p: 'bangtinh', x, y: y - 1, z, yaw: r() * 6.28, s: 5 + r() ** 2 * 20, tilt: (r() - 0.5) * 0.4 }); return true; });
    scatter(230, (x, y, z, sl) => { if (sl > 0.75 || y > 220 || !clear(x, z, 3)) return false; trees.push({ sp: r() < 0.5 ? 'pine' : 'wildpine', x, y: y - 0.3, z, s: 0.9 + r() * 0.9, yaw: r() * 6.28, tint: [2.2, 2.7, 3.4] }); return true; });
  } else if (id === 'tri') {
    const T = at(0), put = (t: number, s: number, fn: (x: number, y: number, z: number) => void) => { const p = lay(id, t, s); fn(p.x, H(p.x, p.z), p.z); };
    b.at(T.x, T.h, T.z, yaw, () => { // Dao Trì Cung trên bậc cao nhất
      b.cyl('pave', 54, 53, 4, 0, -3.7, 0, 48); b.tile = 'glaze'; b.at(0, 0.3, -20, 0, () => b.hall({ w: 40, d: 24, tiers: 4, base: 4.2, fh: 5.6, over: 3.6, shrink: 3.0, rail: true, lamps: 2 }));
      for (const s of [-1, 1]) { b.at(s * 35, 0.3, 8, (s * -Math.PI) / 2, () => b.hall({ w: 22, d: 12, tiers: 2, base: 1.4, fh: 4.4, shrink: 2.6, lamps: 1 })); tower(b, s * 36, 0.3, -24, 10, 4); } b.tile = 'roof';
      circle(b, 52.4, 0.32, [0], 0.16); b.at(0, 0.3, 46, 0, () => arch(b, 13, 11)); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) lantern(b, s * 8, 0.3, 6 + i * 9, 1.4);
    });
    for (const s of [-1, 1]) { const p = lay(id, -148 + 30, s * 17); props.push({ p: 'phuong', x: p.x, y: T.h + 0.2, z: p.z, yaw: yaw - s * 0.35, s: 13 }); }
    for (const t of [372, 196, 24]) put(t, triPath(t), (x, y, z) => b.at(x, y, z, yaw, () => { b.box('pave', 26, 5, 7, 0, -4.75, 0); arch(b, 10, 9.5); })); // ba cổng trên lối đá
    for (let t = -80; t < 440; t += 22) for (const s of [-1, 1]) put(t, triPath(t) + s * 5.2, (x, y, z) => { if (y > 1.5) lantern(b, x, y, z, 1.15); });
    { const P = at(1); b.at(P.x, P.h, P.z, yaw, () => kiosk(b, 1.1)); for (let i = 0; i < 26; i++) { const a = i * 2.399, d = 13 + Math.sqrt(i / 26) * 25, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; trees.push({ sp: 'peach', x, y: H(x, z) - 0.2, z, s: 1.25 + r() * 0.55, yaw: r() * 6.28, tint: [1, 1, 1] }); } } // vườn bàn đào
    { const P = at(2); b.at(P.x, P.h, P.z, yaw, () => kiosk(b, 1.25)); } { const P = at(3); b.cyl('pave', 17, 16.4, 2.4, P.x, P.h - 2.1, P.z, 8); tower(b, P.x, P.h + 0.2, P.z, 12, 5, yaw); }
    { let n = 0; scatter(7, (x, y, z, sl) => { if (mark < 0.9 || sl > 0.03 || y > 110 || props.some(q => q.p === 'phuong' && Math.hypot(q.x - x, q.z - z) < 50) || !clear(x, z, 16)) return false; if (n++ % 2) b.at(x, y, z, r() * 6.28, () => kiosk(b, 0.72)); else props.push({ p: 'phuong', x, y: y - 0.5, z, yaw: Math.atan2(F.x, F.z) + (r() - 0.5), s: 7 + r() * 3 }); return true; }); } // đình nhỏ và tượng phượng đứng giữa ao
    scatter(430, (x, y, z, sl) => { if (mark > 0.04 || sl > 0.8 || !clear(x, z, 2)) return false; const t = x * F.x + z * F.z, s = z * F.x - x * F.z; if (Math.abs(s - triPath(t)) < 8 && t > -150) return false; const k = r(), high = y > 130 || Math.abs(s) > 340; trees.push({ sp: high ? (k < 0.55 ? 'wildpine' : k < 0.8 ? 'pine' : 'peach') : k < 0.40 ? 'peach' : k < 0.56 ? 'pear' : k < 0.72 ? 'azalea' : k < 0.84 ? 'willow' : 'bush', x, y: y - 0.25, z, s: 0.85 + r() * 0.75, yaw: r() * 6.28, tint: [1, 1, 1] }); return true; });
  } else if (id === 'moc') {
    const K = kienMoc(H), far = (x: number, z: number) => Math.hypot(x, z);
    { const P = at(0); b.at(P.x, P.h, P.z, yaw, () => { b.cyl('pave', 27, 26, 3, 0, -2.7, 0, 24); circle(b, 25.4, 0.32, [0, Math.PI], 0.3); b.at(0, 0.3, -4, 0, () => kiosk(b, 1.2)); b.at(0, 0.3, 22, 0, () => arch(b, 9.5, 9)); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) lantern(b, s * 15, 0.3, -8 + i * 9, 1.3); }); } // tế đàn trước gốc cây thần
    for (const [x, y, z, a] of K.decks) b.at(x, y, z, -a, () => { treeDeck(b); b.at(0, 0.6, 0, 0, () => kiosk(b, 0.78)); for (const s of [-1, 1]) { lantern(b, 9.4, 0.6, s * 3.2, 0.9); lantern(b, -9.4, 0.6, s * 3.2, 0.9); } }); // đình trên cành lớn
    for (const i of [1, 2, 3]) { const p = at(i); b.at(p.x, p.h, p.z, Math.atan2(p.x, p.z), () => { b.cyl('pave', 18, 17.4, 2.4, 0, -2.1, 0, 10); tower(b, 0, 0.2, -8, 9, 3); for (const s of [-1, 1]) lantern(b, s * 9, 0.2, 8, 1.4); for (let k = 0; k < 7; k++) { const a = 0.9 + (k / 6) * 4.5; stump(b, r, Math.sin(a) * 23, 0, Math.cos(a) * 23, 3 + r() * 7); } }); }
    { const P = at(4); for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283; props.push({ p: 'nam', x: P.x + Math.cos(a) * 23, y: H(P.x + Math.cos(a) * 23, P.z + Math.sin(a) * 23) - 0.4, z: P.z + Math.sin(a) * 23, yaw: r() * 6.28, s: 9 + r() * 7 }); } } // vòng nấm thần
    const roots = K.limbs.filter(l => l.kind === 're').flatMap(l => l.at), off = (x: number, z: number) => roots.every(p => Math.hypot(p[0] - x, p[2] - z) > 9);
    scatter(84, (x, y, z, sl) => { if (sl > 0.55 || mark > 0 || far(x, z) < 66 || far(x, z) > 360 || !clear(x, z, 2) || !off(x, z)) return false; props.push({ p: 'nam', x, y: y - 0.4, z, yaw: r() * 6.28, s: 2.6 + r() ** 2 * 12 }); return true; });
    scatter(1040, (x, y, z, sl) => { if (sl > 0.9 || mark > 0.2 || far(x, z) < 70 || !clear(x, z, 2) || !off(x, z)) return false; const k = r(), edge = far(x, z) > 250, tall = k < (edge ? 0.64 : 0.38); trees.push({ sp: tall ? 'camphor' : k < 0.84 ? 'bush' : k < 0.92 ? 'azalea' : 'wildpine', x, y: y - 0.3, z, s: tall ? 1.3 + r() * r() * 1.7 : 0.9 + r() * 0.9, yaw: r() * 6.28, tint: [0.88, 1.06, 0.80] }); return true; });
    void MOC;
  } else if (id === 'hai') {
    /** Rải vật dưới đáy hố, tránh lối đi và các sân. */
    const deep = (n: number, d0: number, d1: number, m: number, put: (x: number, y: number, z: number) => void) => { for (let i = 0, t = 0; i < n && t < n * 40; t++) { const a = r() * 6.283, d = d0 + Math.sqrt(r()) * (d1 - d0), x = Math.cos(a) * d, z = Math.sin(a) * d, y = H(x, z); if (mark > 0.25 || y > -62 || slope(id, x, z) > 0.8 || !clear(x, z, m)) continue; const T = x * F.x + z * F.z, S = z * F.x - x * F.z; if (T > 0 && Math.abs(S) < 15 + m) continue; put(x, y, z); i++; } };
    const T = at(0); b.at(T.x, T.h, T.z, yaw, () => { // Thuỷ Tinh Cung
      b.cyl('pave', 60, 59, 5, 0, -4.7, 0, 48); b.tile = 'glaze'; b.at(0, 0.3, -20, 0, () => b.hall({ w: 42, d: 25, tiers: 4, base: 4.4, fh: 5.6, over: 3.7, shrink: 3.0, rail: true, lamps: 3 }));
      for (const s of [-1, 1]) { tower(b, s * 40, 0.3, -18, 11, 5); b.at(s * 38, 0.3, 14, (s * -Math.PI) / 2, () => b.hall({ w: 24, d: 12, tiers: 2, base: 1.4, fh: 4.4, shrink: 2.6, lamps: 2 })); } b.tile = 'roof'; circle(b, 58.4, 0.32, [0], 0.17); b.at(0, 0.3, 53, 0, () => arch(b, 14, 12)); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) lantern(b, s * 8.5, 0.3, 4 + i * 10, 1.5);
    });
    for (const s of [-1, 1]) for (const t of [6, 30]) { const p = lay(id, t, s * 17); props.push({ p: 'longtru', x: p.x, y: T.h + 0.1, z: p.z, yaw: yaw - s * 0.5, s: 19 }); } // cột rồng trước điện, rồi hai hàng dọc đường vào
    for (let t = 84; t < 176; t += 23) for (const s of [-1, 1]) { const p = lay(id, t, s * (Math.abs(t - 122) < 34 ? 24 : 12)), y = H(p.x, p.z); if (mark < 0.3) props.push({ p: 'longtru', x: p.x, y: y - 0.4, z: p.z, yaw: yaw - s * 1.2, s: 15 }); }
    { const P = at(1); b.cyl('pave', 21, 20.4, 2.4, P.x, P.h - 2.1, P.z, 8); } for (const i of [2, 3]) { const P = at(i); b.cyl('pave', 20, 19.4, 2.4, P.x, P.h - 2.1, P.z, 8); props.push({ p: 'trai', x: P.x, y: P.h + 0.2, z: P.z, yaw: Math.atan2(-P.x, -P.z), s: 12 }); b.at(P.x, P.h + 0.3, P.z, 0, () => { for (let k = 0; k < 6; k++) lantern(b, Math.cos(k * 1.047) * 16, 0, Math.sin(k * 1.047) * 16, 1.3); }); }
    for (const [t, s, k, a] of [[-118, 66, 40, 0.8], [66, -104, 34, 2.4], [-96, -84, 27, 4.0]]) { const p = lay(id, t, s); props.push({ p: 'tauma', x: p.x, y: H(p.x, p.z) - k * 0.05, z: p.z, yaw: yaw + a, s: k, tilt: 0.06 }); }
    const ship = (x: number, z: number) => props.some(q => q.p === 'tauma' && Math.hypot(q.x - x, q.z - z) < q.s * 0.55);
    deep(96, 60, 176, 3, (x, y, z) => { if (!ship(x, z)) props.push({ p: 'sanho', x, y: y - 0.5, z, yaw: r() * 6.28, s: 3.5 + r() ** 2 * 15 }); }); deep(16, 64, 166, 6, (x, y, z) => { if (!ship(x, z)) props.push({ p: 'trai', x, y: y - 0.4, z, yaw: r() * 6.28, s: 2.2 + r() * 3.4, tilt: (r() - 0.5) * 0.2 }); });
    for (const [t, s] of [[238, 0], [-238, 0], [0, 238], [0, -238]]) { const p = lay(id, t, s); b.at(p.x, 1.9, p.z, Math.atan2(p.x, p.z), () => { b.cyl('pave', 19, 18, 8, 0, -7.7, 0, 12); b.at(0, 0.3, 0, 0, () => arch(b, 14, 15)); for (const q of [-1, 1]) lantern(b, q * 14, 0.3, 0, 1.6); }); } // bốn Long Môn trên vành san hô, chỗ nghỉ chân trước khi nhảy xuống
    scatter(70, (x, y, z, sl) => { if (sl > 0.9 || y < 9) return false; trees.push({ sp: r() < 0.7 ? 'wildpine' : 'bush', x, y: y - 0.3, z, s: 0.7 + r() * 0.6, yaw: r() * 6.28, tint: [0.95, 1.0, 0.92] }); return true; });
  } else {
    const giant = (x: number, z: number, len: number, w: number, lean: number, a: number, sink = 0.24) => { const q = swordParts(len, w, w * 0.2), m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, a, 0, 'YXZ')).setPosition(x, H(x, z) + len * (1 - sink), z); for (const [g, k] of [[q.blade, 'steel'], [q.guard, 'bronze'], [q.grip, 'ridge'], [q.pommel, 'bronze']] as [THREE.BufferGeometry, MatName][]) b.add(k, g.applyMatrix4(m)); };
    { const p = lay(id, -8, 0); giant(p.x, p.z, 104, 6.4, 0.13, yaw + 0.5, 0.2); } for (let i = 0; i < 11; i++) { const a = i * 0.571 + r() * 0.3, d = 74 + r() * 46; giant(Math.cos(a) * d, Math.sin(a) * d, 24 + r() * 26, 1.7 + r() * 1.3, (r() - 0.5) * 0.6, r() * 6.28); }
    scatter(26, (x, y, z, sl) => { if (sl > 0.5 || Math.hypot(x, z) < 130 || !clear(x, z, 4)) return false; giant(x, z, 14 + r() * 24, 1.1 + r() * 1.3, (r() - 0.5) * 0.8, r() * 6.28); return true; });
    scatter(300, (x, y, z, sl) => { if (sl > 0.6 || r() > 1.25 - Math.hypot(x, z) / 420) return false; const k = 0.9 + r() ** 3 * 2.6, len = 1.6 * k; planted(b, x, y + len * (0.55 + r() * 0.25), z, r() * 6.283, (r() - 0.5) * 0.8, len, 0.09 * k, 0.021 * k, r() < 0.5 ? ['bronze', 'bronze', 'rope'] : ['ridge', 'bronze', 'rope'], false); return true; });
    for (const [t, s, k, a] of [[232, -96, 58, 0.6], [-120, 236, 74, 2.2], [20, -330, 64, 4.1], [330, 120, 46, 5.2]]) { const p = lay(id, t, s); props.push({ p: 'longcot', x: p.x, y: H(p.x, p.z) - k * 0.03, z: p.z, yaw: yaw + a, s: k }); }
    const T = at(1); b.at(T.x, T.h, T.z, yaw, () => { // phế thành của ma tướng
      b.cyl('pave', 46, 45, 3, 0, -2.7, 0, 32); b.at(0, 0.3, -18, 0, () => b.hall({ w: 30, d: 18, tiers: 2, base: 3.2, fh: 6, over: 3, shrink: 4.4, lamps: 0 })); for (const s of [-1, 1]) { b.box('wall', 3, 11, 34, s * 42, -2, -8); b.box('wall', 3, 6.5, 14, s * 42, -2, 17); b.box('pave', 12, 15, 12, s * 40, -2, -29); for (let i = 0; i < 4; i++) stump(b, r, s * 11, 0.4, 2 + i * 10, 4 + r() * 9); }
    });
    for (const i of [2, 3]) { const p = at(i); for (let k = 0; k < 11; k++) { const a = (k / 11) * 6.283; if (r() < 0.2) continue; stump(b, r, p.x + Math.cos(a) * p.r * 0.86, H(p.x + Math.cos(a) * p.r * 0.86, p.z + Math.sin(a) * p.r * 0.86), p.z + Math.sin(a) * p.r * 0.86, 3 + r() * 9); } }
    scatter(22, (x, y, z, sl) => { if (sl > 0.5 || Math.hypot(x, z) < 150) return false; props.push({ p: 'khocthu', x, y: y - 0.4, z, yaw: r() * 6.28, s: 5 + r() * 6 }); return true; });
  }
  return { props, trees };
}
