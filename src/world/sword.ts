import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { finish } from './builder';

const V = THREE.Vector3;
/** Các phần của một thanh kiếm, mũi chĩa xuống -Y, gốc toạ độ ở chỗ lưỡi gặp chắn tay. `len` dài lưỡi, `w` nửa bề ngang, `t` nửa bề dày. */
export function swordParts(len: number, w: number, t: number, h = w) {
  const P: number[] = [], U: number[] = [], I: number[] = [], N = 14;
  // mặt cắt tám cạnh: hai má lưỡi vát về hai mép, giữa có rãnh nông
  const sec = [[-1, 0], [-0.52, 0.90], [-0.34, 0.58], [0.34, 0.58], [0.52, 0.90], [1, 0], [0.52, -0.90], [0.34, -0.58], [-0.34, -0.58], [-0.52, -0.90]], K = sec.length;
  const at = (j: number, k: number) => { const u = j / N, tip = u > 0.88 ? 1 - (u - 0.88) / 0.12 : 1, a = (1 - u * 0.22) * Math.pow(Math.max(tip, 0), 0.8), s = sec[((k % K) + K) % K]; return new V(s[0] * w * a, -len * u, s[1] * t * a); };
  for (let k = 0; k < K; k++) for (let j = 0; j < N; j++) { const o = P.length / 3; for (const [a, b] of [[j, k], [j + 1, k], [j + 1, k + 1], [j, k + 1]]) { const p = at(a, b); P.push(p.x, p.y, p.z); U.push(b / K, a / N); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const blade = finish(P, U, I);
  // chắn tay hình cánh mây ôm lấy gốc lưỡi, chuôi quấn dây hai đầu bịt đồng, đốc kiếm hình nụ sen; `h` là cỡ của cả phần chuôi
  const g = new THREE.Shape(); g.moveTo(-1.9, 0.42); g.bezierCurveTo(-2.15, 0.10, -2.0, -0.42, -1.55, -0.40); g.bezierCurveTo(-1.25, -0.38, -1.25, -0.02, -1.0, -0.10); g.bezierCurveTo(-0.80, -0.62, -0.35, -0.62, 0, -1.25); g.bezierCurveTo(0.35, -0.62, 0.80, -0.62, 1.0, -0.10); g.bezierCurveTo(1.25, -0.02, 1.25, -0.38, 1.55, -0.40); g.bezierCurveTo(2.0, -0.42, 2.15, 0.10, 1.9, 0.42); g.bezierCurveTo(1.6, 0.30, 1.0, 0.34, 0.62, 0.62); g.lineTo(-0.62, 0.62); g.bezierCurveTo(-1.0, 0.34, -1.6, 0.30, -1.9, 0.42);
  const d = (t / h) * 1.5, flat = new THREE.ExtrudeGeometry(g, { depth: d, bevelEnabled: true, bevelSize: 0.10, bevelThickness: 0.12, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -d / 2).scale(h, h, h), ix = Array.from({ length: flat.getAttribute('position').count }, (_, i) => i); flat.setIndex(ix);
  const up = (p: number[][], seg = 18, sq = 0.78) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0] * h, q[1] * h)), seg).scale(1, 1, sq); // tiết diện bầu dục cho vừa tay nắm
  const wrap: number[][] = [[0.30, 0.95]]; for (let i = 0; i < 12; i++) wrap.push([0.33, 1.0 + i * 0.29], [0.37, 1.0 + i * 0.29 + 0.10], [0.33, 1.0 + i * 0.29 + 0.20]); wrap.push([0.30, 4.55]);
  const ends = mergeGeometries([up([[0.30, 0.55], [0.47, 0.62], [0.50, 0.78], [0.40, 0.95], [0.30, 1.0]]), up([[0.30, 4.45], [0.42, 4.52], [0.46, 4.66], [0.34, 4.80], [0.52, 5.00], [0.66, 5.28], [0.62, 5.58], [0.40, 5.86], [0.16, 6.04], [0.13, 6.18], [0, 6.24]])])!;
  return { blade, guard: flat as THREE.BufferGeometry, grip: up(wrap) as THREE.BufferGeometry, pommel: ends };
}
