import * as THREE from 'three';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { Beasts } from '../beast/beasts';
import type { Foe } from '../beast/foe';
import type { Storm } from './storm';
import { kindOf, RITES, type PalmKind } from '../player/palm';
import { POOL_C, RIVER, RIVER_C, Seal, SEAL_C, SUN_C, Sunfall, ThunderPool, TimeRiver } from './supreme';
import { send } from '../core/files';
import { FIRE, GOLD } from '../core/burst';
import { Dharma } from './dharma';
import { Frost, ICE } from './frost';
import { Phoenix } from './phoenix';
import { STAR, Stars } from './stars';
import { picture } from './relic';
import { seaAt } from '../world/wild/regions';

const V = THREE.Vector3, UP = new V(0, 1, 0), DOWN = new V(0, -1, 0);
/** Tám bí thuật ngoài hàng phím 1 tới 6; phím và cảnh giới mở ra ở `RITES` (`src/player/palm.ts`). Thế 12: Pháp Tướng Hộ Trận, 13: Băng Phách Liên Hoa, 14: Hoả Phượng Liệu Nguyên, 15: Thất Tinh Trụy; 16 tới 19 là bốn chiêu của bốn cảnh giới cao nhất (`supreme.ts`). */
export class Rites {
  seal: Seal; sun: Sunfall; pool: ThunderPool; river: TimeRiver; /** Trường Hà đảo dòng thời gian: người gọi lấy lại chừng này phần khí huyết. */ mend: (k: number) => void = () => {}; dharma: Dharma; private frost: Frost; private phoenix: Phoenix; private stars: Stars; private foe: Foe | null = null; private spot = new V(); private casting: PalmKind | 0 = 0; private id = -500000; private ahead = new V(0, 0, 1); private dark = 0; private grip: Foe | null = null; private kick = 0;
  constructor(private scene: THREE.Scene, private world: World, private player: Player, private fx: Effects, private sound: Sound, private storm: Storm, private beasts: Beasts) { this.dharma = new Dharma(world, fx, sound); this.frost = new Frost(fx, sound); this.stars = new Stars(fx, sound); this.phoenix = new Phoenix(fx, sound); this.seal = new Seal(fx, sound); this.sun = new Sunfall(fx, sound); this.pool = new ThunderPool(fx, sound); this.river = new TimeRiver(fx, sound); scene.add(this.phoenix.group, this.dharma.group, this.dharma.pool, this.frost.group, this.stars.group, this.seal.group, this.sun.group, this.pool.group, this.river.group); }
  private got = new Set<PalmKind>(); private drawn = false;
  /** Nạp tranh của những bí thuật dùng được ở cảnh giới `rank` và đẩy sẵn lên card, để lúc thi triển không khựng. */
  async load(rank: number, gl: THREE.WebGLRenderer) {
    if (!this.drawn) { this.drawn = true; try { const t = await picture('thuat/tran.avif'); await send(gl, [t]); this.fx.burst.paint(t); } catch (e) { this.drawn = false; console.warn('Không tải được trận đồ', e); } }
    for (const { k, rank: from } of RITES) { const a = k === 13 ? this.frost : k === 14 ? this.phoenix : k === 15 ? this.stars : k === 16 ? this.seal : k === 17 ? this.sun : k === 18 ? this.pool : k === 19 ? this.river : null; if (!a || from > rank || this.got.has(k)) continue; this.got.add(k); try { await send(gl, await a.load()); } catch (e) { this.got.delete(k); console.warn('Không tải được tranh bí thuật', e); } }
  }
  private floor = (p: THREE.Vector3) => { const h = this.world.raycast(new V(p.x, p.y + 1, p.z), DOWN, 45); return h ? Math.max(seaAt(p.x, p.z) + 0.1, h.point.y) : p.y > 6 ? p.y - 6 : 0.1; };
  /** Chỗ mục tiêu đang ở; không có yêu thú thì là điểm đã ngắm. */
  private get goal() { return this.foe && !this.foe.gone ? this.foe.heart : this.spot; }
  /** Gốc đoá sen: mặt đất dưới chân yêu thú, hay lơ lửng ngay dưới con đang bay. */ private low = true;
  private root(g: THREE.Vector3) { return g.clone().setY(this.low ? this.floor(g) : g.y - 3.2); }
  private aim(look: THREE.Vector3, far: number) {
    const p = this.player, e = p.pos.clone().setY(p.pos.y + 1.2), h = this.world.raycast(e, look, far); this.spot.copy(h ? h.point : e.addScaledVector(look, far)); if (h) return; const g = this.world.raycast(this.spot, DOWN, 40); if (p.mode === 'ground' || (g && this.spot.y - g.point.y < 9)) this.spot.y = Math.max(seaAt(this.spot.x, this.spot.z) + 0.2, g ? g.point.y : Math.min(this.spot.y, p.pos.y)) + 0.4;
  }
  /** Sau lưng mục tiêu có vách núi thì kéo cảnh tượng lại gần cho khỏi lẫn vào đá. */
  private room(from: THREE.Vector3) { const e = from.clone().setY(from.y + 1.5); return (c: THREE.Vector3) => { const d = c.clone().sub(e), l = d.length(), h = this.world.raycast(e, d.divideScalar(l), l + 12); return h ? Math.max(0.35, (h.distance - 8) / l) : 1; }; }
  onEvent(e: string, look: THREE.Vector3) {
    const k = kindOf(e); if (!k) return; const p = this.player, B = this.fx.burst, foot = () => p.pos.clone().setY(p.pos.y + 0.12), rank = p.gift.rank;
    if (k < 12) { if (e[0] === 'h' && k < 6 && this.dharma.on) { const f = this.beasts.prey(look); if (f) this.dharma.follow(() => (f.gone ? this.spot : this.spot.copy(f.heart)).clone(), k === 5 ? 1.45 : 1); else { const s = this.spot.clone(); this.aim(look, 26); const g = this.spot.clone().setY(this.spot.y + 0.8); this.spot.copy(s); this.dharma.follow(() => g.clone(), k === 5 ? 1.45 : 1); } } return; }
    if (e[0] === 'p') {
      this.casting = k; this.foe = this.beasts.prey(look); this.aim(look, k === 15 ? 30 : 22); const hold = () => (this.casting === k ? foot() : null), c = k === 12 ? GOLD : k === 13 ? ICE : k === 14 ? FIRE : k === 15 ? STAR : k === 16 ? SEAL_C : k === 17 ? SUN_C : k === 18 ? POOL_C : RIVER_C, big = k === 12 || k > 15; B.rune(foot(), UP, big ? 6 : 3.6, c, big ? 1.7 : 1.3, 0.9, hold); this.sound.charge(0.8);
      if (k > 15) { // bốn chiêu của bốn cảnh giới cao nhất: trời tối lại rồi thứ được gọi mới hiện ra
        this.dark = k === 16 ? 2.6 : k === 17 ? 1.4 : 4.6; B.rune(foot().setY(p.pos.y + 0.2), UP, 9, c, 1.2, -0.5, hold); if (k === 16) this.seal.call(this.goal, this.floor(this.goal), p.pos, rank);
        if (k === 17) this.sun.call(this.goal, p.pos, rank, this.room(p.pos)); if (k === 18) { this.storm.paint(7); this.pool.call(this.goal.clone().setY(this.floor(this.goal) + 0.25), rank); } if (k === 19) this.river.call(this.goal, p.pos); return;
      }
      if (k === 12) this.dark = 1.2; if (k === 14) { this.phoenix.call(p.pos, p.yaw, rank); } if (k === 15) { this.dark = 3.2; this.stars.draw(this.goal, p.pos, this.room(p.pos)); } return;
    }
    this.casting = 0;
    if (k === 12) { this.dharma.rise(rank, p.pos, look, this.foe?.angry ? this.foe.heart : null); this.sound.ascend(true); this.sound.thunder(0.4, 0.1); this.kick = 0.5; }
    if (k === 13) { const h = this.world.raycast(this.goal, DOWN, 7), g = this.goal; this.low = !!h; if (!this.foe && p.mode !== 'ground') { this.spot.addScaledVector(p.vel, 1.1); g.copy(this.goal); } this.frost.bloom(this.root(g), rank, !!h, this.floor); this.sound.whoosh(0.7); this.kick = 0.35; }
    if (k === 14) { this.phoenix.release(this.goal); this.kick = 0.35; }
    if (k === 15) { this.stars.release(); this.kick = 0.3; }
    if (k === 16) { this.seal.release(); this.kick = 0.3; } if (k === 17) { this.sun.release(); this.kick = 0.6; } if (k === 18) { this.pool.release(); this.kick = 0.6; } if (k === 19) { this.river.release(); this.kick = 0.5; }
  }
  /** Trên cao có thứ đáng nhìn: máy quay ngẩng lên bao nhiêu phần. */
  get awe() { return this.casting > 15 || this.seal.busy || this.sun.busy || this.river.busy ? 1 : this.pool.busy ? 0.6 : this.casting === 15 || this.stars.busy ? 1 : this.casting === 12 || this.dharma.fresh ? 0.8 : this.casting === 14 || this.phoenix.busy ? 0.7 : this.dharma.on ? 0.5 : 0; }
  /** Dẹp mọi bí thuật đang dở. */
  clear() { this.dharma.clear(); this.frost.clear(); this.phoenix.clear(); this.stars.clear(); this.seal.clear(); this.sun.clear(); this.pool.clear(); this.river.clear(); this.casting = 0; this.dark = 0; this.foe = this.grip = null; }
  private hit(at: THREE.Vector3, r: number, k: PalmKind, d = DOWN) { return this.beasts.touch(this.id--, at, r, k, d); }
  /** Trả về độ rung. */
  step(dt: number, cam: THREE.Vector3) {
    const p = this.player; let kick = this.kick; this.kick = 0; this.ahead.subVectors(p.pos, cam).setY(0); if (this.ahead.lengthSq() < 0.01) this.ahead.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); this.ahead.normalize();
    if (this.casting && p.palm !== this.casting) { if (this.casting === 14) this.phoenix.stop(); if (this.casting === 15) { this.stars.stop(); this.dark = Math.min(this.dark, 0.2); } if (this.casting > 15) { this.seal.stop(); this.sun.stop(); this.pool.stop(); this.river.stop(); this.dark = Math.min(this.dark, 0.2); } this.casting = 0; } // bị ngắt giữa chừng
    if (p.mode !== 'ground' && !this.foe && (this.casting || this.phoenix.busy || this.stars.busy || this.seal.busy)) this.spot.addScaledVector(p.vel, dt); this.dark = Math.max(0, this.dark - dt); if (this.dark > 0) this.storm.veil = Math.max(this.storm.veil, 0.62);
    const f = this.beasts.focus; kick = Math.max(kick, this.dharma.step(dt, p.pos, p.vel, this.ahead, f && f.pos.distanceTo(p.pos) < 75 ? () => (f.gone ? this.spot : f.heart) : null, (at, r, d) => this.hit(at, r, 12, d)));
    // băng liên: khép cánh là yêu thú đông cứng, nở bung là vỡ
    const say = this.frost.step(dt, this.foe ? this.root(this.goal) : null); if (say) { const c = this.frost.group.position.clone(), r = this.frost.group.scale.x, m = c.clone().setY(c.y + r * 0.42); if (say === 'grip') { this.hit(m, r * 0.55, 13); for (const q of this.beasts.within(m, r * 0.6)) q.ice = 1.9; if (this.foe && !this.foe.dead) this.foe.ice = 1.9; kick = Math.max(kick, 0.4); } else { this.hit(m, r * 0.8, 13); this.hit(m, r * 0.8, 13); for (const q of this.beasts.within(m, r)) q.ice = Math.min(q.ice, 0.5); this.storm.flash = Math.max(this.storm.flash, 0.22); kick = Math.max(kick, 1); } }
    { const X = this.phoenix, goal = this.goal.clone(), q = X.step(dt, p.pos, goal, this.floor); if (q === 'boom') { for (let i = 0; i < 3; i++) this.hit(goal, 6, 14); this.sound.thud(1); this.sound.thunder(0.6, 0.02); this.storm.flash = Math.max(this.storm.flash, 0.25); kick = Math.max(kick, 1.15); } if (q === 'burn') this.hit(X.ember.clone().setY(X.ember.y + 1.5), 6, 14); }
    kick = Math.max(kick, this.supreme(dt, cam));
    const n = this.stars.step(dt, this.goal); if (n) {
      const c = this.goal.clone(), last = n === 7, at = this.stars.spot(n - 1), g = at.clone().setY(this.floor(at) + 0.15), B = this.fx.burst; for (let i = 0; i < (last ? 3 : 1); i++) this.hit(c, last ? 7 : 4, 15); B.flash(at, last ? 22 : 8, STAR, last ? 0.42 : 0.24); B.slash(at, last ? 13 : 5, STAR, 0.3); this.fx.ring(g, last ? 14 : 5, undefined, STAR); this.sound.thud(last ? 1 : 0.5); this.sound.thunder(last ? 0.7 : 0.25, 0); this.storm.flash = Math.max(this.storm.flash, last ? 0.4 : 0.08); kick = Math.max(kick, last ? 1.3 : 0.4);
      this.fx.puff(g, last ? 40 : 9, { v: last ? 13 : 5, up: last ? 6 : 3, size: last ? 1.7 : 0.9, a: 0.26, life: last ? 1.6 : 0.9, c: [0.55, 0.60, 0.85] }); B.petals(at, last ? 70 : 12, [1.1, 1.4, 2.1], last ? 15 : 8, last ? 0.26 : 0.18); if (last) { B.pillar(g, 80, 6, STAR, 0.6); B.rune(g, UP, 12, STAR, 1.7, 0.9); this.fx.ring(g, 26, undefined, STAR); } for (let i = 0; i < (last ? 46 : 12); i++) this.fx.mote(at, new V(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(last ? 26 : 15), 0.2, 1.0, STAR);
    }
    return kick;
  }
  /** Đòn của bốn chiêu cấp cao: trúng ai, sáng cỡ nào, rung cỡ nào. */
  private supreme(dt: number, cam: THREE.Vector3) {
    let kick = 0; const B = this.fx.burst, S = this.storm, near = (c: THREE.Vector3, r: number) => this.beasts.every(c, r);
    if (this.seal.step(dt, this.goal, this.player.pos, this.floor) === 'slam') { const c = this.seal.spot, w = this.seal.wide; this.seal.boom(); for (let i = 0; i < 4; i++) this.hit(c.clone().setY(c.y + 2), w * 0.72, 16); S.flash = Math.max(S.flash, 0.5); kick = 1.6; }
    const sun = this.sun.step(dt, this.goal); if (sun === 'burn') { const c = this.goal.clone(); this.hit(c, 8, 17); B.flash(c, 7, SUN_C, 0.16); kick = Math.max(kick, 0.22); if (Math.random() < 0.6) this.sound.thud(0.3); } if (sun === 'fall') { const c = this.goal.clone(); this.sun.boom(this.floor(c)); for (let i = 0; i < 5; i++) this.hit(c, 14, 17); S.flash = Math.max(S.flash, 0.7); kick = 1.7; }
    const z = this.pool.step(dt, this.goal, this.floor); if (z) {
      const c = this.pool.spot, r = this.pool.wide; if (z === 'end') { for (let i = 0; i < 6; i++) { const a = i * 1.047; S.bolt(new V(c.x + Math.cos(a) * r * 0.8, c.y, c.z + Math.sin(a) * r * 0.8), cam, i > 1, c.y); } S.bolt(this.goal.clone(), cam, false, c.y); for (let i = 0; i < 4; i++) this.hit(c.clone().setY(c.y + 3), r, 18); B.pillar(c, 150, 18, POOL_C, 1); for (const q of [r * 0.6, r, r * 1.6]) this.fx.ring(c, q, UP, POOL_C); B.flash(this.goal.clone(), 30, POOL_C, 0.5); B.petals(this.goal.clone(), 60, POOL_C, 18, 0.24); this.sound.thud(1); kick = 1.6; }
      else { const all = near(c, r), f = all.length ? all[z % all.length] : null, a = z * 2.399, q = f && z % 3 ? f.heart : new V(c.x + Math.cos(a) * r * 0.7 * Math.random(), c.y, c.z + Math.sin(a) * r * 0.7 * Math.random()); S.bolt(q, cam, z % 2 > 0, c.y); this.hit(f ? f.heart : q, 5, 18); this.hit(c.clone().setY(c.y + 2), r * 0.9, 18); B.flash(q, 9, POOL_C, 0.22); if (f) B.shock(() => f.balls(), 2, POOL_C, 0.4); kick = Math.max(kick, 0.4); }
    }
    const t = this.river.step(dt); if (t === 'stop') { const c = this.river.spot; for (const f of near(c, RIVER.r)) f.ice = Math.max(f.ice, RIVER.hold + 0.2); this.beasts.still = RIVER.hold; this.mend(RIVER.mend); this.player.qi = 100; for (const q of [12, 26, 46]) this.fx.ring(c, q, UP, RIVER_C); B.flash(c, 20, RIVER_C, 0.5); this.sound.toll(1); this.sound.chime(4); S.flash = Math.max(S.flash, 0.3); kick = Math.max(kick, 0.7); }
    else if (t) { const c = this.river.spot, last = t === RIVER.cuts, at = c.clone().add(new V((Math.random() - 0.5) * 10, Math.random() * 5, (Math.random() - 0.5) * 10)); for (const f of near(c, RIVER.r)) { f.ice = last ? 0 : Math.max(f.ice, 0.3); this.hit(f.heart, 1.5, 19); B.slash(f.heart, 14, t % 2 ? RIVER_C : GOLD, 0.34); } B.slash(at, last ? 30 : 17, t % 2 ? RIVER_C : GOLD, 0.4); B.petals(this.river.along(0.3 + t * 0.055), 34, t % 2 ? RIVER_C : GOLD, 16, 0.42); this.sound.clang(last ? 1 : 0.6); this.sound.whoosh(0.8); kick = Math.max(kick, last ? 1.6 : 0.5); if (last) { for (let i = 0; i < 3; i++) for (const f of near(c, RIVER.r)) this.hit(f.heart, 1.5, 19); B.flash(c, 42, RIVER_C, 0.6); for (const q of [14, 30, 52]) this.fx.ring(c, q, UP, GOLD); B.pillar(c.clone().setY(c.y - 6), 160, 20, RIVER_C, 1.4); this.sound.thunder(1, 0); S.flash = Math.max(S.flash, 0.7); } }
    return kick;
  }
  update(dt: number) { this.dharma.update(dt); this.frost.update(); this.phoenix.update(dt); this.stars.update(dt); this.seal.update(dt); this.sun.update(dt); this.pool.update(dt); this.river.update(dt); }
}
