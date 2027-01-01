import * as THREE from 'three';
import { clamp, damp, mix } from '../core/noise';
import { uTime } from '../core/shading';
import { ease, type Pair } from './spring';

const V = THREE.Vector3, rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Một con mắt đo trên khối đầu lúc nghỉ (toạ độ của lưới): tâm, hướng mặt mắt quay ra, nửa bề ngang, nửa bề cao, độ xếch (radian, dương là đuôi mắt cao hơn khoé trong). */
export interface EyeSpec { at: [number, number, number]; out: [number, number, number]; w: number; h: number; tilt?: number }
/** Gương mặt của một loài. Mọi toạ độ đo trên lưới đầu lúc nghỉ, +z là phía mõm, +y lên. */
export interface FaceSpec {
  eyes: EyeSpec[]; /** Chóp mũi: để biết khoé mắt trong nằm phía nào. */ nose: [number, number, number];
  /** Màu tròng ở rìa và ở sát con ngươi, màu mí lúc khép, màu mắt tự sáng. */ iris: [number, number, number]; core: [number, number, number]; lid: [number, number, number]; glow: [number, number, number];
  /** Con ngươi: 0 tròn, 1 khe dọc (hổ, hồ ly, giao), -1 vạch ngang (hươu, kỳ lân). */ pupil: number; /** Tròng chiếm mấy phần bề cao mắt. */ fill: number; /** Mắt tự sáng lúc yên và lúc nổi giận. */ lit: [number, number];
  /** Bản lề hàm (y, z), góc khép lại so với khối gốc và góc há hết cỡ (radian, dương là há). */ jaw?: { at: [number, number]; shut: number; wide: number; /** Lúc yên miệng hé cỡ nào, 0 tới 1. */ rest?: number };
  /** Gốc hai tai (bên +x trước), góc cụp ra sau lúc giận. */ ears?: { at: [[number, number, number], [number, number, number]]; back: number };
  /** Bờm, râu, lông cổ phất phơ: biên độ (theo đơn vị lưới). */ soft?: number;
  /** Loài không có xương cổ (chim): đầu tự xoay quanh điểm `at`; phần thân có z từ `from` tới `to` xoay dần theo, chỉ trong bề ngang `wide` quanh sống lưng; `reach` là góc xoay ngang, dọc xa nhất (radian). */ neck?: { at: [number, number, number]; from: number; to: number; wide: number; reach: [number, number] };
  /** Tính khí: hiền thì ít nhe nanh, mắt mở tròn; dữ thì mí xếch sẵn. 0 hiền, 1 dữ. */ fierce: number; /** Mí trên rủ sẵn lúc thanh thản, 0 tới 1: nét hiền từ. */ droop?: number;
}
/** Những gì thân thể báo cho gương mặt mỗi khung hình; mọi thứ 0 tới 1. */
export interface Mood { /** Sắp ra đòn. */ rage: number; /** Đang gầm. */ roar: number; /** Vừa trúng đòn. */ hit: number; /** Đang nằm nghỉ. */ rest: number; /** Đã gục. */ dead: number; /** Được vuốt ve, mừng rỡ. */ joy: number; /** Đang rình, thu mình. */ stalk: number; /** Chạy nhanh cỡ nào: thở dốc. */ pant: number; /** Nhìn vào đâu (toạ độ thế giới). */ look: THREE.Vector3 | null }
export const mood = (): Mood => ({ rage: 0, roar: 0, hit: 0, rest: 0, dead: 0, joy: 0, stalk: 0, pant: 0, look: null });

const VERT = /* glsl */ `
attribute vec4 aFace; uniform vec4 uJaw, uEarL, uEarR, uNeck; uniform vec3 uFlap, uNeckZ, uTurn; uniform float uFaceT; varying vec3 vHead;
mat2 fRot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
/** Hàm quay quanh bản lề, tai quay quanh gốc tai; bờm và râu phất phơ. */
void faceBend(inout vec3 p, bool dir) {
  if (aFace.x > 0.0) { vec2 o = dir ? vec2(0.0) : uJaw.xy; p.yz = fRot(uJaw.z * aFace.x) * (p.yz - o) + o; }
  if (aFace.y > 0.0) { vec4 e = position.x > 0.0 ? uEarL : uEarR; vec3 o = dir ? vec3(0.0) : e.xyz; float s = position.x > 0.0 ? 1.0 : -1.0; p -= o; p.yz = fRot(-e.w * aFace.y) * p.yz; p.xy = fRot(-s * e.w * 0.35 * aFace.y) * p.xy; p += o; }
  if (uNeckZ.z > 0.0) { float nk = smoothstep(uNeckZ.x, uNeckZ.y, position.z) * (1.0 - smoothstep(uNeckZ.z, uNeckZ.z * 1.5, abs(position.x))); if (nk > 0.0) { vec3 o = dir ? vec3(0.0) : uNeck.xyz; p -= o; p.xy = fRot(uTurn.z * nk) * p.xy; p.yz = fRot(-uTurn.y * nk) * p.yz; p.zx = fRot(uTurn.x * nk) * p.zx; p += o; } }
  if (!dir && aFace.z > 0.0) { float g = position.x * 9.0 + position.y * 7.0 + position.z * 5.0, k = aFace.z * aFace.z * uFlap.x * (0.55 + uFlap.y); p += vec3(sin(uFaceT * 2.3 + g), cos(uFaceT * 1.9 + g * 1.3) * 0.7, sin(uFaceT * 1.5 + g * 0.7) * 0.6) * k; }
}`;
const FRAG = /* glsl */ `
uniform vec3 uEyeC[2], uEyeR[2], uEyeU[2]; uniform vec4 uEyeN[2]; uniform vec2 uEyeG[2]; uniform vec3 uIris, uCore, uLidC, uEyeGlow, uPup; uniform vec4 uLook; uniform vec2 uEyeS; uniform float uEyeT, uFury; varying vec3 vHead;
float eyeIn = 0.0; vec3 eyeLight = vec3(0.0), eyeNor = vec3(0.0, 0.0, 1.0);
float eH(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float eN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(eH(i), eH(i + vec2(1.0, 0.0)), f.x), mix(eH(i + vec2(0.0, 1.0)), eH(i + vec2(1.0, 1.0)), f.x), f.y); }
/** Vẽ một con mắt sống lên da: nhãn cầu cong và ướt, tròng nằm sâu sau giác mạc, con ngươi co giãn, mí khép mở, xếch theo cơn giận và đi theo hướng nhìn. */
void eyePaint(inout vec3 col, vec3 c0, vec3 R, vec3 U, vec4 N, vec2 gz) {
  vec3 d = vHead - c0; vec2 q = vec2(dot(d, R), dot(d, U)); vec2 qx = dFdx(q), qy = dFdy(q); vec3 px = -dFdx(vViewPosition), py = -dFdy(vViewPosition);
  if (abs(q.x) > 2.1 || abs(q.y) > 3.0 || abs(dot(d, N.xyz)) > uEyeS.y) return;
  float lidv = uLook.x, anger = uLook.y, joy = uLook.z, wide = uLook.w, arc = max(0.0, 1.0 - q.x * q.x), sx = q.x * N.w, aa = fwidth(q.y) * 1.3 + 0.015, ax = fwidth(q.x) * 1.3 + 0.015;
  float t0 = (1.0 + 0.22 * wide) * pow(arc, 0.62), b0 = -0.92 * pow(arc, 0.8);
  float top = mix(t0 + 0.20 * min(0.0, gz.y) * arc, b0 + 0.02, lidv) - anger * (0.62 * (0.5 + 0.5 * sx) - 0.10 * (0.5 - 0.5 * sx)) * pow(arc, 0.3), bot = mix(b0 + 0.10 * max(0.0, gz.y) * arc, t0 * 0.35, joy * 0.56) + anger * 0.16 * arc; top = max(top, bot);
  float side = smoothstep(1.0, 1.0 - ax * 2.0, abs(q.x)), open0 = smoothstep(t0 + aa, t0 - aa, q.y) * smoothstep(b0 - aa, b0 + aa, q.y) * side, open = smoothstep(top + aa, top - aa, q.y) * smoothstep(bot - aa, bot + aa, q.y) * side;
  // hệ trục của con mắt trong hệ máy quay, để tính chỗ lõm của tròng và ánh phản chiếu
  float det = qx.x * qy.y - qx.y * qy.x; det = abs(det) < 1e-9 ? 1e-9 : det; vec3 T = normalize((px * qy.y - py * qx.y) / det), B = normalize((py * qx.x - px * qy.x) / det), F = normalize(vNormal); if (dot(F, vViewPosition) < 0.0) F = -F; T = normalize(T - F * dot(T, F)); B = normalize(B - F * dot(B, F)); vec3 E = normalize(vViewPosition); vec2 see = vec2(dot(E, T), dot(E, B)) / max(0.45, dot(E, F));
  vec2 w = vec2(q.x * uEyeS.x, q.y), e0 = (w - gz * vec2(0.34 * uEyeS.x, 0.30)) / uPup.y, e = e0 - see * 0.24 * smoothstep(1.25, 0.2, length(e0)); float r = length(e), a = atan(e.y, e.x), po = uPup.x, fury = uFury;
  // tròng: thớ toả ra hai lớp, quầng quanh con ngươi, viền sẫm; đáy tròng hứng nắng nên sáng hơn đỉnh
  float fa = eN(vec2(a * 9.0, r * 2.2)), fb = eN(vec2(a * 23.0 + 7.0, r * 3.6 + 3.0)), fib = 0.58 + 0.50 * fa + 0.34 * pow(fb, 2.0), ring = exp(-pow((r - 0.46) * 7.0, 2.0)), well = mix(0.62, 1.55, smoothstep(0.75, -0.85, e.y));
  vec3 iris = mix(uCore * 1.15, uIris, smoothstep(0.22, 0.86, r + (fa - 0.5) * 0.16)) * fib * well + uCore * ring * 0.30 * fb; iris *= 1.0 - 0.88 * smoothstep(0.74, 1.0, r);
  vec3 white = mix(vec3(0.055, 0.036, 0.033), vec3(0.16, 0.085, 0.075), smoothstep(0.55, 1.0, sx)), ball = mix(iris, white * (0.6 + 0.5 * smoothstep(0.9, -0.6, q.y)), smoothstep(0.97 - aa, 1.03 + aa, r));
  float pd = PUPIL, pup = 1.0 - smoothstep(0.96 - aa * 2.5, 1.04 + aa * 2.5, pd); ball = mix(ball, vec3(0.0025, 0.002, 0.004), pup);
  float shade = mix(1.0, 0.24, smoothstep(top - 0.95, top + 0.02, q.y)) * (1.0 - 0.35 * smoothstep(0.55, 1.0, abs(q.x))); ball *= shade;
  // da quanh mắt: viền sẫm tự nhiên, nếp mí trên; lửa trong mắt hắt ra da
  float el = length(vec2(q.x * 0.86, q.y * 0.80)), liner = smoothstep(1.42, 0.86, el) * (1.0 - open0); col *= 1.0 - 0.62 * liner; col *= 1.0 - 0.28 * exp(-pow((q.y - t0 - 0.42) * 6.0, 2.0)) * smoothstep(1.15, 0.3, abs(q.x));
  col = mix(col, uLidC * (0.78 + 0.20 * smoothstep(b0, t0, q.y)), open0 * (1.0 - open)); // mí sụp xuống che tròng
  col = mix(col, ball, open); float lash = smoothstep(0.34, 0.03, abs(q.y - top)) * side * open0 * (0.55 + 0.45 * max(lidv, anger)); col = mix(col, vec3(0.010, 0.007, 0.007), lash * 0.92);
  // ánh phản chiếu: một đốm sáng chính phía trên, một đốm nhỏ phía dưới, trời hắt lên nửa trên giác mạc, mí dưới đọng nước
  vec3 K = vec3(-0.34, 0.62, 0.71); vec2 k1 = vec2(dot(K, T), dot(K, B)) * 0.95; k1 *= min(1.0, 0.52 / max(1e-3, length(k1))); k1.y = min(k1.y, top - 0.30); float live = (1.0 - lidv) * open, g1 = smoothstep(0.235, 0.15, length((w - k1) * vec2(1.0, 0.86))), g2 = smoothstep(0.125, 0.06, length(w + k1 * vec2(0.95, 0.85))), sky = smoothstep(0.05, 0.85, q.y + 0.25 * q.x) * smoothstep(1.0, 0.45, length(w)) * (0.5 + 0.5 * eN(w * 3.0 + 4.0)), tear = smoothstep(0.16, 0.02, abs(q.y - bot - 0.07)) * side;
  vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; float day = 0.55 + 0.45 * max(0.0, dot(normalize(F + up * 0.6), up));
  // lửa linh khí cháy trong tròng khi nổi giận: lưỡi lửa xoáy quanh con ngươi rồi tràn ra
  float fl = eN(vec2(a * 2.6 + sin(uEyeT * 1.3) * 0.6, r * 3.2 - uEyeT * 2.1)) * 0.62 + eN(vec2(a * 6.0 - uEyeT * 0.7, r * 6.5 - uEyeT * 4.2)) * 0.38, core = exp(-pow((pd - 1.05) * 2.6, 2.0)), burn = fury * smoothstep(0.34, 0.80, fl + 0.30 * (1.0 - r)) * smoothstep(1.12, 0.55, r);
  vec3 N2 = normalize(F + T * q.x * 0.62 + B * q.y * 0.55); if (open > eyeIn) eyeNor = N2; eyeIn = max(eyeIn, open);
  eyeLight += (uEyeGlow * ((0.24 + 0.76 * smoothstep(1.0, 0.25, r)) * fib * (1.0 - pup) * smoothstep(1.0, 0.90, r) * mix(shade, 1.0, fury * 0.7) + (burn * 0.95 + core * fury * 0.55) * (1.0 - pup)) + vec3(1.0, 1.05, 1.08) * day * (g1 * 1.9 + g2 * 0.55) * live + vec3(0.30, 0.40, 0.52) * sky * 0.34 * day * live + vec3(0.55, 0.52, 0.50) * tear * 0.30 * day * live) * open;
  eyeLight += uEyeGlow * fury * 0.20 * exp(-pow(max(0.0, el - 0.7) * 2.3, 2.0)) * (1.0 - open) * (1.0 - lidv);
}`;
const PUPIL: Record<string, string> = {
  '0': '(length(e) / mix(0.24, 0.66, po))',
  '1': '(abs(e.x) / max(0.02, mix(0.13, 0.50, po) * sqrt(max(0.0, 1.0 - pow(e.y / 0.88, 2.0)))))',
  '-1': 'length(e / vec2(0.80, mix(0.16, 0.44, po)))',
};

/** Gương mặt sống: mắt biết nhìn, chớp, nheo; hàm há ngậm; tai vểnh cụp. Chỉ thêm vào chất liệu của khối đầu chứ không tạo lưới riêng. */
export class Face {
  private u: Record<string, { value: unknown }>; private s = { jaw: 0, lid: 0, anger: 0, joy: 0, wide: 0, pupil: 0.5, glow: 0, earL: 0, earR: 0, gx: 0, gy: 0, gz: 0, wind: 0, fury: 0 };
  private blink = 0; private wait = rnd(1, 4); private glance = rnd(1, 3); private gz = new THREE.Vector2(); /** Mắt đảo từng nhịp: còn mấy giây của cú đảo đang chạy, mấy giây nữa mới được đảo tiếp, và chỗ rung rất nhỏ quanh điểm nhìn. */ private leap = 0; private hold = 0; private tic = 0; private mx = 0; private my = 0; private flick = rnd(2, 6); private fl = [0, 0]; private yawn = -1; private nextYawn = rnd(18, 40); private t = Math.random() * 9;
  private inv = new THREE.Matrix4(); private d = new V(); private ax: [THREE.Vector3, THREE.Vector3][] = []; private mid = new V();
  /** Gốc của vật mang đầu, tính trong hệ của lưới (đầu gắn vào xương thì là chỗ khớp đầu lúc nghỉ). */ origin = new V();
  /** Miệng đang há cỡ nào, 0 tới 1: để phun hơi thở, phát tiếng. */ open = 0; private tY: Pair = [0, 0]; private tP: Pair = [0, 0]; private tR: Pair = [0, 0];
  constructor(readonly spec: FaceSpec) {
    const S = spec, eyes = [0, 1].map(i => S.eyes[Math.min(i, S.eyes.length - 1)]), C: THREE.Vector3[] = [], R: THREE.Vector3[] = [], U: THREE.Vector3[] = [], N: THREE.Vector4[] = [], nose = new V(...S.nose);
    eyes.forEach((e, i) => {
      const at = new V(...e.at); if (S.eyes.length === 1 && i === 1) at.x = -at.x; const n = new V(...e.out); if (S.eyes.length === 1 && i === 1) n.x = -n.x; n.normalize();
      const r = new V().crossVectors(new V(0, 1, 0), n); if (r.lengthSq() < 1e-4) r.set(1, 0, 0); r.normalize(); const inner = Math.sign(r.dot(nose.clone().sub(at))) || 1, up = new V().crossVectors(n, r).normalize(), tilt = (e.tilt ?? 0) * inner;
      const r2 = r.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(up, -Math.sin(tilt)), u2 = up.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(r, Math.sin(tilt));
      this.ax.push([r2.clone(), u2.clone()]); this.mid.addScaledVector(at, 0.5); C.push(at); R.push(r2.divideScalar(e.w)); U.push(u2.divideScalar(e.h)); N.push(new THREE.Vector4(n.x, n.y, n.z, inner));
    });
    const e0 = eyes[0], j = S.jaw, E = S.ears;
    this.u = {
      uFaceT: uTime, uJaw: { value: new THREE.Vector4(j?.at[0] ?? 0, j?.at[1] ?? 0, 0, 0) }, uEarL: { value: new THREE.Vector4(...(E?.at[0] ?? [0, 0, 0]), 0) }, uEarR: { value: new THREE.Vector4(...(E?.at[1] ?? [0, 0, 0]), 0) }, uFlap: { value: new V(S.soft ?? 0, 0, 0) }, uNeck: { value: new THREE.Vector4(...(S.neck?.at ?? [0, 0, 0]), 0) }, uNeckZ: { value: new V(S.neck?.from ?? 0, S.neck?.to ?? 1, S.neck?.wide ?? 0) }, uTurn: { value: new V() },
      uEyeC: { value: C }, uEyeR: { value: R }, uEyeU: { value: U }, uEyeN: { value: N }, uIris: { value: new V(...S.iris) }, uCore: { value: new V(...S.core) }, uLidC: { value: new V(...S.lid) }, uEyeGlow: { value: new V() },
      uLook: { value: new THREE.Vector4() }, uPup: { value: new V(0.5, S.fill, 0) }, uEyeG: { value: [new THREE.Vector2(), new THREE.Vector2()] }, uEyeS: { value: new THREE.Vector2(e0.w / e0.h, Math.max(e0.w, e0.h) * 1.6) }, uEyeT: uTime, uFury: { value: 0 },
    };
  }
  /** Thêm gương mặt vào một chất liệu (gọi trước `enchant`). Lưới phải có thuộc tính `aFace`. */
  dress<T extends THREE.MeshStandardMaterial>(m: T): T {
    const old = m.onBeforeCompile, S = this.spec;
    m.onBeforeCompile = (s, r) => {
      old.call(m, s, r); Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfaceBend(objectNormal, true);').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHead = position; faceBend(transformed, false);');
      s.fragmentShader = s.fragmentShader.replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${FRAG.replace('PUPIL', PUPIL[String(S.pupil)])}`)
        .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec3 ec = diffuseColor.rgb; for (int i = 0; i < 2; i++) eyePaint(ec, uEyeC[i], uEyeR[i], uEyeU[i], uEyeN[i], uEyeG[i]); diffuseColor.rgb = ec; }')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.16, eyeIn);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (eyeIn > 0.0) normal = normalize(mix(normal, eyeNor, eyeIn));')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = totalEmissiveRadiance * (1.0 - eyeIn) + eyeLight;');
    };
    const key = m.customProgramCacheKey?.bind(m); m.customProgramCacheKey = () => `face2-${S.pupil}-${key ? key() : ''}`; return m;
  }
  /** Mắt đang cháy cỡ nào (0 tới 1), mí đang khép cỡ nào. */ get fury() { return this.s.fury; } get shut() { return this.s.lid; }
  /** Chỗ con mắt thứ `i` ngoài đời; `head`: vật mang khối đầu. */
  eye(i: number, head: THREE.Object3D, out: THREE.Vector3) { return out.copy((this.u.uEyeC.value as THREE.Vector3[])[i]).sub(this.origin).applyMatrix4(head.matrixWorld); }
  /** `head`: vật mang khối đầu (để đổi điểm nhìn về hệ của đầu); `M`: tâm trạng khung này. */
  update(dt: number, head: THREE.Object3D, M: Mood) {
    const S = this.spec, s = this.s, u = this.u, F = S.fierce; this.t += dt; const alive = 1 - M.dead, calm = alive * (1 - Math.max(M.rage, M.roar, M.hit));
    // chớp mắt: lúc giận thì trừng trừng, ít chớp
    this.wait -= dt * (1 - 0.7 * M.rage); if (this.wait < 0) { this.blink += dt / (M.rest > 0.5 ? 0.34 : 0.16); if (this.blink >= 1) { this.blink = 0; this.wait = Math.random() < 0.2 ? 0.14 : rnd(1.6, 5.5); } }
    const bl = this.blink ? Math.min(1, Math.sin(this.blink * Math.PI) * 1.3) : 0;
    // ngáp: chỉ lúc thật yên
    if (this.yawn < 0) { this.nextYawn -= dt * calm * (0.4 + M.rest); if (this.nextYawn < 0 && calm > 0.95 && !M.look) { this.yawn = 0; this.nextYawn = rnd(25, 60); } } else { this.yawn += dt / 2.6; if (this.yawn >= 1 || calm < 0.9) this.yawn = -1; }
    const yw = this.yawn < 0 || !S.jaw ? 0 : Math.sin(Math.min(1, this.yawn * 1.15) * Math.PI) ** 0.7;
    // vẩy tai
    this.flick -= dt; if (this.flick < 0) { this.flick = rnd(2.2, 7) * (1 + M.rage); this.fl[Math.random() < 0.5 ? 0 : 1] = 1; } this.fl[0] *= 1 - damp(7, dt); this.fl[1] *= 1 - damp(7, dt);
    // mắt: liếc, hoặc nhìn theo mục tiêu
    const g = this.d, nk = S.neck; if (M.look) { g.copy(M.look).applyMatrix4(this.inv.copy(head.matrixWorld).invert()).add(this.origin).sub(this.mid).normalize(); }
    else { this.glance -= dt; if (this.glance < 0) { this.glance = rnd(0.7, 3.2); if (Math.random() < 0.55) this.gz.set(0, 0); else this.gz.set(rnd(-0.6, 0.6), rnd(-0.3, 0.3)); } g.set(this.gz.x, this.gz.y, 0); }
    if (nk) { // đầu xoay theo hướng nhìn (mắt tới trước, đầu tới sau), phần còn thiếu thì mắt liếc nốt
      const alive2 = 1 - M.dead; let wy = M.look ? Math.atan2(g.x, g.z) : g.x * 0.9, wp = M.look ? Math.atan2(g.y, Math.hypot(g.x, g.z)) : g.y * 0.6; if (Math.abs(wy) > 2.3) { wy *= 0.3; wp = 0; }
      const ty = ease(this.tY, clamp(wy, -nk.reach[0], nk.reach[0]) * alive2, 0.2, dt, 5), tp = ease(this.tP, clamp(wp, -nk.reach[1], nk.reach[1]) * alive2 - M.roar * 0.25 + M.hit * 0.3, 0.2, dt, 4), tr = ease(this.tR, clamp(-this.tY[1] * 0.06, -0.3, 0.3) + M.hit * 0.25, 0.18, dt); (u.uTurn.value as THREE.Vector3).set(ty, tp, tr);
      if (M.look) g.set(Math.sin(clamp(wy - ty, -1.2, 1.2)), Math.sin(clamp(wp - tp, -1, 1)), Math.cos(clamp(wy - ty, -1.2, 1.2)));
    }
    const sleepy = M.rest * calm, pant = S.jaw ? M.pant * (0.5 + 0.5 * Math.sin(this.t * 9)) * 0.22 : 0, want = {
      jaw: clamp(Math.max(M.roar, yw, M.rage * (0.22 + 0.28 * F), M.hit * 0.5, pant, (S.jaw?.rest ?? 0) * alive, M.stalk * 0.12 * F) * (1 - M.dead * 0.6), 0, 1),
      lid: clamp(Math.max(bl, sleepy * 0.78 + (sleepy > 0.6 ? 0.2 * Math.sin(this.t * 0.9) ** 2 : 0), M.hit * 0.85, M.dead, yw * 0.95, M.joy * 0.25, (S.droop ?? 0) * (1 - Math.max(M.rage, M.stalk * 0.6, M.hit))) - M.roar * 0.1, 0, 1),
      anger: clamp(Math.max(M.rage, M.roar * 0.9, M.stalk * 0.7) * (0.55 + 0.45 * F) + 0.16 * F * alive - sleepy * 0.2 - M.joy * 0.5, 0, 1), joy: M.joy * (1 - M.rage),
      wide: clamp((M.look ? 0.35 : 0) * calm + M.roar * 0.6 + M.rage * 0.3 - sleepy * 0.5, 0, 1), pupil: clamp(0.5 + 0.24 * (1 - F) + 0.03 * Math.sin(this.t * 1.7) + (M.look ? 0.10 : 0) + M.joy * 0.3 + sleepy * 0.2 - M.rage * 0.42 - M.roar * 0.3 - M.stalk * 0.25 - M.hit * 0.2, 0.04, 1),
      glow: mix(S.lit[0], S.lit[1] * 1.25, Math.max(M.rage, M.roar, M.stalk * 0.6)) * (1 + 0.12 * Math.sin(this.t * 3.1)) * alive + M.hit * 0.4,
      ear: clamp(Math.max(M.rage, M.roar, M.stalk * 0.8) * 0.9 + M.hit * 0.7 + sleepy * 0.35 + yw * 0.6 + M.joy * 0.3 - (M.look ? 0.18 : 0) * calm, -0.25, 1),
    };
    s.jaw = mix(s.jaw, want.jaw, damp(M.roar > 0.3 || M.hit > 0.3 ? 16 : 7, dt)); s.lid = mix(s.lid, want.lid, damp(want.lid > s.lid ? 30 : 14, dt)); s.anger = mix(s.anger, want.anger, damp(6, dt)); s.joy = mix(s.joy, want.joy, damp(5, dt)); s.wide = mix(s.wide, want.wide, damp(6, dt)); s.pupil = mix(s.pupil, want.pupil, damp(5, dt)); s.glow = mix(s.glow, want.glow, damp(6, dt)); s.fury = mix(s.fury, Math.max(M.rage, M.roar * 0.8) * alive, damp(7, dt)); u.uFury.value = s.fury;
    s.earL = mix(s.earL, want.ear + this.fl[0] * 0.5, damp(12, dt)); s.earR = mix(s.earR, want.ear + this.fl[1] * 0.5, damp(12, dt)); { // mắt thật không trôi đều: nó đứng yên, rồi đảo vụt một cái tới chỗ mới, và lúc đứng yên vẫn rung rất nhẹ
      this.tic -= dt; if (this.tic < 0) { this.tic = rnd(0.35, 1.3); const k = 0.05 * (1 - 0.5 * M.rage) * alive; this.mx = rnd(-k, k); this.my = rnd(-k, k) * 0.7; }
      const tx = g.x + this.mx, ty = g.y + this.my, off = Math.hypot(tx - s.gx, ty - s.gy); this.hold -= dt; this.leap -= dt; if (off > 0.085 && this.hold < 0) { this.leap = 0.09; this.hold = rnd(0.10, 0.32); if (off > 0.6 && Math.random() < 0.4 && !this.blink) this.wait = 0; } const k = damp(this.leap > 0 ? 42 : M.look ? 6 : 1.5, dt); s.gx = mix(s.gx, tx, k); s.gy = mix(s.gy, ty, k); s.gz = mix(s.gz, M.look ? g.z : 0, k); } s.wind = mix(s.wind, M.pant, damp(3, dt));
    const j = S.jaw; this.open = s.jaw; (u.uJaw.value as THREE.Vector4).z = j ? mix(j.shut, j.wide, s.jaw) : 0; const back = S.ears?.back ?? 0; (u.uEarL.value as THREE.Vector4).w = s.earL * back; (u.uEarR.value as THREE.Vector4).w = s.earR * back; (u.uFlap.value as THREE.Vector3).y = s.wind;
    (u.uLook.value as THREE.Vector4).set(s.lid, s.anger, s.joy, s.wide); (u.uPup.value as THREE.Vector3).x = s.pupil; (u.uEyeG.value as THREE.Vector2[]).forEach((o, i) => { const [r, up] = this.ax[i]; o.set(clamp((r.x * s.gx + r.y * s.gy + r.z * s.gz) * 1.5, -1, 1), clamp((up.x * s.gx + up.y * s.gy + up.z * s.gz) * 1.5, -1, 1)); }); (u.uEyeGlow.value as THREE.Vector3).set(...S.glow).multiplyScalar(s.glow);
  }
}
