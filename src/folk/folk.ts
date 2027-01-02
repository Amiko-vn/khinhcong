import * as THREE from 'three';
import type { Player } from '../player/controller';
import type { Sound } from '../core/audio';
import { BEDS } from '../play/herbs';
import { save, truth } from '../play/save';
import { blade, bye, dance, flight, flute, greet, herbs, idle, palms, read, stroll, sweep, swords, talk } from '../life/acts';
import { pick, some, type Act, type Being } from '../life/being';
import type { Life } from '../life/life';
import type { PoseName } from '../life/poses';
import { Qin, zither } from '../life/qin';
import { RIVALS } from '../life/rivals';
import { PEOPLE, type Ctx, type Person } from './people';

const V = THREE.Vector3;
/** `rest`: tặng quà xong thì chừng này giây sau mới tặng tiếp; `greet`: tới gần chừng này mét thì chào; `stroll`: đi xa chỗ ở nhất chừng này mét; `ear`: xa hơn chừng này thì không còn nghe tiếng đàn, tiếng sáo. */
export const FOLK = { rest: 600, greet: 11, stroll: 7, ear: 62 };
export interface One { p: Person; b: Being; /** Đang ở đâu (cùng một điểm với người). */ at: THREE.Vector3; home: THREE.Vector3; met: boolean; /** Đang tiếp khách tới tỉ thí. */ busy: boolean; /** Đang nhìn người tới nghe đàn thêm mấy giây. */ guest: number; qin: Qin | null; turns: number }

/** Nếp sống của một tiên tử: mỗi việc hay làm tới đâu, lúc rảnh tay đứng dáng nào. */
interface Fairy { dance: number; flute: number; read: number; sword: number; walk: number; gaze: number; pose: PoseName[]; rest: PoseName[] }
const day = (w: Partial<Fairy>): Fairy => ({ dance: 0, flute: 0, read: 0, sword: 0, walk: 2, gaze: 2, pose: ['don', 'chemoi', 'toc1', 'ngong'], rest: ['dieu', 'khep', 'dung'], ...w });
const FAIRY: Partial<Record<Person['id'], Fairy>> = {
  diep: day({ dance: 3, walk: 3, pose: ['don', 'don_', 'chemoi'] }), hoa: day({ dance: 1.5, walk: 2.5, pose: ['chemoi', 'don', 'toc1', 'ao1'] }), lien: day({ flute: 2, dance: 1, pose: ['don', 'chemoi', 'nghi'] }), phi: day({ dance: 7, walk: 1, gaze: 1.2, pose: ['chemoi', 'vuon', 'toc1'] }),
  tinh: day({ read: 2.5, walk: 2, gaze: 3, pose: ['ngong', 'don', 'nghi'] }), long: day({ walk: 0, dance: 1, flute: 0.6, gaze: 4, pose: ['ngong', 'chemoi', 'don', 'vuon'], rest: ['dung', 'dieu'] }), phuong: day({ sword: 2, dance: 1.5, walk: 2, pose: ['nghi', 'ao1', 'ngong'], rest: ['dieu', 'nang', 'khep'] }), nguyet: day({ flute: 3, dance: 1.5, walk: 1.5, pose: ['ngong', 'don', 'nghi'], rest: ['khep', 'dieu'] }),
};
/** Các đạo hữu sống trên quần đảo, và bốn vị cao nhân ở những nơi riêng của mình: mỗi người có nếp sống riêng, thấy người tới gần thì chào, trò chuyện, tặng quà. */
export class Folk {
  group = new THREE.Group(); readonly all: One[] = []; near: One | null = null; talk: One | null = null; /** Đã nói chuyện được mấy giây. */ age = 0; private lines: string[] = []; private i = 0; private giving = false; private shown = 0; private to = new V(); private head = new V(); private ear = new V(); private on = false;
  /** Có người nhận lời tỉ thí: gọi ra chỗ này. */ duel: ((o: One) => void) | null = null; private offer = false; private asks = 0;
  constructor(private life: Life, private player: Player, private sound: Sound, private give: (id: Person['id']) => void) {
    PEOPLE.forEach((p, i) => { const at = new V(...p.at), h = life.ground(at.x, at.z, at.y + 2.2, 8); if (h !== null) at.y = h; const b = life.add(p.look, 0.31 + i * 0.19); b.put(at, p.yaw); const o: One = { p, b, at: b.m.pos, home: at.clone(), met: false, busy: false, guest: 0, qin: p.id === 'huyen' ? new Qin() : null, turns: 0 }; this.all.push(o); if (o.qin) this.group.add(o.qin.group); b.idle = p.id === 'lang' ? ['dung', 'nang', 'dung'] : p.id === 'nhuoc' ? ['khep', 'dung', 'nang'] : p.id === 'coco' || p.id === 'loitrach' ? ['dung', 'khep'] : p.id === 'nude' ? ['khep', 'nang'] : FAIRY[p.id]?.rest ?? ['dung', 'khep', 'nang']; if (p.id === 'lang') life.slash.hue.set(b, [1.2, 0.46, 0.34]); });
  }
  /** Từ lúc này mới được tải: gọi khi đã vào game, để không ai phải đợi thêm ở màn mở đầu. */
  start() { this.life.start(); }
  /** Tải hết cả bốn người, để thử nhanh. */
  async load() { await this.life.load(...PEOPLE.map(p => p.look)); }
  private rec(o: One) { const i = this.all.indexOf(o); return save.folk[i] ??= [0, 0]; }
  /** Đã tới lúc tặng quà tiếp chưa. */
  private due(o: One) { return Date.now() - this.rec(o)[1] > FOLK.rest * 1000; }
  get line() { return this.talk ? this.lines[this.i] : ''; }
  get last() { return this.i >= this.lines.length - 1; }
  /** Dòng nhắc khi đứng gần. */
  say() { return this.near && !this.talk ? `G Trò chuyện với ${this.near.p.name}` : ''; }
  /** Nhấn G: bắt đầu nói chuyện, sang câu tiếp, hoặc chào từ biệt. */
  press(c: Omit<Ctx, 'talks'>, /** Lời đáp khi vừa nhận được thư. */ extra = '') {
    if (!this.talk) {
      const o = this.near; if (!o) return; const r = this.rec(o), first = !r[0], due = this.due(o); this.talk = o; this.age = 0; this.i = 0; this.shown = 0; this.giving = due; o.met = true; if (!o.qin?.want) this.call(o, talk(o.b, () => this.head, () => this.talk === o && this.shown < this.line.length));
      this.lines = first ? [...o.p.first] : due ? o.p.again({ ...c, talks: r[0] }) : [o.p.idle[r[0] % o.p.idle.length]]; if (due) this.lines.push(o.p.gift); if (extra) this.lines.unshift(extra); const q = RIVALS[o.p.id]; if ((this.offer = !!q && !!this.duel)) this.lines.push(q.ask[this.asks++ % q.ask.length]); r[0]++; this.sound.word(o.p.id); return;
    }
    if (this.shown < this.line.length) { this.shown = this.line.length; return; }
    if (this.last) { const o = this.talk; this.leave(); if (this.giving) { this.rec(o)[1] = Date.now(); this.give(o.p.id); } return; }
    this.i++; this.shown = 0; this.sound.word(this.talk.p.id);
  }
  /** Hai câu đáp khi được rủ tỉ thí. */
  get choices() { return this.talk && this.offer && this.last && this.shown >= this.line.length ? ['Xin chỉ giáo', 'Để hôm khác'] : null; }
  choose(i: number) { const o = this.talk; if (!o || !this.choices) return; if (this.giving) { this.rec(o)[1] = Date.now(); this.give(o.p.id); } if (i) { this.leave(); return; } this.talk = null; this.duel!(o); }
  leave() { const o = this.talk; if (!o) return; this.talk = null; if (o.qin?.want) o.guest = 2.5; else this.call(o, bye(o.b, () => this.head)); }
  /** Phần câu đã hiện ra: chữ chạy dần như đang nói. */
  get text() { return this.line.slice(0, Math.ceil(this.shown)); }
  reset() { save.folk = []; save.duel = {}; this.talk = null; }
  /** Bỏ việc đang làm để làm việc `a`; đang cầm chổi, bưng khay thì vẫn cầm. */
  call(o: One, a: Act) { const t = o.b.thing; o.b.begin(a); if (t === 'choi' || t === 'gio') o.b.take(t); }

  update(dt: number, cam: THREE.Vector3, on: boolean) {
    const P = this.player; this.near = null; this.on = on; this.ear.copy(cam); let best = 1e9; if (this.talk) this.age += dt, this.shown = Math.min(this.line.length, this.shown + dt * 46); this.head.copy(P.pos).setY(P.pos.y + 1.5);
    for (const o of this.all) {
      const b = o.b; if (o.p.rank && (b.a.hide = truth() < o.p.rank)) { if (this.talk === o) this.talk = null; continue; } /* chưa tới cảnh giới thì người ấy chưa hiện thân */ o.qin?.update(dt); o.guest = Math.max(0, o.guest - dt); if (!this.life.ready(b)) continue; if (!b.doing && !o.busy && b.on !== 'dau') b.begin(this.day(o));
      const d = this.to.subVectors(P.pos, o.at), flat = Math.hypot(d.x, d.z), free = !o.busy && (b.on === 'dat' || b.on === 'ngoi'), close = on && flat < FOLK.greet && Math.abs(d.y) < 5; if (on && free && flat < o.p.reach && Math.abs(d.y) < 1.8 && P.mode === 'ground' && flat < best) { best = flat; this.near = o; }
      if (this.talk === o && (flat > o.p.reach + 2.2 || !on)) this.leave(); if (close && free && !o.met && this.talk !== o) { o.met = true; if (o.qin?.want) o.guest = 4.5; else this.call(o, greet(b, () => this.head)); } if (!close && flat > 40) o.met = false;
    }
  }
  /** Nếp sống của từng người: hết việc này lại tới việc khác. Có người đứng cạnh thì chỉ làm việc tại chỗ. */
  private *day(o: One): Act {
    const b = o.b, L = this.life, home = o.home, F = FOLK.stroll, near = (r: number) => this.player.pos.distanceTo(b.m.pos) < r, far = () => Math.hypot(b.m.pos.x - home.x, b.m.pos.z - home.z), loud = (k: number) => (this.on ? Math.max(0, 1 - this.ear.distanceTo(o.at) / FOLK.ear) ** 2 * k : 0); yield* b.wait(some(0.3, 1.2));
    for (;;) {
      const r = o.turns++ ? Math.random() : 0; if (b.thing && !(b.thing === 'choi' && o.p.id === 'hac') && !(b.thing === 'gio' && o.p.id === 'nhuoc')) b.take(null);
      if (far() > F * 2.4) { const l = L.route(b.m.pos, home); if (l) { b.take(null); yield* flight(b, l, o.p.yaw); continue; } }
      if (o.p.id === 'coco') { // Thiên Cơ: ngẩng nhìn trời tính sao, giở sách tra, thong thả dạo quanh sân chùa
        if (r < 0.34) yield* idle(b, some(9, 16), ['ngong', 'nghi']); else if (r < 0.66) yield* read(b, some(16, 30)); else if (!near(6.5)) { if (far() > 3.4) yield* b.walkTo(home, 0.8, 'dung', o.p.yaw); yield* stroll(b, L.spot, home, 3.2, 'nang', 0.75); yield* idle(b, some(4, 8), ['ngong', 'nghi']); } else yield* idle(b, some(5, 9), ['nghi', 'ngong']);
      } else if (o.p.id === 'lacthan') { // Lạc Thần: đứng trên tảng đá giữa biển, thổi sáo cho sóng nghe
        yield* b.turn(o.p.yaw, 0.06); if (r < 0.45) yield* flute(b, some(20, 34), len => this.sound.flute(loud(0.9), len)); else yield* idle(b, some(9, 18), ['ngong', 'vuon']);
      } else if (o.p.id === 'loitrach') { // Lôi Trạch: đi một bài quyền chậm trên đỉnh núi, rồi khoanh tay nhìn mây
        if (r < 0.4) { yield* b.turn(o.p.yaw, 0.06); yield* palms(b); } else { yield* idle(b, some(9, 18), ['ngong', 'ao1']); yield* b.turn(o.p.yaw + some(-0.7, 0.7), 0.06); }
      } else if (o.p.id === 'nude') { // Nữ Đế: đứng trước cung nhìn xuống nhân gian, lâu lâu dạo vài bước
        if (r < 0.7 || near(6.5)) yield* idle(b, some(9, 20), ['ngong', 'nghi']); else { yield* stroll(b, L.spot, home, 3.4, 'khep', 0.7); yield* b.walkTo(home, 0.7, 'khep', o.p.yaw); }
      } else if (o.p.id === 'hac') {
        if (b.thing === 'choi' || r < 0.42) yield* sweep(b, L.spot, home, F, some(22, 42)); else if (r < 0.62) yield* palms(b); else if (r < 0.74 && !near(16)) yield* this.outing(o); else if (r < 0.90 && !near(6.5)) for (let k = 2; k--;) { yield* stroll(b, L.spot, home, F, pick(['dung', 'khep', 'nang'])); yield* idle(b, some(4, 7)); } else yield* idle(b, some(4, 8));
      } else if (o.p.id === 'nhuoc') {
        if (r < 0.5 && !near(6.5)) yield* this.harvest(o); else if (r < 0.72) yield* read(b, some(14, 26)); else if (!near(6.5)) { yield* stroll(b, L.spot, home, F, 'khep'); yield* idle(b, some(4, 8), ['ngong', 'nghi', 'vuon']); } else yield* idle(b, some(4, 8));
      } else if (o.p.id === 'lang') {
        if (r < 0.52) { if (!near(6.5)) yield* b.walkTo(home, 1.2, undefined, o.p.yaw); yield* swords(b, r < 0.2 ? 2 : 1); } else if (r < 0.70) yield* blade(b, some(9, 15)); else if (r < 0.84 && !near(16)) yield* this.outing(o); else if (!near(6.5)) { yield* stroll(b, L.spot, home, F, pick(['dung', 'nang'])); yield* idle(b, some(4, 8), ['ngong', 'ao1']); } else yield* idle(b, some(4, 7), ['ao1', 'ngong']);
      } else if (FAIRY[o.p.id]) { yield* this.fairy(o, FAIRY[o.p.id]!, r, near, far, loud);
      } else {
        const q = o.qin!; if (r < 0.78) { if (far() > 0.25) yield* b.walkTo(home, 0.95, 'khep', o.p.yaw); yield* b.turn(o.p.yaw, 0.05); b.b.hold('ngoi', 4); yield* b.kneel(); yield* zither(b, q, some(60, 120), k => { const v = loud(k); if (v > 0.02) this.sound.qin(v); }, () => (this.talk === o || o.guest > 0 ? this.head : null)); yield* b.rise(); b.b.hold('dung', 4); yield* b.wait(some(0.8, 2)); }
        else { yield* stroll(b, L.spot, home, F, 'khep', 0.85); if (r < 0.92) yield* flute(b, some(16, 28), len => this.sound.flute(loud(0.9), len)); else yield* idle(b, some(6, 11), ['ngong', 'ao1']); }
      }
      yield* b.wait(some(0.5, 1.6));
    }
  }
  /** Một ngày của các tiên tử: múa, thổi sáo, đọc sách, luyện kiếm, dạo bước ngắm cảnh, mỗi người thiên về một việc. */
  private *fairy(o: One, f: Fairy, r: number, near: (r: number) => boolean, far: () => number, loud: (k: number) => number): Act {
    const b = o.b, L = this.life; let k = r * (f.dance + f.flute + f.read + f.sword + f.walk + f.gaze); const on = (w: number) => w > 0 && (k -= w) < 0, back = function* (): Act { if (far() > 0.6) yield* b.walkTo(o.home, 0.9, 'khep', o.p.yaw); yield* b.turn(o.p.yaw, 0.06); };
    if (on(f.dance)) { if (!near(4)) yield* back(); yield* dance(b, 1); }
    else if (on(f.flute)) { yield* back(); yield* flute(b, some(18, 30), len => this.sound.flute(loud(0.9), len)); }
    else if (on(f.read)) yield* read(b, some(14, 26));
    else if (on(f.sword)) { if (!near(6.5)) yield* back(); yield* swords(b, 1); }
    else if (on(f.walk) && !near(6.5)) { if (Math.random() < 0.18 && !near(16)) yield* this.outing(o); else { yield* stroll(b, L.spot, o.home, FOLK.stroll, pick(['dieu', 'khep', 'dung']), 0.85); yield* idle(b, some(5, 10), f.pose); } }
    else yield* idle(b, some(6, 12), f.pose);
  }
  /** Gọi kiếm bay dạo một vòng. */
  private *outing(o: One): Act { const l = this.life.tour(o.b.m.pos, o.home); if (l) yield* flight(o.b, l, o.p.yaw); else yield* o.b.wait(0.5); }
  /** Bay sang ruộng thuốc gần nhà, hái một lúc rồi về. */
  private *harvest(o: One): Act {
    const b = o.b, L = this.life, n = Math.min(3, Math.floor(BEDS.length / 6)), f = Math.floor(Math.random() * n) * 6, beds = BEDS.slice(f, f + 6).map(q => new V(q.x, q.y, q.z)), c = beds[Math.floor(Math.random() * 6)], at = new V(c.x + 1.6, c.y, c.z + 1.4), y = L.ground(at.x, at.z, c.y + 2, 4); if (y === null) { yield* b.wait(1); return; } at.y = y; const go = L.route(b.m.pos, at); if (!go) { yield* b.wait(1); return; }
    yield* flight(b, go); yield* herbs(b, beds, some(26, 44)); const back = L.route(b.m.pos, o.home); if (back) yield* flight(b, back, o.p.yaw);
  }
  /** Vị cao nhân đã hiện thân mà người chơi chưa gặp lần nào. */
  get stranger() { return this.all.find((o, i) => o.p.rank && truth() >= o.p.rank && !save.folk[i]?.[0]) ?? null; }
  /** Ai đang rảnh để tiếp khách từ tông môn sang tỉ thí. */
  host(ids: Person['id'][]) { const P = this.player.pos; return this.all.find(o => ids.includes(o.p.id) && !o.b.a.hide && this.life.ready(o.b) && !o.busy && this.talk !== o && o.b.on === 'dat' && o.at.distanceTo(P) < 120 && Math.hypot(o.at.x - o.home.x, o.at.z - o.home.z) < 12) ?? null; }
}
