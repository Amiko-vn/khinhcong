import * as THREE from 'three';
import { clamp, damp } from '../core/noise';
import type { Hue } from '../core/burst';
import type { PalmKind } from '../player/palm';
import type { Arena, Lair } from './foe';
import type { QuadArt } from './quad';
import { BREED, Thu, type Mood } from './thu';

const V = THREE.Vector3, UP = new V(0, 1, 0), rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Linh Chi Huyền Quy: con rùa núi canh Linh Dược Cốc, trên mai mọc linh chi. Hiền, không đánh trước; chọc vào thì nó mới đứng dậy. `stomp`, `root`, `bite`, `spin`, `seed`: sát thương giậm, rễ đâm, táp, xoay mai, bào tử; `turn`: xoay mai mấy giây; `heal`: dưỡng thương được mấy phần khí huyết nếu không ai phá. */
export const QUY = { hp: 560, leash: 130, stomp: 23, root: 17, bite: 22, spin: 30, seed: 9, turn: 3.4, heal: 0.16, rest: 1.7 };
const JADE: Hue = [0.5, 1.7, 0.75], GOLD: Hue = [2.1, 1.35, 0.4], SOIL: [number, number, number] = [0.46, 0.42, 0.30];

export class Quy extends Thu {
  readonly hue = JADE; private done = 0; private last = ''; private z: number; private way = Math.random() < 0.5 ? 1 : -1; private go3 = new V(0, 0, 1); private since = 0; private took = 0; private ring = 0; /** Vừa dưỡng thương, mấy giây nữa mới làm lại được. */ private full = 0;
  constructor(lair: Lair, home: THREE.Vector3, a: Arena, art: QuadArt) { super(lair, home, a, art, { ...BREED.quy, size: BREED.quy.size * (lair.big ?? 1) }); this.z = this.breed.size; this.max = this.hp = QUY.hp; this.go('ngu', rnd(20, 40)); }
  protected readonly moods: Mood[] = ['ngap', 'ngo', 'hit'];  protected readonly poised = 'ap';
  get name() { return (this.lair.big ?? 1) > 1.15 ? 'Linh Chi Huyền Quy Vương' : 'Linh Chi Huyền Quy'; }
  private get wild() { return this.hp < this.max * 0.5; }
  /** Đang rút trong mai: đánh vào như gõ lên đá. */
  private get shut() { return this.q.act.tuck > 0.5; }
  calm() { super.calm(); if (!this.dead) this.go('tuan', 1); }
  balls(): [THREE.Vector3, number, number][] { const s = this.z, c = this.pos.clone().setY(this.pos.y + s * (this.shut ? 0.36 : 0.52)); if (this.shut || !this.q.group.visible) return [[c, s * 0.52, 1]]; return [[c, s * 0.50, 1], [this.q.at(5), s * 0.2, 1.7]]; }
  touch(id: number, p: THREE.Vector3, r: number, dmg: number, kind: PalmKind, dir: THREE.Vector3) {
    const shut = this.shut && !this.dead, was = this.hp, q = super.touch(id, p, r, dmg, kind, dir); if (q && shut) { const lost = (was - this.hp) * 0.82; if (!this.dead) this.hp += lost; this.a.sound.clang(0.5); for (let i = 0; i < 14; i++) this.a.fx.mote(q, new V(rnd(-7, 7), rnd(0, 8), rnd(-7, 7)), 0.1, 0.45, GOLD); } if (q) this.took += was - this.hp; return q;
  }
  private dust(p: THREE.Vector3, n: number, v: number, r = 0) { this.a.fx.puff(p, n, { v, up: 2.4, size: 1.3, a: 0.34, life: 1.2, c: SOIL, r }); }
  private quake(k: number) { const P = this.a.perils; if (P) P.kick = Math.max(P.kick, k * clamp(1.4 - this.pos.distanceTo(this.a.chest) / 45, 0, 1)); }
  private under(p: THREE.Vector3) { return p.clone().setY(this.floor(p.clone().setY(p.y + 2))); }
  think(dt: number) {
    const p = this.a.chest, pl = this.a.player, to = p.clone().sub(this.pos), d = Math.hypot(to.x, to.z), dist = to.length(), q = this.q, A = q.act, z = this.z, fx = this.a.fx, P = this.a.perils, S = this.a.sound; this.t += dt; this.danger = false; this.full = Math.max(0, this.full - dt); let rage = this.wild && this.angry ? 0.2 : 0; const g = this.floor(this.pos), up = p.y - g > z * 0.95, flat = to.clone().setY(0).normalize(), low = Math.min(p.y - 1, g + 1), once = (at: number) => this.t >= at && this.t - dt < at;
    if (!this.dead && this.angry && p.distanceTo(this.home) > QUY.leash) this.calm();
    switch (this.state) {
      case 'ngu': // rút trong mai nằm im như một gò linh chi; người tới gần thì thò đầu ra nhìn
        this.quiet(); A.tuck = 1; q.look = null; this.run(new V(), 4, dt); if (Math.random() < dt * 2 && dist < 60) fx.mote(this.pos.clone().add(new V(rnd(-0.4, 0.4) * z, z * rnd(0.5, 0.7), rnd(-0.4, 0.4) * z)), new V(0, rnd(0.3, 0.8), 0), 0.09, 2, Math.random() < 0.4 ? GOLD : JADE); if (this.angry) this.go('day', 1.1); else if (this.t > this.wait || (dist < z * 2.6 && this.t > 3)) this.go('tuan', 1); break;
      case 'tuan': this.quiet(); if (dist < 24 && this.spd < 0.4) { q.look = p; this.run(new V(), 2, dt, null, Math.abs(Math.atan2(Math.sin(this.yawTo(p) - this.yaw), Math.cos(this.yawTo(p) - this.yaw))) > 1.1 ? this.yawTo(p) : null); this.t = Math.min(this.t, this.wait); } else { if (this.spd < 0.3 && this.wait > 3 && this.t > 0.8 && this.t < this.wait - 1) A.graze = 1; this.roam(dt, 1.1, 13); if (Math.random() < dt * 0.02) this.go('ngu', rnd(20, 40)); } if (this.angry) this.go('day', 0.8); break;
      case 'day': this.quiet(); q.look = p; rage = 0.5; this.run(new V(), 4, dt, null, this.yawTo(p)); if (once(0.1)) S.growl(1); if (this.t > this.wait) { S.bellow(1); S.roar(0.5, 0.6); this.go('gam', 1.5); } break;
      case 'gam': this.quiet(); q.look = p; A.roar = this.t < 1.1 ? 1 : 0; A.rear = this.t < 0.9 ? 0.25 : 0; rage = 0.8; this.run(new V(), 4, dt, null, this.yawTo(p)); if (once(0.15)) { const c = this.under(this.pos); fx.burst.rune(c.clone().setY(c.y + 0.3), UP, z * 1.5, JADE, 1.8, 0.5); this.dust(c, 40, 10, z * 0.4); this.quake(0.8); } if (this.t > this.wait) this.go('ap', 0.3); break;
      case 'ap': { // lừng lững bước tới; chậm nhưng không gì cản được
        this.quiet(); q.look = p; const far = d > z * 1.5; this.run(flat.clone().multiplyScalar(far ? (d > 20 ? 6.5 : 4) : 0), 2, dt, low, far ? null : this.yawTo(p)); if (this.t < this.wait) break;
        const pool = this.wild && !this.full && this.hp < this.max * 0.45 ? ['duong'] : up ? ['bao', 'bao', 're'] : dist < z * 1.25 ? ['tap', 'tap', 'giam', 'xoay'] : d < 24 ? ['giam', 're', 'xoay', 'bao'] : d < 46 ? ['xoay', 're', 'bao'] : []; const k = pool.filter(x => x !== this.last)[Math.floor(Math.random() * 4) % Math.max(1, pool.filter(x => x !== this.last).length)] ?? pool[0]; if (!k) break; this.last = k; this.done = 0; this.go(k); break;
      }
      case 'tap': { // rụt cổ rồi thò ra táp, nhanh bất ngờ
        this.danger = true; rage = 0.9; q.look = p; const T = 0.55; A.tuck = this.t < T ? 0.42 * clamp(this.t / 0.25, 0, 1) : 0; A.roar = this.t > T * 0.6 && this.t < T + 0.14 ? 0.9 : 0; A.leap = this.t > T && this.t < T + 0.22 ? 0.25 : 0; this.run(flat.clone().multiplyScalar(this.t > T && this.t < T + 0.25 ? 15 : 0), 9, dt, low, this.yawTo(p));
        if (!this.done && this.t > T + 0.1) { this.done = 1; S.whoosh(0.8); S.thud(0.5); const c = q.at(5).addScaledVector(this.dir, z * 0.16); fx.burst.slash(c, z * 0.9, GOLD, 0.26); if (dist < z * 1.3 && flat.dot(this.dir) > 0.2) this.a.hit(QUY.bite * this.fierce, this.pos, 14); } if (this.t > T + 0.6) { this.quiet(); this.go('thodoc', 0.8); } break;
      }
      case 'giam': { // chồm lên rồi thả cả quả núi xuống: hai vòng chấn nối nhau
        const T = 0.95, n = this.wild ? 3 : 2; this.danger = this.t < T + n * 0.5; rage = clamp(this.t / T, 0, 1); q.look = p; const u = this.t - T, i = this.done; A.rear = u < 0 ? 0.55 : i < n && u > i * 0.55 - 0.3 && u < i * 0.55 - 0.04 ? 0.4 : 0; A.crouch = u > 0 && u < 0.25 ? 0.6 : 0; this.run(new V(), 5, dt, null, u < 0 ? this.yawTo(p) : this.yaw);
        if (i < n && u > i * 0.55 + 0.05) { this.done++; const c = this.under(this.pos.clone().addScaledVector(this.dir, z * 0.25)); S.thud(1); this.quake(1.3); this.a.brush?.crack(c, z * (0.9 + i * 0.3), JADE); this.dust(c, 46, 12, z * 0.4); fx.ring(c.clone().setY(c.y + 0.3), z * 1.6, undefined, GOLD); P?.ring(c.clone().setY(c.y + 0.1), 24 + i * 5, 14 + i * 3, QUY.stomp * this.fierce, JADE); } if (u > n * 0.55 + 0.4) { this.quiet(); this.go('thodoc', QUY.rest); } break;
      }
      case 're': { // rễ linh chi trồi lên từng hàng đuổi theo người
        const T = 0.7, n = this.wild ? 10 : 7, gap = 0.16; this.danger = this.t < T + n * gap + 0.5; rage = 0.6; q.look = p; A.graze = this.t < T ? 0.7 : 0; A.roar = this.t > T && this.t < T + 0.7 ? 0.6 : 0; this.run(new V(), 5, dt, null, this.yawTo(p)); if (this.t < T && Math.random() < dt * 50) fx.mote(this.pos.clone().add(new V(rnd(-1, 1) * z * 0.6, 0.2, rnd(-1, 1) * z * 0.6)), new V(0, rnd(1, 3), 0), 0.14, 0.7, JADE); if (once(0.3)) S.shimmer(true);
        while (this.done < n && this.t > T + this.done * gap) { const i = this.done++, k = (i + 1) / n, c = this.pos.clone().addScaledVector(flat, z * 0.7).lerp(p.clone().addScaledVector(pl.vel, 0.45), k); if (i % 2) c.add(new V(flat.z, 0, -flat.x).multiplyScalar(rnd(-2.4, 2.4))); P?.zone('cot', this.under(c), 2.2 + k * 0.5, 0.62, QUY.root * this.fierce, i % 3 === 2 ? GOLD : JADE, null, 'quy'); if (i % 2) S.chime(i % 5); } if (this.t > T + n * gap + 0.7) { this.quiet(); this.go('thodoc', 1); } break;
      }
      case 'bao': { // rũ mai: bào tử linh chi bay lên rồi đuổi theo người, kể cả người đang bay
        const T = 0.75, n = this.wild ? 14 : 9; this.danger = this.t < T + 0.9; rage = 0.5; q.look = p; A.crouch = 0.35; A.rear = this.t < T ? 0.12 * Math.sin(this.t * 40) : 0; this.run(new V(), 5, dt, null, this.yawTo(p)); const at = (i: number) => this.pos.clone().add(new V(Math.sin(i * 2.4) * z * 0.34, z * (0.72 + 0.05 * (i % 4)), Math.cos(i * 2.4) * z * 0.34)); for (let i = this.done; i < n; i++) if (Math.random() < dt * 28) fx.mote(at(i), new V(0, rnd(0.6, 1.8), 0), 0.24, 0.4, i % 3 ? JADE : GOLD);
        while (this.done < n && this.t > T + this.done * 0.085) { const i = this.done++, o = at(i), v = p.clone().addScaledVector(pl.vel, 0.3).sub(o).normalize().multiplyScalar(0.7).add(new V(rnd(-0.5, 0.5), rnd(0.5, 1), rnd(-0.5, 0.5))); this.a.shots.fire('bao', o, v.normalize().multiplyScalar(17), QUY.seed * this.fierce); if (i % 3 === 0) S.whoosh(0.3); } if (this.t > T + n * 0.085 + 0.7) { this.quiet(); this.go('ap', rnd(0.7, 1.3)); } break;
      }
      case 'xoay': { // thu mình vào mai rồi xoay tít lao tới, chạm vách thì nảy lại
        const T = 0.75, L = QUY.turn * (this.wild ? 1.25 : 1); this.danger = this.t < T + L; A.tuck = 1; rage = clamp(this.t / 0.4, 0, 1); q.look = null; if (once(0.05)) S.charge(T); const u = this.t - T, sp = (this.wild ? 25 : 21) * clamp(u * 2.4, 0, 1) * clamp((L - u) * 1.6, 0, 1);
        this.yaw += dt * this.way * (u < 0 ? 5 + 10 * (this.t / T) : 6 + sp * 0.5); if (!this.done) { this.done = 1; this.since = 0; this.go3.copy(flat); } this.since += dt; if (u < 0) { this.go3.copy(flat); this.run(new V(), 5, dt, null); break; }
        const an = this.go3.angleTo(flat); if (an > 1e-3 && this.since > 0.35) this.go3.lerp(flat, Math.min(1, ((this.wild ? 1.5 : 1.1) * dt) / an)).setY(0).normalize(); this.vel.copy(this.go3).multiplyScalar(sp); const w = this.a.world.raycast(this.pos.clone().setY(this.pos.y + z * 0.28), this.go3, sp * dt + z * 0.46);
        if (w && Math.abs(w.normal.y) < 0.6) { const n = w.normal.clone().setY(0).normalize(); if (n.dot(this.go3) > 0) n.negate(); this.go3.reflect(n).normalize(); this.since = 0; this.way = -this.way; this.dust(w.point, 30, 8); S.thud(1); this.quake(0.9); }
        this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; const y = this.floor(this.pos); this.pos.y = y > this.pos.y ? Math.min(y, this.pos.y + 20 * dt) : Math.max(y, this.pos.y - 22 * dt); this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.spd = 0;
        for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283, o = new V(Math.cos(a), 0, Math.sin(a)); fx.puff(this.pos.clone().addScaledVector(o, z * 0.45), 1, { v: 2, up: 1.6, size: 1.2, a: 0.3, c: SOIL, dir: new V(-o.z, 0, o.x).multiplyScalar(this.way * -7) }); fx.mote(this.pos.clone().addScaledVector(o, z * 0.5).setY(this.pos.y + rnd(0.15, 0.5) * z), new V(-o.z, 0.1, o.x).multiplyScalar(this.way * -9), 0.2, 0.4, i ? GOLD : JADE); } if ((this.ring -= dt) < 0) { this.ring = 0.3; S.whoosh(0.7); fx.ring(this.pos.clone().setY(this.pos.y + z * 0.3), z * 0.95, UP, JADE); }
        if (this.since > 0.2 && d < z * 0.62 && p.y - this.pos.y < z * 0.95 && p.y > this.pos.y - 1) { this.since = -0.5; this.a.hit(QUY.spin * this.fierce, this.pos, 24); S.clang(0.8); } if (u > L) { this.quiet(); this.go('chong', 2.3); } break;
      }
      case 'chong': this.quiet(); q.look = null; A.crouch = 0.5; A.graze = 0.35 + 0.15 * Math.sin(this.t * 4); q.effort = 1; this.run(new V(), 3, dt); if (Math.random() < dt * 14) { const a = this.t * 7; fx.mote(q.at(5).add(new V(Math.cos(a) * z * 0.16, z * 0.16, Math.sin(a) * z * 0.16)), new V(0, 0.4, 0), 0.14, 0.5, GOLD); } if (this.t > this.wait) this.go('ap', 0.4); break; // xoay xong chóng mặt: lúc này mà đánh
      case 'duong': { // rút vào mai hút linh khí trong đất để lành thương; đánh đủ đau thì phá được
        const T = 0.5, L = 4; A.tuck = 1; q.look = null; this.run(new V(), 4, dt); if (!this.done) { this.done = 1; this.took = 0; S.shimmer(true); const c = this.under(this.pos); fx.burst.rune(c.clone().setY(c.y + 0.3), UP, z * 1.8, JADE, L + T, -0.8); } if (this.t > T) { this.hp = Math.min(this.max, this.hp + (this.max * QUY.heal * dt) / L); const a = Math.random() * 6.283, o = new V(Math.cos(a), 0.05, Math.sin(a)).multiplyScalar(z * rnd(1, 1.9)); fx.mote(this.pos.clone().add(o), o.multiplyScalar(-0.9).setY(rnd(1, 3)), 0.2, 1, Math.random() < 0.3 ? GOLD : JADE); }
        if (this.took > this.max * 0.055) { this.full = 26; this.quiet(); fx.burst.flash(this.pos.clone().setY(this.pos.y + z * 0.5), z * 1.6, GOLD, 0.3); S.thud(1); S.bellow(0.5); this.go('choang', 2.2); break; } if (this.t > T + L) { this.full = 26; this.quiet(); this.go('ap', 0.4); } break;
      }
      case 'thodoc': this.quiet(); q.look = p; q.effort = Math.max(q.effort, 0.5); this.run(new V(), 4, dt); if (this.t > this.wait) this.go('ap', this.wild ? 0.2 : 0.6); break;
      case 'choang': this.quiet(); q.look = null; A.crouch = 0.6 * Math.max(0, 1 - this.t / this.wait); A.graze = 0.4 * Math.max(0, 1 - this.t / this.wait); this.run(new V(), 2.5, dt, null, this.yaw); if (this.t > this.wait) this.go('ap', 0.3); break;
      case 'chet': this.die(dt); break;
    }
    this.settle(dt, rage);
  }
  protected tread(d: number) { if (d < 70 && this.spd > 0.4) for (const s of this.q.steps) { this.dust(s, this.angry ? 5 : 2, 2); if (d < 34) { this.a.sound.thud(this.angry ? 0.24 : 0.1); if (this.angry) this.quake(0.14); } } }
  protected flinch(kind: PalmKind, dir: THREE.Vector3) { this.q.glow.uHit.value = this.shut ? 0.35 : 1; if (this.state === 'ngu' || this.state === 'tuan') { this.go('day', 0.9); return; } const top = kind === 5 || kind === 8 || kind === 10, open = this.state === 'giam' && !this.done; if (this.shut) { if (top && this.state === 'xoay' && this.daze(kind)) { this.a.sound.thud(1); this.go('chong', 2); } return; } if ((top || (open && (kind === 3 || kind > 6))) && this.daze(kind)) { this.a.sound.bellow(0.5); this.vel.copy(dir).setY(0).multiplyScalar(4); this.go('choang', kind === 8 || kind === 10 ? 2.2 : 1.6); } else this.vel.addScaledVector(dir, 0.4).setY(0); }
  protected fall() { this.q.glow.uHit.value = 1.4; this.a.sound.bellow(1); this.a.sound.roar(0.8, 0.55); this.vel.multiplyScalar(0.2); }
  show(dt: number, near: boolean) { super.show(dt, near); this.vel.multiplyScalar(1 - Math.min(0.9, damp(0.1, dt))); }
}
