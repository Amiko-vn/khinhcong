import * as THREE from 'three';
import { uTime } from '../core/shading';
import { damp } from '../core/noise';
import { outdoors } from '../world/plant';
import { shape } from '../beast/art';
import type { Hue } from '../core/burst';

const V = THREE.Vector3;
type P3 = [number, number, number];
/** Số đo của một ma đầu, lấy từ khối 3D (mét, chân ở y = 0, mặt quay về +Z; tay phải ở x âm). */
export interface Build {
  file: string; /** Khớp cổ, thắt lưng. */ neck: number; waist: number; /** Vai, khuỷu, cổ tay bên trái (x dương); bên phải lấy đối xứng nếu không ghi. */ left: [P3, P3, P3]; right?: [P3, P3, P3];
  /** Áo dài phủ chân: hai chân đi liền. Không thì mỗi chân cử động riêng. */ robe: boolean; /** Tà áo, tóc bay theo gió mạnh cỡ nào. */ cloth: number;
  /** Hai mắt phát sáng: x, y, z, cỡ. */ eyes: [number, number, number, number][]; /** Vũ khí: tệp khối, dài mấy mét, chỗ tay nắm cách đầu dưới bao nhiêu phần. */ arm?: { file: string; len: number; grip: number };
}
/** Một dáng: hướng bắp tay và cẳng tay phải, trái; hướng mũi vũ khí; thân xoay, ngả trước, nghiêng; chân co. Mọi hướng tính theo thân người. */
export interface Pose { r: [P3, P3]; l: [P3, P3]; w: P3; twist: number; lean: number; side: number; tuck: number }
const pose = (r: [P3, P3], l: [P3, P3], w: P3, twist = 0, lean = 0, side = 0, tuck = 0): Pose => ({ r, l, w, twist, lean, side, tuck });
const HANG: [P3, P3] = [[0.30, -0.95, 0.02], [0.16, -0.93, 0.32]], HANGR: [P3, P3] = [[-0.30, -0.95, 0.02], [-0.16, -0.93, 0.32]];
export const POSES = {
  /** Đứng nghỉ. */ nghi: pose(HANGR, HANG, [-0.10, -0.55, 0.83]),
  /** Lơ lửng, một tay đặt trước bụng. */ uy: pose([[-0.42, -0.90, 0.05], [-0.25, -0.70, 0.66]], [[0.30, -0.92, 0.20], [-0.62, -0.05, 0.78]], [-0.2, 0.80, 0.55]),
  /** Lướt đi: tay dang sau, thân ngả trước. */ luot: pose([[-0.55, -0.70, -0.45], [-0.45, -0.60, -0.66]], [[0.55, -0.70, -0.45], [0.45, -0.60, -0.66]], [-0.3, -0.25, -0.92], 0, 0.42, 0, 0.6),
  /** Giơ vũ khí quá đầu. */ gio: pose([[-0.45, 0.78, -0.30], [0.05, 0.93, -0.36]], [[0.60, -0.10, 0.75], [0.10, 0.20, 0.97]], [-0.15, 0.35, -0.92], -0.65, -0.16, 0, 0.2),
  /** Bổ xuống. */ bo: pose([[-0.05, -0.35, 0.93], [0.15, -0.60, 0.78]], [[0.75, -0.45, -0.45], [0.6, -0.55, -0.55]], [0.10, -0.45, 0.88], 0.55, 0.45, 0, 0.3),
  /** Vặn mình lấy đà chém ngang từ phải. */ ngang: pose([[-0.85, 0.05, -0.50], [-0.80, 0.30, -0.50]], [[0.20, -0.30, 0.93], [-0.60, 0.10, 0.78]], [-0.70, 0.25, -0.66], -0.95, 0.05, 0.08, 0.2),
  /** Chém ngang xong, tay sang trái. */ quet: pose([[0.45, -0.15, 0.88], [0.85, -0.05, 0.50]], [[0.75, -0.40, -0.50], [0.62, -0.45, -0.62]], [0.97, -0.05, 0.22], 1.0, 0.26, -0.08, 0.3),
  /** Vung ngược từ trái sang phải. */ nguoc: pose([[-0.90, 0.10, 0.42], [-0.93, 0.25, 0.20]], [[0.45, -0.45, 0.77], [-0.2, -0.1, 0.97]], [-0.96, 0.20, -0.15], -0.85, 0.20, 0.08, 0.3),
  /** Đâm thẳng. */ dam: pose([[-0.10, -0.08, 0.99], [0.02, 0.0, 1]], [[0.65, -0.10, -0.75], [0.55, 0.0, -0.83]], [0.02, 0.02, 1], 0.55, 0.30, 0, 0.5),
  /** Thu tay lấy đà đâm. */ thu: pose([[-0.55, -0.35, -0.76], [-0.20, 0.10, 0.97]], [[0.15, -0.10, 0.98], [0.0, 0.05, 1]], [0.05, 0.02, 1], -0.75, 0.10, 0, 0.4),
  /** Gọi phép: hai tay giơ cao. */ goi: pose([[-0.62, 0.62, 0.20], [-0.35, 0.92, 0.20]], [[0.62, 0.62, 0.20], [0.35, 0.92, 0.20]], [-0.2, 0.97, 0.1], 0, -0.22, 0, 0.15),
  /** Đẩy phép ra trước. */ day: pose([[-0.22, -0.18, 0.96], [-0.05, 0.05, 1]], [[0.22, -0.18, 0.96], [0.05, 0.05, 1]], [-0.2, 0.9, 0.35], 0, 0.24, 0, 0.3),
  /** Dang rộng hai tay, hút hay toả ra bốn phía. */ dang: pose([[-0.94, -0.05, 0.30], [-0.90, 0.28, 0.30]], [[0.94, -0.05, 0.30], [0.90, 0.28, 0.30]], [-0.5, 0.80, 0.30], 0, -0.26, 0, 0.1),
  /** Co người gom khí. */ gom: pose([[-0.35, -0.75, 0.55], [0.65, 0.10, 0.75]], [[0.35, -0.75, 0.55], [-0.65, 0.10, 0.75]], [0.2, 0.85, 0.45], 0, 0.36, 0, 0.7),
  /** Húc: vai đưa trước. */ huc: pose([[-0.60, -0.45, -0.66], [-0.30, -0.70, -0.60]], [[0.30, -0.35, 0.89], [-0.55, 0.05, 0.83]], [-0.35, 0.05, -0.93], 0.75, 0.75, 0, 0.8),
  /** Bị đánh bật. */ bat: pose([[-0.75, -0.20, 0.62], [-0.55, -0.25, 0.80]], [[0.75, -0.20, 0.62], [0.55, -0.25, 0.80]], [-0.6, 0.2, 0.77], 0.25, -0.50, 0.12, 0.5),
} satisfies Record<string, Pose>;
export type PoseName = keyof typeof POSES;

const HEAD = /* glsl */ `
attribute vec4 aArm; varying vec3 vRest; varying float vHem; uniform float uTime, uSeed, uNeck, uWaist, uCloth, uGrow; uniform vec3 uJL[3], uJR[3], uWind, uBody, uTurn; uniform vec4 uQ[4], uLeg;
vec3 qr(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
mat3 mx(float a){ float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 my(float a){ float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 mz(float a){ float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
/** Mọi cử động tính từ vị trí ở dáng gốc \`q\`: chân, tà áo, hai cánh tay, thân, đầu. */
void move(inout vec3 p, inout vec3 n){
  vec3 q = p; float t = uTime + uSeed * 5.0, arm = clamp(aArm.x + aArm.y, 0.0, 1.0), body = 1.0 - arm, hip = uWaist - 0.10;
  // chân: co lên và đánh ra sau khi bay
  float dn = max(0.0, hip - q.y), left = uLeg.w > 0.5 ? 0.5 : smoothstep(-0.05, 0.05, q.x), kn = hip * 0.52; vec3 h = vec3(0.0, hip, 0.0);
  { float a = mix(uLeg.y, uLeg.x, left) * smoothstep(0.0, 0.16, dn) * body, b = uLeg.z * mix(0.75, 1.15, left) * smoothstep(kn + 0.10, kn - 0.10, q.y) * body; vec3 k = vec3(q.x, kn, 0.02); mat3 m = mx(b); p = m * (p - k) + k; n = m * n; m = mx(a); p = m * (p - h) + h; n = m * n; }
  // hai tay: cẳng xoay quanh khuỷu, rồi cả cánh xoay quanh vai
  if (arm > 0.003) { bool L = q.x > 0.0; vec3 S = L ? uJL[0] : uJR[0], E = L ? uJL[1] : uJR[1]; vec4 u = L ? uQ[0] : uQ[2], f = L ? uQ[1] : uQ[3]; vec3 W = L ? uJL[2] : uJR[2], E1 = S + qr(u, E - S), a = S + qr(u, q - S), ax = normalize(W - E), c = E + ax * clamp(dot(q - E, ax), 0.0, length(W - E)), d = q - c; float hang = smoothstep(0.10, 0.34, length(d)) * smoothstep(0.02, -0.08, d.y) * 0.80; // ống tay rộng: phần xa cẳng tay thì rủ thẳng xuống, chỉ quay ngang theo cẳng tay để hai lớp vải không lộn mặt
    vec2 h0 = normalize(ax.xz + 1e-4), h1 = qr(f, ax).xz; float hl = length(h1); h1 /= max(hl, 1e-4); hang *= smoothstep(0.12, 0.45, hl); vec2 tw = vec2(dot(h0, h1), h0.x * h1.y - h0.y * h1.x); mat3 yw = mat3(tw.x, 0.0, tw.y, 0.0, 1.0, 0.0, -tw.y, 0.0, tw.x);
    vec3 b = E1 + qr(f, c - E) + mix(qr(f, d), yw * d, hang); p = p * (1.0 - arm) + a * aArm.x + b * aArm.y; n = normalize(n * (1.0 - arm) + qr(u, n) * aArm.x + mix(qr(f, n), yw * n, hang) * aArm.y); }
  // vải và tóc: phần nào càng xa thân, càng thấp thì càng bay theo gió
  float skirt = smoothstep(uWaist * 0.95, 0.0, q.y) * body, mane = smoothstep(-0.05, -0.16, q.z) * smoothstep(uWaist * 0.75, uNeck, q.y) * body, sl = aArm.y * smoothstep(0.02, 0.12, length(q - (q.x > 0.0 ? uJL[2] : uJR[2]))) * 0.25; vHem = max(skirt, mane);
  float g = skirt * skirt * smoothstep(0.03, 0.18, length(q.xz)) + mane * 0.35 + sl, sp = length(uWind); vec3 wave = vec3(sin(t * 2.3 + q.y * 5.0 + q.z * 4.0), 0.35 * sin(t * 3.1 + q.x * 7.0), cos(t * 1.9 + q.y * 4.0 + q.x * 5.0)) * (0.030 + 0.045 * sp) + vec3(sin(t * 8.0 - q.y * 9.0 + q.x * 6.0), 0.0, cos(t * 7.0 - q.y * 8.0)) * 0.030 * sp;
  p += (uWind * 0.42 + wave) * g * uCloth;
  // thở
  p += n * 0.006 * sin(t * 1.6) * smoothstep(uWaist, uNeck - 0.12, q.y) * smoothstep(uNeck, uNeck - 0.10, q.y) * body;
  // đầu quay theo mục tiêu
  float hd = smoothstep(uNeck - 0.04, uNeck + 0.07, q.y) * body; vec3 o = vec3(0.0, uNeck, -0.01); mat3 m = my(uTurn.x * hd) * mx(uTurn.y * hd); p = m * (p - o) + o; n = m * n;
  // thân xoay, ngả, nghiêng quanh thắt lưng; tay đi trọn theo thân
  float ub = max(smoothstep(uWaist - 0.20, uWaist + 0.22, q.y), arm); o = vec3(0.0, uWaist, 0.0); m = my(uBody.x * ub) * mz(-uBody.z * ub) * mx(uBody.y * ub); p = m * (p - o) + o; n = m * n;
  p *= uGrow;
}
`;
/** Vùng đang đứng tối cỡ nào, 0 là trời quang; càng tối ma đầu càng hắt sáng để còn nhìn ra. */
export const DUSK = { value: 0 };
const GLOW = /* glsl */ `varying vec3 vRest; varying float vHem; uniform float uDusk, uSkin, uTime, uDie, uHit, uRage, uSeed, uGrow; uniform vec3 uHue; uniform vec4 uEyes[2]; float metalMix = 0.0;
float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1)), f.x), f.y), f.z); }
float burnAt(){ return n3(vRest * 7.0 + uSeed) * 0.65 + n3(vRest * 19.0) * 0.35 - uDie * 1.12; }
`;

/** Đọc ảnh ở luồng nền rồi mới đưa lên card, kẻo khựng. */
async function image(f: string) {
  const r = await fetch(`${import.meta.env.BASE_URL}${f}`); if (!r.ok) throw new Error(`${f}: ${r.status}`);
  const t = new THREE.Texture(await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export interface Skin { geo: THREE.BufferGeometry; map: THREE.Texture; nor: THREE.Texture }
const got = new Map<string, Promise<Skin>>();
export const skin = (f: string) => got.get(f) ?? got.set(f, Promise.all([shape(`ma/${f}.bin`), image(`ma/${f}.jpg`), image(`ma/${f}-n.jpg`)]).then(([geo, map, nor]) => {
  if (!geo.getAttribute('aArm')) geo.setAttribute('aArm', new THREE.BufferAttribute(new Uint8Array(geo.getAttribute('position').count * 4), 4, true)); geo.computeBoundingSphere(); geo.boundingSphere!.radius *= 1.5; return { geo, map, nor }; })).get(f)!;

const Q = new THREE.Quaternion(), A = new V(), B = new V(), M = new THREE.Matrix4(), Y = new V(0, 1, 0);
/** Lò xo tới hạn cho một hướng: đổi dáng thì tăng tốc rồi hãm lại chứ không giật. */
class Aim { v = new V(); d: THREE.Vector3; constructor(p: P3) { this.d = new V(...p).normalize(); } to(p: P3, k: number, dt: number) { A.set(...p).normalize(); const f = Math.exp(-k * dt); B.subVectors(this.d, A); const c = this.v.clone().addScaledVector(B, k).multiplyScalar(dt); this.v.addScaledVector(c, -k).multiplyScalar(f); this.d.copy(A).add(B.add(c).multiplyScalar(f)); if (this.d.lengthSq() < 1e-4) this.d.copy(A); return this.d; } }
class Ease { x = 0; v = 0; to(p: number, k: number, dt: number) { const f = Math.exp(-k * dt), b = this.x - p, c = (this.v + b * k) * dt; this.v = (this.v - c * k) * f; return (this.x = p + (b + c) * f); } }

/** Thân xác một ma đầu. Mỗi người một bộ biến riêng, khối và ảnh dùng chung theo loại. */
export class Body {
  group = new THREE.Group(); private arms: Aim[]; private tip: Aim; private bend = [0, 1, 2, 3].map(() => new Ease()); private legs = [0, 1, 2].map(() => new Ease()); private wind = new V(); private look = new V(); private rest: [THREE.Vector3, THREE.Vector3][]; private J: THREE.Vector3[][]; private held: THREE.Mesh | null = null; private quick = 10; private at: Pose = POSES.nghi; readonly hand = new V(); /** Mũi vũ khí, toạ độ thế giới. */ readonly point = new V(); private was = new V();
  readonly u: Record<string, { value: any }>; mats: THREE.Material[] = [];
  constructor(readonly b: Build, s: Skin, w: Skin | null, hue: Hue, seed: number, grow = 1) {
    const L = b.left.map(p => new V(...p)), R = (b.right ?? b.left.map(p => [-p[0], p[1], p[2]] as P3)).map(p => new V(...p)); this.J = [L, R]; this.rest = [L, R].map(j => [j[1].clone().sub(j[0]).normalize(), j[2].clone().sub(j[1]).normalize()]); this.arms = [POSES.nghi.l[0], POSES.nghi.l[1], POSES.nghi.r[0], POSES.nghi.r[1]].map(p => new Aim(p)); this.tip = new Aim(POSES.nghi.w);
    this.u = { uTime, uSeed: { value: seed }, uNeck: { value: b.neck }, uWaist: { value: b.waist }, uCloth: { value: b.cloth }, uGrow: { value: grow }, uJL: { value: L }, uJR: { value: R }, uWind: { value: this.wind }, uBody: { value: new V() }, uTurn: { value: this.look }, uQ: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 1)) }, uLeg: { value: new THREE.Vector4(0, 0, 0, b.robe ? 1 : 0) }, uDie: { value: 0 }, uHit: { value: 0 }, uRage: { value: 0 }, uDusk: DUSK, uSkin: { value: 0 }, uHue: { value: new V(...hue) }, uEyes: { value: b.eyes.map(e => new THREE.Vector4(...e)) } };
    const m = this.cloth(s, true), g = new THREE.Mesh(s.geo, m), d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.onBeforeCompile = (x: any) => { this.bend_(x); x.vertexShader = x.vertexShader.replace('#include <begin_vertex>', 'vec3 mp = position, mn = normal; vRest = position; move(mp, mn); vec3 transformed = mp;'); x.fragmentShader = x.fragmentShader.replace('void main() {', `${GLOW}\nvoid main() { if (uDie > 0.001 && burnAt() < 0.0) discard;`); }; d.customProgramCacheKey = () => 'ma-bong';
    g.customDepthMaterial = d; g.castShadow = g.receiveShadow = true; this.group.add(g); this.mats.push(m, d);
    if (w && b.arm) { const x = this.cloth(w, false); this.held = new THREE.Mesh(w.geo, x); this.held.castShadow = true; this.held.matrixAutoUpdate = false; this.group.add(this.held); this.mats.push(x); }
  }
  private bend_(s: any) { Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('void main() {', `${HEAD}\nvoid main() {`); }
  private cloth(s: Skin, body: boolean) {
    const m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.nor, roughness: 0.72, metalness: 0, envMapIntensity: 0.95 });
    m.onBeforeCompile = (x: any) => {
      if (body) { this.bend_(x); x.vertexShader = x.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 mp = position, objectNormal = normal; vRest = position; move(mp, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = mp;'); }
      else { Object.assign(x.uniforms, this.u); x.vertexShader = x.vertexShader.replace('void main() {', 'varying vec3 vRest; varying float vHem;\nvoid main() { vRest = position; vHem = 0.0;'); }
      x.fragmentShader = x.fragmentShader.replace('void main() {', `${GLOW}\nvoid main() { float burn = 1.0; if (uDie > 0.001) { burn = burnAt(); if (burn < 0.0) discard; }\n{ float see = smoothstep(0.6 + uGrow * 0.3, 1.2 + uGrow * 1.1, length(vViewPosition)); if (see < 1.0 && see < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }`)
        .replace('#include <map_fragment>', 'diffuseColor *= sRGBTransferEOTF(texture2D(map, vMapUv));')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n{ vec3 c = diffuseColor.rgb; float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), gold = smoothstep(0.05, 0.16, c.r - c.b) * smoothstep(0.08, 0.24, c.g) * smoothstep(0.35, 0.6, c.g / max(c.r, 1e-3)); roughnessFactor = mix(roughnessFactor, 0.38, gold); metalMix = gold * 0.7; }')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness;').replace('#include <lights_physical_fragment>', 'metalnessFactor = max(metalnessFactor, metalMix);\n#include <lights_physical_fragment>')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 wn = inverseTransformDirection(normal, viewMatrix); float fr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.2);
  vec3 q = vRest * ${body ? '1.0' : '2.3'} + 9.0;
  if (uSkin > 0.5 && uSkin < 1.5) { float k = n3(q * 7.0 + uSeed) * 0.45 + n3(q * 19.0) * 0.32 + n3(q * 53.0) * 0.23, ice = smoothstep(0.36, 0.84, k + wn.y * 0.40), l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(l * vec3(0.40, 0.85, 1.45) + vec3(0.004, 0.022, 0.055), vec3(0.50, 0.70, 0.90) * (0.72 + 0.5 * n3(q * 70.0)), ice * 0.85); roughnessFactor = mix(roughnessFactor, 0.30, ice * 0.7); totalEmissiveRadiance += vec3(0.03, 0.20, 0.42) * (1.0 - ice) * smoothstep(0.42, 0.50, k); }
  if (uSkin > 1.5) { float a = abs(n3(q * vec3(8.0, 6.0, 8.0) + uSeed) - 0.5), b = abs(n3(q * 17.0 + 7.0) - 0.5), v = smoothstep(0.030, 0.0, a) + 0.5 * smoothstep(0.030, 0.0, b); diffuseColor.rgb *= vec3(1.35, 1.05, 0.72); totalEmissiveRadiance += uHue * v * (0.34 + 0.16 * sin(uTime * 2.3 + vRest.y * 6.0 + uSeed)); }
  totalEmissiveRadiance += (pow(diffuseColor.rgb, vec3(0.80)) * (0.42 + 0.34 * wn.y) * mix(vec3(1.0), normalize(uHue + 0.35) * 1.7, 0.45) + uHue * fr * 0.20) * uDusk;
  totalEmissiveRadiance += uHue * fr * (0.035 + uRage * 0.80) + vec3(1.0, 0.9, 0.8) * uHit * (0.25 + fr);
  ${body ? 'for (int i = 0; i < 2; i++) { vec3 d = (vRest - uEyes[i].xyz) / uEyes[i].w; float e = exp(-dot(d * vec3(1.0, 1.9, 0.8), d * vec3(1.0, 1.9, 0.8)) * 1.6); totalEmissiveRadiance += uHue * e * (1.5 + uRage * 2.5) * (0.85 + 0.15 * sin(uTime * 9.0 + uSeed)); }' : 'totalEmissiveRadiance += uHue * uRage * 0.25 * smoothstep(0.35, 1.0, vRest.y);'}
  if (uDie > 0.001) totalEmissiveRadiance += uHue * smoothstep(0.10, 0.0, burn) * 5.0; }`);
    };
    m.customProgramCacheKey = () => (body ? 'ma-than' : 'ma-khi'); outdoors(m); return m;
  }
  /** Đổi dáng; `quick` càng lớn càng nhanh (10 là chuyển dáng thường, 26 là ra đòn). */
  pose(n: PoseName, quick = 10) { this.at = POSES[n]; this.quick = quick; }
  /** `vel`: vận tốc theo thân người (m/s); `look`: hướng nhìn lệch khỏi thân. */
  update(dt: number, vel: THREE.Vector3, look: { x: number; y: number }, fly: number) {
    const k = this.quick, p = this.at, d = [p.l[0], p.l[1], p.r[0], p.r[1]], q = this.u.uQ.value as THREE.Vector4[]; dt = Math.min(dt, 0.05);
    d.forEach((x, i) => { const a = this.arms[i].to(x, k * (i % 2 ? 1.25 : 1), dt); Q.setFromUnitVectors(this.rest[i >> 1][i % 2], B.copy(a).normalize()); q[i].set(Q.x, Q.y, Q.z, Q.w); });
    const b = this.u.uBody.value as THREE.Vector3; b.set(this.bend[0].to(p.twist, k * 0.9, dt), this.bend[1].to(p.lean, k * 0.8, dt), this.bend[2].to(p.side, k * 0.8, dt)); const l = this.u.uLeg.value as THREE.Vector4, t = p.tuck * fly; l.x = this.legs[0].to((this.b.robe ? 0.30 : -0.35) * t + 0.25 * fly * p.lean, 6, dt); l.y = this.legs[1].to((this.b.robe ? 0.30 : 0.45) * t + 0.25 * fly * p.lean, 6, dt); l.z = this.legs[2].to((this.b.robe ? 0.25 : 1.0) * t, 6, dt);
    A.copy(vel).multiplyScalar(-1 / 16).clampLength(0, 1.5); A.y *= 0.6; this.wind.lerp(A, damp(5, dt)); this.look.x += (look.x - this.look.x) * damp(5, dt); this.look.y += (look.y - this.look.y) * damp(5, dt); const u = this.u; u.uHit.value *= 1 - damp(9, dt);
    // bàn tay phải và vũ khí: tính lại đúng chuỗi khớp trong shader
    const J = this.J[1], q2 = Q.set(q[2].x, q[2].y, q[2].z, q[2].w), e = B.subVectors(J[1], J[0]).applyQuaternion(q2).add(J[0]).clone(), h = A.subVectors(J[2], J[1]).applyQuaternion(Q.set(q[3].x, q[3].y, q[3].z, q[3].w)).add(e).clone(), o = new V(0, this.b.waist, 0); M.makeRotationY(b.x).multiply(new THREE.Matrix4().makeRotationZ(-b.z)).multiply(new THREE.Matrix4().makeRotationX(b.y));
    const g = u.uGrow.value as number, w = this.tip.to(p.w, k * 1.1, dt).clone().normalize(), dir = w.applyMatrix4(M).normalize(); h.addScaledVector(A.subVectors(J[2], J[1]).applyQuaternion(Q).normalize(), 0.07); h.sub(o).applyMatrix4(M).add(o).multiplyScalar(g);
    if (this.held) { const a = this.b.arm!, s = a.len * g, face = new V().crossVectors(dir, B.set(0, 1, 0).applyMatrix4(M)); if (face.lengthSq() < 0.01) face.set(1, 0, 0); face.normalize(); const z = new V().crossVectors(face, dir).normalize(); M.makeBasis(new V().crossVectors(dir, z).normalize(), dir, z).scale(new V(s, s, s)); M.setPosition(h.clone().addScaledVector(dir, -a.grip * s)); this.held.matrix.copy(M); this.held.matrixWorldNeedsUpdate = true; }
    this.group.updateMatrixWorld(); this.was.copy(this.point); this.hand.copy(h).applyMatrix4(this.group.matrixWorld); this.point.copy(h).addScaledVector(dir, (this.b.arm ? this.b.arm.len * (1 - this.b.arm.grip) : 0.35) * g).applyMatrix4(this.group.matrixWorld);
  }
  dispose() { for (const m of this.mats) m.dispose(); }
}
