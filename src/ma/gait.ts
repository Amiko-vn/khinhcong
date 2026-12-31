import * as THREE from 'three';
import { Steps } from '../life/steps';

const V = THREE.Vector3;
interface Foot { /** Đang nhấc được mấy phần; âm là đang giẫm. */ s: number; /** Mắt cá so với gốc người, theo thân người. */ at: THREE.Vector3; turn: number; pitch: number; off: THREE.Vector3; hang: boolean }
export interface Stand { pos: THREE.Vector3; yaw: number; vel: THREE.Vector3; /** To gấp mấy người thường. */ g: number; /** Chỗ mỗi chân muốn đứng: x, z, xoay. */ home: [number, number, number][]; /** Mắt cá lúc chân buông khỏi đất. */ air: THREE.Vector3[]; /** Chân không bám đất: đang bay hay lao đi. */ ride: boolean; rush: boolean; floor(x: number, z: number): number; land?(p: THREE.Vector3, k: number): void }

/** Hai chân của phe ác. Ở dưới đất thì đi đúng bộ bước của người (`life/steps`): gót chạm trước, thân lăn qua chân trụ, mũi chân đẩy đất; đang bay hay lao đi thì chân buông theo dáng. Người khổng lồ bước chậm hơn cho nặng. */
export class Gait {
  readonly steps: Steps; feet: Foot[] = [0, 1].map(() => ({ s: -1, at: new V(), turn: 0, pitch: 0, off: new V(), hang: true })); private born = true; private flat = [0, 0, 0, 0, 0, 0]; private v = new V();
  constructor(private ankle: number) { this.steps = new Steps(ankle, 0.17); }
  carry(d: THREE.Vector3) { this.steps.carry(d); }
  /** Chân trái ở trước chân phải bao nhiêu mét: tay vung ngược lại theo số này. */
  get stride() { return this.feet[0].hang ? this.feet[0].at.z - this.feet[1].at.z : this.steps.stride; }
  get stepping() { return this.steps.stepping; }
  update(dt: number, S: Stand) {
    const c = Math.cos(S.yaw), s = Math.sin(S.yaw), g = S.g, slow = Math.sqrt(g);
    if (this.born) { this.born = false; for (const f of this.feet) { f.hang = S.ride; f.off.set(0, 0, 0); } }
    this.feet.forEach((f, i) => {
      if (f.hang !== S.ride) { f.hang = S.ride; if (S.ride) f.off.subVectors(f.at, S.air[i]); else { const p = f.at; this.steps.touch(i, S.pos.x + (p.x * c + p.z * s) * g, S.pos.y + (p.y - this.ankle) * g, S.pos.z + (-p.x * s + p.z * c) * g); this.steps.feet[i].yaw = S.yaw + f.turn; this.steps.feet[i].pitch = f.pitch * 0.4; } }
      if (f.hang) { f.off.multiplyScalar(Math.exp(-13 * dt)); f.at.copy(S.air[i]).add(f.off); f.turn += (0 - f.turn) * (1 - Math.exp(-9 * dt)); f.pitch += (0.55 - f.pitch) * (1 - Math.exp(-8 * dt)); f.s = -1; }
    });
    if (S.ride) return;
    S.home.forEach((h, i) => h.forEach((x, k) => (this.flat[i * 3 + k] = x)));
    this.steps.update(dt / slow, { pos: S.pos, yaw: S.yaw, vel: this.v.copy(S.vel).multiplyScalar(slow), g, home: this.flat, floor: S.floor, dash: S.rush, land: (p, k) => S.land?.(p, k * g) });
    this.feet.forEach((f, i) => { const o = this.steps.feet[i], p = o.at; f.at.set((p.x * c - p.z * s) / g, p.y / g, (p.x * s + p.z * c) / g); f.s = o.s; f.pitch = o.pitch; f.turn = Math.atan2(Math.sin(o.yaw - S.yaw), Math.cos(o.yaw - S.yaw)); });
  }
}
