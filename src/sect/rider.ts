import * as THREE from 'three';
import { uTime } from '../core/shading';
import { outdoors } from '../world/plant';
import { haloTex } from '../world/orbs';
import { swordParts } from '../world/sword';
import { flesh, image } from '../folk/figure';
import { warm } from '../core/warm';
import { bytes } from '../core/files';
import { clamp, damp, sstep } from '../core/noise';
import type { Being } from '../life/being';
import type { Flyer } from './flight';

const V = THREE.Vector3, M = new THREE.Matrix4(), S = new V(), T = new V(), U = new V(), W = new V(), WHITE = new THREE.Color(1, 1, 1), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler();
/** Số đo của một kiểu người đang đứng trên kiếm (mét), khối ở sẵn tư thế nghỉ: kiếm nằm dọc +Z, bàn chân ở y = 0, `yaw` là hướng ngực, `head` là hướng mặt (radian, 0 nhìn về mũi kiếm, dương là quay sang trái). */
export interface Stance {
  file: string; hip: number; chest: number; yaw: number; /** Khớp cổ (x, y, z). */ neck: [number, number, number]; head: number; /** Lúc nghỉ mặt ngẩng lên bao nhiêu. */ nod: number; /** Ma trận 3×4 (theo hàng) đưa một điểm về hệ của đầu: gốc ở khớp cổ, mặt nhìn về +Z. */ toHead: number[]; /** Vải bắt đầu bay từ đâu ra sau lưng (z). */ back: number;
  /** Hai mắt trong hệ của đầu: tâm x, y, nửa bề rộng, nửa bề cao; độ xếch; phần mặt nằm trước z nào; màu mí. */ eyes: [number, number, number, number][]; tilt: number; front: number; lid: [number, number, number];
  /** Kiếm dưới chân: dài, nửa bề ngang, màu thép; bàn chân cao hơn mặt lưỡi bao nhiêu. */ sword: [number, number, number]; /** Ngồi xếp bằng thì không khuỵu gối, không ngả người. */ sit?: boolean;
}
export interface Rider { kind: number; f: Flyer; seed: number; scale: number; tint: number; /** Ngoái đầu: trái phải, lên xuống (radian). */ look: THREE.Vector2; crouch: number; /** Chao người so với thanh kiếm. */ wob: number; bow: number; blink: number; wait: number; /** Dải kiếm quang đậm cỡ nào. */ trail: number; hide: boolean; /** Người có khung xương đứng trên thanh kiếm này: `Life` vẽ người, ở đây chỉ vẽ kiếm. */ b?: Being }
/** `kind`: kiểu người vẽ ngay ở đây, −1 là chỉ có kiếm. */
export const rider = (kind: number, f: Flyer, seed: number, scale = 1, b?: Being): Rider => ({ kind, f, seed, scale, b, tint: Math.sin(seed * 91.7) * 0.5 + 0.5, look: new THREE.Vector2(), crouch: 0.3, wob: 0, bow: 0, blink: 0, wait: 1 + (seed * 7) % 3, trail: 1, hide: false });

const HEAD = /* glsl */ `
attribute vec4 iMove, iPose, iSelf; attribute vec2 aX, iHead; uniform float uTime, uHip, uChest, uYaw, uHeadYaw, uBack, uSit; uniform vec3 uPivot, uFace; uniform mat4 uToHead; varying vec3 vRest, vRound; varying float vThin, vBlink, vTint; varying vec3 vFlow;
mat3 rx(float a){ float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 ry(float a){ float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rz(float a){ float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
/** Người đứng trên kiếm. iMove: nhịp vải, sức gió, lực vọt tới, lực rẽ; iPose: khuỵu gối, chao người, ngoái đầu, ngẩng cúi; iSelf: hạt giống, chớp mắt, sắc áo, cúi chào. aX: phần vải bay (0 dính người, 1 đầu dải), phần quay theo đầu (cổ và chân tóc nhạt dần). iHead: đầu tự giữ thăng bằng khi thân nghiêng. */
void ride(inout vec3 p, inout vec3 n){
  float t = uTime + iSelf.x * 17.0, w = aX.x, wind = iMove.y, ph = iMove.x;
  vec3 q = p; float L = max(0.0, uBack - q.z);
  if (w > 0.0) { // vải, tóc, dải lụa: sóng chạy từ người ra đuôi; đứng gió thì rủ xuống; rẽ thì tạt ngang
    float A = w * (0.020 + 0.070 * wind), a = ph + q.z * 5.2 + q.y * 1.7, b = ph * 1.63 + q.z * 8.7 - q.y * 2.3 + iSelf.x * 9.0, c = ph * 0.92 + q.z * 4.3 + q.x * 3.0 + 1.3;
    p.x += A * (sin(a) + 0.45 * sin(b)) + iMove.w * w * L * 0.35; p.y += A * 0.7 * (sin(c) + 0.35 * sin(b + 1.0)) - w * L * (1.0 - wind) * 0.42; p.z += w * L * (1.0 - wind) * 0.24;
    n.z -= n.x * A * (5.2 * cos(a) + 3.9 * cos(b)) + n.y * A * 0.7 * (4.3 * cos(c) + 3.0 * cos(b + 1.0)); n = normalize(n);
  }
  if (aX.y > 0.0) { float h = aX.y; mat3 m = rx(iHead.x * h) * rz(iHead.y * h) * ry(uHeadYaw + iPose.z * h) * rx(-iPose.w * h) * ry(-uHeadYaw); p = m * (p - uPivot) + uPivot; n = m * n; }
  vec3 d = vec3(sin(uYaw), 0.0, cos(uYaw)); float u = clamp(q.y / uHip, 0.0, 1.0), k = 1.0 - uSit, up = smoothstep(uHip, uChest, q.y); p.y -= iPose.x * 0.12 * u * u * k; p += d * (iPose.x * 0.080 * sin(u * 3.1416) * k + 0.004 * sin(t * 1.35) * up);
  float ub = smoothstep(uHip - 0.05, uChest, q.y); if (iSelf.w > 0.0) { mat3 m = ry(uYaw) * rx(iSelf.w * 0.62 * ub) * ry(-uYaw); vec3 o = vec3(0.0, uHip, 0.0); p = m * (p - o) + o; n = m * n; }
  mat3 m = rx(iMove.z * smoothstep(0.02, 1.15, q.y) * k) * rz(-iPose.y * smoothstep(0.02, 0.95, q.y)) * ry(sin(t * 0.43) * 0.05 * ub); p = m * p; n = m * n;
}
`;
/** Khối của một kiểu người: các mức chi tiết nằm nối nhau trong một tệp, mức đầu mịn nhất. */
export async function blocks(f: string) {
  const b = await bytes(f), out: THREE.BufferGeometry[] = []; let o = 0;
  while (o < b.byteLength) {
    const [n, m] = new Uint32Array(b, o, 2), box = new Float32Array(b, o + 8, 6); o += 32; const P = new Uint16Array(b, o, n * 4); o += n * 8; const N = new Int8Array(b, o, n * 4); o += n * 4; const uv = new Uint16Array(b, o, n * 2); o += n * 4; const I = new Uint16Array(b, o, m); o += (m * 2 + 3) & ~3;
    const p = new Float32Array(n * 3), x = new Float32Array(n * 2); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = box[k] + (P[i * 4 + k] / 65535) * box[k + 3]; x[i * 2] = P[i * 4 + 3] / 65535; x[i * 2 + 1] = N[i * 4 + 3] / 127; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('aX', new THREE.BufferAttribute(x, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); out.push(g);
  }
  return out;
}

/** Xa hơn mỗi mức này (mét) thì đổi sang khối thưa hơn; quá mức cuối chỉ còn đốm sáng và dải kiếm quang. */
export const FAR = [16, 70, 420];
const MAX = 64, NT = 24; // 46 người lúc này: thiếu chỗ thì những người đứng cuối danh sách bay mà dưới chân không có kiếm
interface Kind { s: Stance; lod: THREE.InstancedMesh[]; ready: boolean; asked: boolean; group: THREE.Group }
/** Phi kiếm của môn sinh: dài, nửa bề ngang (mét). */
const SWORD = [2.3, 0.105];

/** Phi kiếm, dải kiếm quang và đốm sáng của mọi người đang ngự kiếm; riêng người ngồi xếp bằng trên kiếm thì vẽ luôn cả người ở đây, cử động tính ngay trong chương trình vẽ. */
export class Troop {
  group = new THREE.Group(); readonly kinds: Kind[]; private swords: THREE.InstancedMesh; private tails: THREE.Mesh; private dots: THREE.Points; private pts: { p: Float32Array; n: number; wait: number }[] = Array.from({ length: MAX }, () => ({ p: new Float32Array(NT * 3), n: 0, wait: 0 })); private busy = false;
  private kit: [THREE.WebGLRenderer, THREE.Camera, THREE.Scene, THREE.WebGLRenderTarget] | null = null;
  constructor(stances: Stance[]) {
    this.kinds = stances.map(s => ({ s, lod: [], ready: false, asked: false, group: new THREE.Group() })); for (const k of this.kinds) this.group.add(k.group);
    this.swords = Troop.forge(); this.tails = this.ribbon(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(MAX), 1));
    // từ xa: mỗi người là một đốm sáng, cả hàng thành hình chữ V lấp lánh giữa trời
    this.dots = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime, uMap: { value: haloTex() }, uH: { value: 1080 } }, vertexShader: 'attribute float aA; uniform float uTime, uH; varying float vA; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; float d = -m.z, s = 2.1 * projectionMatrix[1][1] * uH * 0.5 / max(d, 1.0); gl_PointSize = clamp(s, 7.0 * uH / 1080.0, 60.0); vA = aA * (0.8 + 0.2 * sin(uTime * 3.0 + position.y * 9.0)); }', fragmentShader: 'uniform sampler2D uMap; varying float vA; void main(){ float a = texture2D(uMap, gl_PointCoord).a; gl_FragColor = vec4(vec3(0.62, 0.86, 1.10) * a * vA, 1.0); }' }));
    this.dots.frustumCulled = false; this.dots.renderOrder = 6; this.group.add(this.swords, this.tails, this.dots, this.chip(stances[0]));
  }
  start(r: THREE.WebGLRenderer, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget) { this.kit = [r, cam, scene, rt]; }
  get idle() { return !this.busy; }
  /** Tải một kiểu người; tải xong mới hiện, hỏng thì bỏ qua, chỉ còn đốm sáng. */
  async fetch(i: number) {
    const k = this.kinds[i]; if (k.asked || !this.kit) return; const [r, cam, scene, rt] = this.kit; k.asked = this.busy = true;
    try {
      const [geo, map, nor] = await Promise.all([blocks(`monphai/${k.s.file}.bin`), image(`monphai/${k.s.file}.avif`), image(`monphai/${k.s.file}-n.avif`)]), [m, d] = this.dress(k.s, map, nor), tmp = new THREE.Group();
      k.lod = geo.map((g, j) => { const o = new THREE.InstancedMesh(g, m, MAX); for (const n of ['iMove', 'iPose', 'iSelf']) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iHead', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage)); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = j < 2; o.receiveShadow = j < 2; o.customDepthMaterial = d; o.count = 1; o.setMatrixAt(0, M.makeTranslation(0, -900, 0)); tmp.add(o); return o; });
      for (const t of [map, nor]) { await new Promise(f => requestAnimationFrame(f)); r.initTexture(t); } /* đẩy ảnh lên card trước rồi mới vẽ nháp, kẻo dồn cả vào một khung hình */ await warm(r, tmp, cam, scene, rt); for (const o of k.lod) { o.count = 0; k.group.add(o); await new Promise(f => requestAnimationFrame(f)); } k.ready = true;
    } catch (e) { console.warn(`Không tải được hình môn sinh ${k.s.file}`, e); } this.busy = false;
  }
  private dress(s: Stance, map: THREE.Texture, nor: THREE.Texture): [THREE.Material, THREE.Material] {
    const [a, b] = s.eyes, u = { uTime, uHip: { value: s.hip }, uChest: { value: s.chest }, uYaw: { value: s.yaw }, uHeadYaw: { value: s.head }, uToHead: { value: new THREE.Matrix4().set(...([...s.toHead, 0, 0, 0, 1] as Parameters<THREE.Matrix4['set']>)) }, uBack: { value: s.back }, uSit: { value: s.sit ? 1 : 0 }, uPivot: { value: new V(...s.neck) }, uNeck: { value: 0 }, uHair: { value: -0.1 }, uEyeA: { value: new THREE.Vector4(...a) }, uEyeB: { value: new THREE.Vector4(...b) }, uLid: { value: new THREE.Color().setRGB(...s.lid, THREE.SRGBColorSpace) }, uTilt: { value: s.tilt }, uFront: { value: s.front }, uFace: { value: new V((a[0] + b[0]) / 2, a[1] - 0.02, 0.02) } };
    const m = new THREE.MeshStandardMaterial({ map, normalMap: nor, roughness: 0.74, metalness: 0, envMapIntensity: 0.95 /* vải nào cũng dựng đủ hai mặt, nên không vẽ lưng của mặt: lớp lót có chọc ra ngoài cũng không thấy */ }); m.onBeforeCompile = (q: any) => {
      Object.assign(q.uniforms, u); q.vertexShader = q.vertexShader.replace('void main() {', `${HEAD}\nvoid main() {`)
        .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal, livePos = position; vRest = (uToHead * vec4(position, 1.0)).xyz; vThin = aX.x; vBlink = iSelf.y; vTint = iSelf.z; ride(livePos, objectNormal);
vec3 roundN = normalize(normalize((vRest - uFace) / vec3(1.0, 1.35, 1.12)) * mat3(uToHead)), rp = position; ride(rp, roundN); vRound = normalMatrix * mat3(instanceMatrix) * roundN; { vec3 fp = position + vec3(0.0, -0.010, -0.06), fn = normal, bp = position; ride(fp, fn); ride(bp, fn); vFlow = normalMatrix * mat3(instanceMatrix) * (fp - bp); }`).replace('#include <begin_vertex>', 'vec3 transformed = livePos;');
      flesh(q); q.fragmentShader = q.fragmentShader.replace('uniform float uBlink,', 'varying float vThin, vBlink, vTint; varying vec3 vFlow;\n#define uBlink vBlink\nuniform float')
        // áo mỗi người một sắc hơi khác; lụa mỏng ngược nắng thì nắng xuyên qua
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\ndiffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.86, 0.93, 1.05), vec3(1.06, 1.0, 0.95), vTint), (1.0 - skinK) * (1.0 - hairK)); diffuseColor.rgb *= 1.0 + 0.4 * hairK;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec3 L = directionalLights[0].direction; float back = clamp(-dot(normal, L), 0.0, 1.0) * 0.55 + pow(clamp(dot(normalize(vViewPosition), -L), 0.0, 1.0), 4.0) * 0.5; reflectedLight.directDiffuse += sunNow * RECIPROCAL_PI * diffuseColor.rgb * back * smoothstep(0.05, 0.5, vThin) * 0.8;
  // tóc: sợi nằm xuôi theo gió, nắng và trời bắt thành vệt sáng vắt ngang lọn
  if (hairK > 0.01) { vec3 v = normalize(vViewPosition), T = normalize(normalize(vFlow) - normal * dot(normalize(vFlow), normal)), S = directionalLights[0].color, U = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz + v), H = normalize(L + v); float j = clamp(diffuseColor.g * 16.0, 0.0, 1.0) - 0.35, nl = dot(normal, L), lit = clamp(reflectedLight.directDiffuse.g / max(diffuseColor.g * S.g * RECIPROCAL_PI * max(nl, 0.05), 1e-4), 0.0, 1.0);
    T = normalize(T + normal * j * 0.5); float a = dot(T, H), b = dot(T, U), k = clamp(j + 0.6, 0.15, 1.0); reflectedLight.directSpecular += hairK * k * S * lit * smoothstep(-0.1, 0.4, nl) * (vec3(0.050, 0.049, 0.048) * pow(max(1.0 - a * a, 0.0), 40.0) + vec3(0.022, 0.018, 0.015) * pow(max(1.0 - a * a, 0.0), 8.0)); reflectedLight.indirectSpecular += hairK * k * reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(0.004)) * vec3(0.150, 0.170, 0.205) * pow(max(1.0 - b * b, 0.0), 7.0); } }`);
    }; m.customProgramCacheKey = () => 'ngu-kiem';
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); d.onBeforeCompile = (q: any) => { Object.assign(q.uniforms, u); q.vertexShader = q.vertexShader.replace('void main() {', `${HEAD}\nvoid main() {`).replace('#include <begin_vertex>', 'vec3 livePos = position, liveN = vec3(0.0, 1.0, 0.0); vRest = vRound = vec3(0.0); vThin = vBlink = vTint = 0.0; ride(livePos, liveN); vec3 transformed = livePos;'); }; d.customProgramCacheKey = () => 'ngu-kiem-bong';
    return [outdoors(m), d];
  }
  /** Mảnh tí hon may cùng thứ vải với người, luôn ẩn: lúc nạp game cho vẽ thử một lần để dịch sẵn chương trình vẽ người và vẽ bóng, tới khi môn sinh hiện ra khỏi khựng. */
  private chip(s: Stance) {
    const none = () => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true; return t; }, [m, d] = this.dress(s, none(), none()), g = new THREE.PlaneGeometry(0.001, 0.001); for (const [n, k] of [['aX', 2]] as const) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(4 * k), k)); for (const [n, k] of [['iMove', 4], ['iPose', 4], ['iSelf', 4], ['iHead', 2]] as const) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(k), k));
    const o = new THREE.InstancedMesh(g, m, 1); o.setMatrixAt(0, M.makeTranslation(0, -900, 0)); o.castShadow = o.receiveShadow = true; o.customDepthMaterial = d; o.frustumCulled = o.visible = false; return o;
  }
  /** Phi kiếm của môn sinh: lưỡi thép ánh lam, rãnh kiếm có linh quang chạy; chung một khối cho mọi người. */
  static forge(max = MAX) {
    const L = 2.2, w = 0.098, p = swordParts(L, w, 0.018, 0.078), tint = (g: THREE.BufferGeometry, c: number, e: number) => { const n = g.index ? g.toNonIndexed() : g.clone(), k = n.getAttribute('position').count, a = new Float32Array(k * 4), q = new THREE.Color(c); for (let i = 0; i < k; i++) a.set([q.r, q.g, q.b, e], i * 4); if (!n.getAttribute('normal')) n.computeVertexNormals(); const o = new THREE.BufferGeometry(); o.setAttribute('position', n.getAttribute('position')); o.setAttribute('normal', n.getAttribute('normal')); o.setAttribute('aT', new THREE.BufferAttribute(a, 4)); return o; };
    const parts = [tint(p.blade, 0xb9d3e6, 1), tint(p.guard, 0xc9b27a, 0), tint(p.grip, 0x1d2c4c, 0), tint(p.pommel, 0xc9b27a, 0)], tot = parts.reduce((a, g) => a + g.getAttribute('position').count, 0), g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['aT', 4]] as const) { const a = new Float32Array(tot * n); let o = 0; for (const q of parts) { a.set(q.getAttribute(k).array as Float32Array, o); o += q.getAttribute(k).array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, n)); }
    g.rotateX(-Math.PI / 2).translate(0, -0.018, -L * 0.42); const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.24, metalness: 0.88, envMapIntensity: 1.25 }); m.onBeforeCompile = s => { s.uniforms.uTime = uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; varying vec4 vT; varying vec3 vL; varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aT; vL = position; vS = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.11;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT; varying vec3 vL; varying float vS; uniform float uTime;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vT.rgb;').replace('#include <emissivemap_fragment>', `float x = abs(vL.x) / ${w}; totalEmissiveRadiance += vec3(0.22, 0.66, 1.05) * vT.a * (0.05 + 0.75 * smoothstep(0.30, 0.10, x) * (0.5 + 0.5 * sin(vL.z * 6.0 - uTime * 6.0)) + 0.45 * smoothstep(0.62, 0.98, x));`); }; m.customProgramCacheKey = () => 'kiem-mon-sinh';
    const o = new THREE.InstancedMesh(g, outdoors(m), max); o.count = 0; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.setColorAt(0, WHITE); return o;
  }
  private ribbon() {
    const g = new THREE.BufferGeometry(), idx: number[] = []; for (let r = 0; r < MAX; r++) for (let i = 0; i < NT - 1; i++) { const o = (r * NT + i) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * NT * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(MAX * NT * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime }, vertexShader: 'attribute vec3 aA; varying vec3 vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vA; uniform float uTime; void main(){ float x = abs(vA.y), core = exp(-x * x * 22.0), wide = (1.0 - x) * (1.0 - x), s = 0.8 + 0.2 * sin(vA.z * 5.0 - uTime * 8.0); gl_FragColor = vec4(mix(vec3(0.20, 0.52, 0.92), vec3(0.85, 0.95, 1.0), core) * (core * 0.62 + wide * 0.30 * s), vA.x); }' })); o.frustumCulled = false; o.renderOrder = 6; return o;
  }
  /** Dời dải sáng của những người trong `who` đi `d`. */
  carry(d: THREE.Vector3, all: Rider[], who: Set<Flyer>) { all.forEach((r, i) => { const q = this.pts[i]; if (q && who.has(r.f)) for (let j = 0; j < q.p.length; j += 3) { q.p[j] += d.x; q.p[j + 1] += d.y; q.p[j + 2] += d.z; } }); }
  /** Quên các dải sáng cũ: dùng khi cả đội vừa được dời đi nơi khác. */
  clear() { for (const q of this.pts) q.n = 0; }
  /** `ready`: người này đã tải xong hình chưa. */
  update(dt: number, cam: THREE.Vector3, all: Rider[], height: number, ready: (b: Being) => boolean) {
    const pos = this.tails.geometry.getAttribute('position') as THREE.BufferAttribute, al = this.tails.geometry.getAttribute('aA') as THREE.BufferAttribute, dp = this.dots.geometry.getAttribute('position') as THREE.BufferAttribute, da = this.dots.geometry.getAttribute('aA') as THREE.BufferAttribute; let ns = 0; (this.dots.material as THREE.ShaderMaterial).uniforms.uH.value = height;
    for (const k of this.kinds) for (const o of k.lod) o.count = 0;
    for (let i = 0; i < MAX; i++) {
      const r = all[i], q = this.pts[i], b = r?.b, out = b ? b.blade : 1; if (!r || r.hide || out <= 0 || b?.a.hide || (b ? !ready(b) && cam.distanceTo(r.f.p) < 200 : r.kind >= 0 && !this.kinds[r.kind].ready && cam.distanceTo(r.f.p) < 200)) /* hình người chưa tải xong thì đừng cho kiếm bay một mình trước mắt; người đã xuống đất thì kiếm thu lại */ { q.n = 0; da.setX(i, 0); for (let j = 0; j < NT * 2; j++) al.setX(i * NT * 2 + j, 0); continue; } const f = r.f, d = cam.distanceTo(f.p), k = this.kinds[Math.max(0, r.kind)], s = k.s, bare = r.kind < 0 /* chỉ có kiếm, không có người */, sw = bare ? SWORD : s.sword;
      r.wait -= dt; if (r.wait < 0) { r.blink += dt / 0.17; if (r.blink >= 1) { r.blink = 0; r.wait = Math.random() < 0.18 ? 0.12 : 1.8 + Math.random() * 3.6; } }
      if (d < FAR[2]) {
        M.compose(f.p, f.q, S.setScalar(r.scale)); if (k.ready && !bare) { const L = Math.min(k.lod.length - 1, d < FAR[0] ? 0 : d < FAR[1] ? 1 : 2), o = k.lod[L], n = o.count++, g = o.geometry; o.setMatrixAt(n, M); const lean = clamp(f.push * 0.022, -0.22, 0.24);
          (g.getAttribute('iMove') as THREE.InstancedBufferAttribute).setXYZW(n, f.phase + r.seed * 40, 0.14 + 0.86 * f.wind, lean, clamp(f.roll * 0.8, -0.8, 0.8)); (g.getAttribute('iPose') as THREE.InstancedBufferAttribute).setXYZW(n, r.crouch, r.wob, r.look.x, r.look.y); (g.getAttribute('iSelf') as THREE.InstancedBufferAttribute).setXYZW(n, r.seed, r.blink ? Math.min(1, Math.sin(r.blink * Math.PI) * 1.25) : 0, r.tint, r.bow);
          // hướng thẳng đứng nhìn từ thân người đang nghiêng: đầu xoay ngược lại chừng hai phần ba
          T.set(0, 1, 0).applyQuaternion(Q.copy(f.q).multiply(Q2.setFromEuler(E.set(s.sit ? 0 : lean, 0, -r.wob))).invert()); (g.getAttribute('iHead') as THREE.InstancedBufferAttribute).setXY(n, clamp(Math.asin(clamp(T.z, -1, 1)) * 0.66, -0.5, 0.5), clamp(-Math.asin(clamp(T.x, -1, 1)) * 0.66, -0.5, 0.5)); }
        if (sw[0] > 0) { M.compose(f.p, f.q, S.set(sw[1] / 0.098, (sw[1] / 0.098 + sw[0] / 2.2) / 2, sw[0] / 2.2).multiplyScalar(r.scale * out)); this.swords.setMatrixAt(ns, M); this.swords.setColorAt(ns++, WHITE); }
      }
      dp.setXYZ(i, f.p.x, f.p.y + 0.8, f.p.z); da.setX(i, sstep(60, 170, d) * 0.85 * r.trail * out);
      // dải kiếm quang: sinh ở đốc kiếm, càng xa càng được vẽ dày lên để không đứt thành nét rời
      T.set(0, -0.02, -sw[0] * 0.44).applyQuaternion(f.q).add(f.p); const P = q.p; if (q.n && Math.hypot(P[0] - T.x, P[1] - T.y, P[2] - T.z) > 12) q.n = 0; q.wait -= dt; if (q.wait <= 0 || !q.n) { q.wait = Math.max(0, q.wait + 0.05); P.copyWithin(3, 0, (NT - 1) * 3); q.n = Math.min(NT, q.n + 1); } P[0] = T.x; P[1] = T.y; P[2] = T.z;
      const show = d < 900 && r.trail > 0, bright = r.trail * out * sstep(3, 13, f.v.length()) * clamp((d - 1.5) / 3, 0, 1); U.set(1, 0, 0).applyQuaternion(f.q); let run = 0;
      for (let j = 0; j < NT; j++) { const a = Math.min(j, q.n - 1), b = Math.max(a - 1, 0), c = Math.min(a + 1, q.n - 1), o = i * NT * 2 + j * 2; if (!show) { al.setX(o, 0); al.setX(o + 1, 0); continue; }
        T.set(P[b * 3] - P[c * 3], P[b * 3 + 1] - P[c * 3 + 1], P[b * 3 + 2] - P[c * 3 + 2]); W.set(cam.x - P[a * 3], cam.y - P[a * 3 + 1], cam.z - P[a * 3 + 2]); const e = W.length(); W.cross(T); if (W.lengthSq() > 1e-8) { W.normalize(); if (W.dot(U) < 0) W.negate(); W.lerp(U, 0.25).normalize(); } else W.copy(U);
        const z = j / (NT - 1), wd = Math.max((0.05 + 0.15 * sstep(0, 0.4, z)) * r.scale, e * 0.0011), fade = bright * (1 - z) ** 1.7 * Math.min(1, j / 1.5 + 0.1) * 0.62; run += j && a !== b ? T.length() * 0.5 : 0; for (const h of [0, 1]) { const y = h ? 1 : -1; pos.setXYZ(o + h, P[a * 3] + W.x * wd * y, P[a * 3 + 1] + W.y * wd * y, P[a * 3 + 2] + W.z * wd * y); al.setXYZ(o + h, fade, y, run * 0.3); } }
    }
    for (const k of this.kinds) for (const o of k.lod) if (o.count) { o.instanceMatrix.needsUpdate = true; for (const n of ['iMove', 'iPose', 'iSelf', 'iHead']) o.geometry.getAttribute(n).needsUpdate = true; }
    this.swords.count = ns; this.swords.instanceMatrix.needsUpdate = true; pos.needsUpdate = al.needsUpdate = dp.needsUpdate = da.needsUpdate = true;
  }
}
/** Dáng người theo đường bay: vọt đi thì khuỵu gối, rẽ thì chao, đứng yên thì nhún theo nhịp kiếm dập dềnh; mắt nhìn theo hướng sắp rẽ hoặc nhìn người ở gần. */
export function poise(r: Rider, dt: number, t: number, at: THREE.Vector3 | null, s0: Stance, shaky = 0) {
  const f = r.f, w = f.wind, s = r.seed * 6.283, to = clamp(0.16 + 0.34 * w + Math.abs(f.roll) * 0.45 + Math.abs(f.push) * 0.018 + Math.sin(t * 1.7 + s) * 0.05, 0, 1); r.crouch += (to - r.crouch) * damp(4, dt);
  const wob = Math.sin(t * 0.9 + s * 3) * 0.022 + f.roll * 0.10 + shaky * (Math.sin(t * 5.3 + s) * 0.10 + Math.sin(t * 3.1) * 0.12); r.wob += (wob - r.wob) * damp(6, dt); let x = clamp(-f.roll * -0.35, -0.4, 0.4) + Math.sin(t * 0.27 + s * 2) * 0.12, y = Math.sin(t * 0.33 + s) * 0.05 - 0.02 + f.pitch * 0.3;
  if (at) { T.subVectors(at, f.p); T.y -= 1.45 * r.scale; const l = Math.hypot(T.x, T.z), a = Math.atan2(T.x, T.z) - f.yaw, z = Math.atan2(Math.sin(a), Math.cos(a)); const o = Math.atan2(Math.sin(z - s0.head), Math.cos(z - s0.head)), c = clamp(o, -1.15, 1.15); if (Math.abs(o - c) < 0.6) { x = c; y = clamp(Math.atan2(T.y, Math.max(l, 0.8)) * 0.8 - s0.nod, -0.5, 0.45); } } // cổ chỉ ngoái được chừng 65 độ mỗi bên
  r.look.x += (x - r.look.x) * damp(3, dt); r.look.y += (y - r.look.y) * damp(3, dt);
}
