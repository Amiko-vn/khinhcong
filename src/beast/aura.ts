import * as THREE from 'three';
import { clamp } from '../core/noise';
import type { Effects } from '../core/fx';
import type { Quad } from './quad';
import { rnd } from './spring';

const V = THREE.Vector3;
export type Soul = 'ho' | 'ly' | 'loc' | 'lan';
/** Khí của từng loài: màu đốm sáng, màu hơi thở, và mỗi giây toả mấy đốm lúc yên, lúc nổi giận. */
const SOUL: Record<Soul, { hue: number[]; breath: [number, number, number]; calm: number; wrath: number }> = {
  ho: { hue: [0.16, 1.25, 1.7], breath: [0.46, 0.66, 0.74], calm: 3, wrath: 34 }, // quỷ hoả lam bốc trên bờm và sống lưng
  ly: { hue: [2.1, 0.62, 0.16], breath: [0.78, 0.58, 0.54], calm: 4, wrath: 30 }, // hồ hoả lượn quanh chót đuôi
  loc: { hue: [0.75, 1.55, 1.35], breath: [0.78, 0.86, 0.86], calm: 3.5, wrath: 6 }, // linh quang rơi từ gạc
  lan: { hue: [2.1, 1.05, 0.25], breath: [0.80, 0.62, 0.44], calm: 4, wrath: 30 }, // lửa vàng quanh bờm
};

/** Khí thế của một con thú: hơi thở phả ra theo đúng nhịp ngực, linh khí toả quanh mình, tiếng gầm dồn thành sóng, móng chạm đất thì nở hoa hay toé lửa. Gọi mỗi khung sau `Quad.pose`. */
export class Presence {
  private due = 0; private puffed = false; private roared = false; private blow = 0; private a = new V(); private b = new V(); private f = new V();
  constructor(private fx: Effects, private kind: Soul) {}
  update(dt: number, q: Quad, d: number) {
    if (d > 55 || q.glow.uDie.value > 0) return;
    const S = SOUL[this.kind], fx = this.fx, z = q.size, rage = q.glow.uRage.value, roar = q.act.roar, m = q.mouth, f = q.front(this.f), hue = S.hue;
    // hơi thở: mỗi lần ngực xẹp xuống thì phả ra một làn; mệt hay giận thì phả mạnh
    const out = q.exhale > 0.75; if (out && !this.puffed && d < 26 && (q.effort > 0.12 || rage > 0.15 || this.kind === 'ho' || this.kind === 'lan')) { const k = clamp(0.25 + q.effort + rage * 0.6, 0, 1); fx.puff(m, 2 + Math.round(k * 2), { v: 0.25, up: 0.35, size: (0.10 + 0.10 * k) * z * 0.5, a: 0.10 + 0.16 * k, life: 0.7, c: S.breath, dir: this.a.copy(f).multiplyScalar(0.9 + 1.6 * k) }); } this.puffed = out;
    // tiếng gầm: một vòng sóng khí bật ra từ miệng, bụi dưới chân bị thổi dạt, rồi hơi nóng phun theo suốt tiếng gầm
    if (roar > 0.55 && !this.roared) { this.roared = true; this.blow = 0.8; const p = this.a.copy(m).addScaledVector(f, 0.35 * z * 0.4); fx.ring(p, 1.5 * z, f, [hue[0] * 0.6 + 0.3, hue[1] * 0.6 + 0.3, hue[2] * 0.6 + 0.3]); fx.ring(p.clone().addScaledVector(f, 0.4 * z), 0.9 * z, f, [1, 1, 1]); fx.puff(this.b.copy(q.group.position), 22, { v: 6, up: 1.2, size: 0.75, a: 0.24, life: 0.9, r: 0.45 * z }); } else if (roar < 0.2) this.roared = false;
    if (this.blow > 0) { this.blow -= dt; if (Math.random() < dt * 60) fx.mote(m, this.a.copy(f).multiplyScalar(rnd(6, 12)).add(this.b.set(rnd(-2, 2), rnd(-1.5, 2), rnd(-2, 2))), 0.05 * z, 0.45, hue); }
    // linh khí quanh mình
    this.due += dt * (S.calm + (S.wrath - S.calm) * rage) * clamp(1.4 - d / 45, 0.2, 1);
    while (this.due >= 1) {
      this.due -= 1; const p = this.a, v = this.b;
      if (this.kind === 'ho') { q.at([1, 2, 3, 4][Math.floor(Math.random() * 4)], p); p.x += rnd(-0.12, 0.12) * z; p.z += rnd(-0.12, 0.12) * z; p.y += rnd(0.06, 0.18) * z; v.set(rnd(-0.3, 0.3), rnd(0.8, 2.2) * (0.6 + rage), rnd(-0.3, 0.3)); fx.mote(p, v, rnd(0.022, 0.045) * z, rnd(0.6, 1.2), hue); }
      else if (this.kind === 'ly') { q.at(26, p); p.x += rnd(-0.3, 0.3) * z; p.y += rnd(-0.1, 0.35) * z; p.z += rnd(-0.3, 0.3) * z; v.set(rnd(-0.5, 0.5), rnd(0.3, 1.1), rnd(-0.5, 0.5)); fx.mote(p, v, rnd(0.018, 0.04) * z, rnd(0.9, 1.7), hue); }
      else if (this.kind === 'loc') { q.at(5, p); p.x += rnd(-0.3, 0.3) * z; p.y += rnd(0.1, 0.45) * z; p.z += rnd(-0.2, 0.2) * z; v.set(rnd(-0.2, 0.2), rnd(-0.55, -0.15), rnd(-0.2, 0.2)); fx.mote(p, v, rnd(0.018, 0.034) * z, rnd(1.4, 2.4), Math.random() < 0.3 ? [1.7, 1.05, 1.15] : hue); }
      else { q.at(Math.random() < 0.6 ? 4 : 5, p); p.x += rnd(-0.2, 0.2) * z; p.y += rnd(-0.1, 0.25) * z; p.z += rnd(-0.2, 0.2) * z; v.set(rnd(-0.4, 0.4), rnd(0.7, 1.7), rnd(-0.4, 0.4)); fx.mote(p, v, rnd(0.016, 0.036) * z, rnd(0.6, 1.1), hue); }
    }
    // dấu chân
    if (d < 30 && (this.kind === 'loc' || this.kind === 'lan')) for (const s of q.steps) { if (this.kind === 'loc') for (let i = 0; i < 3; i++) fx.mote(this.a.copy(s).add(this.b.set(rnd(-0.15, 0.15), 0.06, rnd(-0.15, 0.15))), this.b.set(rnd(-0.3, 0.3), rnd(0.3, 0.8), rnd(-0.3, 0.3)), 0.07, 1.1, i ? hue : [1.8, 1.0, 1.2]); else for (let i = 0; i < 4; i++) fx.mote(this.a.copy(s).add(this.b.set(0, 0.06, 0)), this.b.set(rnd(-0.9, 0.9), rnd(0.5, 1.6), rnd(-0.9, 0.9)), 0.06, 0.45, hue); }
  }
}
