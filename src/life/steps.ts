import * as THREE from 'three';
import { clamp, mix, sstep } from '../core/noise';

const V = THREE.Vector3, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Mặt đất dưới (x, z), tìm quanh độ cao `y`. */
export type Floor = (x: number, z: number, y: number) => number;
interface Foot { /** Chỗ gót giẫm, toạ độ thế giới. */ w: THREE.Vector3; yaw: number; /** Đang nhấc được mấy phần; âm là đang giẫm. */ s: number; T: number; from: THREE.Vector3; fy: number; high: number; /** Gót nhấc bao nhiêu radian; mắt cá so với gốc người, theo trục thế giới. */ pitch: number; p0: number; at: THREE.Vector3; /** Gánh mấy phần sức nặng. */ load: number; /** Vừa từ trên không xuống, bàn chân còn đang chạm dần xuống đất. */ fall: boolean }
export interface Walk { pos: THREE.Vector3; yaw: number; vel: THREE.Vector3; g: number; /** Chỗ hai chân muốn đứng: x, z, xoay của chân trái rồi chân phải. */ home: ArrayLike<number>; floor: Floor; /** Bước theo đòn đánh: nhanh và dứt khoát. */ dash?: boolean; land?: (p: THREE.Vector3, hard: number) => void }

/** Bước chân thật: bàn chân giẫm yên trên đất, chân kia vung tới chỗ thân sắp tới rồi mới đổi sức nặng sang.
 *  Đang đi, đang chạy thì hai chân theo một nhịp chung (`phase`): gót chạm trước, bàn chân áp xuống, thân lăn qua, gót nhấc rồi mũi chân đẩy đất; chạy thì có lúc cả hai chân rời đất.
 *  Đứng xoay người, nhích một bước, đấu kiếm thì hễ chân nào lệch chỗ đứng quá mới nhấc. */
export class Steps {
  readonly feet: [Foot, Foot] = [this.foot(), this.foot()]; private clock = 9; private turn = 0; private going = false; private born = true; /** Một bước dài bao nhiêu giây. Hãm lại gấp thì nhịp chân không chậm theo ngay, kẻo chân đang nhấc treo lơ lửng. */ private tempo = 9; /** Chân trái ở trước chân phải bao nhiêu mét. */ stride = 0; /** Sức nặng nằm ở đâu: -1 dồn cả sang chân phải, 1 dồn cả sang chân trái. */ sway = 0; /** Nhanh cỡ nào so với đi bộ. */ pace = 0;
  /** Nhịp hai bước, 0 tới 1: chân trái chạm đất ở 0, chân phải ở 0,5. */ phase = 0; /** Đang theo nhịp đi mấy phần; đang chạy mấy phần. */ gait = 0; run = 0; /** Chân ở trên đất mấy phần của nhịp. */ duty = 0.62;
  constructor(private sole: number, private toe: number) {}
  private foot(): Foot { return { w: new V(), yaw: 0, s: -1, T: 0.4, from: new V(), fy: 0, high: 0.05, pitch: 0, p0: 0, at: new V(), load: 0.5, fall: false }; }
  /** Đáp đất: bàn chân thứ `i` đang ở `(x, y, z)`, rơi nốt xuống mặt đất rồi giẫm yên ở đó. */
  touch(i: number, x: number, y: number, z: number) { const f = this.feet[i]; f.w.set(x, y, z); f.s = -1; f.fall = true; this.going = false; }
  /** Đứng yên mà nhấc chân `i` lên đặt lại cho đỡ mỏi. */
  nudge(i: number) { if (!this.going && this.feet[0].s < 0 && this.feet[1].s < 0 && this.clock > 0.5) this.lift(i, 0.44, 0.022); }
  reset() { this.born = true; this.going = false; this.stride = this.sway = this.gait = this.run = 0; }
  carry(d: THREE.Vector3) { for (const f of this.feet) { f.w.add(d); f.from.add(d); } }
  private A = new V(); private G = new V();
  private goal(S: Walk, i: number, ahead: number) { const c = Math.cos(S.yaw), s = Math.sin(S.yaw), x = S.home[i * 3] * S.g, z = S.home[i * 3 + 1] * S.g; return this.G.set(S.pos.x + x * c + z * s + S.vel.x * ahead, 0, S.pos.z - x * s + z * c + S.vel.z * ahead); }
  private lift(i: number, T: number, high: number) { const f = this.feet[i]; f.from.copy(f.w); f.fy = f.yaw; f.s = 0; f.T = T; f.high = high; f.p0 = f.pitch; f.fall = false; this.clock = 0; this.turn = 1 - i; }
  private down(S: Walk, f: Foot, v: number) { f.s = -1; S.land?.(f.w, clamp(v / 4, 0.12, 1)); }
  update(dt: number, S: Walk) {
    const F = this.feet, g = S.g, v = Math.hypot(S.vel.x, S.vel.z) / g, step = (this.tempo = Math.min(clamp(0.565 * Math.max(v, 0.05) ** -0.45, 0.25, 0.80), this.going ? this.tempo + 0.35 * dt : 9)); this.pace = v; this.clock += dt; const free = !S.dash;
    if (this.born) { this.born = false; F.forEach((f, i) => { f.w.copy(this.goal(S, i, 0)); f.w.y = S.floor(f.w.x, f.w.z, S.pos.y); f.yaw = S.yaw + S.home[i * 3 + 2]; f.s = -1; f.pitch = 0; f.load = 0.5; }); }
    const err = F.map((f, i) => { if (f.s >= 0) return 0; const h = this.goal(S, i, 0); return Math.max(Math.hypot(h.x - f.w.x, h.z - f.w.z) / g / 0.085, Math.abs(wrap(S.yaw + S.home[i * 3 + 2] - f.yaw)) / 0.52); });
    this.run += ((free ? sstep(1.9, 3.1, v) : 0) - this.run) * (1 - Math.exp(-7 * dt)); const run = this.run, D = (this.duty = Math.min(mix(0.62, 0.34, run), 0.92 / Math.max(0.5, v * 2 * step)) /* chạy càng nhanh thì chân chạm đất càng ngắn, chứ không choãi sải ra quá tầm chân */), on = free && v > 0.14; this.gait += ((on ? sstep(0.14, 0.6, v) : 0) - this.gait) * (1 - Math.exp(-9 * dt));
    this.beat = 2 * step; if (v > 0.14) this.ahead += ((Math.sin(S.yaw) * S.vel.x + Math.cos(S.yaw) * S.vel.z) / (v * g) - this.ahead) * (1 - Math.exp(-9 * dt));
    if (on) {
      if (!this.going) { // vào nhịp: chân nào đang ở sau thì bước trước; chân đang nhấc dở thì cứ đi tiếp
        this.going = true; const d = (f: Foot) => (f.w.x - S.pos.x) * S.vel.x + (f.w.z - S.pos.z) * S.vel.z, up = F[0].s >= 0 ? 0 : F[1].s >= 0 ? 1 : -1, a = d(F[0]), b = d(F[1]), i = up >= 0 ? up : Math.abs(a - b) > 0.02 * v ? (a < b ? 0 : 1) : this.turn; this.phase = D + (up >= 0 ? F[i].s * (1 - D) : 0) - i * 0.5;
      }
      this.phase += dt / (2 * step); this.phase -= Math.floor(this.phase); const T = (1 - D) * 2 * step;
      for (let i = 0; i < 2; i++) { const f = F[i], q = (this.phase + i * 0.5) % 1; if (q >= D) { if (f.s < 0) this.lift(i, T, mix(0.024 + 0.022 * v, 0.10 + 0.034 * Math.min(v, 4.2), run)); f.T = T; f.s = Math.max(f.s, (q - D) / (1 - D)); } else if (f.s >= 0) { if (q < D * 0.5) this.down(S, f, v); else f.s = Math.min(1, f.s + dt / T); } }
    } else if (v > 0.14) { // dấn theo đòn đánh: nhanh và dứt khoát
      const beat = 0.19, T = beat * 0.72, hold = 2 * beat - T; if (!this.going) { this.going = true; const d = (f: Foot) => (f.w.x - S.pos.x) * S.vel.x + (f.w.z - S.pos.z) * S.vel.z, a = d(F[0]), b = d(F[1]); if (Math.abs(a - b) > 0.02 * v) this.turn = a < b ? 0 : 1; if (F[0].s < 0 && F[1].s < 0) this.clock = beat; }
      const i = this.turn, o = F[1 - i], late = err[i] * 0.085 > (0.44 + v * hold * 0.5); if (F[i].s < 0 && (this.clock >= beat || late) && (o.s < 0 || (v > 1.6 && o.s > 0.5))) this.lift(i, T, 0.028 + 0.034 * Math.min(v, 4));
    } else { this.going = false; if (F[0].s < 0 && F[1].s < 0 && this.clock > (S.dash ? 0.16 : 0.34)) { const i = err[0] > err[1] ? 0 : 1; if (err[i] > 1) this.lift(i, S.dash ? 0.17 : clamp(0.30 + err[i] * 0.03, 0.32, 0.46), 0.030 + 0.016 * Math.min(2, err[i] - 1)); } }
    const A = this.A, hold = on ? D * 2 * step : 0.24, front = mix(0.41, 0.36, run) /* bàn chân đáp gần dưới người hơn nửa bước: đặt xa quá thì người như ngả ra sau, hai chân dạng thẳng như com-pa */, over = clamp((D - 0.5) * 0.9, 0.05, 0.12); for (let i = 0; i < 2; i++) {
      const f = F[i], q = (this.phase + i * 0.5) % 1;
      if (f.s >= 0) {
        if (!on) f.s = Math.min(1, f.s + dt / f.T); const k = f.s, to = this.goal(S, i, f.T * (1 - k) + (v > 0.14 ? hold * front : 0)), e = mix(sstep(0.02, 0.98, k ** mix(0.94, 0.86, run)), on ? k * (0.38 + k * (2.24 - k * 1.62)) + (k * k * k - k * k) * 0.26 : 1, on ? run : 0); /* chạy: chân còn trôi theo người lúc rời đất và kéo lại dưới người lúc đáp, không duỗi thẳng chờ sẵn đằng trước */ to.y = k < 0.8 || f.w.y === f.from.y ? S.floor(to.x, to.z, Math.max(S.pos.y, f.w.y)) : f.w.y; if (Math.abs(to.y - S.pos.y) > 0.62 * g) to.y = S.pos.y;
        f.yaw = f.fy + wrap(S.yaw + S.home[i * 3 + 2] - f.fy) * e; f.w.set(mix(f.from.x, to.x, e), to.y, mix(f.from.z, to.z, e)); const rise = Math.max(0, to.y - f.from.y); A.copy(f.w); A.y = mix(f.from.y, to.y, sstep(0.05, 0.75, k)) + (f.high * g + rise * 0.35) * Math.sin(Math.PI * k ** mix(0.82, 0.66, run)); const go = clamp(v / 1.1, 0.15, 1);
        // mũi chân rời đất sau cùng, giữa đường bàn chân gần như nằm ngang, sắp chạm thì gót chìa ra trước
        f.pitch = mix(mix(f.p0 + mix(0.10, 0.42, run) * go * Math.sin(Math.min(1, k / 0.34) * 2.2), 0.06, sstep(0.14, 0.60, k)), -mix(0.25, 0.10, run) * go, sstep(0.55, 0.92, k)); if (k >= 1 && !on) this.down(S, f, v);
      } else { // thân đã đi qua chân thì gót nhấc dần, còn mũi vẫn tì trên đất
        if (f.fall) { const h = S.floor(f.w.x, f.w.z, S.pos.y), d = h - f.w.y; if (Math.abs(d) < 0.004) f.fall = false; f.w.y = d > 0 ? h : f.w.y + Math.max(d, -(0.35 + 9 * Math.abs(d)) * dt); } A.copy(f.w); const sp = Math.max(1e-3, v * g), back = ((S.pos.x - f.w.x) * S.vel.x + (S.pos.z - f.w.z) * S.vel.z) / sp / g, fwd = Math.max(0, Math.cos(f.yaw) * S.vel.z + Math.sin(f.yaw) * S.vel.x) / sp, want = v > 0.3 ? clamp((back - mix(0.09, 0.0, run)) * mix(2.3, 2.1, run), 0, mix(0.72, 0.95, run)) * fwd : 0; f.pitch += (want - f.pitch) * (1 - Math.exp(-(f.pitch < 0 ? 17 : 24) * dt));
      }
      const h = f.pitch, L = h > 0 ? this.toe : 0.045, up = Math.sin(Math.abs(h)) * L * g, go = (1 - Math.cos(h)) * L * g * (h > 0 ? 1 : -1); f.at.set(A.x - S.pos.x + Math.sin(f.yaw) * go, A.y - S.pos.y + this.sole * g + up, A.z - S.pos.z + Math.cos(f.yaw) * go);
      if (on) f.load += ((q < D ? sstep(0, over, q) * (1 - sstep(D - over, D, q)) : 0) - f.load) * (1 - Math.exp(-40 * dt)); else f.load += ((f.s < 0 ? 1 : 0) - f.load) * (1 - Math.exp(-16 * dt));
    }
    const c = Math.cos(S.yaw), s = Math.sin(S.yaw), z = (f: Foot) => f.at.x * s + f.at.z * c; this.stride += ((z(F[0]) - z(F[1])) / g - this.stride) * (1 - Math.exp(-(on ? 60 : 24) * dt)); this.sway = F[0].load - F[1].load;
  }
  /** Người đang ở đâu trong một bước: 1 lúc thân đi qua ngay trên chân trụ, -1 lúc hai chân xa nhau nhất (chạy thì là lúc bay). */
  get bob() { return Math.cos(4 * Math.PI * (this.phase - this.duty / 2)); }
  /** Một nhịp hai bước dài bao nhiêu giây. */ beat = 1; /** Đang đi tới (1) hay lùi (-1) so với hướng mặt. */ ahead = 1;
  get stepping() { return this.feet[0].s >= 0 || this.feet[1].s >= 0; }
}
