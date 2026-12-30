import * as THREE from 'three';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { Beasts } from '../beast/beasts';
import type { Foe } from '../beast/foe';
import type { Storm } from './storm';
import { kindOf, RITES, type PalmKind } from '../player/palm';
import { send } from '../core/files';
import { FIRE, GOLD } from '../core/burst';
import { Dharma } from './dharma';
import { Frost, ICE } from './frost';
import { Phoenix } from './phoenix';
import { STAR, Stars } from './stars';

const V = THREE.Vector3, UP = new V(0, 1, 0), DOWN = new V(0, -1, 0);
/** Bốn bí thuật ngoài hàng phím 1 tới 5; phím và cảnh giới mở ra ở `RITES` (`src/player/palm.ts`). Thế 12: Pháp Tướng Hộ Trận, 13: Băng Phách Liên Hoa, 14: Hoả Phượng Liệu Nguyên, 15: Thất Tinh Trụy. */
export class Rites {
  dharma: Dharma; private frost: Frost; private phoenix: Phoenix; private stars: Stars; private foe: Foe | null = null; private spot = new V(); private casting: PalmKind | 0 = 0; private id = -500000; private ahead = new V(0, 0, 1); private dark = 0; private grip: Foe | null = null; private kick = 0;
  constructor(private scene: THREE.Scene, private world: World, private player: Player, private fx: Effects, private sound: Sound, private storm: Storm, private beasts: Beasts) { this.dharma = new Dharma(world, fx, sound); this.frost = new Frost(fx, sound); this.stars = new Stars(fx, sound); this.phoenix = new Phoenix(fx, sound); scene.add(this.phoenix.group, this.dharma.group, this.dharma.pool, this.frost.group, this.stars.group); }
  private got = new Set<PalmKind>();
  /** Nạp tranh của những bí thuật dùng được ở cảnh giới `rank` và đẩy sẵn lên card, để lúc thi triển không khựng. */
  async load(rank: number, gl: THREE.WebGLRenderer) {
    for (const { k, rank: from } of RITES) { const a = k === 13 ? this.frost : k === 14 ? this.phoenix : k === 15 ? this.stars : null; if (!a || from > rank || this.got.has(k)) continue; this.got.add(k); try { await send(gl, await a.load()); } catch (e) { this.got.delete(k); console.warn('Không tải được tranh bí thuật', e); } }
  }
  private floor = (p: THREE.Vector3) => { const h = this.world.raycast(new V(p.x, p.y + 1, p.z), DOWN, 45); return h ? Math.max(0.1, h.point.y) : p.y > 6 ? p.y - 6 : 0.1; };
  /** Chỗ mục tiêu đang ở; không có yêu thú thì là điểm đã ngắm. */
  private get goal() { return this.foe && !this.foe.gone ? this.foe.heart : this.spot; }
  /** Gốc đoá sen: mặt đất dưới chân yêu thú, hay lơ lửng ngay dưới con đang bay. */ private low = true;
  private root(g: THREE.Vector3) { return g.clone().setY(this.low ? this.floor(g) : g.y - 3.2); }
  private aim(look: THREE.Vector3, far: number) {
    const p = this.player, e = p.pos.clone().setY(p.pos.y + 1.2), h = this.world.raycast(e, look, far); this.spot.copy(h ? h.point : e.addScaledVector(look, far)); if (h) return; const g = this.world.raycast(this.spot, DOWN, 40); if (p.mode === 'ground' || (g && this.spot.y - g.point.y < 9)) this.spot.y = Math.max(0.2, g ? g.point.y : Math.min(this.spot.y, p.pos.y)) + 0.4;
  }
  onEvent(e: string, look: THREE.Vector3) {
    const k = kindOf(e); if (!k) return; const p = this.player, B = this.fx.burst, foot = () => p.pos.clone().setY(p.pos.y + 0.12), rank = p.gift.rank;
    if (k < 12) { if (e[0] === 'h' && k < 6 && this.dharma.on) { const f = this.beasts.prey(look); if (f) this.dharma.follow(() => (f.gone ? this.spot : this.spot.copy(f.heart)).clone(), k === 5 ? 1.45 : 1); else { const s = this.spot.clone(); this.aim(look, 26); const g = this.spot.clone().setY(this.spot.y + 0.8); this.spot.copy(s); this.dharma.follow(() => g.clone(), k === 5 ? 1.45 : 1); } } return; }
    if (e[0] === 'p') {
      this.casting = k; this.foe = this.beasts.prey(look); this.aim(look, k === 15 ? 30 : 22); const hold = () => (this.casting === k ? foot() : null), c = k === 12 ? GOLD : k === 13 ? ICE : k === 14 ? FIRE : STAR; B.rune(foot(), UP, k === 12 ? 6 : 3.6, c, k === 12 ? 1.7 : 1.3, 0.9, hold); this.sound.charge(0.8);
      if (k === 12) this.dark = 1.2; if (k === 14) { this.phoenix.call(p.pos, p.yaw, rank); } if (k === 15) { this.dark = 3.2; { const e = p.pos.clone().setY(p.pos.y + 1.5); this.stars.draw(this.goal, p.pos, c => { const d = c.clone().sub(e), l = d.length(), h = this.world.raycast(e, d.divideScalar(l), l + 12); return h ? Math.max(0.35, (h.distance - 8) / l) : 1; }); } } return;
    }
    this.casting = 0;
    if (k === 12) { this.dharma.rise(rank, p.pos, look, this.foe?.angry ? this.foe.heart : null); this.sound.ascend(true); this.sound.thunder(0.4, 0.1); this.kick = 0.5; }
    if (k === 13) { const h = this.world.raycast(this.goal, DOWN, 7), g = this.goal; this.low = !!h; if (!this.foe && p.mode !== 'ground') { this.spot.addScaledVector(p.vel, 1.1); g.copy(this.goal); } this.frost.bloom(this.root(g), rank, !!h, this.floor); this.sound.whoosh(0.7); this.kick = 0.35; }
    if (k === 14) { this.phoenix.release(this.goal); this.kick = 0.35; }
    if (k === 15) { this.stars.release(); this.kick = 0.3; }
  }
  /** Trên cao có thứ đáng nhìn: máy quay ngẩng lên bao nhiêu phần. */
  get awe() { return this.casting === 15 || this.stars.busy ? 1 : this.casting === 12 || this.dharma.fresh ? 0.8 : this.casting === 14 || this.phoenix.busy ? 0.7 : this.dharma.on ? 0.5 : 0; }
  /** Dẹp mọi bí thuật đang dở. */
  clear() { this.dharma.clear(); this.frost.clear(); this.phoenix.clear(); this.stars.clear(); this.casting = 0; this.dark = 0; this.foe = this.grip = null; }
  private hit(at: THREE.Vector3, r: number, k: PalmKind, d = DOWN) { return this.beasts.touch(this.id--, at, r, k, d); }
  /** Trả về độ rung. */
  step(dt: number, cam: THREE.Vector3) {
    const p = this.player; let kick = this.kick; this.kick = 0; this.ahead.subVectors(p.pos, cam).setY(0); if (this.ahead.lengthSq() < 0.01) this.ahead.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); this.ahead.normalize();
    if (this.casting && p.palm !== this.casting) { if (this.casting === 14) this.phoenix.stop(); if (this.casting === 15) { this.stars.stop(); this.dark = Math.min(this.dark, 0.2); } this.casting = 0; } // bị ngắt giữa chừng
    if (p.mode !== 'ground' && !this.foe && (this.casting || this.phoenix.busy || this.stars.busy)) this.spot.addScaledVector(p.vel, dt); this.dark = Math.max(0, this.dark - dt); if (this.dark > 0) this.storm.veil = Math.max(this.storm.veil, 0.62);
    const f = this.beasts.focus; kick = Math.max(kick, this.dharma.step(dt, p.pos, p.vel, this.ahead, f && f.pos.distanceTo(p.pos) < 75 ? () => (f.gone ? this.spot : f.heart) : null, (at, r, d) => this.hit(at, r, 12, d)));
    // băng liên: khép cánh là yêu thú đông cứng, nở bung là vỡ
    const say = this.frost.step(dt, this.foe ? this.root(this.goal) : null); if (say) { const c = this.frost.group.position.clone(), r = this.frost.group.scale.x, m = c.clone().setY(c.y + r * 0.42); if (say === 'grip') { this.hit(m, r * 0.55, 13); for (const q of this.beasts.within(m, r * 0.6)) q.ice = 1.9; if (this.foe && !this.foe.dead) this.foe.ice = 1.9; kick = Math.max(kick, 0.4); } else { this.hit(m, r * 0.8, 13); this.hit(m, r * 0.8, 13); for (const q of this.beasts.within(m, r)) q.ice = Math.min(q.ice, 0.5); this.storm.flash = Math.max(this.storm.flash, 0.22); kick = Math.max(kick, 1); } }
    { const X = this.phoenix, goal = this.goal.clone(), q = X.step(dt, p.pos, goal, this.floor); if (q === 'boom') { for (let i = 0; i < 3; i++) this.hit(goal, 6, 14); this.sound.thud(1); this.sound.thunder(0.6, 0.02); this.storm.flash = Math.max(this.storm.flash, 0.25); kick = Math.max(kick, 1.15); } if (q === 'burn') this.hit(X.ember.clone().setY(X.ember.y + 1.5), 6, 14); }
    const n = this.stars.step(dt, this.goal); if (n) {
      const c = this.goal.clone(), last = n === 7, at = this.stars.spot(n - 1), g = at.clone().setY(this.floor(at) + 0.15), B = this.fx.burst; for (let i = 0; i < (last ? 3 : 1); i++) this.hit(c, last ? 7 : 4, 15); B.flash(at, last ? 22 : 8, STAR, last ? 0.42 : 0.24); B.slash(at, last ? 13 : 5, STAR, 0.3); this.fx.ring(g, last ? 14 : 5, undefined, STAR); this.sound.thud(last ? 1 : 0.5); this.sound.thunder(last ? 0.7 : 0.25, 0); this.storm.flash = Math.max(this.storm.flash, last ? 0.4 : 0.08); kick = Math.max(kick, last ? 1.3 : 0.4);
      this.fx.puff(g, last ? 40 : 9, { v: last ? 13 : 5, up: last ? 6 : 3, size: last ? 1.7 : 0.9, a: 0.26, life: last ? 1.6 : 0.9, c: [0.55, 0.60, 0.85] }); B.petals(at, last ? 70 : 12, [1.1, 1.4, 2.1], last ? 15 : 8, last ? 0.26 : 0.18); if (last) { B.pillar(g, 80, 6, STAR, 0.6); B.rune(g, UP, 12, STAR, 1.7, 0.9); this.fx.ring(g, 26, undefined, STAR); } for (let i = 0; i < (last ? 46 : 12); i++) this.fx.mote(at, new V(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(last ? 26 : 15), 0.2, 1.0, STAR);
    }
    return kick;
  }
  update(dt: number) { this.dharma.update(dt); this.frost.update(); this.phoenix.update(dt); this.stars.update(dt); }
}
