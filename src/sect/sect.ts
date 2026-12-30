import * as THREE from 'three';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Sound } from '../core/audio';
import type { Effects } from '../core/fx';
import type { Beasts } from '../beast/beasts';
import { uTime } from '../core/shading';
import { outdoors } from '../world/plant';
import { swordParts } from '../world/sword';
import { outsider, save } from '../play/save';
import { LANDS, NEST, slot } from '../world/lands';
import { clamp, damp, sstep } from '../core/noise';
import { Course, Flyer, Skein, WEDGE, wrap, type Mate } from './flight';
import { BELL, CIRCUIT, HALL, OATH, PATROL, SPOT, YARD, inside } from './home';
import { poise, rider, Troop, type Rider } from './rider';
import { HeartStone } from './stone';
import { Swarm } from './swarm';
import { CELL, isleAt, isleTop, REGION, REGIONS, wildGround, wrap as lap } from '../world/wild/regions';
import { PEOPLE } from '../folk/people';
import { CATCH, DUTIES, FOUND, GOSSIP, HEART, INNER, JOIN, LETTERS, LINES, MEMBERS, NAMES, OMEN, PASSED, RANKS, RETURN, SECT, STANCES, type Duty, type Gossip, type Know, type Member, type Who } from './lore';

const V = THREE.Vector3, A = new V(), B = new V(), C = new V(), UP = new V(0, 1, 0);
type Step = string | { q: string; a: string[]; pick: (i: number) => string; /** Câu này do Vấn Tâm Thạch hỏi. */ heart?: boolean };
/** Người có tên có mặt: đứng một chỗ, hay lượn quanh chỗ ấy. */
interface Soul { r: Rider; name: string; role: string; id?: Who }
interface Talk { name: string; role: string; id: Who | 'kiem'; at: () => THREE.Vector3; steps: Step[]; i: number; shown: number; end: (() => void) | null; age: number }
/** Việc bên ngoài mà tông môn cần gọi tới. */
export interface Hooks { toast: (s: string, t?: number) => void; /** Thêm tu vi, tính theo phần của cảnh giới hiện tại; trả về lời báo. */ gain: (part: number) => string; keep: () => void; kick: (k: number) => void; near: () => THREE.Vector3 | null }
export const FILE = { join: 22, call: 130, speed: 18.5, wait: 14, /** Bay trong hàng: mỗi giây hồi bao nhiêu khí; mỗi 10 giây thêm mấy phần tu vi. */ qi: 14, gain: 0.004 };

/** Quy Nhạn Kiếm Tông: các đội ngự kiếm trên trời, người ở Lạc Nhạn Phong, chuyện nhập môn và việc tông môn. */
export class Sect {
  group = new THREE.Group(); troop = new Troop(Object.values(STANCES)); readonly all: Rider[] = []; readonly souls: Soul[] = []; swarm: Swarm; patrol: Skein; class_: Skein; near: Member | null = null; talk: Talk | null = null;
  /** Đang bay trong hàng của đội nào, ở chỗ nào. */ file: { k: Skein; m: { s: number; k: number; seed: number }; t: number } | null = null; /** Người chơi đang dẫn đội. */ leading = false; murmur: { name: string; text: string; at: THREE.Vector3; t: number } | null = null;
  private t = 0; private free = 0; private wait = 0; private filed = 0; private paid = 0; private kinds = Object.keys(STANCES); private who = {} as Record<Who, Rider>; private crew: Soul[] = []; private ring: Rider[] = []; private walkers: { r: Rider; from: THREE.Vector3; to: THREE.Vector3; t: number; T: number; rest: number; at: number; h: number }[] = [];
  private gossip: { g: Gossip; i: number } | null = null; private hush = 6; private used: number[] = []; private seat = new V(); private seatV = new V(); private bowT = 0; private rung = 0; private help: { m: Mate[]; t: number; got: boolean } | null = null; private feast = 0; private shoot = 0; private id = -7e6; private lost = { p: new V(), v: new V(), f: new Flyer(), t: 0, held: 0 }; private began = false; private relic: THREE.Group; private hop = 0;
  constructor(private world: World, private player: Player, private sound: Sound, private fx: Effects, private beasts: Beasts, private on: Hooks) {
    const kind = (n: string) => this.kinds.indexOf(n), folk = (n: string, seed: number, name: string, role: string, id?: Who) => { const r = rider(kind(n), new Flyer(), seed, id ? 1 : 0.97 + ((seed * 13) % 1) * 0.06); this.all.push(r); this.souls.push({ r, name, role, id }); if (id) this.who[id] = r; return r; };
    const mate = (r: Rider, s: number, k: number): Mate => ({ f: r.f, s, k, seed: r.seed, off: 0, to: new V(), tv: new V(), w: 2.3 }), M = MEMBERS; let n = 0; const next = () => NAMES[n++ % NAMES.length], look = (i: number) => (['nu', 'nam', 'nu2', 'nam2'] as const)[i % 4];
    // đội tuần sơn: Thanh Yến dẫn đầu, chỗ thứ hai bên cánh trái bỏ trống
    const yen = folk('yen', 0.13, M.yen.name, M.yen.role, 'yen'), left = [1, 3, 4], right = [1, 2, 3, 4]; const a: Mate[] = []; for (const k of left) a.push(mate(folk(look(k), 0.21 + k * 0.17, next(), 'Môn sinh, đội tuần sơn'), 1, k)); for (const k of right) a.push(mate(folk(look(k + 1), 0.34 + k * 0.19, next(), 'Môn sinh, đội tuần sơn'), -1, k)); this.patrol = new Skein(new Course(world, PATROL, 26, 44, 18), mate(yen, 0, 0), a);
    const b: Mate[] = [], boss = folk('nam', 0.77, next(), 'Sư huynh dạy bay'); for (const [s, k] of [[1, 1], [-1, 1], [1, 2], [-1, 2], [1, 3]]) b.push(mate(folk(look(k + (s > 0 ? 1 : 0)), 0.45 + k * 0.23 + s * 0.05, next(), 'Môn sinh lớp mới'), s, k)); this.class_ = new Skein(new Course(world, CIRCUIT, 22, 60, 10), mate(boss, 0, 0), b);
    folk('chu', 0.52, M.chu.name, M.chu.role, 'chu').trail = 0; folk('man', 0.91, M.man.name, M.man.role, 'man').trail = 0; folk('quy', 0.05, M.quy.name, M.quy.role, 'quy').trail = 0;
    for (let i = 0; i < 6; i++) this.ring.push(folk(look(i), 0.11 + i * 0.157, next(), 'Môn sinh, đang luyện kiếm trận'));
    for (let i = 0; i < 4; i++) { const r = folk(look(i + 1), 0.29 + i * 0.21, next(), 'Môn sinh'); this.walkers.push({ r, from: new V(), to: new V(), t: 1, T: 1, rest: 1 + i * 4, at: i, h: 0 }); }
    const D = new V(); this.patrol.eyes = { floor: (x, z, y) => this.land(x, z, y), free: (a, b) => { const l = D.subVectors(b, a).length(); if (l < 0.5) return 1; const h = world.raycast(a, D.divideScalar(l), l + 2.5); return h ? clamp((h.distance - 2.5) / l, 0, 1) : 1; } };
    OATH.y = world.ground.height(OATH.x, OATH.z);
    this.swarm = new Swarm(SPOT.yard.clone().setY(YARD.top + 1)); this.group.add(this.troop.group, this.swarm.mesh, (this.relic = this.oath()), this.stone.group); this.group.visible = false; this.settle();
  }
  private kit: [THREE.WebGLRenderer, THREE.Camera, THREE.Scene, THREE.WebGLRenderTarget] | null = null; private stone = new HeartStone(SPOT.stone.clone().setY(SPOT.stone.y - 0.12), NEST.yaw + 0.32); private stoned = false;
  start(r: THREE.WebGLRenderer, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget) { this.kit = [r, cam, scene, rt]; this.troop.start(r, cam, scene, rt); }
  /** Bày mọi người vào chỗ của mình; đội tuần sơn vừa rời núi, một lát nữa thì bay qua sân chùa. */
  settle() {
    const c = this.patrol.course; this.patrol.put(c.near(9, 49) - 390, FILE.speed); this.class_.put(0, 12); this.leading = false; this.home = 0; this.file = null; this.player.flock = null; this.help = null; this.troop.clear();
    this.who.chu.f.put(SPOT.chu, NEST.yaw - this.head(this.who.chu)); this.who.man.f.put(this.novice(0, A), 0); this.who.quy.f.put(SPOT.master, NEST.yaw - this.head(this.who.quy)); this.ring.forEach((r, i) => r.f.put(this.drill(i, 0, A), 0)); this.walkers.forEach((w, i) => { w.at = i; w.t = 1; w.to.copy(this.perch(i, i)); w.r.f.put(w.to, NEST.yaw); });
  }

  /** Mặt đất dưới (x, z), kể cả ở các miền xa và đảo lẻ ngoài khơi; đảo treo cao hơn `y` thì không kể. */
  private land(x: number, z: number, y: number) {
    if (Math.hypot(x, z) < 1100) return this.world.ground.height(x, z); for (const r of REGIONS) { const X = lap(x - r.x), Z = lap(z - r.z); if (Math.hypot(X, Z) < r.R * 1.25) return wildGround(r.id, X, Z, y); }
    const o = isleAt(Math.floor(x / CELL), Math.floor(z / CELL)), h = o ? isleTop(o, lap(x - o.x), lap(z - o.z)) : -28; return h < y ? h : -28;
  }

  /** Mặt người này lệch mũi kiếm bao nhiêu: đứng yên thì xoay kiếm sao cho mặt nhìn đúng hướng. */
  private head(r: Rider) { return this.troop.kinds[r.kind].s.head; }

  // ---- chỗ ở, đường đi của từng người ----
  private novice(t: number, out: THREE.Vector3) { const a = t * 0.34 + Math.sin(t * 0.5) * 0.5; return out.copy(inside(HALL, -8.5 + Math.sin(a) * 4.4, 1.35 + Math.sin(t * 0.7) * 0.55 + Math.sin(t * 2.3) * 0.10, 21 + Math.cos(a * 1.3) * 4.0)); }
  private drill(i: number, t: number, out: THREE.Vector3) { const a = t * 0.42 + (i / 6) * Math.PI * 2; return out.set(SPOT.yard.x + Math.sin(a) * 14.5, YARD.top + 5.5 + Math.sin(t * 0.6 + i * 1.05) * 1.4, SPOT.yard.z + Math.cos(a) * 14.5); }
  /** Chỗ đáp thứ `i`, mỗi người `n` đứng lệch ra một chút. */
  private perch(i: number, n: number) { const l = [SPOT.court, SPOT.yard, SPOT.books, SPOT.spring, SPOT.dorm, SPOT.bell], p = l[i % l.length], a = n * 1.9 + i, d = i % l.length === 5 ? 9 : i % l.length === 1 ? 17 : 5.5; return p.clone().add(A.set(Math.sin(a) * d, 0.85, Math.cos(a) * d)); }
  private commute(w: Sect['walkers'][0], dt: number, n: number) {
    if (w.t >= 1) { w.rest -= dt; A.copy(w.to).setY(w.to.y + Math.sin(this.t * 1.1 + n) * 0.10); w.r.f.chase(dt, A, C.set(0, 0, 0), 2.2, 14, NEST.yaw + n * 0.7); if (w.rest > 0) return; let k = w.at; while (k === w.at) k = Math.floor(Math.random() * 6); w.at = k; w.from.copy(w.to); w.to.copy(this.perch(k, n)); const l = w.from.distanceTo(w.to); w.T = 2.5 + l / 13; w.t = 0; w.h = 9 + l * 0.10;
      for (let tries = 0; tries < 5; tries++) { let ok = true; for (let q = 0; ok && q < 10; q++) { this.arc(w, q / 10, A); this.arc(w, (q + 1) / 10, B); const d = B.clone().sub(A), m = d.length(); if (this.world.raycast(A, d.divideScalar(m), m + 1.5)) ok = false; } if (ok) break; w.h += 14; } return; }
    w.t = Math.min(1, w.t + dt / w.T); this.arc(w, w.t, A); this.arc(w, Math.min(1, w.t + 0.012), B).sub(A).divideScalar(0.012 * w.T); w.r.f.chase(dt, A, B, 2.6, 26); if (w.t >= 1) w.rest = 8 + Math.random() * 18;
  }
  private arc(w: { from: THREE.Vector3; to: THREE.Vector3; h: number }, u: number, out: THREE.Vector3) { const e = u * u * u * (u * (u * 6 - 15) + 10); return out.lerpVectors(w.from, w.to, e).setY(out.y + Math.sin(Math.PI * e) * w.h * (1 - 0.25 * Math.cos(Math.PI * e) ** 2)); }

  // ---- mỗi khung hình ----
  update(dt: number, cam: THREE.Vector3, on: boolean, height: number) {
    const P = this.player; this.t += dt; if (on && !this.began) { this.began = true; this.settle(); } if (this.talk) { this.talk.age += dt; this.talk.shown = Math.min(this.line.length, this.talk.shown + dt * 46); } if (!this.began) return;
    const far = !this.leading && !this.home && Math.hypot(cam.x, cam.z) > 2600; this.group.visible = !far; if (far) { this.quit(); this.talk = this.murmur = this.near = null; return; } // đi xa quần đảo rồi thì cả môn phái nghỉ
    this.load(cam); const air = P.mode === 'sword' || P.mode === 'fly', pa = this.patrol, call = pa.lead.f.p.distanceTo(P.pos);
    if (this.leading) this.lead(dt); else if (this.home > 0) this.away(dt); else pa.tour(dt, this.file?.k === pa ? FILE.speed - 1.5 : this.talk?.id === 'yen' ? FILE.wait : on && air && call < FILE.call ? FILE.wait + 1 : FILE.speed);
    this.class_.tour(dt, this.file?.k === this.class_ ? 14 : 12.5); this.rank(dt, on && air); this.aid(dt, on); this.fight(dt, on); this.errand(dt, on);
    const t = this.t, w = this.who, hang = (r: Rider, p: THREE.Vector3, face: number, k = 1) => r.f.chase(dt, A.copy(p).setY(p.y + Math.sin(t * 1.15 + r.seed * 9) * 0.09 * k), C.set(0, 0, 0), 2.0, 9, face), to = (r: Rider, reach: number, rest: number) => { const d = A.subVectors(P.pos, r.f.p), h = Math.hypot(d.x, d.z); return on && h < reach && Math.abs(d.y) < 9 ? Math.atan2(d.x, d.z) - this.head(r) : rest - this.head(r); };
    hang(w.chu, SPOT.chu, to(w.chu, 9, NEST.yaw + 0.25)); hang(w.quy, SPOT.master, to(w.quy, 13, NEST.yaw), 1.6); const shy = on && w.man.f.p.distanceTo(P.pos) < 9; const see = shy ? to(w.man, 9, 0) : null; /* tính trước: hàm này dùng chung biến A */ if (!shy) this.hop += dt; this.novice(this.hop, A); this.novice(this.hop + 0.05, B).sub(A).multiplyScalar(shy ? 0 : 20); w.man.f.chase(dt, A, B, 2.4, 9, see);
    if (this.feast > 0) this.revel(dt); else { this.ring.forEach((r, i) => { this.drill(i, t, A); this.drill(i, t + 0.05, B).sub(A).multiplyScalar(20); r.f.chase(dt, A, B, 2.4, 20); }); this.walkers.forEach((q, i) => this.commute(q, dt, i)); }
    this.bowT = Math.max(0, this.bowT - dt); const bow = this.bowT > 0 ? Math.sin((1 - this.bowT / 2.6) * Math.PI) ** 1.5 : 0;
    for (const s of this.souls) { const r = s.r, d = r.f.p.distanceTo(P.pos), glance = !this.file || this.file.t < 4 || Math.sin(t * 0.23 + r.seed * 40) > 0.45 /* đang bay cùng hàng thì nhìn đường, lâu lâu mới liếc sang */, see = on && (s.id ? this.talk?.id === s.id || d < 16 : d < 9 && glance); poise(r, dt, t, see ? this.eye.set(P.pos.x, P.pos.y + 1.5, P.pos.z) : null, this.troop.kinds[r.kind].s, r === w.man ? (shy ? 0.45 : 1) : 0); const g = pa.lead.f === r.f || pa.mates.some(m => m.f === r.f); r.bow += ((g ? bow : 0) - r.bow) * damp(6, dt); }
    this.chatter(dt, on); this.greet(dt, on); this.swarm.update(dt, cam, this.feast > 0 ? 1 : 0); this.troop.update(dt, cam, this.all, height); { const s = this.talk?.steps[this.talk.i]; if (typeof s === 'object' && s.heart) this.stone.ask(0.8); } this.stone.update(dt, cam); this.flutter(cam);
  }
  private eye = new V();
  /** Tải từng kiểu người, mỗi lúc một kiểu: người trong đội tuần sơn trước, người ở núi thì lại gần mới tải. */
  private load(cam: THREE.Vector3) { if (this.t < 2.5 || !this.troop.idle) return; const home = cam.distanceTo(SPOT.court) < 520; if (home && !this.stoned && this.kit) { this.stoned = true; void this.stone.fetch(...this.kit); return; } for (const n of ['nu', 'yen', 'nam', ...(home ? ['chu', 'quy', 'man'] : []), 'nu2', 'nam2']) { const i = this.kinds.indexOf(n); if (!this.troop.kinds[i].asked) { void this.troop.fetch(i); return; } } }
  /** Người chơi đi đầu, cả đội bay theo sau; người chơi đứng dưới đất thì đội lượn lờ trên đầu. */
  private lead(dt: number) { const P = this.player, up = P.mode === 'sword' || P.mode === 'fly' || P.mode === 'glide' ? 0 : 9; this.lift += (up - this.lift) * damp(1.4, dt); this.patrol.lead.s = 1; this.patrol.lead.k = 2; let y = P.pos.y + this.lift; if (up) { const h = this.world.raycast(A.copy(P.pos).setY(P.pos.y + 45), B.set(0, -1, 0), 45); if (h) y = Math.max(y, h.point.y + 5); } this.top = this.top === null || !up ? y : this.top + (y - this.top) * damp(2, dt); /* người chơi ở dưới mái nhà thì cả đội đợi trên mái */ this.patrol.follow(dt, A.copy(P.pos).setY(this.top), P.vel, P.yaw, true); }
  private top: number | null = null;
  private lift = 0;

  // ---- bay trong hàng ----
  /** Chỗ dành cho người chơi: khách thì cuối cánh phải, người trong tông môn thì chỗ trống thứ hai bên cánh trái. */
  private place(k: Skein) { return k === this.patrol ? (save.sect.rank ? { s: 1, k: 2, seed: 0.5 } : { s: -1, k: 5, seed: 0.5 }) : { s: -1, k: 3, seed: 0.5 }; }
  private rank(dt: number, air: boolean) {
    const P = this.player; this.free = Math.max(0, this.free - dt); if (this.leading || !air || this.help?.got) { this.quit(); return; }
    if (this.talk?.id === 'yen' && !this.file) { const l = this.patrol.lead.f; this.patrol.wake.slot(0.9, 3.3, 0.35, this.seat); P.flock = { p: this.seat, v: l.v, yaw: l.yaw, turn: 0 }; return; }
    if (this.file && !P.flock) { this.quit(); this.free = 6; return; } // người chơi vừa nhấn phím lái: để yên một lúc, bay ra xa rồi quay lại thì lại đón
    if (this.free > 0.3 && this.patrol.lead.f.p.distanceTo(P.pos) > 50 && this.class_.lead.f.p.distanceTo(P.pos) > 50) this.free = 0.3;
    if (!this.file) { let hit: Skein | null = null; if (!this.free && !P.steering && P.vel.lengthSq() > 64 /* đứng yên ngắm cảnh thì đội bay ngang qua không lôi đi */) for (const k of [this.patrol, this.class_]) if (k.lead.f.p.distanceTo(P.pos) < 90) { k.slot(this.place(k), A, 0, dt, B); const v = C.subVectors(P.vel, B), w = v.length(), a = Math.hypot(P.vel.x, P.vel.z), b = Math.hypot(B.x, B.z), same = (P.vel.x * B.x + P.vel.z * B.z) / Math.max(a * b, 1e-3); if (w > (same > 0.85 ? 80 : same > 0.6 ? 46 : 24)) continue; A.sub(P.pos); /* người chơi thường lao tới nhanh hơn cả đội: nhìn trước hơn nửa giây, sắp lướt qua gần chỗ của mình thì đón luôn, vừa tầm hãm lại */ if (A.addScaledVector(v, -clamp(A.dot(v) / Math.max(w * w, 1), 0, 0.6)).length() < FILE.join) hit = k; } this.wait = hit ? this.wait + dt : 0; if (!hit || this.wait < 0.2) return; this.file = { k: hit, m: this.place(hit), t: 0 }; this.wait = 0; this.sound.event('file'); this.fx.ring(P.pos.clone().setY(P.pos.y + 0.6), 2.4); if (this.filed++ < 2) this.on.toast('Đã vào hàng: thả tay ra vẫn bay cùng đội. Nhấn phím lái để rời hàng', 4.5); if (hit === this.patrol && save.sect.rank) this.speak(JOIN[(this.filed - 1) % JOIN.length], MEMBERS.yen.name, this.who.yen); }
    const F = this.file!, y0 = P.flock?.yaw; F.t += dt; F.k.slot(F.m, this.seat, 0, dt, this.seatV); const y = Math.atan2(this.seatV.x, this.seatV.z); P.flock = { p: this.seat, v: this.seatV, yaw: y, turn: y0 === undefined ? 0 : clamp(wrap(y - y0) / Math.max(dt, 1e-3), -1, 1), ease: Math.min(1, 0.28 + F.t * 1.6) };
    P.qi = Math.min(100, P.qi + FILE.qi * dt); if ((this.paid += dt) > 10) { this.paid = 0; this.on.gain(FILE.gain); } if (F.k === this.patrol) this.count('tuan', dt);
  }
  quit() { if (this.file || this.player.flock) { this.file = null; this.player.flock = null; } }

  // ---- một người rơi, hai người xuống ----
  /** Người chơi vừa cạn khí mà rơi khỏi kiếm. */
  fall() {
    const P = this.player; if (this.help || !this.group.visible) return; const under = this.world.raycast(A.copy(P.pos), B.set(0, -1, 0), 16); if (under || P.pos.y < 16) return; const l = [...this.patrol.mates, ...this.class_.mates].filter(m => m.off <= 0 && m.f.p.distanceTo(P.pos) < 150).sort((a, b) => a.f.p.distanceToSquared(P.pos) - b.f.p.distanceToSquared(P.pos)).slice(0, 2); if (l.length < 2) return; this.help = { m: l, t: 0, got: false }; this.gossip = null; this.hush = 9;
  }
  private aid(dt: number, on: boolean) {
    const H = this.help, P = this.player; if (!H) return; H.t += dt; if (!on || H.t > 9 || (!H.got && (P.mode === 'ground' || P.mode === 'wall'))) { for (const m of H.m) m.off = 0; this.help = null; return; }
    const r = B.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw)); H.m.forEach((m, i) => { const s = i ? -1 : 1; m.off = 0.5; m.w = H.got ? (H.t < 5.6 ? 4.6 : 2.8) : 5.5; m.to.copy(P.pos).addScaledVector(r, s * 1.75).setY(P.pos.y + (H.got ? 0.15 : -0.4)); m.tv.copy(P.vel); });
    if (!H.got && ((H.t > 0.8 && H.m[0].f.p.distanceTo(P.pos) < 7) || H.t > 2.4)) { H.got = true; H.t = 4.6; P.buoy(45); this.sound.event('mount'); this.fx.burst.flash(P.pos.clone().setY(P.pos.y + 0.8), 4, [0.6, 1.1, 1.5], 0.35); const s = this.souls.find(q => q.r.f === H.m[0].f)!; this.speak(CATCH[Math.floor(Math.random() * CATCH.length)], s.name, s.r); this.on.toast('Hai môn sinh Quy Nhạn đỡ lấy bạn', 3); }
  }

  // ---- giúp đánh yêu thú, ma tu ----
  private shots = 0;
  private fight(dt: number, on: boolean) {
    const f = on && save.sect.rank > 1 ? this.beasts.focus : null, l = [this.patrol, this.class_].find(k => k.lead.f.p.distanceTo(this.player.pos) < 230); this.shoot -= dt; if (!f || !l || this.help) return; const all = [l.lead, ...l.mates], c = f.heart;
    all.forEach((m, i) => { const a = this.t * 0.55 + (i / all.length) * Math.PI * 2, r = 23 + (i % 3) * 3; m.off = 0.4; m.w = 1.7; const p = m.to; p.set(c.x + Math.sin(a) * r, Math.max(c.y + 9 + (i % 3) * 2.5, this.land(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, c.y + 40) + 7), c.z + Math.cos(a) * r); m.tv.set(Math.cos(a) * r * 0.55, 0, -Math.sin(a) * r * 0.55); });
    if (this.shoot < 0) { this.shoot = 0.5; const real = this.shots++ % 3 === 0 /* ba thanh thì một thanh có sát thương: đồng môn đánh đỡ, không đánh thay */, m = all[Math.floor(Math.random() * all.length)], from = m.f.p.clone().setY(m.f.p.y + 1.3); if (from.distanceTo(c) > 70) return; const id = this.id--; this.swarm.fire(from, new V(Math.random() - 0.5, 1.2, Math.random() - 0.5).multiplyScalar(9).add(m.f.v), () => (f.dead ? null : f.heart), (p, d) => (real ? !!this.beasts.touch(id, p, 0.8, 1, d) : p.distanceTo(f.heart) < 1.5)); this.sound.whoosh(0.12 * clamp(1 - from.distanceTo(this.player.pos) / 80, 0, 1)); }
  }

  // ---- hội tông môn ----
  /** Trả kiếm xong: chuông đánh chín hồi, mọi người bay thành vòng quanh chính điện. */
  private revel(dt: number) {
    this.feast -= dt; const c = SPOT.court, list = [...this.ring, ...this.walkers.map(w => w.r), ...[this.patrol, this.class_].flatMap(k => [k.lead, ...k.mates]).map(m => this.all.find(r => r.f === m.f)!)], n = list.length;
    list.forEach((r, i) => { const k = i % 2, a = this.t * (k ? -0.24 : 0.30) + (i / n) * Math.PI * 2, R = 30 + k * 9, y = c.y + 15 + k * 7 + Math.sin(this.t * 0.7 + i) * 1.6; A.set(c.x + Math.sin(a) * R, y, c.z + Math.cos(a) * R); B.set(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(R * (k ? -0.24 : 0.30)); const m = [...this.patrol.mates, ...this.class_.mates, this.patrol.lead, this.class_.lead].find(q => q.f === r.f); if (m) { m.off = 0.4; m.w = 1.5; m.to.copy(A); m.tv.copy(B); } else r.f.chase(dt, A, B, 1.5, 40); });
    if ((this.rung -= dt) < 0 && this.feast > 8) { this.rung = 4.2; this.toll(1); } if (Math.random() < dt * 5) this.fx.burst.petals(A.set(c.x + (Math.random() - 0.5) * 50, c.y + 22 + Math.random() * 8, c.z + (Math.random() - 0.5) * 50), 10, [1.5, 0.7, 0.8], 5, 0.22);
    if (this.feast <= 0) for (const w of this.walkers) { w.t = 1; w.rest = 1 + Math.random() * 5; }
  }
  private toll(v: number) { const d = this.player.pos.distanceTo(SPOT.bell); this.sound.toll(v * clamp(1 - d / 620, 0, 1) ** 1.5); }

  // ---- lời qua tiếng lại ----
  private speak(text: string, name: string, r: Rider) { this.murmur = { name, text, at: r.f.p, t: 1.7 + text.length * 0.055 }; }
  private chatter(dt: number, on: boolean) {
    if (this.murmur && (this.murmur.t -= dt) <= 0) this.murmur = null; const pa = this.patrol, P = this.player, mis = slot(1, 2), L = pa.lead.f.p, close = [pa.lead, ...pa.mates].reduce((d, m) => Math.min(d, m.f.p.distanceTo(P.pos)), 1e9);
    const at = Math.hypot(L.x - 9, L.z - 49) < 150 ? 'chua' : Math.hypot(L.x - mis.x, L.z - mis.z) < 95 ? 'khuyet' : Math.hypot(L.x - LANDS.kiem.x, L.z - LANDS.kiem.z) < 330 ? 'kiem' : Math.hypot(L.x - LANDS.thuoc.x, L.z - LANDS.thuoc.z) < 250 ? 'thuoc' : '';
    if (at === 'khuyet' && this.was !== 'khuyet' && !this.leading) { this.bowT = 2.6; this.toll(0.8); this.hush = Math.min(this.hush, 0.2); } this.was = at; this.hush -= dt; if (this.talk || !on || close > 46 || this.feast > 0) { this.gossip = null; return; }
    if (this.gossip) { if (this.murmur) return; const { g, i } = this.gossip; if (i >= g.l.length) { this.gossip = null; this.hush = 9 + Math.random() * 9; return; } const [w, s] = g.l[i], m = w ? pa.mates[(w - 1) % pa.mates.length] : pa.lead, o = this.souls.find(q => q.r.f === m.f)!; this.speak(s, o.name, o.r); this.gossip.i++; this.sound.word(w ? 'mon' : 'yen'); return; }
    if (this.hush > 0 || this.murmur) return; const R = save.sect.rank, fit = (g: Gossip) => (g.at ?? '') === at && R >= (g.min ?? 0) && R <= (g.max ?? 9), l = GOSSIP.map((g, i) => ({ g, i })), can = l.filter(q => fit(q.g) && !this.used.includes(q.i)), pool = can.length ? can : l.filter(q => !q.g.at && fit(q.g) && !this.used.includes(q.i)); if (!pool.length) { this.used.length = 0; return; } const q = pool[Math.floor(Math.random() * pool.length)]; this.used.push(q.i); if (this.used.length > 11) this.used.shift(); this.gossip = { g: q.g, i: 0 };
  }
  private was = '';

  // ---- trò chuyện ----
  private greet(_: number, on: boolean) {
    const P = this.player; this.near = null; if (!on) { this.talk = null; return; } let best = 1e9; for (const m of Object.values(MEMBERS)) { const p = this.who[m.id].f.p, d = p.distanceTo(P.pos), own = m.id === 'yen' && (this.file?.k === this.patrol || this.leading), ok = m.id === 'yen' ? own || ((P.mode === 'sword' || P.mode === 'fly') && d < m.reach) : d < m.reach; if (ok && d < best) { best = d; this.near = m; } }
    if (!this.near && save.sect.sword === 1 && P.pos.distanceTo(OATH) < 4.5) this.near = { id: 'kiem' as Who, name: 'thanh kiếm buộc dải lụa', role: '', reach: 4.5 };
    const T = this.talk; if (!T) return; const d = T.at().distanceTo(P.pos); if (T.id !== 'yen' ? d > 13 : d > 60) this.talk = null; if (T.id === 'yen' && !this.file && !P.flock && T.age > 0.5 && d > MEMBERS.yen.reach + 4) this.talk = null;
  }
  get line() { const s = this.talk?.steps[this.talk.i]; return !s ? '' : typeof s === 'string' ? s : s.q; }
  get text() { return this.line.slice(0, Math.ceil(this.talk?.shown ?? 0)); }
  get last() { const T = this.talk; return !!T && T.i >= T.steps.length - 1 && typeof T.steps[T.i] === 'string'; }
  /** Các câu đáp để chọn, khi người kia đã hỏi xong. */
  get choices() { const T = this.talk, s = T?.steps[T.i]; return s && typeof s !== 'string' && T!.shown >= s.q.length ? s.a : null; }
  say() { return this.talk || !this.near ? '' : (this.near.id as string) === 'kiem' ? 'G Rút thanh kiếm buộc dải lụa' : `G Trò chuyện với ${this.near.name}`; }
  leave() { this.talk = null; }
  private go() { const T = this.talk!; T.i++; T.shown = 0; if (T.i >= T.steps.length) { this.talk = null; T.end?.(); return; } this.sound.word(T.id); }
  /** Nhấn G: bắt chuyện, nghe tiếp, hoặc từ biệt. */
  press(k: Pick<Know, 'realm' | 'title' | 'ripe' | 'slain'>) { const T = this.talk; if (!T) { if (this.near) this.open(this.near, k); return; } if (T.shown < this.line.length) { T.shown = this.line.length; return; } if (this.choices) return; this.go(); }
  choose(i: number) { const T = this.talk, s = T?.steps[T.i]; if (!T || !s || typeof s === 'string' || !this.choices || i >= s.a.length) return; const r = s.pick(i); if (r) T.steps.splice(T.i + 1, 0, r); this.go(); }
  private open(m: Member, c: Pick<Know, 'realm' | 'title' | 'ripe' | 'slain'>) {
    const q = save.sect, id = m.id, n = q.met[id] ?? 0, r = this.who[id], k: Know = { ...c, rank: q.rank, met: n, ask: q.ask, sword: q.sword, file: !!this.file }; let steps: Step[] = [], end: Talk['end'] = null; const at = () => (r ? r.f.p : OATH);
    if ((id as string) === 'kiem') { this.talk = { name: 'Kiếm của Cố Vân Quy', role: '', id: 'kiem', at, steps: [...FOUND], i: 0, shown: 0, age: 0, end: () => { q.sword = 2; this.fx.burst.flash(OATH.clone().setY(OATH.y + 1), 7, [1.6, 0.7, 0.6], 0.5); this.fx.burst.pillar(OATH.clone(), 40, 6, [0.7, 1.0, 1.5], 1.6); this.sound.ascend(true); this.on.kick(0.6); this.on.toast('Mang kiếm về cho Vọng Quy chân nhân ở Lạc Nhạn Phong', 5); this.on.keep(); } }; this.sound.word('kiem'); return; }
    q.met[id] = n + 1; const say = LINES[id](k, n);
    if (id === 'yen') {
      const ready = q.rank === 2 && q.done >= 3 && !q.sword && c.realm > 1; let end2: Talk['end'] = null; if (ready) { steps = [...OMEN]; end2 = () => { q.sword = 1; this.on.toast('Tìm thanh kiếm buộc dải lụa đỏ ở Vạn Kiếm Phong', 5); this.on.keep(); }; }
      else if (q.rank > 2) steps = [...say, this.leading ? { q: 'Cho đội về tuần tiếp chứ?', a: ['Về đi, hôm nay đủ rồi', 'Bay thêm lát nữa'], pick: i => { if (!i) this.disband(); return i ? 'Được. Đệ đi trước đi.' : 'Vậy bọn ta về trước. Đệ nhớ về ăn cơm.'; } } : { q: 'Dẫn đội đi một vòng chứ?', a: ['Đi thôi', 'Để hôm khác'], pick: i => { if (!i) end2 = () => { this.leading = true; this.file = null; this.player.flock = null; this.sound.event('file'); this.on.toast('Cả đội bay sau lưng bạn. Nhấn [G] để cho đội về', 4.5); }; return i ? 'Lúc nào cũng được.' : 'Nghe rõ chưa? Theo sư đệ, giữ hàng!'; } }]; else steps = say; end = () => end2?.();
    } else if (id === 'chu') [steps, end] = this.steward(k, say); else if (id === 'quy') {
      if (q.sword === 2) { steps = RETURN(q.ask[2] ?? 0); end = () => { q.rank = 3; q.sword = 3; q.done = 0; q.duty = ''; q.met = {}; this.feast = 52; this.rung = 0; const s = this.on.gain(0.25); this.sound.ascend(true); this.on.toast(`Trở thành ${RANKS[3]} của ${SECT}${s ? `, ${s}` : ''}`, 6); this.on.keep(); }; }
      else if (q.rank === 1 && q.done >= 3 && c.realm > 0) { steps = [...INNER]; end = () => { q.rank = 2; q.done = 0; q.duty = ''; q.met = {}; const s = this.on.gain(0.12); this.sound.ascend(true); this.fx.ring(this.player.pos.clone().setY(this.player.pos.y + 0.3), 5, undefined, true); this.on.toast(`Trở thành ${RANKS[2]}${s ? `, ${s}` : ''}`, 5); this.on.keep(); }; } else steps = say;
    } else steps = q.duty === 'kiem' && !this.done ? ['Nó tự chạy đấy! Ta chỉ hắt hơi một cái thôi!', 'Đệ bay cạnh nó một lúc giúp ta nhé. Nó… nó sợ người lạ, à không, nó sợ ta.'] : say;
    this.talk = { name: m.name, role: m.role, id, at, steps, i: 0, shown: 0, end, age: 0 }; this.sound.word(id);
  }
  private disband() { this.leading = false; const c = this.patrol, l = c.lead, p = l.f.p; l.s = l.k = 0; c.s = c.course.near(p.x, p.z); c.v = 12; this.free = 4; this.home = c.course.at(c.s, A).distanceTo(p) > 260 ? 9 : 0; }
  /** Cho đội về khi đang ở xa quần đảo: cả hàng vút lên hướng nhà, khuất hẳn rồi mới hiện lại trên đường tuần. */
  private home = 0;
  private away(dt: number) { const c = this.patrol, l = c.lead.f; this.home -= dt; A.set(-l.p.x, 0, -l.p.z).normalize().multiplyScalar(34 + (9 - this.home) * 9).setY(9); this.seatV.copy(A); B.copy(l.p).addScaledVector(A, 0.5); l.chase(dt, B, A, 1.6, 30); c.follow(dt, l.p, l.v, null); if (this.home <= 0 || l.p.distanceTo(this.player.pos) > 520) { this.home = 0; c.put(c.course.near(l.p.x, l.p.z), FILE.speed); this.troop.clear(); } }
  /** Thế giới quấn vòng, người chơi vừa được dời đi `d`: đội đang theo sau thì dời cùng. */
  carry(d: THREE.Vector3) { if (!this.leading && !this.home) return; const c = this.patrol; c.carry(d); this.troop.carry(d, this.all, new Set([c.lead, ...c.mates].map(m => m.f))); }

  // ---- nhập môn và việc tông môn ----
  /** Lời của Hành Chu: Vấn Tâm cho người mới, giao việc và nhận việc cho người trong tông môn. */
  private steward(k: Know, say: string[]): [Step[], Talk['end']] {
    const q = save.sect, D = this.duty; if (!q.rank) {
      const heart: Step[] = HEART.map((h, j) => ({ heart: true, q: h.q, a: h.a.map(x => x[0]), pick: (i: number) => { q.ask[j] = i; this.sound.chime(j); this.stone.ask(3.5); this.fx.burst.rune(SPOT.stone.clone().add(B.set(0, 2.4, 0)), C.subVectors(this.player.pos, SPOT.stone).setY(0).normalize(), 3.2 + j, [0.5, 1.0, 1.4], 1.6, 0.6); return h.a[i][1]; } })), T: Step[] = [...say]; let joined = false;
      T.push({ q: 'Đạo hữu có muốn nhập môn không?', a: ['Muốn', 'Để ta ngắm cảnh đã'], pick: i => { if (i) return 'Cứ thong thả. Trên này gió mát, ngồi bao lâu cũng được.'; joined = true; T.push(...heart, ...PASSED); return 'Tốt! Trước hết phải qua Vấn Tâm. Chỉ ba câu thôi, nhưng đừng nói dối, hòn đá kia biết đấy.'; } });
      return [T, () => { if (!joined) return; q.rank = 1; q.done = 0; q.met = {}; const f = SPOT.stone.clone(); this.fx.burst.pillar(f, 60, 7, [0.5, 1.0, 1.5], 2); this.fx.burst.flash(f.clone().setY(f.y + 2.5), 8, [0.6, 1.1, 1.5], 0.5); this.fx.ring(this.player.pos.clone().setY(this.player.pos.y + 0.2), 4); this.sound.ascend(true); this.toll(1); const s = this.on.gain(0.08); this.on.toast(`Nhập môn ${SECT}${s ? `, ${s}` : ''}`, 5); this.on.keep(); }];
    }
    const s: Step[] = []; let paid = false; if (D && this.done) { s.push(D.well); paid = true; } else if (D) return [[D.wait, ...say], null];
    const done = q.done + +paid; let next: { d: Duty; data: number } | null = null, take = false;
    if (q.rank === 1 && done >= 3) s.push(k.realm > 0 ? 'Đủ ba việc rồi. Sư phụ gọi sư đệ lên trước điện đấy, mau đi đi.' : 'Đủ ba việc rồi. Có điều muốn vào nội môn thì phải Trúc Cơ đã. Bên Nhạn Tuyền có linh mạch, cứ ngồi đó mà tu.');
    else if (q.rank === 2 && done >= 3 && !q.sword) s.push(k.realm > 1 ? 'À, sư tỷ đang tìm sư đệ. Trông tỷ ấy lạ lắm, cả đêm không ngủ.' : 'Sư đệ làm được việc thế này, chừng nào kết đan xong thì sư tỷ có chuyện muốn nhờ.');
    else if (q.sword !== 1) { next = this.pick(done); const day = next.d.day || LETTERS[next.data][0]; s.push({ q: day, a: ['Để đệ lo', 'Lúc khác nhé'], pick: i => { take = !i; return i ? say[0] ?? 'Ừ, việc còn đó, có chạy đi đâu đâu.' : 'Đi cẩn thận. Xong thì về đây báo một tiếng.'; } }); } else s.push(...say);
    return [s, () => { if (paid) { q.done++; q.duty = ''; const g = this.on.gain(0.06); this.sound.ascend(false); this.on.toast(`Xong việc ${D!.name.toLowerCase()}${g ? `, ${g}` : ''}`, 3); } if (take && next) { q.duty = next.d.id; q.data = next.data; q.got = 0; this.lost.held = 0; if (next.d.id === 'kiem') this.lost.f.put(this.stray(this.t, A), 0, 10); this.on.toast(`Nhận việc: ${next.d.name.toLowerCase()}`, 3); } this.on.keep(); }];
  }
  private pick(done: number) { const o = [['tuan', 'kiem', 'thu'], ['yeu', 'thao', 'thu'], ['tuan', 'ma', 'thu', 'yeu', 'thao', 'kiem']][Math.min(2, save.sect.rank - 1)], id = o[done % o.length]; let data = Math.floor(Math.random() * 4); if (id === 'thu' && data === save.sect.data) data = (data + 1) % 4; return { d: DUTIES.find(d => d.id === id)!, data }; }
  get duty() { return DUTIES.find(d => d.id === save.sect.duty) ?? null; }
  get done() { const d = this.duty; return !!d && save.sect.got >= d.need; }
  /** Vừa làm được thêm `n` phần của việc `id`. */
  count(id: string, n = 1) { const d = this.duty; if (!d || d.id !== id || this.done) return; save.sect.got += n; if (this.done) { this.on.toast(`Đã xong: ${d.name.toLowerCase()}. Về báo với Tống Hành Chu`, 4); this.sound.chime(3); this.on.keep(); } else if (n >= 1) this.on.toast(`${d.name} ${Math.floor(save.sect.got)}/${d.need}`, 1.8); }
  /** Thư đang mang tới cho đạo hữu thứ `i`: trả về câu người nhận nói. */
  letter(i: number) { if (save.sect.duty !== 'thu' || this.done || save.sect.data !== i) return ''; this.count('thu'); return LETTERS[i][1]; }
  /** Dòng việc đang làm, hiện dưới tu vi. */
  get note() { const q = save.sect, d = this.duty; if (q.sword === 1) return 'Tìm kiếm của đại sư huynh ở Vạn Kiếm Phong'; if (q.sword === 2) return 'Mang kiếm về Lạc Nhạn Phong'; if (!d) return ''; return this.done ? `${d.name}: đã xong, về báo Hành Chu` : d.need > 1 ? `${d.name} ${Math.floor(q.got)}/${d.need}${d.id === 'tuan' ? ' giây' : ''}` : d.id === 'thu' ? `${d.name} cho ${PEOPLE[q.data]?.name ?? 'đạo hữu'}` : d.name; }
  /** Người của tông môn trên bản đồ: đội tuần sơn đang bay tới đâu, ai giữ sơn môn, việc đang làm ở đâu. */
  marks(goal: { p: THREE.Vector3; name: string } | null) { if (!this.began) return []; const p = this.patrol.lead.f.p, l: { name: string; x: number; z: number; goal?: boolean }[] = [{ name: 'Đội tuần sơn', x: p.x, z: p.z }, { name: MEMBERS.chu.name, x: SPOT.chu.x, z: SPOT.chu.z }]; if (goal) { const q = l.find(o => o.name === goal.name); if (q) q.goal = true; else l.push({ name: goal.name === REGION.huyet.name ? this.duty?.name ?? goal.name : goal.name /* tên miền đã có sẵn trên bản đồ */, x: goal.p.x, z: goal.p.z, goal: true }); } return l; }
  /** Chỗ cần tới cho việc đang làm. */
  goal(folk: (i: number) => { p: THREE.Vector3; name: string }): { p: THREE.Vector3; name: string } | null {
    const q = save.sect, d = this.duty, to = (w: Who) => ({ p: this.who[w].f.p, name: MEMBERS[w].name }); if (this.talk) return null; if (q.sword === 1) return this.player.pos.distanceTo(LANDS_KIEM) < 260 ? { p: OATH, name: 'Nhạn lệnh rung lên' } : { p: LANDS_KIEM, name: LANDS.kiem.name }; if (q.sword === 2) return to('quy'); if (d && this.done) return to('chu');
    if (d) { if (d.id === 'tuan') return this.file ? null : { p: this.patrol.lead.f.p, name: 'Đội tuần sơn' }; if (d.id === 'kiem') return { p: this.lost.f.p, name: 'Kiếm sổng' }; if (d.id === 'thu') return folk(q.data); if (d.id === 'yeu') { const p = this.on.near(); return p ? { p, name: 'Yêu thú' } : null; } if (d.id === 'ma') { const r = REGION.huyet, P = this.player.pos, x = lap(r.x - P.x), z = lap(r.z - P.z); return Math.hypot(x, z) < r.R ? null : { p: this.far.set(P.x + x, 60, P.z + z), name: r.name }; } return null; }
    if (q.rank === 1 && q.done >= 3 && save.realm > 0) return to('quy'); if (q.rank === 2 && q.done >= 3 && !q.sword && save.realm > 1) return to('yen'); return null;
  }
  private far = new V();
  /** Thanh kiếm sổng của Tiểu Mãn: chạy loạn quanh núi, bay kèm nó một lúc thì nó chịu theo về. */
  private stray(t: number, out: THREE.Vector3) { const a = t * 0.155 + Math.sin(t * 0.23) * 0.5, r = 112 + Math.sin(t * 0.31) * 16; return out.set(NEST.x + Math.sin(a) * r, HALL.top + 38 + Math.sin(t * 0.43) * 11 + Math.sin(t * 1.7) * 1.2, NEST.z + Math.cos(a) * r); }
  private errand(dt: number, on: boolean) {
    const L = this.lost, q = save.sect, live = q.duty === 'kiem' && !this.done; this.stray_.hide = !(live || L.held > 0); if (this.stray_.hide) return; if (!live) { L.held -= dt; L.f.chase(dt, A.copy(this.who.man.f.p).setY(this.who.man.f.p.y + 1.6), C.set(0, 0, 0), 1.6, 40); return; }
    this.stray(this.t, A); this.stray(this.t + 0.05, B).sub(A).multiplyScalar(20); L.f.chase(dt, A, B, 2.2, 40); const d = L.f.p.distanceTo(this.player.pos); if (on && d < 8) { L.t += dt; if (Math.random() < dt * 26) this.fx.mote(L.f.p.clone(), new V().subVectors(this.player.pos, L.f.p).multiplyScalar(0.9).add(this.player.vel), 0.09, 0.8, [0.6, 1.1, 1.6]); if (L.t > 2.6) { L.t = 0; L.held = 9; this.count('kiem'); this.fx.burst.flash(L.f.p.clone(), 3.5, [0.6, 1.1, 1.6], 0.4); } } else L.t = Math.max(0, L.t - dt * 0.5);
  }
  private stray_ = (() => { const r = rider(-1, this.lost.f, 0.4, 0.8); r.hide = true; this.all.push(r); return r; })();
  /** Thanh kiếm của đại sư huynh, chuôi buộc một dải lụa đỏ đã bạc màu. */
  private oath() {
    const g = new THREE.Group(), p = swordParts(1.35, 0.062, 0.013, 0.055), std = (c: number, r: number, m: number) => outdoors(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, envMapIntensity: 1.1 })), gold = std(0x8f7a4e, 0.42, 0.9), s = new THREE.Group(); for (const [q, m] of [[p.blade, std(0x9fb4c2, 0.34, 0.9)], [p.guard, gold], [p.grip, std(0x26324a, 0.8, 0)], [p.pommel, gold]] as const) { const o = new THREE.Mesh(q, m); o.castShadow = o.receiveShadow = true; s.add(o); }
    s.position.set(0, 0.92, 0); s.rotation.set(0.10, 0.7, 0.13); // hai dải lụa buộc dưới đốc kiếm, bạc màu, lay theo gió
    const silk = outdoors(new THREE.MeshStandardMaterial({ color: 0x9c3a34, roughness: 0.75, side: THREE.DoubleSide })), old = silk.onBeforeCompile; silk.onBeforeCompile = (q: any, r: any) => { old.call(silk, q, r); q.uniforms.uTime = uTime; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', 'float u = uv.x, t = uTime * 2.1 + position.z * 9.0; vec3 transformed = vec3(u * 0.86, position.y - u * u * 0.34 + sin(t - u * 5.0) * 0.07 * u, position.z + sin(t * 0.83 - u * 6.5) * 0.15 * u);'); }; silk.customProgramCacheKey = () => 'lua-cu';
    for (const [z, y] of [[-0.01, 0.16], [0.02, 0.11]]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.055, 18, 1).translate(0.5, y, z), silk); o.castShadow = true; o.rotation.y = -0.6 + z * 14; s.add(o); } g.add(s); g.position.copy(OATH); g.rotation.y = 0.4; return g;
  }
  private flutter(cam: THREE.Vector3) { const g = this.relic; g.visible = save.sect.sword < 2 && cam.distanceTo(OATH) < 160; if (g.visible && save.sect.sword === 1 && Math.random() < 0.12) this.fx.mote(OATH.clone().add(A.set(Math.random() - 0.5, 0.3 + Math.random(), Math.random() - 0.5)), new V(0, 0.8, 0), 0.07, 1.4, [1.5, 0.5, 0.42]); }

  /** Người ở gần nhất trong khoảng nhìn rõ, để ghi tên trên đầu. */
  label(cam: THREE.Vector3): { at: THREE.Vector3; up: number; name: string; role: string } | null { let b: Soul | null = null, d = 24; for (const s of this.souls) { const q = cam.distanceTo(s.r.f.p); if (q < d && q > 1.5 && !(this.talk && s.id === this.talk.id) && this.troop.kinds[s.r.kind].ready) { d = q; b = s; } } return b ? { at: b.r.f.p, up: b.id === 'quy' ? 1.6 : 2.05, name: b.name, role: b.role } : null; }
  get rankName() { return save.sect.rank ? `${SECT}, ${RANKS[save.sect.rank].toLowerCase()}` : ''; }
  reset() { save.sect = outsider(); this.talk = null; this.leading = false; this.feast = 0; this.began = false; this.quit(); }
}
const LANDS_KIEM = new V(LANDS.kiem.x, 60, LANDS.kiem.z);
void UP; void WEDGE; void BELL; void sstep;
