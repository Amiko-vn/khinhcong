import * as THREE from 'three';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { Hue } from '../core/burst';
import type { Titan } from '../player/echo';
import { rankOf } from '../player/regalia';
import type { Rites } from './rites';
import type { Storm } from './storm';
import { POOL_C, RIVER_C, SEAL_C, SUN_C } from './supreme';

/** Cảnh thăng cấp của bốn cảnh giới cao nhất. Hợp Thể: pháp tướng ngọc bích hiện ra rồi nhập vào thân. Đại Thừa: vầng mặt trời mọc sau lưng pháp tướng. Độ Kiếp: chín cột sét giáng quanh người, ao sét dưới chân. Đại Đế: sông thời gian vắt ngang trời, vạn đạo tới chầu. */
const V = THREE.Vector3, UP = new V(0, 1, 0);
export class Ascent {
  private t = -1; private rank = 6; private n = 0; private foot = new V(); private ahead = new V(); private last = 0;
  constructor(private titan: Titan, private rites: Rites, private storm: Storm, private fx: Effects, private sound: Sound) {}
  get on() { return this.t >= 0; }
  /** Trả về cảnh này diễn bao nhiêu giây. */
  begin(rank: number, me: THREE.Vector3, ahead: THREE.Vector3) {
    this.t = 0; this.n = 0; this.rank = rank; this.foot.copy(me); this.ahead.copy(ahead).setY(0).normalize(); const R = this.rites, at = (far: number, up: number) => me.clone().addScaledVector(this.ahead, far).setY(me.y + up), q = rankOf(rank).qi, m = Math.max(...q) / 0.7, c: Hue = [q[0] / m, q[1] / m, q[2] / m], B = this.fx.burst;
    if (rank === 6) { this.last = 8; this.titan.rise(at(34, 0), me, me.y - 5, 34, 0.5, [0.62, 1.70, 0.86]); }
    if (rank === 7) { this.last = 10; this.titan.rise(at(46, 0), me, me.y - 8, 33, 0.5, [1.9, 1.22, 0.42]); R.sun.show(at(120, 42), 30, 9.2); }
    if (rank === 8) { this.last = 9.5; this.titan.rise(at(42, 0), me, me.y - 7, 34, 0.5, [0.30, 0.80, 2.30]); this.storm.paint(7); R.pool.show(me.clone().setY(me.y - 0.1), 8.4, rank); }
    if (rank === 9) { this.last = 13; this.titan.rise(at(54, 0), me, me.y - 10, 42, 0.5, [2.05, 1.20, 1.05], true); R.sun.show(at(170, 74), 34, 12); R.river.show(at(112, 54), me, 12); B.rune(me.clone().setY(me.y + 0.3), UP, 30, [0.55, 0.34, 0.40], this.last - 2, 0.12); }
    B.rune(me.clone().setY(me.y + 0.2), UP, 18, c, this.last - 3, -0.3); return this.last;
  }
  clear() { if (this.on) { this.t = -1; this.rites.sun.clear(); this.rites.pool.clear(); this.rites.river.clear(); } }
  /** Trả về máy rung cỡ nào. */
  step(dt: number, me: THREE.Vector3, cam: THREE.Vector3) {
    if (!this.on) return 0; this.t += dt; const B = this.fx.burst, t = this.t, c = rankOf(this.rank).qi; let kick = 0; const beat = (first: number, gap: number, max: number) => this.n < max && t > first + this.n * gap && ++this.n, ring = (i: number, of: number, r: number) => new V(this.foot.x + Math.cos((i / of) * 6.283) * r, this.foot.y - 0.2, this.foot.z + Math.sin((i / of) * 6.283) * r);
    if (this.rank === 6) { const i = beat(0.8, 0.28, 8); if (i) { const p = ring(i, 8, 20); B.pillar(p, 90, 4, i % 2 ? SEAL_C : [2.1, 1.5, 0.6], 4); this.fx.ring(p, 5, UP, SEAL_C); this.sound.thud(0.4); kick = 0.3; } if (t > 6.3 && this.n === 8) { this.n++; this.titan.fade(); this.gather(me, SEAL_C); this.sound.ascend(true); kick = 1; } }
    if (this.rank === 7) { const i = beat(1.6, 0.9, 7); if (i) { const p = me.clone().setY(me.y + 1); this.fx.ring(p, 8 + i * 5, UP, SUN_C); B.petals(p.setY(me.y + 9), 50, i % 2 ? SUN_C : [2.2, 1.9, 1.3], 13, 0.34); this.sound.chime(i); if (i === 1 || i === 4) this.sound.toll(1); kick = 0.15; } }
    if (this.rank === 8) { const i = beat(0.5, 0.42, 9); if (i) { this.storm.bolt(ring(i, 9, 15), cam, i % 3 > 0, this.foot.y); this.sound.thunder(0.9, 0); kick = 0.7; } if (t > 5 && this.n === 9) { this.n++; this.storm.bolt(me.clone(), cam, false, this.foot.y); B.pillar(me.clone(), 150, 9, POOL_C, 1.6); B.flash(me.clone().setY(me.y + 1.2), 16, POOL_C, 0.6); for (const r of [8, 16, 30]) this.fx.ring(me.clone().setY(me.y + 0.3), r, UP, POOL_C); this.sound.thunder(1, 0); kick = 1.2; } }
    if (this.rank === 9) { const i = beat(1.4, 0.8, 12); if (i) { const p = ring(i, 12, 26), h: Hue = i % 3 === 0 ? SUN_C : i % 3 === 1 ? RIVER_C : POOL_C; B.pillar(p, 150, 5, h, 5.5); this.fx.ring(p, 8, UP, h); B.petals(me.clone().setY(me.y + 12), 36, h, 16, 0.36); this.sound.toll(i % 4 === 1 ? 1 : 0.4); this.sound.chime(i % 7); kick = 0.35; } }
    if (Math.random() < dt * 60) { const a = Math.random() * 6.283, r = 3 + Math.random() * 14; this.fx.mote(new V(me.x + Math.cos(a) * r, me.y + Math.random() * 2, me.z + Math.sin(a) * r), new V(0, 2 + Math.random() * 5, 0), 0.18, 1.6, c); }
    if (t > this.last) this.t = -1; return kick;
  }
  /** Ánh sáng từ pháp tướng tụ hết vào thân. */
  private gather(me: THREE.Vector3, c: Hue) { const o = me.clone().setY(me.y + 1.1), d = new V(); for (let i = 0; i < 110; i++) { d.set(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).normalize(); const r = 7 + Math.random() * 16; this.fx.mote(o.clone().addScaledVector(d, r), d.clone().multiplyScalar(-r / 0.9), 0.26, 0.95, i % 3 ? c : [2.1, 1.5, 0.6]); } this.fx.burst.pillar(me.clone(), 130, 8, c, 1.6); this.fx.burst.flash(o, 12, c, 0.9); }
}
