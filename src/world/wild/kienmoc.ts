import * as THREE from 'three';
import { SUN_DIR } from '../../core/shading';
import { clamp, mix, noise2, noise3, sstep } from '../../core/noise';
import { kienMoc, MOC, mocShade, trunkR, type Kien, type Limb } from './khu';
import type { Geo } from './forge';

const V = THREE.Vector3;
/** Bóng nắng đổ xiên bao nhiêu mét trên mỗi mét cao. */
export const SLANT: [number, number] = [SUN_DIR.x / SUN_DIR.y, SUN_DIR.z / SUN_DIR.y];
/** Một khúc gỗ tròn quanh đường tâm `l.at`, mặt gỗ gồ ghề; thân thì bạnh gốc thành gờ rễ. `k`: thưa bớt bao nhiêu lần cho bản nhìn từ xa. */
function bole(l: Limb, k: number) {
  const n0 = l.at.length - 1, big = l.kind === 'than', S = Math.max(big ? 30 : 5, Math.round((big ? 132 : l.kind === 'nhanh' ? 9 : 20) / k)), N = Math.max(4, Math.round((big ? 120 : n0 * (l.kind === 'nhanh' ? 1.5 : 3)) / k)), line = new THREE.CatmullRomCurve3(l.at.map(p => new V(...p))), P: number[] = [], M: number[] = [], I: number[] = [], up = new V(0, 1, 0), T = new V(), X = new V(), Y = new V(), p = new V();
  for (let j = 0; j <= N; j++) {
    const t = j / N; line.getPoint(t, p); line.getTangent(t, T).normalize(); if (big) { T.set(0, 1, 0); X.set(1, 0, 0); Y.set(0, 0, 1); } else { X.crossVectors(up, T); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); Y.crossVectors(T, X).normalize(); }
    const r = mix(l.r0, l.r1, Math.pow(t, l.kind === 'canh' ? 0.85 : 1)) * (l.kind === 'canh' ? 1 + 0.55 * Math.exp(-t * 16) : 1);
    for (let i = 0; i < S; i++) { const a = (i / S) * 6.28318530718, c = Math.cos(a), s = Math.sin(a), y = p.y - MOC.base, R = big ? trunkR(y, a) : r * (1 + 0.10 * noise3(c * 1.4 + p.x * 0.05, s * 1.4, p.z * 0.05) + 0.06 * Math.cos(a * 5 + p.x * 0.06 + p.z * 0.05)), v = s > 0 ? s * l.flat : s; P.push(p.x + (X.x * c + Y.x * v) * R, p.y + (X.y * c + Y.y * v) * R, p.z + (X.z * c + Y.z * v) * R); M.push(0); }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + ((i + 1) % S), c = a + S, d = b + S; if (big) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); } void M; return { P, I };
}
/** Cả thân, cành, rễ của Kiến Mộc gộp thành một khối. `k`: 1 là bản gần, lớn hơn là thưa. */
export function timber(ground: (x: number, z: number) => number, k: number): { geo: Geo; ball: number[]; tree: Kien } {
  const K = kienMoc(ground), P: number[] = [], I: number[] = [], /** Hướng thớ vỏ của từng khúc: góc quay quanh trục đứng, rồi độ chếch (255 là thân, đứng thẳng). */ W: number[] = []; for (const l of K.limbs) { if (k > 1 && l.kind === 'nhanh') continue; const q = bole(l, k), o = P.length / 3, e = l.at[l.at.length - 1], f = l.at[0], h = Math.hypot(e[0] - f[0], e[2] - f[2]), way = l.kind === 'than' ? [0, 255] : [Math.round(((Math.atan2(e[2] - f[2], e[0] - f[0]) / 6.28318530718 + 1) % 1) * 255), Math.round((0.82 + clamp(Math.atan2(e[1] - f[1], h), 0, 1.45) * 0.1) * 255)]; for (const v of q.P) P.push(v); for (let i = 0; i < q.P.length / 3; i++) W.push(way[0], way[1]); for (const i of q.I) I.push(i + o); }
  const g = new THREE.BufferGeometry(), m = P.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1)); g.computeVertexNormals(); const nor = g.getAttribute('normal').array as Float32Array, lit = new Uint8Array(m * 4);
  for (let i = 0; i < m; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], sh = mocShade(x, y, z, ...SLANT), low = sstep(0, 14, y - ground(x, z)); lit.set([sh * 255, W[i * 2], clamp(mix(0.42, 1, low) * (nor[i * 3 + 1] < -0.3 ? 0.66 : 1), 0, 1) * 255, W[i * 2 + 1]], i * 4); }
  g.computeBoundingSphere(); const s = g.boundingSphere!; return { geo: { pos: g.getAttribute('position').array as Float32Array, nor, lit, idx: g.index!.array as Uint32Array }, ball: [0, I.length, s.center.x, s.center.y, s.center.z, s.radius, 1], tree: K };
}
/** Nền rừng dưới tán thì chỉ lốm đốm nắng lọt. */
export function dapple(g: Geo) { const L = g.lit!, P = g.pos; for (let i = 0; i < L.length; i += 4) { const o = (i / 4) * 3, k = mocShade(P[o], P[o + 1], P[o + 2], ...SLANT); L[i] *= k; L[i + 1] *= k; } void noise2; }
