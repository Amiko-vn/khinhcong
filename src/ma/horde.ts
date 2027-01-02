import * as THREE from 'three';
import { warm } from '../core/warm';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { Beasts } from '../beast/beasts';
import type { Arena, Lair, Foe } from '../beast/foe';
import type { Vital } from '../play/vital';
import { BODY } from '../play/vital';
import { Shots } from '../beast/shots';
import { save, store } from '../play/save';
import { bold, realmOf } from '../play/rank';
import { REALMS } from '../play/realm';
import { GOLD } from '../core/burst';
import { damp } from '../core/noise';
import { Body, chip, DUSK, skin, type Skin } from './body';
import { Ma, type Band } from './fiend';
import { Perils } from './perils';
import { Brush } from './brush';
import { Demon, GUISES } from './demon';
import type { Character } from '../player/character';
import { FIENDS, POSTS, type Fiend, type FiendId } from './roster';
import { lay, REGION, wrap, YARDS, seaAt } from '../world/wild/regions';

const V = THREE.Vector3, UP = new V(0, 1, 0), DOWN = new V(0, -1, 0);
/** `near`: tới gần chừng này thì quân canh hiện ra; `drop`: đi xa thì cất đi; `both`: nhiều nhất mấy tên quèn cùng ra đòn; `gap`: hai tên ra đòn cách nhau ít nhất mấy giây; `raid`: mấy giây một lần bị tập kích quanh quần đảo (ít nhất, nhiều nhất); `shy`: quanh chùa chừng này mét thì không ai tới quấy. */
export const HORDE = { near: 430, drop: 720, both: 2, gap: 0.5, raid: [260, 420], shy: 130 };
interface Camp { key: string; who: FiendId; n: number; /** Cảnh giới của quân ở đây; đầu mục cao hơn một chút. */ rank: number; at: THREE.Vector3; yaw: number; spread: number; land: string | null; back: number; men: Ma[]; out: boolean; /** Còn mấy tên chưa hạ. */ left: number }
export interface HordeEvents { /** Trùm vừa thấy người: hiện thẻ tên. */ card(name: string, title: string, say: string): void; /** Vừa hạ một tên; trùm hay quân quèn. */ felled(gain: number, name: string, boss: boolean): void; warn(s: string): void; /** Quân quèn vừa thấy người. */ spot(m: Ma): void; /** Người chơi vừa phá chiêu, né sát nút, đánh vỡ thế, hay bị đỡ. */ feat(kind: 'pha' | 'ne' | 'vo' | 'do', boss: boolean): void }

/** Phe ác: quân canh ở các miền xa, tiền đồn trên đảo lẻ, bốn ma đầu trấn giữ, và những toán tập kích quanh quần đảo. */
export class Horde implements Band {
  group = new THREE.Group(); brush: Brush; perils: Perils; all: Ma[] = []; private camps: Camp[] = []; private arena: Arena; private kept: THREE.Object3D[] = []; private skins = new Map<FiendId, [Skin, Skin | null]>(); private asked = new Set<FiendId>(); private kit: [THREE.WebGLRenderer, THREE.Camera, THREE.WebGLRenderTarget] | null = null; private raidT = HORDE.raid[0] * 0.7; private raid: Camp | null = null; private met = new Set<Ma>(); private seed = 1; private isleT = 0; private dead = new Map<string, number>();
  constructor(private world: World, private player: Player, private fx: Effects, sound: Sound, private vital: Vital, private beasts: Beasts, readonly cb: HordeEvents) {
    const chest = new V(), shots = new Shots(world.scene, world, fx); this.arena = { world, player, fx, sound, shots, chest, gloom: 0, hit: (n, from, push) => beasts.hit(n, from, push) }; this.brush = new Brush(fx); shots.art = this.brush; this.perils = new Perils(this.arena, this.brush); this.group.add(this.perils.group, this.brush.group, chip()); beasts.also = { list: () => (this.demon ? [this.demon as Foe] : (this.all as Foe[])), fell: f => { if (f !== this.demon) this.felled(f as Ma); }, calm: () => this.calm(), sweep: (p, r) => shots.sweep(p, r) };
    for (const p of POSTS) { const y = YARDS[p.land][p.yard], q = lay(p.land, y.t + p.t, y.s + p.s), r = REGION[p.land]; this.camps.push({ key: `${p.land}${p.yard}${p.who}`, who: p.who, n: p.n, rank: p.rank, at: new V(r.x + q.x, y.h + 3, r.z + q.z), yaw: Math.atan2(-r.x, -r.z), spread: Math.min(9, y.r * 0.4), land: p.land, back: FIENDS[p.who].back, men: [], out: false, left: p.n }); }
  }
  /** Tâm Ma của thiên kiếp lên Luyện Hư; còn nó thì mọi kẻ khác đứng ngoài. */ demon: Demon | null = null;
  haunt(hero: Character) { this.banish(); const q = GUISES[save.realm > 4 ? 'thiendao' : 'tamma']; this.demon = new Demon(hero, this.arena, this.perils, () => this.life(), BODY[Math.min(save.realm, BODY.length - 1)].might, q); this.group.add(this.demon.group); this.beasts.lock = this.demon; this.cb.card(q.name, q.title, q.say); }
  banish() { if (!this.demon) return; this.group.remove(this.demon.group); if (this.beasts.lock === this.demon) this.beasts.lock = null; this.demon = null; this.perils.clear(); this.arena.shots.clear(); }
  start(r: THREE.WebGLRenderer, cam: THREE.Camera, rt: THREE.WebGLRenderTarget) { this.kit = [r, cam, rt]; void this.brush.load('chung', r); /* Tâm Ma lúc độ kiếp cũng dùng mấy nét chung này */ }
  // ——— trả lời từng tên
  life(m?: Ma) { return BODY[m?.lair.rank === undefined ? Math.min(save.realm, BODY.length - 1) : realmOf(m.lair.rank)].hp; }
  /** Xin lượt đánh: không quá đông cùng lúc, tên này cách tên kia một nhịp để người chơi còn đáp được. */
  private realm = -1; private clock = 0; private lastGo = -9;
  may(m: Ma) { if (this.clock - this.lastGo < HORDE.gap || this.all.some(q => q !== m && q.boss && q.angry && !q.dead && (q.state === 'lay' || q.state === 'danh') && Math.random() < 0.8)) return false; const ok = this.all.filter(q => q !== m && !q.boss && (q.state === 'lay' || q.state === 'danh')).length < HORDE.both + (save.realm > 2 ? 1 : 0); if (ok) this.lastGo = this.clock; return ok; }
  mates(m: Ma) { return this.all.filter(q => q !== m && !q.dead && q.angry && Math.abs(q.pos.x - m.pos.x) < 26 && Math.abs(q.pos.z - m.pos.z) < 26); }
  /** Đầu mục hô: từng tên nối nhau xông vào. */
  order(m: Ma) { this.mates(m).filter(q => !q.boss).sort((a, b) => a.gap - b.gap).slice(0, 4).forEach((q, i) => q.charge(0.15 + i * 0.55)); this.cb.warn('Đầu mục hô xung trận!'); }
  feat(kind: 'pha' | 'ne' | 'vo' | 'do', m: Ma) { this.cb.feat(kind, m.boss); }
  wake(m: Ma) { if (!m.boss) this.cb.spot(m); for (const c of this.camps.concat(this.raid ?? [])) if (c.men.includes(m)) for (const q of c.men) if (!q.dead) q.angry = true; if (m.boss && !this.met.has(m)) { this.met.add(m); this.cb.card(m.k.name, m.k.title ?? '', m.k.say ?? ''); } }
  rage(m: Ma) { this.cb.card(m.k.name, '', m.k.roar ?? ''); }
  call(m: Ma, n: number) {
    const who: FiendId = m.k.id === 'laoto' ? 'huyetdo' : m.k.id === 'hanphach' ? 'bangthi' : 'quytot', alive = this.all.filter(q => !q.boss && !q.dead).length; if (!this.skins.has(who)) { void this.fetch(who); return; }
    for (let i = 0; i < Math.min(n, 6 - alive); i++) { const a = (i / n) * 6.283 + m.age, p = m.pos.clone().add(new V(Math.cos(a) * 6, 2, Math.sin(a) * 6)), y = this.floor(p); if (y === null) continue; p.y = y; const q = this.make(FIENDS[who], p, m.age, false, `goi`, Math.max(0.5, (m.lair.rank ?? 1) - 1.2)); q.angry = true; this.perils.kick = 0.3; this.brush.spout(p, 1.1, 6.5, 0.9, m.hue); this.fx.burst.rune(p, UP, 2.6, m.hue, 1.2, 1); this.fx.puff(p, 18, { v: 4, up: 4, size: 1, a: 0.4, c: [0.12, 0.09, 0.12] }); }
  }
  private felled(m: Ma) {
    const g = m.lair.gain * (m.chief ? 2.2 : 1) * bold(m.lair.rank ?? 0), c = this.camps.find(c => c.men.includes(m)) ?? (this.raid?.men.includes(m) ? this.raid : null); this.cb.felled(Math.max(1, Math.round(g)), m.name, m.boss); if (m.boss) { this.perils.clear(); this.arena.shots.clear(); if (c && c !== this.raid) { save.ma[c.key] = Date.now() + c.back * 1000; store(); } for (const q of this.all) if (!q.dead && !q.boss && q.angry && !this.camps.some(c => c.men.includes(q))) { q.hp = 0; q.touch(-9e6 - this.seed++, q.heart, 2, 1, 8, UP); } }
    if (c) { c.left--; if (c.left <= 0 && !m.boss && c !== this.raid) this.dead.set(c.key, performance.now() + c.back * 1000); } for (let i = 0; i < 14; i++) this.fx.mote(m.heart, new V(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(9), 0.16, 0.9, GOLD);
  }
  // ——— nạp và dựng
  private async fetch(id: FiendId) {
    if (this.asked.has(id) || !this.kit) return; this.asked.add(id); const k = FIENDS[id], [r, cam, rt] = this.kit, tick = () => new Promise(f => requestAnimationFrame(f));
    try { const [a, b] = await Promise.all([skin(k.build.file), k.build.arm ? skin(k.build.arm.file).catch(e => { console.warn(e); return null; }) : null, this.brush.load(k.sect, r), this.brush.load(`m-${k.sect}`, r)]); for (const t of [a.map, a.nor, ...(b ? [b.map, b.nor] : [])]) { await tick(); r.initTexture(t); } const q = new Body(k.build, a, b, k.hue, 0); const g = q.echo(k.hue); q.group.add(g.m); await warm(r, q.group, cam, this.world.scene, rt); this.kept.push(q.group); /* giữ lại một bộ: bỏ chất liệu cuối cùng đi là chương trình vẽ cũng bị xoá theo, lần sau lại phải dịch */ this.skins.set(id, [a, b]); } catch (e) { console.warn(`Không tải được ${k.name}`, e); }
  }
  private floor(p: THREE.Vector3) { const h = this.world.raycast(new V(p.x, p.y + 6, p.z), DOWN, 60); return h && h.point.y > seaAt(p.x, p.z) + 0.6 ? h.point.y : null; }
  private make(k: Fiend, p: THREE.Vector3, yaw: number, chief: boolean, key: string, rank: number) {
    const [a, b] = this.skins.get(k.id)!, body = new Body(k.build, a, b, k.hue, this.seed++ * 0.73, (k.tall / 1.8) * (chief ? 1.28 : 1)), lair: Lair = { kind: 'ma', at: [p.x, p.y, p.z], rank, gain: k.gain * REALMS[realmOf(rank)].need, back: k.back }; body.u.uSkin.value = k.skin ?? 0;
    const m = new Ma(k, body, lair, p.clone(), yaw, this.arena, this, chief); this.tune(m); this.all.push(m); this.group.add(m.group); m.show(0.016, true); m.group.visible = false; void key; return m;
  }
  private tune(m: Ma) { m.match(m.k.hp * (m.chief ? 2.4 : 1), m.chief ? 1.25 : 1, true); }
  private place(c: Camp) {
    const k = FIENDS[c.who]; if (!this.skins.has(c.who)) { void this.fetch(c.who); return; } const P = this.player.pos, list: [THREE.Vector3, boolean][] = []; c.at.x = P.x + wrap(c.at.x - P.x); c.at.z = P.z + wrap(c.at.z - P.z); if (c.n === 1) { const y = this.floor(c.at); if (y === null) return; list.push([c.at.clone().setY(y), false]); }
    else for (let i = 0; i < c.n; i++) { const a = (i / c.n) * 6.283 + 0.6, p = i ? c.at.clone().add(new V(Math.cos(a) * c.spread * 0.7, 0, Math.sin(a) * c.spread * 0.7)) : c.at.clone(), y = this.floor(p); if (y !== null) list.push([p.setY(y), i === 0 && c.n > 3]); }
    if (!list.length) return; c.out = true; c.left = list.length; c.men = list.map(([p, chief]) => this.make(k, p, c.n === 1 ? c.yaw : Math.atan2(p.x - c.at.x, p.z - c.at.z) || c.yaw, chief, c.key, c.rank + (chief ? 0.2 : 0)));
  }
  private remove(m: Ma) { this.brush.drop(m.body); this.group.remove(m.group); m.body.dispose(); this.all.splice(this.all.indexOf(m), 1); this.met.delete(m); for (const c of this.camps) { const i = c.men.indexOf(m); if (i >= 0) c.men.splice(i, 1); } if (this.raid) { const i = this.raid.men.indexOf(m); if (i >= 0) this.raid.men.splice(i, 1); if (!this.raid.men.length) this.raid = null; } }
  /** Tiền đồn trên các đảo lẻ quanh người chơi: đảo nào có thì tính từ số của đảo nên lần nào tới cũng gặp. */
  private outposts() {
    const seen = new Set<string>(); for (const { isle: o, id } of this.world.wild.near()) { if (o.seed % 5 > 1 || o.kind === 1) continue; const key = `dao${id}`; seen.add(key); if (this.camps.some(c => c.key === key)) continue; const r = Math.min(9, o.R * 0.16), a = (o.seed % 11) * 0.57; this.camps.push({ key, who: o.seed % 3 ? 'huyetdo' : 'quytot', n: 3 + (o.seed % 3), rank: o.seed % 3 ? 0.4 + (o.seed % 14) * 0.1 : 1.5 + (o.seed % 12) * 0.1, at: new V(o.x + Math.cos(a) * o.R * 0.3, o.h + 20, o.z + Math.sin(a) * o.R * 0.3), yaw: 0, spread: r, land: id, back: 300, men: [], out: false, left: 0 }); }
    this.camps = this.camps.filter(c => !c.key.startsWith('dao') || seen.has(c.key) || c.men.length);
  }
  private attack() {
    const P = this.player, ban = save.realm >= 2 && Math.random() < (save.realm > 4 ? 0.7 : 0.4), /* thích khách nhắm đúng người ngang tay; giáo chúng thì chỉ có chừng ấy tên */ rank = ban ? save.realm + 0.2 + Math.random() * 0.6 : Math.min(3.2, Math.max(0.5, save.realm - 0.6 + Math.random() * 0.4)), who: FiendId = ban ? 'takiem' : 'huyetdo'; if (!this.skins.has(who)) { void this.fetch(who); this.raidT = 12; return; }
    const a = P.yaw + (Math.random() - 0.5) * 2, c = P.pos.clone().add(new V(Math.sin(a) * 70, 14, Math.cos(a) * 70)), n = ban ? 1 : 3 + (save.realm > 1 ? 1 : 0), men: Ma[] = []; for (let i = 0; i < n; i++) { const p = c.clone().add(new V((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 3, i, 0)), y = this.floor(p.clone().setY(p.y + 40)); if (y !== null) p.y = Math.max(p.y, y + 2); const m = this.make({ ...FIENDS[who], leash: 1e9 }, p, a + Math.PI, false, 'tapkich', rank); m.angry = true; men.push(m); this.fx.burst.flash(m.heart, 8, m.hue, 0.6); this.fx.puff(m.heart, 24, { v: 5, size: 1.6, a: 0.4, c: [0.12, 0.07, 0.10] }); }
    this.raid = { key: 'tapkich', who, n, rank, at: c, yaw: 0, spread: 0, land: null, back: 0, men, out: true, left: n }; if (!ban) this.cb.warn('Huyết Ma Giáo tập kích!');
  }
  /** Vòng quanh thế giới: cả đám dời theo. */
  carry(d: THREE.Vector3) { for (const m of this.all) m.carry(d); this.perils.carry(d); this.brush.carry(d); this.arena.shots.carry(d); for (const c of this.camps) if (c.men.length) c.at.add(d); }
  /** Yên hết: người chơi gục, về chùa, vào màn tập hay độ kiếp. */
  calm() { this.perils.clear(); this.arena.shots.clear(); for (const m of [...this.all]) if (!m.dead) { if (this.raid?.men.includes(m) || !this.camps.some(c => c.men.includes(m))) this.remove(m); else if (m.angry) m.calm(); } this.met.clear(); }
  /** Rung máy của khung này. */
  step(dt: number, peace: boolean) {
    this.clock += dt; if (this.realm !== save.realm) { this.realm = save.realm; for (const m of this.all) if (!m.dead) this.tune(m); }
    const P = this.player, now = Date.now(), chest = this.arena.chest.copy(P.pos).setY(P.pos.y + 1); if (peace && this.all.some(m => m.angry && !m.dead)) this.calm();
    if (!peace && this.kit) {
      if ((this.isleT -= dt) < 0) { this.isleT = 1.5; this.outposts(); }
      for (const c of this.camps) { const d = Math.hypot(wrap(c.at.x - P.pos.x), wrap(c.at.z - P.pos.z)); if (!c.out) { if (d < HORDE.near && (save.ma[c.key] ?? 0) < now && (this.dead.get(c.key) ?? 0) < performance.now() && this.world.bodies.some(b => b.id === c.land)) this.place(c); } else if (!c.men.length) { if (d > HORDE.near * 0.6 || c.left > 0) c.out = false; } else if (d > HORDE.drop && !c.men.some(m => m.angry && !m.dead)) { for (const m of [...c.men]) this.remove(m); c.out = false; } }
      const home = this.world.body(P.pos) === this.world.bodies[0] && Math.hypot(P.pos.x, P.pos.z) < 1050 && P.pos.y < 420; if (home && save.realm >= 1 && !P.sitting && !this.raid && !this.beasts.focus && Math.hypot(P.pos.x, P.pos.z) > HORDE.shy && (this.raidT -= dt) < 0) { this.raidT = HORDE.raid[0] + Math.random() * (HORDE.raid[1] - HORDE.raid[0]); this.attack(); }
      if (this.raid && this.raid.men.every(m => m.pos.distanceTo(P.pos) > 260)) for (const m of [...this.raid.men]) this.remove(m);
    }
    for (const m of [...this.all]) { if (!m.dead && !m.angry && Math.abs(m.pos.x - P.pos.x) + Math.abs(m.pos.z - P.pos.z) > 260) continue; if (!m.dead && m.ice > 0) { m.ice -= dt; m.vel.set(0, 0, 0); m.danger = false; continue; } m.think(dt); if (m.gone) this.remove(m); }
    if (this.demon) { if (!this.demon.dead && this.demon.ice > 0) { this.demon.ice -= dt * 2; /* thiên đạo chỉ chịu đứng một nửa thời gian */ this.demon.vel.set(0, 0, 0); this.demon.danger = false; } else this.demon.think(dt); if (this.demon.gone) this.banish(); }
    if ((!peace || this.demon) && !this.beasts.still) { this.arena.shots.step(dt, chest, (n, from) => this.beasts.hit(n, from, 7)); this.perils.step(dt); } this.perils.kick *= 1 - damp(8, dt); const k = this.perils.kick; this.perils.kick = 0; return k;
  }
  /** Tâm Ma chép dáng người chơi nên phải vẽ sau khi người chơi đã vào dáng. */
  mirror(dt: number) { this.demon?.show(dt, true); }
  update(dt: number, cam: THREE.Vector3) { DUSK.value = THREE.MathUtils.clamp((1 - this.world.wild.motes.sun) * 2.6, 0, 1); for (const m of this.all) { const d = m.pos.distanceTo(cam); m.show(m.ice > 0 && !m.dead ? dt * 0.02 : dt, d < (m.boss ? 420 : 230)); for (const o of m.group.children) o.castShadow = d < 80; } this.arena.shots.draw(); this.brush.update(dt, cam); }
  /** Có trùm nào đang đánh: thanh khí huyết to, nhạc trầm. */
  get boss(): Foe | null { return this.demon ?? this.all.find(m => m.boss && m.angry && !m.dead) ?? null; }
}
