import * as THREE from 'three';
import { haloTex } from '../world/orbs';
import { uTime } from '../core/shading';
import type { World } from '../world/world';
import type { Effects } from '../core/fx';
import { seaAt } from '../world/wild/regions';

const V = THREE.Vector3;
export type ShotKind = 'lua' | 'thuy' | 'ma' | 'ho' | 'huyet' | 'quy' | 'han' | 'am' | 'luan' | 'doc' | 'bao' | 'sao';
/** Người vẽ đạn bằng tranh thay cho hạt sáng: đầu lâu máu, oan hồn, giáo băng. */
export interface Painter { paints(kind: string): boolean; bolt(kind: string, p: THREE.Vector3, d: THREE.Vector3, size: number, a: number): void }
/** `r`: chạm trong tầm này là trúng; `turn`: bám theo người, radian mỗi giây; `size`: cỡ hạt sáng. */
const KIND: Record<ShotKind, { r: number; turn: number; life: number; size: number; core: [number, number, number]; rim: [number, number, number]; long: number }> = {
  lua: { r: 1.0, turn: 0.15, life: 2.6, size: 0.24, core: [3.4, 2.2, 0.9], rim: [2.2, 0.5, 0.08], long: 3.2 },
  thuy: { r: 1.5, turn: 0.85, life: 5.5, size: 0.62, core: [1.6, 2.4, 2.8], rim: [0.15, 0.9, 1.5], long: 1 },
  ma: { r: 1.1, turn: 0.75, life: 3.4, size: 0.34, core: [1.6, 3.0, 3.2], rim: [0.10, 1.15, 1.50], long: 2.2 }, ho: { r: 1.0, turn: 0.95, life: 3.2, size: 0.26, core: [3.4, 2.1, 1.2], rim: [2.2, 0.46, 0.22], long: 2.0 },
  doc: { r: 1.0, turn: 0.25, life: 2.6, size: 0.30, core: [1.9, 3.0, 1.5], rim: [0.22, 1.35, 0.55], long: 2.1 }, // nọc U Minh Mãng
  bao: { r: 1.0, turn: 1.25, life: 4.2, size: 0.26, core: [2.6, 3.0, 1.5], rim: [0.75, 1.5, 0.40], long: 1.15 }, sao: { r: 1.1, turn: 0.7, life: 3.4, size: 0.24, core: [2.4, 3.1, 3.4], rim: [0.35, 1.45, 2.0], long: 3.0 }, // bào tử linh chi của Huyền Quy, sao trời rụng từ lưng Côn
  // đạn của phe ác: huyết đan, quỷ hoả (bám theo người), băng nhận, ám khí
  huyet: { r: 1.1, turn: 0.35, life: 3.2, size: 0.34, core: [3.0, 0.9, 0.7], rim: [2.0, 0.08, 0.06], long: 1.5 }, quy: { r: 1.1, turn: 1.5, life: 6.5, size: 0.42, core: [1.4, 2.8, 2.0], rim: [0.08, 1.35, 0.70], long: 1.2 },
  han: { r: 0.9, turn: 0.1, life: 2.4, size: 0.20, core: [2.4, 2.9, 3.3], rim: [0.25, 1.0, 2.2], long: 6 }, am: { r: 0.9, turn: 0.2, life: 2.4, size: 0.18, core: [2.2, 1.5, 3.0], rim: [0.75, 0.18, 1.9], long: 5 }, luan: { r: 1.3, turn: 1.15, life: 4.2, size: 0.5, core: [2.4, 2.9, 3.3], rim: [0.25, 1.0, 2.2], long: 1 },
};
interface Shot { g: THREE.Group; m: THREE.Mesh; h: THREE.Sprite; u: Record<string, { value: THREE.Color | number }>; on: boolean; kind: ShotKind; v: THREE.Vector3; t: number; dmg: number; drip: number }

/** Lông lửa của Xích Vũ Điêu, thuỷ châu của Bích Thuỷ Giao, quỷ hoả của U Minh Hổ, hồ hoả của Cửu Vĩ Yêu Hồ. Chưởng phong quét trúng thì vỡ. */
export class Shots {
  private all: Shot[] = []; art: Painter | null = null;
  constructor(scene: THREE.Scene, private world: World, private fx: Effects) {
    const ball = new THREE.SphereGeometry(1, 24, 18), halo = haloTex();
    for (let i = 0; i < 40; i++) {
      const u = { uTime, uCore: { value: new THREE.Color() }, uRim: { value: new THREE.Color() } }, g = new THREE.Group();
      const m = new THREE.Mesh(ball, new THREE.ShaderMaterial({ transparent: true, uniforms: u, vertexShader: 'varying vec3 vN, vP, vL; void main(){ vL = position; vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.0); vP = m.xyz; gl_Position = projectionMatrix * m; }',
        fragmentShader: 'varying vec3 vN, vP, vL; uniform float uTime; uniform vec3 uCore, uRim; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vP))), w = sin(vL.x * 5.0 + uTime * 7.0 + sin(vL.y * 6.0 - uTime * 5.0)) * 0.5 + 0.5; vec3 c = mix(uCore, uRim, smoothstep(0.05, 0.75, f + w * 0.25)); gl_FragColor = vec4(c * (0.75 + 0.5 * w), 1.0 - smoothstep(0.75, 1.0, f) * 0.7); }' }));
      const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.renderOrder = 6; h.renderOrder = 5; g.add(m, h); g.visible = false; scene.add(g);
      this.all.push({ g, m, h, u: u as never, on: false, kind: 'lua', v: new V(), t: 0, dmg: 0, drip: 0 });
    }
  }
  fire(kind: ShotKind, p: THREE.Vector3, v: THREE.Vector3, dmg: number) {
    const s = this.all.find(q => !q.on); if (!s) return; const k = KIND[kind]; s.on = true; s.kind = kind; s.t = 0; s.dmg = dmg; s.drip = 0; s.v.copy(v); s.g.position.copy(p); s.g.visible = true;
    (s.u.uCore.value as THREE.Color).setRGB(...k.core); (s.u.uRim.value as THREE.Color).setRGB(...k.rim); s.h.material.color.setRGB(...k.rim).multiplyScalar(kind === 'quy' ? 0.3 : 0.55); s.h.scale.setScalar(k.size * 9); const p2 = !!this.art?.paints(kind); s.m.visible = !p2; if (p2) s.h.material.color.multiplyScalar(0.45);
  }
  private burst(s: Shot) { s.on = false; s.g.visible = false; const p = s.g.position, k = KIND[s.kind]; for (let i = 0; i < 12; i++) this.fx.mote(p, new V(Math.random() - 0.5, Math.random() - 0.4, Math.random() - 0.5).multiplyScalar(11), k.size * 0.55, 0.5, k.rim.map(x => x * 1.3)); this.fx.ring(p.clone(), 1.6 + k.size * 2); }
  clear() { for (const s of this.all) if (s.on) { s.on = false; s.g.visible = false; } }
  /** Chưởng quét qua chỗ `p`, bán kính `r`: đạn trong đó vỡ hết. */
  sweep(p: THREE.Vector3, r: number) { let n = 0; for (const s of this.all) if (s.on && s.g.position.distanceTo(p) < r + KIND[s.kind].size + 0.5) { this.burst(s); n++; } return n; }
  /** Vẽ đạn bằng tranh; gọi mỗi khung hình. */
  draw() { if (this.art) for (const s of this.all) if (s.on && !s.m.visible) { const L = KIND[s.kind].life; this.art.bolt(s.kind, s.g.position, s.v, Math.min(1, 0.35 + s.t * 5), Math.min(1, s.t * 9) * Math.min(1, Math.max(0, (L - s.t) / 0.3))); } }
  /** Dời mọi viên khi đi vòng quanh thế giới. */
  carry(d: THREE.Vector3) { for (const s of this.all) if (s.on) s.g.position.add(d); }
  /** `at`: ngực người chơi; `hit`: gọi khi trúng, trả về true nếu trúng thật (không né được). */
  step(dt: number, at: THREE.Vector3, hit: (dmg: number, from: THREE.Vector3) => boolean) {
    const d = new V();
    for (const s of this.all) if (s.on) {
      const k = KIND[s.kind], sp = s.v.length(); s.t += dt; d.subVectors(at, s.g.position); const l = d.length();
      if (s.t < k.life * 0.7 && l > 3) { d.divideScalar(l); const a = s.v.angleTo(d); if (a > 1e-3 && a < 1.9) s.v.divideScalar(sp).lerp(d, Math.min(1, (k.turn * dt) / a)).normalize().multiplyScalar(sp); }
      const wall = this.world.raycast(s.g.position, d.copy(s.v).normalize(), sp * dt + 0.2); s.g.position.addScaledVector(s.v, dt);
      s.g.quaternion.setFromUnitVectors(new V(0, 0, 1), d); const z = Math.min(1, s.t * 6) * (s.t > k.life - 0.3 ? Math.max(0, (k.life - s.t) / 0.3) : 1); s.m.scale.set(k.size * z, k.size * z, k.size * k.long * z);
      if ((s.drip -= dt) < 0) { s.drip = 0.035; this.fx.mote(s.g.position, new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.6).addScaledVector(s.v, 0.12), k.size * 0.5, 0.45, k.rim); }
      if (s.g.position.distanceTo(at) < k.r) { if (hit(s.dmg, s.g.position)) this.burst(s); } else if (wall || s.g.position.y < seaAt(s.g.position.x, s.g.position.z) + 0.2 || s.t > k.life) this.burst(s);
    }
  }
}
