import * as THREE from 'three';
import { later } from '../core/files';
import { uTime } from '../core/shading';
import { U } from '../world/plant';
import type { Character } from './character';
import type { Hue } from '../core/burst';
import { bend } from './hair';
import { handGeometry } from './hand';
import { bitmap } from './regalia';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, sstep } from '../core/noise';

/** Hình thứ hai của nhân vật, vẽ lại đúng thân, áo, tóc đang có bằng chất liệu khác: pháp tướng khổng lồ và bóng ảnh lúc lướt. */
const V = THREE.Vector3;
const VERT = `#include <common>
  #include <skinning_pars_vertex>
  varying vec3 vN, vW, vE;
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    #ifdef USE_INSTANCING
      transformed = (instanceMatrix * vec4(transformed, 1.0)).xyz; objectNormal = mat3(instanceMatrix) * objectNormal;
    #endif
    vec4 w = modelMatrix * vec4(transformed, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * objectNormal; vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
  }`;
type Opt = Partial<THREE.ShaderMaterialParameters>;
export const paint = (u: Record<string, { value: any }>, frag: string, o: Opt) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: VERT, fragmentShader: `varying vec3 vN, vW, vE; ${frag}`, ...o });
/** Mọi mảnh dùng chung một chất liệu; riêng mái tóc (gọi không kèm lưới) phải có bản của nó. */
export const one = (f: () => THREE.ShaderMaterial) => { const a = f(); return (src?: THREE.Mesh) => (src ? a : f()); };
/** `live`: dùng chung khung xương và mặt vải đang chạy; không thì chụp lại từng lần bằng `take`. */
export class Echo {
  group = new THREE.Group(); private skins: THREE.SkinnedMesh[] = []; private cloth: { from: THREE.Mesh; m: THREE.Mesh }[] = []; private sk: THREE.Skeleton | null = null; private hg: THREE.DataTexture | null = null;
  constructor(private hero: Character, make: (src?: THREE.Mesh) => THREE.ShaderMaterial, private live: boolean, order: number) {
    const { skins, cloth, mane } = hero.likeness, I = new THREE.Matrix4(); let sk = skins[0].skeleton;
    if (!live) { sk = new THREE.Skeleton(sk.bones, sk.boneInverses); sk.computeBoneTexture(); sk.update = () => {}; this.sk = sk; }
    const add = (m: THREE.Mesh) => { m.frustumCulled = m.matrixAutoUpdate = false; m.renderOrder = order; this.group.add(m); };
    for (const s of skins) { const m = new THREE.SkinnedMesh(s.geometry, make(s)); m.bindMode = THREE.DetachedBindMode; m.bind(sk, I); add(m); this.skins.push(m); }
    for (const c of cloth) { if (live && c.name === 'dải lụa') continue; /* to gấp hai mươi lần thì dải lụa thành cái sừng */ let g = c.geometry; if (!live) { g = new THREE.BufferGeometry(); g.setIndex(c.geometry.index); for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(c.geometry.getAttribute(k).array.length), 3).setUsage(THREE.DynamicDrawUsage)); } const m = new THREE.Mesh(g, make(c)); add(m); this.cloth.push({ from: c, m }); }
    let H = mane.uniforms; if (!live) { const t = H.uHG.value.image, d = this.hg = new THREE.DataTexture(new Float32Array(t.data.length), t.width, t.height, THREE.RGBAFormat, THREE.FloatType); d.minFilter = d.magFilter = THREE.NearestFilter; H = { ...H, uHG: { value: d }, uHF: { value: new V().copy(H.uHF.value) } }; }
    const h = new THREE.Mesh(mane.mesh.geometry, bend(make(), H)); add(h); this.cloth.push({ from: mane.mesh, m: h }); this.group.matrixAutoUpdate = false;
  }
  /** Chép tư thế và mặt vải của khung này. */
  take() {
    const { skins } = this.hero.likeness; if (this.sk) { (this.sk.boneMatrices as Float32Array).set(skins[0].skeleton.boneMatrices as Float32Array); this.sk.boneTexture!.needsUpdate = true; }
    for (const { from, m } of this.cloth) { m.visible = from.visible; from.updateWorldMatrix(true, false); m.matrix.copy(from.matrixWorld); if (!this.live && m.geometry !== from.geometry) for (const k of ['position', 'normal']) { const a = m.geometry.getAttribute(k) as THREE.BufferAttribute; (a.array as Float32Array).set(from.geometry.getAttribute(k).array as Float32Array); a.needsUpdate = true; } }
    if (this.hg) { (this.hg.image.data as unknown as Float32Array).set(this.hero.likeness.mane.uniforms.uHG.value.image.data); this.hg.needsUpdate = true; }
  }
}

/** Bàn tay mở: ngón chĩa về -Y, lòng bàn tay quay về -X. */
export const openHand = () => { const g = mergeGeometries(handGeometry(1, [0.10, 0.06, 0.08, 0.14]).map(g => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (k !== 'position' && k !== 'normal') o.deleteAttribute(k); return o; }))!; g.computeBoundingBox(); const c = g.boundingBox!.getCenter(new V()), l = g.boundingBox!.max.y - g.boundingBox!.min.y; return g.translate(-c.x, -c.y, -c.z).scale(1 / l, 1 / l, 1 / l); };
/** Vành pháp luân: ảnh vẽ trên nền đen, cộng sáng. */
export const wheel: { value: THREE.Texture } = { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) }; wheel.value.needsUpdate = true;
/** Vành ngoài và vành trong quay ngược nhau, tách ở bán kính này; vành nào hoa văn chạy suốt từ tâm ra thì để 2: quay liền khối. */
const split = { value: 0.66 };
const wheels = new Map<string, Promise<THREE.Texture>>(); let turnOf = '';
/** Pháp luân theo cảnh giới: từ Luyện Hư mỗi bậc một vành riêng. */
export function setWheel(rank: number) { const n = rank > 4 ? `phapluan${Math.min(9, rank)}.avif` : 'phapluan.avif'; if (n === turnOf) return; turnOf = n; if (!wheels.has(n)) wheels.set(n, later(() => bitmap(n))); wheels.get(n)!.then(t => { if (turnOf === n) { wheel.value = t; split.value = rank > 5 ? 2 : 0.66; } }).catch(e => console.warn(e)); }
setWheel(0);
export const wheelMat = (u: Record<string, { value: any }>, dim = 1) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uWheel: wheel, uSplit: split, uTime, ...u }, vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vU; uniform sampler2D uWheel; uniform float uTime, uA, uSplit; uniform vec3 uC; vec3 at(float a){ float c = cos(a), s = sin(a); return sRGBTransferEOTF(texture2D(uWheel, mat2(c, -s, s, c) * vU * 0.5 + 0.5)).rgb; }
    void main(){ float r = length(vU); if (r > 1.0 || uA < 0.004) discard; vec3 t = r > uSplit ? at(uTime * 0.16) : at(-uTime * 0.10); float l = dot(t, vec3(0.35, 0.5, 0.15)), sweep = pow(0.5 + 0.5 * sin(atan(vU.y, vU.x) * 3.0 + uTime * 1.4), 6.0), s = smoothstep(0.16, 0.42, r) * smoothstep(1.0, 0.95, r) * smoothstep(0.0, 0.2, min(1.0, uA * 3.0) * 1.2 - r) * uA; // nở từ tâm ra; phần vàng che bớt nền phía sau nên trước trời sáng vẫn ra màu vàng
      gl_FragColor = vec4((mix(uC * l, t, 0.5) * (1.0 + 0.7 * sweep) + uC * 0.04 * smoothstep(1.0, 0.3, r)) * s * ${dim.toFixed(2)}, min(1.0, l * 2.6) * 0.85 * min(1.0, s * 1.4)); }` });

/** `size`: cao gấp mấy người thật; `reach`: đứng sau mục tiêu bao xa, tính theo `size`; `sink`: chìm xuống mây tới đâu; `hands`: mỗi vành mấy bàn tay. */
export const TITAN = { size: 23, reach: 0.60, sink: 0.80, hands: [15, 19] };
/** Pháp tướng thiên địa: chính người chơi hoá lớn bằng ánh vàng, hiện lên sau mục tiêu, làm đúng động tác đang làm; sau lưng xoè hai vành bàn tay và một pháp luân. */
export class Titan {
  group = new THREE.Group(); private echo: Echo; private u: Record<string, { value: any }>; private at = new V(); private turn = 0; private show = 0; private on = false; private fan: THREE.InstancedMesh; private disc: THREE.Mesh; private wu = { uA: { value: 0 }, uC: { value: new THREE.Color(1.9, 1.25, 0.5) } }; private size = TITAN.size;
  constructor(private hero: Character) {
    this.u = { uTime, uA: { value: 0 }, uBase: { value: 0 }, uK: { value: 1 }, uNoise: U.uNoise, uC: { value: new THREE.Color(1.75, 1.08, 0.36) }, uVoid: { value: 0 } };
    const frag = `uniform float uTime, uA, uBase, uK, uVoid; uniform vec3 uC; uniform sampler2D uNoise;
      float n(vec2 p){ return texture2D(uNoise, p).b * 0.62 + texture2D(uNoise, p * 2.7 + 0.37).b * 0.38; }
      void main(){ vec3 N = normalize(vN), E = normalize(vE); if (dot(N, E) < 0.0) N = -N; float h = (vW.y - uBase) / uK, a = n(vec2(vW.x + vW.z, vW.y) * 0.022 + vec2(0.0, -uTime * 0.05)), b = n(vec2(vW.x - vW.z, vW.y * 1.3) * 0.035 + uTime * 0.03), vein = smoothstep(0.035, 0.0, abs(a - b));
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), low = smoothstep(${(TITAN.sink + 0.02).toFixed(2)}, ${(TITAN.sink + 0.34).toFixed(2)}, h + (a - 0.45) * 0.5), up = uA * 2.75 - h + (a - 0.45) * 0.7; if (low * min(1.0, uA * 3.0) <= j * 0.98 || up < 0.0) discard;
        float f = 1.0 - dot(N, E), l = 0.5 + 0.5 * dot(N, normalize(vec3(0.35, 0.8, 0.45))); vec3 c = mix(uC * vec3(0.15, 0.105, 0.055), uC * vec3(0.62, 0.60, 0.50), l * l) + uC * pow(f, 2.6) * 0.95 + uC * vein * 0.55 + uC * 2.2 * smoothstep(0.16, 0.0, up);
        if (uVoid > 0.5) { // thân là trời sao: tinh vân tím lam trôi chậm, sao lấp lánh, viền bạc
          vec2 q = vec2(vW.x + vW.z * 0.6, vW.y) / uK; float m = n(q * 0.30 + uTime * 0.004), w = n(q.yx * 0.52 - uTime * 0.006), s = 0.0; vec3 sky = mix(vec3(0.008, 0.007, 0.040), vec3(0.055, 0.040, 0.26), l * l) + vec3(0.34, 0.07, 0.52) * smoothstep(0.46, 0.78, m) * 0.42 + vec3(0.05, 0.22, 0.70) * smoothstep(0.46, 0.8, w) * 0.5;
          for (int i = 0; i < 2; i++) { vec2 g = q * (i == 0 ? 46.0 : 88.0), id = floor(g), r = fract(sin(vec2(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)))) * 43758.5453); float d = length(fract(g) - 0.2 - 0.6 * r); s += step(0.72, r.x) * smoothstep(0.16, 0.0, d) * (0.55 + 0.45 * sin(uTime * (2.0 + 4.0 * r.y) + r.x * 40.0)); }
          c = sky + vec3(1.3, 1.4, 1.9) * s * 1.6 + uC * (pow(f, 3.0) * 1.15 + vein * 0.30 + 2.2 * smoothstep(0.16, 0.0, up)) + vec3(0.55, 0.60, 0.95) * pow(l, 9.0) * 0.35; }
        gl_FragColor = vec4(c, 0.96); }`;
    const o = { transparent: true }; this.echo = new Echo(hero, one(() => paint(this.u, frag, o)), true, 5); this.group.add(this.echo.group); this.group.matrixAutoUpdate = false; this.group.visible = false;
    const M = new THREE.Matrix4(), q = new V(), n = TITAN.hands[0] + TITAN.hands[1]; this.fan = new THREE.InstancedMesh(openHand(), paint(this.u, frag, o), n); let i = 0; // hai vành tay xoè sau lưng, lòng tay hướng ra trước
    TITAN.hands.forEach((k, r) => { for (let j = 0; j < k; j++) { const a = ((j + 0.5) / k * 2 - 1) * (r ? 2.05 : 1.85), R = r ? 1.02 : 0.70, y = new V(-Math.sin(a), -Math.cos(a), 0), x = new V(0, 0, -1), s = r ? 0.40 : 0.32; M.makeBasis(x.clone().multiplyScalar(s), y.clone().multiplyScalar(s), new V().crossVectors(x, y).multiplyScalar(s)); M.setPosition(q.set(Math.sin(a) * R, 1.30 + Math.cos(a) * R, r ? -0.42 : -0.30)); this.fan.setMatrixAt(i++, M); } });
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), wheelMat(this.wu, 1.1)); for (const m of [this.fan, this.disc]) { m.frustumCulled = m.matrixAutoUpdate = false; m.renderOrder = 4; this.group.add(m); }
  }
  /** Hiện lên ở sau `goal`, quay mặt về phía `from`; `floor`: mặt đất ở đó. */
  rise(goal: THREE.Vector3, from: THREE.Vector3, floor: number, size = TITAN.size, back = TITAN.reach, hue: Hue = [1.75, 1.08, 0.36], stars = false) { this.on = true; this.show = 0; this.size = size; this.u.uC.value.setRGB(...hue); this.u.uVoid.value = stars ? 1 : 0; this.wu.uC.value.setRGB(hue[0] * 1.1, hue[1] * 1.15, hue[2] * 1.3); this.place(goal, from, floor, back); }
  place(goal: THREE.Vector3, from: THREE.Vector3, floor: number, back = TITAN.reach) { const d = new V().subVectors(goal, from).setY(0); if (d.lengthSq() < 1) d.set(Math.sin(this.turn), 0, Math.cos(this.turn)); d.normalize(); this.turn = Math.atan2(d.x, d.z); this.at.copy(goal).addScaledVector(d, back * this.size).setY(Math.max(floor, goal.y - 16) - TITAN.sink * this.size); }
  /** Chỗ mái đầu của pháp tướng. */ get crown() { return this.show > 0.01 ? this.hero.skull.localToWorld(new V(0, 0.11, 0)).applyMatrix4(this.group.matrix) : new V(this.at.x, this.at.y + this.size * 1.62, this.at.z); }
  fade() { this.on = false; }
  /** Dời theo điểm đánh, khi người ra chiêu đang bay. */
  move(d: THREE.Vector3) { this.at.add(d); }
  get live() { return this.group.visible; }
  /** `yaw`: hướng mặt của người thật; pháp tướng quay ngược lại, nhìn về phía người. */
  update(dt: number, pos: THREE.Vector3, yaw: number) {
    this.show = this.on ? Math.min(1, this.show + dt / 0.85) : Math.max(0, this.show - dt / 1.1); this.group.visible = this.show > 0.005; if (!this.group.visible) return; this.echo.take(); const k = this.size;
    this.group.matrix.makeTranslation(this.at.x, this.at.y, this.at.z).multiply(new THREE.Matrix4().makeRotationY(this.turn + Math.PI - yaw)).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-pos.x, -pos.y, -pos.z)); this.group.matrixWorldNeedsUpdate = true;
    this.u.uA.value = this.show; this.u.uBase.value = this.at.y; this.u.uK.value = k; const own = new THREE.Matrix4().makeTranslation(pos.x, pos.y, pos.z).multiply(new THREE.Matrix4().makeRotationY(yaw)); this.fan.matrix.copy(own); this.disc.matrix.copy(own).multiply(new THREE.Matrix4().makeTranslation(0, 1.62, -0.55)); this.wu.uA.value = sstep(0.45, 1, this.show) * 0.8;
  }
}

/** Bóng ảnh để lại khi lướt: hình người chơi đóng băng tại chỗ, nhạt dần. */
const GHOSTS = 4;
export class Ghosts {
  group = new THREE.Group(); private all: { e: Echo; u: Record<string, { value: any }>; t: number }[] = []; private last = new V(1e9, 0, 0); private next = 0;
  constructor(hero: Character) {
    for (let i = 0; i < GHOSTS; i++) { const u = { uA: { value: 0 }, uC: { value: new THREE.Color(1, 1, 1) } }; const e = new Echo(hero, one(() => paint(u, 'uniform float uA; uniform vec3 uC; void main(){ vec3 N = normalize(vN), E = normalize(vE); float f = 1.0 - abs(dot(N, E)); gl_FragColor = vec4(uC * (0.035 + pow(f, 2.0) * 0.55) * uA * smoothstep(1.0, 3.5, length(vE)), 1.0); }', { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), false, 6); e.group.visible = false; this.group.add(e.group); this.all.push({ e, u, t: 1 }); }
  }
  /** `on`: đang lướt; cứ cách `gap` mét để lại một bóng. */
  update(dt: number, on: boolean, pos: THREE.Vector3, c: Hue, gap: number) {
    if (!on) this.last.set(1e9, 0, 0); else if (this.last.distanceTo(pos) > gap) { this.last.copy(pos); const g = this.all[this.next = (this.next + 1) % GHOSTS]; g.e.take(); g.t = 0; g.u.uC.value.setRGB(...c); g.e.group.visible = true; }
    for (const g of this.all) if (g.t < 1) { g.t += dt / 0.55; g.u.uA.value = clamp(1 - g.t, 0, 1) ** 1.3; if (g.t >= 1) g.e.group.visible = false; }
  }
}
