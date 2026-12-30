import * as THREE from 'three';

/** Đài sen nhiều lớp cánh, khép mở được trong shader. Dùng cho toà sen của Pháp Tướng và đoá băng liên. */
/** Một lớp cánh: `n` cánh dài `len`, rộng `wide`; `shut`, `open`: ngả ra ngoài bao nhiêu radian lúc khép và lúc nở; mọc ở vòng bán kính `r`, cao `y`; `sharp`: nhọn cỡ nào (0 là cánh sen, 1 là gai băng). */
export interface Row { n: number; len: number; wide: number; shut: number; open: number; r: number; y: number; sharp?: number; turn?: number }
export function lotus(rows: Row[], along = 10, across = 6) {
  const P: number[] = [], L: number[] = [], B: number[] = [], I: number[] = [];
  for (const [k, q] of rows.entries()) for (let i = 0; i < q.n; i++) {
    const o = P.length / 3, s = q.sharp ?? 0, seed = Math.abs(Math.sin(k * 31.7 + i * 12.9) * 437.5) % 1, len = q.len * (1 + (seed - 0.5) * (0.10 + 0.5 * s)), yaw = ((i + (q.turn ?? 0)) / q.n) * Math.PI * 2 + (seed - 0.5) * 0.3 * s;
    for (let j = 0; j <= along; j++) for (let m = 0; m <= across; m++) {
      const v = j / along, u = (m / across) * 2 - 1, full = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, v * 0.94 + 0.06), 0.82)), 0.72), thorn = (1 - v) * 0.9 + 0.02, w = q.wide * (full * (1 - s) + thorn * s);
      P.push(u * w, len * v, -(u * u * w * 0.42 + v * v * v * len * 0.20 * (1 - s)) + (1 - Math.abs(u)) * w * 0.5 * s); L.push(yaw, q.shut, q.open, seed); B.push(q.r, q.y, v, u);
    }
    for (let j = 0; j < along; j++) for (let m = 0; m < across; m++) { const a = o + j * (across + 1) + m, b = a + across + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(L, 4)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/** Ngả cánh ra ngoài rồi xoay quanh tâm; `k`: nở mấy phần. */
export const PETAL = /* glsl */ `attribute vec4 aL, aB;
  void petal(inout vec3 p, inout vec3 n, float k){ float a = mix(aL.y, aL.z, k) * (0.92 + 0.16 * aL.w), c = cos(a), s = sin(a), C = cos(aL.x), S = sin(aL.x); p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c); p += vec3(0.0, aB.y, aB.x); p = vec3(p.x * C + p.z * S, p.y, -p.x * S + p.z * C); n = vec3(n.x * C + n.z * S, n.y, -n.x * S + n.z * C); }`;
