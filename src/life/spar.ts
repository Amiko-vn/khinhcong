import * as THREE from 'three';
import { clamp, damp } from '../core/noise';
import { GOLD, WHITE, type Hue } from '../core/burst';
import type { Sound } from '../core/audio';
import type { Effects } from '../core/fx';
import type { Player } from '../player/controller';
import type { Arena, Foe } from '../beast/foe';
import type { Beasts } from '../beast/beasts';
import type { Body as Shell } from '../ma/body';
import type { Brush } from '../ma/brush';
import { Ma, type Band } from '../ma/fiend';
import type { Horde } from '../ma/horde';
import type { PoseName as MaPose, SwingName } from '../ma/poses';
import type { Fiend } from '../ma/roster';
import { BODY, type Vital } from '../play/vital';
import { bold, bulk, gapOf, RANK, realmOf } from '../play/rank';
import { REALMS } from '../play/realm';
import { save, truth, veil } from '../play/save';
import { flight } from './acts';
import { pick, type Act, type Being } from './being';
import type { Life } from './life';
import type { PoseName } from './poses';
import { RIVALS, type Rival } from './rivals';

const V = THREE.Vector3, RED: Hue = [1.7, 0.16, 0.10], wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** `gap`: đứng cách nhau mấy mét lúc chào; `ring`: sân trống bán kính mấy mét, rộng nhất xếp trước; `far`: tìm quanh nhà xa mấy mét; `room`: người nhà không đi quá xa giữa sân chừng này mét; `leash`, `grace`: người chơi đi xa sân hơn chừng này mét, quá chừng này giây thì coi như bỏ cuộc; `mercy`: khí huyết người chơi còn chừng này phần thì dừng kiếm;
 *  `rest`: thắng xong chừng này giây thì lần thắng sau mới có tu vi; `first`, `again`: tu vi được thêm, tính theo phần của cảnh giới người thua, thắng kẻ kém xa thì chẳng được bao nhiêu; `cap`: vượt cấp mà thắng thì nhiều nhất chừng này phần. */
export const SPAR = { gap: 5.4, ring: [9, 7, 5.5, 4.2, 3.4], far: 21, room: 12, leash: 50, grace: 3, mercy: 0.12, rest: 600, first: 0.08, again: 0.025, cap: 0.3 };

/** Bộ khung để tài đấu của phe ác điều khiển được một đạo hữu: nhận tên dáng, tên cú vung của họ rồi đổi ra thế kiếm chính phái. */
class Fighter {
  readonly group = new THREE.Group(); readonly hand = new V(); readonly point = new V(); readonly root = new V(); readonly u = { uHit: { value: 0 }, uDie: { value: 0 }, uRage: { value: 0 } }; readonly gait = { carry: (d: THREE.Vector3) => this.man.b.carry(d) };
  private was = ''; private fam: 'xi' | 'qn' = 'xi'; private q = new THREE.Quaternion(); private e = new THREE.Euler(); private skim = false; private lift = 0;
  constructor(readonly man: Being, private guard: PoseName[], private eye: THREE.Vector3) { man.b.mien.base = 'cham'; this.reach(); }
  private map(n: MaPose): PoseName {
    switch (n) {
      case 'the': case 'the2': case 'uy2': case 'chi': return pick(this.guard); case 'thoc': case 'vac': case 'nghi': case 'uy': return 'kdung';
      case 'do': return pick(['dot', 'dop', 'doc', 'gat'] as const); case 'doi': case 'bat': return 'chan'; case 'ngang': this.fam = Math.random() < 0.5 ? 'xi' : 'qn'; return `${this.fam}0`; case 'ngang_': return 'ng0'; case 'gio': case 'gio_': return 'bo0';
      case 'thu': case 'thu2': case 'huc': return 'da0'; case 'thap': return 'li0'; case 'gom': return 'nhun'; case 'ne': return pick(['net', 'nep', 'nga', 'hup'] as const); case 'chay': return 'kchay'; case 'luot': return 'kluot'; case 'quy': return 'thua'; default: return `m_${n}`;
    }
  }
  /** Gọi mỗi khung cùng một tên thì vẫn giữ dáng đã chọn. */
  pose(n: MaPose, quick = 10) { if (n === this.was) return; this.was = n; if (n === 'do' || n === 'ne') this.man.b.mien.show('gang', 0.3, 24); this.set(this.map(n), quick); }
  set(p: PoseName, quick: number) { this.man.b.hold(p, quick); this.man.b.pose(p, quick); }
  swing(n: SwingName, rate = 1) { this.man.b.mien.show(Math.random() < 0.45 ? 'gang' : 'gian', 0.42, 24); const f = n === 'bo' ? 'bo' : n === 'hat' ? 'li' : n === 'nguoc' ? 'ng' : n === 'quet' ? this.fam : 'da', end = (f === 'da' ? 'da1' : `${f}2`) as PoseName; this.was = ''; this.man.b.hold(end, 20); this.man.b.play([{ t: 0, p: `${f}0` }, { t: 0.13, p: `${f}1` }, { t: 0.25, p: end }, { t: 0.34, p: end }], rate, 23); }
  shake(d: THREE.Vector3, k: number) { this.man.b.shake(d, k * 0.7); }
  private reach() { const b = this.man.b, g = this.man.grow; this.hand.copy(b.fist[1]).multiplyScalar(g).add(this.man.m.pos); this.root.copy(b.blade).multiplyScalar(0.30 * g).add(this.hand); this.point.copy(b.blade).multiplyScalar(0.85 * g).add(this.hand); }
  /** Đi nhanh quá sức chạy thì lướt là là trên mặt đất. */
  update(dt: number, m: { pos: THREE.Vector3; yaw: number; vel: THREE.Vector3; soar: number; rush: boolean; tip: THREE.Vector3 }) {
    const o = this.man.m, flat = Math.hypot(m.vel.x, m.vel.z); this.skim = flat > (this.skim ? 4.6 : 6.4); this.lift += ((this.skim ? 0.14 : 0) - this.lift) * damp(9, dt); o.pos.copy(m.pos); o.pos.y += this.lift; o.vel.copy(m.vel).clampLength(0, 14); o.yaw = wrap(m.yaw + m.tip.y); o.air = m.soar > 0.5 || this.skim ? 1 : 0; o.dash = m.rush; o.keen = 9; o.look = this.eye;
    o.tilt = Math.abs(m.tip.x) + Math.abs(m.tip.z) > 0.01 ? this.q.setFromEuler(this.e.set(m.tip.x, o.yaw, m.tip.z, 'YXZ')) : null; o.seat = null; o.sit = 0; this.u.uHit.value *= 1 - damp(8, dt); this.reach();
  }
}

/** Một đạo hữu đang tỉ thí với người chơi: đọc đòn, đỡ, né, trả miếng như phe ác, nhưng thua thì chắp tay chứ không gục. */
export class Friend extends Ma {
  readonly friendly = true; /** Đã vào trận; lúc còn đang chào thì chưa đánh, và chưởng cũng không trúng. */ on = false; private art: Brush; private tell: { yield(): void; half(): void; quit(): void }; private mid: THREE.Vector3; private body_: Fighter;
  constructor(k: Fiend, rank: number, f: Fighter, mid: THREE.Vector3, a: Arena, band: Band, tell: { yield(): void; half(): void; quit(): void }) {
    const p = f.man.m.pos; super(k, f as unknown as Shell, { kind: 'ma', at: [p.x, p.y, p.z], rank, gain: 0, back: 0 }, p.clone(), f.man.m.yaw, a, band); this.tell = tell; this.mid = mid; this.body_ = f; this.home.copy(mid);
    this.art = Object.create(band.brush) as Brush; this.art.shade = () => a.fx.burst.petals(this.heart, 12, k.hue, 4, 0.13); // né xong thì rơi lại vài cánh hoa, không phải bóng ma
  }
  get brush() { return this.art ?? super.brush; }
  ribbon(t: number) { const b = this.body_.man; b.trail = Math.max(b.trail, t); }
  glint(red: boolean) { this.brush.glint(() => this.body.point, red ? 1.3 : 0.85, red ? RED : WHITE); this.a.sound.clang(red ? 0.24 : 0.10); }
  /** Người chơi lỡ lướt ra khỏi sân thì còn mấy giây để quay lại. */
  /** Thấy tu vi thật của người chơi mà hoảng: buông thế, lùi dần, một chưởng là văng; không ai đánh thì tự quỳ. */
  fright = 0; cow() { if (this.fright || !this.on) return; this.fright = 0.001; super.stun(2); this.go('ho', 99); this.angry = this.danger = false; this.vel.set(0, 0, 0); this.body_.set('chan', 11); }
  calm() { if (this.age - this.strayed[1] > 0.3) this.strayed[0] = this.age; this.strayed[1] = this.age; if (this.age - this.strayed[0] > SPAR.grace) this.tell.quit(); }
  private strayed = [0, -9];
  /** Đấu với bạn thì giữ thế chắc hơn, lảo đảo cũng gượng lại nhanh: hai bên trao đổi được nhiều chiêu. */
  protected sway(n: number) { super.sway(n * 0.5); }
  protected stun(t: number) { super.stun(t * 0.55); }
  /** Mép sân nhìn xuống biển thì coi như vẫn còn đất ngang mặt sân, kẻo lao theo vách núi. */
  protected floorY(p: THREE.Vector3) { const y = super.floorY(p); return this.mid && y < this.mid.y - 2.2 ? this.mid.y : y; }
  think(dt: number) {
    if (this.fright) { const was = this.fright, back = new V().subVectors(this.pos, this.a.player.pos).setY(0); this.fright += dt; this.angry = false; if (this.state !== 'ho') this.go('ho', 99); super.think(dt); if (was < 1.1 && this.fright >= 1.1) this.body_.set('kdung', 4); if (this.fright > 1.2 && this.fright < 5 && back.length() < 7.5) this.vel.copy(back.normalize().multiplyScalar(0.95)); if (this.fright > 11) this.tell.yield(); return; }
    if (!this.raged && this.hp < this.max * 0.52 && this.state !== 'lay' && this.state !== 'danh') { this.raged = true; this.go('do', 1.3); this.vel.multiplyScalar(0.2); this.tell.half(); } super.think(dt);
    const c = this.mid, p = this.pos, P = this.a.player.pos, d = Math.hypot(p.x - c.x, p.z - c.z), over = d - SPAR.room; if (over > 0 && Math.hypot(P.x - c.x, P.z - c.z) < SPAR.room + 3) { const k = (over * damp(5, dt)) / d; p.x -= (p.x - c.x) * k; p.z -= (p.z - c.z) * k; } // người chơi còn trong sân thì mình cũng ở trong sân
  }
  touch(...q: Parameters<Ma['touch']>) { if (!this.on) return null; if (this.fright) q[3] = this.max * 9; return super.touch(...q); }
  protected fall() { this.dead = false; this.hp = this.max * 0.01; this.angry = this.danger = false; this.tell.yield(); }
}

/** Khoảnh sân để đấu: tâm và bán kính. */
export interface Ring { c: THREE.Vector3; r: number }
/** Người được mời đấu. `busy`: báo cho nơi ở của người ấy biết là đang bận, hay đã xong. */
export interface Host { id: 'hac' | 'lang' | 'chu' | 'trieu' | 'tuyet' | 'phong'; /** Đấu trên đài đã dựng sẵn, khỏi dò tìm sân trống. */ ring?: Ring; /** Tới nửa trận thì bỗng mạnh lên: trả về tu vi mới. */ surge?(): number; /** Người chơi lộ tu vi cao hơn hẳn giữa trận thì không dám đánh nữa. */ cow?: boolean; /** Trận xong: thắng, thua, bỏ dở, hay bị cắt ngang. */ over?(out: 'thang' | 'thua' | 'bo' | null): void; name: string; /** Tu vi thật, cách viết ở `src/play/rank.ts`: đấu bằng đúng sức ấy, không áp chế cho ngang người chơi. */ tu: number; b: Being; home: THREE.Vector3; /** Câu nhận lời, nếu chưa nói ở khung trò chuyện. */ yes?: string; busy(on: boolean): void }
export interface SparHooks { card(name: string, title: string, say: string): void; toast(s: string, t?: number): void; feat(kind: 'pha' | 'ne' | 'vo' | 'do'): void; /** Chữ lớn giữa màn hình, và cảnh chậm lại một nhịp. */ cheer(s: string, slow: number): void; gain(part: number): string; keep(): void }
const GUARD: Record<Host['id'], PoseName[]> = { hac: ['kthe2', 'kthe3', 'kthe'], lang: ['kthe', 'kgiau', 'kthe2'], chu: ['kthe', 'kthe2'], trieu: ['kthe2', 'kthe'], tuyet: ['kthe3', 'kgiau', 'kthe2'], phong: ['kthe3', 'kthe', 'kgiau'] };

/** Tỉ thí với người chơi: ra chỗ sân trống, chào nhau, đấu thật, điểm tới là dừng, rồi nói với nhau vài câu. */
export class Spar implements Band {
  foe: Friend | null = null; /** Câu đang nói, hiện dưới màn hình. */ murmur: { name: string; text: string } | null = null; private scene: Act | null = null; private out: 'thang' | 'thua' | 'bo' | null = null; private who: Host | null = null; private rings = new Map<string, Ring | null>(); private seek: { id: string; g: Generator<undefined, Ring | null, number> } | null = null; private wait = 0; private eye = new V(); private r: THREE.WebGLRenderer | null = null; private arena: Arena; private count: Record<string, number> = {};
  constructor(private player: Player, private fx: Effects, private sound: Sound, private beasts: Beasts, private horde: Horde, private crowd: Life, private vital: Vital, private on: SparHooks) {
    this.arena = (horde as unknown as { arena: Arena }).arena; const was = beasts.also!; // cùng chịu ngắm, khoá, trúng chưởng như phe ác
    beasts.also = { ...was, list: () => (this.foe ? was.list().concat(this.foe as Foe) : was.list()), fell: f => { if (f !== this.foe) was.fell(f); }, calm: () => { was.calm(); this.halt(); } };
  }
  start(r: THREE.WebGLRenderer) { this.r = r; }
  // ——— trả lời đối thủ
  get perils() { return this.horde.perils; } get brush() { return this.horde.brush; }
  life(m: Ma) { return this.horde.life(m); }
  may() { return true; } mates() { return []; } call() {} wake() {} rage() {} order() {}
  /** Chạm chiêu liên tiếp thì chỉ lâu lâu mới chậm cảnh một lần, kẻo khựng hoài. */
  feat(kind: 'pha' | 'ne' | 'vo' | 'do') { if (kind === 'pha' && this.t - this.clash < 5) kind = 'do'; if (kind === 'pha') this.clash = this.t; this.on.feat(kind); }
  private t = 0; private clash = -9; private realm = -1;
  /** Người chơi đang giấu tu vi bỗng bộc phát giữa trận. */
  startle() { if (!this.foe || !this.who) return; this.say(RIVALS[this.who.id].burst); if (this.who.cow && truth() > realmOf(this.who.tu)) { this.foe.cow(); this.perils.clear(); } }

  get busy() { return !!this.scene; }
  /** Dò trước khoảnh sân trống gần nhà người `h`, để lúc nhận lời thì đi ngay. */
  scout(h: Pick<Host, 'id' | 'home'>) { if (this.rings.has(h.id) || this.seek) return; this.seek = { id: h.id, g: this.yard(h.home) }; }
  private look() { const s = this.seek; if (!s) return; for (let i = 0; i < 2; i++) { const r = s.g.next(0); if (!r.done) continue; this.rings.set(s.id, r.value); this.seek = null; return; } }
  /** Tìm giữa sân: xung quanh không vướng cột, tường; bậc thềm thấp thì không sao, chỉ đừng hụt chân. Mỗi lần gọi chỉ dò một chỗ. */
  private *yard(home: THREE.Vector3): Generator<undefined, Ring | null, number> {
    const L = this.crowd, W = this.arena.world, o = new V(), n = 14, open = (c: THREE.Vector3, r: number) => { for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832, x = Math.sin(a), z = Math.cos(a); if (W.raycast(o.set(c.x, c.y + 1, c.z), new V(x, 0, z), r + 0.5)) return false; let y = c.y; for (const q of [0.35, 0.7, 1]) { const h = L.ground(c.x + x * r * q, c.z + z * r * q, y + 1.2, 3); if (h === null || Math.abs(h - y) > 0.55) return false; y = h; } } return true; };
    for (const r of SPAR.ring) for (let d = 0; d <= SPAR.far; d += 2.5) for (let i = 0, m = d ? Math.ceil(d * 1.4) : 1; i < m; i++) { const a = (i / m) * 6.2832 + d, c = new V(home.x + Math.sin(a) * d, home.y, home.z + Math.cos(a) * d), h = L.ground(c.x, c.z, home.y + 2, 4); if (h === null || Math.abs(h - home.y) > 1.3) continue; c.y = h; if (open(c, r)) return { c, r }; yield; } return null;
  }
  /** Bắt đầu một trận với `h`. */
  begin(h: Host) { if (this.scene) return; if (h.ring) this.rings.set(h.id, h.ring); this.who = h; this.out = null; this.scene = this.round(h); }
  /** Dừng ngang: người chơi về chùa, vào màn tập hay độ kiếp. */
  halt() { const s = this.scene; this.scene = null; s?.return(); this.murmur = null; }

  /** Phần nghĩ và đánh, cùng nhịp với yêu thú. */
  step(dt: number, peace: boolean) { this.t += dt; this.look(); if (this.realm !== save.realm) { this.realm = save.realm; if (this.foe && this.who) this.weigh(this.foe, this.who); } // bộc phát giữa trận thì mức chênh đổi ngay
    if (peace) { if (this.scene) this.halt(); return; } this.eye.copy(this.player.pos).setY(this.player.pos.y + 1.45); if (this.scene?.next(dt).done) this.scene = null; if (this.murmur && (this.wait -= dt) <= 0) this.murmur = null; }
  /** Phần cử động; gọi ngay trước lúc mọi người cùng cử động. */
  show(dt: number) { if (this.foe?.on) this.foe.show(this.foe.ice > 0 ? dt * 0.02 : dt, true); }

  private say(s: string) { if (!s || !this.who) return 0; this.murmur = { name: this.who.name, text: s }; this.sound.word(this.who.id); return (this.wait = 1.7 + s.length * 0.052); }
  private *speak(l: string[]): Act { for (const s of l) { let t = this.say(s); while (t > 0) t -= yield; } }
  private kit(h: Host, r: Rival): Fiend { return { id: h.id as Fiend['id'], name: h.name, title: r.style, build: { file: '' } as Fiend['build'], tall: 1.74 * h.b.grow, hue: r.hue, sect: 'chinh', wit: r.wit, reach: r.reach, hp: r.hp, bite: r.bite, speed: r.speed, poise: 0.2, see: 99, leash: SPAR.leash, moves: r.moves, rage: r.rage, gain: 0, boss: true, back: 0 }; }
  /** Cân sức đối thủ theo mức chênh cảnh giới lúc này; ngang nhau thì người ấy dốc hết sức. */
  private weigh(f: Friend, h: Host) { const r = RIVALS[h.id], g = gapOf(h.tu), e = g === 0 ? r.even : undefined, hp = r.fair && veil.on ? (r.fair * BODY[save.realm].might * RANK.deal[clamp(g, -3, 3) + 3]) / bulk(h.tu) : r.hp * (e?.hp ?? 1); f.match(hp, e?.bite ?? 1, true); f.k.wit = e?.wit ?? r.wit; }
  /** Đợi người `b` làm xong việc vừa giao. */
  private *done(b: Being, a: Act): Act { b.begin(a); yield; while (b.doing) yield; }

  private *round(h: Host): Act {
    const { b } = h, r = RIVALS[h.id], L = this.crowd, P = this.player, m = b.m, me = () => Math.atan2(P.pos.x - m.pos.x, P.pos.z - m.pos.z); h.busy(true); L.slash.hue.set(b, r.hue.map(x => 0.12 + x * 0.62) as Hue); if (this.r) void this.brush.load('chinh', this.r);
    try {
      b.begin(null); b.take(null); b.set = true; b.to = null; b.eye = this.eye; b.face = me(); if (h.yes) this.say(h.yes); this.scout(h); let t = 0; while (!this.rings.has(h.id) || t < 0.35) { t += yield; this.scout(h); } const ring = this.rings.get(h.id); if (!ring) { yield* this.speak(['Chỗ này chật quá, để hôm khác nhé.']); return; }
      // ra chỗ đứng trong sân, cách người chơi vài bước, mặt quay về người chơi
      const c = ring.c, u = new V().subVectors(c, P.pos).setY(0), far = u.length(), in_ = ring.r - 2; if (far < 1.5) u.subVectors(m.pos, P.pos).setY(0); u.normalize(); let to = c.clone().addScaledVector(u, clamp(SPAR.gap, Math.max(0, far - in_), far + Math.min(3.2, in_)) - far); if (!L.clear(c, to, c.y)) to = c.clone(); const run = Math.hypot(to.x - m.pos.x, to.z - m.pos.z), face = Math.atan2(P.pos.x - to.x, P.pos.z - to.z), way = run > 1.2 && (run > 9 || !L.clear(m.pos, to.clone(), null)) ? L.route(m.pos, to) : null;
      yield* this.done(b, (function* (): Act { if (way) yield* flight(b, way, face); else if (run > 0.8) { b.face = face; yield* b.wait(0.25); b.take('kiem'); yield* b.leap(to, 0.8 + run * 0.10, 0, 'vut', 'roi'); } b.take('kiem'); b.b.hold('kdung', 6); b.b.pose('kdung', 6); yield* b.wait(0.5); yield* b.turn(me()); })());
      for (t = 0; P.pos.distanceTo(m.pos) > 11 || P.sitting; ) { if (!t) this.say(r.come ?? 'Mời đạo hữu qua bên này.'); t += yield; b.face = me(); if (t > 30) { this.out = 'bo'; break; } }
      if (!this.out) { // chào nhau rồi vào thế
        yield* this.done(b, b.turn(me())); const f = new Fighter(b, GUARD[h.id], this.eye), foe = (this.foe = new Friend(this.kit(h, r), h.tu, f, c, this.arena, this, { yield: () => { this.out ??= 'thang'; }, quit: () => { this.out ??= 'bo'; }, half: () => { this.half(r, f); const up = h.surge?.(); if (up && this.foe) { h.tu = this.foe.lair.rank = up; this.weigh(this.foe, h); } } }));
        this.weigh(foe, h); foe.hp = foe.max; foe.angry = true; this.beasts.lock = foe; // khoá luôn từ lúc chào để máy quay nhìn về phía người ấy
        this.on.card(h.name, r.style, r.open); this.sound.word(h.id); yield* this.done(b, b.salute(6)); this.vital.full(); this.vital.mercy = SPAR.mercy; b.begin(null); b.on = 'dau'; b.to = b.eye = b.peek = null; f.pose('the', 7); foe.on = true; { const g = gapOf(h.tu); this.say(g < 0 ? r.over : g > 1 ? r.under : ''); }
        while (!this.out) { const dt = yield; if (foe.ice > 0) { foe.ice = Math.min(foe.ice, 1.2) - dt; foe.vel.set(0, 0, 0); foe.danger = false; } else foe.think(dt); if (!this.out && this.vital.hp <= this.vital.max * (SPAR.mercy + 0.004)) this.out = 'thua'; }
        this.close(); b.free(); b.take('kiem'); b.set = true; b.eye = this.eye;
      }
      yield* this.out === 'thang' ? this.won(h, r) : this.out === 'thua' ? this.lost(h, r) : this.speak([r.quit]); yield* this.back(h);
    } finally { this.close(); b.b.mien.base = 'thuong'; if (b.on === 'dau') b.free(); b.begin(null); b.eye = null; b.set = false; b.take(null); b.b.hold('dung', 5); b.b.rest_(5); h.busy(false); this.who = null; h.over?.(this.out); }
  }
  /** Xong chuyện thì về lại chỗ của mình. */
  private *back(h: Host): Act {
    const { b, home } = h, m = b.m, L = this.crowd; b.take(null); b.set = false; b.eye = null; yield* this.ground(b); const l = Math.hypot(home.x - m.pos.x, home.z - m.pos.z); if (l < 3.5 && Math.abs(home.y - m.pos.y) < 0.5) return; b.b.hold('dung', 5); b.b.rest_(5); yield* this.done(b, b.wait(0.6)); const to = home.clone();
    if (l < 14 && L.clear(m.pos, to, null)) { yield* this.done(b, b.walkTo(to, 1.35)); return; } const way = L.route(m.pos, home); yield* this.done(b, way ? flight(b, way, b.m.yaw) : b.leap(home, 1.1 + l * 0.05, 2 + l * 0.12));
  }
  /** Thu lại mọi thứ của trận đấu. */
  private awed = false; private blown = false;
  private close() { const f = this.foe; this.vital.mercy = 0; if (!f) return; this.awed = !!f.fright; this.blown = this.awed && f.fright < 11; f.angry = f.danger = false; if (this.beasts.lock === f) this.beasts.lock = null; this.foe = null; this.perils.clear(); }
  /** Còn nửa khí huyết: múa một đường kiếm lấy lại thế, từ đây ra chiêu dày hơn. */
  private half(r: Rival, f: Fighter) {
    const b = f.man, B2 = this.fx.burst, p = b.m.pos.clone(); this.say(r.half); b.b.hold('kthe3', 9); b.b.play([{ t: 0, p: 'kgiau' }, { t: 0.22, p: 'ng0' }, { t: 0.36, p: 'ng1' }, { t: 0.50, p: 'ng2' }, { t: 0.66, p: 'li0' }, { t: 0.80, p: 'li1' }, { t: 0.96, p: 'li2' }, { t: 1.2, p: 'kthe3' }], 1, 15); b.trail = 1.0; this.sound.charge(0.8); this.sound.clang(0.4); this.brush.sigil('chinh', p.clone().setY(p.y + 0.07), 3.4, r.hue, 1.9); B2.petals(p.clone().setY(p.y + 1.1), 46, r.hue, 7, 0.16); B2.flash(p.clone().setY(p.y + 1.1), 5, r.hue, 0.35); this.fx.ring(p.setY(p.y + 0.12), 5, undefined, r.hue);
  }
  /** Đang lơ lửng thì đáp xuống đã. */
  private *ground(b: Being): Act { const m = b.m, y = this.crowd.ground(m.pos.x, m.pos.z, m.pos.y + 1, 90), c = this.rings.get(this.who!.id)!.c, to = m.pos.clone(); if (y === null || y < c.y - 2) to.copy(c); else to.y = y; if (m.pos.y - to.y > 0.5 || Math.hypot(to.x - m.pos.x, to.z - m.pos.z) > 1) yield* this.done(b, b.leap(to, 0.5)); }
  private *won(h: Host, r: Rival): Act {
    const { b } = h, m = b.m, P = this.player; const cow = this.awed, blown = cow && this.blown; this.on.cheer(!cow ? 'Thắng nửa chiêu' : blown ? 'Một chưởng là đủ' : 'Không đánh mà thắng', blown ? 1.1 : 0.9); this.sound.clang(0.8); if (blown) this.sound.thud(1); this.fx.burst.flash(m.pos.clone().setY(m.pos.y + 1.2), 6, GOLD, 0.35); const low = m.pos.y - (this.crowd.ground(m.pos.x, m.pos.z, m.pos.y + 1, 90) ?? m.pos.y) < 0.5;
    if (low) { b.b.mien.base = 'thuong'; b.b.mien.show('ngac', 1.1, 14); b.b.hold('thua', 8); b.b.play([{ t: 0, p: 'chan' }, { t: 0.34, p: 'chan' }, { t: 0.72, p: 'thua' }], 1, 13); this.crowd.air.dust(m.pos, 0.6); let t = 0; while (t < 1.5) { const dt = yield; t += dt; if (blown && t < 0.8) { b.glide(-15 * (1 - t / 0.8) ** 1.4, dt); if (Math.random() < 0.5) this.crowd.air.dust(m.pos, 0.35); } else if (!cow && t < 0.45) b.glide(-3.4 * (1 - t / 0.45), dt); } } else { yield* this.ground(b); this.crowd.air.dust(m.pos, 0.4); b.b.hold('thua', 7); b.b.pose('thua', 7); let t = 0; while (t < 1) t += yield; }
    const d = (save.duel[h.id] ??= [0, 0, 0]), now = Date.now(), first = d[1] < truth() + 1, part = first ? SPAR.first : now - d[2] > SPAR.rest * 1000 ? SPAR.again : 0; d[0]++; if (part) { d[1] = truth() + 1; d[2] = now; } const worth = (REALMS[realmOf(h.tu)].need / REALMS[Math.min(truth(), REALMS.length - 1)].need) * bold(h.tu), s = part ? this.on.gain(Math.min(SPAR.cap, part * worth)) : ''; this.sound.ascend(false); this.on.toast(`Thắng ${h.name}${s ? `, ${s}` : ''}`, 4); this.vital.heal(0.4); this.on.keep();
    if (cow) { yield* this.speak([r.cow ?? r.burst]); return; } yield* this.part(h, r.lost[this.next(`w${h.id}`, r.lost.length)], P);
  }
  private *lost(h: Host, r: Rival): Act {
    const { b } = h, m = b.m, P = this.player; this.on.cheer('Thua nửa chiêu', 0.9); this.sound.clang(0.5); yield* this.ground(b); // mũi kiếm dừng trước ngực người chơi
    b.b.hold('dung_', 14); b.b.play([{ t: 0, p: 'da0' }, { t: 0.18, p: 'dung_' }], 1, 16); b.trail = 0.3; let t = 0; while (t < 1.25) { const dt = yield; t += dt; const g = Math.hypot(P.pos.x - m.pos.x, P.pos.z - m.pos.z) - 1.75; b.face = Math.atan2(P.pos.x - m.pos.x, P.pos.z - m.pos.z); if (g > 0.05 && g < 7 && t < 0.6) b.glide(Math.min(11, g * 14), dt); }
    this.vital.heal(0.5); yield* this.part(h, r.won[this.next(`l${h.id}`, r.won.length)], P);
  }
  /** Đứng sát người chơi quá thì nhún chân lùi lại vài bước cho vừa tầm nói chuyện. */
  private *apart(b: Being, P: Player): Act {
    const m = b.m, d = Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z); if (d > 2.5) return; const a0 = d > 0.2 ? Math.atan2(m.pos.x - P.pos.x, m.pos.z - P.pos.z) : m.yaw + Math.PI, l = 3.3 - d;
    for (const k of [0, 0.7, -0.7, 1.4, -1.4, 2.4, -2.4]) { const to = new V(m.pos.x + Math.sin(a0 + k) * l, m.pos.y, m.pos.z + Math.cos(a0 + k) * l); if (!this.crowd.clear(m.pos, to, null)) continue; b.face = Math.atan2(P.pos.x - m.pos.x, P.pos.z - m.pos.z); yield* this.done(b, b.leap(to, 0.45)); return; }
  }
  /** Lần thứ mấy thì nói bài thứ mấy, lần đầu bắt đầu từ bài đầu. */
  private next(k: string, n: number) { const i = this.count[k] ?? 0; this.count[k] = i + 1; return i % n; }
  /** Chào kết thúc, cất kiếm, bàn lại vài câu. */
  private *part(h: Host, l: string[], P: Player): Act {
    const { b } = h, m = b.m; b.b.hold('kdung', 5); b.b.pose('kdung', 5); let t = 0; while (t < 0.5) t += yield; yield* this.apart(b, P); yield* this.done(b, (function* (): Act { yield* b.turn(Math.atan2(P.pos.x - m.pos.x, P.pos.z - m.pos.z)); yield* b.salute(6); })()); b.take(null); b.b.hold('dung', 5); b.b.pose('dung', 5);
    const moves: PoseName[] = ['giang', 'moi', 'mo', 'tim']; for (const s of l) { let w = this.say(s), n = 0; while (w > 0) { const dt = yield; w -= dt; if ((n -= dt) < 0) { n = 1.3 + Math.random(); if (w > 1) b.b.pose(pick(moves), 4.2); else b.b.rest_(4); } b.face = Math.atan2(P.pos.x - m.pos.x, P.pos.z - m.pos.z); } } b.b.rest_(4);
  }
}
