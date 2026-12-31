import * as THREE from 'three';
import { later } from '../core/files';
import { uTime } from '../core/shading';
import { bitmap } from '../player/regalia';
import type { Effects } from '../core/fx';
import type { Hue } from '../core/burst';
import { clamp, damp, sstep } from '../core/noise';

const V = THREE.Vector3;
/** Hư Không Thôn Thiên. `high`: hố đen treo cao hơn mục tiêu bao nhiêu; `size`: bán kính cả đĩa khí; `suck`: nuốt mấy giây rồi mới sụp; `pull`: hút trong bán kính này; `boom`: nổ trong bán kính này; `ticks`: nghiến mấy nhát. */
export const HOLE = { high: 10, size: 21, suck: 2.3, pull: 46, boom: 24, ticks: 9 };
export const VOID: Hue = [0.85, 0.62, 2.30];
/** Hố đen: quầng sáng uốn quanh lòng đen (luôn quay về phía người xem) và đĩa khí xoáy nằm nghiêng. */
export class Hole {
  group = new THREE.Group(); at = new V(); state: 'off' | 'grow' | 'suck' | 'fall' = 'off'; t = 0; /** To hơn cỡ thường mấy lần. */ grow = 1; private k = 0; private halo: THREE.Mesh; private disc: THREE.Mesh; private front: THREE.Mesh; private u: Record<string, { value: any }>; private next = 0; private debt = 0;
  constructor(private fx: Effects) {
    const u = this.u = { uTime, uK: { value: 0 }, uHot: { value: 0 }, uBack: { value: 0 }, uMid: { value: 1 }, uMap: { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) as THREE.Texture } }; u.uMap.value.needsUpdate = true; later(() => bitmap('hacdong.avif')).then(t => { u.uMap.value = t; }).catch(e => console.warn(e));
    const mat = (frag: string, side: THREE.Side = THREE.DoubleSide) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u, vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = uv * 2.0 - 1.0; vec4 v = modelViewMatrix * vec4(position, 1.0); vD = -v.z; gl_Position = projectionMatrix * v; }', fragmentShader: `varying vec2 vU; varying float vD; uniform sampler2D uMap; uniform float uTime, uK, uHot, uMid, uBack; vec3 pic(vec2 q){ return sRGBTransferEOTF(texture2D(uMap, q * 0.5 + 0.5)).rgb; } mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); } ${frag}` });
    // đĩa khí: vòng trong quay nhanh hơn vòng ngoài, hai lớp xoáy lệch pha đắp lên nhau để không bao giờ xoắn nát
    const DISC = (front: boolean) => `void main(){ ${front ? 'if (vD > uMid || uBack > 0.5) discard; ' : 'if (uBack > 0.5 && vD < uMid) discard; '}float r = length(vU); if (r > 1.0 || uK < 0.01) discard; float w = 0.55 / (0.12 + r * r), p = fract(uTime * 0.16), q = fract(p + 0.5); vec3 a = pic(rot(-w * p * 2.2) * vU), b = pic(rot(-w * q * 2.2 + 2.1) * vU), c = mix(a, b, abs(p * 2.0 - 1.0)); float hole = smoothstep(0.17, 0.25, r), out_ = smoothstep(1.0, 0.72, r) * smoothstep(0.6, 4.0, vD), l = dot(c, vec3(0.3, 0.4, 0.3)); c *= vec3(1.25, 1.05, 1.75) * (1.5 + uHot * 1.6 + 1.2 * exp(-(r - 0.2) * 7.0)); gl_FragColor = vec4(c * hole * out_, min(1.0, l * 2.6) * hole * out_ * 0.85); }`;
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat(DISC(false))); this.front = new THREE.Mesh(this.disc.geometry, mat(DISC(true))); this.front.renderOrder = 11; // nửa đĩa gần người xem vắt ngang qua lòng đen
    // lòng đen che hết phía sau, viền photon trắng, và ảnh của nửa đĩa phía sau bị bẻ cong vòng lên trên
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat(`void main(){ float r = length(vU); if (r > 1.0 || uK < 0.01) discard; float core = smoothstep(0.415, 0.40, r), ph = exp(-pow((r - 0.425) * 46.0, 2.0)), a = atan(vU.y, vU.x), ed = exp(-max(0.0, r - 0.43) * 7.5) * smoothstep(0.40, 0.44, r); vec3 t = pic(rot(uTime * 0.5) * normalize(vU) * (0.24 + (r - 0.42) * 0.9)); vec3 c = vec3(1.25, 1.15, 1.7) * ph * (1.0 + uHot) + t * ed * 2.6 + vec3(0.20, 0.11, 0.62) * ed * (0.6 + 0.4 * sin(a * 9.0 - uTime * 6.0 + r * 30.0)); c *= smoothstep(1.0, 0.7, r); float al = max(core, min(0.9, ed * 0.8 + ph)); gl_FragColor = vec4(c * (1.0 - core), al * smoothstep(1.0, 0.8, r)) * smoothstep(0.6, 4.0, vD); }`));
    this.halo.renderOrder = 10; this.disc.renderOrder = 9; for (const m of [this.halo, this.disc, this.front]) { m.frustumCulled = false; this.group.add(m); } this.group.visible = false;
  }
  /** Chỉ vẽ phần phía sau: dùng làm vầng sáng sau đầu người khác. */ set behind(v: boolean) { this.u.uBack.value = v ? 1 : 0; }
  get busy() { return this.state !== 'off'; }
  open(p: THREE.Vector3) { this.state = 'grow'; this.t = 0; this.k = 0; this.next = 0; this.at.copy(p).setY(p.y + HOLE.high); }
  release() { if (this.state === 'grow') { this.state = 'suck'; this.t = 0; } }
  stop() { if (this.state === 'grow') { this.state = 'fall'; this.t = 0.12; } }
  clear() { this.state = 'off'; this.k = 0; this.group.visible = false; }
  /** Trả về 'tick' mỗi nhát nghiến, 'boom' lúc sụp xuống rồi nổ tung. `goal`: mục tiêu đang ở đâu lúc hố còn đang mở. */
  step(dt: number, goal: THREE.Vector3): 'tick' | 'boom' | null {
    if (this.state === 'off') return null; this.t += dt; let say: 'tick' | 'boom' | null = null;
    if (this.state === 'grow') { this.at.lerp(new V(goal.x, goal.y + HOLE.high, goal.z), damp(6, dt)); this.k = 0.42 * sstep(0, 1.1, this.t); }
    if (this.state === 'suck') { this.k = 0.42 + 0.58 * sstep(0, 0.5, this.t); if (this.next < HOLE.ticks && this.t > 0.25 + this.next * ((HOLE.suck - 0.45) / HOLE.ticks)) { this.next++; say = 'tick'; } if (this.t > HOLE.suck) { this.state = 'fall'; this.t = 0; } }
    if (this.state === 'fall') { const was = this.t - dt; this.k *= 1 - damp(26, dt); if (was < 0.1 && this.t >= 0.1) say = 'boom'; if (this.t > 0.3) this.clear(); }
    return say;
  }
  /** Đất đá, đốm sáng bị cuốn xoáy vào. `cam`: chỗ máy quay. */
  update(dt: number, cam: THREE.Vector3, ahead: THREE.Vector3, ground: number) {
    this.group.visible = this.k > 0.01 && this.busy; if (!this.group.visible) return; const s = HOLE.size * this.grow * this.k * (1 + 0.012 * Math.sin(uTime.value * 31)); this.u.uK.value = this.k; this.u.uHot.value = this.state === 'fall' ? 1.5 : this.state === 'suck' ? 0.35 + 0.65 * sstep(HOLE.suck - 0.6, HOLE.suck, this.t) : 0; this.group.position.copy(this.at); this.halo.lookAt(cam); this.halo.scale.setScalar(s * 0.52); this.disc.rotation.set(-Math.PI / 2 + 0.30, 0.16 * Math.sin(uTime.value * 0.4), 0); this.disc.scale.setScalar(s); this.front.rotation.copy(this.disc.rotation); this.front.scale.copy(this.disc.scale); this.u.uMid.value = this.at.clone().sub(cam).dot(ahead);
    this.debt += dt * (this.state === 'suck' ? 130 : 45); while (this.debt > 1) { this.debt--; const a = Math.random() * 6.283, r = s * (0.8 + Math.random() * 1.1), low = Math.random() < 0.45, p = new V(this.at.x + Math.cos(a) * r, low ? ground + 0.2 : this.at.y + (Math.random() - 0.5) * s * 0.8, this.at.z + Math.sin(a) * r), v = this.at.clone().sub(p).multiplyScalar(1.5).add(new V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(r * 1.1)); if (low && Math.random() < 0.3) this.fx.puff(p, 2, { v: 2, up: 9, size: 1.1, a: 0.25, life: 0.9, dir: v.clone().multiplyScalar(0.6) }); else this.fx.mote(p, v, 0.13 + Math.random() * 0.16, 0.62, Math.random() < 0.3 ? [1.8, 1.8, 2.3] : VOID); }
  }
}
export const near = (d: number) => clamp(1 - d / HOLE.pull, 0, 1);
