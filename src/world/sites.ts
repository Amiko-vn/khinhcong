import * as THREE from 'three';
import { taperTube, type Builder, type MatName } from './builder';
import { islandHeight } from './layout';
import { DAIS, FIELDS, FLOATS, GLADES, LANDS, LODGE, POND, floatTop, gladeY, rim } from './lands';
import { swordParts } from './sword';
import { rng } from '../core/noise';

const V = THREE.Vector3;
export const line = (a: number[], b: number[], step = 2.3) => { const p = new V(...a as [number, number, number]), q = new V(...b as [number, number, number]), n = Math.max(1, Math.round(p.distanceTo(q) / step)); return Array.from({ length: n + 1 }, (_, i) => p.clone().lerp(q, i / n)); };
/** Cổng hai trụ có mái, bề ngang trong lòng `w`. */
export const gate = (b: Builder, w: number, h: number) => {
  for (const s of [-1, 1]) { b.cyl('column', 0.42, 0.36, h, (s * w) / 2, -0.6, 0, 10); b.cyl('stone', 0.8, 0.62, 1.1, (s * w) / 2, -0.6, 0, 8); b.lamp((s * w) / 3.2, h - 1.3, 0, 0.9); }
  b.painted(w + 2.6, 0.62, 0.5, 0, h - 1.2, 0, 'x', 3, 2); b.painted(w + 1.6, 0.42, 0.4, 0, h - 2.2, 0, 'x', 3, 0); b.tile = 'glaze'; b.roof(h - 0.5, w / 2 + 2.5, 2.2, w / 2, 0.15, 1.9, 1.0, true, 1.8); b.tile = 'roof';
};
/** Đình tám cạnh. */
export const kiosk = (b: Builder, k: number, lit = true) => {
  b.cyl('pave', 9 * k, 8.6 * k, 2.6, 0, -2, 0, 8); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; b.cyl('column', 0.26, 0.24, 4.6, Math.cos(a) * 5.4 * k, 0.6, Math.sin(a) * 5.4 * k, 8); }
  b.cyl('timber', 5.9 * k, 5.9 * k, 0.5, 0, 4.9, 0, 8, false); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.785; if (lit || i % 2) b.lamp(Math.cos(a) * 5 * k, 4.9, Math.sin(a) * 5 * k, 0.85); } b.tile = 'glaze'; b.roof(5.2, 7.2 * k, 7.2 * k, 0.15, 0.15, 4.6 * k, 1.4, true, 1.8); b.tile = 'roof';
};
/** Cầu treo gỗ dây thừng. */
export const hang = (b: Builder, A: THREE.Vector3, B: THREE.Vector3, sag: number) => {
  const n = Math.max(12, Math.round(A.distanceTo(B) / 1.6)), side = new V().subVectors(B, A).setY(0).normalize(), sx = -side.z, sz = side.x, deck = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = A.clone().lerp(B, t); p.y -= sag * 4 * t * (1 - t); return p; });
  b.extrude('timber', deck, [[-1.6, 0], [1.6, 0], [1.6, -0.22], [-1.6, -0.22]], true);
  for (const s of [-1.65, 1.65]) { const rope = deck.map((p, i) => new V(p.x + sx * s, p.y + 1.15 + Math.pow(Math.abs(i / n - 0.5) * 2, 2) * 2.6, p.z + sz * s)); b.add('rope', taperTube(rope, rope.map(() => 0.085), 5), false); deck.forEach((p, i) => { if (i % 2 === 0) b.beam('rope', new V(p.x + sx * s, p.y, p.z + sz * s), rope[i], 0.05, 0.05); }); }
  for (const p of [A, B]) for (const s of [-1, 1]) { b.cyl('column', 0.36, 0.3, 5.2, p.x + sx * s * 2.0, p.y - 1.2, p.z + sz * s * 2.0, 8); b.lamp(p.x + sx * s * 2.0, p.y + 3.9, p.z + sz * s * 2.0 + 0.45, 0.7); }
};
/** Kiếm cắm trong đất. `y`: chắn tay cao bao nhiêu so với mặt đất. */
export const planted = (b: Builder, x: number, y: number, z: number, yaw: number, lean: number, len: number, w: number, t: number, mats: [MatName, MatName, MatName], big: boolean) => {
  const q = swordParts(len, w, t), m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, yaw, 0, 'YXZ')).setPosition(x, y, z);
  for (const [g, k] of [[q.blade, mats[0]], [q.guard, mats[1]], [q.grip, mats[2]], [q.pommel, mats[1]]] as const) { g.applyMatrix4(m); if (big) b.add(k, g); else b.small(k, g); }
};

/** Công trình ở các vùng đất mới. */
export function buildSites(b: Builder) {
  const r = rng(2612);
  // Phù Không Tiên Đảo: tiên cung ở giữa, đình trên đảo cao, cầu treo nối các đảo
  const F = FLOATS[0]; b.at(F.x, F.top, F.z, 0, () => {
    b.box('pave', 62, 3.12, 66, 0, -3, 2); b.tile = 'glaze'; b.at(0, 0.1, -14, 0, () => b.hall({ w: 30, d: 19, tiers: 3, base: 2.6, fh: 5, over: 3, shrink: 3.6, rail: true, lamps: 1 }));
    for (const s of [-1, 1]) b.at(s * 23, 0.1, 12, (s * -Math.PI) / 2, () => b.hall({ w: 16, d: 9, tiers: 1, base: 0.9, fh: 4.2, lamps: 1 })); b.tile = 'roof'; b.at(0, 0.7, 33, 0, () => gate(b, 9, 7.4));
    for (const s of [-1, 1]) { b.balustrade(line([s * 30.6, 0.12, -30.6], [s * 30.6, 0.12, 34.6]), 0); b.balustrade(line([s * 8, 0.12, 34.6], [s * 30.6, 0.12, 34.6]), 0); for (let i = 0; i < 4; i++) { const z = 4 + i * 7.6; b.cyl('stone', 0.42, 0.3, 0.5, s * 7, 0.1, z, 6); b.cyl('stone', 0.17, 0.15, 1.3, s * 7, 0.5, z, 6); b.box('lantern', 0.52, 0.55, 0.52, s * 7, 1.8, z); b.lathe('stone', [[0.75, 0], [0.4, 0.3], [0.12, 0.45], [0, 0.75]], s * 7, 2.32, z, 6); } }
  });
  const P = FLOATS[1]; b.at(P.x, P.top + 0.1, P.z, 0.3, () => kiosk(b, 1));
  for (const [i, j, sag] of [[0, 1, 3], [0, 5, 2.5]]) { const A = FLOATS[i], B = FLOATS[j], a = Math.atan2(B.z - A.z, B.x - A.x), end = (f: typeof A, q: number) => { const d = rim(f, q) * 0.93, x = f.x + Math.cos(q) * d, z = f.z + Math.sin(q) * d; return new V(x, floatTop(f, x, z) + 0.18, z); }; hang(b, end(A, a), end(B, a + Math.PI), sag); }

  // Linh Dược Cốc: dược lư, đan lô, bờ đá quanh ruộng, đình bên hồ, cổng cốc
  b.at(LODGE.x, LODGE.h, LODGE.z, 0, () => {
    b.at(0, 0, -2, 0, () => b.hall({ w: 19, d: 10, tiers: 2, base: 1.2, fh: 4.2, over: 2.4, shrink: 2.6, lamps: 1 })); b.cyl('pave', 3.2, 3, 0.4, 11.5, -0.05, 9, 8);
    b.lathe('bronze', [[0, 0.8], [1.0, 0.95], [1.65, 1.6], [1.75, 2.3], [1.45, 2.9], [0.95, 3.15], [1.1, 3.35], [0.8, 3.7], [0.3, 3.9], [0.34, 4.2], [0, 4.4]], 11.5, 0.3, 9, 22); for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.5; b.cyl('bronze', 0.17, 0.24, 1.3, 11.5 + Math.cos(a) * 1.15, 0.25, 9 + Math.sin(a) * 1.15, 6); }
  });
  for (const f of FIELDS) b.at(f.x, f.h, f.z, 0, () => {
    const W = f.hw + 0.4, D = f.hd + 0.4; for (const s of [-1, 1]) { b.box('stone', W * 2 + 0.7, 1.35, 0.7, 0, -1.0, s * D); b.box('stone', 0.7, 1.35, D * 2 + 0.7, s * W, -1.0, 0); }
    for (const x of [-1, 1]) for (const z of [-1, 1]) { b.box('stone', 0.9, 1.0, 0.9, x * W, 0, z * D); b.lathe('stone', [[0.42, 0], [0.5, 0.2], [0.3, 0.42], [0, 0.55]], x * W, 1.0, z * D, 6, false); }
  });
  b.at(POND.x + 25, islandHeight(POND.x + 25, POND.z + 8) + 0.5, POND.z + 8, 0.4, () => kiosk(b, 0.62));
  { const x = LANDS.thuoc.x + 96, z = LANDS.thuoc.z - 72, y = islandHeight(x, z); b.at(x, y, z, 0.93, () => gate(b, 10, 8)); }

  // Vạn Thú Lâm: vòng trụ đá cổ quanh trảng lớn nhất, cột đánh dấu ở các trảng khác
  GLADES.forEach((g, k) => { const n = k ? 3 : 9; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + k, d = g.r + (k ? 1 : -1.5), x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d, h = (k ? 2.6 : 5.2) * (0.55 + r() * 0.65), y = islandHeight(x, z) - 1; b.at(x, y, z, r() * 3, () => { b.cyl('stone', 1.05, 0.95, 1.5, 0, 0, 0, 8); b.cyl('stone', 0.72, 0.62, h + 0.8, 0, 1.2, 0, 10); if (r() < 0.6) b.lathe('stone', [[0.62, 0], [0.98, 0.25], [0.98, 0.55], [0.5, 0.8], [0, 1.15]], 0, h + 2.0, 0, 10); }); } });
  { const g = GLADES[0]; b.cyl('pave', 7, 6.6, 1.0, g.x, gladeY(0) - 0.55, g.z, 8); }

  // Vạn Kiếm Phong: kiếm đài ba bậc, cự kiếm cắm giữa, quanh đài là rừng kiếm gãy
  b.at(DAIS.x, DAIS.h, DAIS.z, 0, () => {
    b.cyl('pave', 21, 20.4, 2.4, 0, -2, 0, 8); b.cyl('pave', 14, 13.6, 0.4, 0, 0.4, 0, 8); b.cyl('stone', 7.2, 6.8, 0.4, 0, 0.8, 0, 8); planted(b, 0, 40, 0, 0.5, 0.07, 46, 3.1, 0.62, ['steel', 'steel', 'ridge'], true);
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.07, 0.5, 0, 'YXZ')).setPosition(0, 40, 0); for (const s of [0, Math.PI]) b.add('rune', new THREE.PlaneGeometry(1.75, 21).translate(0, -14.5, 0.62 * 0.62).rotateY(s).applyMatrix4(m), false);
  });
  for (let i = 0, t = 0; i < 150 && t < 2000; t++) {
    const a = r() * 6.283, d = 9 + Math.sqrt(r()) * 62, x = DAIS.x + Math.cos(a) * d, z = DAIS.z + Math.sin(a) * d, sl = Math.hypot(islandHeight(x + 1, z) - islandHeight(x - 1, z), islandHeight(x, z + 1) - islandHeight(x, z - 1)) / 2; if (d < 21.5 || sl > 0.8) continue; const k = 0.8 + r() ** 3 * 2.6, len = 1.5 * k;
    planted(b, x, islandHeight(x, z) + len * (0.55 + r() * 0.25), z, r() * 6.283, (r() - 0.5) * 0.75, len, 0.085 * k, 0.02 * k, r() < 0.5 ? ['bronze', 'bronze', 'rope'] : ['ridge', 'bronze', 'rope'], false); i++;
  }
}
