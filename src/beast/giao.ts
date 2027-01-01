import * as THREE from 'three';
import { clamp, damp, mix } from '../core/noise';
import type { PalmKind } from '../player/palm';
import { Dragon, LONG, type DragonArt } from './dragon';
import type { Rite } from './feats';
import { Foe, type Arena, type Lair } from './foe';
import { Cry } from './aura';

const V = THREE.Vector3;
/** Bích Thuỷ Giao. `roar`: gầm lấy đà mấy giây trước khi húc; `rush`: tốc độ húc; `horn`, `pearl`, `crush`: sát thương húc, thuỷ châu, siết vòng; `coil`: bán kính vòng siết, `tight`: siết mấy giây; `rest`: húc hụt thì khựng mấy giây. */
export const GIAO = { hp: 980, see: 58, leash: 170, roar: 1.05, rush: 31, horn: 34, pearl: 14, crush: 38, coil: 9, tight: 2.5, rest: 2.1 };

export class Giao extends Foe {
  readonly name = 'Bích Thuỷ Giao'; readonly body: Dragon; private a0 = Math.random() * 6.28; private way = 1; private hitYet = false; private n = 0; private bag: string[] = []; private mid = new V(); private seen = new V(0, 0, 1);
  constructor(lair: Lair, home: THREE.Vector3, a: Arena, art: DragonArt) { super(lair, home, a); this.body = new Dragon(art, a.world); this.max = this.hp = GIAO.hp; this.pos.copy(home).add(new V(Math.sin(this.a0) * 15, 9, Math.cos(this.a0) * 15)); this.rest(); this.go('canh'); }
  /** Nằm cuộn quanh ổ, từ chỗ cái đầu đang ở. */
  private rest() { const h = this.home, y = Math.atan2(this.pos.x - h.x, this.pos.z - h.z); this.body.coil(new V(h.x, this.pos.y, h.z), y, 15, this.way); this.pos.copy(this.body.chain[0]); this.was.copy(this.pos); }
  private was = new V(); private wide = 1.6; private shown = true;
  /** Giữ cái đầu ở ngoài đất đá: vướng vách thì trượt theo mặt vách chứ không chui vào. */
  private clear(dt: number) {
    const W = this.a.world, p = this.pos, o = p.clone(), low = this.state === 'choang' || this.state === 'chet'; this.wide = mix(this.wide, low ? 0.95 : 1.6, damp(3, dt)); W.keep(this.was, p, this.wide);
    const n = new V(0, 0, 1).applyQuaternion(this.body.head.quaternion).multiplyScalar(2.1).add(p), m = n.clone(); W.keep(p, n, 0.75); n.sub(m).clampLength(0, 9 * dt); if (n.lengthSq() > 1e-8) { const f = p.clone(); p.add(n); W.keep(f, p, Math.min(this.wide, 0.95)); } // mõm cũng không cắm vào đá
    this.was.copy(p); o.subVectors(p, o); const l = o.length(); if (l > 1e-4) { const k = this.vel.dot(o.divideScalar(l)); if (k < 0) this.vel.addScaledVector(o, -k); }
  }
  get group() { return this.body.group; }
  private get wild() { return this.hp < this.max * 0.5; }
  balls(): [THREE.Vector3, number, number][] { const J = this.body.joints, o: [THREE.Vector3, number, number][] = [[J[0].clone().addScaledVector(this.seen, 1.6), 1.9, 1.6]]; for (let i = 3; i < J.length; i += 3) o.push([J[i], 1.15, 1]); return o; }
  calm() { if (this.dead) return; this.angry = this.danger = false; this.hp = this.max; this.go('canh'); }
  /** Quấn quanh `c` ở bán kính `r`, độ cao `h`. */
  private orbit(c: THREE.Vector3, r: number, h: number, sp: number, dt: number, keen: number) { const x = this.pos.x - c.x, z = this.pos.z - c.z, a = Math.atan2(x, z) + this.way * 0.55, q = new V(c.x + Math.sin(a) * r, c.y + h, c.z + Math.cos(a) * r).sub(this.pos); this.steer(q.normalize().multiplyScalar(sp), keen, dt); this.seen.copy(this.vel).normalize(); }
  private next() {
    if (!this.bag.length) this.bag = (this.wild ? ['huc', 'phun', 'quan', 'huc', 'phun'] : ['huc', 'phun', 'huc', 'quan', 'phun']).sort(() => Math.random() - 0.5); return this.bag.pop()!;
  }

  protected readonly poised = 'luon'; get maw() { return this.body.mouth(); } get girth() { return 4.4; }
  /** Diễn tuyệt kỹ: cuộn mình bay vút lên trên đầu người chơi, gầm gọi nước, rồi lượn vòng theo ba cột vòi rồng. */
  protected stance(dt: number, r: Rite, t: number) { const p = this.a.chest, g = this.body.glow, to = new V().subVectors(p, this.pos); if (t < r.wind) { this.steer(new V(-to.z, 0, to.x).setLength(5 * this.way).add(new V(0, clamp(p.y + 11 - this.pos.y, -6, 9), 0)).addScaledVector(this.a.player.vel, 0.5), 3, dt); this.seen.lerp(to.normalize(), damp(7, dt)).normalize(); } else this.orbit(p.clone().addScaledVector(this.a.player.vel, 0.3), 14, 10 + Math.sin(t * 1.7) * 2.5, 21, dt, 3); g.uRage.value += ((t < r.wind + 0.6 ? 1 : 0.5) - g.uRage.value) * damp(8, dt); g.uHit.value *= 1 - damp(9, dt); this.clear(dt); this.body.chain[0].copy(this.pos); }

  think(dt: number) {
    const A = this.a, p = A.chest, P = A.player, to = new V().subVectors(p, this.pos), d = to.length(), g = this.body.glow; this.t += dt; this.danger = false; let rage = 0; const hot = this.wild ? 1.25 : 1;
    if (!this.dead && this.angry && p.distanceTo(this.home) > GIAO.leash) this.calm();
    switch (this.state) {
      case 'canh': this.orbit(this.home, 15, 8 + Math.sin(this.t * 0.6) * 3, 9, dt, 1.8); if (this.angry || this.sees(d, GIAO.see)) { this.angry = true; A.sound.roar(clamp(1 - d / 130, 0.3, 1)); this.go('luon', 2.6); } break;
      case 'luon': // trườn quanh người, đổi chiều, canh thời cơ
        this.orbit(p.clone().addScaledVector(P.vel, 0.4), 17, 4 + Math.sin(this.t * 1.3) * 5, clamp(15 + P.speed * 0.5, 15, 30) * hot, dt, 2.4);
        if (this.t > this.wait && d < 45) { const k = this.next(); this.n = 0; if (Math.random() < 0.4) this.way *= -1; if (k === 'huc') { A.sound.roar(1); this.go('gam'); } else if (k === 'phun') this.go('phun'); else { this.mid.copy(p); A.sound.roar(0.6); this.go('quan'); } } break;
      case 'gam': // rụt cổ gầm, mắt đỏ: đánh Phá Vân Chưởng trúng đầu lúc này là phá chiêu
        this.danger = true; rage = clamp(this.t / 0.35, 0, 1); this.steer(to.clone().normalize().multiplyScalar(d > 26 ? 9 : -3.5).addScaledVector(P.vel, 0.45).add(new V(0, 1.5, 0)), 3.2, dt); this.seen.copy(to).normalize();
        if (Math.random() < dt * 60) { const m = this.body.mouth(); const o = new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(5); A.fx.mote(m.clone().add(o), o.multiplyScalar(-2.2).add(this.vel), 0.17, 0.42, [0.4, 1.6, 1.7]); }
        if (this.t > GIAO.roar / hot) { const lead = p.clone().addScaledVector(P.vel, Math.min(0.7, d / GIAO.rush) * 0.85); this.vel.subVectors(lead, this.pos).normalize().multiplyScalar(GIAO.rush * hot); this.hitYet = false; A.sound.whoosh(1); this.go('huc', clamp(d / (GIAO.rush * hot) + 0.5, 0.8, 1.9)); } break;
      case 'huc': {
        this.danger = true; rage = 1; const v = this.vel.clone().normalize(), n = to.clone().divideScalar(d || 1), a = v.angleTo(n); if (d > 9 && a < 0.9) v.lerp(n, Math.min(1, (0.7 * dt) / Math.max(a, 1e-3))).normalize(); this.vel.copy(v).multiplyScalar(GIAO.rush * hot); this.seen.copy(v); const h = A.world.raycast(this.pos, v, this.vel.length() * dt + 2.2);
        if (!this.hitYet && d < 3.1) { this.hitYet = true; if (A.hit(GIAO.horn * this.fierce, this.pos, 18)) this.rip(p, 5.5, [0.4, 1.7, 1.6], this.way); }
        if (h) { A.fx.puff(h.point, 40, { v: 8, up: 4, size: 1.2, a: 0.3, life: 1.2 }); A.fx.ring(h.point, 6, h.normal); this.vel.reflect(h.normal).multiplyScalar(0.25); A.sound.thud(); this.go('choang', 2.2); break; } // dụ cho húc vào vách thì nó choáng
        this.pos.addScaledVector(this.vel, dt); if (this.t > this.wait || (d > 8 && to.dot(v) < 0)) { if (this.wild && this.n++ < 1) this.go('vong', 0.8); else this.go('met', GIAO.rest); } break;
      }
      case 'vong': this.steer(to.clone().normalize().multiplyScalar(16), 3, dt); this.seen.copy(this.vel).normalize(); if (this.t > this.wait) { A.sound.roar(0.8); this.go('gam'); this.t = 0.35; } break;
      case 'met': this.steer(this.vel.clone().normalize().multiplyScalar(6), 1.6, dt); this.seen.copy(this.vel).normalize(); if (this.t > this.wait) this.go('luon', 1.6 + Math.random() * 1.2); break;
      case 'phun': { // phun thuỷ châu bám theo người
        const N = this.wild ? 8 : 5, gap = this.wild ? 0.24 : 0.32; this.danger = this.t < 0.8; rage = 0.55; this.steer(new V(-to.z, 0, to.x).normalize().multiplyScalar(6 * this.way).addScaledVector(P.vel, 0.55).add(new V(0, d > 30 ? 0 : 1, 0)).addScaledVector(to, d > 26 ? 0.4 : 0), 2.6, dt); this.seen.copy(to).normalize();
        if (this.n < N && this.t > 0.75 + this.n * gap) { const m = this.body.mouth(), v = to.clone().normalize().applyAxisAngle(new V(0, 1, 0), (this.n % 2 ? 1 : -1) * (0.25 + 0.12 * (this.n >> 1))); v.y += 0.12; this.n++; A.shots.fire('thuy', m, v.normalize().multiplyScalar(14.5 * hot), GIAO.pearl * this.fierce); A.sound.whoosh(0.4); }
        if (this.t > 0.75 + N * gap + 0.7) this.go('luon', 1.6 + Math.random()); break;
      }
      case 'quan': { // quấn vòng quanh người rồi siết lại: phải nhảy vọt lên hoặc lướt ra trước khi khép
        this.danger = true; const k = this.t / (GIAO.tight + 0.7), r = mix(GIAO.coil + 3, GIAO.coil - 1.5, k); rage = k; this.mid.lerp(p, damp(k < 0.6 ? 2.4 : 0, dt)); this.orbit(this.mid, r, Math.sin(this.t * 2.4) * 1.4, 26, dt, 5);
        if (this.t > 0.6 && Math.random() < dt * 70) { const a = Math.random() * 6.283; A.fx.mote(this.mid.clone().add(new V(Math.cos(a) * r, (Math.random() - 0.5) * 3, Math.sin(a) * r)), new V(-Math.cos(a) * 9, 0, -Math.sin(a) * 9), 0.19, 0.5, [0.3, 1.5, 1.7]); }
        if (this.t > GIAO.tight + 0.7) { const near = Math.hypot(p.x - this.mid.x, p.z - this.mid.z) < GIAO.coil && Math.abs(p.y - this.mid.y) < 6; for (const q of [GIAO.coil, GIAO.coil * 0.6]) A.fx.ring(this.mid.clone(), q); A.fx.puff(this.mid, 40, { v: 9, up: 3, size: 0.7, a: 0.4, c: [0.75, 0.95, 1], life: 0.8 }); A.sound.thud(); if (near) A.hit(GIAO.crush * this.fierce, this.mid.clone().setY(this.mid.y - 3), 12); this.go('met', 1.5); } break;
      }
      case 'choang': this.vel.multiplyScalar(1 - 2.2 * dt); this.steer(this.vel.clone().add(new V(0, -1.4, 0)), 2, dt, 2.5); this.seen.lerp(this.vel.clone().setY(-1).normalize(), damp(2, dt)).normalize(); if (this.t > this.wait) this.go('luon', 1.2); break;
      case 'chet': { this.vel.multiplyScalar(1 - 1.2 * dt); this.vel.y -= 3 * dt; this.pos.addScaledVector(this.vel, dt); g.uDie.value = clamp((this.t - 0.6) / 2.4, 0, 1); if (g.uDie.value > 0) for (let i = 0; i < 3; i++) { const j = this.body.joints[Math.floor(Math.random() * LONG.joints)]; A.fx.mote(j.clone().add(new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.8)), new V(Math.random() - 0.5, 1.5 + Math.random() * 3.5, Math.random() - 0.5), 0.24, 1.3, [0.35, 1.7, 1.5]); } if (this.t > 3.1) this.gone = true; break; }
    }
    g.uRage.value += (rage - g.uRage.value) * damp(8, dt); g.uHit.value *= 1 - damp(9, dt); this.clear(dt); this.body.chain[0].copy(this.pos);
  }
  protected flinch(kind: PalmKind, dir: THREE.Vector3, head: boolean) {
    this.body.glow.uHit.value = kind === 5 || kind > 6 ? 1 : 0.6; if (kind === 8 || kind === 10) { this.a.sound.roar(0.8); this.vel.set(0, -14, 0); this.go('choang', 3); } else if (this.state === 'gam' && ((kind === 5) || (kind === 3 && head))) { this.a.sound.roar(0.7); this.vel.copy(dir).multiplyScalar(9); this.go('choang', 2.4); } else this.vel.addScaledVector(dir, kind === 5 ? 5 : 1.5);
  }
  protected fall() { this.body.glow.uHit.value = 1.2; this.a.sound.roar(1); this.vel.multiplyScalar(0.5); }
  private skip = 0; private owed = 0;
  show(dt: number, near: boolean, far = 0) { if (near && !this.shown && !this.angry && !this.dead) this.rest(); /* nãy giờ ở xa nên thân không trườn theo */ this.shown = near; this.body.group.visible = near; if (!near) return; this.owed += dt; if (!this.angry && !this.dead && far > 90 && ++this.skip < (far > 200 ? 4 : 2)) return; /* ở xa thì uốn mình thưa hơn, mắt không thấy khác */ this.skip = 0; this.body.pose(Math.min(0.05, this.owed), this.seen, this.vel.length()); this.might(this.owed); this.owed = 0; }
  private cry = new Cry(); private due = 0;
  /** Khí thế: gầm thì sóng khí bật khỏi miệng; thân lướt tới đâu hơi nước rơi tới đó, nổi giận thì dày hẳn lên. */
  private might(dt: number) {
    const b = this.body, fx = this.a.fx, r = b.glow.uRage.value, d = this.pos.distanceTo(this.a.player.pos); if (d > 90 || b.glow.uDie.value > 0) return; const f = new V(0, 0, 1).applyQuaternion(b.head.quaternion); if (this.cry.update(dt, fx, r > 0.8 ? r : 0, b.mouth(), f, 2.6, [0.4, 1.6, 1.35])) this.blare(7, [0.5, 1.7, 1.5], 3);
    this.due += dt * (7 + 26 * r) * clamp(1.4 - d / 65, 0.2, 1); while (this.due >= 1) { this.due -= 1; const J = b.joints, p = J[2 + Math.floor(Math.random() * (J.length - 4))].clone().add(new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.9)); fx.mote(p, new V((Math.random() - 0.5) * 0.8, -0.3 - Math.random() * 1.1, (Math.random() - 0.5) * 0.8), 0.06 + Math.random() * 0.09, 0.9 + Math.random() * 0.7, [0.5, 1.5, 1.4]); }
  }
}
