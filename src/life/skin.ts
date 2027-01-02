import * as THREE from 'three';
import { BONES, CHEST, FOOT, FORE, HAIR, HAND, SHIN, SKIRT, THIGH, UPPER, type Rest } from './frame';
import { HULL_END, YIELD } from './hull';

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
uniform vec3 uLeg[6], uArm[6]; // khớp ở dáng gốc: đùi, gối, cổ chân; vai, khuỷu, cổ tay (trái rồi phải)
/** Khúc xương \`b\`: ma trận để nguyên theo hàng. */
void rig(int b, int y, out vec4 a, out vec4 c, out vec4 d){ a = texelFetch(uBones, ivec2(b * 3, y), 0); c = texelFetch(uBones, ivec2(b * 3 + 1, y), 0); d = texelFetch(uBones, ivec2(b * 3 + 2, y), 0); }
/** Phủ vải ra ngoài khúc tay chân \`A\`–\`B\` bán kính \`R\`: điểm nào còn nằm bên trong thì dời theo hướng \`d\` cho tới khi trùm hẳn, thoải dần ra hai bên như vải vắt qua. Lớp trong vẫn nằm trong lớp ngoài. */
void drape(inout vec3 q, inout vec3 n, vec3 A, vec3 B, vec3 d, float R, float w){
  vec3 u = B - A, o = A - q; float ud = dot(u, d), od = dot(o, d); vec3 up = u - d * ud, op = o - d * od;
  float s = clamp((ud * R * 1.25 - dot(op, up)) / max(dot(up, up), 1e-5), 0.0, 1.0); vec3 m = op + up * s; float k = R + od + ud * s - 0.4 * dot(m, m) / R; if (k <= 0.0 || w <= 0.0) return;
  k = min(k, 0.36) * w; q += d * k * 0.9; float e = dot(n, d); n = normalize(mix(n, normalize(d - m * (0.8 / R)) * sign(e), smoothstep(0.0, 0.05, k) * smoothstep(0.05, 0.5, abs(e)) * 0.7));
}
/** Váy luôn trùm ngoài chân, tóc luôn vắt ngoài khuỷu tay: vải chỉ tính ở mươi dải thưa, chân tay lọt giữa hai dải thì chọc qua mặt vải. \`p\`: chỗ ở dáng gốc. */
void cover(inout vec3 q, inout vec3 n, vec3 p){
  float sk = 0.0, hr = 0.0; for (int i = 0; i < 4; i++) { float b = aBone[i] + 0.5; if (b > ${SKIRT}.0) sk += aHold[i]; else if (b > ${HAIR}.0) hr += aHold[i]; } if (sk < 0.4 && hr < 0.4) return;
  int y = int(iSelf.x + 0.5); vec4 a, b, c;
  if (sk >= 0.4) { float on = texelFetch(uBones, ivec2(${BONES * 3}, y), 0).x * smoothstep(0.4, 0.9, sk); if (on <= 0.0) return; vec3 r = normalize(vec3(p.x, 0.0, p.z - uLeg[0].z) + vec3(0.0, 0.0, 1e-4));
    for (int i = 0; i < 2; i++) { vec3 T = uLeg[i], K = uLeg[i + 2], F = uLeg[i + 4]; float low = 1.0 - smoothstep(K.y - 0.02, K.y + 0.12, p.y);
      rig(${THIGH} + i, y, a, b, c); drape(q, n, vec3(dot(a, vec4(T, 1.0)), dot(b, vec4(T, 1.0)), dot(c, vec4(T, 1.0))), vec3(dot(a, vec4(K, 1.0)), dot(b, vec4(K, 1.0)), dot(c, vec4(K, 1.0))), normalize(vec3(dot(a.xyz, r), dot(b.xyz, r), dot(c.xyz, r))), 0.088, on);
      if (low > 0.0) { rig(${SHIN} + i, y, a, b, c); drape(q, n, vec3(dot(a, vec4(K, 1.0)), dot(b, vec4(K, 1.0)), dot(c, vec4(K, 1.0))), vec3(dot(a, vec4(F, 1.0)), dot(b, vec4(F, 1.0)), dot(c, vec4(F, 1.0))), normalize(vec3(dot(a.xyz, r), dot(b.xyz, r), dot(c.xyz, r))), 0.092, on * low); } } }
  else { rig(${CHEST}, y, a, b, c); vec3 d = -normalize(vec3(a.z, b.z, c.z)); float on = smoothstep(0.4, 0.9, hr); for (int i = 0; i < 2; i++) { vec3 E = uArm[i + 2], H = uArm[i + 4], S = uArm[i]; rig(${FORE} + i, y, a, b, c); vec3 e = vec3(dot(a, vec4(E, 1.0)), dot(b, vec4(E, 1.0)), dot(c, vec4(E, 1.0))), h = vec3(dot(a, vec4(H, 1.0)), dot(b, vec4(H, 1.0)), dot(c, vec4(H, 1.0))); rig(${UPPER} + i, y, a, b, c); vec3 g = vec3(dot(a, vec4(S, 1.0)), dot(b, vec4(S, 1.0)), dot(c, vec4(S, 1.0))); drape(q, n, mix(g, e, 0.45), e, d, 0.085, on); drape(q, n, e, h, d, 0.080, on); } }
}
${YIELD}`;
/** Khớp tay chân ở dáng gốc, cho \`cover\`. */
export const limbs = (r: Rest) => { const at = (...k: number[]) => k.flatMap(b => [0, 1].map(i => new THREE.Vector3(...r.j[b + i]))); return { uLeg: { value: at(THIGH, SHIN, FOOT) }, uArm: { value: at(UPPER, FORE, HAND) } }; };
/** Bảng khung xương của mọi người, gửi lên card mỗi khung một lần. Ba điểm ảnh cuối hàng: váy có đang buông quanh chân không (0 là đang trải trên đất). */
export class Rack {
  readonly data: Float32Array; readonly tex: THREE.DataTexture; readonly w = HULL_END;
  constructor(readonly n: number) { this.data = new Float32Array(this.w * 4 * n); this.tex = new THREE.DataTexture(this.data, this.w, n, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true; }
  put(i: number, row: Float32Array) { this.data.set(row, i * this.w * 4); }
  send() { this.tex.needsUpdate = true; }
}
