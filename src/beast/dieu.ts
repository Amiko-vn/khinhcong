import * as THREE from 'three';
import { clamp, damp } from '../core/noise';
import type { PalmKind } from '../player/palm';
import { Eagle, SPAN, type EagleArt } from './eagle';
import type { Rite } from './feats';
import { Foe, type Arena, type Lair } from './foe';
import { Cry } from './aura';
import { seaAt } from '../world/wild/regions';

const V = THREE.Vector3;
/** Xích Vũ Điêu. `see`: thấy người từ xa bao nhiêu; `leash`: đuổi xa ổ bao nhiêu thì bỏ; `aim`: lấy đà mấy giây; `dive`: tốc độ bổ nhào; `claw`, `flame`: sát thương vuốt và lông lửa; `rest`: bổ hụt thì đuối sức mấy giây. */
export const DIEU = { hp: 130, see: 46, leash: 130, aim: 0.85, dive: 33, claw: 20, flame: 9, rest: 1.7 };

export class Dieu extends Foe {
  readonly name = 'Xích Vũ Điêu'; private e: Eagle; private a0 = Math.random() * 6.28; private way = Math.random() < 0.5 ? 1 : -1; private hitYet = false; private shot = 0; private spin = 0; private turn = 0; private last = '';
  constructor(lair: Lair, home: THREE.Vector3, a: Arena, art: EagleArt) { super(lair, home, a); this.e = new Eagle(art); this.max = this.hp = DIEU.hp; this.pos.copy(home).add(new V(Math.cos(this.a0) * 18, 17, Math.sin(this.a0) * 18)); this.go('tuan'); }
  get group() { return this.e.group; }
  balls(): [THREE.Vector3, number, number][] { const s = new V(this.dir.z, 0, -this.dir.x).normalize(); return [[this.pos, 1.5, 1], [this.pos.clone().addScaledVector(s, SPAN * 0.5), 1.1, 1], [this.pos.clone().addScaledVector(s, -SPAN * 0.5), 1.1, 1]]; }
  calm() { if (this.dead) return; this.angry = this.danger = false; this.hp = this.max; this.go('tuan'); }

  protected readonly poised = 'rinh'; get maw() { return this.pos.clone().addScaledVector(this.dir.clone().normalize(), SPAN * 0.42); } get girth() { return 3; }
  /** Diễn tuyệt kỹ: vút lên cao, dang rộng cánh đứng giữa trời mà quạt lửa xuống. */
  protected stance(dt: number, r: Rite, t: number) { const p = this.a.chest, w = this.e.wing, g = this.e.glow, to = new V().subVectors(p, this.pos), back = to.clone().setY(0); back.setLength(clamp(back.length() - 11, -6, 6)); this.steer(back.addScaledVector(this.a.player.vel, 0.6).setY(clamp(p.y + 9.5 - this.pos.y, -7, 11)), 3.4, dt); this.dir.lerp(to.normalize(), damp(8, dt)); const hit = Math.max(0, Math.sin(t * 9)); w.beat = t < r.wind ? 1 : 0.55 + 0.45 * hit; w.rate = t < r.wind ? 12 : 9; w.rear = 0.7; w.fold = 0; g.uRage.value += (1 - g.uRage.value) * damp(10, dt); g.uHit.value *= 1 - damp(9, dt); this.e.feel.look = p; }

  think(dt: number) {
    const p = this.a.chest, to = new V().subVectors(p, this.pos), d = to.length(), w = this.e.wing, g = this.e.glow; this.t += dt; this.danger = false; let rage = 0;
    if (!this.dead && this.angry && p.distanceTo(this.home) > DIEU.leash) this.calm();
    switch (this.state) {
      case 'tuan': { // lượn vòng trên ổ
        this.a0 += dt * 0.55 * this.way; const q = this.home.clone().add(new V(Math.cos(this.a0) * 18, 17 + Math.sin(this.a0 * 1.7) * 3, Math.sin(this.a0) * 18)); this.steer(q.sub(this.pos).multiplyScalar(1.4).clampLength(0, 13), 2, dt); this.dir.copy(this.vel);
        const f = Math.sin(this.a0 * 2.3) > 0.35; w.beat = f ? 0.55 : 0.08; w.rate = f ? 6.5 : 2; w.fold = w.rear = 0;
        if (this.angry || this.sees(d, DIEU.see)) { this.angry = true; this.a.sound.screech(clamp(1 - d / 90, 0.2, 1)); this.go('rinh', 1.4); } break;
      }
      case 'rinh': { // bay vòng quanh người, canh lúc ra đòn
        this.a0 += dt * 0.95 * this.way; const q = p.clone().add(new V(Math.cos(this.a0) * 15, 8.5 + Math.sin(this.t * 2) * 1.2, Math.sin(this.a0) * 15)); this.steer(q.sub(this.pos).multiplyScalar(1.8).clampLength(0, 19).addScaledVector(this.a.player.vel, 0.55), 2.6, dt); this.dir.copy(this.vel); w.beat = 0.62; w.rate = 8; w.fold = 0; w.rear = 0;
        if (this.t > this.wait && d < 40) { const fire = this.last !== 'lua' && d > 9 && Math.random() < 0.45; this.last = fire ? 'lua' : 'bo'; this.go(fire ? 'phun' : 'ngam'); this.a.sound.screech(fire ? 0.5 : 0.9); this.shot = 0; } break;
      }
      case 'ngam': // ngửa người đập cánh tại chỗ, mắt khoá vào người
        this.danger = true; rage = clamp(this.t / 0.3, 0, 1); this.steer(new V(0, 2.2, 0).addScaledVector(this.a.player.vel, 0.6).addScaledVector(to, d > 24 ? 0.5 : -0.12), 4, dt); this.dir.copy(to); w.beat = 0.95; w.rate = 11; w.fold = 0; w.rear = 0.75;
        if (this.t > DIEU.aim) { const lead = p.clone().addScaledVector(this.a.player.vel, Math.min(0.55, d / DIEU.dive) * 0.8); this.vel.subVectors(lead, this.pos).normalize().multiplyScalar(DIEU.dive); this.hitYet = false; this.a.sound.whoosh(0.7); this.go('bo', clamp(d / DIEU.dive + 0.45, 0.7, 1.7)); } break;
      case 'bo': { // cụp cánh bổ nhào
        this.danger = true; rage = 1; const v = this.vel.clone().normalize(); if (d > 7) { const n = to.clone().divideScalar(d), a = v.angleTo(n); if (a < 0.9) v.lerp(n, Math.min(1, (0.75 * dt) / Math.max(a, 1e-3))).normalize(); } this.vel.copy(v).multiplyScalar(DIEU.dive); const h = this.a.world.raycast(this.pos, v, DIEU.dive * dt + 1.6); this.dir.copy(v); w.beat = 0.05; w.rate = 3; w.fold = 0.9; w.rear = 0;
        if (Math.random() < dt * 50) this.a.fx.mote(this.pos.clone().add(new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(3)), v.clone().multiplyScalar(6), 0.2, 0.6, [2.2, 0.7, 0.12]);
        if (!this.hitYet && d < 2.3) { this.hitYet = true; if (this.a.hit(DIEU.claw * this.fierce, this.pos, 13)) this.rip(p, 4.6, [2.3, 0.9, 0.2], this.way); }
        if (h) { this.vel.reflect(h.normal).multiplyScalar(0.3).setY(6); this.a.fx.puff(h.point, 22, { v: 5, size: 0.8, a: 0.25, life: 1 }); this.go('choang', 1.1); } else { this.pos.addScaledVector(this.vel, dt); if (this.pos.y < 1.5) this.go('duoi', DIEU.rest); else if (this.t > this.wait || (d > 6 && to.dot(v) < 0)) this.go('duoi', DIEU.rest); } break;
      }
      case 'duoi': // bổ hụt: lướt là là, đập cánh nặng nhọc, dễ bị đánh nhất
        this.steer(this.vel.clone().setY(0).normalize().multiplyScalar(6.5).setY(1.2), 2.2, dt, 2.2); this.dir.lerp(this.vel.lengthSq() > 1 ? this.vel.clone().normalize() : this.dir, damp(5, dt)); w.beat = 0.7; w.rate = 5.5; w.fold = 0; w.rear = 0.25; if (this.t > this.wait) this.go('rinh', 1.5 + Math.random() * 1.4); break;
      case 'phun': { // quạt ba chiếc lông lửa
        this.danger = this.t < 0.7; rage = clamp(this.t / 0.4, 0, 1) * 0.8; this.steer(new V(0, 0.8, 0).addScaledVector(this.a.player.vel, 0.6), 4, dt); this.dir.copy(to); w.beat = 0.9; w.rate = 10; w.rear = 0.6; w.fold = 0;
        if (this.shot < 3 && this.t > 0.6 + this.shot * 0.24) { this.shot++; const v = p.clone().addScaledVector(this.a.player.vel, Math.min(0.9, d / 25) * 0.75).sub(this.pos).normalize(); v.applyAxisAngle(new V(0, 1, 0), (this.shot - 2) * 0.09); this.a.shots.fire('lua', this.pos.clone().addScaledVector(v, 1.6), v.multiplyScalar(25), DIEU.flame * this.fierce); this.a.sound.whoosh(0.35); }
        if (this.t > 1.7) this.go('rinh', 1.2 + Math.random() * 1.4); break;
      }
      case 'choang': // choáng: rơi chao đảo rồi gượng bay lại
        this.vel.y -= 11 * dt; this.vel.multiplyScalar(1 - 0.9 * dt); this.steer(this.vel.clone(), 1, dt, 1.6); w.beat = 0.28; w.rate = 14; w.fold = 0.4; w.rear = 0.3; this.turn = Math.sin(this.t * 13) * 0.6 * Math.max(0, 1 - this.t / this.wait); if (this.t > this.wait) { this.turn = 0; this.go('rinh', 1.2); } break;
      case 'chet':
        this.vel.y -= 15 * dt; this.vel.multiplyScalar(1 - 0.5 * dt); { const h = this.a.world.raycast(this.pos, new V(0, -1, 0), 2 + Math.max(0, -this.vel.y * dt)); if (h || this.pos.y < seaAt(this.pos.x, this.pos.z) + 0.8) { this.vel.set(0, 0, 0); this.spin *= 0.9; } } this.pos.addScaledVector(this.vel, dt); this.turn += this.spin * dt; w.beat = 0.1; w.fold = 0.55; w.rear = 0; g.uDie.value = clamp((this.t - 0.35) / 1.5, 0, 1);
        if (g.uDie.value > 0 && Math.random() < dt * 60) this.a.fx.mote(this.pos.clone().add(new V((Math.random() - 0.5) * 6, Math.random() - 0.5, (Math.random() - 0.5) * 4)), new V(Math.random() - 0.5, 2 + Math.random() * 3, Math.random() - 0.5), 0.2, 1.1, [2.2, 0.8, 0.16]); if (this.t > 1.95) this.gone = true; break;
    }
    g.uRage.value += (rage - g.uRage.value) * damp(10, dt); g.uHit.value *= 1 - damp(9, dt); this.e.feel.look = this.angry && !this.dead ? p : null; // đã nổi giận thì mắt không rời người
  }
  protected flinch(kind: PalmKind, dir: THREE.Vector3) {
    this.e.glow.uHit.value = 1; const big = kind === 3 || kind === 5 || kind > 6, open = this.state === 'ngam' || this.state === 'phun'; // đang lấy đà mà trúng chưởng thì hỏng đòn
    if (big || open) { this.vel.copy(dir).multiplyScalar(kind === 5 ? 20 : kind > 6 ? 6 : 11).add(new V(0, 3, 0)); this.go('choang', kind === 5 || kind === 8 || kind === 10 ? 1.7 : 1.1); } else if (this.state !== 'bo') this.vel.addScaledVector(dir, 6);
  }
  protected fall() { this.e.glow.uHit.value = 1.4; this.spin = (Math.random() < 0.5 ? 1 : -1) * 6; this.vel.multiplyScalar(0.4).add(new V(0, 4, 0)); this.a.sound.screech(1); }
  show(dt: number, near: boolean) { this.e.group.visible = near; if (!near) return; this.e.pose(dt, this.pos, this.dir, this.turn); this.might(dt); }
  private cry = new Cry(); private due = 0;
  /** Khí thế: thét thì sóng khí bật khỏi mỏ; tàn lửa rơi từ hai cánh, nổi giận thì cháy bùng lên. */
  private might(dt: number) {
    const g = this.e.glow, r = g.uRage.value, fx = this.a.fx, d = this.pos.distanceTo(this.a.player.pos); if (d > 80 || g.uDie.value > 0) return; const f = this.dir.clone().normalize(); if (this.cry.update(dt, fx, r, this.pos.clone().addScaledVector(f, SPAN * 0.42), f, 1.9, [2.2, 0.8, 0.16])) this.blare(4.5, [2.2, 0.9, 0.25], 2);
    this.due += dt * (4 + 26 * r) * clamp(1.4 - d / 60, 0.2, 1); while (this.due >= 1) { this.due -= 1; const x = new V(Math.random() * 1.8 - 0.9, 0.05, -0.12 - Math.random() * 0.2).multiplyScalar(SPAN).applyQuaternion(this.e.group.quaternion).add(this.pos); fx.mote(x, new V((Math.random() - 0.5) * 0.8, 0.2 - Math.random() * 1.2, (Math.random() - 0.5) * 0.8), 0.06 + Math.random() * 0.08, 0.7 + Math.random() * 0.7, [2.2, 0.75, 0.14]); }
  }
}
