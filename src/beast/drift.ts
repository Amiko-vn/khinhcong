import * as THREE from 'three';
import { clamp, damp, mix, sstep } from '../core/noise';
import type { World } from '../world/world';
import { Kun, type ConArt } from './con';
import { Dragon, GIAO_FORM, type DragonArt } from './dragon';
import type { Glow } from './skin';

const V = THREE.Vector3;
/** Tâm trạng đưa xuống gương mặt và thân: nhìn đâu, đang vui cỡ nào, đang cất tiếng cỡ nào. */
export interface Feel { look: THREE.Vector3 | null; joy: number; roar: number }
/** Thân của một linh thú bơi giữa trời: rồng, côn. Đầu đi tới đâu thân trườn theo tới đó. */
export interface Drifter {
  group: THREE.Group; glow: Glow; /** Dài mấy mét. */ readonly size: number; /** Lộn vòng quanh trục thân, radian. */ twist: number;
  /** Đặt cả thân nằm thẳng sau đầu theo hướng `d`. */ place(p: THREE.Vector3, d: THREE.Vector3): void; /** `spd`: mét mỗi giây. */ pose(dt: number, p: THREE.Vector3, d: THREE.Vector3, spd: number, f: Feel): void;
  mouth(): THREE.Vector3; /** Một điểm giữa thân, 0 ở đầu, 1 ở chót đuôi. */ along(k: number): THREE.Vector3; /** Mắt trái, mắt phải, mắt đang cháy cỡ nào, mắt rộng mấy mét. */ eyes(a: THREE.Vector3, b: THREE.Vector3): [number, number];
}

/** Thanh Long: thân thật của loài rồng trong game, còn trẻ nên nhỏ hơn. Đường đi của thân tính ở cỡ gốc rồi thu lại `k` lần. */
export class Drake implements Drifter {
  readonly body: Dragon; readonly group: THREE.Group; readonly glow: Glow; readonly size: number; twist = 0;
  constructor(art: DragonArt, /** Không có đất trời thì thân đi xuyên qua mọi thứ: hư ảnh. */ world: World | null, private k: number) {
    const a = new V(), b = new V(), small = { // đất đá thì ở cỡ thật, thân rồng ở cỡ gốc: đổi qua đổi lại ở đây
      keep: (from: THREE.Vector3, p: THREE.Vector3, r: number, far = r) => { if (!world) return far; a.copy(from).multiplyScalar(k); b.copy(p).multiplyScalar(k); const g = world.keep(a, b, r * k, far * k); p.copy(b).divideScalar(k); return g / k; }, floor: (x: number, y: number, z: number, far: number) => !world ? -Infinity : world.floor(x * k, y * k, z * k, far * k) / k };
    this.body = new Dragon(art, small as unknown as World, { ...GIAO_FORM, tone: 'vec3(0.35, 1.7, 1.5)' }); this.group = this.body.group; this.glow = this.body.glow; this.group.scale.setScalar(k); this.size = GIAO_FORM.len * k;
  }
  place(p: THREE.Vector3, d: THREE.Vector3) { const f = d.clone().normalize(), s = GIAO_FORM.len / (GIAO_FORM.joints - 1); this.body.chain.forEach((c, i) => c.copy(p).divideScalar(this.k).addScaledVector(f, -i * s)); this.body.pose(0.016, f, 6, true); }
  pose(dt: number, p: THREE.Vector3, d: THREE.Vector3, spd: number, f: Feel) { const B = this.body; B.chain[0].copy(p).divideScalar(this.k); B.gaze = f.look; B.joy = f.joy; B.gape = f.roar; B.pose(dt, d, spd / this.k * 0.55); }
  mouth() { return this.body.head.localToWorld(GIAO_FORM.mouth.clone()); }
  along(k: number) { return this.body.at(k).p.multiplyScalar(this.k); }
  eyes(a: THREE.Vector3, b: THREE.Vector3): [number, number] { const F = this.body.face; F.eye(0, this.body.head, a); F.eye(1, this.body.head, b); return [F.fury * (1 - F.shut), F.spec.eyes[0].w * this.k]; }
}

/** Tiểu Côn: con non của Bắc Minh Côn, mắt to, vây dài, bơi trong không khí như bơi dưới nước. */
export class Calf implements Drifter {
  readonly body: Kun; readonly group: THREE.Group; readonly glow: Glow; readonly size: number; twist = 0; private v = 0;
  constructor(art: ConArt, len: number) { this.body = new Kun(art, len); this.group = this.body.group; this.glow = this.body.glow; this.size = len; this.body.sky = 1; this.body.star = 0.8; this.body.starry(0.20, 0.55); }
  place(p: THREE.Vector3, d: THREE.Vector3) { this.body.lay(p, d); }
  pose(dt: number, p: THREE.Vector3, d: THREE.Vector3, spd: number, f: Feel) { const B = this.body; this.v = mix(this.v, spd, damp(3, dt)); B.twist = this.twist; B.look = f.look; B.joy = f.joy; B.roar = f.roar; B.wide = clamp(1 - this.v / 14, 0, 1) * 0.6 + f.joy * 0.4; B.star = 0.8 + 1.6 * sstep(0, 1, this.glow.uRage.value) + 0.5 * f.joy; B.pose(dt, p, d, this.v * 1.6); }
  mouth() { return this.body.at(0, [0, -0.01, 0.49]); }
  along(k: number) { const i = clamp(k, 0, 1) * 12, a = Math.min(11, Math.floor(i)); return new V().lerpVectors(this.body.joints[a], this.body.joints[a + 1], i - a); }
  eyes(a: THREE.Vector3, b: THREE.Vector3): [number, number] { const F = this.body.face, o = this.body.brow; F.eye(0, o, a); F.eye(1, o, b); return [F.fury * (1 - F.shut), F.spec.eyes[0].w * this.size]; }
}
