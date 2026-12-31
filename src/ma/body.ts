import * as THREE from 'three';
import { uTime } from '../core/shading';
import { clamp, damp, mix, sstep } from '../core/noise';
import { outdoors } from '../world/plant';
import { shape } from '../beast/art';
import { relief } from '../core/files';
import type { Hue } from '../core/burst';

import { Gait } from './gait';
import { POSES, SWINGS, type Key, type P3, type Pose, type PoseName, type SwingName } from './poses';

const V = THREE.Vector3;
export type { PoseName };
/** Số đo của một ma đầu, lấy từ khối 3D (mét, chân ở y = 0, mặt quay về +Z; tay phải ở x âm). */
export interface Build {
  file: string; /** Khớp cổ, thắt lưng. */ neck: number; waist: number; /** Vai, khuỷu, cổ tay bên trái (x dương); bên phải lấy đối xứng nếu không ghi. */ left: [P3, P3, P3]; right?: [P3, P3, P3];
  /** Áo phủ tới sát đất, không thấy bàn chân. */ long?: boolean; /** Cổ chân trái: x, z; không ghi thì 0.22, -0.03. */ foot?: [number, number]; /** Mép áo cách đất bao nhiêu mét. */ hem?: number; /** Tà áo, tóc bay theo gió mạnh cỡ nào. */ cloth: number;
  /** Hai mắt phát sáng: x, y, z, cỡ. */ eyes: [number, number, number, number][]; /** Vũ khí: tệp khối, dài mấy mét, chỗ tay nắm cách đầu dưới bao nhiêu phần. */ arm?: { file: string; len: number; grip: number; /** Tay trái nắm cán cách tay phải mấy mét, dương là về phía mũi; `both`: lúc chém cũng cầm hai tay. */ off?: number; both?: boolean }; /** Bàn tay to gấp mấy cỡ thường (từ cổ tay tới chân ngón 10 cm). */ palm?: number;
}
const HEAD = /* glsl */ `
attribute vec4 aArm; varying vec3 vRest; varying float vHem; uniform float uTime, uSeed, uNeck, uWaist, uCloth, uGrow, uHem, uLow, uSpin; uniform vec3 uJL[3], uJR[3], uWind, uBody, uTurn, uLJ[6], uLP[6], uPO; uniform vec4 uQ[4], uLQ[6], uPQ, uHQ[2]; uniform vec3 uCurl; uniform float uPalm;
vec3 qr(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
mat3 mx(float a){ float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 my(float a){ float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 mz(float a){ float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
/** Chân bên \`o\` (0 trái, 3 phải): đùi, cẳng, bàn chân. \`sk\`: là tà áo thì treo từ đùi, dưới gối rủ xuống, bị cẳng chân đẩy ra trước hay ra sau. */
vec3 limb(int o, vec3 q, vec3 n0, float sk, out vec3 nn){
  vec3 H = uLJ[o], K = uLJ[o + 1], A = uLJ[o + 2], a = uLP[o] + qr(uLQ[o], q - H), b = uLP[o + 1] + qr(uLQ[o + 1], q - K), c = uLP[o + 2] + qr(uLQ[o + 2], q - A); float kw = smoothstep(K.y + 0.09, K.y - 0.09, q.y), aw = smoothstep(A.y + 0.05, A.y - 0.02, q.y); vec3 r = mix(mix(a, b, kw), c, aw), na = qr(uLQ[o], n0); nn = mix(mix(na, qr(uLQ[o + 1], n0), kw), qr(uLQ[o + 2], n0), aw);
  if (sk > 0.0) { float h = K.y - q.y, ky = q.y + 0.5 * (h + sqrt(h * h + 0.040)), tilt = length(qr(uLQ[o], vec3(0.0, 1.0, 0.0)).xz); vec3 ax = normalize(K - H), g = vec3(q.x, ky, q.z) - H, on = ax * dot(g, ax), off = g - on; off *= mix(1.0, min(1.0, 0.075 / max(length(off), 1e-3)), 0.85 * smoothstep(0.35, 0.9, tilt)); float lay = smoothstep(0.42, 0.92, tilt); vec3 k = uLP[o] + qr(uLQ[o], on) + mix(off, qr(uLQ[o], off), lay); /* đùi nhấc vừa thì vạt áo chỉ bị đẩy ra trước rồi rủ thẳng, đùi giơ ngang thì vải mới nằm vắt lên đùi */ float dy = ky - q.y; k.y -= dy; float f = smoothstep(-0.07, 0.07, q.z), tz = qr(uLQ[o], ax).z, loose = 0.72 * mix(smoothstep(0.12, 0.65, tz), smoothstep(-0.12, -0.65, tz), f); k = mix(k, uLP[o] + q - H, loose); /* đùi đưa ra trước chỉ đẩy vạt trước, vạt sau vẫn rủ thẳng; đùi ra sau thì ngược lại */ float z = b.z * step(-0.5, uHem) + k.z * step(uHem, -0.5); k.z = mix(min(k.z, z), max(k.z, z), f); r = mix(r, k, sk); nn = mix(nn, normalize(mix(n0, na, (0.35 + 0.65 * lay) * (1.0 - loose))), sk); }
  return r;
}
/** Bàn tay, bên trái \`g\` = 1, phải -1; \`r\`: chỗ của đỉnh so với cổ tay lúc nướng (ngón chúc xuống, ngón cái ra trước, lòng bàn tay quay vào người). Bốn ngón cuộn thành cung tròn từ chân ngón, ngón cái khép vào; rồi cả bàn xoay theo cổ tay. */
vec3 palm(float g, vec3 r, float th, float cu, vec4 hq, inout vec3 n){
  vec3 l = vec3(r.z, -r.y, -g * r.x) / uPalm, m = vec3(n.z, -n.y, -g * n.x); float s = l.y - 0.092;
  if (th > 0.0) { vec3 U = vec3(0.050, 0.058, 0.022), ax = normalize(vec3(-0.30, 0.86, 0.42)); float a = -(0.30 + 0.95 * cu) * cu * th; vec4 q = vec4(ax * sin(a * 0.5), cos(a * 0.5)); l = U + qr(q, l - U); m = qr(q, m); ax = vec3(0.0, 0.0, 1.0); a = 0.75 * cu * cu * th; q = vec4(ax * sin(a * 0.5), cos(a * 0.5)); l = U + qr(q, l - U); m = qr(q, m); }
  else if (s > 0.0 && cu > 0.01) { float R = 0.098 / (3.7 * cu), t = min(s, 0.110) / R, c = cos(t), k = sin(t), z = l.z + 0.010; l.y = 0.092 + R * k - z * k; l.z = -0.010 + R * (1.0 - c) + z * c; m = vec3(m.x, m.y * c - m.z * k, m.y * k + m.z * c); }
  l *= uPalm; n = qr(hq, vec3(-g * m.z, -m.y, m.x)); return qr(hq, vec3(-g * l.z, -l.y, l.x));
}
/** Mọi cử động tính từ vị trí ở dáng gốc \`q\`: hai cánh tay, đầu, thân, hông, rồi hai chân và tà áo. */
void move(inout vec3 p, inout vec3 n){
  vec3 q = p, n0 = n; float t = uTime + uSeed * 5.0, arm = clamp(aArm.x + aArm.y, 0.0, 1.0), body = 1.0 - arm, hip = uLJ[0].y;
  // hai tay: cẳng xoay quanh khuỷu, rồi cả cánh xoay quanh vai
  if (arm > 0.003) { bool L = q.x > 0.0; vec3 S = L ? uJL[0] : uJR[0], E = L ? uJL[1] : uJR[1]; vec4 u = L ? uQ[0] : uQ[2], f = L ? uQ[1] : uQ[3]; vec3 W = L ? uJL[2] : uJR[2], E1 = S + qr(u, E - S), a = S + qr(u, q - S), ax = normalize(W - E), c = E + ax * clamp(dot(q - E, ax), 0.0, length(W - E)), d = q - c; float hang = smoothstep(0.10, 0.34, length(d)) * smoothstep(0.02, -0.08, d.y) * 0.80; // ống tay rộng: phần xa cẳng tay thì rủ thẳng xuống, chỉ quay ngang theo cẳng tay để hai lớp vải không lộn mặt
    vec2 h0 = normalize(ax.xz + 1e-4), h1 = qr(f, ax).xz; float hl = length(h1); h1 /= max(hl, 1e-4); hang *= smoothstep(0.12, 0.45, hl); vec2 tw = vec2(dot(h0, h1), h0.x * h1.y - h0.y * h1.x); mat3 yw = mat3(tw.x, 0.0, tw.y, 0.0, 1.0, 0.0, -tw.y, 0.0, tw.x);
    vec3 b = E1 + qr(f, c - E) + mix(qr(f, d), yw * d, hang), nb = mix(qr(f, n), yw * n, hang); if (aArm.z > 0.0) { vec3 nh = n, h = E1 + qr(f, W - E) + palm(L ? 1.0 : -1.0, q - W, aArm.w, L ? uCurl.x : uCurl.y, uHQ[L ? 0 : 1], nh); b = mix(b, h, aArm.z); nb = mix(nb, nh, aArm.z); } p = p * (1.0 - arm) + a * aArm.x + b * aArm.y; n = normalize(n * (1.0 - arm) + qr(u, n) * aArm.x + nb * aArm.y); }
  // vải và tóc: phần nào càng xa thân, càng thấp thì càng bay theo gió
  float skirt = smoothstep(uWaist * 0.95, 0.0, q.y) * body, mane = smoothstep(-0.05, -0.16, q.z) * smoothstep(uWaist * 0.75, uNeck, q.y) * body, sl = aArm.y * smoothstep(0.02, 0.12, length(q - (q.x > 0.0 ? uJL[2] : uJR[2]))) * 0.25 * (1.0 - step(0.001, aArm.z)); vHem = max(skirt, mane);
  float sp = length(uWind), boot = step(q.y, uHem), gs = skirt * skirt * smoothstep(0.03, 0.18, length(q.xz)) * (1.0 - boot), gm = mane * 0.35 + sl; vec3 wave = vec3(sin(t * 2.3 + q.y * 5.0 + q.z * 4.0), 0.35 * sin(t * 3.1 + q.x * 7.0), cos(t * 1.9 + q.y * 4.0 + q.x * 5.0)) * (0.030 + 0.045 * sp) + vec3(sin(t * 8.0 - q.y * 9.0 + q.x * 6.0), 0.0, cos(t * 7.0 - q.y * 8.0)) * 0.030 * sp, air = uWind * 0.42 + wave + vec3(q.z, 0.0, -q.x) * clamp(-uSpin * 0.11, -1.1, 1.1) + vec3(q.x, 0.12, q.z) * min(0.8, abs(uSpin) * 0.05);
  p += air * gm * uCloth;
  // thở
  p += n * 0.006 * sin(t * 1.6) * smoothstep(uWaist, uNeck - 0.12, q.y) * smoothstep(uNeck, uNeck - 0.10, q.y) * body;
  // đầu quay theo mục tiêu
  float hd = smoothstep(uNeck - 0.04, uNeck + 0.07, q.y) * body; vec3 o = vec3(0.0, uNeck, -0.01); mat3 m = my(uTurn.x * hd) * mx(uTurn.y * hd); p = m * (p - o) + o; n = m * n;
  // thân xoay, ngả, nghiêng quanh thắt lưng; tay đi trọn theo thân; rồi tất cả theo hông
  float ub = max(smoothstep(uWaist - 0.20, uWaist + 0.22, q.y), arm); o = vec3(0.0, uWaist, 0.0); m = my(uBody.x * ub) * mz(-uBody.z * ub) * mx(uBody.y * ub); p = m * (p - o) + o; n = m * n;
  o = vec3(0.0, hip, 0.0); p = o + uPO + qr(uPQ, p - o); n = qr(uPQ, n);
  // chân
  float leg = smoothstep(0.0, 0.20, hip - q.y) * body; if (leg > 0.001) { vec3 A = uLJ[2], H = uLJ[0]; vec2 ax = mix(H.xz, A.xz, clamp((H.y - q.y) / (H.y - A.y), 0.0, 1.0)); float sk = uHem < -0.5 ? 1.0 : smoothstep(0.08, 0.13, length(vec2(abs(q.x), q.z) - ax)) * smoothstep(uHem - 0.01, uHem + 0.05, q.y), hw = mix(0.02, 0.17, sk), w = smoothstep(-hw, hw, q.x); vec3 nl, nr, l = w > 0.0 ? limb(0, q, n0, sk, nl) : vec3(0.0), r = w < 1.0 ? limb(3, q, n0, sk, nr) : vec3(0.0); if (w <= 0.0) nl = nr; if (w >= 1.0) nr = nl; l = mix(r, l, w); l += air * gs * uCloth; l.y = max(l.y, mix(l.y, uLow + 0.012, sk)); p = mix(p, l, leg); n = normalize(mix(n, mix(nr, nl, w), leg)); }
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

export interface Skin { geo: THREE.BufferGeometry; map: THREE.Texture; nor: THREE.Texture }
const got = new Map<string, Promise<Skin>>();
export const skin = (f: string) => got.get(f) ?? got.set(f, Promise.all([shape(`ma/${f}.bin`), relief(`ma/${f}.avif`), relief(`ma/${f}-n.avif`)]).then(([geo, map, nor]) => {
  if (!geo.getAttribute('aArm')) geo.setAttribute('aArm', new THREE.BufferAttribute(new Uint8Array(geo.getAttribute('position').count * 4), 4, true)); geo.computeBoundingSphere(); geo.boundingSphere!.radius *= 1.5; return { geo, map, nor }; })).get(f)!;

const E3 = new THREE.Euler(), X = new V(1, 0, 0), Z = new V(0, 0, 1), quat = () => new THREE.Quaternion(), A = new V(), B = new V(), Q = quat(), M = new THREE.Matrix4(), N = new THREE.Matrix4();
/** Lò xo hơi vọt quá đích một chút rồi mới dừng, như người có sức nặng. */
const DAMP = 0.80, STEP = 0.35;
/** Độ lệch so với đường dáng đang theo; đổi dáng thì lệch giữ nguyên chỗ cũ rồi tan dần, nên không bao giờ giật. */
class Ease { off = 0; v = 0; x = 0; to(goal: number, turned: boolean, k: number, dt: number) { if (turned) this.off = this.x - goal; for (let n = Math.ceil((k * dt) / STEP), h = dt / Math.max(1, n); n > 0; n--) { this.v += (-k * k * this.off - 2 * DAMP * k * this.v) * h; this.off += this.v * h; } return (this.x = goal + this.off); } }
/** Như `Ease` mà cho một hướng: lệch là một góc quay, nên tay và vũ khí luôn đi thành vòng cung. */
class Aim { off = new V(); v = new V(); x: THREE.Vector3; constructor(p: P3) { this.x = new V(...p).normalize(); }
  to(goal: THREE.Vector3, turned: boolean, k: number, dt: number) { if (turned) { Q.setFromUnitVectors(goal, this.x); const s = Math.sqrt(Math.max(0, 1 - Q.w * Q.w)); if (s < 1e-4) this.off.set(0, 0, 0); else this.off.set(Q.x, Q.y, Q.z).multiplyScalar((2 * Math.atan2(s, Q.w)) / s); } for (let n = Math.ceil((k * dt) / STEP), h = dt / Math.max(1, n); n > 0; n--) { this.v.addScaledVector(this.off, -k * k * h).multiplyScalar(1 - 2 * DAMP * k * h); this.off.addScaledVector(this.v, h); } const a = this.off.length(); this.x.copy(goal); if (a > 1e-4) this.x.applyAxisAngle(A.copy(this.off).divideScalar(a), a); return this.x; } }
/** Giá trị của đường dáng ở lúc `t`: cong trơn qua từng mốc, đứng yên ở hai đầu. */
function along(keys: Key[], t: number, f: (p: Pose) => ArrayLike<number>, out: number[]) {
  const n = keys.length, P = (i: number) => f(POSES[keys[i].p]); if (t <= keys[0].t || n === 1) { const a = P(0); for (let i = 0; i < out.length; i++) out[i] = a[i]; return; } if (t >= keys[n - 1].t) { const a = P(n - 1); for (let i = 0; i < out.length; i++) out[i] = a[i]; return; }
  let k = 0; while (keys[k + 1].t < t) k++; const h = keys[k + 1].t - keys[k].t, u = (t - keys[k].t) / h, a = P(k), b = P(k + 1), p = k ? P(k - 1) : null, q = k + 2 < n ? P(k + 2) : null, u2 = u * u, u3 = u2 * u; for (let i = 0; i < out.length; i++) { const ma = p ? ((b[i] - p[i]) / (keys[k + 1].t - keys[k - 1].t)) * h : 0, mb = q ? ((q[i] - a[i]) / (keys[k + 2].t - keys[k].t)) * h : 0; out[i] = (2 * u3 - 3 * u2 + 1) * a[i] + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * b[i] + (u3 - u2) * mb; }
}
const DIRS: ((p: Pose) => P3)[] = [p => p.l[0], p => p.l[1], p => p.r[0], p => p.r[1], p => p.w], FLAT = new Map<Pose, number[]>(), flat = (p: Pose) => FLAT.get(p) ?? FLAT.set(p, [p.twist, p.lean, p.side, p.sink, p.sh, p.two, ...p.air, p.loose]).get(p)!, O3 = [0, 0, 0], O11 = new Array<number>(11).fill(0);
/** Lúc vung: hông đi trước lưỡi mấy giây, rồi tới bắp tay, cẳng tay; mũi vũ khí tới sau cùng. */
const EARLY = [0.030, 0.014, 0.030, 0.014, 0], LEAD = 0.055;

/** Chất liệu đổ bóng: uốn y như thân. */
const shadow = (u: Record<string, { value: any }>) => { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.onBeforeCompile = (x: any) => { Object.assign(x.uniforms, u); x.vertexShader = x.vertexShader.replace('void main() {', `${HEAD}\nvoid main() {`).replace('#include <begin_vertex>', 'vec3 mp = position, mn = normal; vRest = position; move(mp, mn); vec3 transformed = mp;'); x.fragmentShader = x.fragmentShader.replace('void main() {', `${GLOW}\nvoid main() { if (uDie > 0.001 && burnAt() < 0.0) discard;`); }; d.customProgramCacheKey = () => 'ma-bong'; return d; };
/** Mảnh nhỏ xíu đặt sẵn trong cảnh lúc nạp game, để chương trình vẽ bóng được dịch từ đầu chứ không đợi tới lúc gặp ma đầu. */
export function chip() { const g = new THREE.PlaneGeometry(0.001, 0.001), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: new THREE.DataTexture(new Uint8Array(4), 1, 1) })); g.setAttribute('aArm', new THREE.BufferAttribute(new Float32Array(16), 4)); m.customDepthMaterial = shadow({}); m.castShadow = true; m.visible = m.frustumCulled = false; return m; }

/** Mọi thứ thân cần biết về khung này. `vel`: vận tốc trong thế giới; `soar`: 0 là chân ở mặt đất, 1 là đang bay; `ride`: chân không bám đất; `tip`: lộn nhào quanh ba trục (radian); `down`: nằm xuống đất mấy phần; `pant`: thở dốc cỡ nào. */
export interface Motion { pos: THREE.Vector3; yaw: number; vel: THREE.Vector3; look: { x: number; y: number }; soar: number; ride: boolean; rush: boolean; tip: THREE.Vector3; down: number; pant: number; floor(x: number, z: number): number; land?(p: THREE.Vector3, k: number): void }

/** Thân xác một ma đầu. Mỗi người một bộ biến riêng, khối và ảnh dùng chung theo loại. */
export class Body {
  group = new THREE.Group(); private dirs: Aim[]; private nums = O11.map(() => new Ease()); private keys: Key[] = [{ t: 0, p: 'nghi' }]; private kt = 0; private rate = 1; private turned = true; private quick = 10; private lead = 1; private jolt = [0, 1, 2].map(() => new V()); private wind = new V(); private look = new V(); private rest: [THREE.Vector3, THREE.Vector3][]; private J: THREE.Vector3[][]; private held: THREE.Mesh | null = null; private last = { yaw: 0, spin: 0, first: true }; private acc = new V(); private was = new V();
  readonly gait: Gait; readonly hand = new V(); /** Mũi và gốc lưỡi vũ khí, toạ độ thế giới. */ readonly point = new V(); readonly root = new V(); private leg: { H: THREE.Vector3; K: THREE.Vector3; A: THREE.Vector3; l1: number; l2: number; b1: THREE.Quaternion; b2: THREE.Quaternion }[]; private airs = [new V(), new V()]; private hipO = new V(); private hipV = new V(); private hipQ = quat(); /** Bàn tay trái, phải: hướng, và ngón co cỡ nào (x trái, y phải; 0 xoè, 1 nắm chặt). */ private palms = [quat(), quat()]; private curl = new V(0.3, 0.3, 0); private gripAt = new V();
  readonly u: Record<string, { value: any }>; mats: THREE.Material[] = [];
  constructor(readonly b: Build, s: Skin, w: Skin | null, hue: Hue, seed: number, grow = 1) {
    const L = b.left.map(p => new V(...p)), R = (b.right ?? b.left.map(p => [-p[0], p[1], p[2]] as P3)).map(p => new V(...p)); this.J = [L, R]; this.rest = [L, R].map(j => [j[1].clone().sub(j[0]).normalize(), j[2].clone().sub(j[1]).normalize()]); this.dirs = DIRS.map(f => new Aim(f(POSES.nghi)));
    const hip = b.waist - 0.10, [fx, fz] = b.foot ?? [0.22, -0.03], an = 0.095; this.gait = new Gait(an); this.leg = [1, -1].map(k => { const H = new V(k * 0.095, hip, 0), A = new V(k * fx, an, fz), K = H.clone().lerp(A, 0.53).setZ(0.012), base = (a: THREE.Vector3, c: THREE.Vector3) => this.frame(c.clone().sub(a).normalize(), Z, quat()).invert(); return { H, K, A, l1: H.distanceTo(K), l2: K.distanceTo(A), b1: base(H, K), b2: base(K, A) }; });
    const v4 = (n: number) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 1)), v3 = (n: number) => Array.from({ length: n }, () => new V());
    this.u = { uTime, uSeed: { value: seed }, uNeck: { value: b.neck }, uWaist: { value: b.waist }, uCloth: { value: b.cloth }, uGrow: { value: grow }, uHem: { value: b.long ? -1 : b.hem ?? 0.13 }, uLow: { value: 0 }, uSpin: { value: 0 }, uJL: { value: L }, uJR: { value: R }, uWind: { value: this.wind }, uBody: { value: new V() }, uTurn: { value: this.look }, uQ: { value: v4(4) }, uLJ: { value: this.leg.flatMap(l => [l.H, l.K, l.A]) }, uLP: { value: v3(6) }, uLQ: { value: v4(6) }, uHQ: { value: v4(2) }, uCurl: { value: this.curl }, uPalm: { value: b.palm ?? 1 }, uPO: { value: this.hipO }, uPQ: { value: new THREE.Vector4(0, 0, 0, 1) }, uDie: { value: 0 }, uHit: { value: 0 }, uRage: { value: 0 }, uDusk: DUSK, uSkin: { value: 0 }, uHue: { value: new V(...hue) }, uEyes: { value: b.eyes.map(e => new THREE.Vector4(...e)) } };
    const m = this.cloth(s, true), g = new THREE.Mesh(s.geo, m), d = shadow(this.u);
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
  /** Hướng bàn tay: `d` dọc theo ngón, `n` ra khỏi lòng bàn tay; trục nướng sẵn trong khối là ngón chúc xuống, ngón cái ra trước. */
  private palmQ(g: number, d: THREE.Vector3, n: THREE.Vector3, out: THREE.Quaternion) { const la = new V().crossVectors(n, d).multiplyScalar(g).normalize(); return out.setFromRotationMatrix(N.makeBasis(n.clone().multiplyScalar(-g), d.clone().negate(), la)); }
  /** Tay nắm cán: cán đi ngang lòng bàn tay, mũi về phía ngón cái; cổ tay chỉ gập được chừng ấy, còn lại thì cán nằm chéo trong tay. */
  private clasp(g: number, f: THREE.Vector3, w: THREE.Vector3, out: THREE.Quaternion) { const c = clamp(f.dot(w), -1, 1), p = f.clone().addScaledVector(w, -c), low = new V(0, -1, 0.15); low.addScaledVector(w, -low.dot(w)); p.addScaledVector(low, 0.30 * sstep(0.55, 0.98, Math.abs(c))).normalize(); const a = clamp(Math.acos(c), 1.02, 1.95), d = p.multiplyScalar(Math.sin(a)).addScaledVector(w, Math.cos(a)).normalize(), la = w.clone().addScaledVector(d, -w.dot(d)).normalize(); return this.palmQ(g, d, new V().crossVectors(d, la).multiplyScalar(g), out); }
  /** Tay không: lòng bàn tay quay theo cẳng tay, hoặc về hướng `to` của dáng; cổ tay mềm nên tới sau cẳng tay một nhịp. */
  private open(i: number, f: THREE.Vector3, to: P3 | undefined, out: THREE.Quaternion, dt: number, fast: boolean) { const g = i ? -1 : 1, n = to ? new V(...to).normalize() : new V(-g, 0, -0.25).applyQuaternion(Q.setFromUnitVectors(this.rest[i][1], f)), d = f.clone(); if (to) { const c = d.dot(n); d.addScaledVector(n, -c); d.y += 0.9 * sstep(0.6, 0.95, Math.abs(c)); d.addScaledVector(n, -d.dot(n)).normalize(); } else n.addScaledVector(d, -n.dot(d)).normalize(); out.slerp(this.palmQ(g, d, n, quat()), damp(fast ? 24 : 11, dt)); }
  /** Giữa nắm tay cách cổ tay bao nhiêu. */
  private hold(q: THREE.Quaternion, g: number, k: number, out: THREE.Vector3) { return out.set(-g * 0.017, -0.094, 0.004).multiplyScalar(k).applyQuaternion(q); }
  /** Hệ trục của một khúc chân: dọc theo `d`, mặt trước quay về `f`. */
  private frame(d: THREE.Vector3, f: THREE.Vector3, out: THREE.Quaternion) { const y = d.clone().negate(), x = new V().crossVectors(y, f); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); return out.setFromRotationMatrix(N.makeBasis(x, y, new V().crossVectors(x, y))); }
  private follow(k: Key[], rate: number, quick: number) { this.keys = k; this.kt = 0; this.rate = rate; this.quick = quick; this.turned = true; const w = POSES[k[k.length - 1].p].twist; if (w < -0.15) this.lead = 1; else if (w > 0.15) this.lead = -1; }
  /** Đổi dáng; `quick` càng lớn càng nhanh (10 là chuyển dáng thường, 26 là ra đòn). Đang ở dáng ấy rồi thì thôi. */
  pose(n: PoseName, quick = 10) { if (this.keys.length === 1 && this.keys[0].p === n) return; this.follow([{ t: 0, p: n }], 1, quick); }
  /** Vung vũ khí: lưỡi qua trước mặt sau `HIT / rate` giây. */
  swing(n: SwingName, rate = 1) { this.follow(SWINGS[n], rate, 24); }
  /** Bị đánh: giật theo hướng `d` (toạ độ thế giới), mạnh `k`. */
  shake(d: THREE.Vector3, k: number) { const s = Math.sin(this.last.yaw), c = Math.cos(this.last.yaw), x = d.x * c - d.z * s, z = d.x * s + d.z * c; this.jolt[1].add(new V((Math.random() < 0.5 ? -1 : 1) * 2.2 - x * 3, z * 6.5, x * 5).multiplyScalar(k)); this.jolt[2].set(0, 0, 0); this.hipV.add(new V(x, -0.25, z).multiplyScalar(k * 0.9)); }
  update(dt: number, m: Motion) {
    dt = Math.min(dt, 0.05); const u = this.u, g = u.uGrow.value as number, k = this.quick, T = this.kt += dt * this.rate, tn = this.turned, clip = this.keys.length > 1, last = this.last; this.turned = false;
    // ——— đọc dáng
    along(this.keys, T + (clip ? LEAD : 0), flat, O11); const n = this.nums, rate = (i: number) => (i < 3 ? k * 0.95 : i < 6 ? Math.min(k, 16) : 9); O11.forEach((x, i) => n[i].to(x, tn, rate(i), dt)); const twist = n[0].x, two = clamp(n[5].x, 0, 1), loose = n[10].x;
    const st = POSES[(clip && T > 0.02 ? this.keys[this.keys.length - 1] : this.keys[0]).p].st, L = this.lead > 0, stand = 1 - (clip ? 0 : clamp(Math.hypot(m.vel.x, m.vel.z) / (2.6 * g), 0, 1)) /* đang bước thì đứng cao hơn, chân bớt dạng */, go = clip ? 0 : this.gait.steps.gait * (1 - m.soar), wide = (0.6 + 0.4 * stand) * (1 - go), narrow = (x: number) => mix(x, 0.075 - 0.025 * this.gait.steps.run, go * 0.85), home: [number, number, number][] = [[narrow(L ? st[0] : st[2]), (L ? st[1] : st[3]) * wide, L ? 0.12 * wide : 0.5 * wide], [-narrow(L ? st[2] : st[0]), (L ? st[3] : st[1]) * wide, L ? -0.5 * wide : -0.12 * wide]];
    // ——— quán tính: thân ngả theo gia tốc, tà áo trễ theo gió và vòng xoay
    const cy = Math.cos(m.yaw), sy = Math.sin(m.yaw), flatV = (v: THREE.Vector3, o: THREE.Vector3) => o.set(v.x * cy - v.z * sy, v.y, v.x * sy + v.z * cy); if (last.first) { last.first = false; last.yaw = m.yaw; this.was.copy(m.vel); } const turn = Math.atan2(Math.sin(m.yaw - last.yaw), Math.cos(m.yaw - last.yaw)) / Math.max(dt, 1e-3); last.yaw = m.yaw; last.spin += (clamp(turn, -16, 16) - last.spin) * damp(7, dt); u.uSpin.value = last.spin;
    A.subVectors(m.vel, this.was).divideScalar(Math.max(dt, 1e-3) * g); this.was.copy(m.vel); this.acc.lerp(flatV(A, B).clampLength(0, 34), damp(9, dt)); flatV(m.vel, A).multiplyScalar(-1 / 16).clampLength(0, 1.5); A.y *= 0.6; this.wind.lerp(A, damp(5, dt));
    const J = this.jolt; for (let h = Math.min(dt, 0.02), left = dt; left > 1e-5; left -= h) { const q = Math.min(h, left); J[1].addScaledVector(J[0], -190 * q).multiplyScalar(1 - 11 * q); J[0].addScaledVector(J[1], q); } // rung rồi tắt
    const t = uTime.value, sd = u.uSeed.value as number, breath = Math.sin(t * (1.7 + m.pant * 4.2) + sd) * (0.016 + 0.055 * m.pant), idle = Math.sin(t * 0.62 + sd * 2.1) * 0.035 * (1 - m.soar), leanIn = clamp(this.acc.z * 0.010, -0.24, 0.24), roll = clamp(this.acc.x * 0.010, -0.2, 0.2), sw = clamp(this.gait.stride / 0.7, -1, 1) * (1 - m.soar), run = clamp(m.vel.length() / (5 * g), 0, 1), glide = m.soar * run;
    // ——— hông
    const hipYaw = twist * 0.38 + sw * -0.16 * loose, flipQ = Q.setFromEuler(E3.set(m.tip.x, m.tip.y, m.tip.z, 'YXZ')).clone(); this.hipQ.setFromEuler(E3.set(n[1].x * (0.22 + 0.42 * glide) + leanIn * 0.6 + glide * 0.25, hipYaw, (n[2].x + roll) * -0.4, 'YXZ')).premultiply(flipQ); const pq = this.hipQ, leg = this.leg, lieY = -(leg[0].H.y - 0.17) * m.down;
    // chân lúc bay: đùi và cẳng theo dáng, đong đưa nhẹ; sát đất thì trượt đi ở đúng thế tấn
    for (let i = 0; i < 2; i++) { const l = leg[i], front = (i === 0) === L, th = n[front ? 6 : 8].x + Math.sin(t * 1.3 + i * 2.4 + sd) * 0.07, kn = n[front ? 7 : 9].x + Math.sin(t * 1.1 + i * 1.7 + sd) * 0.08, a = B.subVectors(l.K, l.H); a.x *= 0.6; a.applyAxisAngle(X, -th); const c = A.subVectors(l.A, l.K); c.x *= 0.4; c.applyAxisAngle(X, kn - th); const o = this.airs[i].copy(l.H).add(a).add(c); o.y -= leg[0].H.y; o.applyQuaternion(pq).add(this.hipO); o.y += leg[0].H.y; const low = 1 - Math.max(m.soar, m.down); if (low > 0) { const h = home[i], f = m.floor(m.pos.x, m.pos.z); o.lerp(A.set(h[0], Math.max(0, (f - m.pos.y) / g) + 0.105, h[1]), low); } }
    this.gait.update(dt, { pos: m.pos, yaw: m.yaw, vel: m.vel, g, home, air: this.airs, ride: m.ride, rush: m.rush || clip, floor: m.floor, land: m.land });
    const F = this.gait.feet, on = m.ride ? 1 - Math.max(m.soar, m.down) : 1, want = A.set((((F[0].at.x + F[1].at.x) / 2) * 0.55 * (1 - go) + this.gait.steps.sway * 0.018 * go) * on, 0, ((F[0].at.z + F[1].at.z) / 2) * 0.55 * on * (1 - go) + n[4].x); let top = 0; if (on > 0) { for (const [i, f] of F.entries()) { if (f.s >= 0 && f.s < 0.8) { want.x -= Math.sign(leg[i].H.x) * 0.030 * (1 - go); continue; } const l = leg[i], dx = f.at.x - l.H.x - want.x, dz = f.at.z - want.z, r = (l.l1 + l.l2) * mix(0.988, 0.994, go); top = Math.min(top, Math.sqrt(Math.max(0.04, r * r - dx * dx - dz * dz)) + f.at.y - l.H.y); } } want.y = Math.max(-0.55, (top - n[3].x * (0.5 + 0.5 * stand) + breath * 0.25) * on) + lieY;
    for (let c = Math.ceil(dt / 0.012), h = dt / c; c > 0; c--) { this.hipV.addScaledVector(B.subVectors(want, this.hipO), 330 * h).multiplyScalar(1 - 30 * h); this.hipO.addScaledVector(this.hipV, h); } if (go > 0.01) this.hipO.y += (want.y - this.hipO.y) * damp(38 * go, dt); /* đang đi thì hông lên xuống đúng theo chân trụ, không trễ, nên gối thẳng lúc thân đi qua */ u.uPQ.value.set(pq.x, pq.y, pq.z, pq.w); u.uLow.value = m.soar > 0.5 ? -9 : (m.floor(m.pos.x, m.pos.z) - m.pos.y) / g;
    // ——— hai chân: biết hông và mắt cá, tìm chỗ của gối
    const LP = u.uLP.value as THREE.Vector3[], LQ = u.uLQ.value as THREE.Vector4[]; for (let i = 0; i < 2; i++) {
      const l = leg[i], f = F[i], o = i * 3, H = LP[o].copy(l.H); H.y -= leg[0].H.y; H.applyQuaternion(pq).add(this.hipO); H.y += leg[0].H.y; const d = A.subVectors(f.at, H), r = clamp(d.length(), 0.18, l.l1 + l.l2 - 0.002); d.normalize(); const fwd = B.set(Math.sin(f.turn) * 0.55 + Math.sign(l.H.x) * 0.10, 0, Math.cos(f.turn) * 0.55); fwd.add(new V(0, 0.12, 1).applyQuaternion(pq)); const pole = fwd.addScaledVector(d, -fwd.dot(d)).normalize().clone(), a = (r * r + l.l1 * l.l1 - l.l2 * l.l2) / (2 * r), h = Math.sqrt(Math.max(0, l.l1 * l.l1 - a * a)), K = LP[o + 1].copy(H).addScaledVector(d, a).addScaledVector(pole, h), An = LP[o + 2].copy(H).addScaledVector(d, r);
      const put = (q: THREE.Quaternion, j: number) => LQ[j].set(q.x, q.y, q.z, q.w), up = this.frame(B.subVectors(K, H).normalize(), pole, quat()).multiply(l.b1), dn = this.frame(B.subVectors(An, K).normalize(), pole, quat()).multiply(l.b2); put(up, o); put(dn, o + 1); const flatFoot = quat().setFromEuler(E3.set(f.pitch, f.turn, 0, 'YXZ')), hang = f.hang ? Math.max(m.soar, m.down) : 0; if (hang > 0) flatFoot.slerp(dn.multiply(Q.setFromAxisAngle(X, 0.45)), hang); put(flatFoot, o + 2);
    }
    // ——— thân, đầu
    const b = u.uBody.value as THREE.Vector3; b.set(twist - hipYaw + J[0].x + idle * 0.8 + sw * 0.18 * loose, n[1].x * (0.85 - 0.50 * glide) + leanIn * 0.7 + breath + J[0].y, n[2].x * 0.8 + roll * 0.6 + J[0].z + idle * 0.5); this.look.x += (clamp(m.look.x - twist * 0.75 - J[0].x * 0.6, -1.15, 1.15) - this.look.x) * damp(8, dt); this.look.y += (clamp(m.look.y - n[1].x * mix(0.55, 0.95, run) - glide * 0.2 - J[0].y * 0.5, -0.8, 0.7) - this.look.y) * damp(8, dt); u.uHit.value *= 1 - damp(9, dt);
    // ——— tay phải, vũ khí, rồi tay trái nắm theo cán
    const D = DIRS.map((f, i) => { along(this.keys, T + (clip ? EARLY[i] : 0), f, O3); return this.dirs[i].to(A.set(O3[0], O3[1], O3[2]).normalize(), tn, k * (i === 4 ? 0.88 : i % 2 ? 0.96 : 1.05), dt).clone(); }), swing = (d: THREE.Vector3, a: number) => d.applyAxisAngle(X, a); if (loose > 0.02) { swing(D[2], -sw * 0.55 * loose); swing(D[3], -sw * 0.75 * loose); swing(D[0], sw * 0.55 * loose); swing(D[1], sw * 0.75 * loose); } D[0].y += breath * 0.5; D[2].y += breath * 0.5; D[0].normalize(); D[2].normalize();
    const q = u.uQ.value as THREE.Vector4[], J1 = this.J[1], pm = u.uPalm.value as number, pose = POSES[(clip ? this.keys[this.keys.length - 1] : this.keys[0]).p] as Pose, set = (i: number, d: THREE.Vector3) => { Q.setFromUnitVectors(this.rest[i >> 1][i % 2], d); q[i].set(Q.x, Q.y, Q.z, Q.w); return Q; }, arm = this.b.arm, w = D[4], grip = arm?.off === undefined ? 0 : Math.max(two, arm.both && clip ? 1 : 0);
    const e = A.subVectors(J1[1], J1[0]).applyQuaternion(set(2, D[2])).add(J1[0]).clone(), wr = A.subVectors(J1[2], J1[1]).applyQuaternion(set(3, D[3])).add(e).clone(), HQ = this.palms;
    if (arm) { this.clasp(-1, D[3], w, HQ[1]); this.curl.y = 1; } else { this.open(1, D[3], pose.pr, HQ[1], dt, clip); this.curl.y += ((pose.or ?? 0.34) + breath * 1.2 - this.curl.y) * damp(12, dt); }
    const h = wr.add(this.hold(HQ[1], -1, pm, B)).clone(); let ok = 0;
    if (grip > 0.02) { const S = this.J[0], tgt = h.clone().addScaledVector(w, arm!.off!).sub(this.gripAt), l1 = S[0].distanceTo(S[1]), l2 = S[1].distanceTo(S[2]), d = tgt.sub(S[0]), far = d.length(); ok = grip * (1 - THREE.MathUtils.smoothstep(far, (l1 + l2) * 1.0, (l1 + l2) * 1.22)); const r = clamp(far, 0.12, l1 + l2 - 0.003); d.normalize(); const pole = B.set(0.55, -0.80, -0.25); pole.addScaledVector(d, -pole.dot(d)).normalize(); const a = (r * r + l1 * l1 - l2 * l2) / (2 * r), hh = Math.sqrt(Math.max(0, l1 * l1 - a * a)), E = d.clone().multiplyScalar(a).addScaledVector(pole, hh), W = d.clone().multiplyScalar(r); D[0].lerp(E.clone().normalize(), ok).normalize(); D[1].lerp(W.sub(E).normalize(), ok).normalize(); }
    set(0, D[0]); set(1, D[1]); if (ok > 0.5) { const t = quat(); this.clasp(1, D[1], w, t); HQ[0].slerp(t, damp(26, dt)); this.hold(HQ[0], 1, pm, this.gripAt); } else this.open(0, D[1], pose.pl, HQ[0], dt, clip); this.curl.x += (mix(pose.ol ?? 0.34, 1, sstep(0.4, 0.8, ok)) + breath * 1.2 - this.curl.x) * damp(12, dt); (u.uHQ.value as THREE.Vector4[]).forEach((v, i) => v.set(HQ[i].x, HQ[i].y, HQ[i].z, HQ[i].w));
    // chuỗi thắt lưng rồi hông, đúng như trong shader
    M.makeRotationY(b.x).multiply(N.makeRotationZ(-b.z)).multiply(N.makeRotationX(b.y)); const dir = w.applyMatrix4(M).applyQuaternion(pq).normalize(), wst = this.b.waist, hy = leg[0].H.y, up3 = B.set(0, 1, 0).applyMatrix4(M).applyQuaternion(pq).clone(); h.y -= wst; h.applyMatrix4(M); h.y += wst - hy; h.applyQuaternion(pq).add(this.hipO); h.y += hy; h.multiplyScalar(g);
    if (this.held) { const s = arm!.len * g, face = new V().crossVectors(dir, up3); if (face.lengthSq() < 0.01) face.set(1, 0, 0); face.normalize(); const z = new V().crossVectors(face, dir).normalize(); M.makeBasis(new V().crossVectors(dir, z).normalize(), dir, z).scale(new V(s, s, s)); M.setPosition(h.clone().addScaledVector(dir, -arm!.grip * s)); this.held.matrix.copy(M); this.held.matrixWorldNeedsUpdate = true; }
    const G = this.group; G.position.copy(m.pos); G.rotation.set(0, m.yaw, 0); G.updateMatrixWorld(); this.hand.copy(h).applyMatrix4(G.matrixWorld); const reach = (arm ? arm.len * (1 - arm.grip) : 0.42) * g; this.point.copy(h).addScaledVector(dir, reach).applyMatrix4(G.matrixWorld); this.root.copy(h).addScaledVector(dir, reach * (arm ? 0.35 : 0.1)).applyMatrix4(G.matrixWorld);
  }
  /** Bản sao đứng yên của dáng lúc này, trong suốt, để làm tàn ảnh. */
  echo(c: Hue) {
    const copy = (v: any): any => (Array.isArray(v) ? v.map(copy) : v?.clone && !(v instanceof THREE.Texture) ? v.clone() : v), u: Record<string, { value: any }> = Object.fromEntries(Object.entries(this.u).map(([k, x]) => [k, k === 'uTime' ? { value: x.value } : { value: copy(x.value) }])); u.uA = { value: 0.8 }; u.uC = { value: new THREE.Color(...c) };
    const m = new THREE.Mesh((this.group.children[0] as THREE.Mesh).geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u, vertexShader: `${HEAD}\nvarying vec3 vN, vP; void main() { vec3 p = position, n = normal; vRest = position; move(p, n); vec4 m = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * n; vP = m.xyz; gl_Position = projectionMatrix * m; }`, fragmentShader: 'varying vec3 vN, vP, vRest; varying float vHem; uniform float uA; uniform vec3 uC; void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vP))), k = (0.18 + 0.82 * f * f) * uA; gl_FragColor = vec4(uC * k, k * 0.45); }' })); m.position.copy(this.group.position); m.quaternion.copy(this.group.quaternion); m.frustumCulled = false; m.renderOrder = 7; return { m, u };
  }
  dispose() { for (const m of this.mats) m.dispose(); }
}
