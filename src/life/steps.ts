import * as THREE from 'three';
import { clamp, mix, sstep } from '../core/noise';

const V = THREE.Vector3, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Mặt đất dưới (x, z), tìm quanh độ cao `y`. */
export type Floor = (x: number, z: number, y: number) => number;
interface Foot { /** Chỗ gót giẫm, toạ độ thế giới. */ w: THREE.Vector3; yaw: number; /** Đang nhấc được mấy phần; âm là đang giẫm. */ s: number; T: number; from: THREE.Vector3; fy: number; high: number; /** Gót nhấc bao nhiêu radian; mắt cá so với gốc người, theo trục thế giới. */ pitch: number; p0: number; at: THREE.Vector3; /** Gánh mấy phần sức nặng. */ load: number; /** Vừa từ trên không xuống, bàn chân còn đang chạm dần xuống đất. */ fall: boolean }
export interface Walk { pos: THREE.Vector3; yaw: number; vel: THREE.Vector3; g: number; /** Chỗ hai chân muốn đứng: x, z, xoay của chân trái rồi chân phải. */ home: ArrayLike<number>; floor: Floor; /** Bước theo đòn đánh: nhanh và dứt khoát. */ dash?: boolean; land?: (p: THREE.Vector3, hard: number) => void }

/** Bước chân thật: bàn chân giẫm yên trên đất, chân kia vung tới chỗ thân sắp tới rồi mới đổi sức nặng sang. Đứng xoay người, bước dạt sang bên, lùi lại đều từ đây mà ra. */
export class Steps {
  readonly feet: [Foot, Foot] = [this.foot(), this.foot()]; private clock = 9; private turn = 0; private going = false; private born = true; /** Chân trái ở trước chân phải bao nhiêu mét, đã làm êm. */ stride = 0; /** Nhịp bước: -1 dồn sang chân phải, 1 dồn sang chân trái. */ sway = 0; /** Nhanh cỡ nào so với đi bộ. */ pace = 0;
  constructor(private sole: number, private toe: number) {}
  private foot(): Foot { return { w: new V(), yaw: 0, s: -1, T: 0.4, from: new V(), fy: 0, high: 0.05, pitch: 0, p0: 0, at: new V(), load: 0.5, fall: false }; }
  /** Đáp đất: bàn chân thứ `i` đang ở `(x, y, z)`, rơi nốt xuống mặt đất rồi giẫm yên ở đó. */
  touch(i: number, x: number, y: number, z: number) { const f = this.feet[i]; f.w.set(x, y, z); f.s = -1; f.fall = true; }
  reset() { this.born = true; this.going = false; this.stride = this.sway = 0; }
  carry(d: THREE.Vector3) { for (const f of this.feet) { f.w.add(d); f.from.add(d); } }
  private A = new V(); private G = new V();
  private goal(S: Walk, i: number, ahead: number) { const c = Math.cos(S.yaw), s = Math.sin(S.yaw), x = S.home[i * 3] * S.g, z = S.home[i * 3 + 1] * S.g; return this.G.set(S.pos.x + x * c + z * s + S.vel.x * ahead, 0, S.pos.z - x * s + z * c + S.vel.z * ahead); }
  private lift(i: number, T: number, high: number) { const f = this.feet[i]; f.from.copy(f.w); f.fy = f.yaw; f.s = 0; f.T = T; f.high = high; f.p0 = f.pitch; f.fall = false; this.clock = 0; this.turn = 1 - i; }
  update(dt: number, S: Walk) {
    const F = this.feet, g = S.g, v = Math.hypot(S.vel.x, S.vel.z) / g, beat = S.dash ? 0.19 : 0.24 + 0.52 * Math.exp(-0.5 * v), T = beat * mix(0.80, 1.26, sstep(1.6, 4.2, v)) * (S.dash ? 0.9 : 1), hold = Math.max(0.05, 2 * beat - T); this.pace = v; this.clock += dt;
    if (this.born) { this.born = false; F.forEach((f, i) => { f.w.copy(this.goal(S, i, 0)); f.w.y = S.floor(f.w.x, f.w.z, S.pos.y); f.yaw = S.yaw + S.home[i * 3 + 2]; f.s = -1; f.pitch = 0; }); }
    const err = F.map((f, i) => { if (f.s >= 0) return 0; const h = this.goal(S, i, 0); return Math.max(Math.hypot(h.x - f.w.x, h.z - f.w.z) / g / 0.085, Math.abs(wrap(S.yaw + S.home[i * 3 + 2] - f.yaw)) / 0.52); });
    if (v > 0.14) {
      if (!this.going) { this.going = true; const d = (f: Foot) => (f.w.x - S.pos.x) * S.vel.x + (f.w.z - S.pos.z) * S.vel.z, a = d(F[0]), b = d(F[1]); if (Math.abs(a - b) > 0.02 * v) this.turn = a < b ? 0 : 1; if (F[0].s < 0 && F[1].s < 0) this.clock = beat; }
      const i = this.turn, o = F[1 - i], late = err[i] * 0.085 > (0.44 + v * hold * 0.5); if (F[i].s < 0 && (this.clock >= beat || late) && (o.s < 0 || (v > 1.6 && o.s > 0.5))) this.lift(i, T, 0.028 + 0.034 * Math.min(v, 4));
    } else { this.going = false; if (F[0].s < 0 && F[1].s < 0 && this.clock > (S.dash ? 0.16 : 0.30)) { const i = err[0] > err[1] ? 0 : 1; if (err[i] > 1) this.lift(i, S.dash ? 0.17 : clamp(0.26 + err[i] * 0.03, 0.28, 0.42), 0.035 + 0.02 * Math.min(2, err[i] - 1)); } }
    const A = this.A; for (let i = 0; i < 2; i++) {
      const f = F[i];
      if (f.s >= 0) {
        f.s = Math.min(1, f.s + dt / f.T); const k = f.s, to = this.goal(S, i, f.T * (1 - k) + (v > 0.14 ? hold * 0.5 : 0)), e = k < 0.12 ? 0 : sstep(0.12, 0.96, k); to.y = k < 0.8 || f.w.y === f.from.y ? S.floor(to.x, to.z, Math.max(S.pos.y, f.w.y)) : f.w.y; if (Math.abs(to.y - S.pos.y) > 0.62 * g) to.y = S.pos.y;
        f.yaw = f.fy + wrap(S.yaw + S.home[i * 3 + 2] - f.fy) * e; f.w.set(mix(f.from.x, to.x, e), to.y, mix(f.from.z, to.z, e)); const rise = Math.max(0, to.y - f.from.y); A.copy(f.w); A.y = mix(f.from.y, to.y, sstep(0.05, 0.75, k)) + (f.high * g + rise * 0.35) * Math.sin(Math.PI * k ** 0.8); const go = clamp(v / 1.4, 0.15, 1);
        f.pitch = k < 0.45 ? mix(f.p0 + (0.30 + 0.25 * sstep(1.2, 3.2, v)) * go * Math.sin((k / 0.45) * 1.9), 0.12 * go, sstep(0.2, 0.45, k)) : mix(0.12 * go, -0.34 * go, sstep(0.45, 0.85, k)) * (1 - sstep(0.88, 1, k)); if (k >= 1) { f.s = -1; f.pitch = 0; S.land?.(f.w, clamp(v / 4, 0.12, 1)); }
      } else { // thân đã đi qua chân thì gót nhấc dần, còn mũi vẫn tì trên đất
        if (f.fall) { const h = S.floor(f.w.x, f.w.z, S.pos.y), d = h - f.w.y; if (Math.abs(d) < 0.004) f.fall = false; f.w.y = d > 0 ? h : f.w.y + Math.max(d, -(0.35 + 9 * Math.abs(d)) * dt); } A.copy(f.w); const sp = Math.max(1e-3, v * g), back = ((S.pos.x - f.w.x) * S.vel.x + (S.pos.z - f.w.z) * S.vel.z) / sp / g, fwd = Math.max(0, Math.cos(f.yaw) * S.vel.z + Math.sin(f.yaw) * S.vel.x) / sp, want = v > 0.3 ? clamp((back - 0.10) * 2.2, 0, 0.55 + 0.25 * sstep(1.2, 3.2, v)) * fwd : 0; f.pitch += (want - f.pitch) * (1 - Math.exp(-22 * dt)); }
      const h = Math.max(0, f.pitch), up = Math.sin(h) * this.toe * g, on = (1 - Math.cos(h)) * this.toe * g; f.at.set(A.x - S.pos.x + Math.sin(f.yaw) * on, A.y - S.pos.y + this.sole * g + up, A.z - S.pos.z + Math.cos(f.yaw) * on); f.load += ((f.s < 0 ? 1 : 0) - f.load) * (1 - Math.exp(-16 * dt));
    }
    const c = Math.cos(S.yaw), s = Math.sin(S.yaw), z = (f: Foot) => f.at.x * s + f.at.z * c; this.stride += ((z(F[0]) - z(F[1])) / g - this.stride) * (1 - Math.exp(-24 * dt)); this.sway = F[0].load - F[1].load;
  }
  get stepping() { return this.feet[0].s >= 0 || this.feet[1].s >= 0; }
}
