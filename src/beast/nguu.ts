import * as THREE from 'three';
import { clamp, damp } from '../core/noise';
import type { Hue } from '../core/burst';
import type { PalmKind } from '../player/palm';
import type { Arena, Lair } from './foe';
import type { QuadArt } from './quad';
import { BREED, Thu, type Mood } from './thu';

const V = THREE.Vector3, rnd = (a: number, b: number) => a + Math.random() * (b - a), turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Lôi Giác Ngưu. `paw`: cào đất mấy giây trước khi húc; `rush`: tốc độ húc, `bend`: lúc húc bẻ lái được mấy radian mỗi giây; `horn`, `bolt`, `toss`: sát thương húc, sét, hất sừng; `daze`: húc vào đá thì choáng mấy giây. */
export const NGUU = { hp: 300, see: 54, leash: 210, paw: 1.05, rush: 31, bend: 0.5, horn: 32, bolt: 18, toss: 20, daze: 2.6, rest: 1.5 };
const VIO: Hue = [1.15, 0.55, 2.4];

export class Nguu extends Thu {
  readonly hue = VIO; private done = 0; private runs = 0; private way = Math.random() < 0.5 ? 1 : -1; private last = ''; private go3 = new V(0, 0, 1); private far = 0; private bolts: { p: THREE.Vector3; t: number }[] = []; private z: number; private spark = 0; private hoof = 0;
  constructor(lair: Lair, home: THREE.Vector3, a: Arena, art: QuadArt) { super(lair, home, a, art, { ...BREED.nguu, size: BREED.nguu.size * (lair.big ?? 1) }); this.z = this.breed.size; this.max = this.hp = NGUU.hp; this.go('tuan', 1); }
  protected readonly moods: Mood[] = ['cao', 'ngo', 'hit'];  protected readonly poised = 'vong';
  get name() { return (this.lair.big ?? 1) > 1.15 ? 'Lôi Giác Ngưu Vương' : 'Lôi Giác Ngưu'; }
  private get wild() { return this.hp < this.max * 0.5; }
  calm() { super.calm(); this.bolts.length = 0; }
  /** Sét đánh xuống `p` sau một nhịp báo trước. */
  private strike(p: THREE.Vector3, late: number) { const q = p.clone(); q.y = this.floor(q.setY(q.y + 2)); this.bolts.push({ p: q, t: late }); this.a.perils?.zone('cot', q, 2.5, late, NGUU.bolt * this.fierce, VIO, null, 'chien'); }
  private storm(dt: number) { for (const b of this.bolts) { b.t -= dt; if (b.t > 0) continue; const B = this.a.fx.burst, top = b.p.clone().add(new V(rnd(-7, 7), 46, rnd(-7, 7))); B.arc(top, b.p.clone(), 0.5, VIO, 0.36, 0.13, 3); B.arc(top, b.p.clone(), 0.22, [2.6, 2.4, 3], 0.22, 0.16, 1); this.a.sound.thunder(0.35 * clamp(1.3 - b.p.distanceTo(this.a.chest) / 60, 0.1, 1), 0); } this.bolts = this.bolts.filter(b => b.t > 0); }
  /** Lấy đà húc: thẳng tới chỗ người sẽ tới, quá đi một đoạn. */
  private charge() { const p = this.a.chest, v = this.a.player.vel, d = p.distanceTo(this.pos), T = Math.min(0.9, d / NGUU.rush); this.go3.copy(p).addScaledVector(v, T * 0.75).setY(p.y - 1 + v.y * T * 0.3).sub(this.pos).normalize(); this.far = clamp(d / NGUU.rush + 0.42, 0.7, 2); this.done = 0; this.a.sound.whoosh(1); this.a.sound.thud(0.7); this.a.fx.puff(this.pos, 22, { v: 6, up: 2, size: 1.2, a: 0.32, life: 1.1, c: [0.52, 0.44, 0.34] }); this.go('huc'); }
  think(dt: number) {
    const p = this.a.chest, pl = this.a.player, to = p.clone().sub(this.pos), d = Math.hypot(to.x, to.z), dist = to.length(), q = this.q, A = q.act, z = this.z, fx = this.a.fx; this.t += dt; this.danger = false; let rage = this.wild && this.angry ? 0.3 : 0; const chase = p.y - 1.1; this.storm(dt);
    if (!this.dead && this.angry && p.distanceTo(this.home) > NGUU.leash) this.calm();
    switch (this.state) {
      case 'tuan': this.quiet(); if (this.spd < 0.3 && this.wait > 3 && this.t > 0.6 && this.t < this.wait - 0.8) A.graze = 1; this.roam(dt, 2.2, 20); if (this.angry || this.sees(dist, NGUU.see)) { this.angry = true; this.a.sound.bellow(clamp(1.1 - dist / 90, 0.3, 1)); this.go('gam', 1.4); } break;
      case 'gam': this.quiet(); q.look = p; A.roar = this.t < 0.9 ? 1 : 0; A.butt = this.t > 0.9 ? 0.6 : 0; rage = 0.7; this.run(new V(), 6, dt, chase, this.yawTo(p)); if (this.t > this.wait) this.go('vong', 0.5); break;
      case 'vong': { // chạy vòng giữ khoảng cách, canh đường húc
        this.quiet(); q.look = p; const r = 21, a = Math.atan2(this.pos.x - p.x, this.pos.z - p.z) + this.way * 0.5, w = new V(p.x + Math.sin(a) * r, 0, p.z + Math.cos(a) * r).sub(this.pos).setY(0); this.run(w.normalize().multiplyScalar(d > 34 ? 17 : 9.5).addScaledVector(pl.vel, 0.4), 2.8, dt, chase);
        if (dist < z * 1.05) { this.done = 0; this.go('hat'); break; } if (this.t < this.wait || dist > 46) break; const k = this.last === 'dam' || Math.random() < 0.66 ? 'cao' : 'dam'; this.last = k; this.done = this.runs = 0; if (Math.random() < 0.45) this.way = -this.way; if (k === 'dam') this.a.sound.bellow(0.6); this.go(k); break;
      }
      case 'cao': { // cúi đầu cào đất, sét chạy giữa hai sừng
        const T = this.runs ? 0.5 : NGUU.paw; this.danger = true; rage = clamp(this.t / 0.4, 0, 1); q.look = p; A.butt = 1; A.paw = this.runs ? 0.4 : 1; A.crouch = 0.2; this.run(new V(), 7, dt, chase, this.yawTo(p)); if ((this.hoof -= dt) < 0) { this.hoof = 0.35; this.a.sound.thud(0.16); fx.puff(q.at(9), 5, { v: 2, up: 1.6, size: 0.7, a: 0.3, c: [0.52, 0.44, 0.34], dir: this.dir.clone().multiplyScalar(-4) }); } this.horns(dt, 26);
        if (this.t > T) this.charge(); break;
      }
      case 'huc': { // húc thẳng một mạch; dụ cho húc vào đá thì nó choáng
        this.danger = true; rage = 1; A.butt = 0.85; q.look = null; const n = to.clone().divideScalar(dist || 1), an = this.go3.angleTo(n), sp = NGUU.rush * (this.wild ? 1.1 : 1) * clamp(0.35 + this.t * 3.2, 0, 1); if (dist > 8 && an < 1.1 && an > 1e-3) this.go3.lerp(n, Math.min(1, (NGUU.bend * dt) / an)).normalize(); this.vel.copy(this.go3).multiplyScalar(sp); const h = this.a.world.raycast(this.pos.clone().setY(this.pos.y + z * 0.42), this.go3, sp * dt + z * 0.5);
        if (h && Math.abs(h.normal.y) < 0.55) { fx.puff(h.point, 40, { v: 8, up: 4, size: 1.3, a: 0.34, life: 1.3 }); fx.ring(h.point, 6, h.normal); this.a.sound.thud(1); this.vel.reflect(h.normal).multiplyScalar(0.22).setY(0); this.quiet(); this.go('choang', NGUU.daze); break; }
        const g = this.floor(this.pos); this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; const g2 = this.floor(this.pos), air = this.pos.y - g > 2.2 || chase - g2 > 5; this.fly = air ? 1 : 0; this.pos.y = air ? Math.max(g2, this.pos.y + this.vel.y * dt) : g2 > this.pos.y ? g2 : Math.max(g2, this.pos.y - 26 * dt); this.face(Math.atan2(this.vel.x, this.vel.z), dt, 10); this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.spd = sp; this.horns(dt, 40);
        if (Math.random() < dt * 45) fx.puff(this.pos, 2, { v: 2.5, up: 1.6, size: 1, a: air ? 0.16 : 0.32, life: 1, c: air ? [0.42, 0.36, 0.62] : [0.52, 0.44, 0.34] }); fx.mote(this.pos.clone().add(new V(rnd(-0.8, 0.8), rnd(0.1, 0.6), rnd(-0.8, 0.8))), this.vel.clone().multiplyScalar(0.05).setY(rnd(0, 2)), 0.13, 0.5, VIO);
        if (!this.done && Math.min(q.at(5).distanceTo(p), q.at(2).distanceTo(p) - 0.6) < z * 0.44) { this.done = 1; if (this.a.hit(NGUU.horn * this.fierce, this.pos, 21)) { fx.burst.flash(p.clone(), 5, VIO, 0.25); fx.burst.arc(q.at(5), p.clone(), 0.3, VIO, 0.3); this.a.brush?.crack(this.pos.clone(), 2.4, VIO); } }
        if (this.t > this.far || (dist > 8 && n.dot(this.go3) < -0.1)) { this.runs++; this.go('phanh', 0.55); } break;
      }
      case 'phanh': { // ghì chân phanh lại, bụi cuốn mù
        this.quiet(); q.look = p; A.crouch = 0.5; A.butt = 0.3; const f = new V(this.dir.x, 0, this.dir.z); this.run(f.multiplyScalar(12 * Math.max(0, 1 - this.t / this.wait)), 4, dt, this.fly ? chase : null); if (!this.fly && Math.random() < dt * 60) fx.puff(this.pos, 3, { v: 3, up: 1.4, size: 1.1, a: 0.3, c: [0.52, 0.44, 0.34] }); if (this.t > this.wait) { if (this.runs < (this.wild ? 3 : 1) && dist < 46) this.go('quay'); else this.go('nghi', NGUU.rest); } break;
      }
      case 'quay': this.quiet(); q.look = p; rage = 0.6; A.butt = 0.4; this.run(to.clone().setY(0).normalize().multiplyScalar(4), 5, dt, this.fly ? chase : null, this.yawTo(p)); if ((Math.abs(turn(this.yawTo(p) - this.yaw)) < 0.25 && this.t > 0.2) || this.t > 0.9) this.go('cao'); break;
      case 'dam': { // chồm lên giậm: sét đuổi theo chân người
        const T = 0.75, n = this.wild ? 8 : 5; this.danger = this.t < T + 0.6; rage = clamp(this.t / 0.5, 0, 1); q.look = p; A.rear = this.t < T ? 0.95 : 0; A.roar = this.t > T && this.t < T + 0.8 ? 0.7 : 0; this.run(new V(), 6, dt, this.fly ? chase : null, this.yawTo(p)); this.horns(dt, 34);
        if (!this.done && this.t > T + 0.12) { this.done = 1; this.a.sound.thud(0.9); this.a.brush?.crack(this.pos, z * 0.8, VIO); this.a.perils?.ring(this.pos.clone().setY(this.pos.y + 0.1), 11, 13, NGUU.toss * 0.6 * this.fierce, VIO); fx.puff(this.pos, 26, { v: 7, up: 2.4, size: 1.2, a: 0.32, life: 1.1, c: [0.52, 0.44, 0.34] }); }
        while (this.done && this.done <= n && this.t > T + 0.1 + this.done * 0.24) { const i = this.done++; this.strike(p.clone().addScaledVector(pl.vel, i % 2 ? 0.75 : 0.3).add(new V(i % 3 ? rnd(-3.5, 3.5) : 0, 0, i % 3 ? rnd(-3.5, 3.5) : 0)), 0.8); } if (this.t > T + n * 0.24 + 0.6) { this.quiet(); this.go('vong', rnd(0.7, 1.4)); } break;
      }
      case 'hat': { // người đứng sát thì hất sừng
        this.danger = true; rage = 0.9; q.look = this.t < 0.3 ? p : null; A.butt = this.t < 0.32 ? 1 : 0; A.roar = this.t > 0.32 && this.t < 0.6 ? 0.9 : 0; A.rear = this.t > 0.32 && this.t < 0.55 ? 0.25 : 0; this.run(to.clone().setY(0).normalize().multiplyScalar(this.t > 0.2 && this.t < 0.45 ? 8 : 0), 8, dt, chase, this.yawTo(p));
        if (!this.done && this.t > 0.36) { this.done = 1; const c = this.pos.clone().addScaledVector(this.dir, z * 0.7).setY(this.pos.y + z * 0.55); fx.burst.slash(c, z * 1.3, VIO, 0.3); this.a.sound.whoosh(0.8); if (dist < z * 1.25 && to.dot(this.dir) > 0) this.a.hit(NGUU.toss * this.fierce, this.pos, 17); } if (this.t > 0.95) { this.quiet(); this.go('vong', rnd(0.4, 0.9)); } break;
      }
      case 'nghi': this.quiet(); q.look = p; q.effort = Math.max(q.effort, 0.7); this.run(new V(), 4, dt, this.fly ? chase : null); if (this.t > this.wait) this.go('vong', rnd(0.6, 1.4)); break;
      case 'choang': this.quiet(); q.look = null; A.crouch = 0.6 * Math.max(0, 1 - this.t / this.wait); A.graze = 0.35 * Math.max(0, 1 - this.t / this.wait); this.run(new V(), 2.5, dt, this.fly ? this.pos.y - 1 : null, this.yaw); if (Math.random() < dt * 14) { const a = this.t * 7; fx.mote(q.at(5).add(new V(Math.cos(a) * 0.8, z * 0.16, Math.sin(a) * 0.8)), new V(0, 0.4, 0), 0.14, 0.5, [2, 1.7, 0.7]); } if (this.t > this.wait) this.go('vong', 0.6); break;
      case 'chet': this.die(dt); break;
    }
    this.settle(dt, rage);
  }
  /** Tia sét nhảy giữa hai chót sừng. */
  private horns(dt: number, many: number) { if (this.pos.distanceTo(this.a.chest) > 70 || (this.spark -= dt * many) > 0) return; this.spark = rnd(1, 4); const [a, b] = HORNS.map(h => this.q.tip(h)); this.a.fx.burst.arc(a, b, 0.09, VIO, 0.16, 0.22, 1); if (Math.random() < 0.3) this.a.fx.burst.flash(Math.random() < 0.5 ? a : b, 1.4, VIO, 0.12); }
  protected tread(d: number) { if (d < 70) for (const s of this.q.steps) { if (this.spd > 5 && !this.fly) this.a.fx.puff(s, 5, { v: 2, up: 1.3, size: 0.8, a: 0.28, life: 0.9, c: [0.52, 0.44, 0.34] }); if (d < 34) this.a.sound.thud(0.03 + 0.09 * clamp(this.spd / 14, 0, 1)); if (this.angry && Math.random() < 0.5) this.a.fx.mote(s, new V(rnd(-1, 1), rnd(1, 2.5), rnd(-1, 1)), 0.09, 0.4, VIO); } }
  protected flinch(kind: PalmKind, dir: THREE.Vector3) { this.q.glow.uHit.value = 1; const top = kind === 5 || kind === 8 || kind === 10, open = this.state === 'cao' || (this.state === 'dam' && !this.done); if (this.state === 'huc' && !top) return; if ((top || (open && (kind === 3 || kind > 6))) && this.daze(kind)) { this.a.sound.bellow(0.5); this.vel.copy(dir).setY(0).multiplyScalar(9); this.go('choang', kind === 8 || kind === 10 ? 2 : 1.4); } else this.vel.addScaledVector(dir, 1.2).setY(0); }
  protected fall() { this.q.glow.uHit.value = 1.4; this.bolts.length = 0; this.a.sound.bellow(1); this.vel.multiplyScalar(0.3); }
}
/** Hai chót sừng trên khối đầu gốc; đo sau khi dựng khối. */
export const HORNS: [number, number, number][] = [[0.146, 0.848, 0.336], [-0.146, 0.848, 0.336]];
