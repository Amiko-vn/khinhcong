import * as THREE from 'three';
import { sstep } from '../core/noise';
import { flight, flute, idle, pair, read, stroll, sweep, swords } from '../life/acts';
import { pick, some, type Act, type Being } from '../life/being';
import type { Life, Match } from '../life/life';
import type { PoseName } from '../life/poses';
import { NEST } from '../world/lands';
import { BELL, BOOKS, DORM, HALL, inside, SPRING, YARD } from './home';

const V = THREE.Vector3, A = new V(), B = new V(), C = new V(), ZERO = new V();
/** Bay theo điểm `to(t)` cho tới khi `done(t)`: vận tốc tự tính từ hai điểm kề nhau. */
function* track(b: Being, to: (t: number, out: THREE.Vector3) => THREE.Vector3, T: number, w = 2.4, cap = 22): Act { let t = 0; const p = new V(), q = new V(); while (t < T) { const dt = yield; t += dt; to(t, p); to(t + 0.05, q).sub(p).multiplyScalar(20); b.f.chase(dt, p, q, w, cap); } }

/** Vòng bay của sáu người trên Luyện Kiếm Bình. */
const orbit = (i: number, t: number, out: THREE.Vector3) => { const a = t * 0.46 + (i / 6) * Math.PI * 2; return out.copy(YARD_C).add(A.set(Math.sin(a) * 14.5, 5.2 + Math.sin(t * 0.6 + i * 1.05) * 1.6, Math.cos(a) * 14.5)); };
const YARD_C = inside(YARD, 0, 0.6, 2);
/** Sáu môn sinh ở Luyện Kiếm Bình: cùng múa một bài kiếm, chia cặp tỉ thí, nghỉ tay chuyện trò, rồi ngự kiếm bay mấy vòng, cứ thế hết ngày. */
export class Yard {
  private day: Act; private t = 0; private fights: Match[] = []; readonly slots = [-1, 1].flatMap(z => [-1, 0, 1].map(x => inside(YARD, x * 3.4, 0.6, 2 - z * 1.8)));
  constructor(private life: Life, readonly who: Being[]) { this.day = this.live(); }
  /** Bày lại từ đầu, đang đứng thành hai hàng. */
  reset() { for (const m of this.fights) this.life.part(m); this.fights = []; this.who.forEach((b, i) => b.put(this.slots[i], NEST.yaw)); this.day = this.live(); }
  /** Có hội thì mọi người bay lên cả; hết hội mới tập lại. */
  halt() { for (const m of this.fights) this.life.part(m); this.fights = []; this.day.return(); this.day = this.live(true); }
  update(dt: number) { this.t += dt; this.day.next(dt); }
  private *each(f: (b: Being, i: number) => Act | null): Act { this.who.forEach((b, i) => { const a = f(b, i); if (a) b.begin(a); }); yield; while (this.who.some(b => b.doing)) yield; }
  private *live(up = false): Act {
    const W = this.who, yaw = NEST.yaw, L = this.life; if (up) { yield* this.home(); }
    for (;;) {
      yield* this.each((b, i) => b.walkTo(this.slots[i], some(1.1, 1.4), undefined, yaw)); yield* this.each(b => b.wait(some(0.6, 1.4))); yield* this.each((b, i) => (function* (): Act { yield* b.wait(i * 0.04); yield* b.salute(6); })());
      yield* this.each((b, i) => swords(b, 2, [0, 0.03, 0.06, 0.05, 0.08, 0.04][i], true)); yield* this.each(b => idle(b, some(3, 6), ['vuon', 'nghi', 'chap2']));
      // ba cặp, mỗi cặp một góc sân
      const c = [0, 1, 2].map(k => inside(YARD, Math.sin(k * 2.094 + 0.5) * 5.4, 0.6, 2 + Math.cos(k * 2.094 + 0.5) * 5.4)), g = [0, 1, 2].map(() => some(-1.5, 1.5)), mate = [0, 3, 1, 4, 2, 5];
      yield* this.each((_, i) => { const k = mate.indexOf(i), n = k >> 1, s = k % 2 ? 1 : -1, b = W[i], y = yaw + g[n]; return b.walkTo(new V(c[n].x + Math.sin(y) * 1.5 * s, c[n].y, c[n].z + Math.cos(y) * 1.5 * s), some(1.1, 1.4), undefined, y + (s > 0 ? Math.PI : 0)); });
      yield* this.each(b => b.wait(some(0.2, 0.9))); this.fights = [0, 1, 2].map(k => L.duel(W[mate[k * 2]], W[mate[k * 2 + 1]], c[k], 2.3, Math.floor(some(3, 6)))); while (this.fights.some(m => !m.over)) yield; this.fights = [];
      const ch = [0, 1, 2].map(k => pair(W[mate[k * 2]], W[mate[k * 2 + 1]], c[k], yaw + g[k], some(9, 16))); yield* this.each((_, i) => { const k = mate.indexOf(i); return ch[k >> 1][k % 2]; });
      // gọi kiếm, bay thành vòng
      yield* this.each((b, i) => (function* (): Act { yield* b.wait(i * 0.22); yield* b.mount(); })()); const t0 = this.t; const from = W.map(b => b.f.p.clone()); yield* this.each((b, i) => track(b, (t, o) => { const u = sstep(0, 1, t / 4.5); orbit(i, t0 + t, o); o.x += (from[i].x - o.x) * (1 - u); o.z += (from[i].z - o.z) * (1 - u); o.y += (from[i].y - o.y) * (1 - sstep(0, 0.6, t / 4.5)); return o; }, 42)); yield* this.home(t0 + 42);
    }
  }
  /** Từ trên trời về đúng chỗ của mình trên bình. */
  private *home(t0: number | null = null): Act {
    const from = this.who.map(b => b.f.p.clone()), v = this.who.map(b => b.f.v.clone()); yield* this.each((b, i) => { const s = this.slots[i]; if (b.on !== 'kiem') return null; const T = 3.4 + (t0 === null ? from[i].distanceTo(s) / 14 : 0) + i * 0.25; return (function* (): Act {
      yield* track(b, (t, o) => { const u = sstep(0, 0.86, t / T), h = sstep(0.25, 1, t / T); if (t0 !== null) orbit(i, t0 + t, o); else o.copy(from[i]).addScaledVector(v[i], Math.min(t, 1.2) * 0.5); o.x += (s.x - o.x) * u; o.z += (s.z - o.z) * u; o.y += (s.y + 0.36 - o.y) * h; return o; }, T, 3, 30); const at = C.copy(s).setY(s.y + 0.36).clone(); let t = 0; while (t < 0.8) { const dt = yield; t += dt; b.f.chase(dt, at, ZERO, 3.6, 26, NEST.yaw); } b.face = NEST.yaw; yield* b.dismount(s.clone()); })(); });
  }
}

/** Những chỗ môn sinh hay lui tới: giữa chỗ, và quanh đó đi được bao xa. Chỉ chỗ đầu lát đá, mấy chỗ kia là cỏ. */
const PLACES: [THREE.Vector3, number][] = [[inside(HALL, 0, 0.62, 15), 11], [inside(BOOKS, 0, 0, 13.5), 5], [inside(SPRING, -4, 0, 5), 6], [inside(DORM, 0, 0, 8), 5], [inside(BELL, 0, 0, 10.5), 4.5], [inside(HALL, -13, 0, 36), 6]];
/** Việc hằng ngày của một môn sinh rảnh rỗi: quét sân, đọc sách, thổi sáo, thơ thẩn ngắm mây, rồi gọi kiếm bay sang ngọn núi khác. `at`: đang ở chỗ nào. */
export class Stroller {
  at: number; /** Đang đứng rỗi, ai rủ chuyện trò cũng được. */ free = false; private left = 0;
  constructor(private life: Life, readonly b: Being, at: number, private pipe: (b: Being, len: number) => void) { this.at = at % PLACES.length; }
  get home() { return PLACES[this.at]; }
  /** Đặt xuống một chỗ trong sân. */
  put() { const [c, r] = this.home; this.b.put(this.life.spot(c, c, 0, r) ?? c, Math.random() * 6.283); this.left = Math.floor(some(1, 4)); }
  *live(others: Stroller[]): Act {
    const b = this.b, L = this.life; if (b.on === 'kiem') { const [c, r] = this.home; yield* flight(b, { from: b.f.p.clone(), to: (L.spot(c, c, 1, r) ?? c).clone().setY(c.y + 0.34), dir: 0, R: 0, high: 4, T: 3 + b.f.p.distanceTo(c) / 11 }); }
    for (;;) { const [c, r] = this.home; this.free = true; yield* b.wait(some(0.6, 2)); this.free = false;
      if (this.left-- > 0) { const q = Math.random(); if (q < 0.26 && !this.at) yield* sweep(b, L.spot, c, r, some(14, 26)); else if (q < 0.46) yield* read(b, some(12, 22)); else if (q < 0.56) yield* flute(b, some(12, 20), n => this.pipe(b, n)); else if (q < 0.68) yield* swords(b, 1); else { yield* stroll(b, L.spot, c, r, pick(['dung', 'chap', 'khep'] as PoseName[])); this.free = true; yield* idle(b, some(4, 8)); this.free = false; } continue; }
      this.left = Math.floor(some(2, 5)); let k = this.at; const o = others.filter(s => s !== this && s.at !== this.at && s.b.on === 'dat'); if (o.length && Math.random() < 0.6) k = pick(o).at; while (k === this.at) k = Math.floor(Math.random() * PLACES.length); const [d, R] = PLACES[k], to = L.spot(d, d, 1, R); if (!to) continue; const go = L.route(b.m.pos, to); if (!go) continue; this.at = k; yield* flight(b, go);
    }
  }
}
/** Hai người đang rỗi ở cùng một chỗ thì rủ nhau chuyện trò. */
export function gather(life: Life, l: Stroller[]) {
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], b = l[j]; if (!a.free || !b.free || a.at !== b.at || a.b.m.pos.distanceTo(b.b.m.pos) > 16) continue; const m = B.lerpVectors(a.b.m.pos, b.b.m.pos, 0.5).clone(), p = a.b.m.pos, q = b.b.m.pos; if (!life.clear(p, m.clone(), p.y) || !life.clear(q, m.clone(), q.y)) continue; a.free = b.free = false; const [x, y] = pair(a.b, b.b, m, Math.atan2(q.x - p.x, q.z - p.z), some(12, 24)); a.b.begin(x); b.b.begin(y); return; }
}

/** Tống Hành Chu trông sơn môn: đi lại trước cổng, đứng khoanh tay nhìn trời, giở sổ ra xem. `guest`: có khách đứng gần thì chỉ đứng đó. */
export function* keeper(b: Being, life: Life, home: THREE.Vector3, yaw: number, guest: () => boolean): Act {
  for (;;) { const r = Math.random(); if (guest()) { b.face = yaw; yield* idle(b, some(3, 6), ['chap2', 'nghi']); } else if (r < 0.40) { yield* stroll(b, life.spot, home, 4.6, pick(['chap', 'chap', 'dung'] as PoseName[]), some(0.8, 1.05)); yield* idle(b, some(3, 6), ['ngong', 'chap2', 'nghi']); } else if (r < 0.62) { yield* b.walkTo(home, 1, 'chap', yaw); yield* read(b, some(10, 18)); } else if (r < 0.80) { b.set = true; try { yield* b.pose('khoanh', some(5, 10), 3.4); } finally { b.set = false; } } else yield* idle(b, some(4, 8), ['ngong', 'vuon', 'nghi']); }
}
/** Tiểu Mãn mỏi chân: hạ thấp xuống, nhảy khỏi kiếm, thở một lúc rồi lại trèo lên. */
export function* rest(b: Being, life: Life): Act {
  const f = b.f, y = life.ground(f.p.x, f.p.z, f.p.y + 0.6, 6); if (y === null) return; const low = f.p.clone().setY(y + 0.42); let t = 0; while (t < 1.1) { const dt = yield; t += dt; f.chase(dt, low, ZERO, 3, 20, f.yaw); } yield* b.dismount(f.p.clone().setY(y)); yield* b.wait(some(0.5, 1)); yield* b.pose(pick(['nghi', 'vuon'] as PoseName[]), some(1.8, 3)); yield* idle(b, some(4, 7), ['vuon', 'nghi', 'ngong']); if (Math.random() < 0.5) { b.face = b.m.yaw + some(-1.5, 1.5); yield* b.wait(1.4); yield* b.pose('chap2', some(2, 3.5)); } yield* b.mount(); t = 0; const up = f.p.clone().setY(f.p.y + 0.6); while (t < 0.6) { const dt = yield; t += dt; f.chase(dt, up, ZERO, 2.4, 14, f.yaw); }
}
