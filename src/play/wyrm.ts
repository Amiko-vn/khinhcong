import * as THREE from 'three';
import { uTime } from '../core/shading';
import { U } from '../world/plant';
import { Dragon, LONG, type DragonArt } from '../beast/dragon';
import { spectral } from './loong';
import type { World } from '../world/world';
import type { Effects } from '../core/fx';
import type { Hue } from '../core/burst';
import { clamp, damp, mix, sstep } from '../core/noise';

const V = THREE.Vector3;
/** Kim long của Thần Long Hàng Thế. `size`: to gấp mấy giao long lúc quấn quanh người, `grown`: lúc đã lao đi; `coil`: quấn quanh người rộng bao nhiêu; `fly`: tốc độ lao tới; `ring`: lượn quanh mục tiêu rộng cỡ nào, `maul`: cắn xé mấy giây, `bites`: mấy nhát; `high`: vọt lên cao bao nhiêu trước cú bổ cuối. */
export const WYRM = { size: 0.62, grown: 1.25, coil: 3.1, fly: 62, ring: 11, maul: 1.7, bites: 5, high: 26, dive: 92 };

/** Rồng vàng: chui lên từ trận đồ dưới chân, quấn quanh người, lao tới cắn xé mục tiêu rồi bổ từ trên trời xuống. */
export class Wyrm {
  group = new THREE.Group(); state: 'off' | 'coil' | 'fly' | 'maul' | 'climb' | 'dive' | 'fade' = 'off'; head = new V(); private t = 0; private body: Dragon; private vel = new V(); private a = 0; private bit = 0; private last = new V(); private slow = 0; private S = WYRM.size;
  private u = { uTime, uA: { value: 0 }, uRage: { value: 0 }, uNoise: U.uNoise };
  constructor(art: DragonArt, private fx: Effects) {
    this.body = new Dragon(art, { keep: () => 99, floor: () => -1e4 } as unknown as World); this.body.group.scale.setScalar(WYRM.size); spectral(this.body, this.u, { deep: 'vec3(0.13, 0.045, 0.006)', lit: 'vec3(0.50, 0.25, 0.045)', hot: 'vec3(1.25, 0.72, 0.20)', rage: 'vec3(1.9, 0.72, 0.20)' }); this.group.add(this.body.group); this.group.visible = false;
  }
  get busy() { return this.state !== 'off' && this.state !== 'fade'; }
  /** Bắt đầu quấn quanh `at` (chỗ chân đứng). */
  call(at: THREE.Vector3, yaw: number) {
    this.state = 'coil'; this.t = 0; this.a = yaw + 2.2; this.bit = 0; this.u.uA.value = 0; const S = this.S = WYRM.size, step = (LONG.len * S) / LONG.joints; // cả thân xếp sẵn thành lò xo dưới lòng đất rồi trồi lên
    this.body.chain.forEach((c, i) => { const b = this.a - (i * step) / WYRM.coil; c.set(at.x + Math.sin(b) * WYRM.coil, at.y - 1.5 - i * step * 0.22, at.z + Math.cos(b) * WYRM.coil).divideScalar(S); }); this.head.copy(this.body.chain[0]).multiplyScalar(S); this.vel.set(0, 5, 0); this.body.pose(0.016, new V(Math.cos(this.a), 0.3, -Math.sin(this.a)), 10, true);
  }
  release() { if (this.state === 'coil') { this.state = 'fly'; this.t = 0; } }
  stop() { if (this.busy) { this.state = 'fade'; this.t = 0; } }
  /** Trả về 'bite' khi cắn trúng, 'boom' lúc bổ xuống. `flow`: người đang bay thì cả con rồng trôi theo đà bay này, kẻo bị bỏ lại sau lưng. */
  step(dt: number, me: THREE.Vector3, goal: THREE.Vector3, floor: number, flow: THREE.Vector3 | null = null): 'bite' | 'boom' | null {
    if (!this.busy) return null; this.t += dt; let say: 'bite' | 'boom' | null = null; const to = new V(), h = this.head; if (flow) { h.addScaledVector(flow, dt); for (const c of this.body.chain) c.addScaledVector(flow, dt / this.S); }
    if (this.state === 'coil') { // trườn vòng quanh người, vừa quấn vừa lên cao, đầu ngẩng qua vai
      this.a += dt * (5.4 + this.t * 1.5); const R = WYRM.coil * (1 - 0.12 * sstep(0, 1, this.t)), y = mix(-0.4, 3.9, sstep(0, 0.95, this.t)); to.set(me.x + Math.sin(this.a) * R, me.y + y, me.z + Math.cos(this.a) * R); const was = h.clone(); h.lerp(to, damp(22, dt)); this.vel.subVectors(h, was).divideScalar(Math.max(1e-3, dt)).clampLength(0, 40); if (this.t > 2.2) this.stop(); return null;
    }
    if (this.state === 'fly') { to.subVectors(goal, h); const l = to.length(); to.divideScalar(l || 1); to.y += 0.25 * sstep(10, 40, l); this.vel.lerp(to.normalize().multiplyScalar(WYRM.fly), damp(3.2 + this.t * 9, dt)); if (l < WYRM.ring + 1 || this.t > 2.2) { this.state = 'maul'; this.t = 0; this.a = Math.atan2(h.x - goal.x, h.z - goal.z); this.bit = 0; say = 'bite'; } }
    else if (this.state === 'maul') { // lượn quanh, chốc chốc lao vào cắn
      const k = (this.t / WYRM.maul) * WYRM.bites, p = k % 1, r = WYRM.ring * (0.30 + 0.70 * Math.abs(Math.cos(p * Math.PI))); this.a += dt * 6.2; to.set(goal.x + Math.sin(this.a) * r, Math.max(floor + 2, goal.y + Math.sin(this.t * 5.5) * 3.6), goal.z + Math.cos(this.a) * r); this.vel.lerp(to.sub(h).multiplyScalar(9).clampLength(0, 70), damp(16, dt)); if (Math.floor(k + 0.5) > this.bit) { this.bit++; say = 'bite'; } if (this.t > WYRM.maul) { this.state = 'climb'; this.t = 0; }
    } else if (this.state === 'climb') { to.set(goal.x + Math.sin(this.a) * 7, goal.y + WYRM.high, goal.z + Math.cos(this.a) * 7).sub(h); this.vel.lerp(to.setLength(58), damp(9, dt)); if (h.y > goal.y + WYRM.high - 5 || this.t > 0.9) { this.state = 'dive'; this.t = 0; } }
    else { to.subVectors(goal, h); const l = to.length(); this.vel.lerp(to.setLength(WYRM.dive), damp(11, dt)); if (l < 4.5 || h.y < floor + 1.5 || this.t > 0.9) { say = 'boom'; this.state = 'fade'; this.t = 0; } }
    h.addScaledVector(this.vel, dt); return say;
  }
  /** Lớn dần quanh cái đầu, thân giữ nguyên dáng đang uốn. */
  private grow(to: number) { const S = this.S, h = this.head; if (Math.abs(to - S) < 1e-4) return; for (const c of this.body.chain) c.multiplyScalar(S).sub(h).multiplyScalar(to / S).add(h).divideScalar(to); this.S = to; this.body.group.scale.setScalar(to); }
  update(dt: number) {
    if (this.state === 'off') return; const fade = this.state === 'fade'; if (fade) { this.t += dt; this.head.addScaledVector(this.vel, dt * 0.35); if (this.t > 0.9) { this.state = 'off'; this.group.visible = false; return; } } this.group.visible = true;
    this.u.uA.value = fade ? clamp(1 - this.t / 0.9, 0, 1) : mix(this.u.uA.value, 1, damp(4.5, dt)); this.u.uRage.value = mix(this.u.uRage.value, this.state === 'dive' ? 1 : 0, damp(6, dt)); this.grow(this.state === 'coil' ? WYRM.size : mix(this.S, WYRM.grown, damp(3.2, dt))); const S = this.S; this.body.chain[0].copy(this.head).divideScalar(S); const v = this.vel.length() > 0.5 ? this.vel.clone() : new V(0, 0, 1); this.body.pose(dt, v, this.vel.length() / S);
    if ((this.slow -= dt) < 0) { this.slow = 0.02; const p = this.body.joints[Math.floor(Math.random() * LONG.joints)].clone().multiplyScalar(S); this.fx.mote(p, new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(3), 0.13, 0.8, [2, 1.35, 0.5]); } this.last.copy(this.head);
  }
  /** Chỗ các đốt đang ở, để tung hoa lửa dọc thân. */
  get joints() { return this.body.joints.map(j => j.clone().multiplyScalar(this.S)); }
}
