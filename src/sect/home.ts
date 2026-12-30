import * as THREE from 'three';
import { taperTube, type Builder } from '../world/builder';
import { FLOATS, NEST, floatTop, rim, type Float } from '../world/lands';
import { gate, kiosk, line, planted } from '../world/sites';
import { rng } from '../core/noise';

const V = THREE.Vector3, S = Math.sin(NEST.yaw), C = Math.cos(NEST.yaw);
/** Các ngọn núi của tông môn: chính điện, luyện kiếm bình, chung đình (cánh trái); tàng thư lâu, nhạn tuyền, trai xá (cánh phải). */
export const [HALL, YARD, BELL, BOOKS, SPRING, DORM] = FLOATS.filter(f => f.name === NEST.name && f.flat) as [Float, Float, Float, Float, Float, Float];
/** Điểm (x, z) trong sân của một ngọn núi, cao hơn mặt sân `y` mét. Mọi ngọn đều ngoảnh về phía đàn đang bay: +z là phía trước, +x là bên trái. */
export const inside = (f: Float, x: number, y: number, z: number) => new V(f.x + x * C + z * S, f.top + y, f.z - x * S + z * C);
/** Tâm luyện võ trường trước chính điện, và bán kính của nó. */
export const COURT = { z: 15, r: 17.5, h: 0.62 };
/** Những chỗ có người hay có việc. */
export const SPOT = {
  court: inside(HALL, 0, COURT.h, COURT.z), gate: inside(HALL, 0, 0.2, 45), stone: inside(HALL, 10.5, 0, 39), master: inside(HALL, 0, 3.3, 7), chu: inside(HALL, 7.4, 1.0, 41), yard: inside(YARD, 0, 0.6, 2),
  bell: inside(BELL, 0, 0.6, 0), books: inside(BOOKS, 0, 0.2, 13), spring: inside(SPRING, -4, 0.2, 6), dorm: inside(DORM, 0, 0.2, 6),
};

/** Đèn đá. */
const lantern = (b: Builder, x: number, z: number, k = 1) => { b.cyl('stone', 0.42 * k, 0.3 * k, 0.5 * k, x, 0.05, z, 6); b.cyl('stone', 0.17 * k, 0.15 * k, 1.3 * k, x, 0.5 * k, z, 6); b.box('lantern', 0.52 * k, 0.55 * k, 0.52 * k, x, 1.8 * k, z); b.lathe('stone', [[0.75, 0], [0.4, 0.3], [0.12, 0.45], [0, 0.75]].map(p => [p[0] * k, p[1] * k]), x, 2.32 * k, z, 6); };
/** Lan can vòng tròn, chừa lối ra vào ở những góc `gaps` (radian, nửa bề rộng). */
const ring = (b: Builder, R: number, y: number, cz: number, gaps: [number, number][]) => {
  const n = Math.round((R * 6.283) / 2.3), off = (a: number) => gaps.some(([g, w]) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < w); let run: THREE.Vector3[] = [];
  const cut = () => { if (run.length > 1) b.balustrade(run, 0); run = []; }; const start = gaps[0][0]; for (let i = 0; i <= n; i++) { const a = start + (i / n) * 6.28318; if (off(a)) cut(); else run.push(new V(Math.sin(a) * R, y, cz + Math.cos(a) * R)); } cut();
};
/** Giá gỗ dựng một hàng kiếm, mũi chúc xuống. */
const rack = (b: Builder, x: number, z: number, yaw: number, n: number) => b.at(x, 0, z, yaw, () => {
  const w = n * 0.42 + 0.3; for (const s of [-1, 1]) { b.box('column', 0.12, 1.45, 0.12, (s * w) / 2, 0, 0); b.box('column', 0.12, 0.10, 0.8, (s * w) / 2, 0, 0); } for (const y of [0.42, 1.18]) b.box('timber', w, 0.08, 0.10, 0, y, 0.05, false);
  for (let i = 0; i < n; i++) planted(b, (i - (n - 1) / 2) * 0.42, 1.34, 0.14, 0, 0.07, 1.12, 0.042, 0.010, ['steel', i % 3 ? 'bronze' : 'gold', 'rope'], false);
});

/** Lạc Nhạn Phong: sơn môn, luyện võ trường, chính điện; mỗi ngọn cánh một công trình. Không có cầu: môn sinh qua lại bằng kiếm. */
export function buildNest(b: Builder) {
  const r = rng(8123);
  b.at(HALL.x, HALL.top, HALL.z, NEST.yaw, () => {
    b.at(0, 0.05, -11, 0, () => b.hall({ w: 27, d: 16, tiers: 3, base: 2.4, fh: 4.8, over: 3, shrink: 3.4, rail: true, lamps: 1 }));
    // luyện võ trường: nền tròn hai bậc, lan can chừa lối trước, sau, hai bên
    b.cyl('stone', COURT.r + 0.9, COURT.r + 0.8, 2.6, 0, -2.3, COURT.z, 56); b.cyl('pave', COURT.r, COURT.r - 0.1, 0.32, 0, 0.3, COURT.z, 56);
    ring(b, COURT.r - 0.5, 0.62, COURT.z, [[0, 0.30], [Math.PI, 0.30], [Math.PI / 2, 0.17], [-Math.PI / 2, 0.17]]);
    for (const s of [-1, 1]) {
      b.at(s * 31, 0.05, 9, (s * -Math.PI) / 2, () => b.hall({ w: 17, d: 8.5, tiers: 1, base: 0.9, fh: 4.1, lamps: 1 }));
      for (let i = 0; i < 3; i++) lantern(b, s * 5.6, 34.5 + i * 4.4); rack(b, s * 20.6, 21.5, (s * -Math.PI) / 2.4, 7); rack(b, s * 21.4, 0.5, (s * -Math.PI) / 1.75, 6);
    }
    b.box('pave', 8.2, 2.2, 16, 0, -2.04, 41); b.at(0, 0.1, 45, 0, () => gate(b, 9.6, 8.2));
    // Vấn Tâm Thạch: hình thật tải sau (stone.ts), ở đây chỉ dựng khối cản để không ai đi xuyên qua
    b.at(10.5, -0.3, 39, 0.32, () => { const p = [[0, -0.6, 0], [0.05, 0.6, 0], [-0.05, 1.9, 0], [0.03, 3.2, 0], [0.0, 4.4, 0]].map(q => new V(q[0], q[1], q[2])); b.add('stone', taperTube(p, [1.30, 1.22, 1.08, 0.94, 0.50], 8, 0.60), true, false); });
  });
  // luyện kiếm bình: đài tròn giữa vòng kiếm cắm
  b.at(YARD.x, YARD.top, YARD.z, NEST.yaw, () => {
    b.cyl('stone', 12.4, 12.2, 2.4, 0, -2.1, 2, 40); b.cyl('pave', 11.6, 11.5, 0.3, 0, 0.3, 2, 40); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + 0.22, k = 1.5 + r() * 0.5; planted(b, Math.sin(a) * 14.4, 1.4 * k, 2 + Math.cos(a) * 14.4, a + 1.57, (r() - 0.5) * 0.14, 1.75 * k, 0.085 * k, 0.018 * k, i % 2 ? ['steel', 'bronze', 'rope'] : ['steel', 'gold', 'ridge'], false); }
    rack(b, -16.5, -5, 1.2, 7); lantern(b, 6, 15.6); lantern(b, -6, 15.6);
  });
  // chung đình: quả chuông gọi môn sinh về mỗi chiều
  b.at(BELL.x, BELL.top + 0.1, BELL.z, NEST.yaw, () => {
    kiosk(b, 0.86, false); b.lathe('bronze', [[0, 2.62], [0.32, 2.60], [0.62, 2.42], [0.78, 2.0], [0.84, 1.3], [0.92, 0.62], [1.12, 0.10], [1.16, 0], [1.02, 0.02], [0.86, 0.5], [0.76, 1.3], [0.66, 2.0], [0, 2.3]], 0, 1.75, 0, 28);
    for (const y of [2.55, 3.15, 3.75]) b.lathe('gold', [[0.90 - (y - 2.55) * 0.05, 0], [0.955 - (y - 2.55) * 0.05, 0.05], [0.90 - (y - 2.55) * 0.05, 0.10]], 0, y - 0.05, 0, 28, false); b.beam('timber', new V(-4.2, 4.75, 0), new V(4.2, 4.75, 0), 0.34, 0.42); b.lathe('bronze', [[0.10, 0], [0.24, 0.10], [0.24, 0.24], [0.10, 0.34]], 0, 4.34, 0, 10, false);
    b.beam('timber', new V(0, 2.55, 1.7), new V(0, 2.55, 4.3), 0.24, 0.24); for (const z of [2.1, 3.9]) for (const s of [-1, 1]) b.beam('rope', new V(s * 0.05, 2.6, z), new V(s * 0.5, 4.9, z), 0.03, 0.03);
  });
  // tàng thư lâu: lầu ba tầng cao và hẹp
  b.at(BOOKS.x, BOOKS.top, BOOKS.z, NEST.yaw, () => { b.at(0, 0.05, -2, 0, () => b.hall({ w: 14, d: 12, tiers: 3, base: 1.5, fh: 4.4, over: 2.2, shrink: 2.1, lamps: 1 })); lantern(b, 5.5, 12.5); lantern(b, -5.5, 12.5); });
  // nhạn tuyền: linh mạch dưới gốc tùng, một mái đình nhỏ
  b.at(SPRING.x, SPRING.top, SPRING.z, NEST.yaw, () => b.at(9.5, 0.1, -3, 0.4, () => kiosk(b, 0.56)));
  // trai xá: ba gian nhà nhỏ quây quanh sân
  b.at(DORM.x, DORM.top, DORM.z, NEST.yaw, () => { for (const [x, z, q] of [[0, -6, 0], [-10.5, 3.5, 1.35], [10.5, 3.5, -1.35]]) b.at(x, 0.05, z, q, () => b.hall({ w: 8.6, d: 5.4, tiers: 1, base: 0.5, fh: 3.2, over: 1.5, lamps: x ? 0 : 1 })); lantern(b, 3.6, 9.5, 0.85); lantern(b, -3.6, 9.5, 0.85); });
}
/** Mép đảo theo hướng `a` (trong sân), để treo cờ, thả thác. */
export const brink = (f: Float, a: number, k = 0.94) => { const q = Math.PI / 2 - (NEST.yaw + a), d = rim(f, q) * k, x = f.x + Math.cos(q) * d, z = f.z + Math.sin(q) * d; return new V(x, floatTop(f, x, z), z); };

/** Đường tuần sơn: từ Lạc Nhạn Phong bay qua sân chùa, men bờ bắc tới Vạn Kiếm Phong, xuống Linh Dược Cốc, rồi về qua đúng chỗ khuyết của ngọn núi đã rời hàng. Các mốc (x, z), và độ cao tối thiểu nếu cần. */
export const PATROL: [number, number, number?][] = [
  [250, 172], [120, 104], [4, 52], [-84, -26], [-104, -142], [-66, -262], [-104, -386], [-236, -446], [-390, -432], [-474, -330], [-452, -190], [-396, -40], [-420, 128], [-500, 262], [-560, 392], [-520, 520], [-390, 560], [-236, 498], [-90, 430], [90, 446], [270, 540], [420, 640, 200], [540, 656, 238], [640, 612, 262], [716, 520, 266], [742, 420, 268], [716, 318, 268], [632, 262, 262], [520, 246, 220], [386, 214, 130],
];
/** Đường tập bay của lớp mới: một vòng quanh ngọn đầu đàn. */
export const CIRCUIT: [number, number, number?][] = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2, r = 168 + 22 * Math.sin(a * 2 + 0.6); return [NEST.x + 34 + Math.cos(a) * r, NEST.z + 26 + Math.sin(a) * r, 303]; });
/** Chỗ thanh kiếm của đại sư huynh cắm lại: bên gốc tùng trên mũi núi phía tây bắc Vạn Kiếm Phong, nhìn ra biển (độ cao lấy theo mặt đất). */
export const OATH = new V(-762, 34.5, -670);
