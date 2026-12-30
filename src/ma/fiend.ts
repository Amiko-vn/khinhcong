import * as THREE from 'three';
import { clamp, damp, sstep } from '../core/noise';
import { GOLD, WHITE, type Hue } from '../core/burst';
import type { PalmKind } from '../player/palm';
import { Foe, type Arena, type Lair } from '../beast/foe';
import type { ShotKind } from '../beast/shots';
import type { Body, PoseName } from './body';
import { MOVES, type Move, type MoveName } from './moves';
import type { Perils } from './perils';
import type { Fiend } from './roster';

const V = THREE.Vector3, UP = new V(0, 1, 0), DOWN = new V(0, -1, 0);
/** Những thứ một ma đầu cần hỏi cả đám: chiêu thức chung, khí huyết người chơi, xin lượt đánh, gọi thêm quân, báo đổi giai đoạn. */
export interface Band { perils: Perils; /** Khí huyết tối đa của người chơi, để sát thương tính theo phần. */ life(): number; may(m: Ma): boolean; call(m: Ma, n: number): void; wake(m: Ma): void; rage(m: Ma): void; mates(m: Ma): Ma[] }
/** `late`: chậm nhất chừng này giây phải ra đòn; `air`: người chơi ở cao hơn mặt đất chừng này thì bay lên theo. */
export const MA = { late: 2.6, air: 3.2, tired: 1.25, elite: 1.28 };

/** Một ma đầu: đứng canh, thấy người thì áp sát, chọn chiêu theo khoảng cách, lấy đà cho thấy rồi mới đánh, đánh xong hở sườn một nhịp. */
export class Ma extends Foe {
  readonly name: string; readonly group: THREE.Group; declare a: Arena; big: number; hue: Hue; n = 0; keep: THREE.Vector3 | null = null; /** Còn nửa khí huyết: ra chiêu dày hơn và có chiêu mới. */ raged = false; readonly boss: boolean; age = 0;
  private yaw = 0; private done = new Set<string>(); private move: MoveName | null = null; private cool = new Map<MoveName, number>(); private dartT = 0; private fall_ = false; private poise = 0; private orbit = Math.random() < 0.5 ? 1 : -1; private last: MoveName | null = null; private ghost = 0; private fly = 0; private bob = Math.random() * 9; private floor = 0; private lean = new V(); private had = 0; private puff = 0; private wasDash = 0;
  constructor(readonly k: Fiend, readonly body: Body, lair: Lair, home: THREE.Vector3, yaw: number, a: Arena, private band: Band, readonly chief = false) {
    super(lair, home, a); this.name = chief ? `${k.name} đầu mục` : k.name; this.group = body.group; this.yaw = yaw; this.big = (k.tall / 1.8) * (chief ? MA.elite : 1); this.hue = k.hue; this.boss = !!k.boss; this.pos.copy(home); this.floor = home.y; this.go('canh'); this.body.pose(this.boss ? 'uy' : 'nghi', 6); this.dir.set(Math.sin(yaw), 0, Math.cos(yaw));
  }
  // ——— cho các chiêu dùng
  get peril() { return this.band.perils; }
  get sound() { return this.a.sound; }
  get heart() { return new V(this.pos.x, this.pos.y + 1.12 * this.big, this.pos.z); }
  /** Lòng bàn tay phải, chỗ phép bắn ra. */
  get palm() { return this.body.hand.clone(); }
  get gap() { return this.heart.distanceTo(this.a.chest); }
  /** Sát thương: phần khí huyết của người chơi mà một đòn cỡ `k` lấy đi. */
  dmg(k: number) { return this.k.bite * k * this.fierce * this.band.life(); }
  once(s: string) { if (this.done.has(s)) return false; this.done.add(s); return true; }
  pose(p: PoseName, quick = 10) { this.body.pose(p, quick); }
  front(d: number) { return new V(this.pos.x + Math.sin(this.yaw) * d, this.pos.y + 0.1, this.pos.z + Math.cos(this.yaw) * d); }
  /** Chỗ người chơi sẽ tới sau `t` giây. */
  lead(t: number) { return this.a.chest.clone().addScaledVector(this.a.player.vel, t); }
  floorAt() { const h = this.a.world.raycast(new V(this.pos.x, this.pos.y + 1.5, this.pos.z), DOWN, 60); return new V(this.pos.x, Math.max(0.1, h ? h.point.y : 0) + 0.1, this.pos.z); }
  /** Lướt thẳng về phía người `d` mét trong `t` giây. */
  dart(d: number, t = 0.2) { if (d <= 0.05) { this.vel.multiplyScalar(0.3); this.dartT = 0.1; return; } const v = this.a.chest.clone().sub(this.heart); if (v.y < 0 && this.pos.y - this.floor < 1) v.y = 0; this.vel.copy(v.normalize()).multiplyScalar(d / t); this.dartT = t; this.dir.copy(v).setY(0).normalize(); this.yaw = Math.atan2(v.x, v.z); }
  /** Nhảy vọt lên rồi rơi trúng chỗ người đang đứng sau `t` giây. */
  leap(t: number) { const to = this.lead(0.25); to.y = this.floorY(to); const d = to.sub(this.pos); this.vel.set(d.x / t, d.y / t + 21 * t, d.z / t); this.dartT = 0; this.fall_ = true; }
  private floorY(p: THREE.Vector3) { const h = this.a.world.raycast(new V(p.x, p.y + 1, p.z), DOWN, 90); return Math.max(0.1, h ? h.point.y : 0); }
  /** Vừa chạm đất sau cú nhảy. */
  landed(_dt: number) { return !this.fall_; }
  slam(r: number, wave: number, k: number) { const p = this.floorAt(), fx = this.a.fx; this.peril.zone('no', p, r, 0.02, this.dmg(k), this.hue); this.peril.ring(p, wave, 19, this.dmg(0.8), this.hue); this.sound.thud(1); this.peril.kick = 1; fx.puff(p, 46, { v: 13, up: 5, size: 1.6, a: 0.32, life: 1.5 }); fx.ring(p, r * 2, undefined, this.hue); }
  /** Trận đồ báo chỗ sắp giáng xuống, bám theo người. */
  mark(r: number, t: number) { const p = () => { const q = this.lead(0.2); q.y = this.floorY(q) + 0.2; return q; }, at = p(); let u = 0; this.a.fx.burst.rune(at, UP, r, this.hue, t, 0.8, () => (this.dead || (u += 0.016) > t * 0.6 ? null : p())); }
  /** Vệt chém trước mặt. */
  arc(reach: number, roll: number) { const p = this.heart.addScaledVector(this.dir, reach * 0.4); this.a.fx.burst.slash(p, reach * 1.7, this.hue, 0.26); this.streak = { t: 0, roll, reach }; }
  streak: { t: number; roll: number; reach: number } | null = null;
  /** Xét trúng trong tầm tay: `half` radian mỗi bên. */
  sweep(reach: number, half: number, k: number) { const d = this.a.chest.clone().sub(this.heart), l = d.length(); if (l > reach + 0.35) return false; d.y *= 0.4; if (l > 1.1 && d.angleTo(this.dir) > half) return false; return this.a.hit(this.dmg(k), this.heart, 9 + this.big * 2); }
  trail(k = 1) { const c = this.heart; for (let i = 0; i < 2; i++) this.a.fx.mote(c.clone().add(new V((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.4).multiplyScalar(this.big)), this.vel.clone().multiplyScalar(0.12), 0.18, 0.45, this.hue); if (k > 1 && Math.random() < 0.4) this.a.fx.puff(this.floorAt(), 3, { v: 3, up: 3, size: 1, a: 0.25 }); }
  blade(roll: number, w: number, speed: number, k: number) { const p = this.heart, d = this.lead(Math.min(0.7, this.gap / speed) * 0.7).sub(p); this.peril.wave(p.addScaledVector(d.clone().normalize(), 1.2 * this.big), d, w, speed, this.dmg(k), this.hue, roll); }
  /** Ném một viên từ lòng bàn tay, lệch `turn` radian so với hướng tới người, hất lên `lift`. */
  shot(kind: ShotKind, speed: number, turn: number, k: number, lift = 0) { const p = this.heart.addScaledVector(this.dir, 0.9 * this.big), d = this.lead(Math.min(0.7, this.gap / speed) * 0.65).sub(p).normalize().applyAxisAngle(UP, turn); d.y += lift; this.fire(kind, p, d, speed, k); }
  fire(kind: ShotKind, p: THREE.Vector3, d: THREE.Vector3, speed: number, k: number) { this.a.shots.fire(kind, p, d.normalize().multiplyScalar(speed), this.dmg(k)); }
  nova(kind: ShotKind, n: number, speed: number, k: number) { const c = this.heart; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, d = new V(Math.cos(a), 0.05, Math.sin(a)); this.fire(kind, c.clone().addScaledVector(d, 1.2), d, speed, k); } this.a.fx.burst.flash(c, 7, this.hue, 0.3); }
  zone(kind: 'cot' | 'bang' | 'no', p: THREE.Vector3, r: number, late: number, k: number) { this.peril.zone(kind, p, r, late, this.dmg(k), this.hue); }
  /** Tan thành khói (1) hay hiện lại (0). */
  fade(k: number) { if (this.ghost < 0.05 && k > 0.05) this.a.fx.puff(this.heart, 20, { v: 3.5, up: 2, size: 1.1 * this.big, a: 0.42, life: 1, c: [0.12, 0.09, 0.14] }); this.ghost = clamp(k, 0, 1); }
  behind(d: number) { const f = this.a.player.yaw, p = this.a.player.pos; this.jump(new V(p.x - Math.sin(f) * d, p.y, p.z - Math.cos(f) * d)); }
  beside(d: number, a: number) { const p = this.a.player.pos; this.jump(new V(p.x + Math.sin(a) * d, p.y + 0.5, p.z + Math.cos(a) * d)); }
  private jump(p: THREE.Vector3) { // không hiện ra trong vách
    const c = this.a.chest, d = p.clone().setY(p.y + 1).sub(c), l = d.length(), h = this.a.world.raycast(c, d.normalize(), l + 0.6); if (h) p.copy(c).addScaledVector(d, Math.max(0.5, h.distance - 0.8)).setY(p.y); const f = this.floorY(p.clone().setY(p.y + 0.6)); if (p.y < f) p.y = f; this.pos.copy(p); this.vel.set(0, 0, 0); this.face(1); this.a.fx.puff(this.heart, 14, { v: 3, up: 2, size: 1 * this.big, a: 0.4, life: 0.9, c: [0.12, 0.09, 0.14] });
  }
  call(n: number) { this.band.call(this, n); }

  // ——— vòng đời
  balls(): [THREE.Vector3, number, number][] { const b = this.big, h = this.heart; if (this.ghost > 0.5) return [[h.setY(-999), 0.01, 0]]; return [[h, 0.62 * b, 1], [new V(h.x, this.pos.y + 1.68 * b, h.z), 0.27 * b, 1.4], [new V(h.x, this.pos.y + 0.45 * b, h.z), 0.45 * b, 1]]; }
  calm() { if (this.dead) return; this.angry = this.danger = false; this.hp = this.prev = this.max; this.raged = false; this.ghost = 0; this.dartT = 0; this.fall_ = false; this.go('ve'); this.streak = null; }
  private face(k: number) { const d = this.a.chest, y = Math.atan2(d.x - this.pos.x, d.z - this.pos.z), e = Math.atan2(Math.sin(y - this.yaw), Math.cos(y - this.yaw)); this.yaw += e * k; this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  private choose() {
    const d = this.gap, all = this.raged && this.k.rage ? [...this.k.moves, ...this.k.rage, ...this.k.rage] : this.k.moves; const ok = all.filter(m => { const q = MOVES[m]; return d >= q.near - 1 && d <= q.far && (this.cool.get(m) ?? 0) <= this.age && (m !== this.last || all.length < 3); }); return ok.length ? ok[Math.floor(Math.random() * ok.length)] : null;
  }
  private begin(m: MoveName) { const q = MOVES[m]; this.move = this.last = m; this.cool.set(m, this.age + q.cool * (this.raged ? 0.7 : 1)); this.done.clear(); this.n = 0; this.keep = null; this.go('lay', q.wind * (this.raged ? 0.85 : 1)); this.pose(q.lay, 8 / Math.max(0.4, q.wind)); this.sound.charge(q.wind); q.start?.(this); if (this.boss) this.a.fx.burst.flash(this.heart, 3 * this.big, this.hue, q.wind * 0.7); }
  think(dt: number) {
    this.t += dt; this.age += dt; const P = this.a.player, d = this.gap, q: Move | null = this.move ? MOVES[this.move] : null; this.danger = this.state === 'lay' && d < 45; this.poise = Math.max(0, this.poise - dt * this.max * 0.03); if (this.angry && !this.had) { this.had = 1; this.band.wake(this); } if (!this.angry) this.had = 0;
    if (!this.dead && this.angry && this.a.chest.distanceTo(this.home) > this.k.leash) this.calm(); if (this.dead) { this.dying(dt); return; }
    if (this.boss && !this.raged && this.hp < this.max * 0.5 && this.state !== 'lay' && this.state !== 'danh') { this.raged = true; this.go('gian', 1.6); this.done.clear(); this.pose('gom', 8); this.sound.charge(0.7); this.band.rage(this); this.vel.set(0, 0, 0); this.dartT = 0; }
    const up = P.pos.y - this.floorBelow(dt), air = up > MA.air && P.mode !== 'ground', want = new V();
    switch (this.state) {
      case 'canh': { // đứng canh
        const y = this.floor + (this.boss ? 0.55 + Math.sin(this.age * 0.9 + this.bob) * 0.12 : 0); this.vel.set(0, 0, 0); this.pos.y += (y - this.pos.y) * damp(4, dt); if (d < this.k.see && P.mode !== undefined || this.angry) { this.angry = true; this.go('ap', 0.4 + Math.random() * (this.boss ? 1.6 : 0.8)); if (!this.boss) this.sound.screech(0.12); } break; }
      case 've': // về chỗ
        want.subVectors(this.home, this.pos); if (want.length() < 0.6) { this.go('canh'); this.floor = this.home.y; this.pose(this.boss ? 'uy' : 'nghi', 6); break; } this.pose('luot', 6); this.yaw = Math.atan2(want.x, want.z); this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.steer(want.clampLength(0, this.k.speed), 3, dt, 0.4); if (this.t > 14) this.pos.copy(this.home); if (d < this.k.see * 0.8 && this.a.chest.distanceTo(this.home) < this.k.leash * 0.8) this.angry = true, this.go('ap', 0.5); break;
      case 'ap': { // áp sát, lượn quanh ở khoảng cách vừa tầm, chờ lượt
        this.face(damp(7, dt)); const near = this.boss ? 9 + 3 * Math.sin(this.age * 0.5) : 5.5 + (this.bob % 3), far = d > near + 5, to = this.a.chest.clone().sub(this.heart), l = to.length() || 1, side = new V(this.dir.z, 0, -this.dir.x);
        want.copy(to).divideScalar(l).multiplyScalar(clamp((l - near) * 1.6, -this.k.speed * 0.5, this.k.speed * (1 + clamp((l - 20) / 25, 0, 1.6)))).addScaledVector(side, this.orbit * this.k.speed * (far ? 0.12 : 0.30)); if (l > 14) want.addScaledVector(P.vel, 0.7); if (!air) want.y = (this.floor + 0.35 - this.pos.y) * 4; else want.y += (P.pos.y + 0.4 - this.pos.y) * 1.5;
        for (const m of this.band.mates(this)) { const v = this.pos.clone().sub(m.pos), k = v.length(), r = 2.4 * (this.big + m.big) / 2; if (k < r && k > 0.01) want.addScaledVector(v.divideScalar(k), (r - k) * 6); }
        this.steer(want, 4, dt, 0.3); this.pose(this.vel.lengthSq() > 60 ? 'luot' : this.boss ? 'uy' : 'nghi', 7); if (Math.random() < dt * 0.25) this.orbit *= -1;
        if (this.t > this.wait && (this.boss || this.band.may(this))) { const m = this.choose(); if (m) this.begin(m); else if (this.t > this.wait + MA.late && d > 40) this.go('ap', 0); } break; }
      case 'lay': // lấy đà
        this.face(damp(this.t < this.wait * 0.8 ? 9 : 2, dt)); if (q?.chase) want.copy(this.a.chest).sub(this.heart).clampLength(0, 1).multiplyScalar(d > 3 * this.big ? this.k.speed * 0.8 : 0); else want.set(0, 0, 0); if (air) want.y += (P.pos.y + 0.3 - this.pos.y) * 1.2; else want.y = (this.floor + 0.3 - this.pos.y) * 4; this.steer(want, 6, dt, 0.25); if (Math.random() < dt * 30) { const a = Math.random() * 6.283, c = this.heart, r = 1.6 * this.big; const p = c.clone().add(new V(Math.cos(a) * r, (Math.random() - 0.5) * 2, Math.sin(a) * r)); this.a.fx.mote(p, c.sub(p).multiplyScalar(2.2), 0.13, 0.4, this.hue); }
        if (this.t > this.wait) this.go('danh'); break;
      case 'danh': // ra đòn
        if (this.fall_) { this.vel.y -= 42 * dt; this.pos.addScaledVector(this.vel, dt); if (this.vel.y < 0) { const y = this.floorY(this.pos.clone().setY(this.pos.y + 1.5)); if (this.pos.y <= y + 0.15) { this.pos.y = y + 0.05; this.vel.set(0, 0, 0); this.fall_ = false; this.floor = y; } } }
        else if (this.dartT > 0) { this.dartT -= dt; const v = this.vel.length(), h = v > 1 ? this.a.world.raycast(this.heart, this.vel.clone().divideScalar(v), v * dt + 0.7 * this.big) : null; if (h && h.normal.y < 0.6) { this.dartT = 0; this.vel.multiplyScalar(0.1); if (this.move === 'huc' || this.move === 'lao') { this.sound.thud(1); this.peril.kick = 0.6; this.a.fx.puff(h.point, 26, { v: 7, up: 4, size: 1.2, a: 0.3 }); this.stun(2.2); break; } } this.pos.addScaledVector(this.vel, dt); const y = this.floorY(this.pos.clone().setY(this.pos.y + 0.8)); if (this.pos.y < y + 0.12) this.pos.y = y + 0.12; if (this.dartT <= 0) this.vel.multiplyScalar(0.18); }
        else { this.face(damp(this.ghost > 0 ? 14 : 4.5, dt)); want.set(0, air ? (P.pos.y + 0.3 - this.pos.y) * 1.2 : (this.floor + 0.3 - this.pos.y) * 4, 0); this.steer(want, 6, dt, 0.2); }
        if (q!.go(this, this.t, dt)) { this.ghost = 0; this.fall_ = false; this.go('ho', q!.rest * (this.raged ? 0.7 : 1)); this.pose(this.boss ? 'uy' : 'nghi', 5); this.move = null; } break;
      case 'ho': want.set(0, air ? 0 : (this.floor + 0.25 - this.pos.y) * 4, 0); this.steer(want, 3, dt, 0.2); this.face(damp(2, dt)); if (this.t > this.wait) this.go('ap', this.boss ? 0.15 + Math.random() * 0.5 : 0.8 + Math.random() * 1.4); break;
      case 'gian': // nổi giận: gom khí rồi bung ra
        this.steer(want.set(0, (this.floor + 1.6 - this.pos.y) * 2.5, 0), 4, dt, 0.3); this.face(damp(5, dt)); this.hp = Math.max(this.hp, this.max * 0.5); if (this.t > 0.8 && this.once('bung')) { this.pose('dang', 24); this.sound.roar(1); this.sound.thunder(0.9, 0); const p = this.floorAt(), B = this.a.fx.burst; B.pillar(p, 80, 11, this.hue, 1.5); B.flash(this.heart, 20, this.hue, 0.5); B.rune(p, UP, 11, this.hue, 2, 1.2); this.peril.ring(p, 26, 22, this.dmg(0.7), this.hue); this.peril.kick = 1.2; } if (this.t > this.wait + 0.4) this.go('ap', 0.3); break;
      case 'choang': this.vel.multiplyScalar(1 - 3 * dt); want.copy(this.vel).setY(air ? 0 : (this.floor + 0.15 - this.pos.y) * 5); this.steer(want, 5, dt, 0.15); if (this.t > this.wait) { this.go('ap', 0.3); this.poise = 0; } break;
    }
    const s = this.streak; if (s && (s.t += dt) > 0.3) this.streak = null;
  }
  private floorT = 0;
  /** Mặt đất dưới chân, dò lại mười lần mỗi giây. */
  private floorBelow(dt: number) { if (this.state !== 'canh' && (this.floorT -= dt) < 0) { this.floorT = 0.1; this.floor = this.floorY(this.pos.clone().setY(this.pos.y + 1.2)); } return this.floor; }
  private stun(t: number) { this.go('choang', t); this.move = null; this.ghost = 0; this.dartT = 0; this.fall_ = false; this.pose('bat', 18); this.body.u.uHit.value = 1; }
  protected flinch(kind: PalmKind, dir: THREE.Vector3, _weak: boolean) {
    this.body.u.uHit.value = 0.9; const heavy = kind === 3 || kind === 5 || kind > 6; if (this.state === 'gian' || this.state === 'choang') return; const lost = this.prev - this.hp; this.prev = this.hp; this.poise += lost * (this.state === 'lay' ? 1.6 : 1);
    if (this.k.poise ? this.poise > this.max * this.k.poise : heavy || this.state === 'lay') { this.vel.copy(dir).setY(0).normalize().multiplyScalar(this.boss ? 9 : 15); this.vel.y = 2; this.stun(this.boss ? 1.9 : kind > 6 ? 1.2 : 0.85); this.a.fx.burst.flash(this.heart, 5 * this.big, WHITE, 0.25); } else if (!this.boss && this.state === 'ap') this.vel.addScaledVector(dir, 5);
  }
  private prev = 1e9;
  scale(hp: number, fierce: number) { super.scale(hp, fierce); this.prev = this.hp; }
  protected fall() { this.body.u.uHit.value = 1.3; this.pose('bat', 14); this.vel.copy(this.dir).multiplyScalar(-6).setY(4); this.ghost = 0; this.dartT = 0; if (this.boss) { this.sound.roar(1); this.peril.kick = 1.3; } else this.sound.screech(0.3); }
  private dying(dt: number) {
    const hold = this.boss ? 1.3 : 0.25, span = this.boss ? 2.4 : 1.1, g = this.floorBelow(dt); this.vel.multiplyScalar(1 - 2.5 * dt); this.vel.y += (this.boss ? ((g + 1.4 - this.pos.y) * 3 - this.vel.y) * 4 : -14) * dt; this.pos.addScaledVector(this.vel, dt); if (this.pos.y < g) { this.pos.y = g; this.vel.y = 0; } const k = clamp((this.t - hold) / span, 0, 1); this.body.u.uDie.value = k; if (this.boss) this.pose(this.t < hold ? 'bat' : 'dang', 5);
    if (this.boss && this.t < hold && Math.random() < dt * 14) this.a.fx.burst.flash(this.heart.add(new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2 * this.big)), 3, this.hue, 0.2);
    if (k > 0 && Math.random() < dt * (this.boss ? 160 : 60)) this.a.fx.mote(this.heart.add(new V((Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.2).multiplyScalar(this.big)), new V(Math.random() - 0.5, 2 + Math.random() * 4, Math.random() - 0.5), 0.17, 1.2, this.hue); if (this.boss && k >= 1 && this.once('tan')) { const p = this.heart, B = this.a.fx.burst; B.flash(p, 26, GOLD, 0.6); B.pillar(this.floorAt(), 90, 12, GOLD, 1.6); } if (this.t > hold + span + 0.1) this.gone = true;
  }
  show(dt: number, near: boolean) {
    this.group.visible = near && this.ghost < 0.98; if (!near) return; const g = this.group, u = this.body.u; g.position.copy(this.pos); g.rotation.set(0, this.yaw, 0);
    const v = this.lean.copy(this.vel).applyAxisAngle(UP, -this.yaw), c = this.a.chest, d = c.clone().sub(this.heart), fly = this.state === 'canh' ? (this.boss ? 0.45 : 0) : sstep(0.15, 0.7, this.pos.y - this.floor); this.fly += (fly - this.fly) * damp(5, dt);
    const look = this.angry && !this.dead ? { x: clamp(Math.atan2(Math.sin(Math.atan2(d.x, d.z) - this.yaw), Math.cos(Math.atan2(d.x, d.z) - this.yaw)), -0.9, 0.9), y: clamp(-Math.atan2(d.y - 0.5 * this.big, Math.hypot(d.x, d.z)), -0.5, 0.5) } : { x: Math.sin(this.age * 0.37 + this.bob) * 0.35, y: 0 }; if (!this.dead) u.uDie.value = this.ghost; const r = this.dead ? 1 : this.state === 'lay' ? 0.35 + 0.65 * clamp(this.t / this.wait, 0, 1) : this.state === 'danh' ? 0.8 : this.state === 'gian' ? 1.2 : this.raged ? 0.45 : 0; u.uRage.value += (r - u.uRage.value) * damp(9, dt);
    this.body.update(dt, v, look, this.fly);
    if ((this.boss || this.raged) && !this.dead && this.ghost < 0.3 && (this.puff -= dt) < 0) { this.puff = this.raged ? 0.05 : 0.13; const p = this.pos.clone().add(new V((Math.random() - 0.5) * 1.6, 0.2 + Math.random() * 1.8, (Math.random() - 0.5) * 1.6).multiplyScalar(this.big)); this.a.fx.mote(p, new V((Math.random() - 0.5) * 0.8, 1 + Math.random() * 1.6, (Math.random() - 0.5) * 0.8), 0.10 + (this.raged ? 0.05 : 0), 1.1, this.hue); }
  }
}
