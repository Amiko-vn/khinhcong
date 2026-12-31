import * as THREE from 'three';
import { clamp, damp } from '../core/noise';
import type { Flyer } from '../sect/flight';
import type { Body, Motion, Seat } from './body';
import type { PoseName } from './poses';

const V = THREE.Vector3, UP = new V(0, 1, 0), A = new V(), Q = new THREE.Quaternion();
/** Dáng đứng trên phi kiếm; mỗi dáng có bản lật (`ky1_`). */
export type RideName = 'ky1' | 'ky2' | 'ky3' | 'ky4' | 'ky5' | 'ky6' | 'ky7' | 'ky8' | 'ky9' | 'ky0';

/** Đứng trên phi kiếm: hai bàn chân dính vào lưỡi, gối nhún theo nhịp kiếm, hông đẩy ngược lại chỗ kiếm chao; rẽ gấp thì dang tay, vọt đi thì rạp người, lâu lâu đổi dáng tay. */
export class Ride {
  readonly seat: Seat; /** 1: ngực quay sang trái, chân phải trước; -1 thì ngược lại. */ readonly side: 1 | -1; private crouch = 0.3; private wob = 0; private slip = new V(); private cv = 0; private t = 0; private arms: RideName = 'ky4'; private next = 0; private tilt = new THREE.Quaternion(); private ahead = new V(); private force: RideName | null = null; private forceT = 0; /** Các dáng tay ưa dùng lúc bay êm. */ mood: RideName[] = ['ky1', 'ky2', 'ky3', 'ky4']; /** Chưa quen kiếm: lảo đảo mấy phần. */ shaky = 0; /** Mặt trên của lưỡi kiếm cao hơn gốc bao nhiêu. */ deck = 0;
  constructor(readonly seed: number, private sole: number) {
    const s = (this.side = Math.sin(seed * 51.3) > -0.35 ? 1 : -1), y = sole, L: [number, number, number] = [0.018 * s, y, -0.215], R: [number, number, number] = [-0.012 * s, y, 0.235], kl: [number, number, number] = [0.86 * s, 0, 0.50], kr: [number, number, number] = [0.30 * s, 0, 0.95], fl: [number, number] = [1.12 * s, 0], fr: [number, number] = [0.26 * s, 0];
    this.seat = s > 0 ? { a: [L, R], k: [kl, kr], f: [fl, fr], hip: [0, 0.88, 0] } : { a: [R, L], k: [kr, kl], f: [fr, fl], hip: [0, 0.88, 0] }; this.next = 2 + (seed * 13) % 5; this.t = seed * 40;
  }
  private name(n: RideName): PoseName { return (this.side > 0 ? n : `${n}_`) as PoseName; }
  /** Làm một dáng tay trong `t` giây rồi thôi: vẫy, chào, chỉ đường. */
  sign(n: RideName, t: number) { this.force = n; this.forceT = t; }
  /** Vừa lên kiếm: đặt ngay vào dáng. */
  mount(b: Body, quick = 6) { b.hold(this.name(this.arms), quick); b.pose(this.name(this.arms), quick); }
  /** `look`: đang nhìn ai; không có thì nhìn theo hướng sắp bay tới. */
  drive(dt: number, f: Flyer, b: Body, m: Motion, look: THREE.Vector3 | null) {
    this.t += dt; const t = this.t, w = f.wind, turn = Math.abs(f.roll), S = this.shaky, hip = this.seat.hip;
    // gối nhún: có lò xo nên kiếm khựng thì người chùng xuống rồi mới lên
    const want = clamp(0.20 + 0.34 * w + turn * 0.55 + Math.abs(f.push) * 0.020 + Math.sin(t * 1.7) * 0.05 + Math.sin(t * 0.63 + 1) * 0.06 + S * (0.35 + 0.3 * Math.sin(t * 4.1)), 0, 1.25); this.cv += ((want - this.crouch) * 26 - this.cv * 7) * dt; this.crouch += this.cv * dt;
    const wob = Math.sin(t * 0.9) * 0.020 + Math.sin(t * 1.63 + 2) * 0.012 + S * (Math.sin(t * 5.3) * 0.11 + Math.sin(t * 3.1) * 0.13); this.wob += (wob - this.wob) * damp(7, dt);
    // hông lệch ngược chỗ nghiêng, như người giữ thăng bằng trên ván trượt
    hip[0] = -this.wob * 0.34 + f.roll * 0.035; hip[1] = 0.905 - 0.125 * this.crouch; hip[2] = clamp(-f.push * 0.004, -0.05, 0.05) + Math.sin(t * 0.47) * 0.012 + S * Math.sin(t * 2.7) * 0.05; for (const a of this.seat.a) a[1] = this.sole + this.deck;
    m.pos.copy(f.p); m.vel.copy(f.v); m.yaw = f.yaw; m.tilt = this.tilt.copy(f.q).multiply(Q.setFromAxisAngle(A.set(0, 0, 1), this.wob * 0.5)); m.seat = this.seat; m.sit = 1; m.air = 0; m.dash = false; m.bear = 0;
    if (look) { m.look = look; m.keen = 5; } else { const h = Math.hypot(f.v.x, f.v.z), k = f.yaw + clamp(-f.roll * 0.9, -0.7, 0.7) + Math.sin(t * 0.27) * 0.22 + Math.max(0, Math.sin(t * 0.19 + 2) - 0.75) * 2.4 * this.side; m.look = this.ahead.set(Math.sin(k), 0, Math.cos(k)).multiplyScalar(20).add(f.p).addScaledVector(UP, 1.4 + clamp(f.v.y, -8, 8) * 0.5 + Math.sin(t * 0.33) * 1.2 - (h < 2 ? 0.8 : 0)); m.keen = 3; }
    // dáng tay
    this.forceT -= dt; let n: RideName, quick = 3.6; if (this.force && this.forceT > 0) { n = this.force; quick = 6; } else if (S > 0.6) { n = Math.sin(t * 1.3) > 0 ? 'ky9' : 'ky5'; quick = 5; } else if (turn > 0.42) { n = f.roll * this.side > 0 ? 'ky6' : 'ky5'; quick = 4.6; } else if (f.push > 7) { n = 'ky7'; quick = 5; } else { if ((this.next -= dt) < 0) { this.next = 6 + Math.random() * 12; this.arms = this.mood[Math.floor(Math.random() * this.mood.length)]; } n = this.arms; }
    b.hold(this.name(n), quick); if (!b.busy) b.pose(this.name(n), quick); void this.slip;
  }
}
