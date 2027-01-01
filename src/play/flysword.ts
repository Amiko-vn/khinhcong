import * as THREE from 'three';
import { uTime } from '../core/shading';
import type { Effects } from '../core/fx';
import type { Player } from '../player/controller';
import { swordParts } from '../world/sword';
import { haloTex } from '../world/orbs';
import { clamp, damp, mix, sstep } from '../core/noise';
import { shape } from '../beast/art';
import { colour, later, relief } from '../core/files';
import { ripen } from '../core/larder';

type RGB = [number, number, number];
/** Phi kiếm theo cảnh giới. `len`, `wide`: lưỡi dài và nửa bề ngang (mét); `hilt`: chuôi dựng từ khối 3D (`public/kiem`), cao bao nhiêu mét; `steel`: màu thép, `rune`: màu linh văn và mép lưỡi, `tail`: màu dải kiếm quang; `guard`: số kiếm hộ vệ ở từng tiểu cảnh giới, phải là số chẵn để hai bên cân nhau, trừ khi kết thành kiếm luân; `flame`: kiếm cương bao quanh lưỡi đậm cỡ nào; `wing`: kiếm hộ vệ xoè thành cánh sau lưng; `wheel`: kiếm hộ vệ kết thành kiếm luân xoay sau lưng; `bolt`: màu tia sét chạy giữa các thanh; `edge`: màu mép lưỡi nếu khác linh văn; `star`: lưỡi có tinh tú lấp lánh; `mini`: màu thép của kiếm hộ vệ. */
export interface Blade { name: string; len: number; wide: number; hilt?: [string, number]; steel: number; rune: RGB; tail: RGB; guard: number[]; flame: number; wing?: boolean; wheel?: boolean; bolt?: RGB; edge?: RGB; star?: boolean; mini?: number; trim?: number; cord?: number }
export const BLADES: Blade[] = [
  { name: 'Thanh Phong Kiếm', len: 2.35, wide: 0.135, steel: 0xc4dcea, rune: [0.16, 0.80, 0.95], tail: [0.16, 0.62, 0.85], guard: [0], flame: 0 },
  { name: 'Bích Hạc Kiếm', len: 2.65, wide: 0.165, hilt: ['ck1', 0.86], steel: 0x9fd8e0, rune: [0.12, 1.15, 1.05], tail: [0.10, 0.80, 0.78], guard: [2, 4, 6], flame: 0.55 },
  { name: 'Kim Long Kiếm', len: 3.05, wide: 0.200, hilt: ['ck2', 1.05], steel: 0xe6bd6a, rune: [1.65, 0.78, 0.14], tail: [1.15, 0.58, 0.14], guard: [6, 8, 10], flame: 0.85 },
  { name: 'Tử Tiêu Thần Kiếm', len: 3.55, wide: 0.235, hilt: ['ck3', 1.25], steel: 0xb9aee6, rune: [1.00, 0.50, 1.90], tail: [0.62, 0.36, 1.25], guard: [10, 12, 14], flame: 1, wing: true, bolt: [1.0, 0.7, 2.2] },
  { name: 'Thái Hư Thần Kiếm', len: 4.10, wide: 0.275, hilt: ['ck4', 1.90], steel: 0x34509c, rune: [0.30, 0.95, 2.10], tail: [1.25, 0.72, 0.26], guard: [16, 18, 20, 22], flame: 1, wheel: true, bolt: [1.9, 1.2, 0.5], edge: [1.90, 1.05, 0.30], star: true, mini: 0x6f92e0 },
  { name: 'Hư Không Toái Tinh Kiếm', len: 4.80, wide: 0.300, hilt: ['ck5', 2.7], steel: 0x8f98dc, rune: [0.85, 0.72, 2.40], tail: [0.62, 0.70, 1.75], guard: [24, 26, 28, 30], flame: 1, wheel: true, bolt: [1.2, 1.1, 2.5], edge: [1.35, 1.45, 2.10], star: true, mini: 0xc9d2ff, trim: 0xdfe4ff, cord: 0x33246e },
  { name: 'Sơn Hà Trấn Giới Kiếm', len: 5.10, wide: 0.320, hilt: ['ck6', 2.8], steel: 0x7fc79a, rune: [0.50, 2.10, 0.80], tail: [0.95, 1.05, 0.35], guard: [30, 30, 31, 32], flame: 1, wheel: true, bolt: [1.7, 1.5, 0.5], edge: [1.80, 1.30, 0.40], star: true, mini: 0xa9d8b4, trim: 0xe8c46a, cord: 0x0e3f36 },
  { name: 'Đại Nhật Kim Ô Kiếm', len: 5.40, wide: 0.335, hilt: ['ck7', 2.4], steel: 0xffdc94, rune: [2.45, 1.35, 0.32], tail: [1.85, 1.02, 0.30], guard: [32, 32, 33, 34], flame: 1, wheel: true, bolt: [2.4, 1.6, 0.6], edge: [2.20, 1.55, 0.70], star: true, mini: 0xffe7b0, trim: 0xfff2cf, cord: 0xb8661c },
  { name: 'Cửu Tiêu Lôi Kiếp Kiếm', len: 5.70, wide: 0.350, hilt: ['ck8', 3.0], steel: 0x5f9ad6, rune: [0.45, 1.55, 2.70], tail: [0.42, 1.05, 2.05], guard: [34, 34, 35, 36], flame: 1, wheel: true, bolt: [0.9, 1.7, 2.8], edge: [1.10, 1.80, 2.60], star: true, mini: 0x9fd0ff, trim: 0xe6f3ff, cord: 0x101c48 },
  { name: 'Đế Khí Hỗn Độn Kiếm', len: 6.30, wide: 0.380, hilt: ['ck9', 3.3], steel: 0x3a1420, rune: [2.40, 1.45, 0.70], tail: [2.00, 0.95, 0.75], guard: [36, 38, 40, 42], flame: 1, wheel: true, bolt: [2.4, 1.6, 0.9], edge: [2.50, 1.55, 0.45], star: true, mini: 0xffd27a, trim: 0xffe2a0, cord: 0x5a0f1c },
];
const V = THREE.Vector3, N = 46, MAX = 42, T = new V(), S = new V(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), W = new V(), X = new V(1, 0, 0), Z = new V(0, 0, 1);

/** Linh văn khắc dọc rãnh kiếm: một dải chữ triện tự bịa. */
let strip: THREE.CanvasTexture | null = null;
export function runes() {
  if (strip) return strip; const c = document.createElement('canvas'); c.width = 2048; c.height = 96; const g = c.getContext('2d')!; g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; let seed = 29; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 30; i++) { g.save(); g.translate(34 + i * 68, 48); g.lineWidth = 6; for (const m of [-1, 1]) { g.beginPath(); let x = 0, y = -34; g.moveTo(0, y); for (let k = 0; k < 4; k++) { x = m * (6 + r() * 20) * (k % 2 ? 1 : 0.3); y += 17; if (r() < 0.45) g.quadraticCurveTo(m * 26, y - 9, x, y); else g.lineTo(x, y); } g.stroke(); } if (r() < 0.6) { g.beginPath(); g.arc(0, 0, 5 + r() * 6, 0, 7); g.stroke(); } g.restore(); }
  strip = new THREE.CanvasTexture(c); strip.wrapS = THREE.RepeatWrapping; strip.anisotropy = 8; return strip;
}
const HUB = new V(), TAN = new V(), NOR = new V(), M5 = new THREE.Matrix4(); // nháp cho kiếm luân
/** Dải kiếm quang: điểm mới sinh ở đốc kiếm, nằm lại trong không trung rồi mờ dần. */
class Ribbon {
  mesh: THREE.Mesh; private pts: { p: THREE.Vector3; s: THREE.Vector3; a: number }[] = []; private wait = 0;
  constructor(col: { value: THREE.Color }, private wide: number) {
    const g = new THREE.BufferGeometry(), idx: number[] = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime, uC: col }, vertexShader: 'attribute vec3 aA; varying vec3 vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vA; uniform float uTime; uniform vec3 uC; void main(){ float x = abs(vA.y), core = exp(-x * x * 26.0), wide = (1.0 - x) * (1.0 - x), s = 0.75 + 0.25 * sin(vA.z * 26.0 - uTime * 9.0 + x * 5.0); gl_FragColor = vec4(mix(uC, uC * 0.45 + 0.78, core) * (core * 0.75 + wide * 0.34 * s), vA.x); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false;
  }
  get alive() { return this.pts.length > 0; }
  clear() { this.pts.length = 0; this.mesh.visible = false; }
  step(dt: number, at: THREE.Vector3, side: THREE.Vector3, a: number, cam: THREE.Vector3) {
    const P = this.pts; if (P.length && P[0].p.distanceTo(at) > 14) P.length = 0;
    this.wait -= dt; if (this.wait <= 0 || !P.length) { this.wait = Math.max(this.wait + 1 / 60, 0); if (a > 0 || P.length) P.unshift({ p: at.clone(), s: side.clone(), a }); while (P.length > N) P.pop(); if (!P.some(q => q.a > 0)) P.length = 0; } else if (a > 0) { P[0].p.copy(at); P[0].s.copy(side); }
    this.mesh.visible = P.length > 1; if (!this.mesh.visible) return; const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, al = this.mesh.geometry.getAttribute('aA') as THREE.BufferAttribute; let far = 0;
    for (let i = 0; i < N; i++) { const j = Math.min(i, P.length - 1), q = P[j], k = i / (N - 1), w = (0.09 + 0.30 * sstep(0, 0.45, k)) * this.wide;
      // dải sáng nằm ngang theo thân kiếm, nhưng ngả dần về phía mắt nhìn để từ sau lưng không mảnh thành sợi chỉ
      T.subVectors(P[Math.max(j - 1, 0)].p, P[Math.min(j + 1, P.length - 1)].p); S.subVectors(cam, q.p).cross(T); if (S.lengthSq() > 1e-6) { S.normalize(); if (S.dot(q.s) < 0) S.negate(); S.lerp(q.s, 0.35).normalize(); } else S.copy(q.s); if (i && i < P.length) far += P[i].p.distanceTo(P[i - 1].p); const f = q.a * (1 - k) ** 1.6 * Math.min(1, i / 2) * clamp((cam.distanceTo(q.p) - 1.2) / 3, 0, 1); for (const s of [0, 1]) { const e = s ? 1 : -1; pos.setXYZ(i * 2 + s, q.p.x + S.x * w * e, q.p.y + S.y * w * e, q.p.z + S.z * w * e); al.setXYZ(i * 2 + s, f, e, far * 0.12); } }
    pos.needsUpdate = al.needsUpdate = true;
  }
}

/** Một thanh phi kiếm đã đúc xong: lưỡi, chuôi, kiếm cương và bộ kiếm hộ vệ. */
interface Forged { root: THREE.Group; small: THREE.InstancedMesh | null; aura: THREE.ShaderMaterial | null }
const STAND = 0.36; /** Người đứng ở chừng này chiều dài lưỡi, tính từ chắn tay. */

/** Phi kiếm dưới chân lúc ngự kiếm: bay vút tới khi được gọi, để lại dải kiếm quang, tan thành đốm sáng khi thu về. Lên cảnh giới thì đổi kiếm, thêm kiếm hộ vệ. */
export class FlySword {
  group = new THREE.Group(); private body = new THREE.Group(); private k = 0; private out = 1; private glow: THREE.Sprite; private rail = { value: new THREE.Color() };
  private tails: Ribbon[]; private seen = false; private wake = 0; private tier = -1; private step = 0; private made: (Forged | null)[] = BLADES.map(() => null); private cur: Forged | null = null; private spread = 0; private at: THREE.Vector3[] = Array.from({ length: MAX }, () => new V()); private off: THREE.Vector3[] = Array.from({ length: MAX }, () => new V()); private spark = 0; private roll = 0; private yaw0 = 0; private turn = 0; private size = new Float32Array(MAX); private hue: RGB = [1, 1, 1];
  constructor() {
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); this.glow.renderOrder = 5; this.glow.position.set(0, -0.12, 0.2); this.body.add(this.glow);
    this.tails = [1, 0.55, 0.55].map(w => new Ribbon(this.rail, w)); this.group.add(this.body, ...this.tails.map(t => t.mesh)); this.group.visible = false; this.dress(0, 0);
  }
  get name() { return BLADES[Math.max(0, this.tier)].name; }
  /** Lúc mở game: đợi có kiếm đang dùng. Kiếm của cảnh giới kế tiếp vào chơi rồi mới tải. */
  async ready(realm: number, step: number) { this.dress(realm, step); if (BLADES[this.tier].hilt) await this.finish(this.tier, BLADES[this.tier]); }
  /** Đổi kiếm theo cảnh giới. Chuôi tải riêng, tải xong mới thay; kiếm kế tiếp cũng tải trước để lúc đột phá có ngay. */
  dress(realm: number, step: number) {
    const i = Math.min(realm, BLADES.length - 1); this.step = step; if (i === this.tier) return; this.tier = i; const B = BLADES[i]; this.hue = B.rune; this.rail.value.setRGB(...B.tail); this.glow.material.color.setRGB(B.rune[0] * 0.55, B.rune[1] * 0.7, B.rune[2] * 0.7);
    this.swap(this.made[i] ??= this.forge(B, null)); if (B.hilt) void this.finish(i, B); if (BLADES[i + 1]?.hilt) void later(() => this.finish(i + 1, BLADES[i + 1]));
  }
  private got: (Promise<void> | undefined)[] = [];
  private swap(f: Forged) { if (this.cur) { this.body.remove(this.cur.root); if (this.cur.small) this.group.remove(this.cur.small); } this.cur = f; this.body.add(f.root); f.root.visible = true; if (f.small) { this.group.add(f.small); f.small.visible = true; } }
  private finish(i: number, B: Blade) { return this.got[i] ??= this.fetch(i, B); }
  private async fetch(i: number, B: Blade) {
    try { const [geo, map, nor] = await Promise.all([shape(`kiem/${B.hilt![0]}.bin`), colour(`kiem/${B.hilt![0]}.avif`), relief(`kiem/${B.hilt![0]}-n.avif`)]); const f = this.made[i] = this.forge(B, new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, normalMap: nor, roughness: 0.32, metalness: 0.38, envMapIntensity: 1.35, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.16 }))); await ripen(f.root); if (f.small) await ripen(f.small); if (this.tier === i) this.swap(f); else { f.root.visible = false; this.body.add(f.root); if (f.small) { f.small.visible = false; this.group.add(f.small); } } } catch (e) { console.warn(`Không tải được chuôi ${B.name}`, e); }
  }
  private forge(B: Blade, hilt: THREE.Mesh | null): Forged {
    // mũi kiếm hướng tới trước, mặt trên của lưỡi ở đúng cao độ bàn chân; người đứng giữa lưỡi
    const root = new THREE.Group(), thick = B.wide * 0.18, base = -B.len * STAND, q = swordParts(B.len, B.wide, thick, B.wide * 0.72), lay = (o: number) => new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, -thick, o), std = (c: number, r: number, m: number) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, envMapIntensity: 1.2 });
    const rich = B.hilt ? 1 : 0, steel = std(B.steel, 0.17, 0.92); steel.onBeforeCompile = s => { // linh văn khắc trong rãnh sáng dần thành từng đợt chạy ra mũi; hai mép lưỡi ánh lên
      s.uniforms.uTime = uTime; s.uniforms.uRune = { value: runes() }; s.uniforms.uC = { value: new V(...B.rune) }; s.uniforms.uW = { value: B.wide }; s.uniforms.uL = { value: B.len }; s.uniforms.uZ = { value: base }; s.uniforms.uRich = { value: rich }; s.uniforms.uE = { value: new V(...(B.edge ?? B.rune)) }; s.uniforms.uStar = { value: B.star ? 1 : 0 };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; uniform float uTime, uW, uL, uZ, uRich, uStar; uniform vec3 uC, uE; uniform sampler2D uRune; float sh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float sn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sh(i), sh(i + vec2(1, 0)), f.x), mix(sh(i + vec2(0, 1)), sh(i + vec2(1, 1)), f.x), f.y); }').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor += 0.10 * sin(vL.z * 340.0 + vL.x * 90.0) * sin(vL.x * 700.0) * 0.5;')
        .replace('#include <emissivemap_fragment>', `float x = abs(vL.x) / uW, z = (vL.z - uZ) / uL, tip = 1.0 - 0.22 * z, gr = smoothstep(0.37, 0.24, x / tip), ed = smoothstep(0.66, 0.98, x / tip), run = 0.55 + 0.45 * sin(vL.z * 5.0 - uTime * 7.0);
          float gl = texture2D(uRune, vec2(z * uL * 0.42, clamp(0.5 + vL.x / (uW * 0.62), 0.0, 1.0))).a * step(x, 0.31) * smoothstep(0.02, 0.06, z) * smoothstep(0.90, 0.80, z), wave = pow(0.5 + 0.5 * sin(z * 6.0 - uTime * 2.4), 3.0);
          totalEmissiveRadiance += uC * mix(gr * run * 0.85, gr * 0.10 + gl * (0.55 + 2.1 * wave), uRich) + (uE * 0.8 + 0.25) * ed * mix(0.45, 0.55 + 0.35 * wave, uRich);
          if (uStar > 0.5) { // dải ngân hà trôi trong thép, tinh tú lấp lánh
            vec2 q = vL.xz * vec2(9.0, 3.2) + vec2(0.0, uTime * 0.12); float neb = sn(q) * 0.6 + sn(q * 2.7 + 5.0) * 0.4; totalEmissiveRadiance += mix(vec3(0.02, 0.05, 0.22), vec3(0.22, 0.12, 0.42), sn(q * 0.6 + 9.0)) * smoothstep(0.35, 0.85, neb) * 1.1;
            vec2 g = vL.xz * 46.0, c = floor(g), f = fract(g) - 0.5; float r = sh(c), tw = 0.35 + 0.65 * sin(uTime * (1.5 + 3.0 * r) + r * 40.0), d = length(f - (vec2(sh(c + 3.1), sh(c + 7.7)) - 0.5) * 0.6); totalEmissiveRadiance += vec3(0.8, 0.95, 1.3) * step(0.86, r) * smoothstep(0.17, 0.0, d) * (0.5 + tw) * 1.5; }`);
    }; steel.customProgramCacheKey = () => 'phi-kiem';
    const put = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; root.add(o); return o; }; put(q.blade.clone().applyMatrix4(lay(base)), steel);
    if (hilt) { const h = B.hilt![1]; hilt.scale.setScalar(h); hilt.rotation.x = -Math.PI / 2; hilt.position.set(0, -thick * 0.6, base + 0.02); hilt.castShadow = hilt.receiveShadow = true; root.add(hilt); }
    else { const gold = std(0x9a7a4a, 0.34, 0.95); for (const [g, m] of [[q.guard, gold], [q.grip, std(0x17343f, 0.62, 0.05)], [q.pommel, gold]] as const) put(g.clone().applyMatrix4(lay(base)), m); }
    // kiếm cương: một lớp lửa mỏng ôm lưỡi, cuộn ngược về sau
    let aura: THREE.ShaderMaterial | null = null; if (B.flame) {
      const g = new THREE.SphereGeometry(1, 28, 40).rotateX(Math.PI / 2).scale(B.wide * 2.1, B.wide * 1.5, B.len * 0.62).translate(0, -thick, base + B.len * 0.50); aura = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime, uA: { value: 0 }, uFast: { value: 0 }, uC: { value: new V(...B.rune) } },
        vertexShader: 'varying vec3 vN, vE, vL; void main(){ vL = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vE = -m.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * m; }',
        fragmentShader: `varying vec3 vN, vE, vL; uniform float uTime, uA, uFast; uniform vec3 uC; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
          void main(){ float f = abs(dot(normalize(vN), normalize(vE))), g = atan(vL.y * 2.0, vL.x) * 2.2, s = uTime * (3.0 + 5.0 * uFast), w = n(vec2(g * 1.6, vL.z * 1.3 + s)) * 0.6 + n(vec2(g * 4.0, vL.z * 3.4 + s * 1.7)) * 0.4, a = smoothstep(0.34, 0.86, w * (0.55 + 0.6 * f)) * pow(f, 1.7) * uA * smoothstep(0.7, 2.4, length(vE)); gl_FragColor = vec4(uC * a * 0.62 + vec3(0.35) * a * a, 1.0); }` }); const o = new THREE.Mesh(g, aura); o.renderOrder = 6; root.add(o);
    }
    // kiếm hộ vệ: bản thu nhỏ, đúc liền một khối cho nhẹ
    let small: THREE.InstancedMesh | null = null; if (B.guard[0]) {
      const L = 1.15, w = 0.062, p = swordParts(L, w, 0.012, 0.050), tint = (g: THREE.BufferGeometry, c: number, e: number) => { const n = g.index ? g.toNonIndexed() : g.clone(), k = n.getAttribute('position').count, a = new Float32Array(k * 4), q = new THREE.Color(c); for (let i = 0; i < k; i++) a.set([q.r, q.g, q.b, e], i * 4); const o = new THREE.BufferGeometry(); o.setAttribute('position', n.getAttribute('position')); if (!n.getAttribute('normal')) n.computeVertexNormals(); o.setAttribute('normal', n.getAttribute('normal')); o.setAttribute('aT', new THREE.BufferAttribute(a, 4)); return o; };
      const parts = [tint(p.blade, B.mini ?? B.steel, 1), tint(p.guard, B.trim ?? (B.wing ? 0xe8d9b0 : B.wheel ? 0xe9b654 : B.steel), 0), tint(p.grip, B.cord ?? 0x20202c, 0), tint(p.pommel, B.trim ?? (B.wing ? 0xe8d9b0 : B.wheel ? 0xe9b654 : B.steel), 0)], tot = parts.reduce((a, g) => a + g.getAttribute('position').count, 0), g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['aT', 4]] as const) { const a = new Float32Array(tot * n); let o = 0; for (const q of parts) { a.set(q.getAttribute(k).array as Float32Array, o); o += q.getAttribute(k).array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, n)); } g.rotateX(-Math.PI / 2).translate(0, 0, -L * 0.45);
      const m = std(0xffffff, 0.36, 0.85); m.onBeforeCompile = s => { s.uniforms.uTime = uTime; s.uniforms.uC = { value: new V(...B.rune) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; varying vec4 vT; varying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aT; vL = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT; varying vec3 vL; uniform float uTime; uniform vec3 uC;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vT.rgb;').replace('#include <emissivemap_fragment>', 'float x = abs(vL.x) / 0.062; totalEmissiveRadiance += uC * vT.a * (0.05 + 0.60 * smoothstep(0.30, 0.12, x) * (0.55 + 0.45 * sin(vL.z * 9.0 - uTime * 6.0)) + 0.40 * smoothstep(0.62, 0.97, x));'); }; m.customProgramCacheKey = () => 'kiem-ho-ve';
      small = new THREE.InstancedMesh(g, m, MAX); small.count = 0; small.frustumCulled = false; small.castShadow = true;
    }
    return { root, small, aura };
  }
  event(e: string) { if (e === 'mount') { this.k = 0; this.out = 0; this.seen = false; this.spread = 0; } if (e === 'unmount') this.out = Math.max(this.out, 1e-3); }
  /** `base`: gốc của người (chỗ hai bàn chân), tính sau khi dáng người đã xong. */
  update(dt: number, p: Player, base: THREE.Object3D, cam: THREE.Vector3, fx: Effects) {
    const on = p.mode === 'sword', B = BLADES[this.tier], C = this.hue.map(x => 0.35 + x * 0.95) as RGB; this.k = clamp(this.k + (on ? dt / 0.24 : 0), 0, 1); if (!on) this.out = Math.min(1, this.out + dt / 0.38); else this.out = 0;
    this.group.visible = on || this.out < 1 || this.tails.some(t => t.alive); if (!this.group.visible) return; const b = this.body, f = this.cur!;
    if (on) { // kiếm bay từ phía sau tới, chui xuống dưới chân
      const c = 1 - sstep(0, 1, this.k); b.quaternion.copy(base.quaternion); b.position.copy(base.position).add(W.set(0, -c * 0.9, -c * 5).applyQuaternion(base.quaternion)); b.scale.setScalar(mix(1, 0.35, c));
      if (!this.seen && this.tier) { fx.burst.rune(p.pos.clone().setY(p.pos.y + 0.05), new V(0, 1, 0), 2.2 + this.tier * 0.8, C, 0.9, 1.2); fx.burst.flash(b.position, 2.5 + this.tier, C, 0.25); } this.seen = true;
      if (this.k < 1 && Math.random() < dt * 60) fx.mote(b.position.clone(), new V(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(2).addScaledVector(p.vel, 0.5), 0.10, 0.7, C);
    } else if (this.out < 1 && this.seen) { // thu kiếm: vút tới trước rồi tan
      b.position.add(W.set(0, 1.5, 15).applyQuaternion(b.quaternion).multiplyScalar(dt)); b.scale.setScalar(1 - this.out * 0.75); if (Math.random() < dt * 90) fx.mote(b.position.clone().add(new V(0, 0, Math.random() * 1.6 - 0.6).applyQuaternion(b.quaternion)), new V(Math.random() - 0.5, Math.random() * 1.5, Math.random() - 0.5), 0.11, 0.9, C);
    }
    b.visible = on || this.out < 1; const fast = sstep(5, 36, p.speed); this.glow.scale.set(2.6 + fast + this.tier * 0.7, 1.1 + fast * 0.4 + this.tier * 0.2, 1); this.glow.material.opacity = on ? 0.26 + 0.12 * fast + 0.04 * Math.sin(uTime.value * 3) : 0.35 * (1 - this.out);
    if (f.aura) { f.aura.uniforms.uA.value = B.flame * (on ? this.k * (0.55 + 0.45 * fast) : 1 - this.out); f.aura.uniforms.uFast.value = fast; }
    // là là mặt biển thì rẽ sóng
    if (on && p.pos.y < 2.6 && p.pos.y > -2 && p.speed > 9 && (this.wake += dt) > 0.045) { this.wake = 0; const r = new V(Math.cos(p.yaw), 0, -Math.sin(p.yaw)); for (const s of [-1, 1]) fx.puff(p.pos.clone().setY(0.1).addScaledVector(r, s * 0.35), 2, { v: 0.6, up: 2.6 + fast * 2.5, size: 0.42, a: 0.42, c: [0.9, 0.97, 1.0], g: 9, life: 0.8, dir: r.clone().multiplyScalar(s * (1.4 + fast * 3)).addScaledVector(p.vel, 0.18) }); }
    // tàn sáng rơi lại phía sau
    if (on && this.tier && Math.random() < dt * (3 + this.tier * 5) * (0.3 + fast)) fx.mote(W.set((Math.random() - 0.5) * B.wide * 3, 0, (Math.random() - STAND) * B.len).applyQuaternion(b.quaternion).add(b.position).clone(), new V(Math.random() - 0.5, Math.random() * 0.6 - 0.1, Math.random() - 0.5).addScaledVector(p.vel, 0.25), 0.07 + this.tier * 0.012, 0.9, C);
    this.escort(dt, on, fast, B, f, fx, p);
    const a = on ? (0.12 + 0.55 * fast) * this.k : 0, side = S.copy(X).applyQuaternion(b.quaternion).clone(), n = this.count; this.tails[0].step(dt, W.set(0, -0.02, -B.len * STAND - 0.1).applyQuaternion(b.quaternion).add(b.position).clone(), side, a, cam);
    for (const [i, t] of [this.tails[1], this.tails[2]].entries()) { if (n < 2) { if (t.alive) t.clear(); continue; } const j = B.wheel ? i * (n >> 1) : n - 1 - i; // kiếm luân: hai thanh đối nhau, dải sáng xoắn vào nhau
      t.step(dt, this.at[j], side, a * 0.8 * this.spread, cam); }
  }
  private get count() { const g = BLADES[this.tier].guard; return g[Math.min(this.step, g.length - 1)]; }
  /** Mặt phẳng của kiếm luân: nghiêng theo người chậm hơn một nhịp. */
  private disc = new THREE.Quaternion();
  /** Đặt thanh thứ `i` của kiếm luân: tâm bánh xe luôn ở sau lưng, mọi thanh cách đều và cứng một khối, chỉ cả mặt bánh xe ngả theo người chậm một nhịp. Trước đây mỗi thanh tự rượt theo chỗ của mình, thanh nhanh thanh chậm nên lao gấp là dồn vào nhau. Trả về cỡ kiếm. */
  private wheel(i: number, n: number, e: number, fast: number, out: THREE.Vector3) {
    const long = n % 2 ? 0.5 : 1 - (i % 2), an = (i / n) * Math.PI * 2 + this.turn, up = Math.cos(an), rad = Math.max(1.34, 0.476 + n * 0.0325) + long * 0.16, open = mix(0.25, 1, e); // càng đông kiếm vòng càng rộng, vừa đủ để chắn tay hai thanh cạnh nhau không chạm
    T.set(Math.sin(an), up, -0.22 - fast * 0.5).normalize(); TAN.set(up, -Math.sin(an), 0); NOR.crossVectors(T, TAN); TAN.multiplyScalar(0.848).addScaledVector(NOR, 0.53); NOR.crossVectors(T, TAN); Q2.setFromRotationMatrix(M5.makeBasis(TAN, NOR, T)); // lưỡi nghiêng như cánh quạt, thanh sau nép dưới thanh trước
    out.set(Math.sin(an) * rad * open, up * rad * open, 0).applyQuaternion(this.disc).add(HUB); return (0.92 + long * 0.28) * sstep(0.48, 0.96, 1.38 + up * rad); // thanh nào xuống tới chuôi kiếm lớn thì thu lại rồi hiện ra ở bên kia
  }
  /** Kiếm hộ vệ: đội hình chữ V hai bên, hoặc xoè thành đôi cánh; rượt theo có độ trễ nên khi rẽ gắt thì uốn thành đường cong. */
  private escort(dt: number, on: boolean, fast: number, B: Blade, f: Forged, fx: Effects, p: Player) {
    const m = f.small; if (!m) return; const n = this.count, b = this.body, t = uTime.value; this.spread = clamp(this.spread + (on && this.k >= 1 ? dt / 0.55 : -dt / 0.3), 0, 1); m.visible = this.spread > 0.01; if (!m.visible) return; m.count = n;
    const turn = clamp(Math.atan2(Math.sin(p.yaw - this.yaw0), Math.cos(p.yaw - this.yaw0)) / Math.max(dt, 1e-3), -3, 3); this.yaw0 = p.yaw; if (B.wheel) this.turn += dt * (0.45 + fast * 0.9); this.roll += (turn - this.roll) * damp(4, dt);
    if (B.wheel) { if (this.spread < 0.08) this.disc.copy(b.quaternion); else this.disc.slerp(b.quaternion, damp(7, dt)); const lag = this.disc.angleTo(b.quaternion); if (lag > 0.38) this.disc.rotateTowards(b.quaternion, lag - 0.38); HUB.set(0, 1.38, -0.85 - fast * 0.35).applyQuaternion(b.quaternion).add(b.position); }
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1, r = i >> 1, half = Math.ceil(n / 2), e = sstep(0, 1, clamp(this.spread * 1.8 - (r / half) * 0.8, 0, 1)), sway = Math.sin(t * 1.7 + i * 1.3) * 0.05, late = this.roll * (r + 1) * 0.05;
      let big = B.wing ? 1.05 + 0.25 * (1 - Math.abs(r / Math.max(1, half - 1) - 0.45)) : 0.9;
      if (B.wheel) { big = this.wheel(i, n, e, fast, this.at[i]); m.setMatrixAt(i, M4.compose(this.at[i], Q.copy(this.disc).multiply(Q2), S.setScalar(Math.max(1e-4, this.size[i] = big * e)))); continue; }
      if (B.wing) { // đôi cánh: gốc cánh sau vai, mũi kiếm toả ra ngoài và ngả về sau
        const k = r / Math.max(1, half - 1), an = mix(0.34, 1.50, k) + Math.sin(t * 1.25 - r * 0.35) * 0.05 * (1 - fast * 0.6) + fast * 0.10, rad = mix(0.95, 1.16, 1 - Math.abs(k - 0.45) * 1.6); W.set(s * Math.sin(an) * rad, 1.15 + Math.cos(an) * rad, -0.75 - k * 0.28 - fast * 0.25 - Math.abs(late)); T.set(s * Math.sin(an), Math.cos(an), -0.42 - fast * 0.5).normalize(); Q2.setFromUnitVectors(Z, T); Q.setFromAxisAngle(Z, s * 0.5); Q2.multiply(Q);
      } else { const q = r * Math.min(1, 3.1 / Math.max(1, half - 1)); /* đông quá bốn thanh một bên thì xếp khít lại, kẻo thanh ngoài cùng ra sát máy quay */ W.set(s * (0.72 + q * 0.44), 0.10 + q * 0.17 + sway, -0.35 - q * 0.62 - fast * 0.2); W.x += late * 1.4; Q2.setFromAxisAngle(X, -0.05 + sway * 0.4); Q.setFromAxisAngle(Z, s * 0.35 + late); Q2.multiply(Q); }
      W.multiplyScalar(mix(0.25, 1, e)).applyQuaternion(b.quaternion); const a = this.at[i], o = this.off[i]; if (this.spread < 0.08) o.copy(W); else o.lerp(W, damp(Math.max(5, 13 - r * 1.1), dt)); a.copy(o).add(b.position); m.setMatrixAt(i, M4.compose(a, Q.copy(b.quaternion).multiply(Q2), S.setScalar(Math.max(1e-4, this.size[i] = big * e))));
    }
    m.instanceMatrix.needsUpdate = true;
    if (B.bolt && on && this.spread > 0.9 && (this.spark -= dt) < 0) { this.spark = 0.10 + Math.random() * 0.28; const i = Math.floor(Math.random() * (n - 2)), j = i + (B.wheel ? 1 : 2); if (Math.min(this.size[i], this.size[j]) > 0.6) fx.burst.arc(() => this.at[i], () => this.at[j], 0.018, B.bolt, 0.16, 0.16, 0); }
  }
}
