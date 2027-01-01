import * as THREE from 'three';
import { clamp } from '../core/noise';
import type { Effects } from '../core/fx';
import type { Quad } from './quad';
import { rnd } from './spring';

const V = THREE.Vector3;
export type Soul = 'ho' | 'ly' | 'loc' | 'lan' | 'lang' | 'hung' | 'nguu' | 'quy' | 'vien' | 'nghe' | 'cungky' | 'daongot' | 'thaothiet' | 'hondon' | 'bho' | 'tho' | 'hvu';
/** Khí của từng loài: màu đốm sáng, màu hơi thở, và mỗi giây toả mấy đốm lúc yên, lúc nổi giận. */
const SOUL: Record<Soul, { hue: number[]; breath: [number, number, number]; calm: number; wrath: number }> = {
  ho: { hue: [0.16, 1.25, 1.7], breath: [0.46, 0.66, 0.74], calm: 3, wrath: 34 }, // quỷ hoả lam bốc trên bờm và sống lưng
  ly: { hue: [2.1, 0.62, 0.16], breath: [0.78, 0.58, 0.54], calm: 4, wrath: 30 }, // hồ hoả lượn quanh chót đuôi
  loc: { hue: [0.75, 1.55, 1.35], breath: [0.78, 0.86, 0.86], calm: 3.5, wrath: 6 }, // linh quang rơi từ gạc
  lan: { hue: [2.1, 1.05, 0.25], breath: [0.80, 0.62, 0.44], calm: 4, wrath: 30 }, // lửa vàng quanh bờm
  lang: { hue: [2.1, 0.16, 0.12], breath: [0.66, 0.50, 0.50], calm: 1.5, wrath: 24 }, // huyết khí bốc từ sống lưng
  hung: { hue: [0.7, 1.35, 1.9], breath: [0.84, 0.94, 1.04], calm: 5, wrath: 20 }, // hàn khí chảy từ vai xuống đất
  nguu: { hue: [1.15, 0.55, 2.4], breath: [0.62, 0.58, 0.68], calm: 3, wrath: 30 }, // tia sét lách tách trên vai
  quy: { hue: [0.6, 1.6, 0.6], breath: [0.62, 0.72, 0.60], calm: 4, wrath: 20 }, // bào tử linh chi lơ lửng trên mai
  vien: { hue: [0.9, 1.45, 2.1], breath: [0.84, 0.90, 0.98], calm: 1.5, wrath: 26 }, // kiếm khí bạc toả từ lưng
  bho: { hue: [1.2, 1.55, 2.0], breath: [0.88, 0.92, 0.98], calm: 2, wrath: 32 }, // gió bạc sắc như đao quanh vai
  tho: { hue: [1.5, 1.15, 2.2], breath: [0.86, 0.80, 0.90], calm: 5, wrath: 30 }, // hồ hoả tím ngọc quanh chín đuôi
  hvu: { hue: [0.35, 1.45, 1.55], breath: [0.66, 0.82, 0.86], calm: 4, wrath: 20 }, // hơi nước bắc hải trên mai
  nghe: { hue: [2.1, 1.3, 0.35], breath: [0.84, 0.72, 0.50], calm: 5, wrath: 34 }, // khói hương vàng quấn quanh bờm
  cungky: { hue: [0.35, 1.95, 0.95], breath: [0.50, 0.72, 0.60], calm: 6, wrath: 44 }, daongot: { hue: [2.3, 0.85, 0.2], breath: [0.80, 0.56, 0.40], calm: 6, wrath: 44 }, // phong linh lục, lửa đất cam
  thaothiet: { hue: [0.3, 1.45, 2.3], breath: [0.54, 0.66, 0.80], calm: 6, wrath: 44 }, hondon: { hue: [1.45, 0.45, 2.1], breath: [0.24, 0.16, 0.32], calm: 9, wrath: 54 }, // điện lam trên hoa văn đồng, sương tím hỗn mang
};

/** Tiếng gầm thành hình: vừa cất tiếng thì một vòng sóng khí bật khỏi miệng, rồi linh khí phun theo suốt tiếng gầm. */
export class Cry {
  private on = false; private left = 0; private a = new V(); private b = new V();
  /** `loud`: đang gầm to cỡ nào (0 tới 1); `m`, `f`: miệng và hướng mặt; `size`: cỡ con thú (mét). Trả về true đúng khung hình bật tiếng. */
  update(dt: number, fx: Effects, loud: number, m: THREE.Vector3, f: THREE.Vector3, size: number, hue: number[], many = 60) {
    let burst = false;
    if (loud > 0.55 && !this.on) { this.on = burst = true; this.left = 0.8; const c = (k: number) => hue[k] * 0.6 + 0.3; fx.ring(this.a.copy(m).addScaledVector(f, 0.14 * size), 1.5 * size, f, [c(0), c(1), c(2)]); fx.ring(this.b.copy(m).addScaledVector(f, 0.54 * size), 0.9 * size, f, [1, 1, 1]); } else if (loud < 0.2) this.on = false;
    if (this.left > 0) { this.left -= dt; if (Math.random() < dt * many) fx.mote(m, this.a.copy(f).multiplyScalar(rnd(6, 12)).add(this.b.set(rnd(-2, 2), rnd(-1.5, 2), rnd(-2, 2))), 0.05 * size, 0.45, hue); }
    return burst;
  }
}

/** Khí thế của một con thú: hơi thở phả ra theo đúng nhịp ngực, linh khí toả quanh mình, tiếng gầm dồn thành sóng, móng chạm đất thì nở hoa hay toé lửa. Gọi mỗi khung sau `Quad.pose`. */
export class Presence {
  private el = new V(); private er = new V(); private due = 0; private puffed = false; private cry = new Cry(); private a = new V(); private b = new V(); private f = new V();
  constructor(private fx: Effects, private kind: Soul) {}
  update(dt: number, q: Quad, d: number) {
    if (d > (q.size > 6.5 ? 110 : 55) || q.glow.uDie.value > 0) return false;
    const S = SOUL[this.kind], fx = this.fx, z = q.size, rage = q.glow.uRage.value; if (q.face) { const F = q.face, E = F.spec.eyes[0]; this.fx.gaze.feed(this, F.eye(0, q.headBone, this.el), F.eye(1, q.headBone, this.er), F.fury * (1 - F.shut), E.w * z, F.spec.glow as [number, number, number]); } const big = this.kind === 'cungky' || this.kind === 'daongot' || this.kind === 'thaothiet' || this.kind === 'hondon', roar = q.act.roar, m = q.mouth, f = q.front(this.f), hue = S.hue;
    // hơi thở: mỗi lần ngực xẹp xuống thì phả ra một làn; mệt hay giận thì phả mạnh
    const out = q.exhale > 0.75; if (out && !this.puffed && d < 26 && (q.effort > 0.12 || rage > 0.15 || this.kind !== 'ly' && this.kind !== 'tho' && this.kind !== 'loc')) { const k = clamp(0.25 + q.effort + rage * 0.6, 0, 1); fx.puff(m, 2 + Math.round(k * 2), { v: 0.25, up: 0.35, size: (0.10 + 0.10 * k) * z * 0.5, a: 0.10 + 0.16 * k, life: 0.7, c: S.breath, dir: this.a.copy(f).multiplyScalar(0.9 + 1.6 * k) }); } this.puffed = out;
    // tiếng gầm: bụi dưới chân bị thổi dạt ra
    const loud = this.cry.update(dt, fx, roar, m, f, z, hue); if (loud) fx.puff(this.b.copy(q.group.position), 22, { v: 6, up: 1.2, size: 0.75, a: 0.24, life: 0.9, r: 0.45 * z });
    // linh khí quanh mình
    this.due += dt * (S.calm + (S.wrath - S.calm) * rage) * clamp(1.4 - d / 45, 0.2, 1);
    while (this.due >= 1) {
      this.due -= 1; const p = this.a, v = this.b;
      if (this.kind === 'quy' || this.kind === 'hvu') { q.at(1, p); p.x += rnd(-0.34, 0.34) * z; p.z += rnd(-0.34, 0.34) * z; p.y += rnd(0.12, 0.24) * z; fx.mote(p, v.set(rnd(-0.3, 0.3), rnd(0.2, 0.8), rnd(-0.3, 0.3)), rnd(0.010, 0.020) * z, rnd(1.6, 2.8), this.kind === 'quy' && Math.random() < 0.35 ? [2.0, 1.3, 0.4] : hue); }
      else if (this.kind === 'ho' || this.kind === 'bho' || this.kind === 'lang' || this.kind === 'vien' || big) { q.at([1, 2, 3, 4][Math.floor(Math.random() * 4)], p); p.x += rnd(-0.12, 0.12) * z; p.z += rnd(-0.12, 0.12) * z; p.y += rnd(0.06, 0.18) * z; v.set(rnd(-0.3, 0.3), rnd(0.8, 2.2) * (0.6 + rage), rnd(-0.3, 0.3)); fx.mote(p, v, rnd(0.022, 0.045) * z, rnd(0.6, 1.2), hue); }
      else if (this.kind === 'ly' || this.kind === 'tho') { q.at(26, p); p.x += rnd(-0.3, 0.3) * z; p.y += rnd(-0.1, 0.35) * z; p.z += rnd(-0.3, 0.3) * z; v.set(rnd(-0.5, 0.5), rnd(0.3, 1.1), rnd(-0.5, 0.5)); fx.mote(p, v, rnd(0.018, 0.04) * z, rnd(0.9, 1.7), hue); }
      else if (this.kind === 'loc') { q.at(5, p); p.x += rnd(-0.3, 0.3) * z; p.y += rnd(0.1, 0.45) * z; p.z += rnd(-0.2, 0.2) * z; v.set(rnd(-0.2, 0.2), rnd(-0.55, -0.15), rnd(-0.2, 0.2)); fx.mote(p, v, rnd(0.018, 0.034) * z, rnd(1.4, 2.4), Math.random() < 0.3 ? [1.7, 1.05, 1.15] : hue); }
      else if (this.kind === 'hung') { q.at(Math.random() < 0.6 ? 2 : 3, p); p.x += rnd(-0.25, 0.25) * z; p.y += rnd(0.0, 0.2) * z; p.z += rnd(-0.25, 0.25) * z; if (Math.random() < 0.3) fx.puff(p, 1, { v: 0.5, up: -0.9, size: 0.22 * z, a: 0.10, life: 1.6, c: S.breath }); else fx.mote(p, v.set(rnd(-0.4, 0.4), rnd(-0.9, -0.2), rnd(-0.4, 0.4)), rnd(0.010, 0.020) * z, rnd(1.2, 2.2), hue); }
      else if (this.kind === 'nguu') { q.at(Math.random() < 0.7 ? 2 : 3, p); p.x += rnd(-0.22, 0.22) * z; p.y += rnd(-0.05, 0.22) * z; p.z += rnd(-0.22, 0.22) * z; if (rage > 0.3 && Math.random() < 0.16) fx.burst.arc(p.clone(), p.clone().add(v.set(rnd(-0.3, 0.3) * z, rnd(-0.25, 0.25) * z, rnd(-0.3, 0.3) * z)), 0.05, S.hue as [number, number, number], 0.14, 0.24); else fx.mote(p, v.set(rnd(-1.4, 1.4), rnd(0.2, 1.8), rnd(-1.4, 1.4)), rnd(0.010, 0.022) * z, rnd(0.25, 0.6), hue); }
      else { q.at(Math.random() < 0.6 ? 4 : 5, p); p.x += rnd(-0.2, 0.2) * z; p.y += rnd(-0.1, 0.25) * z; p.z += rnd(-0.2, 0.2) * z; v.set(rnd(-0.4, 0.4), rnd(0.7, 1.7), rnd(-0.4, 0.4)); fx.mote(p, v, rnd(0.016, 0.036) * z, rnd(0.6, 1.1), hue); }
    }
    // dấu chân
    if (d < 30 && (this.kind === 'loc' || this.kind === 'lan')) for (const s of q.steps) { if (this.kind === 'loc') for (let i = 0; i < 3; i++) fx.mote(this.a.copy(s).add(this.b.set(rnd(-0.15, 0.15), 0.06, rnd(-0.15, 0.15))), this.b.set(rnd(-0.3, 0.3), rnd(0.3, 0.8), rnd(-0.3, 0.3)), 0.07, 1.1, i ? hue : [1.8, 1.0, 1.2]); else for (let i = 0; i < 4; i++) fx.mote(this.a.copy(s).add(this.b.set(0, 0.06, 0)), this.b.set(rnd(-0.9, 0.9), rnd(0.5, 1.6), rnd(-0.9, 0.9)), 0.06, 0.45, hue); }
    return loud;
  }
}
