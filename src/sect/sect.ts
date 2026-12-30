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
import { bye, talk } from '../life/acts';
import { pick, some, type Being } from '../life/being';
import type { Life } from '../life/life';
import type { RideName } from '../life/ride';
import type { Folk } from '../folk/folk';
import { gather, keeper, rest, Stroller, Yard } from './daily';
import { Guests } from './guest';
import { poise, rider, Troop, type Rider } from './rider';
import { HeartStone } from './stone';
import { Swarm } from './swarm';
import { CELL, isleAt, isleTop, REGION, REGIONS, wildGround, wrap as lap } from '../world/wild/regions';
import { PEOPLE } from '../folk/people';
import { RIVALS } from '../life/rivals';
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
  group = new THREE.Group(); troop = new Troop(STANCES); readonly all: Rider[] = []; readonly souls: Soul[] = []; swarm: Swarm; patrol: Skein; class_: Skein; near: Member | null = null; talk: Talk | null = null;
  /** Đang bay trong hàng của đội nào, ở chỗ nào. */ file: { k: Skein; m: { s: number; k: number; seed: number }; t: number } | null = null; /** Người chơi đang dẫn đội. */ leading = false; murmur: { name: string; text: string; at: THREE.Vector3; t: number } | null = null;
  private t = 0; private free = 0; private wait = 0; private filed = 0; private paid = 0; private who = {} as Record<Who, Rider>; private yard: Yard; private walkers: Stroller[] = []; private guests: Guests; private early: Rider[]; private post = new V(); private chatting: Being | null = null; private meetT = 3; private restT = 40; private rising = new Set<Being>();
  private gossip: { g: Gossip; i: number } | null = null; private hush = 6; private used: number[] = []; private seat = new V(); private seatV = new V(); private rung = 0; private help: { m: Mate[]; t: number; got: boolean } | null = null; private feast = 0; private shoot = 0; private id = -7e6; private lost = { p: new V(), v: new V(), f: new Flyer(), t: 0, held: 0 }; private began = false; private relic: THREE.Group; private hop = 0;
  constructor(private world: World, private player: Player, private sound: Sound, private fx: Effects, private beasts: Beasts, private life: Life, friends: Folk, private on: Hooks) {
    for (const o of friends.all) this.all.push(rider(-1, o.b.f, o.b.seed, o.b.grow, o.b)); this.early = [...this.all]; // kiếm của các đạo hữu ngoài tông môn cũng vẽ chung ở đây
    const folk = (n: 'nu' | 'nam' | Who, seed: number, name: string, role: string, id?: Who) => { const f = new Flyer(), k = id ? 1 : 0.97 + ((seed * 13) % 1) * 0.06, r = n === 'quy' ? rider(0, f, seed, k) : rider(-1, f, seed, k, life.add(n, seed, k, f)); this.all.push(r); this.souls.push({ r, name, role, id }); if (id) this.who[id] = r; return r; };
    const mate = (r: Rider, s: number, k: number): Mate => ({ f: r.f, s, k, seed: r.seed, off: 0, to: new V(), tv: new V(), w: 2.3 }), M = MEMBERS; let n = 0; const next = () => NAMES[n++ % NAMES.length], look = (i: number) => (i % 2 ? 'nam' : 'nu');
    // đội tuần sơn: Thanh Yến dẫn đầu, chỗ thứ hai bên cánh trái bỏ trống
    const yen = folk('yen', 0.13, M.yen.name, M.yen.role, 'yen'), left = [1, 3, 4], right = [1, 2, 3, 4]; const a: Mate[] = []; for (const k of left) a.push(mate(folk(look(k), 0.21 + k * 0.17, next(), 'Môn sinh, đội tuần sơn'), 1, k)); for (const k of right) a.push(mate(folk(look(k + 1), 0.34 + k * 0.19, next(), 'Môn sinh, đội tuần sơn'), -1, k)); this.patrol = new Skein(new Course(world, PATROL, 26, 44, 18), mate(yen, 0, 0), a);
    const b: Mate[] = [], boss = folk('nam', 0.77, next(), 'Sư huynh dạy bay'); for (const [s, k] of [[1, 1], [-1, 1], [1, 2], [-1, 2], [1, 3]]) b.push(mate(folk(look(k + (s > 0 ? 1 : 0)), 0.45 + k * 0.23 + s * 0.05, next(), 'Môn sinh lớp mới'), s, k)); this.class_ = new Skein(new Course(world, CIRCUIT, 22, 60, 10), mate(boss, 0, 0), b);
    folk('chu', 0.52, M.chu.name, M.chu.role, 'chu').trail = 0; folk('man', 0.91, M.man.name, M.man.role, 'man').trail = 0; folk('quy', 0.05, M.quy.name, M.quy.role, 'quy').trail = 0;
    const six: Being[] = []; for (let i = 0; i < 6; i++) six.push(folk(look(i), 0.11 + i * 0.157, next(), 'Môn sinh, đang luyện kiếm').b!); this.yard = new Yard(life, six);
    for (let i = 0; i < 4; i++) this.walkers.push(new Stroller(life, folk(look(i + 1), 0.29 + i * 0.21, next(), 'Môn sinh').b!, i, (b, n) => sound.flute(clamp(1 - b.m.pos.distanceTo(player.pos) / 60, 0, 1) ** 2 * 0.8, n)));
    this.guests = new Guests(life, friends, player, [0, 1].map(i => folk(look(i), 0.37 + i * 0.24, next(), 'Môn sinh Quy Nhạn, sang luận kiếm').b!));
    const D = new V(); this.patrol.eyes = { floor: (x, z, y) => this.land(x, z, y), free: (a, b) => { const l = D.subVectors(b, a).length(); if (l < 0.5) return 1; const h = world.raycast(a, D.divideScalar(l), l + 2.5); return h ? clamp((h.distance - 2.5) / l, 0, 1) : 1; } };
    OATH.y = world.ground.height(OATH.x, OATH.z);
    this.swarm = new Swarm(SPOT.yard.clone().setY(YARD.top + 1)); this.group.add(this.troop.group, this.swarm.mesh, (this.relic = this.oath()), this.stone.group); this.group.visible = false; this.settle();
  }
  private kit: [THREE.WebGLRenderer, THREE.Camera, THREE.Scene, THREE.WebGLRenderTarget] | null = null; private stone = new HeartStone(SPOT.stone.clone().setY(SPOT.stone.y - 0.12), NEST.yaw + 0.32); private stoned = false;
  start(r: THREE.WebGLRenderer, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget) { this.kit = [r, cam, scene, rt]; this.troop.start(r, cam, scene, rt); }
  /** Bày mọi người vào chỗ của mình; đội tuần sơn vừa rời núi, một lát nữa thì bay qua sân chùa. */
  settle() {
    for (const r of this.all) if (r.b && !this.early.includes(r)) { r.b.begin(null); r.b.aloft(); }
    const c = this.patrol.course; this.patrol.put(c.near(9, 49) - 390, FILE.speed); this.class_.put(0, 12); this.leading = false; this.home = 0; this.file = null; this.player.flock = null; this.help = null; this.troop.clear();
    this.post.copy(SPOT.chu).setY(HALL.top); this.who.chu.b!.put(this.post, NEST.yaw + 0.25); this.who.man.f.put(this.novice(0, A), 0); this.who.quy.f.put(SPOT.master, NEST.yaw - STANCES[0].head); this.yard.reset(); this.walkers.forEach((w, i) => { w.at = i; w.put(); }); this.guests.stop(); this.chatting = null; this.rising.clear();
  }

  /** Mặt đất dưới (x, z), kể cả ở các miền xa và đảo lẻ ngoài khơi; đảo treo cao hơn `y` thì không kể. */
  private land(x: number, z: number, y: number) {
    if (Math.hypot(x, z) < 1100) return this.world.ground.height(x, z); for (const r of REGIONS) { const X = lap(x - r.x), Z = lap(z - r.z); if (Math.hypot(X, Z) < r.R * 1.25) return wildGround(r.id, X, Z, y); }
    const o = isleAt(Math.floor(x / CELL), Math.floor(z / CELL)), h = o ? isleTop(o, lap(x - o.x), lap(z - o.z)) : -28; return h < y ? h : -28;
  }

  // ---- chỗ ở, đường đi của từng người ----
  private novice(t: number, out: THREE.Vector3) { const a = t * 0.34 + Math.sin(t * 0.5) * 0.5; return out.copy(inside(HALL, -8.5 + Math.sin(a) * 4.4, 1.35 + Math.sin(t * 0.7) * 0.55 + Math.sin(t * 2.3) * 0.10, 21 + Math.cos(a * 1.3) * 4.0)); }
  /** Người trên mặt đất, hoặc đứng yên trên kiếm: hết việc thì giao việc mới, có khách bắt chuyện thì dừng tay tiếp khách. */
  private daily(dt: number, on: boolean) {
    const P = this.player, L = this.life, chu = this.who.chu.b!, man = this.who.man.b!, T = this.talk, id = T?.id, who = id === 'yen' || id === 'chu' || id === 'man' ? this.who[id].b! : null; this.eye.copy(P.pos).setY(P.pos.y + 1.5);
    if (who !== this.chatting) { const was = this.chatting; this.chatting = who; if (was && was !== this.lent && was.on !== 'nhay') was.begin(was.on === 'dat' ? bye(was, () => this.eye) : null); } if (who && !this.receiving.has(who) && who.on !== 'nhay') { this.receiving.clear(); this.receiving.add(who); who.begin(talk(who, () => this.eye, () => !!this.talk && this.talk.shown < this.line.length)); } if (!who) this.receiving.clear();
    if (!chu.doing && this.lent !== chu) chu.begin(keeper(chu, L, this.post, NEST.yaw + 0.25, () => on && chu.m.pos.distanceTo(P.pos) < 7));
    const shy = on && man.m.pos.distanceTo(P.pos) < 9; man.ride.shaky += ((shy ? 0.4 : 1) - man.ride.shaky) * damp(2, dt); if (man.on === 'kiem' && (!man.doing || man === who)) { const see = shy ? Math.atan2(P.pos.x - man.f.p.x, P.pos.z - man.f.p.z) - man.ride.side * 0.7 : null; if (!shy) this.hop += dt; this.novice(this.hop, A); this.novice(this.hop + 0.05, B).sub(A).multiplyScalar(shy ? 0 : 20); man.f.chase(dt, A, B, 2.4, 9, see); if (!who && (this.restT -= dt) < 0) { this.restT = some(35, 70); man.begin(rest(man, L)); } }
    if (this.feast > 0) return; this.yard.update(dt); for (const w of this.walkers) if (!w.b.doing) w.b.begin(w.live(this.walkers)); if ((this.meetT -= dt) < 0) { this.meetT = 0.5; gather(L, this.walkers); } this.guests.update(dt, on && !this.beasts.focus);
  }
  private receiving = new Set<Being>();
  /** Hành Chu đang bận tỉ thí với người chơi thì là người ấy; gọi ra tỉ thí bằng `duel`. */ lent: Being | null = null; duel: (() => void) | null = null; get gate() { return { b: this.who.chu.b!, home: this.post }; }

  // ---- mỗi khung hình ----
  update(dt: number, cam: THREE.Vector3, on: boolean) {
    const P = this.player; this.t += dt; if (on && !this.began) { this.began = true; this.settle(); } if (this.talk) { this.talk.age += dt; this.talk.shown = Math.min(this.line.length, this.talk.shown + dt * 46); } this.group.visible = true; if (!this.began) return;
    const far = !this.leading && !this.home && Math.hypot(cam.x, cam.z) > 2600; this.group.visible = !far; if (far) { this.quit(); this.talk = this.murmur = this.near = null; return; } // đi xa quần đảo rồi thì cả môn phái nghỉ
    this.load(cam); const air = P.mode === 'sword' || P.mode === 'fly', pa = this.patrol, call = pa.lead.f.p.distanceTo(P.pos);
    if (this.leading) this.lead(dt); else if (this.home > 0) this.away(dt); else pa.tour(dt, this.file?.k === pa ? FILE.speed - 1.5 : this.talk?.id === 'yen' ? FILE.wait : on && air && call < FILE.call ? FILE.wait + 1 : FILE.speed);
    this.class_.tour(dt, this.file?.k === this.class_ ? 14 : 12.5); this.rank(dt, on && air); this.aid(dt, on); this.fight(dt, on); this.errand(dt, on);
    const t = this.t, q = this.who.quy, d = A.subVectors(P.pos, q.f.p), face = (on && Math.hypot(d.x, d.z) < 13 && Math.abs(d.y) < 9 ? Math.atan2(d.x, d.z) : NEST.yaw) - STANCES[0].head; q.f.chase(dt, A.copy(SPOT.master).setY(SPOT.master.y + Math.sin(t * 1.15 + q.seed * 9) * 0.144), C.set(0, 0, 0), 2.0, 9, face); this.daily(dt, on); if (this.feast > 0) this.revel(dt);
    { const near = on && (this.talk?.id === 'quy' || q.f.p.distanceTo(P.pos) < 16); poise(q, dt, t, near ? this.eye : null, STANCES[0]); }
    this.chatter(dt, on); this.greet(dt, on); this.swarm.update(dt, cam, this.feast > 0 ? 1 : 0); { const s = this.talk?.steps[this.talk.i]; if (typeof s === 'object' && s.heart) this.stone.ask(0.8); } this.stone.update(dt, cam); this.flutter(cam);
  }
  private eye = new V();
  /** Vẽ kiếm, dải sáng: gọi sau khi mọi người đã cử động xong, để kiếm không chậm hơn bàn chân một nhịp. */
  paint(dt: number, cam: THREE.Vector3, height: number) { if (this.group.visible) this.troop.update(dt, cam, this.began ? this.all : this.early, height, this.shown); }
  private shown = (b: Being) => this.life.ready(b);
  /** Tông chủ và Vấn Tâm Thạch: lại gần núi mới tải. */
  private load(cam: THREE.Vector3) { if (this.t < 2.5 || !this.troop.idle || cam.distanceTo(SPOT.court) > 520) return; if (!this.stoned && this.kit) { this.stoned = true; void this.stone.fetch(...this.kit); return; } if (!this.troop.kinds[0].asked) void this.troop.fetch(0); }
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
    if (!H.got && ((H.t > 0.8 && H.m[0].f.p.distanceTo(P.pos) < 7) || H.t > 2.4)) { H.got = true; H.t = 4.6; P.buoy(45); this.sound.event('mount'); this.fx.burst.flash(P.pos.clone().setY(P.pos.y + 0.8), 4, [0.6, 1.1, 1.5], 0.35); for (const m of H.m) this.all.find(q => q.f === m.f)?.b?.ride.sign('ky5', 3); const s = this.souls.find(q => q.r.f === H.m[0].f)!; this.speak(CATCH[Math.floor(Math.random() * CATCH.length)], s.name, s.r); this.on.toast('Hai môn sinh Quy Nhạn đỡ lấy bạn', 3); }
  }

  // ---- giúp đánh yêu thú, ma tu ----
  private shots = 0;
  private fight(dt: number, on: boolean) {
    const f = on && save.sect.rank > 1 && !this.beasts.focus?.friendly ? this.beasts.focus : null, l = [this.patrol, this.class_].find(k => k.lead.f.p.distanceTo(this.player.pos) < 230); this.shoot -= dt; if (!f || !l || this.help) return; const all = [l.lead, ...l.mates], c = f.heart;
    all.forEach((m, i) => { const a = this.t * 0.55 + (i / all.length) * Math.PI * 2, r = 23 + (i % 3) * 3; m.off = 0.4; m.w = 1.7; const p = m.to; p.set(c.x + Math.sin(a) * r, Math.max(c.y + 9 + (i % 3) * 2.5, this.land(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, c.y + 40) + 7), c.z + Math.cos(a) * r); m.tv.set(Math.cos(a) * r * 0.55, 0, -Math.sin(a) * r * 0.55); });
    if (this.shoot < 0) { this.shoot = 0.5; const real = this.shots++ % 3 === 0 /* ba thanh thì một thanh có sát thương: đồng môn đánh đỡ, không đánh thay */, m = all[Math.floor(Math.random() * all.length)], from = m.f.p.clone().setY(m.f.p.y + 1.3); if (from.distanceTo(c) > 70) return; const id = this.id--; this.swarm.fire(from, new V(Math.random() - 0.5, 1.2, Math.random() - 0.5).multiplyScalar(9).add(m.f.v), () => (f.dead ? null : f.heart), (p, d) => (real ? !!this.beasts.touch(id, p, 0.8, 1, d) : p.distanceTo(f.heart) < 1.5)); this.sound.whoosh(0.12 * clamp(1 - from.distanceTo(this.player.pos) / 80, 0, 1)); }
  }

  // ---- hội tông môn ----
  /** Trả kiếm xong: chuông đánh chín hồi, mọi người bay thành vòng quanh chính điện. */
  private revel(dt: number) {
    this.feast -= dt; const c = SPOT.court, home = [...this.yard.who, ...this.walkers.map(w => w.b)], list = [...home.map(b => ({ f: b.f, b })), ...[this.patrol, this.class_].flatMap(k => [k.lead, ...k.mates]).map(m => ({ f: m.f, b: null }))], n = list.length; if (!this.rising.size) { this.yard.halt(); for (const w of this.walkers) w.free = false; }
    list.forEach((r, i) => { if (r.b && !this.up(r.b)) return; const k = i % 2, a = this.t * (k ? -0.24 : 0.30) + (i / n) * Math.PI * 2, R = 30 + k * 9, y = c.y + 15 + k * 7 + Math.sin(this.t * 0.7 + i) * 1.6; A.set(c.x + Math.sin(a) * R, y, c.z + Math.cos(a) * R); B.set(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(R * (k ? -0.24 : 0.30)); const m = [...this.patrol.mates, ...this.class_.mates, this.patrol.lead, this.class_.lead].find(q => q.f === r.f); if (m) { m.off = 0.4; m.w = 1.5; m.to.copy(A); m.tv.copy(B); } else r.f.chase(dt, A, B, 1.5, 40); });
    if ((this.rung -= dt) < 0 && this.feast > 8) { this.rung = 4.2; this.toll(1); } if (Math.random() < dt * 5) this.fx.burst.petals(A.set(c.x + (Math.random() - 0.5) * 50, c.y + 22 + Math.random() * 8, c.z + (Math.random() - 0.5) * 50), 10, [1.5, 0.7, 0.8], 5, 0.22);
    if (this.feast <= 0) this.rising.clear();
  }
  /** Đang đứng dưới đất thì gọi kiếm bay lên; đã ở trên kiếm thì trả về `true`. */
  private up(b: Being) { if (b.on === 'kiem') { if (b.doing) b.begin(null); this.rising.add(b); return true; } if (b.on !== 'nhay' && !this.rising.has(b)) { this.rising.add(b); b.begin(b.mount()); } return false; }
  private toll(v: number) { const d = this.player.pos.distanceTo(SPOT.bell); this.sound.toll(v * clamp(1 - d / 620, 0, 1) ** 1.5); }

  // ---- lời qua tiếng lại ----
  private speak(text: string, name: string, r: Rider) { this.murmur = { name, text, at: r.f.p, t: 1.7 + text.length * 0.055 }; r.b?.ride.sign(pick(['ky1', 'ky2', 'ky8', 'ky4'] as RideName[]), 1.2 + text.length * 0.03); }
  private chatter(dt: number, on: boolean) {
    if (this.murmur && (this.murmur.t -= dt) <= 0) this.murmur = null; const pa = this.patrol, P = this.player, mis = slot(1, 2), L = pa.lead.f.p, close = [pa.lead, ...pa.mates].reduce((d, m) => Math.min(d, m.f.p.distanceTo(P.pos)), 1e9);
    const at = Math.hypot(L.x - 9, L.z - 49) < 150 ? 'chua' : Math.hypot(L.x - mis.x, L.z - mis.z) < 95 ? 'khuyet' : Math.hypot(L.x - LANDS.kiem.x, L.z - LANDS.kiem.z) < 330 ? 'kiem' : Math.hypot(L.x - LANDS.thuoc.x, L.z - LANDS.thuoc.z) < 250 ? 'thuoc' : '';
    if (at === 'khuyet' && this.was !== 'khuyet' && !this.leading) { for (const m of [pa.lead, ...pa.mates]) this.all.find(r => r.f === m.f)?.b?.ride.sign('ky0', some(2.4, 2.9)); this.toll(0.8); this.hush = Math.min(this.hush, 0.2); } this.was = at; this.hush -= dt; if (this.talk || !on || close > 46 || this.feast > 0) { this.gossip = null; return; }
    if (this.gossip) { if (this.murmur) return; const { g, i } = this.gossip; if (i >= g.l.length) { this.gossip = null; this.hush = 9 + Math.random() * 9; return; } const [w, s] = g.l[i], m = w ? pa.mates[(w - 1) % pa.mates.length] : pa.lead, o = this.souls.find(q => q.r.f === m.f)!; this.speak(s, o.name, o.r); this.gossip.i++; this.sound.word(w ? 'mon' : 'yen'); return; }
    if (this.hush > 0 || this.murmur) return; const R = save.sect.rank, fit = (g: Gossip) => (g.at ?? '') === at && R >= (g.min ?? 0) && R <= (g.max ?? 9), l = GOSSIP.map((g, i) => ({ g, i })), can = l.filter(q => fit(q.g) && !this.used.includes(q.i)), pool = can.length ? can : l.filter(q => !q.g.at && fit(q.g) && !this.used.includes(q.i)); if (!pool.length) { this.used.length = 0; return; } const q = pool[Math.floor(Math.random() * pool.length)]; this.used.push(q.i); if (this.used.length > 11) this.used.shift(); this.gossip = { g: q.g, i: 0 };
  }
  private was = '';

  // ---- trò chuyện ----
  private greet(_: number, on: boolean) {
    const P = this.player; this.near = null; if (!on) { this.talk = null; return; } let best = 1e9; for (const m of Object.values(MEMBERS)) { if (this.lent && m.id === 'chu') continue; const p = this.who[m.id].f.p, d = p.distanceTo(P.pos), own = m.id === 'yen' && (this.file?.k === this.patrol || this.leading), ok = m.id === 'yen' ? own || ((P.mode === 'sword' || P.mode === 'fly') && d < m.reach) : d < m.reach; if (ok && d < best) { best = d; this.near = m; } }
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
    } else if (id === 'chu') { [steps, end] = this.steward(k, say); if (q.rank && q.sword !== 1 && q.sword !== 2 && this.duel) { const was = end, r = RIVALS.chu; let go = false; steps.push({ q: r.ask[n % r.ask.length], a: ['Xin chỉ giáo', 'Để hôm khác'], pick: i => { go = !i; return i ? r.no : r.yes; } }); end = () => { was?.(); if (go) this.duel!(); }; }
    } else if (id === 'quy') {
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
  carry(d: THREE.Vector3) { if (!this.leading && !this.home) return; const c = this.patrol, who = new Set([c.lead, ...c.mates].map(m => m.f)); c.carry(d); this.troop.carry(d, this.all, who); for (const r of this.all) if (r.b && who.has(r.f)) r.b.carry(d); }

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
  marks(goal: { p: THREE.Vector3; name: string } | null) { if (!this.began) return []; const p = this.patrol.lead.f.p, l: { name: string; x: number; z: number; goal?: boolean }[] = [{ name: 'Đội tuần sơn', x: p.x, z: p.z }, { name: MEMBERS.chu.name, x: this.who.chu.f.p.x, z: this.who.chu.f.p.z }]; if (goal) { const q = l.find(o => o.name === goal.name); if (q) q.goal = true; else l.push({ name: goal.name === REGION.huyet.name ? this.duty?.name ?? goal.name : goal.name /* tên miền đã có sẵn trên bản đồ */, x: goal.p.x, z: goal.p.z, goal: true }); } return l; }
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
  label(cam: THREE.Vector3): { at: THREE.Vector3; up: number; name: string; role: string } | null { let b: Soul | null = null, d = 24; for (const s of this.souls) { const q = cam.distanceTo(s.r.f.p); if (q < d && q > 1.5 && !(this.talk && s.id === this.talk.id) && (s.r.b ? !s.r.b.a.hide && this.life.ready(s.r.b) : this.troop.kinds[0].ready)) { d = q; b = s; } } return b ? { at: b.r.f.p, up: b.r.b ? b.r.b.crown + 0.12 : 1.6, name: b.name, role: b.role } : null; }
  get rankName() { return save.sect.rank ? `${SECT}, ${RANKS[save.sect.rank].toLowerCase()}` : ''; }
  reset() { save.sect = outsider(); this.talk = null; this.leading = false; this.feast = 0; this.began = false; this.quit(); }
}
const LANDS_KIEM = new V(LANDS.kiem.x, 60, LANDS.kiem.z);
void UP; void WEDGE; void BELL; void sstep;
