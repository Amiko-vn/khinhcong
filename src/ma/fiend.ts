import * as THREE from 'three';
import { clamp, damp, sstep } from '../core/noise';
import { GOLD, WHITE, type Hue } from '../core/burst';
import { PALMS, type PalmKind } from '../player/palm';
import { Foe, type Arena, type Lair } from '../beast/foe';
import type { ShotKind } from '../beast/shots';
import type { Body } from './body';
import type { Brush, Sect } from './brush';
import type { PoseName, SwingName } from './poses';
import { MOVES, type Move, type MoveName } from './moves';
import type { Perils } from './perils';
import type { Fiend } from './roster';
import { seaAt } from '../world/wild/regions';
/** Mỗi phái rút hồn vía ra thành thứ gì. */
const SOUL: Record<Sect, string> = { huyet: 'huyet', quy: 'quy', bang: 'han', chien: 'huyet', kiem: 'am', chinh: 'am', hai: 'am' };

const V = THREE.Vector3, UP = new V(0, 1, 0), DOWN = new V(0, -1, 0), RED: Hue = [1.7, 0.16, 0.10];
/** Những thứ một ma đầu cần hỏi cả đám: chiêu thức chung, khí huyết người chơi, xin lượt đánh, gọi thêm quân, báo đổi giai đoạn.
 *  `feat`: người chơi vừa làm được gì: 'pha' phá chiêu, 'ne' né sát nút, 'vo' đánh vỡ thế, 'do' bị đỡ. */
export interface Band { perils: Perils; brush: Brush; /** Khí huyết của một người tu cùng cảnh giới với tên này, để sát thương tính theo phần. */ life(m: Ma): number; may(m: Ma): boolean; call(m: Ma, n: number): void; wake(m: Ma): void; rage(m: Ma): void; mates(m: Ma): Ma[]; order(m: Ma): void; feat(kind: 'pha' | 'ne' | 'vo' | 'do', m: Ma): void }
/** `air`: người chơi ở cao hơn mặt đất chừng này thì bay lên theo; `elite`: đầu mục to hơn mấy phần; `run`, `walk`: chạy và bước quanh nhanh cỡ nào (m/s); `open`: đang hở sườn thì ăn đòn nặng gấp mấy; `ward`: đỡ được thì đòn còn mấy phần. */
export const MA = { air: 3.2, elite: 1.28, run: 6.8, walk: 2.1, open: 1.5, ward: 0.25, late: 2.4 };
type Mode = 'giu' | 'dan' | 'lui' | 'vong' | 'doa';
const HEAVY = (k: PalmKind) => k === 3 || k === 5 || k > 6;

/** Một ma đầu. Đọc đòn của người chơi rồi mới chọn cách đáp: đỡ, né, trả miếng, chen vào lúc người đang vận chiêu. Lấy đà cho thấy rồi mới đánh, đánh hụt hay hết chuỗi thì hở sườn một nhịp. */
export class Ma extends Foe {
  readonly name: string; readonly group: THREE.Group; declare a: Arena; big: number; hue: Hue; n = 0; keep: THREE.Vector3 | null = null; /** Còn nửa khí huyết: ra chiêu dày hơn và có chiêu mới. */ raged = false; readonly boss: boolean; age = 0;
  private yaw = 0; private done = new Set<string>(); private move: MoveName | null = null; private cool = new Map<MoveName, number>(); private dartT = 0; private drop = false; private poise = 0; private orbit = Math.random() < 0.5 ? 1 : -1; private last: MoveName | null = null; private ghost = 0; private bob = Math.random() * 9; private floor = 0; private had = 0; private puff = 0; private prev = 1e9;
  private mode: Mode = 'giu'; private modeT = 0; private links = 0; /** Còn hở sườn mấy giây. */ private bare = 0; private armed = false; private plan: { act: 'do' | 'ne' | 'chen' | 'ho'; at: number } | null = null; private seen = 0; private seenT = 0; private neCool = 0; private wardT = 0; private soar = 0; private tip = new V(); private roll: { axis: 'x' | 'y' | 'z'; t: number; span: number; by: number } | null = null; private lying = 0; private pant = 0; private slip = new V(); private spot = new V(); private hitBy = new V(0, 0, 1); private touchdown = 0; private hand_ = true;
  constructor(readonly k: Fiend, readonly body: Body, lair: Lair, home: THREE.Vector3, yaw: number, a: Arena, private band: Band, readonly chief = false) {
    super(lair, home, a); this.name = chief ? `${k.name} đầu mục` : k.name; this.group = body.group; this.yaw = yaw; this.big = (k.tall / 1.8) * (chief ? MA.elite : 1); this.hue = k.hue; this.boss = this.grand = !!k.boss; this.pos.copy(home); this.floor = home.y; this.go('canh', 1 + Math.random() * 4); this.body.pose(this.idle, 6); this.dir.set(Math.sin(yaw), 0, Math.cos(yaw)); this.spot.copy(home);
  }
  private get idle(): PoseName { return this.k.float ? 'uy' : this.bob % 3 < 1.2 && !this.boss ? 'vac' : 'nghi'; }
  /** Thế thủ của riêng loại này. */
  private get ready(): PoseName { return this.k.float ? 'uy2' : (this.k.build.arm?.off ?? 0) !== 0 && (this.k.build.arm!.off! > 0.2 || this.k.build.arm!.both) ? 'the2' : 'the'; }
  // ——— cho các chiêu dùng
  get peril() { return this.band.perils; }
  get brush() { return this.band.brush; }
  get sound() { return this.a.sound; }
  get heart() { return new V(this.pos.x, this.pos.y + 1.12 * this.big, this.pos.z); }
  /** Lòng bàn tay phải, chỗ phép bắn ra. */
  get palm() { return this.body.hand.clone(); }
  get gap() { return this.heart.distanceTo(this.a.chest); }
  /** Sát thương: phần khí huyết của người chơi mà một đòn cỡ `k` lấy đi. */
  dmg(k: number) { return this.k.bite * k * this.fierce * this.band.life(this); }
  once(s: string) { if (this.done.has(s)) return false; this.done.add(s); return true; }
  pose(p: PoseName, quick = 10) { this.body.pose(p, quick); }
  swing(s: SwingName, rate = 1) { this.body.swing(s, rate); }
  front(d: number) { return new V(this.pos.x + Math.sin(this.yaw) * d, this.pos.y + 0.1, this.pos.z + Math.cos(this.yaw) * d); }
  /** Chỗ người chơi sẽ tới sau `t` giây. */
  lead(t: number) { return this.a.chest.clone().addScaledVector(this.a.player.vel, t); }
  floorAt() { const h = this.a.world.raycast(new V(this.pos.x, this.pos.y + 1.5, this.pos.z), DOWN, 60); return new V(this.pos.x, Math.max(seaAt(this.pos.x, this.pos.z) + 0.1, h ? h.point.y : 0) + 0.1, this.pos.z); }
  /** Lướt thẳng về phía người `d` mét trong `t` giây. */
  dart(d: number, t = 0.2) { if (d <= 0.05) { this.vel.multiplyScalar(0.3); this.dartT = 0.08; return; } const v = this.a.chest.clone().sub(this.heart); if (v.y < 0 && this.pos.y - this.floor < 1) v.y = 0; this.vel.copy(v.normalize()).multiplyScalar(d / t); this.dartT = t; this.dir.copy(v).setY(0).normalize(); this.yaw = Math.atan2(v.x, v.z); if (this.soar < 0.4 && d > 2.5) this.a.fx.puff(this.pos.clone().setY(this.pos.y + 0.1), 6, { v: 2.4, up: 1.2, size: 0.8 * this.big, a: 0.22, life: 0.8 }); }
  /** Nhảy vọt lên rồi rơi trúng chỗ người đang đứng sau `t` giây. */
  leap(t: number) { const to = this.lead(0.25); to.y = this.floorY(to); const d = to.sub(this.pos); this.vel.set(d.x / t, d.y / t + 21 * t, d.z / t); this.dartT = 0; this.drop = true; this.a.fx.puff(this.pos.clone().setY(this.pos.y + 0.1), 10, { v: 4, up: 2, size: 1 * this.big, a: 0.26, life: 0.9 }); }
  protected floorY(p: THREE.Vector3) { const h = this.a.world.raycast(new V(p.x, p.y + 1, p.z), DOWN, 90); return Math.max(seaAt(p.x, p.z) + 0.1, h ? h.point.y : 0); }
  /** Vừa chạm đất sau cú nhảy. */
  landed(_dt: number) { return !this.drop; }
  slam(r: number, wave: number, k: number) { const p = this.floorAt(), fx = this.a.fx; this.peril.zone('no', p, r, 0.02, this.dmg(k), this.hue); if (wave) this.peril.ring(p, wave, 19, this.dmg(0.8), this.hue); this.sound.thud(1); this.peril.kick = wave ? 1 : 0.5; fx.puff(p, wave ? 46 : 20, { v: wave ? 13 : 7, up: 5, size: 1.6, a: 0.32, life: 1.5 }); this.crack(r * 1.25, p); }
  /** Đất nứt toác, ánh lửa hắt lên. */
  crack(r: number, p = this.front(1.6 * this.big)) { const q = p.clone(); q.y = this.floorY(q); if (this.pos.y - q.y < 3) this.brush.crack(q, r, this.hue, this.k.sect === 'chien' && this.boss); }
  /** Trận đồ báo chỗ sắp giáng xuống, bám theo người. */
  mark(r: number, t: number) { const p = () => { const q = this.lead(0.2); q.y = this.floorY(q) + 0.2; return q; }, at = p(); let u = 0; this.brush.sigil(this.k.sect, at, r, this.hue, t, () => (this.dead || (u += 0.016) > t * 0.6 ? null : p())); }
  /** Trận đồ của môn phái mở ra dưới chân. */
  sigil(r: number, t: number) { this.brush.sigil(this.k.sect, this.floorAt().setY(this.soar > 0.5 ? this.pos.y - 0.4 : this.floorAt().y + 0.06), r * Math.max(1, this.big * 0.8), this.hue, t); }
  /** Hư ảnh khổng lồ hiện ra sau lưng. */
  /** Trận đồ xoáy dựng sau lưng, trong `t` giây. */
  halo(r: number, t: number) { const n = () => new V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.brush.shield(() => (this.dead || this.state === 'choang' ? null : this.heart.addScaledVector(n(), -1.1 * this.big)), n, r * this.big, this.hue, t, this.k.sect); }
  /** Rút máu huyết quanh người chơi thành từng dòng xoáy về lòng bàn tay; `t` là giây đã qua, `all` là cả chiêu. */
  drain(t: number, all: number) {
    const a = this.a.player.pos, b = this.heart, w = new V(), p = new V(), q = new V(), at = (k: number, i: number, o: THREE.Vector3) => { const e = k * k * (3 - 2 * k), r = (1 - e) * (3.4 + (i % 3) * 1.5) + 0.25, g = i * 2.4 + k * 5.5; w.set(b.x - a.x, 0, b.z - a.z).normalize(); return o.set(a.x + (b.x - a.x) * e, a.y + 1 + (b.y - a.y - 1) * e, a.z + (b.z - a.z) * e).add(new V(w.z * Math.cos(g) * r, Math.abs(Math.sin(g)) * r * 0.8, -w.x * Math.cos(g) * r)); };
    for (let i = 0; i < 14; i++) { const k = (t * 1.25 + i / 14) % 1, on = sstep(0, 0.15, k) * (1 - sstep(0.9, 1, k)) * sstep(0, 0.3, t) * (1 - sstep(all - 0.2, all, t)); if (on < 0.02) continue; at(k, i, p); at(Math.min(1, k + 0.03), i, q).sub(p); this.brush.bolt(SOUL[this.k.sect], p, q, 0.62 - 0.25 * k, on); }
  }
  phantom(t: number) { this.brush.phantom(this.k.sect, () => (this.dead ? null : this.pos), () => this.yaw, 5.2 * this.big, this.hue, t); }
  /** Mũi vũ khí loé lên trước khi đánh: đỏ là sát chiêu phải né, trắng là đỡ được. */
  glint(red: boolean) { this.brush.glint(() => this.body.point, (red ? 1.5 : 1) * Math.max(1, this.big * 0.8), red ? RED : WHITE); if (red) this.sound.screech(0.18); }
  /** Vệt sáng bám theo lưỡi vũ khí trong `t` giây. */
  ribbon(t: number) { this.brush.ribbon(this.body, this.hue, t); }
  /** Vành kiếm khí của một nhát. */
  arc(r: number, s: SwingName, round = false) { this.brush.arc(() => this.heart, this.yaw, Math.atan2(this.a.chest.y - this.heart.y, Math.max(2, Math.hypot(this.a.chest.x - this.pos.x, this.a.chest.z - this.pos.z))), r, s, this.hue, round); }
  /** Xoay tròn một vòng trong `t` giây. */
  spin(t: number) { this.roll = { axis: 'y', t: 0, span: t, by: Math.PI * 2 }; }
  somersault(t: number) { this.roll = { axis: 'x', t: 0, span: t, by: Math.PI * 2 }; }
  jerk(k: number) { this.body.shake(this.dir.clone().negate(), k); }
  order() { this.band.order(this); }
  /** Xét trúng trong tầm tay: `half` radian mỗi bên; `key`: mỗi nhát chỉ trúng một lần. Người lướt xuyên qua đúng lúc lưỡi tới thì tính là né sát nút. */
  sweep(reach: number, half: number, k: number, key = '') {
    if (key && this.done.has(key)) return false; const P = this.a.player, d = this.a.chest.clone().sub(this.heart), l = d.length();
    if (key && P.dash > 0) { const f = P.dashFrom.clone().setY(P.dashFrom.y + 1).sub(this.heart); if (Math.min(f.length(), l) < reach + 0.8) { this.done.add(key); if (l < reach) this.a.hit(0, this.heart, 0); this.bare = Math.max(this.bare, 1.4); this.band.feat('ne', this); } return false; } if (l > reach + 0.35) return false; d.y *= 0.4; if (l > 1.1 && d.angleTo(this.dir) > half) return false; if (key) this.done.add(key);
    const ok = this.a.hit(this.dmg(k), this.heart, 9 + this.big * 2); if (ok) { this.brush.gash(this.a.chest.clone(), this.dir, this.hue, 1 + 0.4 * k); this.links++; } return ok;
  }
  trail(k = 1) { const c = this.heart; for (let i = 0; i < 2; i++) this.a.fx.mote(c.clone().add(new V((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.4).multiplyScalar(this.big)), this.vel.clone().multiplyScalar(0.12), 0.18, 0.45, this.hue); if (this.soar < 0.5 && Math.random() < 0.3 * k) this.a.fx.puff(this.pos.clone().setY(this.pos.y + 0.1), 3, { v: 3, up: 2, size: 1, a: 0.25 }); }
  blade(roll: number, w: number, speed: number, k: number) { const p = this.heart, d = this.lead(Math.min(0.7, this.gap / speed) * 0.7).sub(p); this.peril.wave(p.addScaledVector(d.clone().normalize(), 1.2 * this.big), d, w, speed, this.dmg(k), this.hue, roll); }
  /** Vuốt máu bay tới. */
  claw(roll: number, w: number, speed: number, k: number) { const p = this.heart, d = this.lead(Math.min(0.7, this.gap / speed) * 0.7).sub(p); this.peril.wave(p.addScaledVector(d.clone().normalize(), 1.2 * this.big), d, w, speed, this.dmg(k), this.hue, roll, 'vuot'); }
  /** Sóng máu tràn tới, rộng `w` mét. */
  tide(w: number, speed: number, k: number) { const d = this.a.chest.clone().sub(this.pos).setY(0).normalize(), p = this.floorAt().addScaledVector(d, 2.5); this.peril.tide(p, d, w, speed, this.dmg(k), this.hue); this.sound.thunder(0.5, 0); }
  /** Đao ảnh giáng dọc theo đường tới người; trả về điểm cuối. */
  great(late: number, len: number) { const p = this.floorAt(), d = this.lead(0.3).sub(this.pos).setY(0).normalize(); this.peril.great(p, d, len, late, this.dmg(1.5), this.hue); return p.addScaledVector(d, len); }
  /** Ném một viên từ lòng bàn tay, lệch `turn` radian so với hướng tới người, hất lên `lift`; `late`: chờ tay vung tới nơi mới rời tay. */
  shot(kind: ShotKind, speed: number, turn: number, k: number, lift = 0, late = 0) { const go = () => { if (this.dead || this.state !== 'danh') return; const p = this.body.hand.clone().addScaledVector(this.dir, 0.35 * this.big), d = this.lead(Math.min(0.7, this.gap / speed) * 0.65).sub(p).normalize().applyAxisAngle(UP, turn); d.y += lift; this.fire(kind, p, d, speed, k); }; if (late > 0) this.after.push({ t: late, f: go }); else go(); }
  private after: { t: number; f: () => void }[] = [];
  fire(kind: ShotKind, p: THREE.Vector3, d: THREE.Vector3, speed: number, k: number) { this.a.shots.fire(kind, p, d.normalize().multiplyScalar(speed), this.dmg(k)); }
  nova(kind: ShotKind, n: number, speed: number, k: number) { const c = this.heart; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, d = new V(Math.cos(a), 0.05, Math.sin(a)); this.fire(kind, c.clone().addScaledVector(d, 1.2), d, speed, k); } this.a.fx.burst.flash(c, 7, this.hue, 0.3); }
  zone(kind: 'cot' | 'bang' | 'no' | 'tay', p: THREE.Vector3, r: number, late: number, k: number) { this.peril.zone(kind, p, r, late, this.dmg(k), this.hue, null, this.k.sect); }
  /** Tan thành khói (1) hay hiện lại (0). */
  fade(k: number) { if (this.ghost < 0.05 && k > 0.05) this.a.fx.puff(this.heart, 20, { v: 3.5, up: 2, size: 1.1 * this.big, a: 0.42, life: 1, c: [0.12, 0.09, 0.14] }); this.ghost = clamp(k, 0, 1); }
  behind(d: number) { const f = this.a.player.yaw, p = this.a.player.pos; this.jump(new V(p.x - Math.sin(f) * d, p.y, p.z - Math.cos(f) * d)); }
  beside(d: number, a: number) { const p = this.a.player.pos; this.jump(new V(p.x + Math.sin(a) * d, p.y + 0.5, p.z + Math.cos(a) * d)); }
  private jump(p: THREE.Vector3) { // không hiện ra trong vách
    const c = this.a.chest, d = p.clone().setY(p.y + 1).sub(c), l = d.length(), h = this.a.world.raycast(c, d.normalize(), l + 0.6); if (h) p.copy(c).addScaledVector(d, Math.max(0.5, h.distance - 0.8)).setY(p.y); const f = this.floorY(p.clone().setY(p.y + 0.6)); if (p.y < f) p.y = f; this.body.gait.carry(p.clone().sub(this.pos)); this.pos.copy(p); this.floor = f; this.vel.set(0, 0, 0); this.face(1); this.a.fx.puff(this.heart, 14, { v: 3, up: 2, size: 1 * this.big, a: 0.4, life: 0.9, c: [0.12, 0.09, 0.14] });
  }
  call(n: number) { this.band.call(this, n); }

  // ——— vòng đời
  get top() { return this.pos.clone().setY(this.pos.y + 2.08 * this.big); }
  balls(): [THREE.Vector3, number, number][] { const b = this.big, h = this.heart; if (this.ghost > 0.5) return [[h.setY(-999), 0.01, 0]]; const k = this.state === 'ne' ? 0.55 : 1, low = this.lying > 0.5 ? 0.75 * b : 0; h.y -= low; return [[h, 0.62 * b * k, 1], [new V(h.x, this.pos.y + 1.68 * b - low * 1.4, h.z), 0.27 * b * k, 1.4], [new V(h.x, this.pos.y + 0.45 * b, h.z), 0.45 * b * k, 1]]; }
  carry(d: THREE.Vector3) { this.pos.add(d); this.home.add(d); this.spot.add(d); this.keep?.add(d); this.body.gait.carry(d); }
  calm() { if (this.dead) return; this.angry = this.danger = false; this.hp = this.prev = this.max; this.raged = false; this.ghost = 0; this.dartT = 0; this.drop = false; this.plan = null; this.bare = this.poise = 0; this.after.length = 0; this.lying = 0; this.tip.set(0, 0, 0); this.roll = null; this.go('ve'); }
  private face(k: number) { const d = this.a.chest, y = Math.atan2(d.x - this.pos.x, d.z - this.pos.z), e = Math.atan2(Math.sin(y - this.yaw), Math.cos(y - this.yaw)); this.yaw += e * k; this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  private turnTo(v: THREE.Vector3, k: number) { if (v.x * v.x + v.z * v.z < 0.04) return; const y = Math.atan2(v.x, v.z); this.yaw += Math.atan2(Math.sin(y - this.yaw), Math.cos(y - this.yaw)) * k; this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  /** Đi trên mặt đất: chân giẫm sát đất, vướng vách thì men theo vách. */
  private walk(want: THREE.Vector3, turn: number, dt: number) { want.y = 0; const v = this.vel; v.x += (want.x - v.x) * damp(turn, dt); v.z += (want.z - v.z) * damp(turn, dt); v.y = 0; const sp = Math.hypot(v.x, v.z); if (sp > 0.4) { const h = this.a.world.raycast(new V(this.pos.x, this.pos.y + 0.9 * this.big, this.pos.z), v.clone().divideScalar(sp), sp * dt + 0.75 * this.big); if (h && h.normal.y < 0.6) { const n = h.normal.clone().setY(0).normalize(); if (n.dot(v) > 0) n.negate(); v.addScaledVector(n, -v.dot(n) + 0.6); } } this.pos.addScaledVector(v, dt); this.pos.y += (this.floor - this.pos.y) * damp(18, dt); }
  /** Đi hay bay tuỳ chỗ người chơi. */
  private travel(want: THREE.Vector3, turn: number, dt: number, air: boolean, low = 0.3) { if (this.k.float || air || this.pos.y - this.floor > 0.6) { if (!air) want.y = (this.floor + (this.k.float ? 0.45 : -0.25) + Math.sin(this.age * 1.1 + this.bob) * 0.10 - this.pos.y) * 4; this.steer(want, turn, dt, this.k.float || air ? low : 0); } else this.walk(want, turn * 1.8, dt); }
  /** Chọn chiêu theo khoảng cách và việc người chơi đang làm. */
  private choose(link = false): MoveName | null {
    const d = this.gap, P = this.a.player, air = this.soar > 0.5, all = this.raged && this.k.rage ? [...this.k.moves, ...this.k.rage] : this.k.moves, flee = P.vel.dot(this.a.chest.clone().sub(this.heart).normalize()) > 9; let sum = 0; const w: [MoveName, number][] = [];
    for (const m of all) { const q = MOVES[m]; if (q.only || d < q.near - 1 || d > q.far || (this.cool.get(m) ?? 0) > this.age || (m === this.last && all.length > 2)) continue; let k = 1; if (q.melee) k *= d < 7 ? 2.2 : 0.7; else if (d < 5) k *= 0.45; if (flee && (q.near > 5 || m === 'an')) k *= 2.2; if (P.palm > 5) k *= q.wind < 0.55 ? 2.4 : 0.5; if (this.raged && this.k.rage?.includes(m)) k *= 1.9; if (air && ['giam', 'giamba', 'nhaychem', 'huyethai', 'bangtien', 'bangtoa', 'cudao', 'minhtoa'].includes(m)) k *= 0.25; if (link) k *= q.melee ? 1.6 : 0.8; w.push([m, k]); sum += k; }
    let r = Math.random() * sum; for (const [m, k] of w) if ((r -= k) <= 0) return m; return w[0]?.[0] ?? null;
  }
  /** Bắt đầu một chiêu; `hurry`: rút ngắn đà còn mấy phần. */
  begin(m: MoveName, hurry = 1) { const q = MOVES[m]; this.move = this.last = m; this.cool.set(m, this.age + q.cool * (this.raged ? 0.7 : 1)); this.done.clear(); this.after.length = 0; this.n = 0; this.keep = null; this.armed = !!q.deadly; const wind = q.wind * hurry * (this.raged ? 0.88 : 1) * (this.boss ? 1 : 1 + (1 - this.k.wit.sharp) * 0.25); this.go('lay', wind); let lay = q.lay; if (lay === 'thu' && (this.k.build.arm?.off ?? 0) > 0.2) lay = 'thu2'; this.pose(lay, clamp(5.5 / Math.max(0.2, wind), 9, 24)); if (wind > 0.5) this.sound.charge(wind); q.start?.(this); if (this.boss && !q.melee) this.a.fx.burst.flash(this.heart, 3 * this.big, this.hue, wind * 0.7); }
  /** Đầu mục vừa ra lệnh: xông vào ngay, khỏi chờ lượt. */
  charge(late: number) { if (this.dead || !['ap', 'ho'].includes(this.state)) return; this.after.push({ t: late, f: () => { if (!['ap', 'ho'].includes(this.state)) return; const d = this.gap, ok = this.k.moves.filter(m => !MOVES[m].only && d >= MOVES[m].near - 1 && d <= MOVES[m].far); if (ok.length) this.begin(ok[Math.floor(Math.random() * ok.length)], 0.9); } }); }

  // ——— đọc đòn
  /** Người chơi vừa vung chưởng về phía mình: tính xem bao lâu nữa tới nơi, có kịp phản ứng không, rồi định cách đáp. */
  private sense() {
    const P = this.a.player, k = P.palm as PalmKind | 0; if (!k) { this.seen = 0; return; } const fresh = k !== this.seen || P.palmT < this.seenT - 0.05; this.seen = k; this.seenT = P.palmT; if (!fresh || this.plan || !['ap', 'ho', 'do', 'lay'].includes(this.state)) return;
    const d = this.gap, wit = this.k.wit, me = this.heart, mark = P.mark, to = me.clone().sub(this.a.chest).normalize(), mine = mark ? mark.distanceTo(me) < 2.6 * this.big : P.palmDir.angleTo(to) < 0.35; if (d > 40) return;
    const eta = PALMS[k].hit - P.palmT + (k < 6 ? d / 26 : 0.35), react = wit.react * (0.8 + Math.random() * 0.5), r = Math.random(), tired = this.state === 'ho';
    if (this.state === 'lay') return; if (k >= 8 && !tired && d < 24 && this.boss && r < wit.counter * 0.7) { this.plan = { act: 'chen', at: this.age + react }; return; } if (!mine) return;
    const can = (need: number) => eta - react > need, slow = tired ? 0.35 : 1, tire = this.poise / this.limit; if (this.state === 'do') { this.wait = Math.max(this.wait, this.t + eta + 0.25); return; }
    const pn = (HEAVY(k) ? wit.dodge * 1.5 : wit.dodge) * slow * (this.neCool <= 0 ? 1 : 0), pd = (k === 5 || (k > 5 && !this.boss) ? 0 : k > 5 ? (this.wardT <= 0 ? 0.65 : 0) : wit.guard) * slow * (1 - tire * 0.6); if (r < pn && can(0.12)) this.plan = { act: 'ne', at: this.age + Math.max(react, eta - 0.26) }; else if (r < pn + pd && can(0.02)) this.plan = { act: 'do', at: this.age + Math.max(react * 0.8, eta - 0.20) };
  }
  private respond() {
    const p = this.plan; if (!p || this.age < p.at) return; this.plan = null; if (!['ap', 'ho'].includes(this.state)) return;
    if (p.act === 'ne') this.dodge(); else if (p.act === 'do') this.guard(0.55); else if (p.act === 'chen') { const m = (['an', 'lao', 'dam', 'huyettrao', 'chemba', 'nhaychem'] as MoveName[]).find(m => this.k.moves.includes(m) && this.gap <= MOVES[m].far && this.gap >= MOVES[m].near - 1); if (m) this.begin(m, 0.75); }
  }
  /** Giơ vũ khí đỡ. */
  private guard(t: number) { this.go('do', t); this.pose('do', 24); this.vel.multiplyScalar(0.3); if (this.boss && this.a.player.palm > 5) { this.wardT = 9; this.wait = 1.7; this.brush.shield(() => (this.dead || this.state !== 'do' ? null : this.heart.addScaledVector(this.dir, 0.9 * this.big)), () => this.dir, 1.55 * this.big, this.hue, 1.7, this.k.sect); this.sound.charge(0.4); } }
  /** Né: lộn sang bên, nhảy lùi hay tan thành khói. */
  dodge() {
    const c = this.a.chest, away = this.pos.clone().sub(c).setY(0).normalize(), side = new V(away.z, 0, -away.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1), back = Math.random() < (this.gap < 6 ? 0.55 : 0.2), wall = (v: THREE.Vector3) => !!this.a.world.raycast(this.heart, v, 4.5 * this.big); let v = back ? away.clone().addScaledVector(side, 0.35) : side.clone().addScaledVector(away, 0.2); if (wall(v.normalize())) v = back ? side : side.negate(); if (wall(v)) v = side.clone().negate();
    this.neCool = this.boss ? 2.6 : 4.2; this.go('ne', 0.44); const sp = (back ? 11 : 12.5) * Math.sqrt(this.big); this.slip.copy(v).multiplyScalar(sp); this.vel.copy(this.slip); this.sound.whoosh(0.6); if (this.soar < 0.4) this.a.fx.puff(this.pos.clone().setY(this.pos.y + 0.1), 9, { v: 3, up: 1.6, size: 0.9 * this.big, a: 0.28, life: 0.8 });
    if (this.k.float) { this.pose('ne', 14); this.a.fx.puff(this.heart, 12, { v: 3, size: 1 * this.big, a: 0.4, life: 0.8, c: [0.12, 0.08, 0.12] }); this.brush.shade(this.body, this.hue); return; } const l = v.x * Math.cos(this.yaw) - v.z * Math.sin(this.yaw); if (back && this.big < 1.4) { this.pose('lon', 20); this.roll = { axis: 'x', t: 0, span: 0.42, by: -Math.PI * 2 }; this.slip.y = 5.4; } else if (Math.random() < 0.5 && this.big < 1.4) { this.pose('lon', 20); this.roll = { axis: 'y', t: 0, span: 0.40, by: (l > 0 ? 1 : -1) * Math.PI * 2 }; this.slip.y = 1.6; } else { this.pose('ne', 20); this.slip.y = 0; } if (this.boss) this.brush.shade(this.body, this.hue);
  }

  think(dt: number) {
    this.t += dt; this.age += dt; const P = this.a.player, d = this.gap, q: Move | null = this.move ? MOVES[this.move] : null, wit = this.k.wit; this.danger = (this.state === 'lay' || (this.state === 'danh' && this.t < 0.2)) && d < 45; this.poise = Math.max(0, this.poise - dt * this.limit * (this.state === 'choang' ? 0 : 0.07)); this.strain = clamp(this.poise / this.limit, 0, 1); this.bare = Math.max(0, this.bare - dt); this.neCool -= dt; this.wardT -= dt; this.firm -= dt; if (this.angry && !this.had) { this.had = 1; this.band.wake(this); } if (!this.angry) this.had = 0;
    if (this.roll && (this.roll.t += dt / this.roll.span) >= 1) this.roll = null; if (!this.dead && this.angry && this.a.chest.distanceTo(this.home) > this.k.leash) this.calm(); this.pant += ((this.state === 'ho' && this.links > 1 ? 1 : this.hp < this.max * 0.3 ? 0.45 : 0) - this.pant) * damp(3, dt); if (this.dead) { this.dying(dt); return; }
    for (const e of this.after) e.t -= dt; for (const e of this.after.filter(e => e.t <= 0)) { this.after.splice(this.after.indexOf(e), 1); e.f(); }
    if (this.boss && !this.raged && this.hp < this.max * 0.5 && !['lay', 'danh', 'nga'].includes(this.state)) { this.raged = true; this.go('gian', 1.6); this.done.clear(); this.pose('gom', 8); this.sound.charge(0.7); this.band.rage(this); this.vel.set(0, 0, 0); this.dartT = 0; this.bare = this.poise = 0; }
    if (this.angry) this.apart(dt); const up = P.pos.y - this.floorBelow(dt), air = up > MA.air && P.mode !== 'ground', want = new V(); if (this.angry) { this.sense(); this.respond(); }
    switch (this.state) {
      case 'canh': { // đứng gác, thỉnh thoảng đi lại quanh trại
        if (this.k.float) { const y = this.floor + 0.45 + Math.sin(this.age * 0.9 + this.bob) * 0.12; this.vel.set(0, 0, 0); this.pos.y += (y - this.pos.y) * damp(4, dt); } else { want.subVectors(this.spot, this.pos).setY(0); const l = want.length(); if (l > 0.5) { want.multiplyScalar(1.15 / l); this.turnTo(want, damp(3, dt)); this.pose(this.idle, 5); } else { want.set(0, 0, 0); if (this.t > this.wait && !this.boss) { this.go('canh', 3 + Math.random() * 6); if (Math.random() < 0.6) { const a = Math.random() * 6.283, r = Math.random() * 3.6; this.spot.set(this.home.x + Math.cos(a) * r, this.home.y, this.home.z + Math.sin(a) * r); } else this.pose(Math.random() < 0.5 ? 'vac' : 'nghi', 5); } } this.walk(want, 6, dt); }
        if (this.angry || this.sees(d, this.k.see)) { this.angry = true; this.go('giat', this.boss ? 0.9 : 0.25 + (this.bob % 1) * 0.7); if (!this.boss) this.sound.screech(0.12); } break; }
      case 'giat': // giật mình quay lại, chỉ mặt hoặc thủ thế
        this.face(damp(8, dt)); this.travel(want, 5, dt, air); if (this.once_('chi')) this.pose(this.k.float ? 'dang' : this.chief || this.boss || this.bob % 4 < 1 ? 'chi' : this.ready, 13); if (this.t > this.wait) this.go('ap', 0.3 + Math.random() * (this.boss ? 0.7 : 1.4)); break;
      case 've': // về chỗ
        want.subVectors(this.home, this.pos); if (Math.hypot(want.x, want.z) < 0.8 && Math.abs(want.y) < 2.5) { this.go('canh', 2); this.floor = this.home.y; this.spot.copy(this.home); this.pose(this.idle, 6); break; } this.turnTo(want, damp(6, dt)); if (want.length() > 20 || Math.abs(want.y) > 3) { this.pose('luot', 6); this.steer(want.clampLength(0, this.k.speed), 3, dt, 0.4); } else { this.pose(this.k.float ? 'uy' : 'chay', 7); this.travel(want.clampLength(0, 4), 3, dt, false); } if (this.t > 14) { this.pos.copy(this.home); this.body.gait.carry(new V()); } if (this.sees(d, this.k.see * 0.8) && this.a.chest.distanceTo(this.home) < this.k.leash * 0.8) this.angry = true, this.go('ap', 0.5); break;
      case 'ap': this.stalk(dt, d, air, want); break;
      case 'lay': { // lấy đà
        const late = this.t > this.wait * 0.8; this.face(damp(late ? 3 : 11, dt)); if (q?.chase) { const keep = 2.0 * this.big, run = Math.min(this.k.speed, MA.run * 1.15); want.copy(this.a.chest).sub(this.heart); const l = want.length() || 1; want.multiplyScalar(clamp((l - keep) * 3, 0, run) / l); } else if (!this.k.float && !air) want.copy(this.dir).multiplyScalar(-0.5); if (air) want.y += (P.pos.y + 0.3 - this.pos.y) * 1.6; this.travel(want, 6, dt, air);
        if (Math.random() < dt * (q?.melee ? 12 : 34)) { const a = Math.random() * 6.283, c = this.body.point, r = 1.1 * this.big; const p = c.clone().add(new V(Math.cos(a) * r, (Math.random() - 0.5) * 1.6, Math.sin(a) * r)); this.a.fx.mote(p, c.clone().sub(p).multiplyScalar(2.6), 0.12, 0.36, this.hue); } if (this.t > this.wait) { this.go('danh'); this.after.length = 0; } break; }
      case 'danh': // ra đòn
        if (this.drop) { this.vel.y -= 42 * dt; this.pos.addScaledVector(this.vel, dt); if (this.vel.y < 0) { const y = this.floorY(this.pos.clone().setY(this.pos.y + 1.5)); if (this.pos.y <= y + 0.15) { this.pos.y = y; this.vel.set(0, 0, 0); this.drop = false; this.floor = y; } } }
        else if (this.dartT > 0) { this.dartT -= dt; const v = this.vel.length(), h = v > 1 ? this.a.world.raycast(this.heart, this.vel.clone().divideScalar(v), v * dt + 0.7 * this.big) : null; if (h && h.normal.y < 0.6) { this.dartT = 0; this.vel.multiplyScalar(0.1); if (this.move === 'huc' || this.move === 'lao') { this.sound.thud(1); this.peril.kick = 0.6; this.a.fx.puff(h.point, 26, { v: 7, up: 4, size: 1.2, a: 0.3 }); this.body.shake(this.dir.clone().negate(), 1.4); this.stun(2.2); break; } } this.pos.addScaledVector(this.vel, dt); const y = this.floorY(this.pos.clone().setY(this.pos.y + 0.8)); if (this.pos.y < y || (this.soar < 0.4 && this.pos.y - y < 0.6)) this.pos.y = y; this.floor = y; if (this.dartT <= 0) this.vel.multiplyScalar(0.12); }
        else { this.face(damp(this.ghost > 0 ? 14 : q?.melee ? 3 : 5, dt)); want.set(0, air ? (P.pos.y + 0.3 - this.pos.y) * 1.2 : 0, 0); this.travel(want, 8, dt, air, 0.2); }
        if (q!.go(this, this.t, dt)) this.finish(q!, d); break;
      case 'ho': // hở sườn: thở, hạ vũ khí
        this.travel(want, 5, dt, air); this.face(damp(1.6, dt)); if (this.t > this.wait) { this.links = 0; if (Math.random() < 0.4 && d < 5 && this.neCool <= 0) this.dodge(); else this.go('ap', this.boss ? 0.25 + Math.random() * 0.85 : 0.6 + Math.random() * 1.3); } break;
      case 'do': // đỡ
        this.face(damp(12, dt)); this.travel(want, 5, dt, air); if (this.t > this.wait) this.go('ap', 0.05 + Math.random() * 0.4); break;
      case 'ne': { // né
        const k = clamp(this.t / this.wait, 0, 1), ease = 1 - k * k * 0.8; this.pos.x += this.slip.x * ease * dt; this.pos.z += this.slip.z * ease * dt; if (air || this.k.float) this.pos.y += this.slip.y * 0.3 * (1 - 2 * k) * dt; else { this.hop(this.slip.y * (1 - 2 * k), dt); } this.vel.copy(this.slip).multiplyScalar(ease).setY(0); this.face(damp(6, dt)); if (this.t > this.wait) { this.vel.multiplyScalar(0.25); if (this.floor > this.pos.y - 0.5) this.a.fx.puff(this.pos.clone().setY(this.pos.y + 0.1), 5, { v: 2, up: 1, size: 0.7 * this.big, a: 0.22, life: 0.7 }); if (Math.random() < wit.counter && (this.boss || this.band.may(this)) && this.gap < 22) { const g = this.gap, m = g < 7 ? 'phan' : this.k.moves.find(m => ['lao', 'dam', 'nhaychem', 'an'].includes(m) && g >= MOVES[m].near && g <= MOVES[m].far); if (m) { this.begin(m, m === 'phan' ? 1 : 0.7); break; } } this.go('ap', 0.2 + Math.random() * 0.8); this.pose(this.ready, 14); } break; }
      case 'gian': // nổi giận: gom khí rồi bung ra
        this.steer(want.set(0, (this.floor + 1.6 - this.pos.y) * 2.5, 0), 4, dt, 0.3); this.face(damp(5, dt)); this.hp = Math.max(this.hp, this.max * 0.5); if (this.t > 0.2 && this.once('ha')) this.phantom(3.2); if (this.t > 0.8 && this.once('bung')) { this.pose('dang', 24); this.sound.roar(1); this.sound.thunder(0.9, 0); const p = this.floorAt(), B = this.a.fx.burst; this.brush.pillar(this.k.sect, p, 2.3, 15, 0.85, this.hue); B.flash(this.heart, 9, this.hue, 0.35); this.brush.sigil(this.k.sect, p, 11, this.hue, 2.4); this.peril.ring(p, 26, 22, this.dmg(0.7), this.hue); this.peril.kick = 1.2; } if (this.t > this.wait + 0.4) { this.go('ap', 0.3); this.pose(this.ready, 9); } break;
      case 'choang': { // loạng choạng
        this.vel.x *= 1 - 5 * dt; this.vel.z *= 1 - 5 * dt; if (air || this.k.float) { want.copy(this.vel); this.travel(want, 5, dt, air, 0.15); } else { this.vel.y = 0; this.walk(want.copy(this.vel), 40, dt); } if (this.wait > 0.8 && this.t > 0.32) this.pose('loang', 8); if (this.t > this.wait) { this.go('ap', 0.3); if (this.poise >= this.limit * 0.9) this.firm = this.boss ? 9 : 3; this.poise = 0; this.bare = 0; this.pose(this.ready, 9); if (Math.random() < 0.5) this.dodge(); } break; }
      case 'nga': { // bị hất văng, nằm một nhịp rồi bật dậy
        if (this.touchdown === 0) { this.vel.y -= 26 * dt; this.pos.addScaledVector(this.vel, dt); this.tip.x = Math.max(-1.52, this.tip.x - dt * 3.6); this.lying = Math.min(1, this.lying + dt * 3); const y = this.floorY(this.pos.clone().setY(this.pos.y + 1.2)); if (this.pos.y <= y && this.vel.y < 0) { this.pos.y = this.floor = y; this.touchdown = this.t; this.pose('nga', 12); this.sound.thud(0.5); this.a.fx.puff(this.pos.clone().setY(y + 0.1), 12, { v: 4, up: 2, size: 1 * this.big, a: 0.3, life: 1 }); this.body.shake(this.dir, 0.8); } if (this.t > 2.4) this.touchdown = this.t; } else { this.vel.x *= 1 - 6 * dt; this.vel.z *= 1 - 6 * dt; this.vel.y = 0; this.pos.addScaledVector(this.vel, dt); const u = this.t - this.touchdown; if (u < 0.6) { this.tip.x += (-1.52 - this.tip.x) * damp(14, dt); this.lying += (1 - this.lying) * damp(14, dt); } else { if (this.once_('day')) { this.pose('lon', 16); this.sound.whoosh(0.3); } this.tip.x += (0 - this.tip.x) * damp(9, dt); this.lying += (0 - this.lying) * damp(10, dt); if (u > 1.0) { this.tip.set(0, 0, 0); this.lying = 0; this.bare = 0; this.poise = 0; this.go('ap', 0.4); this.pose(this.ready, 12); } } } break; }
    }
  }
  /** Đừng đứng đè lên người chơi. */
  private apart(dt: number) { const p = this.a.player.pos, x = this.pos.x - p.x, z = this.pos.z - p.z, l = Math.hypot(x, z), r = 0.55 + 0.85 * this.big; if (l < r && Math.abs(this.pos.y - p.y) < 1.9 * this.big && this.lying < 0.3 && this.dartT <= 0 && this.ghost < 0.3) { const k = ((r - l) * damp(9, dt)) / (l || 1); this.pos.x += (l ? x : Math.random()) * k; this.pos.z += (l ? z : Math.random()) * k; } }
  private marks_ = '';
  /** Như `once` nhưng tính theo trạng thái, vì `done` thuộc về chiêu. */
  private once_(s: string) { const k = `${this.state}${s}${this.since}`; if (this.marks_ === k) return false; this.marks_ = k; return true; }
  private since = 0;
  protected go(s: string, wait = 0) { super.go(s, wait); this.since++; }
  /** Nhấc người lên một chút khi lộn. */
  private hop(v: number, dt: number) { this.pos.y = Math.max(this.floor, this.pos.y + v * dt); }
  /** Xong một chiêu: nối tiếp chiêu khác hoặc lùi ra thở. */
  private finish(q: Move, d: number) {
    this.ghost = 0; this.drop = false; this.move = null; this.armed = false; const more = this.boss ? (this.raged ? 0.68 : 0.5) : this.chief ? 0.3 : 0.12, max = this.boss ? (this.raged ? 3 : 2) : 1; this.links++;
    if (this.links <= max && Math.random() < more && d < 26) { const m = this.choose(true); if (m && q.rest < 1.5) { this.begin(m, 0.72); return; } } const rest = q.rest * (this.raged ? 0.8 : 1) * (this.links > 1 ? 1.25 : 1); this.go('ho', rest); this.bare = Math.max(this.bare, rest * 0.8); this.pose(this.links > 1 || rest > 1.2 ? 'thoc' : this.ready, 6);
  }
  /** Rình: giữ khoảng cách, dấn vào, lùi ra, vòng ra sườn, vờ đánh; chia nhau vây quanh người chơi. */
  private stalk(dt: number, d: number, air: boolean, want: THREE.Vector3) {
    const P = this.a.player, c = this.a.chest, k = this.k, reach = k.reach, spear = reach > 5.5; if ((this.modeT -= dt) < 0) { const r = Math.random(); this.mode = r < 0.30 ? 'dan' : r < 0.42 ? 'lui' : r < 0.70 ? 'vong' : r < 0.82 && !this.k.float ? 'doa' : 'giu'; this.modeT = 0.7 + Math.random() * 1.1; if (Math.random() < 0.35) this.orbit *= -1; if (this.mode === 'doa' && d < 12) { this.pose(spear ? 'thu2' : Math.random() < 0.5 ? 'gio' : 'ngang', 18); this.modeT = 0.42; } }
    this.face(damp(9, dt)); const to = c.clone().sub(this.heart), l = to.length() || 1, side = new V(this.dir.z, 0, -this.dir.x), near = reach + (this.mode === 'dan' ? -1.6 : this.mode === 'lui' ? 2.6 : this.mode === 'doa' ? -0.8 : 0) + (this.boss && this.mode === 'lui' ? 3 : 0), off = l - near, sprint = l > 15 || air, top = sprint ? k.speed * (1 + clamp((l - 20) / 25, 0, 1.6)) : off > 2.2 ? MA.run * Math.sqrt(this.big) : off < -1 ? 3.2 : MA.walk * Math.sqrt(this.big); want.copy(to).divideScalar(l).multiplyScalar(clamp(off * 2.2, -top, top));
    let slide = this.orbit * (this.mode === 'vong' ? 1.6 : this.mode === 'giu' ? 0.75 : 0.35) * MA.walk * (this.k.float || air ? 2.4 : 1); const me = Math.atan2(this.pos.x - c.x, this.pos.z - c.z); // mỗi tên một phía, đừng đứng chụm
    for (const m of this.band.mates(this)) { const a = Math.atan2(m.pos.x - c.x, m.pos.z - c.z), e = Math.atan2(Math.sin(me - a), Math.cos(me - a)); if (Math.abs(e) < 0.95 && l < 22) slide -= Math.sign(e || 1) * (0.95 - Math.abs(e)) * 4.2; const v = this.pos.clone().sub(m.pos), n = v.length(), r = 2.2 * (this.big + m.big) / 2; if (n < r && n > 0.01) want.addScaledVector(v.divideScalar(n), (r - n) * 5); }
    want.addScaledVector(side, clamp(slide, -5, 5) * (l > 15 ? 0.4 : 1)); if (l > 14) want.addScaledVector(P.vel, 0.7); if (air) want.y += (P.pos.y + 0.4 - this.pos.y) * 1.8; const glide = sprint && !air && !k.float && l > 17; if (glide) { want.y = (this.floor + 0.35 - this.pos.y) * 5; this.steer(want, 3.5, dt, 0.3); } else this.travel(want, 4, dt, air);
    const sp = Math.hypot(this.vel.x, this.vel.z); if (this.mode !== 'doa' || d > 12) { if (glide || (sp > 10 && (air || k.float))) this.pose('luot', 7); else if (sp > 3.6 * Math.sqrt(this.big) && !k.float && !air) this.pose('chay', 9); else this.pose(this.ready, 8); }
    const hot = P.palm > 5 || (this.a.player.landT < 0.3 && P.mode === 'ground'); if (this.t > this.wait * (hot ? 0.5 : 1) && (this.boss || this.band.may(this))) { if (this.chief && (this.cool.get('hieulenh') ?? 0) < this.age && this.band.mates(this).length > 1 && d < 30) { this.begin('hieulenh'); return; } const m = this.choose(); if (m) this.begin(m); else if (this.t > this.wait + MA.late && d > 40) this.go('ap', 0); }
  }
  private floorT = 0;
  /** Mặt đất dưới chân, dò lại hai mươi lần mỗi giây. */
  private floorBelow(dt: number) { if ((this.floorT -= dt) < 0 && (this.state !== 'canh' || this.vel.lengthSq() > 0.05)) { this.floorT = this.soar > 0.5 ? 0.1 : 0.045; this.floor = this.floorY(this.pos.clone().setY(this.pos.y + 1.2)); } return this.floor; }

  // ——— trúng đòn
  private get limit() { return this.max * (this.k.poise ? this.k.poise * 1.5 : 0.42); }
  /** Thế lung lay thêm `n`. Vừa vỡ thế xong thì một lúc sau khó vỡ lại. */ private firm = 0;
  protected sway(n: number) { this.poise += n * (this.firm > 0 ? 0.4 : 1); }
  protected stun(t: number) { this.go('choang', t); this.move = null; this.ghost = 0; this.dartT = 0; this.drop = false; this.armed = false; this.after.length = 0; this.plan = null; this.links = 0; this.roll = null; this.bare = Math.max(this.bare, t); this.pose('bat', 20); this.body.u.uHit.value = 1; }
  private front_(dir: THREE.Vector3) { return dir.x * this.dir.x + dir.z * this.dir.z < 0.25; }
  /** Đỡ thì đòn nhẹ đi, hở sườn thì nặng thêm. */
  touch(id: number, p: THREE.Vector3, r: number, dmg: number, kind: PalmKind, dir: THREE.Vector3) { const ward = this.state === 'do' && this.front_(dir) && kind !== 5 ? (kind > 5 ? 0.5 : MA.ward) : this.bare > 0 ? MA.open : 1, at = super.touch(id, p, r, dmg * ward, kind, dir); if (at && this.bare > 0 && !this.dead) this.soft = true; return at; }
  protected flinch(kind: PalmKind, dir: THREE.Vector3, _weak: boolean) {
    const lost = Math.max(0, this.prev - this.hp), heavy = HEAVY(kind), B = this.a.fx.burst, q = this.move ? MOVES[this.move] : null; this.prev = this.hp; this.hitBy.copy(dir); if (this.state === 'gian') { this.body.u.uHit.value = 0.6; return; }
    if (this.state === 'do' && this.front_(dir) && kind !== 5) { // đỡ được: toé lửa, trượt lùi, có khi trả miếng ngay
      const at = this.body.root.clone().lerp(this.body.point, 0.3); this.sway(this.limit * (heavy ? 0.42 : kind > 5 ? 0.16 : 0.24)); this.brush.spark(at, dir.clone().negate(), this.hue); B.flash(at, 2.6 * this.big, WHITE, 0.16); this.sound.clang(0.8); this.pose('doi', 26); this.vel.copy(dir).setY(0).normalize().multiplyScalar(heavy ? 8 : 4.5); this.body.shake(dir, 0.35); this.band.feat('do', this);
      if (this.poise >= this.limit) { this.stun(this.boss ? 2.4 : 1.9); this.poise = this.limit; this.band.feat('vo', this); B.flash(this.heart, 7 * this.big, GOLD, 0.35); this.sound.thud(1); return; } this.after.push({ t: 0.10, f: () => { if (this.state === 'do') this.pose('do', 18); } }); if (kind < 5 && Math.random() < this.k.wit.counter && this.gap < 9 && (this.boss || this.band.may(this))) this.after.push({ t: 0.14, f: () => { if (this.state === 'do') this.begin('phan'); } }); return;
    }
    this.body.u.uHit.value = 0.9; this.body.shake(dir, heavy ? 1.2 : 0.7); if (this.state === 'nga') return; if (this.state === 'choang') { if (!this.boss && heavy) this.launch(dir, kind); return; }
    const swing = q?.melee && this.state === 'danh' && !this.armed && this.t < 0.5, wind = this.state === 'lay' && !this.armed && this.t > this.wait * 0.35; if (swing || (wind && (q?.melee || !this.boss))) { // chưởng chạm binh khí đúng lúc vung: phá chiêu
      const at = this.body.point.clone().lerp(this.a.chest, 0.3); this.brush.spark(at, dir.clone().negate(), this.hue, 2); B.flash(at, 6 * this.big, WHITE, 0.25); this.a.fx.ring(at, 4 * this.big, undefined, true); this.sound.clang(1); this.sway(this.limit * (this.boss ? 0.34 : 1)); this.band.feat('pha', this); if (!this.boss || this.poise >= this.limit) { this.vel.copy(dir).setY(0).normalize().multiplyScalar(9); if (heavy && !this.boss) this.launch(dir, kind); else this.stun(this.boss ? 2.4 : 1.25); } else if (swing) { this.move = null; this.go('ho', 0.7); this.bare = 0.7; this.pose('doi', 24); this.vel.copy(dir).setY(0).normalize().multiplyScalar(7); } return; }
    this.sway(lost * (this.state === 'lay' ? 1.6 : 1) + (heavy ? this.limit * 0.12 : 0)); if (this.poise >= this.limit) { this.vel.copy(dir).setY(0).normalize().multiplyScalar(this.boss ? 9 : 11); if (!this.boss && (heavy || this.limit < lost)) this.launch(dir, kind); else { this.stun(this.boss ? 2.4 : 1.5); this.band.feat('vo', this); } B.flash(this.heart, 5 * this.big, GOLD, 0.25); return; }
    if (!this.boss && !this.armed && (this.state === 'ap' || this.state === 'ho' || this.state === 'giat')) { this.vel.addScaledVector(dir, heavy ? 10 : 5); if (heavy) this.stun(0.7); else { this.go('choang', 0.32); this.pose('bat', 22); } }
  }
  /** Hất văng: bay ngược, rơi nằm ngửa rồi bật dậy. */
  private launch(dir: THREE.Vector3, kind: PalmKind) { this.stun(1); this.go('nga'); this.touchdown = 0; this.lying = 0; this.tip.set(0, 0, 0); this.yaw = Math.atan2(-dir.x, -dir.z); this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.vel.copy(dir).setY(0).normalize().multiplyScalar(kind > 7 ? 13 : 9.5).setY(kind > 7 ? 8 : 5.6); this.pose('vang', 15); this.bare = 9; }
  scale(hp: number, fierce: number) { super.scale(hp, fierce); this.prev = this.hp; }
  protected fall() {
    this.body.u.uHit.value = 1.3; this.ghost = 0; this.dartT = 0; this.after.length = 0; this.roll = null; this.move = null; this.touchdown = 0; const v = this.hitBy; this.body.shake(v, 1.6);
    if (this.boss) { this.sound.roar(1); this.peril.kick = 1.3; this.pose('bat', 14); this.vel.copy(this.dir).multiplyScalar(-5); } else { this.sound.screech(0.3); this.yaw = Math.atan2(-v.x, -v.z) || this.yaw; this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.vel.copy(v).setY(0).normalize().multiplyScalar(8.5).setY(5.2); this.pose('vang', 15); }
  }
  private dying(dt: number) {
    const hold = this.boss ? 2.1 : 0.95, span = this.boss ? 2.4 : 1.1, g = this.floorBelow(dt), k = clamp((this.t - hold) / span, 0, 1); this.body.u.uDie.value = k;
    if (this.boss) { // quỳ sụp xuống, ngửa mặt lên trời rồi tan
      this.vel.x *= 1 - 3 * dt; this.vel.z *= 1 - 3 * dt; this.vel.y = 0; this.pos.addScaledVector(this.vel, dt); const y = this.k.float ? g + 0.05 : g; this.pos.y += (y - this.pos.y) * damp(this.pos.y - y > 4 ? 3 : 6, dt); if (this.t > 0.45 && this.t < hold) this.pose('quy', 6); if (this.t > hold) this.pose('dang', 5); if (this.t < hold && Math.random() < dt * 14) this.a.fx.burst.flash(this.heart.add(new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2 * this.big)), 3, this.hue, 0.2);
    } else { if (!this.touchdown) { this.vel.y -= 24 * dt; this.pos.addScaledVector(this.vel, dt); this.tip.x = Math.max(-1.52, this.tip.x - dt * 3.4); this.lying = Math.min(1, this.lying + dt * 2.8); if (this.pos.y <= g && this.vel.y < 0) { this.pos.y = g; this.touchdown = this.t; this.pose('nga', 12); this.sound.thud(0.4); this.a.fx.puff(this.pos.clone().setY(g + 0.1), 12, { v: 4, up: 2, size: this.big, a: 0.3, life: 1 }); this.body.shake(this.dir, 0.9); } } else { this.vel.x *= 1 - 6 * dt; this.vel.z *= 1 - 6 * dt; this.vel.y = 0; this.pos.addScaledVector(this.vel, dt); this.tip.x += (-1.52 - this.tip.x) * damp(12, dt); this.lying += (1 - this.lying) * damp(12, dt); } }
    if (k > 0 && Math.random() < dt * (this.boss ? 160 : 60)) { const low = this.lying > 0.5 ? 0.25 : 1; this.a.fx.mote(this.pos.clone().add(new V((Math.random() - 0.5) * 1.6, Math.random() * 1.8 * low, (Math.random() - 0.5) * 1.6).multiplyScalar(this.big)), new V(Math.random() - 0.5, 2 + Math.random() * 4, Math.random() - 0.5), 0.17, 1.2, this.hue); } if (this.boss && k >= 1 && this.once('tan')) { const p = this.heart, B = this.a.fx.burst; B.flash(p, 26, GOLD, 0.6); B.pillar(this.floorAt(), 90, 12, GOLD, 1.6); } if (this.t > hold + span + 0.1) this.gone = true;
  }
  /** Bàn chân chạm đất: kẻ to xác thì đất rung. */
  private step_ = (p: THREE.Vector3, k: number) => { if (this.big > 1.5) { this.sound.thud(0.16 * k); this.peril.kick = Math.max(this.peril.kick, 0.05 * clamp(1.4 - this.gap / 30, 0, 1)); this.a.fx.puff(p, 3, { v: 1.4, up: 0.8, size: 0.7 * this.big, a: 0.2, life: 0.8 }); } else if (k > 0.8 * this.big && Math.random() < 0.5) this.a.fx.puff(p, 1, { v: 0.8, up: 0.6, size: 0.5, a: 0.16, life: 0.6 }); };
  private ground_ = (x: number, z: number) => { if (!this.hand_ || this.soar > 0.9) return this.floor; const h = this.a.world.raycast(new V(x, this.pos.y + 0.9, z), DOWN, 2.2); return h ? h.point.y : this.floor; };
  show(dt: number, near: boolean) {
    this.group.visible = near && this.ghost < 0.98; if (!near) return; const u = this.body.u, c = this.a.chest, d = c.clone().sub(this.heart), high = this.pos.y - this.floor, fly = this.k.float ? 1 : this.lying > 0.02 ? 0 : clamp((high - 0.06) / 0.4, 0, 1); this.soar += (fly - this.soar) * damp(fly > this.soar ? 14 : 9, dt); this.hand_ = d.lengthSq() < 3600;
    const dy = Math.atan2(d.x, d.z) - this.yaw, look = this.angry && !this.dead && this.state !== 'nga' ? { x: clamp(Math.atan2(Math.sin(dy), Math.cos(dy)), -1.1, 1.1), y: clamp(-Math.atan2(d.y - 0.5 * this.big, Math.hypot(d.x, d.z)), -0.6, 0.6) } : { x: Math.sin(this.age * 0.37 + this.bob) * 0.45, y: 0 }; if (!this.dead) u.uDie.value = this.ghost; const r = this.dead ? 1 : this.state === 'lay' ? 0.35 + 0.65 * clamp(this.t / this.wait, 0, 1) : this.state === 'danh' ? 0.8 : this.state === 'gian' ? 1.2 : this.raged ? 0.45 : 0; u.uRage.value += (r - u.uRage.value) * damp(9, dt);
    const o = this.roll, t = this.tip, e = o ? sstep(0, 1, o.t) * o.by : 0, tip = new V(t.x + (o?.axis === 'x' ? e : 0), t.y + (o?.axis === 'y' ? e : 0), t.z + (o?.axis === 'z' ? e : 0)); const ride = this.k.float || this.soar > 0.35 || this.dartT > 0 || this.drop || this.state === 'ne' || this.lying > 0.05 || !!o;
    this.body.update(dt, { pos: this.pos, yaw: this.yaw, vel: this.vel, look, soar: this.k.float ? 1 : Math.max(this.soar, o ? 0.75 : 0), ride, rush: this.state === 'danh' || this.state === 'choang', tip, down: this.lying, pant: this.pant, floor: this.ground_, land: this.step_ });
    if ((this.boss || this.raged) && !this.dead && this.ghost < 0.3 && (this.puff -= dt) < 0) { this.puff = this.raged ? 0.05 : 0.13; const p = this.pos.clone().add(new V((Math.random() - 0.5) * 1.6, 0.2 + Math.random() * 1.8, (Math.random() - 0.5) * 1.6).multiplyScalar(this.big)); this.a.fx.mote(p, new V((Math.random() - 0.5) * 0.8, 1 + Math.random() * 1.6, (Math.random() - 0.5) * 0.8), 0.10 + (this.raged ? 0.05 : 0), 1.1, this.hue); }
  }
}
