import * as THREE from 'three';
import { clamp, mix, sstep } from '../core/noise';

const V = THREE.Vector3;
/** `slow`, `run`: nhấc một bước mất mấy giây lúc đứng thủ và lúc chạy; `rush`: bước theo đòn đánh; `slack`: bàn chân lệch chỗ đứng quá chừng này mét thì mới nhấc; `lift`: nhấc cao bao nhiêu. */
const GAIT = { slow: 0.30, run: 0.19, rush: 0.12, slack: 0.12, lift: 0.07 };
interface Foot { /** Chỗ đang giẫm, toạ độ thế giới. */ w: THREE.Vector3; yaw: number; /** Đang bước được mấy phần; âm là đang giẫm. */ s: number; T: number; from: THREE.Vector3; fy: number; /** Mắt cá so với gốc người. */ at: THREE.Vector3; turn: number; pitch: number; off: THREE.Vector3; hang: boolean }
export interface Stand { pos: THREE.Vector3; yaw: number; vel: THREE.Vector3; /** To gấp mấy người thường. */ g: number; /** Chỗ mỗi chân muốn đứng: x, z, xoay. */ home: [number, number, number][]; /** Mắt cá lúc chân buông khỏi đất. */ air: THREE.Vector3[]; /** Chân không bám đất: đang bay hay lao đi. */ ride: boolean; rush: boolean; floor(x: number, z: number): number; land?(p: THREE.Vector3, k: number): void }

/** Bàn chân giẫm yên một chỗ trên mặt đất, thân đi quá xa thì mới nhấc lên bước tới chỗ mới. Đi, chạy, lượn quanh, xoay người, lùi vì bị đẩy đều từ đây mà ra. */
export class Gait {
  feet: Foot[] = [0, 1].map(() => ({ w: new V(), yaw: 0, s: -1, T: 0.3, from: new V(), fy: 0, at: new V(), turn: 0, pitch: 0, off: new V(), hang: true })); private born = true;
  constructor(private ankle: number) {}
  carry(d: THREE.Vector3) { for (const f of this.feet) { f.w.add(d); f.from.add(d); } }
  /** Chân trái ở trước chân phải bao nhiêu mét: tay vung ngược lại theo số này. */
  get stride() { return this.feet[0].at.z - this.feet[1].at.z; }
  get stepping() { return this.feet.some(f => f.s >= 0); }
  update(dt: number, S: Stand) {
    const c = Math.cos(S.yaw), s = Math.sin(S.yaw), g = S.g, v = Math.hypot(S.vel.x, S.vel.z) / g, T = S.rush ? GAIT.rush : mix(GAIT.slow, GAIT.run, clamp(v / 5, 0, 1)) * Math.sqrt(g), lead = T * 0.5;
    const goal = (i: number, ahead: number) => { const h = S.home[i], x = h[0] * g, z = h[1] * g; return new V(S.pos.x + x * c + z * s + S.vel.x * ahead, 0, S.pos.z - x * s + z * c + S.vel.z * ahead); };
    const root = (p: THREE.Vector3, out: THREE.Vector3) => { const x = p.x - S.pos.x, z = p.z - S.pos.z; return out.set((x * c - z * s) / g, (p.y - S.pos.y) / g + this.ankle, (x * s + z * c) / g); }, start = (f: Foot, t: number) => { f.from.copy(f.w); f.fy = f.yaw; f.s = 0; f.T = t; };
    if (this.born) { this.born = false; this.feet.forEach((f, i) => { f.w.copy(goal(i, 0)); f.w.y = S.floor(f.w.x, f.w.z); f.yaw = S.yaw + S.home[i][2]; f.hang = S.ride; f.off.set(0, 0, 0); }); }
    this.feet.forEach((f, i) => {
      if (f.hang !== S.ride) { f.hang = S.ride; if (S.ride) f.off.subVectors(f.at, S.air[i]); else { const p = f.at; f.w.set(S.pos.x + (p.x * c + p.z * s) * g, S.pos.y + (p.y - this.ankle) * g, S.pos.z + (-p.x * s + p.z * c) * g); f.yaw = S.yaw + f.turn; start(f, Math.min(T, 0.16)); } }
      if (f.hang) { f.off.multiplyScalar(Math.exp(-13 * dt)); f.at.copy(S.air[i]).add(f.off); f.turn += (0 - f.turn) * (1 - Math.exp(-9 * dt)); f.pitch += (0.55 - f.pitch) * (1 - Math.exp(-8 * dt)); }
    });
    if (S.ride) return;
    // chân nào lệch nhiều hơn thì bước trước; chân kia đang bước dở thì chờ, trừ lúc chạy
    const err = this.feet.map((f, i) => { if (f.s >= 0) return 0; const h = goal(i, lead * 0.4), d = Math.hypot(h.x - f.w.x, h.z - f.w.z) / g, y = Math.abs(Math.atan2(Math.sin(S.yaw + S.home[i][2] - f.yaw), Math.cos(S.yaw + S.home[i][2] - f.yaw))); return Math.max(d / (GAIT.slack + v * T * 0.42), y / 0.62); }), i = err[0] > err[1] ? 0 : 1, o = this.feet[1 - i];
    if (err[i] > 1 && (o.s < 0 || o.s > (v > 3 ? 0.55 : 0.92) || err[i] > 3.4)) start(this.feet[i], T);
    this.feet.forEach((f, i) => {
      if (f.s >= 0) {
        f.s += dt / f.T; const to = goal(i, f.T * (1 - Math.min(1, f.s)) + lead), k = Math.min(1, f.s), e = k * k * (3 - 2 * k); if (k < 0.75 || f.w.y === f.from.y) to.y = S.floor(to.x, to.z); else to.y = f.w.y; f.yaw = f.fy + Math.atan2(Math.sin(S.yaw + S.home[i][2] - f.fy), Math.cos(S.yaw + S.home[i][2] - f.fy)) * e;
        f.w.set(mix(f.from.x, to.x, e), to.y, mix(f.from.z, to.z, e)); root(f.w, f.at); const up = (GAIT.lift + 0.030 * Math.min(v, 6)) * Math.sin(Math.PI * k ** 0.85); f.at.y = (mix(f.from.y, to.y, sstep(0, 0.8, k)) - S.pos.y) / g + this.ankle + up; const go = clamp(v / 3, 0.25, 1); f.pitch = (k < 0.4 ? 0.75 * Math.sin((k / 0.4) * Math.PI * 0.75) : -0.35 * Math.sin(((k - 0.4) / 0.6) * Math.PI)) * go;
        if (f.s >= 1) { f.s = -1; f.pitch = 0; S.land?.(f.w, clamp(v / 5, 0.2, 1) * g); }
      } else { root(f.w, f.at); f.pitch *= Math.exp(-14 * dt); // gót nhấc dần khi thân đã đi qua chân
        const b = -f.at.z + S.home[i][1] - 0.20; if (b > 0 && v > 0.6) { f.pitch = Math.max(f.pitch, Math.min(0.8, b * 2.4)); f.at.y += Math.min(0.10, b * 0.28); } }
      f.turn = Math.atan2(Math.sin(f.yaw - S.yaw), Math.cos(f.yaw - S.yaw));
    });
  }
}
