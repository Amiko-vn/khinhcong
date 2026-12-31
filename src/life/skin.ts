import * as THREE from 'three';
import { BONES } from './frame';

/** Uốn khối theo khung xương: mỗi người một hàng trong ảnh số `uBones`, mỗi khúc ba điểm ảnh (ma trận 3×4 theo hàng). `iSelf`: người ở hàng thứ mấy, chớp mắt, sắc áo, hạt giống. */
export const SKIN = /* glsl */ `
uniform highp sampler2D uBones; attribute vec4 aBone, aHold, iSelf; vec4 bnA, bnB, bnC;
/** Trộn các khúc xương của đỉnh này; gọi một lần rồi dùng \`put\` cho vị trí, \`way\` cho hướng. */
void bones(){
  int y = int(iSelf.x + 0.5); bnA = bnB = bnC = vec4(0.0);
  for (int i = 0; i < 4; i++) { float w = aHold[i]; if (w > 0.002) { int x = int(aBone[i] + 0.5) * 3; bnA += texelFetch(uBones, ivec2(x, y), 0) * w; bnB += texelFetch(uBones, ivec2(x + 1, y), 0) * w; bnC += texelFetch(uBones, ivec2(x + 2, y), 0) * w; } }
}
vec3 put(vec3 p){ vec4 q = vec4(p, 1.0); return vec3(dot(bnA, q), dot(bnB, q), dot(bnC, q)); }
vec3 way(vec3 n){ return vec3(dot(bnA.xyz, n), dot(bnB.xyz, n), dot(bnC.xyz, n)); }
`;
/** Bảng khung xương của mọi người, gửi lên card mỗi khung một lần. */
export class Rack {
  readonly data: Float32Array; readonly tex: THREE.DataTexture; readonly w = BONES * 3;
  constructor(readonly n: number) { this.data = new Float32Array(this.w * 4 * n); this.tex = new THREE.DataTexture(this.data, this.w, n, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true; }
  put(i: number, row: Float32Array) { this.data.set(row, i * this.w * 4); }
  send() { this.tex.needsUpdate = true; }
}
