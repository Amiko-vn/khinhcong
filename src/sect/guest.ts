import * as THREE from 'three';
import type { Player } from '../player/controller';
import { flight, type Loop } from '../life/acts';
import { pick, some, type Act, type Being, type Chat } from '../life/being';
import type { Life } from '../life/life';
import type { Folk, One } from '../folk/folk';

const V = THREE.Vector3, ZERO = new V();
/** `sky`: khách bay tới từ cách bao xa; `gap`: lúc đối mặt cách giữa sân mấy mét; `rest`: khách trước đi rồi chừng này giây sau mới có khách khác. */
const GUEST = { sky: 150, gap: 1.5, rest: [80, 140], first: 14 };

/** Môn sinh Quy Nhạn ngự kiếm sang chùa hoặc sang kiếm đài thỉnh giáo: đáp xuống, chào hỏi, đấu một trận, bàn lại vài câu rồi bay đi. */
export class Guests {
  private scene: Act | null = null; private wait = GUEST.first; private rings = new Map<string, THREE.Vector3 | null>(); /** Chủ nhà đang tiếp khách. */ host: One | null = null;
  constructor(private life: Life, private folk: Folk, private player: Player, readonly who: Being[]) { for (const b of who) b.a.hide = true; }
  update(dt: number, on: boolean) {
    if (this.scene) { if (this.scene.next(dt).done) { this.scene = null; this.wait = some(GUEST.rest[0], GUEST.rest[1]); } return; } if (!on || (this.wait -= dt) > 0) return; const o = this.folk.host(['hac', 'lang']), b = pick(this.who); if (!o || this.rings.get(o.p.id) === null || !this.life.ready(b) || o.at.distanceTo(this.player.pos) < 8) { this.wait = 2.5; if (!this.life.ready(b)) this.life.call(b); return; } this.scene = this.visit(o, b);
  }
  /** Có khách ngay, để thử. */
  now(i = 0, k = 0) { this.stop(); const o = this.folk.all.filter(q => q.p.id === 'hac' || q.p.id === 'lang')[i]; this.scene = this.visit(o, this.who[k]); }
  stop() { this.scene?.return(); this.scene = null; this.wait = GUEST.first; }

  private *visit(o: One, g: Being): Act {
    const L = this.life, h = o.b, id = o.p.id; let c = this.rings.get(id) ?? null; if (!c) { c = new V(); const ok = (yield* L.arena(o.home, 3.7, 14, c)) || (yield* L.arena(o.home, 3.35, 20, c)); // kiếm đài của Hồng Lăng nhiều bậc nên chỗ phẳng hẹp hơn
    this.rings.set(id, ok ? c : null); if (!ok) return; }
    // tìm hướng trời thoáng để bay tới; ưu tiên phía trước mặt người chơi cho dễ thấy
    const base = Math.atan2(c.x - this.player.pos.x, c.z - this.player.pos.z), spot = new V(), sky = new V(); let y = 0, go: Loop | null = null; for (let k = 0; k < 14 && !go; k++) { y = base + (k % 2 ? 1 : -1) * (0.35 + k * 0.2); spot.set(c.x + Math.sin(y) * GUEST.gap, c.y, c.z + Math.cos(y) * GUEST.gap); sky.set(c.x + Math.sin(y) * GUEST.sky, c.y + 52 + k * 2, c.z + Math.cos(y) * GUEST.sky); const l: Loop = { from: sky.clone(), to: spot.clone().setY(c.y + 0.34), dir: 0, R: 0, high: 7, T: 10.5 }; if (L.open(l)) go = l; yield; } if (!go || this.folk.talk === o || o.busy) return;
    let match: ReturnType<Life['duel']> | null = null; o.busy = true; this.host = o; try {
      g.begin(null); g.f.put(sky, y + Math.PI, 15); g.m.pos.copy(sky); g.b.reset(); g.aloft(); g.a.hide = false; let down = false; g.begin((function* (): Act { yield* flight(g, go!, y + Math.PI); down = true; })());
      // chủ nhà cất việc đang làm, ra đứng đợi, ngước nhìn khách bay tới
      const eye = new V(), face = y, mine = new V(c.x - Math.sin(y) * GUEST.gap, c.y, c.z - Math.cos(y) * GUEST.gap), seen = () => eye.copy(g.m.pos).setY(g.m.pos.y + 1.5 * g.grow); h.begin((function* (): Act { h.take(null); h.set = false; yield* h.wait(0.7); h.eye = seen(); let t = 0; while (t < 1.4) { t += yield; seen(); } if (L.clear(h.m.pos, mine.clone(), null)) yield* h.walkTo(mine, 1.25, undefined, face); else { const l = L.route(h.m.pos, mine); if (l) yield* flight(h, l, face); } h.eye = eye; while (!down) { yield; seen(); } h.eye = null; })());
      yield* both([h, g]); yield* this.near(h, g, face); yield* act2(h, g, h.wait(0.18), g.wait(0.02)); yield* act2(h, g, h.salute(6), g.salute(6)); yield* this.chat(h, g, some(4, 7)); yield* this.near(h, g, face);
      match = L.duel(h, g, c, 3.2, Math.floor(some(4, 7)), id === 'hac' ? [['kthe2', 'kthe3', 'kthe'], ['kthe', 'kgiau']] : [['kthe', 'kgiau'], ['kthe2', 'kthe']]); while (!match.over) yield; match = null; yield* act2(h, g, h.wait(0.6), g.wait(0.6)); yield* this.near(h, g, null); yield* this.chat(h, g, some(6, 10)); yield* act2(h, g, h.salute(6), g.salute(6));
      // khách lên kiếm bay đi, chủ nhà nhìn theo
      let gone = false; const away: Loop = { from: g.m.pos.clone().setY(g.m.pos.y + 0.34), to: sky.clone(), dir: 0, R: 0, high: 5, T: 11 }; g.begin((function* (): Act { yield* g.mount(); const p = new V(), q = new V(); let t = 0; while (t < 0.5) { const dt = yield; t += dt; g.f.chase(dt, away.from, ZERO, 4, 26, g.f.yaw); } g.ride.sign('ky0', 1.6); for (t = 0; t < away.T; ) { const dt = yield; t += dt; const u = Math.min(1, t / away.T), e = u * u; p.lerpVectors(away.from, away.to, e); p.y += Math.sin(Math.PI * Math.min(1, e)) * 5; q.subVectors(away.to, away.from).multiplyScalar((2 * u) / away.T); g.f.chase(dt, p, q, 2.6, 34); } gone = true; })());
      h.begin((function* (): Act { h.eye = seen(); let t = 0; while (t < 4.5) { t += yield; seen(); if (t > 1.4 && h.face !== null) h.face = Math.atan2(eye.x - h.m.pos.x, eye.z - h.m.pos.z); } h.eye = null; })()); while (h.doing) yield; o.busy = false; this.host = null; while (!gone) yield;
    } finally { if (match) L.part(match); if (h.on === 'dau') h.free(); h.eye = null; o.busy = false; this.host = null; g.begin(null); g.a.hide = true; g.blade = 0; }
  }
  /** Xích lại hay lùi ra cho đúng khoảng, rồi quay mặt vào nhau. */
  private *near(h: Being, g: Being, _: number | null): Act { const p = h.m.pos, q = g.m.pos, y = Math.atan2(q.x - p.x, q.z - p.z), d = Math.hypot(q.x - p.x, q.z - p.z); if (d < 1.9) { const m = p.clone().lerp(q, 0.5), s = 1.35; yield* act2(h, g, h.walkTo(new V(m.x - Math.sin(y) * s, p.y, m.z - Math.cos(y) * s), 0.8, undefined, y), g.walkTo(new V(m.x + Math.sin(y) * s, q.y, m.z + Math.cos(y) * s), 0.8, undefined, y + Math.PI)); } else yield* act2(h, g, h.turn(y), g.turn(y + Math.PI)); }
  private *chat(h: Being, g: Being, t: number): Act { const c: Chat = { who: Math.random() < 0.5 ? 0 : 1, t: some(1.6, 3) }; yield* act2(h, g, h.chat(g, c, 0, t), g.chat(h, c, 1, t)); }
}
function* both(l: Being[]): Act { yield; while (l.some(b => b.doing)) yield; }
/** Cho hai người cùng làm, xong cả hai mới sang việc khác. */
function* act2(a: Being, b: Being, x: Act, y: Act): Act { a.begin(x); b.begin(y); yield* both([a, b]); }
