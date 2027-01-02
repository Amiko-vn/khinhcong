import * as THREE from 'three';
import { clamp, damp } from '../core/noise';
import type { Hue } from '../core/burst';
import type { Sound } from '../core/audio';
import type { Effects } from '../core/fx';
import type { Player } from '../player/controller';
import type { World } from '../world/world';
import { HEAVEN, ISLE } from '../world/wild/regions';
import { FACE, on, PILLAR, PLOTS, RING } from '../world/wild/heaven';
import { bye, flight, herbs, idle, palms, read, stroll, swords, sweep, talk } from '../life/acts';
import { pick, some, type Act as Play, type Being } from '../life/being';
import type { Echo } from '../life/cast';
import type { Life } from '../life/life';
import type { LookName } from '../life/looks';
import type { PoseName } from '../life/poses';
import type { Host } from '../life/spar';
import { HIDE } from '../play/hide';
import { guest, save, truth, veil } from '../play/save';
import { Dialog } from './dialog';
import { ACCEPT, Act, AGAIN, ALIAS, AWE, BASKET, BULLY, CALL, CHORES, COURT, CROWD, ENTRY, GOSSIP, HERB, LEAD, lines, MEMBERS, MULL, NAMES, OFFER, PAID, RANKS, RETRY, ROCK, ROUNDS, SIGN, SORRY, SURGE, SWEPT, TESTED, type Face, type Know, type Step, type Who } from './lore';
import { Pillar } from './pillar';
import { Troop } from '../sect/rider';
import { Boulder, Leaves } from './props';

const V = THREE.Vector3, UP = new V(0, 1, 0), A = new V(), JADE: Hue = [0.45, 1.05, 1.35], GOLDEN: Hue = [1.7, 1.15, 0.42], VIOLET: Hue = [1.05, 0.55, 1.75];
const flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z), yawTo = (a: THREE.Vector3, b: THREE.Vector3) => Math.atan2(b.x - a.x, b.z - a.z);
/** `near`: đứng gần chừng này mét thì bắt chuyện được; `leave`: đi xa hơn thì thôi nói; `sight`: cách người chơi xa hơn chừng này thì cứ đặt thẳng sang chỗ mới, khỏi phải bay; `swipe`: gần đống lá cỡ này thì quét được; `sees`: bộc phát trong tầm này thì cả cung biết; `part`: người chơi cách đài xa chừng này thì khán giả mới giải tán. */
const COURTLY = { near: 3.7, leave: 12, sight: 85, swipe: 2.7, sees: 60, gain: 0.25, part: 150 };
/** Đo linh căn: dồn khí thì dâng, buông ra thì lắng; `band`: giữ trong khoảng này, đủ `hold` giây thì xong; lâu quá `limit` giây thì thôi. */
const TEST = { band: [1.5, 2.5], hold: 4, limit: 45, up: 3.4, down: 2.6, drag: 1.5, gust: [0.9, 2.1] };
/** Một người của Thiên Cung. `at`, `yaw`: chỗ của người ấy lúc này; `live`: ở chỗ ấy thì làm gì; `held`: đang diễn một cảnh; `chat`: đang trò chuyện. */
interface Soul { b: Being; name: string; role: string; tu: number; id?: Who; at: THREE.Vector3; yaw: number; live: (s: Soul) => Play; held: boolean; chat: boolean }
/** Việc bên ngoài cần gọi tới. `duel`: mở một trận tỉ thí; `push`: phím dồn khí có đang giữ không. */
export interface Hooks { toast(s: string, t?: number): void; gain(part: number): string; keep(): void; /** Trồng linh thảo lên mấy luống ở Bách Thảo Nhai: x, cao, z, cỡ, hướng, loài. */ plant(l: number[][]): void; kick(k: number): void; slow(t: number): void; card(name: string, title: string, say?: string): void; duel(h: Host): void; push(): boolean; }
/** Chỗ đứng: đảo, x, cao, z trong khung của đảo ấy, hướng mặt (không ghi thì nhìn vào giữa đài). */
type Spot = [number, number, number, number, number?];
type Live = (s: Soul) => Play;
const LOOK: Record<Who, LookName> = { ngu: 'tcnguu', nghiem: 'tcnghiem', dao: 'tcdao', trieu: 'tctrieu', tuyet: 'tctuyet', phong: 'tcphong', cung: 'tccung' };
const MAT = new THREE.Matrix4(), SIZE = new THREE.Vector3();
const ring = on(ISLE.dai, 0, RING.h, RING.z), pole = on(ISLE.tiep, 0, PILLAR.h, PILLAR.z);
/** Ghế trên khán đài: bên trái (1) hay phải (-1), hàng thứ mấy, lệch khỏi chính giữa bao nhiêu radian. */
const seat = (side: number, row: number, t: number): Spot => { const a = (side * Math.PI) / 2 + t, r = RING.seat + (row + 0.45) * RING.step[0]; return [ISLE.dai, Math.sin(a) * r, (row + 1) * RING.step[1] + 0.1, RING.z + Math.cos(a) * r]; };
const PILES: Spot[] = [[ISLE.ngoai, -6, 0.08, 15], [ISLE.ngoai, 6.5, 0.08, 18], [ISLE.ngoai, 7.5, 0.08, 2.5], [ISLE.ngoai, -4.5, 0.08, -8], [ISLE.ngoai, -17, 0.08, 9], [ISLE.ngoai, 3, 0.08, -14]];

/** Cửu Thiên Thiên Cung: người trong cung, chuyện giấu tu vi vào làm đệ tử ngoại môn, và đại tỷ thí. */
export class Court {
  readonly group = new THREE.Group(); readonly souls: Soul[] = []; readonly dialog: Dialog; near: Who | null = null; murmur: { name: string; text: string } | null = null;
  /** Đang đo linh căn: dâng tới vạch thứ mấy, đã giữ được mấy giây. */ test: { t: number; level: number; v: number; held: number; gust: number; push: number } | null = null;
  private who = {} as Record<Who, Soul>; private cast: Soul[] = []; private scene: Play | null = null; private ready = false; private stage = ''; private leaves: Leaves; private boulder: Boulder; private pillar: Pillar; private kit: [THREE.WebGLRenderer, THREE.Camera, THREE.Scene, THREE.WebGLRenderTarget] | null = null;
  private eye = new V(); private wait = 0; private line: { name: string; text: string }[] = []; private idleT = 8; rock: { t: number; open: boolean } | null = null; private bout = false; private shown = false; private lost = false; private venue = false; private aim: THREE.Vector3 | null = null; private aimT = 0; private t = 0;
  constructor(private world: World, private player: Player, private sound: Sound, private fx: Effects, private life: Life, private call: Hooks) {
    this.dialog = new Dialog(id => sound.word(id)); const hide = (b: Being) => { b.a.hide = true; return b; }, soul = (b: Being, name: string, role: string, tu: number, id?: Who): Soul => ({ b: hide(b), name, role, tu, id, at: new V(), yaw: 0, live: this.stand, held: false, chat: false });
    (Object.keys(MEMBERS) as Who[]).forEach((id, i) => { const m = MEMBERS[id]; this.souls.push((this.who[id] = soul(life.add(LOOK[id], 0.17 + i * 0.113, id === 'phong' ? 1.02 : 1), m.name, m.role, m.tu, id))); });
    NAMES.forEach((n, i) => { const girl = i % 2 === 1, inner = i > 5, seed = 0.23 + i * 0.0691; this.souls.push(soul(life.add(inner ? (girl ? 'tcyen' : 'tcnam') : girl ? 'tcnu' : 'tcngu', seed, 0.97 + ((seed * 13) % 1) * 0.06), n, inner ? 'Nội môn đệ tử' : 'Ngoại môn đệ tử', inner ? 1 + ((seed * 7.3) % 1) * 1.4 : 0.1 + ((seed * 7.3) % 1) * 0.8)); });
    this.leaves = new Leaves(PILES.map(p => on(p[0], p[1], p[2], p[3]))); this.boulder = new Boulder(world.wild.stone); this.pillar = new Pillar(pole, FACE[ISLE.tiep]); this.group.add(this.leaves.mesh, this.boulder.group, this.pillar.group, this.steel); this.group.visible = false; this.venue = save.court.act === Act.Called && save.court.end !== 'som';
  }
  start(r: THREE.WebGLRenderer, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget) { this.kit = [r, cam, scene, rt]; }

  // ---- ai ở đâu, làm gì ----
  /** Đang là ngày đại tỷ thí: cả cung kéo ra Đăng Tiên Đài. */
  private get fair() { return save.court.act === Act.Contest || (save.court.act > Act.Contest && this.venue); }
  private stand: Live = s => idle(s.b, some(5, 11), ['nghi', 'ngong', 'ao1', 'ao2', 'dung']);
  private walk: Live = s => stroll(s.b, this.life.spot, s.at, 6);
  private drill: Live = function* (this: Court, s: Soul): Play { s.b.face = s.yaw; yield* s.b.turn(s.yaw); yield* swords(s.b, 1); yield* this.stand(s); }.bind(this);
  private form: Live = function* (this: Court, s: Soul): Play { yield* s.b.turn(s.yaw); yield* palms(s.b); yield* this.stand(s); }.bind(this);
  private page: Live = s => read(s.b, some(20, 40));
  private broom: Live = s => sweep(s.b, this.life.spot, s.at, 5, some(30, 60));
  private pluck: Live = s => herbs(s.b, [-2.6, 0, 2.6].map(x => on(ISLE.thao, -9 + x, 0.3, 4.3 + x * -0.2)), some(40, 70));
  /** Ngồi khán đài: mắt theo trận đấu, lâu lâu chống cằm, che tay, thì thầm. */
  private watch: Live = function* (this: Court, s: Soul): Play { const b = s.b; b.eye = this.focus; b.set = true; try { yield* b.turn(s.yaw); for (let n = 3; n > 0; n--) { const p = pick(['dung', 'khep', 'nghi', 'ao1', 'che', 'nang', 'dung'] as PoseName[]); b.b.hold(p, 3); b.b.pose(p, 3); yield* b.wait(some(3, 8)); } } finally { b.eye = null; b.set = false; b.b.rest_(4); } }.bind(this);
  private focus = ring.clone().setY(ring.y + 1.3);
  /** Việc và chỗ của từng người theo hồi đang diễn. */
  private post(s: Soul, i: number): [Spot, Live] {
    const q = save.court, F = this.fair, { tiep, ngoai, dai, thao, van, cung } = ISLE;
    switch (s.id) {
      case 'ngu': return F ? [[dai, -8.5, 0.12, 17.6], this.watch] : q.act === Act.Guest ? [[tiep, 3.4, 0.12, 22.2, 0.15], this.stand] : [[ngoai, 4.2, 0.1, 11, 0], q.act === Act.Chores && !q.told ? this.stand : this.walk];
      case 'nghiem': return F ? [[dai, 0, RING.h, 6.5, 0], this.stand] : [[tiep, 3.6, PILLAR.h, -8.8, 0.25], this.stand];
      case 'dao': return F ? [seat(1, 0, -0.3), this.watch] : [[thao, -9, 0.1, 5.6, Math.PI], this.pluck];
      case 'trieu': return F ? [[dai, 12.5, 0.12, 16.2], this.watch] : [[cung, 9, 0.12, 78, 0.4], this.stand];
      case 'tuyet': return F ? [[dai, 15.2, 0.12, 13.4], this.watch] : [[dai, 0, RING.h, RING.z, 0], this.drill];
      case 'phong': return F ? [[dai, 9.6, 0.12, 18.6], this.watch] : q.act === Act.Done ? (q.mercy === 2 ? [[ngoai, -5, 0.1, 13, 0], this.broom] : q.mercy === 1 ? [[ngoai, -8, 0.1, 6, 0], this.drill] : [[ngoai, -4, 0.1, 17, 0], this.stand]) : [[cung, 6.4, 0.12, 80, 0.2], this.stand];
      case 'cung': return F ? [[dai, 0, 3.6, -42.5, 0], this.watch] : [[van, 2, 0.12, 9, 0], q.act === Act.Called ? this.stand : this.page];
    }
    if (F) { const side = i % 2 ? 1 : -1, k = i >> 1; return [seat(side, [0, 0, 1, 1, 2, 0, 1][k], [-0.52, 0.16, -0.18, 0.42, 0.05, 0.6, -0.62][k] + (side > 0 ? 0 : 0.09)), this.watch]; }
    return ([[[ngoai, -10.4, 0.1, 0.5, -1.57], this.form], [[ngoai, 11.5, 0.1, 10, 1.4], this.walk], [[ngoai, -15, 0.1, -9, 0.4], this.walk], [[tiep, -9, 0.12, 14, 1.2], this.stand], [[tiep, -7.4, 0.12, 14.8, -2], this.stand], [[tiep, 12, 0.12, 6, -1], this.walk],
      [[tiep, -4.6, 0.12, 25, 0], this.stand], [[cung, -14, 0.12, 74, 0], this.drill], [[cung, -18, 0.12, 74, 0], this.drill], [[cung, -14, 0.12, 69, 0], this.drill], [[cung, -18, 0.12, 69, 0], this.drill], [[cung, 16, 0.12, 70, -0.6], this.walk], [[van, -7, 0.12, 24, 0], this.stand], [[dai, -14, 0.12, 24, 2.5], this.walk]] as [Spot, Live][])[i];
  }
  /** Hồi vừa đổi: định lại chỗ của mọi người. `hard`: đặt thẳng vào chỗ. */
  private arrange(hard = false) {
    this.souls.forEach((s, i) => { const [p, live] = this.post(s, i - 7); s.at.copy(on(p[0], p[1], p[2], p[3])); s.yaw = p[4] === undefined ? yawTo(s.at, ring) : FACE[p[0]] + p[4]; s.live = live; s.tu = s.id ? MEMBERS[s.id].tu : s.tu; if (hard) { s.held = s.chat = false; s.b.a.hide = false; s.b.put(s.at, s.yaw); } else if (!s.held && !s.chat && s.b.on !== 'kiem' && s.b.on !== 'nhay') s.b.begin(null); });
    const q = save.court; if (hard) this.leaves.lay(q.leaves); this.pillar.broken = q.stone === 2 && q.act > 0;
  }
  /** Xa chỗ của mình thì về chỗ; ở đúng chỗ rồi thì làm việc của mình. */
  private daily() {
    const P = this.player.pos; for (const s of this.souls) {
      const b = s.b; if (s.held || s.chat || b.doing) continue; const l = flat(b.m.pos, s.at) + Math.abs(b.m.pos.y - s.at.y) * 2;
      if (l > 9) { if (b.m.pos.distanceTo(P) > COURTLY.sight && s.at.distanceTo(P) > COURTLY.sight) b.put(s.at, s.yaw); else b.begin(this.go(b, s.at, s.yaw, 1.5)); } else if (l > 1.2 && (s.live === this.stand || s.live === this.watch || s.live === this.drill || s.live === this.form)) b.begin(this.go(b, s.at, s.yaw)); else b.begin(s.live(s));
    }
  }
  /** Tới `to`: gần thì đi bộ, xa hay vướng thì ngự kiếm. */
  private *go(b: Being, to: THREE.Vector3, yaw: number, pace = 1.25): Play {
    const m = b.m, l = flat(m.pos, to); if (b.on === 'kiem') { const way = this.life.route(m.pos, to) ?? { from: m.pos.clone(), to: to.clone().setY(to.y + 0.34), dir: 0, R: 0, high: 12, T: 3 + l / 12 }; yield* flight(b, way, yaw); return; }
    if (l < 0.4 && Math.abs(m.pos.y - to.y) < 0.5) { yield* b.turn(yaw); return; } if (l < 15 && this.life.clear(m.pos, to.clone(), null)) { yield* b.walkTo(to, pace, undefined, yaw); yield* b.turn(yaw); return; }
    const way = l > 7 ? this.life.route(m.pos, to) : null; b.face = yaw; yield* way ? flight(b, way, yaw) : b.leap(to, 1.2 + l * 0.1, 0.7 + l * 0.05); yield* b.turn(yaw);
  }

  // ---- trò chuyện ----
  private know(): Know { const q = save.court, t = truth(), member = q.act > 0, face: Face = veil.on ? (save.realm <= (member ? 2 : ENTRY) ? 'low' : 'mid') : t >= HIDE.from ? 'high' : 'weak'; return { face, act: q.act, name: q.name || ALIAS[0], realm: save.realm, call: t > 4 ? 'Tiền bối' : t === 4 ? 'Đạo hữu' : 'Tiểu hữu', met: 0, stone: q.stone, rock: q.rock, leaves: q.leaves === 63, basket: q.basket, wins: q.wins, end: q.end, mercy: q.mercy }; }
  get talk() { return this.dialog.talk; } get text() { return this.dialog.text; } get last() { return this.dialog.last; } get choices() { return this.dialog.choices; }
  /** Người đang nói. */ get speaker() { const T = this.talk; return T ? this.who[T.id] : null; }
  /** Nhìn về đâu: người đang nói chuyện cùng, cột đá, hay tảng đá đang rơi. */
  get facing() { const T = this.talk; if (this.rock) return this.boulder.p; if (this.test) return this.test.t < 1.6 ? pole : null; if (T && T.age < 1.6) return T.at(); return this.aimT > 0 ? this.aim : null; }
  private head = (s: Soul) => () => A.copy(s.b.m.pos).setY(s.b.m.pos.y + 1.5).clone();
  private open(host: Who, steps: Step[], cast: Who[] = [host], end: (() => void) | null = null) {
    this.release(); const D = this.dialog; this.cast = cast.map(w => this.who[w]); D.open(host, steps, this.head(this.who[host]), end); if (!D.talk) return;
    for (const s of this.cast) { s.chat = true; if (s.b.on !== 'kiem' && s.b.on !== 'nhay') s.b.begin(talk(s.b, () => this.eye, () => D.talk?.id === s.id && D.saying)); }
  }
  private release() { for (const s of this.cast) { s.chat = false; if (!s.held && s.b.on === 'dat') s.b.begin(save.court.act < Act.Called && (s.id === 'trieu' || s.id === 'phong') ? null : bye(s.b, () => this.eye)); } /* hai vị ấy không chào ngoại môn bao giờ */ this.cast = []; }
  /** Cảnh diễn có lời thoại: mở lên rồi đợi nghe hết. Trả về người chơi có nghe hết không. */
  private *converse(host: Who, steps: Step[], cast: Who[] = [host]): Generator<undefined, boolean, number> { let done = false; this.open(host, steps, cast, () => { done = true; }); while (this.talk) yield; return done; }
  leave() { if (!this.dialog.talk) return; this.dialog.talk = null; this.release(); }
  choose(i: number) { this.dialog.choose(i); if (!this.dialog.talk) this.release(); }
  private pile() { const q = save.court; if (q.act !== Act.Chores || !q.told || this.scene) return -1; const P = this.player.pos; return this.leaves.at.findIndex((c, k) => !(q.leaves & (1 << k)) && flat(c, P) < COURTLY.swipe && Math.abs(c.y - P.y) < 2); }
  /** Dòng nhắc phía trên thanh khí. */
  say() { if (!this.ready || this.talk) return ''; if (this.test) return 'G Giữ để dồn khí, buông ra cho lắng. Dừng ở vạch thứ hai'; if (this.rock) return this.rock.open ? 'G Âm thầm ra tay' : ''; if (this.pile() >= 0) return 'G Phẩy tay áo quét lá'; return this.near ? `G Trò chuyện với ${this.who[this.near].name}` : ''; }
  get able() { return this.ready && (!!this.near || !!this.talk || !!this.test || !!this.rock || this.pile() >= 0); }
  press() {
    if (this.test) return; if (this.rock) { if (this.rock.open) this.strike(); return; } if (this.talk) { this.dialog.next(); if (!this.dialog.talk) this.release(); return; }
    const k = this.pile(); if (k >= 0) { this.swipe(k); return; } if (this.near && !this.scene) this.greet(this.near);
  }
  private greet(w: Who) {
    const q = save.court, k = this.know(); k.met = q.met[w] ?? 0; q.met[w] = k.met + 1; const low = k.face === 'low', open = (s: Step[], end: (() => void) | null = null, cast?: Who[]) => this.open(w, s, cast, end);
    if (w === 'nghiem') {
      if (q.act === Act.Guest && low) { open([{ q: SIGN.call, a: ALIAS, pick: i => { q.name = ALIAS[i]; return SIGN.a[i]; } }, ...SIGN.rule], () => this.begin_(this.exam())); return; }
      if (q.act === Act.Contest && low) { if (q.wins > 2) { this.begin_(this.triumph()); return; } const n = q.wins, go = () => this.begin_(this.match(n)); let yes = !this.lost; open(this.lost ? RETRY(MEMBERS[ROUNDS[n]].name, () => { yes = true; }) : CALL(q.name, n), () => { if (yes) go(); }); return; }
      if (q.act === Act.Done) { open([...lines(w, k), { q: AGAIN.q, a: AGAIN.a, pick: i => (i ? AGAIN.no : (this.again = true, AGAIN.yes)) }], () => { if (this.again) this.anew(); }); return; }
    }
    if (w === 'ngu' && low && q.act === Act.Chores) { if (!q.told) { open(CHORES, () => { q.told = true; this.call.keep(); this.call.toast('Quét sáu đống lá, lấy giỏ linh thảo', 3.4); }); return; } if (k.leaves && k.basket) { open(PAID, () => this.begin_(this.bully())); return; } }
    if (w === 'ngu' && low && q.act === Act.Bully) { open(MULL(() => { this.signed = true; }), () => this.enlist()); return; }
    if (w === 'dao' && low && q.act === Act.Chores && q.told && !q.basket) { if (q.rock) open(BASKET(q.rock), () => this.carry_()); else open(HERB, () => this.begin_(this.cliff())); return; }
    if (w === 'cung' && q.act === Act.Called) { open(OFFER(k), () => this.reward()); return; }
    if (w === 'phong' && q.act === Act.Done && !q.mercy) { open(SORRY(k, m => { q.mercy = m; }), () => this.settled()); return; }
    open(lines(w, k), w === 'ngu' && q.act === Act.Guest && k.face === 'high' ? () => this.call.toast('[L] giấu tu vi từ Trúc Cơ trở xuống thì dự khảo hạch được', 4.2) : null);
  }
  private again = false; private signed = false;
  /** Đóng vai lại từ đầu; quà thì chỉ nhận một lần. */
  private anew() { this.again = false; const paid = save.court.paid, met = save.court.met; save.court = guest(); save.court.paid = paid; save.court.met = met; this.venue = this.parting = this.lost = this.shown = false; this.arrange(); this.leaves.lay(0); this.call.keep(); this.call.toast('Giấu tu vi rồi tới gặp Nghiêm trưởng lão để ghi danh lại', 4); }
  private enlist() { if (!this.signed) return; this.signed = false; const q = save.court; q.act = Act.Contest; q.wins = 0; this.lost = this.parting = false; this.venue = true; this.arrange(); this.call.keep(); this.sound.chime(3); this.call.toast('Đã ghi tên. Đại tỷ thí mở ở Đăng Tiên Đài', 4); }
  /** Xong ngày đại tỷ thí: người chơi còn đứng ở đài thì mọi người nán lại, đi xa rồi mới ai về chỗ nấy. */
  private parting = false; private disperse() { if (this.venue && flat(this.player.pos, ring) < COURTLY.part) { this.parting = true; return; } this.parting = this.venue = false; this.arrange(); }
  private settled() { this.call.keep(); this.disperse(); if (save.court.mercy === 2) this.call.toast('Ngoại môn có thêm người quét sân', 3.4); }
  private carry_() { const q = save.court; q.basket = true; this.call.keep(); this.sound.chime(2); this.call.toast(q.leaves === 63 ? 'Nhận giỏ linh thảo. Về gặp Ngô Đại Ngưu' : 'Nhận giỏ linh thảo', 3); }
  private reward() {
    const q = save.court, s = q.paid ? '' : this.call.gain(COURTLY.gain); q.act = Act.Done; q.paid = true; this.call.keep(); this.sound.ascend(true); this.fx.ring(this.player.pos.clone().setY(this.player.pos.y + 0.3), 7, undefined, true); this.call.card(RANKS[2], COURT, s && s[0].toUpperCase() + s.slice(1)); if (!this.scene && this.venue && !q.mercy) this.begin_(this.sorry());
    else if (!this.scene) this.disperse();
  }

  // ---- các cảnh ----
  private begin_(s: Play) { if (this.scene) this.cut(); this.scene = s; }
  /** Dừng cảnh đang diễn. */
  private cut() { const s = this.scene; this.scene = null; s?.return(); for (const o of this.souls) o.held = false; this.test = null; this.rock = null; this.boulder.hide(); this.pillar.lit = 0; this.line.length = 0; }
  private hold(...l: Who[]) { for (const w of l) { const s = this.who[w]; s.held = true; if (s.b.on !== 'nhay') s.b.begin(null); } } private free(...l: Who[]) { for (const w of l) this.who[w].held = false; }
  private *done(b: Being, a: Play): Play { b.begin(a); yield; while (b.doing) yield; }
  private *pause(t: number): Play { while (t > 0) t -= yield; }
  private voice(name: string, text: string, id?: Who) { this.murmur = { name, text }; this.wait = 1.5 + text.length * 0.05; this.sound.word(id ?? 'mon'); } private tell(w: Who, s: string) { this.voice(MEMBERS[w].name, s, w); }
  /** Xếp hàng mấy câu xì xào, mỗi câu của một người khác nhau. */
  private crowd(l: string[]) { const near = this.souls.filter(s => !s.id && s.b.m.pos.distanceTo(this.player.pos) < 60).sort(() => Math.random() - 0.5); if (near.length) l.forEach((text, i) => this.line.push({ name: near[i % near.length].name, text })); }

  /** Đo linh căn. */
  private *exam(): Play {
    const q = save.court, ng = this.who.nghiem, T = (this.test = { t: 0, level: 0, v: 0, held: 0, gust: 2.2, push: 0 }), P = this.player; this.hold('nghiem'); ng.b.eye = pole.clone().setY(pole.y + 2.6); ng.b.face = yawTo(ng.b.m.pos, pole); this.pillar.broken = false; this.pillar.lit = 1; this.sound.charge(1.4); let out = 0;
    try {
      while (!out) {
        const dt = yield; if (flat(P.pos, pole) > 16) { this.tell('nghiem', 'Chưa đo xong mà đã bỏ đi. Muốn thi thì quay lại đây.'); return; } T.t += dt; const on_ = this.call.push(); T.push += ((on_ ? 1 : 0) - T.push) * damp(9, dt);
        if ((T.gust -= dt) < 0) { T.gust = some(TEST.gust[0], TEST.gust[1]) * (T.held > 2 ? 0.7 : 1); T.v += (Math.random() < 0.62 ? 1 : -1) * some(0.7, 1.5); } // tu vi thật lớn quá, khí cứ chực trào ra
        T.v += ((on_ ? TEST.up : -TEST.down) - T.v * TEST.drag) * dt; T.level = Math.max(0, T.level + T.v * dt); if (!T.level) T.v = Math.max(0, T.v); this.pillar.level = T.level; const good = T.level > TEST.band[0] && T.level < TEST.band[1]; T.held = clamp(T.held + (good ? dt : -dt * 1.6), 0, TEST.hold);
        if (on_ && Math.random() < dt * 40) { const o = P.pos.clone().setY(P.pos.y + 1.2), to = pole.clone().setY(pole.y + 1 + T.level); this.fx.mote(o.add(new V(some(-0.3, 0.3), some(-0.2, 0.3), some(-0.3, 0.3))), to.sub(o).multiplyScalar(1.5), 0.05, 0.6, JADE); }
        if (T.held >= TEST.hold) out = 1; else if (T.level >= 5) out = 2; else if (T.t > TEST.limit) out = 3;
      }
      this.test = null; q.stone = out; const top = pole.clone().setY(pole.y + 4); if (out === 2) { this.pillar.level = 5; this.pillar.broken = true; this.fx.burst.flash(top, 9, GOLDEN, 0.5); this.fx.burst.pillar(pole.clone(), 70, 3.4, GOLDEN, 1.2); for (const r of [5, 12, 22]) this.fx.ring(pole.clone().setY(pole.y + 0.1), r, undefined, true); this.fx.puff(pole.clone().setY(pole.y + 0.4), 26, { v: 7, up: 1.4, size: 0.9, a: 0.3 }); this.sound.thunder(0.7, 0); this.sound.clang(0.9); this.call.kick(1); this.call.slow(0.9); } else { this.fx.burst.flash(top.setY(pole.y + 2.2), 3.4, JADE, 0.4); this.sound.chime(4); }
      yield* this.pause(out === 2 ? 1.5 : 0.8); ng.b.eye = null; if (!(yield* this.converse('nghiem', [...TESTED[out], ...ACCEPT]))) { q.stone = 0; this.pillar.broken = false; return; }
      q.act = Act.Chores; this.call.keep(); this.call.card(RANKS[1], `${q.name}, ${COURT}`); this.sound.ascend(false); const ngu = this.who.ngu; this.hold('ngu'); this.arrange(); ngu.b.eye = this.eye; yield* this.pause(1.6); this.tell('ngu', LEAD); yield* this.pause(1.4); ngu.b.eye = null; this.pillar.lit = 0;
    } finally { ng.b.eye = null; this.test = null; this.pillar.lit = 0; this.pillar.level = 0; this.free('nghiem', 'ngu'); }
  }
  /** Phẩy tay áo: cả đống lá bay khỏi sân. */
  private swipe(k: number) {
    const q = save.court, c = this.leaves.at[k], P = this.player; q.leaves |= 1 << k; this.leaves.blow(k, A.subVectors(c, P.pos).setY(0)); P.yaw = yawTo(P.pos, c); this.sound.whoosh(0.9); this.fx.puff(c.clone(), 9, { v: 3, up: 1.1, size: 0.7, a: 0.12, dir: new V().subVectors(c, P.pos).setY(0).normalize().multiplyScalar(3) }); P.gather(c); let n = 0; for (let i = 0; i < 6; i++) n += (q.leaves >> i) & 1;
    this.call.toast(n < 6 ? `${SWEPT[n - 1]} (${n}/6)` : `${SWEPT[5]}${q.basket ? '. Về gặp Ngô Đại Ngưu' : ''}`, 2.4); if (n === 6) this.sound.chime(3); this.call.keep(); const near = this.souls.find(s => !s.id && s.b.m.pos.distanceTo(P.pos) < 16); if (n === 2 && near) this.line.push({ name: near.name, text: 'Ơ, lá đâu hết rồi? Ta vừa định quét mà.' }); if (n === 5) this.line.push({ name: MEMBERS.ngu.name, text: 'Đệ mượn chổi ở đâu đấy? …Chổi vẫn dựng ở kia mà?' });
  }

  /** Chân vách ở Bách Thảo Nhai: chỗ đất phẳng cuối cùng trước khi vách dựng lên. */
  private ledge() {
    const f = HEAVEN[ISLE.thao], c = on(ISLE.thao, 0, 0, 0), g = f.crag![0], dir = new V(g[0], 0, g[1]).normalize(), y = f.top; let foot = c.clone().addScaledVector(dir, 12), top = foot.clone(); foot.y = y; top.y = y + 15;
    for (let d = 9; d < 44; d += 0.5) { const p = c.clone().addScaledVector(dir, d), h = this.life.ground(p.x, p.z, y + 90, 120); if (h === null) break; if (h - y < 0.55 && h - y > -0.6 && top.y === y + 15) foot.set(p.x, h, p.z); else if (h > y + 13) { top.set(p.x, h + 1.4, p.z); break; } } foot.addScaledVector(dir, -1.6); foot.y = this.life.ground(foot.x, foot.z, y + 6, 12) ?? y; return { foot, top, dir };
  }
  /** Đá lở: âm thầm ra tay, hoặc đứng nhìn người ta tự né. */
  private *cliff(): Play {
    const q = save.court, s = this.who.dao, b = s.b, { foot, top, dir } = this.ledge(), B = this.fx.burst; this.hold('dao'); try {
      yield* this.done(b, this.go(b, foot, Math.atan2(dir.x, dir.z), 1.5)); b.take('gio'); b.set = true; b.b.hold('bung', 5); for (let i = 0; i < 2; i++) { b.b.play([{ t: 0, p: 'hai1' }, { t: 0.95, p: 'hai1' }, { t: 1.5, p: 'hai2' }, { t: 1.95, p: 'hai2' }], 1, 4.4); yield* this.pause(2.2); }
      for (let t = 0; flat(this.player.pos, foot) > 34 && t < 40; ) t += yield; // đợi người chơi lại gần
      b.b.play([{ t: 0, p: 'hai1' }, { t: 3, p: 'hai1' }], 1, 4.4); this.boulder.show(top); this.rock = { t: 0, open: false }; this.sound.thunder(0.35, 0); this.call.kick(0.5); this.fx.puff(top.clone(), 14, { v: 2.5, up: 0.4, size: 1, a: 0.3 }); const from = top.clone(), head = foot.clone().setY(foot.y + 1.9), R = this.rock, p = this.boulder.p, v = new V(); let hit = false;
      const T = 1.25; while (R.t < T && !this.struck) { const dt = yield; const was = R.t; R.t += dt; if (was < 0.42 && R.t >= 0.42) { R.open = true; this.call.slow(2.6); b.eye = p; b.b.pose('che', 7); this.sound.charge(0.6); } const u = clamp(R.t / T, 0, 1); v.copy(p); p.lerpVectors(from, head, u); p.y = from.y + (head.y - from.y) * u * u * (1.25 - 0.25 * u) + Math.sin(u * 3.14) * 0.9; v.subVectors(p, v).divideScalar(Math.max(dt, 1e-3)); this.boulder.r.x += dt * 2.4; this.boulder.r.z += dt * 1.3; if (Math.random() < dt * 30) this.fx.puff(p.clone(), 1, { v: 1, up: 0.2, size: 0.7, a: 0.2 }); }
      hit = this.struck; this.struck = false; this.rock = null; if (hit) { q.rock = 1; const o = this.player.pos.clone().setY(this.player.pos.y + 1.25); B.arc(() => o, () => p, 0.05, GOLDEN, 0.16, 0.04); B.flash(p.clone(), 5, GOLDEN, 0.25); this.boulder.burst(v, foot.y, true); this.fx.puff(p.clone(), 30, { v: 5, up: 0.5, size: 1.5, a: 0.34, life: 1.4 }); this.sound.thud(1); this.sound.clang(0.35); this.call.kick(0.7); b.b.pose('che', 7); yield* this.pause(1.3); this.tell('dao', ROCK.saved); } else {
        q.rock = 2; this.tell('dao', ROCK.missed); const to = foot.clone().addScaledVector(dir, -3.4); to.y = this.life.ground(to.x, to.z, foot.y + 2, 6) ?? foot.y; b.face = Math.atan2(dir.x, dir.z); void b.begin(b.leap(to, 0.7)); yield* this.pause(0.12); this.boulder.p.copy(foot).setY(foot.y + 0.9); this.boulder.burst(new V(0, 2, 0), foot.y, false); this.fx.puff(foot.clone().setY(foot.y + 0.3), 34, { v: 8, up: 1, size: 1.5, a: 0.34, life: 1.4 }); this.sound.thud(1.2); this.sound.thunder(0.3, 0); this.call.kick(1); }
      this.call.keep(); b.eye = null; yield* this.pause(1.9); b.set = false; b.b.rest_(4); yield* this.done(b, b.turn(yawTo(b.m.pos, this.player.pos))); if (flat(b.m.pos, this.player.pos) > 6 && flat(b.m.pos, this.player.pos) < 40) { const d = new V().subVectors(b.m.pos, this.player.pos).setY(0).normalize().multiplyScalar(2.6).add(this.player.pos); yield* this.done(b, this.go(b, d, yawTo(d, this.player.pos), 1.5)); }
      if (flat(b.m.pos, this.player.pos) < 9 && (yield* this.converse('dao', BASKET(q.rock)))) this.carry_();
    } finally { b.eye = null; b.set = false; b.take(null); this.rock = null; this.struck = false; this.free('dao'); }
  }
  private struck = false; private strike() { this.struck = true; }

  /** Một chỗ cách người chơi chừng `r` mét, đứng vừa tầm nói chuyện; `a`: lệch bao nhiêu so với hướng `yaw`. */
  private beside(yaw: number, r: number, list: number[]) { const P = this.player.pos, y = this.life.ground(P.x, P.z, P.y + 1, 30) ?? P.y, o = new V(P.x, y, P.z); for (const a of list) { const to = new V(o.x + Math.sin(yaw + a) * r, y, o.z + Math.cos(yaw + a) * r); if (this.life.clear(o, to, null) && !this.souls.some(s => !s.held && flat(s.b.m.pos, to) < 1.5 && Math.abs(s.b.m.pos.y - to.y) < 2)) return to; } return new V(o.x + Math.sin(yaw) * r, y, o.z + Math.cos(yaw) * r); }
  /** Triệu Kim Hổ và Tiêu Cảnh Thần ngự kiếm tới sân ngoại môn. */
  private *bully(): Play {
    const q = save.court, P = this.player, two: Who[] = ['trieu', 'phong'], yaw = FACE[ISLE.ngoai] + 0.2; this.hold(...two, 'ngu'); this.who.ngu.b.eye = this.eye; try {
      const a = this.beside(yaw, 3.1, [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 3]), c = this.beside(yawTo(P.pos, a), 4.3, [0.42, -0.42, 0.7, -0.7]); this.aim = a.clone().setY(a.y + 5); this.aimT = 1.2;
      two.forEach((w, i) => { const b = this.who[w].b, to = i ? c : a, from = to.clone().add(new V(Math.sin(yaw + i * 0.1) * (74 + i * 7), 26, Math.cos(yaw + i * 0.1) * (74 + i * 7))); b.begin(null); b.m.pos.copy(from); b.f.put(from, yaw + Math.PI); b.aloft(); b.begin(flight(b, { from, to: to.clone().setY(to.y + 0.34), dir: 0, R: 0, high: 3, T: 5.2 + i * 0.7 }, yawTo(to, P.pos))); });
      for (let t = 0; two.some(w => this.who[w].b.doing) && t < 14; ) t += yield; this.who.ngu.b.eye = null; yield* this.pause(0.3); if (flat(P.pos, this.who.trieu.b.m.pos) > 14) return;
      let yes = false; if (!(yield* this.converse('trieu', BULLY(q.name, s => { yes = s; }), ['trieu', 'phong', 'ngu']))) return; q.act = Act.Bully; this.call.keep(); this.free(...two, 'ngu'); if (yes) { this.signed = true; this.enlist(); } else this.call.toast('Nghĩ xong thì gặp Ngô Đại Ngưu để ghi tên', 3.4);
    } finally { this.who.ngu.b.eye = null; this.free(...two, 'ngu'); }
  }

  /** Một trận trên Đăng Tiên Đài. */
  private *match(n: number): Play {
    const q = save.court, id = ROUNDS[n], s = this.who[id], ng = this.who.nghiem, side = on(ISLE.dai, 4.5, 0.12, 17.4); this.hold('nghiem', id); this.bout = true; this.shown = this.lost = false; let out: Parameters<NonNullable<Host['over']>>[0] = null, over = false; try {
      ng.b.face = yawTo(side, ring); ng.b.begin(ng.b.leap(side, 2.2, 1.1)); if (!n) this.crowd(CROWD.open); this.venue = true;
      this.call.duel({ id: id as Host['id'], name: s.name, tu: MEMBERS[id].tu, b: s.b, home: s.at, cow: true, ring: { c: ring.clone(), r: 12 }, busy: () => {}, surge: id === 'phong' ? () => { this.swallow(s); return (s.tu = SURGE); } : undefined, over: o => { out = o; over = true; } });
      while (!over) { yield; this.focus.copy(s.b.m.pos).add(this.player.pos).multiplyScalar(0.5); this.focus.y = ring.y + 1.3; } this.focus.copy(ring).setY(ring.y + 1.3); this.bout = false; if (id === 'phong') s.tu = MEMBERS.phong.tu; if (out === null && !this.shown) return;
      if ((out as unknown) === 'thang') { q.wins = Math.max(q.wins, n + 1); this.cheer(); } this.call.keep(); if (this.shown) { q.end = 'lo'; yield* this.awe(true); return; } if (q.wins > n && n === 2) { this.crowd(CROWD.hidden); yield* this.pause(2.4); yield* this.triumph(); return; }
      if (q.wins > n) { this.crowd(n ? CROWD.win1 : CROWD.win0); this.call.toast(`Thắng trận ${n ? 'hai' : 'đầu'}. Gặp Nghiêm trưởng lão để đấu trận sau`, 4); } else { this.lost = true; this.call.toast('Gặp Nghiêm trưởng lão để đấu lại', 3.4); }
    } finally { this.bout = false; this.focus.copy(ring).setY(ring.y + 1.3); this.free('nghiem', id); }
  }
  /** Phá Anh Đan: khí tím bốc lên, tu vi vọt qua một cảnh giới. */
  private swallow(s: Soul) { const p = s.b.m.pos.clone(), B = this.fx.burst; B.pillar(p.clone(), 90, 5, VIOLET, 1.8); B.rune(p.clone().setY(p.y + 0.08), UP, 5.5, VIOLET, 2.4, 1.1); B.flash(p.clone().setY(p.y + 1.2), 7, VIOLET, 0.4); for (const r of [6, 13, 24]) this.fx.ring(p.clone().setY(p.y + 0.1), r, undefined, VIOLET); this.sound.ascend(true); this.sound.thunder(0.6, 0); this.call.kick(0.9); this.call.slow(0.8); this.crowd(CROWD.pill); }
  /** Cả khán đài nhổm dậy. */
  private cheer() { for (const s of this.souls) if (!s.held && !s.chat && s.b.on === 'dat' && flat(s.b.m.pos, ring) < 60) s.b.begin((function* (b: Being, eye: THREE.Vector3): Play { b.eye = eye; try { yield* b.wait(some(0, 0.5)); if (Math.random() < 0.5) yield* b.leap(b.m.pos.clone(), some(0.18, 0.4)); yield* b.act([{ t: 0, p: 'vuon' }, { t: 0.9, p: 'vuon' }, { t: 1.5, p: 'khep' }, { t: 2.4, p: 'khep' }], 7); } finally { b.eye = null; } })(s.b, this.eye)); }
  /** Lộ tu vi thật: kẻ quỳ, người chắp tay, cả sân lặng đi; rồi Cung chủ ra mặt. */
  private *awe(seen = false): Play {
    const q = save.court, here = this.souls.filter(s => s.b.m.pos.distanceTo(this.player.pos) < 75 && s.id !== 'cung'); for (const s of here) { s.held = true; if (s.b.on === 'dat' && !(seen && s.b.doing)) { const proud = s.id === 'tuyet' || s.id === 'nghiem' || s.id === 'dao' || s.id === 'phong'; s.b.begin(this.bow(s.b, !proud)); } }
    try { q.act = Act.Called; this.call.keep(); if (!seen) { this.line.length = 0; this.crowd(AWE(truth())); } const t = flat(this.player.pos, ring) < 75 && this.venue; yield* this.pause(seen ? 1.6 : t ? 9 : 7); if (t) yield* this.descend(); else { this.venue = false; this.tell('ngu', 'Cung chủ cho gọi đệ… không, cho mời tiền bối! Người đang đợi ở Vấn Thiên Các ạ!'); this.call.toast('Cung chủ mời gặp ở Vấn Thiên Các', 4.4); yield* this.pause(3); this.arrange(); } } finally { for (const s of here) s.held = false; }
  }
  private *bow(b: Being, deep: boolean): Play { const eye = (b.eye = this.eye); b.face = yawTo(b.m.pos, eye); try { yield* b.wait(some(0.1, deep ? 1.1 : 0.5)); yield* b.turn(yawTo(b.m.pos, eye)); if (deep) { yield* b.kneel(); b.b.hold('ngoi', 4); b.b.pose('ngoi', 4); yield* b.wait(some(13, 17)); yield* b.rise(); } else { yield* b.salute(5); yield* b.wait(some(8, 12)); } } finally { b.eye = null; if (b.on === 'ngoi') { b.m.seat = null; b.m.sit = 0; b.on = 'dat'; } } }
  /** Thắng cả ba trận mà vẫn giấu được. */
  private *triumph(): Play { const q = save.court; q.act = Act.Called; q.end = 'kin'; this.call.keep(); yield* this.pause(3.4); yield* this.descend(); }
  /** Cung chủ từ lầu quan chiến xuống gặp người chơi. */
  private *descend(): Play {
    const s = this.who.cung, b = s.b, P = this.player; this.hold('cung'); try {
      const to = this.beside(yawTo(P.pos, b.m.pos), 3, [0, 0.5, -0.5, 0.9, -0.9, 1.4, -1.4, 2, -2]), l = flat(b.m.pos, to); this.aim = b.m.pos; this.aimT = 2.6; b.face = yawTo(to, P.pos); yield* this.done(b, l > 9 ? b.leap(to, 7 + l * 0.06, 1.5 + l * 0.022) : this.go(b, to, yawTo(to, P.pos))); this.fx.ring(b.m.pos.clone().setY(b.m.pos.y + 0.1), 5, undefined, VIOLET); yield* this.pause(0.5);
      if (flat(P.pos, b.m.pos) > 12 || !(yield* this.converse('cung', OFFER(this.know())))) { this.call.toast('Cung chủ muốn gặp bạn', 3); return; } this.reward(); yield* this.pause(5.2); this.free('cung'); yield* this.sorry();
    } finally { this.free('cung'); if (save.court.act === Act.Done && save.court.mercy && !this.parting) this.disperse(); }
  }
  /** Tiêu Cảnh Thần tự tới nhận lỗi. */
  private *sorry(): Play {
    const q = save.court, s = this.who.phong, b = s.b, P = this.player; if (q.mercy || b.m.pos.distanceTo(P.pos) > 90) return; this.hold('phong'); try { const to = this.beside(yawTo(P.pos, b.m.pos), 2.8, [0, 0.5, -0.5, 1, -1, 2, -2]); yield* this.done(b, this.go(b, to, yawTo(to, P.pos), 1.5)); yield* this.pause(0.3); if (flat(P.pos, b.m.pos) > 10) return; if (yield* this.converse('phong', SORRY(this.know(), m => { q.mercy = m; }))) { this.free('phong'); this.settled(); } } finally { this.free('phong'); }
  }
  /** Người chơi vừa bộc phát tu vi. Có người trong cung trông thấy thì vỡ chuyện. */
  unveil() {
    if (!this.ready) return; const q = save.court, P = this.player.pos, seen = this.souls.some(s => s.b.m.pos.distanceTo(P) < COURTLY.sees); if (!seen) return; if (q.act === Act.Guest || q.act > Act.Contest) { const n = this.souls.find(s => s.b.m.pos.distanceTo(P) < 30); if (n && !this.scene) this.voice(n.name, q.act ? 'Lại… lại nữa ạ? Tiền bối báo trước một tiếng với.' : 'Tiền… tiền bối?!', n.id); return; }
    if (this.bout) { this.shown = true; this.line.length = 0; this.crowd(AWE(truth())); for (const s of this.souls) if (!s.held && s.b.on === 'dat' && flat(s.b.m.pos, ring) < 70) s.b.begin(this.bow(s.b, !s.id || s.id === 'ngu')); return; }
    this.leave(); q.end = q.wins ? 'lo' : 'som'; this.venue = flat(P, ring) < 75 && q.wins > 0; this.begin_(this.awe());
  }

  // ---- lời nhắc, dấu chỉ đường ----
  /** Khách đang ở giữa các đảo của Thiên Cung: chưa giấu tu vi thì nhắc cách xin vào, rời đi thì thôi không nhắc nữa. */
  /** Đang dở việc hay dở cảnh ở đây. */ get hosting() { return this.visiting && (!!this.note || !!this.scene); }
  private get visiting() { const p = this.player.pos; return flat(p, ring) < 900 && p.y > pole.y - 260; }
  get note() {
    const q = save.court, t = truth(); if (!this.ready || t < HIDE.from) return ''; const n = [0, 1, 2, 3, 4, 5].reduce((a, i) => a + ((q.leaves >> i) & 1), 0);
    switch (q.act) { case Act.Guest: return this.know().face === 'low' ? 'Xin dự khảo hạch ở Tiếp Dẫn Đài' : this.visiting ? 'Nhấn [L] giấu xuống Trúc Cơ để dự thi' : ''; case Act.Chores: return !q.told ? 'Theo Ngô Đại Ngưu về Ngoại Môn' : n === 6 && q.basket ? 'Về báo với Ngô Đại Ngưu' : [n < 6 ? `Quét lá ${n}/6` : '', q.basket ? '' : 'Lấy giỏ linh thảo ở Bách Thảo Nhai'].filter(Boolean).join(' · '); case Act.Bully: return 'Gặp Ngô Đại Ngưu để ghi tên tỷ thí'; case Act.Contest: return this.bout ? '' : `Đại tỷ thí, trận ${['đầu', 'hai', 'cuối'][Math.min(2, q.wins)]}`; case Act.Called: return 'Cung chủ mời gặp'; default: return q.mercy ? '' : 'Tiêu Cảnh Thần muốn gặp'; }
  }
  goal(): { p: THREE.Vector3; name: string; far?: boolean } | null {
    const q = save.court; if (!this.note || this.scene || this.talk) return null; const to = (w: Who) => (this.who[w].b.m.pos.distanceTo(this.player.pos) < 9 ? null : { p: this.who[w].b.m.pos.clone().setY(this.who[w].b.m.pos.y + 1.9), name: MEMBERS[w].name, far: true });
    switch (q.act) { case Act.Guest: case Act.Contest: return to('nghiem'); case Act.Chores: { if (!q.told) return to('ngu'); const P = this.player.pos, l = this.leaves.at.filter((_, k) => !(q.leaves & (1 << k))).sort((a, b) => a.distanceTo(P) - b.distanceTo(P))[0]; if (l && (q.basket || l.distanceTo(P) < 90)) return l.distanceTo(P) < 6 ? null : { p: l.clone().setY(l.y + 1), name: 'Đống lá', far: true }; return q.basket ? to('ngu') : to('dao'); } case Act.Bully: return to('ngu'); case Act.Called: return to('cung'); default: return to('phong'); }
  }

  // ---- mỗi khung hình ----
  /** Phi kiếm dưới chân người trong cung đang bay; gọi sau khi mọi người đã nhúc nhích xong. */
  private steel = Troop.forge(8);
  paint() {
    let n = 0; if (this.group.visible) for (const { b } of this.souls) if (n < 8 && b.blade > 0 && !b.a.hide) this.steel.setMatrixAt(n++, MAT.compose(b.f.p, b.f.q, SIZE.setScalar(b.grow * b.blade)));
    this.steel.count = n; if (n) this.steel.instanceMatrix.needsUpdate = true;
  }
  update(dt: number, cam: THREE.Vector3, on_: boolean) {
    const P = this.player, here = this.world.wild.sites.find(s => s.id === 'thien')?.state === 'here'; this.t += dt; if (here && !this.ready) { this.ready = true; this.arrange(true); this.sow(); } this.group.visible = this.ready && cam.distanceTo(ring) < 2600; if (!this.ready) return;
    this.eye.copy(P.pos).setY(P.pos.y + 1.5); this.aimT -= dt; if (this.kit && cam.distanceTo(pole) < 700) { void this.pillar.fetch(...this.kit); } if (cam.distanceTo(pole) < 2000) { this.pillar.update(dt, cam); this.leaves.update(dt); this.boulder.update(dt); }
    this.dialog.update(dt); const T = this.talk; if (T && flat(T.at(), P.pos) > COURTLY.leave) this.leave(); if (!on_ && this.scene && !this.bout) { /* lên màn khác thì cảnh tạm ngưng */ } else if (this.scene) { const s = this.scene; if (s.next(dt).done && this.scene === s) this.scene = null; }
    if (this.murmur && (this.wait -= dt) <= 0) this.murmur = null; if (!this.murmur && this.line.length && !this.talk) { const l = this.line.shift()!; this.voice(l.name, l.text); }
    this.near = null; if (on_ && !this.scene && !T && P.mode === 'ground') { let d = COURTLY.near; for (const s of this.souls) { if (!s.id || s.held || s.b.on === 'kiem' || s.b.on === 'nhay' || Math.abs(s.b.m.pos.y - P.pos.y) > 2.2) continue; const q = flat(s.b.m.pos, P.pos); if (q < d) { d = q; this.near = s.id; } } }
    if (this.parting && !this.scene && flat(P.pos, ring) > COURTLY.part) this.disperse(); this.daily(); this.gossip(dt, on_); this.lend();
  }
  /** Hai đệ tử đứng gần nhau, người chơi đi ngang thì nghe được một câu. */
  private gossip(dt: number, on_: boolean) { if (!on_ || this.scene || this.talk || this.murmur || (this.idleT -= dt) > 0) return; this.idleT = 2; const n = this.souls.find(s => !s.id && s.b.on === 'dat' && s.b.m.pos.distanceTo(this.player.pos) < 11); if (!n) return; this.idleT = some(18, 32); const l = GOSSIP[save.court.act]; this.voice(n.name, l[this.said++ % l.length]); }
  private said = 0;
  /** Khán giả ngồi kín hai bên đài: mỗi người mượn dáng của một đệ tử có thật ở cùng bên. */
  private guests: { at: THREE.Vector3; yaw: number; side: number; e: Echo }[] = []; private from: Soul[] = [];
  private seats() {
    const taken = this.souls.map(s => s.at), r = (n: number) => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5; return x - Math.floor(x); }; let n = 0;
    for (const side of [1, -1]) for (let row = 0; row < RING.rows; row++) { const R = RING.seat + (row + 0.45) * RING.step[0]; for (let t = -0.8 + 0.7 / R; t < 0.8; n++) { const gap = r(n) < 0.3 ? 2 + r(n + 0.3) * 3.4 : 0.95 + r(n + 0.3) * 0.5; t += gap / R; if (t > 0.8) break; const p = seat(side, row, t), at = on(p[0], p[1], p[2], p[3]); if (taken.some(q => flat(q, at) < 1.1)) continue; const yaw = yawTo(at, ring) + (r(n + 0.7) - 0.5) * 0.3; this.guests.push({ at, yaw, side, e: { of: this.souls[7].b.a, p: at, turn: 0, size: 0.95 + r(n + 0.9) * 0.08, tint: r(n + 0.5), seed: r(n + 0.1) } }); } }
  }
  private lend() {
    const L = this.life.cast; if (!this.fair || this.player.pos.distanceTo(ring) > 420) { if (L.echoes.length) L.echoes = []; this.from = []; return; } if (!this.guests.length) this.seats();
    const sit = this.souls.filter(s => !s.id && flat(s.b.m.pos, s.at) < 0.7 && !s.b.a.hide), side = (s: Soul) => this.souls.indexOf(s) % 2 === 1 ? 1 : -1; if (!sit.length) { L.echoes = []; return; }
    L.echoes = this.guests.map((g, i) => { let s = this.from[i]; if (!s || !sit.includes(s)) { const l = sit.filter(q => side(q) === g.side), o = l.length ? l : sit; s = this.from[i] = o[Math.floor(g.e.seed * 997) % o.length]; } g.e.of = s.b.a; g.e.turn = g.yaw - s.yaw; return g.e; });
  }
  /** Linh thảo trên ba luống, mỗi luống một hai loài, trồng thành hàng so le. */
  private sow() { const l: number[][] = []; PLOTS.forEach(([x, z, a], k) => { for (let i = 0; i < 13; i++) for (let j = 0; j < 4; j++) { const r = Math.sin(i * 12.9 + j * 78.2 + k * 37.7) * 43758.5, q = r - Math.floor(r), u = (i - 6) * 0.5 + (j % 2) * 0.25 + (q - 0.5) * 0.16, v = (j - 1.5) * 0.62 + (q - 0.5) * 0.14, S = Math.sin(a), C = Math.cos(a), p = on(ISLE.thao, x + u * C + v * S, 0.42, z - u * S + v * C); l.push([p.x, p.y, p.z, 0.46 + q * 0.3, q * 6.28, [0, 3, 2][k] + (i > 6 && k === 1 ? 1 : 0)]); } }); this.call.plant(l); }
  /** Về chùa, vào màn tập, độ kiếp: thôi mọi cảnh đang dở. */
  quit() { this.leave(); if (this.scene) this.cut(); this.murmur = null; }
  reset() { this.quit(); save.court = guest(); this.venue = this.parting = this.lost = this.shown = false; if (this.ready) this.arrange(true); }
}
