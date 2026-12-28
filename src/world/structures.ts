import * as THREE from 'three';
import { Builder, taperTube, finish } from './builder';
import { PADS, WALKS, islandHeight, padWeight } from './layout';
import { noise3 } from '../core/noise';

const V = THREE.Vector3;
const v = (a: number[][]) => a.map(p => new V(p[0], p[1], p[2]));

function statue(b: Builder) {
  const seg = 72, rows = 56, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const prof = [[0, 9.6, 8.2], [0.12, 8.8, 7.4], [0.35, 7.2, 6.0], [0.55, 6.6, 5.4], [0.75, 7.2, 5.3], [0.9, 6.9, 4.7], [0.96, 5.2, 3.9], [1, 2.4, 2.4]];
  const at = (t: number) => { let i = 0; while (i < prof.length - 2 && prof[i + 1][0] < t) i++; const a = prof[i], c = prof[i + 1], k = (t - a[0]) / (c[0] - a[0]); return [a[1] + (c[1] - a[1]) * k, a[2] + (c[2] - a[2]) * k]; };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
    const t = j / rows, a = (i / seg) * Math.PI * 2, [rx, rz] = at(t);
    const cx = Math.cos(a), cz = Math.sin(a);
    const fold = Math.sin(a * 13 + noise3(cx * 2, t * 2.2, cz * 2) * 5) * 0.55 * Math.pow(1 - t, 0.55) + noise3(cx * 3, t * 7, cz * 3) * 0.35;
    // vạt áo giao lĩnh trước ngực
    const lap = cz > 0.2 && t > 0.55 && Math.abs(cx * 6 - (0.96 - t) * 14 + 1.0) < 0.55 ? 0.35 : 0;
    pos.push(cx * (rx + fold + lap), t * 34, cz * (rz + fold + lap)); uv.push(i, j);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const p = j * (seg + 1) + i, q = p + seg + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  b.add('statue', finish(pos, uv, idx));
  for (const s of [-1, 1]) {
    b.add('statue', taperTube(v([[s * 5.2, 31.6, 0], [s * 7.6, 27.5, 0.6], [s * 7.7, 22.8, 2.8], [s * 4.4, 21.2, 6.2], [s * 1.2, 21.8, 7.3]]), [2.0, 2.5, 2.7, 2.5, 1.7], 14));
    b.add('statue', taperTube(v([[s * 3.8, 21.5, 6.0], [s * 4.2, 16, 6.4], [s * 4.0, 10.5, 6.6], [s * 3.6, 8.8, 6.5]]), [2.2, 1.9, 1.7, 0.5], 12, 0.55));
    b.add('statue', taperTube(v([[s * 3.0, 37.4, 0.1], [s * 3.35, 38.6, 0.1], [s * 3.2, 39.6, 0]]), [0.35, 0.75, 0.4], 7));
    b.add('statue', taperTube(v([[s * 0.5, 39.4, 3.5], [s * 1.5, 39.7, 3.25], [s * 2.4, 39.2, 2.5]]), [0.28, 0.34, 0.15], 6), false);
  }
  const head = new THREE.SphereGeometry(3.5, 32, 26); head.scale(0.9, 1.16, 0.98); head.translate(0, 37.9, 0);
  b.add('statue', head);
  b.add('statue', taperTube(v([[0, 39.4, 3.2], [0, 38.4, 3.75], [0, 37.6, 4.1], [0, 37.3, 3.3]]), [0.25, 0.42, 0.6, 0.3], 7), false);
  b.add('statue', taperTube(v([[0, 36.6, 2.8], [0, 34.4, 3.9], [0, 31, 5.0], [0, 27.6, 5.6], [0, 25.5, 5.7]]), [1.5, 1.9, 1.5, 0.8, 0.1], 12, 0.6), false);
  b.add('statue', new THREE.CylinderGeometry(2.5, 3.25, 1.5, 20).translate(0, 41.4, -0.2));
  b.add('statue', taperTube(v([[0, 41.6, -0.2], [0, 43.2, -0.3], [0, 44.8, -0.3], [0, 45.8, -0.2]]), [1.1, 1.7, 1.45, 0.3], 14));
  b.add('statue', taperTube(v([[-3, 43.4, -0.3], [3, 43.4, -0.3]]), [0.2, 0.2], 6), false);
  for (const [r, y, h] of [[15, -4, 4.8], [13, 0.8, 1.2], [11.4, 2, 1]] as number[][]) b.cyl('pave', r, r, h, 0, y, 0, 8);
}

function temple(b: Builder) {
  const { x, z, h } = PADS.temple;
  b.at(x, h, z, 0, () => {
    b.box('pave', 26, 3.24, 112, 0, -3, 0);
    b.box('pave', 100, 3.2, 40, 0, -3, 12);
    b.tile = 'glaze'; b.at(0, 0.2, -24, 0, () => { b.hall({ w: 36, d: 23, tiers: 2, base: 3.2, fh: 5.6, over: 3.2, shrink: 4.2, rail: true, lamps: 1 }); b.box('gold', 4.7, 1.86, 0.12, 0, 12.9, 8.62, false); b.panel('sign', 4.5, 1.68, 0, 12.99, 8.72, 0, 1, 0, 0.5); }); b.tile = 'roof';
    for (const s of [-1, 1]) {
      b.at(s * 42, 0.1, 10, (s * -Math.PI) / 2, () => b.hall({ w: 28, d: 13, tiers: 1, base: 1.4, lamps: 1 }));
      b.at(s * 41, 0.1, -33, 0, () => b.hall({ lamps: 1, w: 11, d: 11, tiers: 3, base: 1.2, fh: 4, shrink: 1.5, over: 2, square: true, roofH: 5 }));
      b.at(s * 30, 0.1, 44, 0, () => b.hall({ w: 16, d: 9, tiers: 1, base: 0.8, fh: 4, lamps: 1 }));
    }
    b.at(0, 0.1, 50, 0, () => { // sơn môn
      for (const px of [-7.2, -2.7, 2.7, 7.2]) { b.cyl('column', 0.42, 0.38, 7, px, 0, 0, 10); b.cyl('stone', 0.75, 0.6, 0.7, px, 0, 0, 8); }
      b.painted(16.5, 0.8, 0.6, 0, 5.9, 0, 'x', 4, 2); b.painted(16.5, 0.5, 0.45, 0, 4.7, 0, 'x', 4, 0); for (const s of [-1, 1]) { b.box('gold', 3.36, 1.34, 0.1, 0, 5.02, s * 0.42, false); b.panel('sign', 3.2, 1.2, 0, 5.09, s * 0.48, s > 0 ? 0 : Math.PI, 1, 0.5, 1); }
      for (const x of [-4.95, -1.5, 1.5, 4.95]) for (const s of [-1, 1]) b.lamp(x, 4.55, s * 0.05, 1.15 - Math.abs(x) * 0.03); b.tile = 'glaze'; b.roof(6.8, 10.5, 3.2, 7.4, 0.15, 2.7, 1.5, true, 2.6); b.tile = 'roof';
    });
    // tường bao có mái ngói
    const wall = (p: number[][]) => {
      const a = v(p), path: THREE.Vector3[] = [], n = Math.round(a[0].distanceTo(a[1]) / 4);
      for (let i = 0; i <= n; i++) path.push(a[0].clone().lerp(a[1], i / n));
      b.extrude('wall', path, [[-0.4, -2], [0.4, -2], [0.4, 3.1], [-0.4, 3.1]], true);
      b.extrude('stone', path, [[-0.5, -2], [0.5, -2], [0.5, 0.55], [-0.5, 0.55]], true, false); b.extrude('roof', path, [[-1.05, 2.9], [0, 3.8], [1.05, 2.9]]); for (const q of [-1, 1]) b.strip(path, q, 1.05, [[1, 2.9], [0, 3.8]]);
      b.treads.push(b.add('ridge', taperTube(path.map(q => q.clone().setY(q.y + 3.85)), path.map(() => 0.19), 6), false));
    };
    wall([[-60, 0, -52], [-9, 0, -52]]); wall([[9, 0, -52], [60, 0, -52]]);
    for (const s of [-1, 1]) { wall([[s * 60, 0, -52], [s * 60, 0, 50]]); wall([[s * 10.5, 0, 50], [s * 60, 0, 50]]); }
    // đỉnh hương và đèn đá
    b.lathe('bronze', [[0, 0.9], [0.9, 1.0], [1.45, 1.6], [1.5, 2.2], [1.2, 2.5], [1.35, 2.7], [1.35, 2.85], [1.1, 2.8]], 0, 0.2, 14, 18);
    for (let i = 0; i < 3; i++) { const a = i * 2.09; b.cyl('bronze', 0.16, 0.2, 1.2, Math.cos(a) * 0.95, 0.2, 14 + Math.sin(a) * 0.95, 6); }
    b.cyl('pave', 2.6, 2.4, 0.4, 0, 0.1, 14, 8);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const px = s * 9.5, pz = 2 + i * 8.4;
      b.cyl('stone', 0.42, 0.3, 0.5, px, 0.2, pz, 6); b.cyl('stone', 0.17, 0.15, 1.3, px, 0.6, pz, 6); b.box('lantern', 0.52, 0.55, 0.52, px, 1.9, pz); b.lathe('stone', [[0.75, 0], [0.4, 0.3], [0.12, 0.45], [0, 0.75]], px, 2.42, pz, 6);
    }
  });
}

function bellTower(b: Builder) {
  const { x, z, h } = PADS.bell;
  b.at(x, h, z, 0.3, () => {
    b.cyl('pave', 11, 10, 3.6, 0, -3, 0, 8);
    b.add('pave', new THREE.CylinderGeometry(4.4, 6.2, 17, 4, 1).rotateY(Math.PI / 4).translate(0, 9, 0));
    for (let i = 0; i < 4; i++) b.box('stone', 8.9 - i * 0.62, 0.4, 8.9 - i * 0.62, 0, 2.6 + i * 4.3, 0, false);
    b.box('pave', 8.6, 0.6, 8.6, 0, 17.3, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('column', 0.36, 0.33, 6.4, sx * 3.1, 17.8, sz * 3.1, 8);
    b.painted(7.2, 0.6, 0.4, 0, 23.3, 0, 'x', 2, 1); b.painted(7.2, 0.6, 0.4, 0, 23.3, 0, 'z', 2, 1); for (const q of [-1, 1]) { b.painted(7.2, 0.6, 0.3, 0, 23.3, q * 3.1, 'x', 2, 3); b.painted(7.2, 0.6, 0.3, q * 3.1, 23.3, 0, 'z', 2, 3); for (const e of [-1, 1]) b.lamp(q * 3.1, 23.2, e * 3.9, 0.9); }
    b.lathe('bronze', [[1.55, 0], [1.42, 0.3], [1.25, 1.2], [1.15, 2.3], [0.8, 2.9], [0.2, 3.05], [0.2, 3.5]], 0, 20, 0, 20);
    b.tile = 'glaze'; b.roof(24, 5.6, 5.6, 0.15, 0.15, 4.4, 1.5, true, 2.4); b.tile = 'roof';
  });
}

function pavilion(b: Builder) {
  const p = PADS.pavilion;
  b.at(p.x, p.h, p.z, 0, () => {
    b.box('pave', 46, 1.0, 26, 0, 0.0, 10); // sàn vươn ra khỏi vách
    for (let i = 0; i <= 6; i++) for (const dz of [15, 21.5]) {
      const lx = -21 + i * 7, g = islandHeight(p.x + lx, p.z + dz) - p.h;
      if (g < -1) b.cyl('stone', 0.75, 0.55, -g + 2, lx, g - 2, dz, 8);
    }
    b.tile = 'glaze'; b.at(-3, 1, 8, 0, () => b.hall({ w: 27, d: 14, tiers: 2, base: 0, fh: 4.4, shrink: 2.4, over: 2.6, lamps: 1 })); b.tile = 'roof';
    const rail = (pts: number[][]) => { const a = v(pts), n = Math.max(1, Math.round(a[0].distanceTo(a[1]) / 2.3)); b.balustrade(Array.from({ length: n + 1 }, (_, i) => a[0].clone().lerp(a[1], i / n)), 0); };
    rail([[-22.6, 1, 22.6], [22.6, 1, 22.6]]); rail([[-22.6, 1, -2.5], [-22.6, 1, 22.6]]); rail([[22.6, 1, 6], [22.6, 1, 22.6]]);
  });
}

export function buildStructures() {
  const b = new Builder();
  temple(b); bellTower(b); pavilion(b);
  b.at(PADS.statue.x, PADS.statue.h, PADS.statue.z, -Math.PI / 2 + 0.25, () => statue(b));
  // chỗ hai cầu chung gốc thì bỏ lan can bên trong để không chắn lối đi
  const inside = (c: THREE.Curve<THREE.Vector3>, w: number) => { const q = c.getSpacedPoints(160); return (p: THREE.Vector3) => q.some((a, i) => { if (!i) return false; const o = q[i - 1], dx = a.x - o.x, dz = a.z - o.z, t = THREE.MathUtils.clamp(((p.x - o.x) * dx + (p.z - o.z) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(p.x - o.x - dx * t, p.z - o.z - dz * t) < w; }); };
  b.walkway(WALKS.gallery, 5.2, islandHeight, { gallery: true });
  b.walkway(WALKS.cliff, 7, islandHeight, { skip: inside(WALKS.south, 3.4) });
  b.walkway(WALKS.south, 7, islandHeight, { skip: inside(WALKS.cliff, 3.4) });

  // cầu treo sang tháp bảy tầng
  const A = new V(-20, 42, 209), B = new V(-29, 47.6, 314), sag = 9;
  const deck = Array.from({ length: 46 }, (_, i) => { const t = i / 45, p = A.clone().lerp(B, t); p.y -= sag * 4 * t * (1 - t); return p; });
  b.extrude('timber', deck, [[-1.7, 0], [1.7, 0], [1.7, -0.22], [-1.7, -0.22]], true);
  for (const s of [-1.75, 1.75]) {
    const rope = deck.map((p, i) => { const t = i / 45; return new V(p.x + s, p.y + 1.2 + Math.pow(Math.abs(t - 0.5) * 2, 2) * 4.4, p.z); });
    b.add('rope', taperTube(rope, rope.map(() => 0.09), 5), false);
    deck.forEach((p, i) => { if (i % 2 === 0) b.beam('rope', new V(p.x + s, p.y, p.z), rope[i], 0.05, 0.05); });
  }
  for (const p of [A, B]) {
    for (const s of [-1, 1]) b.cyl('column', 0.45, 0.36, 7.6, p.x + s * 2.4, p.y - 1.4, p.z, 8);
    b.at(p.x, p.y, p.z, 0, () => { b.painted(6.4, 0.55, 0.45, 0, 5.25, 0, 'x', 2, 2); for (const e of [-1, 1]) b.lamp(e * 1.5, 5.2, 0, 0.85); b.roof(5.8, 4.4, 1.9, 2.8, 0.15, 1.6, 0.8, true, 1.6); });
  }
  b.tile = 'glaze'; b.at(PADS.pagoda.x, PADS.pagoda.h, PADS.pagoda.z + 6, 0, () => b.hall({ lamps: 7, w: 19, d: 19, tiers: 7, base: 1.4, fh: 3.7, shrink: 1.12, over: 2.3, square: true, roofH: 5.5 }));
  b.at(PADS.west.x, PADS.west.h, PADS.west.z, 0.5, () => {
    b.cyl('pave', 9, 8.6, 2.6, 0, -2, 0, 8);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; b.cyl('column', 0.26, 0.24, 4.6, Math.cos(a) * 5.4, 0.6, Math.sin(a) * 5.4, 8); }
    b.cyl('timber', 5.9, 5.9, 0.5, 0, 4.9, 0, 8, false); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.785; b.lamp(Math.cos(a) * 5.0, 4.9, Math.sin(a) * 5.0, 0.85); }
    b.roof(5.2, 7.2, 7.2, 0.15, 0.15, 4.6, 1.5, true, 1.8);
  }); b.tile = 'roof';
  return b;
}

/** Vùng cấm mọc cây: nền công trình. */
export const builtUp = (x: number, z: number) => {
  let w = 0;
  for (const k in PADS) if (k !== 'basin') w = Math.max(w, padWeight(PADS[k], x, z));
  return w;
};
