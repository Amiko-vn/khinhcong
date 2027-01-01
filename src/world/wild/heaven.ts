import * as THREE from 'three';
import { taperTube, type Builder } from '../builder';
import { rim } from '../lands';
import { kiosk, planted } from '../sites';
import { FRONT, HEAVEN, ISLE, REGION, SPANS } from './regions';
import { rng } from '../../core/noise';

/** Các đảo của tông môn Thiên Cung: cầu mây, Tiếp Dẫn Đài, Ngoại Môn, Đăng Tiên Đài, Bách Thảo Nhai, Vấn Thiên Các. Dựng ở luồng nền; luồng chính chỉ mượn các toạ độ. */
const V = THREE.Vector3, FY = FRONT.thien.yaw, to = (a: number, b: number) => Math.atan2(HEAVEN[b].x - HEAVEN[a].x, HEAVEN[b].z - HEAVEN[a].z);
/** Mỗi đảo ngoảnh về đâu: Tiếp Dẫn Đài ngoảnh ra biển đón khách; các đảo khác ngoảnh về cây cầu dẫn tới mình. */
export const FACE: Record<number, number> = { [ISLE.cung]: FY, [ISLE.tiep]: FY, [ISLE.ngoai]: to(ISLE.ngoai, ISLE.cung), [ISLE.dai]: to(ISLE.dai, ISLE.cung), [ISLE.thao]: to(ISLE.thao, ISLE.ngoai), [ISLE.van]: to(ISLE.van, ISLE.cung) };
/** Điểm trên đảo `i`: `z` là ra phía trước mặt, `x` là sang trái của người đứng nhìn ra; trả về toạ độ thế giới. */
export const on = (i: number, x: number, y: number, z: number) => { const f = HEAVEN[i], a = FACE[i], S = Math.sin(a), C = Math.cos(a); return new V(REGION.thien.x + f.x + x * C + z * S, f.top + y, REGION.thien.z + f.z - x * S + z * C); };
/** Đăng Tiên Đài: giữa đài ở `z`, bán kính mặt đài, cao hơn sân mấy mét; `seat`: hàng ghế đá đầu tiên cách tâm đài bao xa, mỗi bậc rộng và cao mấy mét. */
export const RING = { z: -4, r: 17, h: 1.08, seat: 25.5, step: [2.6, 0.55], rows: 4 };
/** Trắc Linh Trụ đứng giữa Tiếp Dẫn Đài. */
/** Ba luống linh thảo ở Bách Thảo Nhai: x, z, hướng. */
export const PLOTS: [number, number, number][] = [[-9, 3, 0.2], [-11, -6, 0.1], [-2, -12, -0.2]];
export const PILLAR = { z: -12, r: 8.4, h: 0.76 };

const lantern = (b: Builder, x: number, y: number, z: number, k = 1) => b.at(x, y, z, 0, () => { b.cyl('stone', 0.42 * k, 0.3 * k, 0.5 * k, 0, -0.1, 0, 6); b.cyl('stone', 0.17 * k, 0.15 * k, 1.4 * k, 0, 0.3 * k, 0, 6); b.box('lantern', 0.54 * k, 0.56 * k, 0.54 * k, 0, 1.68 * k, 0); b.lathe('stone', [[0.78, 0], [0.4, 0.3], [0.12, 0.45], [0, 0.78]].map(q => q.map(v => v * k)), 0, 2.2 * k, 0, 6); });
/** Cột hoa biểu: thân đá quấn đai vàng, đỉnh là đài sen nâng hạt châu. */
const pylon = (b: Builder, x: number, z: number, h: number, k = 1) => b.at(x, 0, z, 0, () => {
  b.lathe('stone', [[1.5, -1], [1.5, 0.35], [1.28, 0.5], [1.28, 0.95], [0.98, 1.2], [0.78, 1.5], [0.70, h - 1.3], [0.86, h - 0.9], [1.15, h - 0.4], [1.15, h - 0.1], [0, h]].map(q => [q[0] * k, q[1]]), 0, 0, 0, 16);
  for (const t of [0.16, 0.46, 0.8]) b.lathe('gold', [[0.72, 0], [0.90, 0.07], [0.92, 0.3], [0.72, 0.38]].map(q => [q[0] * k, q[1]]), 0, h * t + 0.8, 0, 16, false);
  for (let i = 0; i < 4; i++) b.at(0, h - 0.9, 0, (i * Math.PI) / 2 + 0.785, () => { const r = 1.6 * k; b.add('gold', taperTube([new V(0, 0, 0.5 * k), new V(0, 0.05, r * 0.6), new V(0, 0.35, r), new V(0, 0.95, r * 1.12)], [0.15 * k, 0.13 * k, 0.09 * k, 0.02], 6), false); });
  b.lathe('gold', [[0.2, 0], [0.55, 0.12], [0.72, 0.4], [0.5, 0.42], [0.3, 0.2]].map(q => q.map(v => v * k)), 0, h, 0, 12, false); b.add('lantern', new THREE.SphereGeometry(0.46 * k, 16, 12).translate(0, h + 0.72 * k, 0), false);
});
/** Lan can vòng tròn, hở ở các góc `gaps` (radian, nửa bề rộng). */
const circle = (b: Builder, r: number, y: number, z: number, gaps: [number, number][]) => {
  const n = Math.round((r * 6.283) / 2.3), cut = (a: number) => gaps.some(([g, w]) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < w); let run: THREE.Vector3[] = []; const end = () => { if (run.length > 1) b.balustrade(run, 0); run = []; }; const a0 = gaps[0]?.[0] ?? 0;
  for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * 6.28318; if (cut(a)) end(); else run.push(new V(Math.sin(a) * r, y, z + Math.cos(a) * r)); } end();
};
/** Nền tròn nhiều bậc thấp, bước lên được. Mỗi bậc cao 0,32 m. */
const dais = (b: Builder, r: number, n: number, z: number, seg = 48) => { for (let i = 0; i < n; i++) { const q = r + (n - 1 - i) * 0.72, d = i ? 0 : 2; b.cyl(i === n - 1 ? 'pave' : 'stone', q + 0.05, q, 0.32 + d, 0, i * 0.32 - d, z, seg); } };
/** Đường lát đá, mặt đường cao hơn cỏ vài phân. */
const road = (b: Builder, x0: number, z0: number, x1: number, z1: number, w: number) => { const l = Math.hypot(x1 - x0, z1 - z0); b.at((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), () => { b.box('pave', w, 1, l, 0, -0.94, 0); for (const s of [-1, 1]) b.box('stone', 0.34, 1, l, s * (w / 2 + 0.1), -0.90, 0); }); };
/** Nhà thường, mái ngói. */
const cot = (b: Builder, x: number, z: number, yaw: number, w: number, d: number, lamps = 1) => b.at(x, 0.05, z, yaw, () => b.hall({ w, d, tiers: 1, base: 0.6, fh: 3.3, over: 1.6, lamps }));
/** Cọc gỗ tập chưởng, có ba tay đòn. */
const dummy = (b: Builder, x: number, z: number, yaw: number) => b.at(x, 0, z, yaw, () => { b.cyl('timber', 0.20, 0.17, 2.0, 0, -0.1, 0, 10); b.cyl('rope', 0.22, 0.22, 0.34, 0, 1.15, 0, 10, false); b.cyl('stone', 0.5, 0.42, 0.3, 0, -0.1, 0, 10); for (const [y, a] of [[1.55, 0.5], [1.52, -0.5], [0.95, 0]]) b.beam('timber', new V(0, y, 0), new V(Math.sin(a) * 0.62, y + 0.05, Math.cos(a) * 0.62), 0.075, 0.075); });
/** Từ tâm đảo `i` đi về phía đảo `j` bao xa thì tới đầu cầu. */
export const edge = (i: number, j: number) => { const A = HEAVEN[i], B = HEAVEN[j]; return rim(A, Math.atan2(B.z - A.z, B.x - A.x)) * 0.9; };
/** Đường từ cách tâm đảo `i` chừng `d0` mét tới đầu cầu sang đảo `j`, tính trong khung của đảo `i`. */
const path = (b: Builder, i: number, j: number, d0: number, w: number) => { const a = to(i, j) - FACE[i], d1 = edge(i, j) + 0.6, S = Math.sin(a), C = Math.cos(a); road(b, S * d0, C * d0, S * d1, C * d1, w); };
const gold = (b: Builder, fn: () => void) => { b.tile = 'glaze'; fn(); b.tile = 'roof'; };

/** Cất tông môn Thiên Cung vào `b`, gốc toạ độ ở tâm miền. Trả về hàm cho biết trên đảo `k` chỗ (x, z) có được mọc cây không. */
export function buildHeaven(b: Builder): (k: number, x: number, z: number) => boolean {
  const r = rng(4099), isle = (i: number, fn: () => void) => { const f = HEAVEN[i]; b.at(f.x, f.top, f.z, FACE[i], fn); };
  // cầu mây: mặt cầu lát đá, lan can hai bên, dầm vòm dưới bụng, không có chân; đầu cầu là hai cột hoa biểu
  for (const [i, j, up] of SPANS) {
    const A = HEAVEN[i], B = HEAVEN[j], a = Math.atan2(B.z - A.z, B.x - A.x), end = (f: typeof A, g: number, k: number) => { const d = rim(f, g) * k; return new V(f.x + Math.cos(g) * d, f.top + 0.06, f.z + Math.sin(g) * d); }, p = end(A, a, 0.9), q = end(B, a + Math.PI, 0.9), L = p.distanceTo(q);
    const c = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, n) => { const t = n / 12, o = p.clone().lerp(q, t); o.y = p.y + (q.y - p.y) * t * t * (3 - 2 * t) + Math.sin(Math.PI * t) ** 2 * up; return o; })), side = new V(-Math.sin(a), 0, Math.cos(a)), m = Math.round(L / 3);
    b.walkway(c, 6.4, () => 0, { stilts: false }); for (const o of [p, q]) for (const s of [-1, 1]) b.at(o.x + side.x * s * 4.3, o.y - 0.1, o.z + side.z * s * 4.3, 0, () => pylon(b, 0, 0, 6.2, 0.72));
    const rib = Array.from({ length: m + 1 }, (_, n) => { const o = c.getPointAt(n / m); return o.setY(o.y - 0.95 - Math.sin((n / m) * Math.PI) * 0.4); }); for (const s of [-1, 1]) b.add('stone', taperTube(rib.map(o => o.clone().addScaledVector(side, s * 2.1)), rib.map((_, n) => 0.42 + 0.36 * Math.abs(Math.cos((n / m) * Math.PI))), 6), false);
  }
  // Tiếp Dẫn Đài: sơn môn nhìn ra biển mây, sân đo linh căn, hai dãy nhà chờ
  isle(ISLE.tiep, () => {
    road(b, 0, 46, 0, 23, 9); path(b, ISLE.tiep, ISLE.cung, 30.5, 6.4); b.cyl('pave', 27.6, 27.4, 2.2, 0, -2.08, -4, 56); circle(b, 26.8, 0.12, -4, [[0, 0.30], [Math.PI, 0.20]]);
    b.at(0, 0.12, 27, 0, () => {
      for (const s of [-1, 1]) for (const [x, k] of [[6.6, 1], [11.6, 0.78]]) { b.cyl('column', 0.66 * k, 0.56 * k, 12 * k, s * x, -0.8, 0, 14); b.lathe('stone', [[1.45 * k, -0.8], [1.45 * k, 0.5], [1.1 * k, 0.8], [0.7 * k, 1.15]], s * x, 0, 0, 12); b.lathe('gold', [[0.60 * k, 0], [0.74 * k, 0.1], [0.74 * k, 0.45], [0.60 * k, 0.55]], s * x, 8.1 * k, 0, 14, false); }
      b.painted(15, 1.0, 0.8, 0, 9.9, 0, 'x', 4, 2); b.painted(14.2, 0.6, 0.5, 0, 8.5, 0, 'x', 4, 0); gold(b, () => { b.roof(11, 9.8, 3.1, 7.4, 0.15, 2.7, 1.5, true, 2.4); for (const s of [-1, 1]) b.at(s * 9.4, 0, 0, 0, () => { b.painted(5, 0.7, 0.5, 0, 7.2, 0, 'x', 2, 1); b.roof(7.9, 4.2, 2.5, 2.1, 0.15, 1.8, 1.1, true, 1.7); }); }); for (const s of [-1, 1]) b.lamp(s * 3.9, 8.4, 0, 1.3);
    });
    b.at(0, 0.12, 0, 0, () => dais(b, PILLAR.r, 2, PILLAR.z)); for (const [r0, r1, h] of [[1.18, 0.98, 0.78], [0.68, 0.68, 6.4]]) b.add('stone', new THREE.CylinderGeometry(r1, r0, h, 14).translate(0, PILLAR.h + h / 2, PILLAR.z), true, false); /* Trắc Linh Trụ tải sau, ở đây chỉ dựng khối vô hình để khỏi đi xuyên qua */ for (const s of [-1, 1]) { b.at(s * 33.5, 0.05, -6, (s * -Math.PI) / 2, () => gold(b, () => b.hall({ w: 19, d: 9, tiers: 1, base: 1, fh: 4, over: 2, lamps: 1 }))); for (let i = 0; i < 3; i++) lantern(b, s * 7, 0.12, 19 - i * 8, 1.2); b.at(0, 0.12, 0, 0, () => pylon(b, s * 15, -20, 9.5)); }
  });
  // Ngoại Môn: năm gian nhà quây sân đá, giếng, cọc tập, giàn phơi thuốc, đống củi
  isle(ISLE.ngoai, () => {
    b.cyl('pave', 21, 20.8, 2.1, 0, -2.02, 4, 48); path(b, ISLE.ngoai, ISLE.cung, 24, 6.4); path(b, ISLE.ngoai, ISLE.thao, 34, 5);
    cot(b, 0, -24, 0, 17, 7.5, 1); cot(b, -26, -10, 1.2, 11, 6); cot(b, 26, -10, -1.2, 11, 6); cot(b, -29, 12, 1.75, 11, 6, 0); cot(b, 29, 12, -1.75, 11, 6, 0);
    b.at(11, 0.08, -8, 0, () => { b.lathe('stone', [[1.25, -0.4], [1.25, 0.75], [1.1, 0.85], [0.86, 0.85], [0.86, 0.2], [0, 0.2]], 0, 0, 0, 16); for (const s of [-1, 1]) b.cyl('timber', 0.11, 0.10, 2.9, s * 1.35, -0.1, 0, 8); b.beam('timber', new V(-1.6, 2.25, 0), new V(1.6, 2.25, 0), 0.14, 0.14); b.roof(2.75, 2.1, 1.3, 1.4, 0.1, 0.8, 0.35, true, 0.9); b.cyl('rope', 0.03, 0.03, 1.2, 0.1, 1.05, 0, 5, false); });
    for (let i = 0; i < 5; i++) dummy(b, -12.5 + (i % 2) * 1.6, -3 + i * 3.1, 1.57 + (r() - 0.5) * 0.5);
    for (let k = 0; k < 2; k++) b.at(14.5, 0.08, 7 + k * 5.4, 0.1, () => { for (const x of [-1.8, 1.8]) for (const z of [-0.8, 0.8]) b.beam('timber', new V(x, -0.1, z), new V(x, 1.25, z * 0.9), 0.09, 0.09); for (let i = 0; i < 7; i++) b.beam('timber', new V(-2 + i * 0.66, 1.28, -0.95), new V(-2 + i * 0.66, 1.28, 0.95), 0.05, 0.05); b.box('rope', 4.1, 0.06, 1.9, 0, 1.31, 0, false); });
    b.at(-15, 0.05, -14, 0.5, () => { for (let j = 0; j < 4; j++) for (let i = 0; i < 7 - j; i++) b.add('timber', new THREE.CylinderGeometry(0.15, 0.15, 1.5, 7).rotateX(Math.PI / 2).translate((i - (6 - j) / 2) * 0.31, 0.15 + j * 0.27, (r() - 0.5) * 0.12), j === 3); }); for (const s of [-1, 1]) { lantern(b, s * 4, 0, 27, 1); lantern(b, s * 4, 0, 38, 1); }
  });
  // Đăng Tiên Đài: đài đấu tròn, khán đài bậc đá hai bên, lầu quan chiến phía sau
  isle(ISLE.dai, () => {
    const R = RING, [w, h] = R.step; b.cyl('pave', 46, 45.8, 2.2, 0, -2.08, R.z, 72); path(b, ISLE.dai, ISLE.cung, 41, 7); b.at(0, 0.12, 0, 0, () => dais(b, R.r, 3, R.z, 72)); circle(b, 44.8, 0.12, R.z, [[0, 0.13], [Math.PI, 0.52]]);
    for (const q of [R.r - 1.1, 5.2]) b.add('gold', new THREE.RingGeometry(q - 0.09, q + 0.09, 96).rotateX(-Math.PI / 2).translate(0, R.h + 0.012, R.z), false);
    for (const s of [-1, 1]) for (let k = 0; k < R.rows; k++) { const r0 = R.seat + k * w, r1 = r0 + w, H = (k + 1) * h, a0 = (s * Math.PI) / 2 - 0.86, n = 30, g = new THREE.Shape(); for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * 1.72; if (i) g.lineTo(Math.sin(a) * r1, -Math.cos(a) * r1); else g.moveTo(Math.sin(a) * r1, -Math.cos(a) * r1); } for (let i = n; i >= 0; i--) { const a = a0 + (i / n) * 1.72; g.lineTo(Math.sin(a) * r0, -Math.cos(a) * r0); } g.closePath(); const q = new THREE.ExtrudeGeometry(g, { depth: H + 0.4, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -0.3, R.z); q.clearGroups(); q.setIndex(Array.from({ length: q.getAttribute('position').count }, (_, i) => i)); b.add('stone', q); }
    b.at(0, 0.12, 0, 0, () => { for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.3927; pylon(b, Math.sin(a) * 21.6, R.z + Math.cos(a) * 21.6, 11.5); } });
    gold(b, () => { b.at(0, 0.12, -54, 0, () => b.hall({ w: 30, d: 14, tiers: 2, base: 3.4, fh: 5, over: 2.8, shrink: 3, rail: true, lamps: 1 })); for (const s of [-1, 1]) b.at(s * 27, 0.12, -47, 0, () => b.hall({ w: 8.5, d: 8.5, tiers: 3, base: 1.4, fh: 4, over: 2, shrink: 1.2, square: true, roofH: 6, lamps: 3 })); });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) lantern(b, s * 5.6, 0, 45 + i * 8, 1.25);
  });
  // Bách Thảo Nhai: đình nhỏ, mấy luống linh thảo giữa đá và thông
  isle(ISLE.thao, () => { b.at(9, 0.1, -6, 0.3, () => kiosk(b, 0.62)); path(b, ISLE.thao, ISLE.ngoai, 10, 5); for (const [x, z, a] of PLOTS) b.at(x, 0, z, a, () => { b.box('stone', 7.4, 0.55, 3.2, 0, -0.2, 0); b.box('rope', 6.9, 0.12, 2.7, 0, 0.30, 0, false); }); lantern(b, 3.8, 0, 18); lantern(b, -3.8, 0, 18); });
  // Vấn Thiên Các: nơi Cung chủ ở
  isle(ISLE.van, () => {
    b.cyl('pave', 38, 37.8, 2.4, 0, -2.28, 0, 64); circle(b, 37, 0.12, 0, [[0, 0.15]]); path(b, ISLE.van, ISLE.cung, 37, 6.4); gold(b, () => b.at(0, 0.12, -12, 0, () => b.hall({ w: 24, d: 20, tiers: 5, base: 3.8, fh: 5.2, over: 3, shrink: 2.1, square: true, roofH: 11, rail: true, lamps: 3 }))); for (const s of [-1, 1]) { b.at(0, 0.12, 0, 0, () => pylon(b, s * 14, 20, 12, 1.1)); for (let i = 0; i < 3; i++) lantern(b, s * 6, 0.12, 8 + i * 8, 1.3); }
    for (let i = 0; i < 9; i++) { const a = 2.1 + i * 0.26; planted(b, Math.sin(a) * 31, 1.5, Math.cos(a) * 31, a, (r() - 0.5) * 0.2, 1.9, 0.1, 0.02, ['steel', 'gold', 'rope'], false); }
  });
  const bare: Record<number, number> = { [ISLE.cung]: 96, [ISLE.tiep]: 44, [ISLE.ngoai]: 39, [ISLE.dai]: 66, [ISLE.thao]: 20, [ISLE.van]: 42 };
  return (k, x, z) => { const f = HEAVEN[k], dx = x - f.x, dz = z - f.z; return Math.hypot(dx, dz) > (bare[k] ?? (f.flat ? 22 : 0)) && !f.lane?.some(([a, w]) => { const u = dx * Math.cos(a) + dz * Math.sin(a), v = Math.abs(dz * Math.cos(a) - dx * Math.sin(a)); return u > 0 && v < w + 2; }); };
}
