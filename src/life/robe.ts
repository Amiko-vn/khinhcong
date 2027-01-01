import * as THREE from 'three';
import { damp, mix, sstep } from '../core/noise';
import { Drape, LEG, Stance, type Cut, type P3, type Weather } from '../player/drape';
import { BELLY, FOOT, HIP, SHIN, THIGH, type Rest } from './frame';
import type { Garb } from './garb';

/**
 * Tà áo dưới đai của các đạo hữu, may và rủ theo đúng cách của nhân vật chính: bốn mảnh vải riêng (trước, sau, hai bên) treo từ đai, tính bằng `Drape`.
 * Khác ở chỗ vẽ: CPU chỉ giải lưới điểm điều khiển thưa, mặt vải cong trơn do card đồ hoạ tự dựng từ lưới ấy, nên nhiều người đứng gần nhau vẫn nhẹ.
 */
const V = THREE.Vector3, Q4 = THREE.Quaternion, ROWS = 12, COLS = [5, 6, 7, 7], AT = COLS.map((_, i) => COLS.slice(0, i).reduce((a, c) => a + c * ROWS, 0));
/** Số điểm điều khiển của một bộ tà áo; mỗi người thêm ba điểm ảnh ghi chỗ của hông. */
export const KNOTS = AT[3] + COLS[3] * ROWS, WIDE = KNOTS + 3;

/** Dáng nằm yên của bốn mảnh, trong hệ của hông. */
function cuts(g: Garb, hip: P3): Cut[] {
  const top = g.tie[0] - hip[1], drop = g.tie[0] - g.hem[0], A = (k: number) => mix(g.tie[1], g.hem[1], k), B = (k: number) => mix(g.tie[2], g.hem[2], k), Z = (k: number) => mix(g.tie[3], g.hem[3], k) - hip[2];
  const cone = (x: number, k: number, front: boolean, out: number): P3 => { const a = A(k) + out, b = B(k) + out, c = Math.sqrt(Math.max(0, 1 - (x / a) ** 2)); return [x, top - drop * k, Z(k) + (front ? b : -b) * c]; };
  const around = (t: number, k: number): P3 => [Math.sin(t) * A(k), top - drop * k, Z(k) + Math.cos(t) * B(k)], W = (w: readonly [number, number], k: number) => mix(w[0], w[1], k);
  // mép trước của tà bên luồn dưới tà trước, mép sau luồn dưới vạt sau, nên đứng yên thì kín, bước đi mới hé ra
  const foreT = (k: number) => Math.asin(Math.min(0.96, (W(g.front, k) - mix(0.020, 0.030, k)) / A(k))), rearT = (k: number) => Math.PI - Math.asin(Math.min(0.96, (W(g.back, k) - mix(0.022, 0.036, k)) / A(k)));
  const flat = (name: string, cols: number, front: boolean, w: readonly [number, number], out: number, o: Partial<Cut>): Cut => ({ name, cols, rows: ROWS, own: 0, face: () => (front ? 1 : -1), pad: () => 0.018, drag: 0.5, flare: 0, wave: 0.024, phase: 1, crisp: 0.35, bend: 0.03, high: 0.75, open: () => 0.06, rest: (c, r) => { const k = r / (ROWS - 1), u = (c / (cols - 1)) * 2 - 1; return cone((front ? u : -u) * W(w, k), k, front, out * sstep(0, 0.12, k)); }, ...o });
  const side = (s: 1 | -1): Cut => ({ name: s > 0 ? 'tà trái' : 'tà phải', cols: COLS[2], rows: ROWS, own: s, face: c => (c < COLS[2] * 0.5 ? 1 : -1), pad: c => (c < 2 ? 0.014 : 0.010), drag: 1, flare: 0.9, wave: 0.070, phase: s > 0 ? 0 : 2.1, crisp: 0.5, bend: 0.04, high: 1.05, open: c => (c < 1 || c >= COLS[2] - 2 ? 0.15 : 0.9), rest: (c, r) => { const k = r / (ROWS - 1), p = around(mix(foreT(k), rearT(k), c / (COLS[2] - 1)), k); p[0] *= s; return p; } });
  return [flat('tà trước', COLS[0], true, g.front, 0.013, {}), flat('vạt sau', COLS[1], false, g.back, 0.011, { drag: 1.1, flare: 0.6, wave: 0.075, bend: 0.04, high: 1.15, open: () => 0.18, phase: 3.4, crisp: 0.5, pad: () => 0.016 }), side(1), side(-1)];
}

/** Bộ tà áo của một người. */
export class Robe {
  readonly drape: Drape; private now = new Stance(); private vel = new V(); private shove = new V(); private calm = 0; private fresh = true; private hip: THREE.Vector3; private r0: THREE.Vector3[]; private spots: [number, THREE.Vector3][]; /** Mới tính xong, cần gửi lên card. */ stale = true;
  private v = new V(); private q = new Q4(); private e = new Q4(); private air: Weather = { air: new V(), push: new V(), floor: -9, calm: 0 };
  constructor(rest: Rest, readonly garb: Garb) {
    const g = garb, R = (this.r0 = rest.j.map(p => new V(...p))), h = (this.hip = R[HIP]), end = COLS[2] - 1, k = g.leg, fat = (a: number[]) => a.map((x, i) => (i ? x * k + (i === 2 || i === 3 ? 0.010 : 0) : x)) /* gối và ống quần phồng thêm một phân */, lap = (over: number, cols: number[], under: number, from: number, to: number, share: number, rim: number[]) => ({ over, cols, under, from, to, gap: 0.011, share, rim });
    this.spots = [0, 1].flatMap((i): [number, THREE.Vector3][] => { const s = i ? -1 : 1, t = R[THIGH + i], n = R[SHIN + i], f = R[FOOT + i]; return [[THIGH + i, new V(0, 0, 0.022).add(t)], [SHIN + i, new V(0, 0, 0.002).add(n)], [SHIN + i, new V(0, 0.01, 0.010).add(f)], [FOOT + i, new V(s * 0.012, -0.030, rest.toe * 0.92).add(f)], [FOOT + i, new V(0, -0.034, -0.050).add(f)]]; });
    const stand = this.spots.flatMap(([, p]) => [p.x - h.x, p.y - h.y, p.z - h.z]), last = [end, end - 1];
    this.drape = new Drape(cuts(g, [h.x, h.y, h.z]), [lap(1, [0, 1, 2], 2, end - 3, end, 0.4, last), lap(1, [5, 4, 3], 3, end - 3, end, 0.4, last), lap(0, [4, 3, 2], 2, 0, 3, 0.6, [0, 1]), lap(0, [0, 1, 2], 3, 0, 3, 0.6, [0, 1])], [], NIL, { belt: [g.tie[1] + 0.016, g.tie[2] + 0.014, g.tie[3] - h.z, g.edge - h.y + 0.004], hip: [g.tie[1] * 0.97, 0.15, g.tie[2] * 0.90, 0.01, g.tie[3] - h.z], fore: fat(LEG.fore), rear: fat(LEG.rear), stand });
    this.drape.pace = 0.0034; this.drape.most = 8;
  }
  reset() { this.fresh = true; this.drape.reset(); this.shove.set(0, 0, 0); }
  /** Mỗi khung hình chia làm mấy bước nhỏ: người đứng xa thì ít bước cho nhẹ. */
  finer(n: number) { const d = this.drape; d.least = n; d.pace = 0.0102 / n; d.most = n * 3; }
  /** Dời sang chỗ khác mà vải đi theo nguyên vẹn. */
  hold() { this.drape.moved = true; }
  /** `q`, `j`: hướng và gốc của các khúc xương (gốc ở chân người, chưa phóng to). `vel`, `wind`: của người, của gió; `floor`: mặt đất so với chân người, rất thấp là đang bay; `rest`: đang đứng yên trên đất. */
  update(dt: number, q: THREE.Quaternion[], j: THREE.Vector3[], vel: THREE.Vector3, wind: THREE.Vector3, floor: number, rest: boolean) {
    const { now, v, air: w, hip, r0 } = this, inv = this.q.copy(q[HIP]).invert(); if (this.fresh) { this.vel.copy(vel); this.fresh = false; } else { v.copy(this.vel).sub(vel).multiplyScalar(0.4 / dt).clampLength(0, 9); this.shove.lerp(v, damp(26, dt)); } this.vel.copy(vel);
    now.q.copy(q[HIP]); now.o.copy(j[HIP]);
    { // đai nằm giữa hông và bụng nên đi theo cả hai
      const e = this.e.copy(inv).multiply(q[BELLY]); e.slerp(ID, 0.45); v.copy(j[BELLY]).sub(j[HIP]).applyQuaternion(inv); const b = r0[BELLY]; now.belt.makeRotationFromQuaternion(e); const x = this.t.copy(hip).sub(b).applyQuaternion(e).add(v); now.belt.setPosition(x);
    }
    this.spots.forEach(([b, p], i) => { v.copy(p).sub(r0[b]).applyQuaternion(q[b]).add(j[b]).sub(j[HIP]).applyQuaternion(inv); now.joint[i * 3] = v.x; now.joint[i * 3 + 1] = v.y; now.joint[i * 3 + 2] = v.z; });
    const J = now.joint, bent = (o: number) => Math.max(J[o + 5] - J[o + 2], (Math.abs(J[o + 3]) - 0.085) * 1.2), still = rest ? 1 - sstep(0.15, 0.25, Math.max(bent(0), bent(15))) : 0; this.calm = mix(this.calm, still, damp(still > this.calm ? 4 : 12, dt));
    w.air.copy(wind).sub(vel); w.push.copy(this.shove); w.floor = floor; w.calm = this.calm; this.drape.step(dt, now, w); this.stale = true;
  }
  private t = new V();
  /** Ghi lưới điểm và chỗ của hông vào hàng `row` của tấm số liệu. */
  write(out: Float32Array, row: number, q: THREE.Quaternion, p: THREE.Vector3, grow: number) {
    const { P } = this.drape; let o = row * WIDE * 4; for (let i = 0; i < KNOTS * 3; i += 3, o += 4) { out[o] = P[i]; out[o + 1] = P[i + 1]; out[o + 2] = P[i + 2]; }
    const e = M.makeRotationFromQuaternion(q).elements; for (let r = 0; r < 3; r++, o += 4) { out[o] = e[r] * grow; out[o + 1] = e[4 + r] * grow; out[o + 2] = e[8 + r] * grow; out[o + 3] = (r ? (r > 1 ? p.z : p.y) : p.x) * grow; }
  }
}
const ID = new Q4(), NIL = new THREE.MeshBasicMaterial(), M = new THREE.Matrix4();

/** Dựng mặt vải từ lưới điều khiển (B-spline bậc ba, hai đầu đi đúng qua điểm biên). `position`: cột, hàng trên lưới, độ nhô của nếp; `aCut`: điểm đầu của mảnh, số cột, chiều pháp tuyến; `normal`: nếp đổi theo cột, theo hàng. */
const WEAVE = /* glsl */ `
uniform highp sampler2D uCloth; attribute vec4 iSelf; attribute vec3 aCut; varying vec2 vTile; varying vec2 vSelf;
vec4 bs(float t, float i, float n){ float u = 1.0 - t; vec4 w = vec4(u * u * u, 3.0 * t * t * t - 6.0 * t * t + 4.0, 3.0 * u * u * u - 6.0 * u * u + 4.0, t * t * t) / 6.0; if (i < 0.5) w = vec4(0.0, w.y + 2.0 * w.x, w.z - w.x, w.w); if (i > n - 2.5) w = vec4(w.x, w.y - w.w, w.z + 2.0 * w.w, 0.0); return w; }
vec4 bd(float t, float i, float n){ float u = 1.0 - t; vec4 w = vec4(-u * u, 3.0 * t * t - 4.0 * t, -3.0 * u * u + 4.0 * u, t * t) * 0.5; if (i < 0.5) w = vec4(0.0, w.y + 2.0 * w.x, w.z - w.x, w.w); if (i > n - 2.5) w = vec4(w.x, w.y - w.w, w.z + 2.0 * w.w, 0.0); return w; }
void sew(out vec3 P, out vec3 N){
  int y = int(iSelf.x + 0.5); float C = aCut.y, R = ${ROWS}.0, i = min(floor(position.x), C - 2.0), k = min(floor(position.y), R - 2.0); vec4 a = bs(position.x - i, i, C), da = bd(position.x - i, i, C), b = bs(position.y - k, k, R), db = bd(position.y - k, k, R); vec3 Du = vec3(0.0), Dv = vec3(0.0); P = vec3(0.0);
  for (int m = 0; m < 4; m++) { if (b[m] == 0.0 && db[m] == 0.0) continue; int r = int(k) + m - 1; vec3 s = vec3(0.0), d = vec3(0.0); for (int n = 0; n < 4; n++) { if (a[n] == 0.0 && da[n] == 0.0) continue; vec3 p = texelFetch(uCloth, ivec2(int(aCut.x + 0.5) + r * int(C + 0.5) + int(i) + n - 1, y), 0).xyz; s += p * a[n]; d += p * da[n]; } P += s * b[m]; Du += d * b[m]; Dv += s * db[m]; }
  N = normalize(cross(Dv, Du)) * aCut.z; P += N * position.z; N = normalize(cross(Dv + N * normal.y, Du + N * normal.x)) * aCut.z;
  vec4 X = texelFetch(uCloth, ivec2(${KNOTS}, y), 0), Y = texelFetch(uCloth, ivec2(${KNOTS + 1}, y), 0), Z = texelFetch(uCloth, ivec2(${KNOTS + 2}, y), 0), q = vec4(P, 1.0); P = vec3(dot(X, q), dot(Y, q), dot(Z, q)); N = normalize(vec3(dot(X.xyz, N), dot(Y.xyz, N), dot(Z.xyz, N)));
}
`;
/** Lưới vẽ của cả bộ, dùng chung cho mọi người; `fine`: dày thưa. Ảnh: bốn ô xếp ngang, trước, sau, trái, phải. */
export function pattern(pleat: number, fine: number) {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], cut: number[] = [], idx: number[] = []; let n = 0;
  const sew = (c: number, W: number, H: number, out: number, hem: (u: number) => number, amp: number, waves: number, phase: number) => {
    const C = COLS[c] - 1, R = ROWS - 1, edge = (u: number) => sstep(0.02, 0.26, Math.min(u, 1 - u)), f = (u: number, k: number) => amp * pleat * sstep(0.10, 1, k) * Math.sin(u * Math.PI * waves + phase + 0.5 * Math.sin(u * 7 + phase)) * edge(u), e = 1e-3;
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const u = i / W, k = (j / H) * hem(u); pos.push(u * C, k * R, f(u, k)); nor.push((f(u + e, k) - f(u - e, k)) / (2 * e) / C, (f(u, k + e) - f(u, k - e)) / (2 * e) / R, 0); uv.push((c + u) / 4, 1 - j / H); cut.push(AT[c], COLS[c], out); }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = n + j * (W + 1) + i, b = a + W + 1; if (out > 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); } n += (W + 1) * (H + 1);
  };
  const q = (x: number) => Math.max(4, Math.round(x * fine)), H = q(30);
  sew(0, q(14), H, 1, u => 1 - 0.030 * Math.abs(u * 2 - 1), 0.004, 3, 0.4); sew(1, q(20), H, 1, u => 1 - 0.020 * Math.abs(u * 2 - 1), 0.008, 5, 1.2); sew(2, q(28), H, 1, u => 0.965 - 0.035 * Math.sin(Math.PI * u) ** 0.8, 0.010, 8, 0.6); sew(3, q(28), H, -1, u => 0.965 - 0.035 * Math.sin(Math.PI * u) ** 0.8, 0.010, 8, 0.6);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aCut', new THREE.Float32BufferAttribute(cut, 3)); g.setIndex(idx); return g;
}
/** Tấm số liệu chung: mỗi người đang mặc tà áo thật một hàng. */
export class Loom {
  readonly data: Float32Array; readonly tex: THREE.DataTexture;
  constructor(readonly n: number) { this.data = new Float32Array(WIDE * n * 4); const t = (this.tex = new THREE.DataTexture(this.data, WIDE, n, THREE.RGBAFormat, THREE.FloatType)); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; }
}
/** Lụa của tà áo, và chất liệu đổ bóng đi kèm. */
export function silk(loom: Loom, map: THREE.Texture, inner: readonly [number, number, number], thin: number): [THREE.MeshStandardMaterial, THREE.MeshDepthMaterial] {
  const u = { uCloth: { value: loom.tex } }, m = new THREE.MeshStandardMaterial({ map, roughness: 0.66, metalness: 0, envMapIntensity: 0.95, side: THREE.DoubleSide }); const own = { ...u, uInner: { value: new THREE.Color().setRGB(...inner, THREE.SRGBColorSpace) }, uThin: { value: thin } };
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, own); s.vertexShader = s.vertexShader.replace('void main() {', `${WEAVE}\nvoid main() {\nvec3 sewP, sewN; sew(sewP, sewN); vTile = uv; vSelf = iSelf.zw;`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = sewN;').replace('#include <begin_vertex>', 'vec3 transformed = sewP;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec2 vTile, vSelf; uniform vec3 uInner; uniform float uThin;\nvoid main() {\n{ float see = smoothstep(0.22, 0.45, length(vViewPosition)); if (see < 1.0 && see < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }')
      .replace('#include <map_fragment>', 'vec3 cloth = sRGBTransferEOTF(texture2D(map, vMapUv)).rgb; diffuseColor.rgb = gl_FrontFacing ? cloth * mix(1.0, 0.86, smoothstep(0.55, 0.85, min(cloth.r, min(cloth.g, cloth.b)))) : mix(uInner, cloth, 0.35);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec3 L = directionalLights[0].direction; float back = clamp(-dot(normal, L), 0.0, 1.0) * 0.5 + pow(clamp(dot(normalize(vViewPosition), -L), 0.0, 1.0), 4.0) * 0.45; reflectedLight.directDiffuse += sunNow * RECIPROCAL_PI * diffuseColor.rgb * back * uThin;
  float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0); reflectedLight.indirectDiffuse *= 1.0 + 0.35 * rim; }`)
      .replace('#include <opaque_fragment>', '{ float top = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); if (top > 0.62) outgoingLight *= (0.62 + 0.34 * (1.0 - exp((0.62 - top) / 0.34))) / top; } // lụa trắng ngoài nắng không loá, còn thấy nếp, như áo nhân vật chính\n#include <opaque_fragment>');
  }; m.customProgramCacheKey = () => 'ta-ao';
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); d.onBeforeCompile = (s: any) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('void main() {', `${WEAVE}\nvoid main() {\nvec3 sewP, sewN; sew(sewP, sewN); vTile = uv; vSelf = iSelf.zw;`).replace('#include <begin_vertex>', 'vec3 transformed = sewP;'); }; d.customProgramCacheKey = () => 'ta-ao-bong';
  return [m, d];
}
