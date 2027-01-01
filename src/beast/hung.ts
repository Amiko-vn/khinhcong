import * as THREE from 'three';
import { clamp, damp } from '../core/noise';
import type { Hue } from '../core/burst';
import type { PalmKind } from '../player/palm';
import type { Arena, Lair } from './foe';
import type { QuadArt } from './quad';
import { BREED, Thu, type Mood } from './thu';

const V = THREE.Vector3, UP = new V(0, 1, 0), rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Huyền Băng Hùng: chậm mà nặng, đứng dưới đất chứ không đuổi lên trời. `rise`: chồm lên mấy giây trước khi giáng; `slam`, `spike`, `paw`, `cold`, `lance`: sát thương vòng chấn, măng băng, tát, hơi băng (mỗi nhịp), giáo băng; `far`: hơi băng phun xa mấy mét. */
export const HUNG = { hp: 330, see: 46, leash: 150, rise: 0.95, slam: 24, spike: 20, paw: 19, cold: 6, lance: 11, far: 17, rest: 1.5 };
const ICE: Hue = [0.45, 1.25, 2.1];

export class Hung extends Thu {
  readonly hue = ICE; private done = 0; private last = ''; private puffT = 0; private aim = new V(0, 0, 1); private z: number;
  constructor(lair: Lair, home: THREE.Vector3, a: Arena, art: QuadArt) { super(lair, home, a, art, { ...BREED.hung, size: BREED.hung.size * (lair.big ?? 1) }); this.z = this.breed.size; this.max = this.hp = HUNG.hp; this.go('ngu', rnd(12, 26)); }
  protected readonly moods: Mood[] = ['hit', 'cao', 'ngap', 'ngo'];  protected readonly poised = 'ap';
  get name() { return (this.lair.big ?? 1) > 1.15 ? 'Huyền Băng Hùng Vương' : 'Huyền Băng Hùng'; }
  private get wild() { return this.hp < this.max * 0.5; }
  calm() { super.calm(); if (!this.dead) this.go('ngu', rnd(12, 26)); }
  think(dt: number) {
    const p = this.a.chest, pl = this.a.player, to = p.clone().sub(this.pos), d = Math.hypot(to.x, to.z), dist = to.length(), q = this.q, A = q.act, z = this.z, fx = this.a.fx; this.t += dt; this.danger = false; let rage = this.wild && this.angry ? 0.25 : 0; const g = this.floor(this.pos), up = p.y - g > 6.5, low = Math.min(p.y - 1, g + 1); // truyền độ cao thấp để nó nhún qua vách chứ không bay
    if (!this.dead && this.angry && p.distanceTo(this.home) > HUNG.leash) this.calm();
    switch (this.state) {
      case 'ngu': this.quiet(); q.look = null; A.lie = 1; this.run(new V(), 4, dt); if (this.t > this.wait) this.go('tuan', 1); if (this.angry || this.sees(dist, HUNG.see * 0.7)) { this.angry = true; this.go('day', 0.7); } break;
      case 'tuan': this.quiet(); this.roam(dt, 2.0, 16); if (Math.random() < dt * 0.03) this.go('ngu', rnd(14, 30)); if (this.angry || this.sees(dist, HUNG.see)) { this.angry = true; this.go('day', 0.35); } break;
      case 'day': this.quiet(); q.look = p; this.run(new V(), 5, dt, null, this.yawTo(p)); if (this.t > this.wait) { this.a.sound.roar(1, 0.82); this.go('gam', 1.7); } break;
      case 'gam': // chồm đứng hai chân sau, gầm rung cả băng
        this.quiet(); q.look = p; A.rear = this.t < 1.35 ? 1 : 0; A.roar = this.t > 0.2 && this.t < 1.4 ? 1 : 0; rage = 0.7; this.run(new V(), 6, dt, null, this.yawTo(p)); if (Math.random() < dt * 40) fx.mote(this.pos.clone().add(new V(rnd(-1, 1) * z, rnd(0.2, 1.4) * z, rnd(-1, 1) * z)), new V(rnd(-0.4, 0.4), -0.8, rnd(-0.4, 0.4)), 0.1, 1.2, ICE); if (this.t > this.wait) this.go('ap', 0.3); break;
      case 'ap': { // lừ lừ tiến tới, tới tầm thì ra đòn
        this.quiet(); q.look = p; const far = d > z * 2.1, sp = far ? (d > 16 ? 11.5 : 7) : d < z * 0.8 ? -2 : 0; this.run(to.clone().setY(0).normalize().multiplyScalar(sp), 2.6, dt, low, far ? null : this.yawTo(p)); if (this.t < this.wait) break;
        const near = dist < z * 1.25, pool = up ? ['giao', 'giao', 'tho'] : near ? ['tat', 'tat', 'dap', 'tho'] : d < 17 ? ['dap', 'dap', 'tho', 'lao'] : d < 34 ? ['giao', 'lao', 'dap'] : []; const k = pool.filter(x => x !== this.last || Math.random() < 0.25)[Math.floor(Math.random() * 3)] ?? pool[0]; if (!k) break; this.last = k; this.done = 0; this.aim.copy(to).normalize(); this.puffT = 0; if (k === 'tho') this.a.sound.growl(0.8); this.go(k); break;
      }
      case 'tat': { // hai cú tát trời giáng
        this.danger = true; rage = 0.85; q.look = p; const L = 0.62, k = this.t < L ? 0 : 1, u = this.t - k * L, way = k ? -1 : 1; A.swipe = way * (u < 0.32 ? u / 0.32 : u < 0.46 ? 1 - ((u - 0.32) / 0.14) * 2 : 0); A.rear = 0.16; this.run(to.clone().setY(0).normalize().multiplyScalar(d > z * 0.8 ? 6 : 0), 6, dt, low, this.yawTo(p));
        if (this.done <= k && u > 0.35) { this.done = k + 1; const c = this.pos.clone().addScaledVector(this.dir, z * 0.72).setY(this.pos.y + z * 0.45); fx.burst.slash(c, z * 1.5, ICE, 0.32); this.a.sound.whoosh(0.8); fx.puff(c, 10, { v: 4, up: 1, size: 0.8, a: 0.3, c: [0.85, 0.94, 1] }); if (to.dot(this.dir) > 0 && dist < z * 1.3) this.a.hit(HUNG.paw * this.fierce, this.pos, 15); } if (this.t > L * 2 + 0.15) { this.quiet(); this.go('tho_doc', 0.8); } break;
      }
      case 'dap': { // chồm lên rồi giáng cả thân: vòng chấn lan sát đất, măng băng đâm dọc theo hướng nhìn
        this.danger = true; const T = this.wild ? HUNG.rise * 0.85 : HUNG.rise; rage = clamp(this.t / T, 0, 1); q.look = p; A.rear = this.t < T ? 1 : 0; A.crouch = this.t > T + 0.08 && this.t < T + 0.5 ? 0.7 : 0; this.run(new V(), 6, dt, null, this.t < T * 0.75 ? this.yawTo(p) : this.yaw);
        if (this.t < T && Math.random() < dt * 60) { const a = Math.random() * 6.283, o = new V(Math.cos(a) * z, 0.2, Math.sin(a) * z); fx.mote(this.pos.clone().add(o), o.multiplyScalar(-1.1).setY(3.5), 0.15, 0.6, ICE); }
        if (!this.done && this.t > T + 0.13) { this.done = 1; const c = this.pos.clone().addScaledVector(this.dir, z * 0.45), P = this.a.perils, w = HUNG.spike * this.fierce; this.a.sound.thud(1); this.a.sound.shimmer(false); fx.puff(c, 40, { v: 9, up: 3, size: 1.5, a: 0.36, life: 1.3, c: [0.86, 0.94, 1], r: z * 0.4 }); fx.ring(c.clone().setY(c.y + 0.2), z * 1.8, undefined, ICE); this.a.brush?.crack(c, z * 0.95, ICE); if (P) { P.ring(c.clone().setY(c.y + 0.1), 18, 15, HUNG.slam * this.fierce, ICE); P.kick = Math.max(P.kick, 1.1 * clamp(1.4 - dist / 40, 0, 1)); for (const s of this.wild ? [-0.5, 0, 0.5] : [0]) { const f = this.dir.clone().applyAxisAngle(UP, s); for (let i = 0; i < 5; i++) P.zone('bang', c.clone().addScaledVector(f, 3.4 + i * 3.3), 1.5 + i * 0.16, 0.28 + i * 0.15, w, ICE, null, 'bang'); } } else if (d < z * 1.6 && !up) this.a.hit(HUNG.slam * this.fierce, this.pos, 14); }
        if (this.t > T + 0.95) { this.quiet(); this.go('tho_doc', HUNG.rest); } break;
      }
      case 'lao': // phi nước đại rồi giáng luôn
        this.danger = true; rage = 0.6; q.look = p; this.run(to.clone().setY(0).normalize().multiplyScalar(16), 2.4, dt, low); if (d < z * 1.35 || this.t > 2) { this.done = 0; this.go(this.t > 2 ? 'ap' : 'dap', 0.4); } break;
      case 'tho': { // phả hơi băng thành luồng, quay theo người chậm chậm
        this.danger = this.t < 2; const on = this.t > 0.6 && this.t < 2.3, m = q.mouth; rage = 0.6; q.look = m.clone().addScaledVector(this.aim, 12); A.roar = on ? 0.9 : 0; A.crouch = this.t < 0.6 ? 0.4 : 0.15; const n = p.clone().sub(m).normalize(), an = this.aim.angleTo(n); if (an > 1e-3) this.aim.lerp(n, Math.min(1, ((on ? 0.85 : 4) * dt) / an)).normalize(); this.run(new V(), 6, dt, null, Math.atan2(this.aim.x, this.aim.z));
        if (!on && this.t < 0.6) { const o = new V(rnd(-1.6, 1.6), rnd(-1.6, 1.6), rnd(-1.6, 1.6)); fx.mote(m.clone().add(o), o.multiplyScalar(-2.6), 0.14, 0.36, ICE); }
        if (on) { if (!this.done) { this.done = 1; this.a.sound.hiss(0.9); this.a.sound.whoosh(0.8); this.puffT = 0; } this.puffT -= dt; const v = this.aim.clone().multiplyScalar(24); for (let i = 0; i < 2; i++) { fx.puff(m.clone().addScaledVector(this.aim, rnd(0, 1.2)), 1, { v: 2.4, up: 0.8, size: rnd(1.1, 2.2), a: 0.34, life: 0.75, c: [0.80, 0.92, 1.05], dir: v }); fx.mote(m, v.clone().add(new V(rnd(-4.5, 4.5), rnd(-4, 4), rnd(-4.5, 4.5))), rnd(0.08, 0.2), 0.6, i ? ICE : [1.6, 2.0, 2.3]); }
          if (this.puffT <= 0) { const r = p.clone().sub(m), l = r.length(); if (l < HUNG.far && r.angleTo(this.aim) < 0.30 + 0.6 / Math.max(1, l)) { this.puffT = 0.34; if (this.a.hit(HUNG.cold * this.fierce, m, 2)) pl.vel.multiplyScalar(0.55); } } } if (this.t > 2.7) { this.quiet(); this.go('tho_doc', 0.7); } break;
      }
      case 'giao': { // dậm chân, giáo băng mọc lên quanh vai rồi lần lượt phóng đi
        const n = this.wild ? 8 : 5, on = 0.95, at = (i: number) => { const a = -1.25 + (i / (n - 1)) * 2.5, s = new V(this.dir.z, 0, -this.dir.x); return this.pos.clone().addScaledVector(s, Math.sin(a) * z * 0.85).add(new V(0, z * (0.95 + Math.cos(a) * 0.45), 0)); }; this.danger = this.t < on + 0.4; rage = clamp(this.t / 0.5, 0, 1) * 0.7; q.look = p; A.rear = this.t < 0.45 ? 0.5 : 0; A.roar = this.t > 0.6 ? 0.5 : 0; this.run(new V(), 6, dt, null, this.yawTo(p)); if (this.t > 0.45 && this.t - dt <= 0.45) { this.a.sound.thud(0.7); this.a.sound.shimmer(true); }
        for (let i = this.done; i < n; i++) if (this.t > 0.45 && Math.random() < dt * 55) fx.mote(at(i).add(new V(rnd(-0.3, 0.3), rnd(-0.6, 0.6), rnd(-0.3, 0.3))), new V(0, rnd(0.5, 1.5), 0), 0.26, 0.3, i % 2 ? ICE : [1.5, 2.0, 2.4]);
        while (this.done < n && this.t > on + this.done * 0.13) { const i = this.done++, o = at(i), v = p.clone().addScaledVector(pl.vel, Math.min(1, dist / 34) * 0.75).sub(o).normalize(); v.x += rnd(-0.05, 0.05); v.y += rnd(-0.02, 0.06); this.a.shots.fire('han', o, v.normalize().multiplyScalar(33), HUNG.lance * this.fierce); this.a.sound.whoosh(0.35); } if (this.t > on + n * 0.13 + 0.5) { this.quiet(); this.go('ap', rnd(0.6, 1.2)); } break;
      }
      case 'tho_doc': this.quiet(); q.look = p; q.effort = Math.max(q.effort, 0.6); this.run(new V(), 5, dt); if (this.t > this.wait) this.go('ap', this.wild ? 0.15 : 0.5); break; // đứng thở: lúc này mà đánh
      case 'choang': this.quiet(); q.look = null; A.crouch = 0.65 * Math.max(0, 1 - this.t / this.wait); A.graze = 0.35 * Math.max(0, 1 - this.t / this.wait); this.run(new V(), 2.5, dt, null, this.yaw); if (this.t > this.wait) this.go('ap', 0.3); break;
      case 'chet': this.die(dt); break;
    }
    this.vel.multiplyScalar(1 - Math.min(0.9, damp(0.2, dt))); this.settle(dt, rage);
  }
  protected tread(d: number) { if (d < 70 && this.spd > 1) for (const s of this.q.steps) { this.a.fx.puff(s, this.spd > 6 ? 6 : 2, { v: 2.2, up: 1.2, size: 0.8, a: 0.26, life: 0.9, c: [0.88, 0.94, 1] }); if (d < 30) this.a.sound.thud(0.05 + 0.10 * clamp(this.spd / 12, 0, 1)); } }
  protected flinch(kind: PalmKind, dir: THREE.Vector3) { this.q.glow.uHit.value = 1; const top = kind === 5 || kind === 8 || kind === 10, open = (this.state === 'dap' && !this.done) || this.state === 'gam'; if (this.state === 'ngu') { this.go('day', 0.5); return; } if ((top || (open && (kind === 3 || kind > 6))) && this.daze(kind)) { this.a.sound.roar(0.5, 0.9); this.vel.copy(dir).setY(0).multiplyScalar(7); this.go('choang', kind === 8 || kind === 10 ? 2 : 1.5); } else this.vel.addScaledVector(dir, 0.8).setY(0); }
  protected fall() { this.q.glow.uHit.value = 1.4; this.a.sound.roar(1, 0.72); this.vel.multiplyScalar(0.2); }
}
