import * as THREE from 'three';
import { clamp, damp } from '../core/noise';
import type { Hue } from '../core/burst';
import type { PalmKind } from '../player/palm';
import type { Arena, Lair } from './foe';
import type { QuadArt } from './quad';
import { BREED, Thu, type Mood } from './thu';

const V = THREE.Vector3, rnd = (a: number, b: number) => a + Math.random() * (b - a), turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Huyết Nguyệt Lang. `see`: một con thấy là cả bầy biết; `ring`: vây quanh người ở bán kính này; `aim`: thu mình mấy giây trước khi vồ; `bite`, `claw`, `moonlit`: sát thương vồ, quào, vuốt trăng của Lang Vương; `moon`: huyết nguyệt treo mấy giây. */
export const LANG = { hp: 118, see: 50, leash: 190, ring: 10.5, aim: 0.5, leap: 26, bite: 13, claw: 9, moonlit: 14, moon: 24 };
const RED: Hue = [2.1, 0.16, 0.12];

/** Một bầy sói chung một ý: chia nhau đứng vòng quanh con mồi rồi lần lượt lao vào; dưới huyết nguyệt thì hai con đánh kẹp hai phía. */
export class Pack {
  private static all = new Map<number, Pack>();
  static of(n: number) { let p = this.all.get(n); if (!p) this.all.set(n, p = new Pack()); return p; }
  men: Lang[] = []; /** Huyết nguyệt còn treo mấy giây. */ moon = 0; private way = 1; private cool = 1; private base = 0; private slots = new Map<Lang, number>();
  get live() { return this.men.filter(m => !m.dead); } get lord() { return this.men.find(m => m.lord && !m.dead) ?? null; }
  /** Một con thấy người: cả bầy cùng chồm dậy. */
  wake() { for (const m of this.live) if (!m.angry) m.rouse(); this.cool = 2.2; }
  slot(m: Lang) { return this.slots.get(m) ?? 0; }
  /** Mỗi khung một lần: chia chỗ đứng và cắt lượt đánh. */
  step(dt: number, a: Arena) {
    this.moon = Math.max(0, this.moon - dt); const on = this.live.filter(m => m.angry), p = a.chest; if (!on.length) { this.moon = 0; return; } this.base += this.way * dt * (this.moon ? 0.62 : 0.46); if (Math.random() < dt * 0.10) this.way = -this.way;
    // chỗ đứng cách đều nhau quanh người, ai đang gần chỗ nào thì nhận chỗ ấy nên không con nào phải chạy cắt mặt con khác
    const by = on.map(m => ({ m, a: Math.atan2(m.pos.x - p.x, m.pos.z - p.z) })).sort((x, y) => turn(x.a - this.base) - turn(y.a - this.base)); by.forEach((q, i) => this.slots.set(q.m, this.base - Math.PI + ((i + 0.5) / by.length) * Math.PI * 2));
    if ((this.cool -= dt) > 0) return; const ready = on.filter(m => m.ready); if (!ready.length) return; const back = a.player.yaw + Math.PI, far = (m: Lang) => Math.abs(turn(Math.atan2(m.pos.x - p.x, m.pos.z - p.z) - back)); // ưa đánh từ sau lưng
    ready.sort((x, y) => far(x) - far(y) + rnd(-0.9, 0.9)); const one = ready[0]; one.pounce(0); if (this.moon && ready.length > 1) { const q = ready.slice(1).sort((x, y) => Math.abs(turn(Math.atan2(y.pos.x - one.pos.x, y.pos.z - one.pos.z))) - Math.abs(turn(Math.atan2(x.pos.x - one.pos.x, x.pos.z - one.pos.z))))[0]; q.pounce(0.28); }
    this.cool = (this.moon ? rnd(1.2, 1.7) : rnd(1.3, 2.1)) * (on.length > 2 ? 1 : 0.85);
  }
  /** Lang Vương gục: trăng tắt, cả bầy khiếp vía. */
  scatter() { this.moon = 0; this.cool = 3.2; for (const m of this.live) m.fear(); }
}

export class Lang extends Thu {
  readonly hue = RED; readonly lord: boolean; readonly pack: Pack; private done = 0; private land = 0; private hold = 0; private rise = rnd(-0.6, 1.2); private sung = 0; private slashT = 5;
  constructor(lair: Lair, home: THREE.Vector3, a: Arena, art: QuadArt) { super(lair, home, a, art, { ...BREED.lang, size: BREED.lang.size * (lair.big ?? rnd(0.94, 1.05)) }); this.lord = (lair.big ?? 1) > 1.2; this.pack = Pack.of(lair.pack ?? -1); this.pack.men.push(this); this.max = this.hp = LANG.hp; this.go('tuan', rnd(0.5, 3)); }
  protected readonly moods: Mood[] = ['tru', 'hit', 'ngo', 'cao', 'vuon'];  protected readonly poised = 'vay'; get spare() { return this.lord && super.spare; }
  get name() { return this.lord ? 'Huyết Nguyệt Lang Vương' : 'Huyết Nguyệt Lang'; }
  /** Rời bầy hẳn: đã tan xác hoặc bị dọn đi. */
  leave() { const i = this.pack.men.indexOf(this); if (i >= 0) this.pack.men.splice(i, 1); }
  get ready() { return this.state === 'vay' && this.t > this.wait && this.pos.distanceTo(this.a.chest) < 26; }
  rouse() { this.angry = true; if (this.state !== 'choang') this.go('gam', this.lord ? 0.7 : rnd(0.7, 1.4)); }
  pounce(late: number) { this.hold = LANG.aim + late; this.done = 0; if (this.pos.distanceTo(this.a.chest) < 14) this.a.sound.growl(0.35); this.go('thu'); }
  fear() { if (this.state !== 'choang') this.go('so', rnd(1.8, 2.8)); }
  calm() { super.calm(); this.sung = 0; }
  private howl() { this.sung++; this.go('tru', 2.7); this.a.sound.howl(clamp(1.1 - this.pos.distanceTo(this.a.chest) / 120, 0.3, 1)); }
  think(dt: number) {
    const K = this.pack, p = this.a.chest, pl = this.a.player, to = p.clone().sub(this.pos), d = Math.hypot(to.x, to.z), dist = to.length(), q = this.q, A = q.act, moon = K.moon > 0; this.t += dt; this.danger = false; let rage = moon && this.angry ? 0.42 : 0; const chase = p.y - 1.0 + this.rise, hot = moon ? 1.22 : 1;
    if (K.live[0] === this) K.step(dt, this.a); if (!this.dead && this.angry && p.distanceTo(this.home) > LANG.leash) this.calm();
    switch (this.state) {
      case 'tuan': this.quiet(); if (this.t < this.wait && this.spd < 0.3 && this.wait > 4.5) A.lie = 1; this.roam(dt, 2.0, 17); if (this.angry || this.sees(dist, LANG.see)) { K.wake(); if (this.state === 'tuan') this.rouse(); } break;
      case 'gam': // xù lông, nhe nanh; con đầu đàn ngửa cổ tru gọi trăng
        this.quiet(); q.look = p; A.crouch = 0.35; A.roar = this.t < 0.6 ? 0.45 : 0; rage = Math.max(rage, 0.6); this.run(new V(), 6, dt, chase, this.yawTo(p)); if (this.t < dt * 1.5 && dist < 60) this.a.sound.growl(0.4); if (this.t > this.wait) { if (this.lord && !this.sung) this.howl(); else this.go('vay', rnd(0.4, 1.2)); } break;
      case 'tru': { // tru: lúc này đánh trúng là trăng không lên
        this.quiet(); q.look = null; const u = this.t / this.wait; this.danger = this.lord; A.howl = u < 0.86 ? 1 : 0; rage = 0.5; this.run(new V(), 6, dt, chase, this.yawTo(p)); const m = q.mouth; if (Math.random() < dt * 34) this.a.fx.mote(m, new V(rnd(-0.6, 0.6), rnd(2.5, 5), rnd(-0.6, 0.6)), 0.13, 1.1, RED);
        if (this.lord && !this.done && this.t > 0.75) { this.done = 1; for (const w of K.live) if (w !== this && w.state === 'vay') { w.go('tru', rnd(1.6, 2.2)); w.done = 1; } this.a.fx.ring(this.pos.clone().setY(this.pos.y + 0.3), 13, undefined, RED); this.a.brush?.moon(() => (this.dead || !K.moon ? null : this.a.chest), Math.atan2(this.pos.x - p.x, this.pos.z - p.z), 17, RED, LANG.moon); K.moon = LANG.moon; }
        if (this.t > this.wait) { this.done = 0; this.quiet(); this.go('vay', 0.3); } break;
      }
      case 'vay': { // chạy vòng quanh, mắt không rời con mồi
        this.quiet(); q.look = p; const far = d > 23, a = K.slot(this), r = LANG.ring * (this.lord ? 1.35 : 1) * (moon ? 0.9 : 1), g = new V(p.x + Math.sin(a) * r, 0, p.z + Math.cos(a) * r).sub(this.pos).setY(0), l = g.length(); this.run(g.multiplyScalar(far ? 17 / Math.max(l, 1) : Math.min(2.1, 12 / Math.max(l, 0.1))).addScaledVector(pl.vel, far ? 0.5 : 0.8), 4.5, dt, chase, l < 1.4 && this.spd < 1.6 ? this.yawTo(p) : null); A.crouch = far ? 0 : 0.16;
        if (dist < 3.4 && this.t > 0.5) { this.done = 0; this.go('tat'); break; } this.slashT -= dt; if (this.lord && this.t > this.wait) { if (this.sung < 2 && this.hp < this.max * 0.45 && !moon) this.howl(); else if (this.slashT < 0 && dist < 30 && dist > 6) { this.slashT = rnd(5, 8) / hot; this.done = 0; this.a.sound.growl(0.6); this.go('nguyet'); } } break;
      }
      case 'thu': // ép mình sát đất, mắt khoá vào người
        this.danger = true; rage = 0.5 + 0.5 * clamp(this.t / this.hold, 0, 1); q.look = p; A.crouch = 1; this.run(pl.vel.clone().multiplyScalar(0.7), 7, dt, chase, this.yawTo(p));
        if (this.t > this.hold / hot) { const T = clamp(dist / (LANG.leap * hot), 0.3, 0.75), aim = p.clone().addScaledVector(pl.vel, T * 0.8).setY(p.y - 0.9 + pl.vel.y * T * 0.4); this.land = T; this.vel.subVectors(aim, this.pos).divideScalar(T); this.vel.y += 0.5 * 22 * T; this.done = 0; this.quiet(); this.a.sound.whoosh(0.55); this.a.fx.puff(this.pos, 8, { v: 3.2, up: 1, size: 0.7, a: 0.26 }); this.go('vo'); } break;
      case 'vo': { // lao qua người rồi chạy tiếp sang bên kia, không đứng lại
        this.danger = true; rage = 1; A.leap = this.t < this.land * 0.85 ? 1 : 0; q.look = null; this.vel.y -= 22 * dt; const h = this.a.world.raycast(this.pos.clone().setY(this.pos.y + 1), this.vel.clone().normalize(), this.vel.length() * dt + 1.1); this.pos.addScaledVector(this.vel, dt); const g = this.floor(this.pos); this.face(Math.atan2(this.vel.x, this.vel.z), dt, 12); this.spd = 7; if (Math.random() < dt * 70) this.a.fx.mote(q.at(2).add(new V(rnd(-0.7, 0.7), rnd(-0.6, 0.6), rnd(-0.7, 0.7))), this.vel.clone().multiplyScalar(0.1), 0.15, 0.45, RED);
        if (!this.done && q.at(5).distanceTo(p) < (this.lord ? 2.5 : 2.0)) { this.done = 1; if (this.a.hit(LANG.bite * this.fierce * (this.lord ? 1.5 : 1), this.pos, 9)) { this.rip(p, 4.2, RED); this.a.brush?.gash(p.clone(), this.vel, RED, 0.9); } }
        if (this.pos.y <= g || (h && this.t > 0.1) || this.t > this.land + 0.5) { this.pos.y = Math.max(this.pos.y, g); this.vel.multiplyScalar(h ? 0.1 : 0.55).setY(0); this.fly = this.pos.y - g > 2 ? 1 : 0; this.quiet(); this.a.fx.puff(this.pos, 10, { v: 4, up: 1, size: 0.7, a: 0.26 }); this.go('luot', this.done ? 0.5 : 0.8); } break;
      }
      case 'luot': { this.quiet(); q.look = p; const f = new V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.run(f.multiplyScalar(10 * (1 - this.t / this.wait) + 3), 3, dt, this.fly ? chase : null); if (this.t > this.wait) this.go('vay', rnd(0.5, 1.3) / hot); break; }
      case 'tat': { this.danger = true; rage = 0.8; q.look = p; const u = this.t; A.crouch = 0.2; A.swipe = u < 0.24 ? u / 0.24 : u < 0.38 ? 1 - ((u - 0.24) / 0.14) * 2 : 0; this.run(pl.vel.clone().multiplyScalar(0.5), 7, dt, chase, this.yawTo(p)); if (!this.done && u > 0.27) { this.done = 1; this.rip(this.pos.clone().addScaledVector(this.dir, 2).setY(this.pos.y + 1.2), 4.4, RED, -1); this.a.sound.whoosh(0.4); if (dist < 3.9) this.a.hit(LANG.claw * this.fierce, this.pos, 7); } if (u > 0.6) { this.quiet(); this.go('vay', rnd(0.8, 1.4)); } break; }
      case 'nguyet': { // quào vào không khí, ba vành trăng máu bay tới
        this.danger = true; rage = 1; q.look = p; const n = moon ? 4 : 3, k = Math.min(n - 1, Math.floor(this.t / 0.36)), u = this.t - k * 0.36, way = k % 2 ? -1 : 1; A.crouch = 0.1; A.swipe = way * (u < 0.2 ? u / 0.2 : u < 0.32 ? 1 - ((u - 0.2) / 0.12) * 2 : 0); this.run(new V(), 6, dt, chase, this.yawTo(p));
        if (this.done <= k && u > 0.23) { this.done = k + 1; const o = this.pos.clone().addScaledVector(this.dir, 1.8).setY(this.pos.y + 1.7), v = p.clone().addScaledVector(pl.vel, Math.min(0.9, dist / 25) * 0.7).sub(o).normalize(); this.rip(o, 5.5, RED); this.a.sound.whoosh(0.6); this.a.perils?.wave(o, v, 4.2, 25, LANG.moonlit * this.fierce, RED, way * 0.75, 'vuot'); }
        if (this.t > n * 0.36 + 0.35) { this.quiet(); this.go('vay', 0.8); } break;
      }
      case 'so': { // cụp đuôi chạy dạt ra
        this.quiet(); q.look = null; A.crouch = 0.3; const w = to.clone().setY(0).normalize().multiplyScalar(-11); this.run(d > 26 ? w.multiplyScalar(0.05) : w, 4, dt, this.fly ? this.pos.y - 1 : null); if (this.t > this.wait) this.go('vay', rnd(0.8, 2)); break;
      }
      case 'choang': this.quiet(); q.look = null; A.crouch = 0.6 * Math.max(0, 1 - this.t / this.wait); this.run(new V(), 2.5, dt, this.fly ? this.pos.y - 1 : null, this.yaw); if (this.t > this.wait) this.go('vay', 0.6); break;
      case 'chet': this.die(dt); break;
    }
    if (!this.dead) this.apart(dt); this.settle(dt, rage);
  }
  /** Hai con không chồng lên nhau. */
  private apart(dt: number) { for (const m of this.pack.men) if (m !== this && !m.dead) { const x = this.pos.x - m.pos.x, z = this.pos.z - m.pos.z, l = Math.hypot(x, z), r = this.breed.size * 0.62; if (l < r && l > 0.01 && Math.abs(this.pos.y - m.pos.y) < 3) { const k = (r - l) * damp(5, dt); this.pos.x += (x / l) * k; this.pos.z += (z / l) * k; } } }
  protected flinch(kind: PalmKind, dir: THREE.Vector3) {
    this.q.glow.uHit.value = 1; if (!this.pack.live.every(m => m.angry)) this.pack.wake(); const big = kind === 3 || kind === 5 || kind > 6, open = this.state === 'thu' || this.state === 'nguyet' || this.state === 'tru'; if (this.state === 'vo') return;
    if ((big || open) && this.daze(kind)) { this.vel.copy(dir).setY(0).multiplyScalar(kind === 5 ? 15 : 9); this.go('choang', kind === 5 || kind === 8 || kind === 10 ? 1.5 : 0.9); } else this.vel.addScaledVector(dir, 3.5).setY(0);
  }
  protected fall() { this.q.glow.uHit.value = 1.4; this.vel.multiplyScalar(0.3); if (this.lord) { this.a.sound.howl(0.8); this.pack.scatter(); } else this.a.sound.growl(0.7); }
}
