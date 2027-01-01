import * as THREE from 'three';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Sound } from '../core/audio';
import type { Effects } from '../core/fx';
import { clamp } from '../core/noise';
import { along, type Loop, type Spot } from './acts';
import { Being, some, Turf, type Air } from './being';
import { Bout, type Duelist, type Stage } from './bout';
import { Cast } from './cast';
import { GARB } from './garb';
import { LOOKS, type LookName } from './looks';
import type { PoseName } from './poses';
import { Props } from './props';
import { Slash } from './slash';

const V = THREE.Vector3, A = new V(), B = new V(), DOWN = new V(0, -1, 0), NAMES = Object.keys(LOOKS) as LookName[], wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Mặc chung tà áo với ai. */
const GOWN: Partial<Record<LookName, LookName>> = { chu: 'nam', tctrieu: 'tcnam', tctuyet: 'tcyen', tcnguu: 'tcngu' };
/** Xa máy quay hơn chừng này thì đứng yên (bình phương). */
const REST = 480 ** 2;
/** Một trận tỉ thí đang diễn ra. */
export interface Match { p: [Being, Being]; bout: Bout; over: boolean }

/** Đời sống của mọi đạo hữu và môn sinh: ai cũng có xương khớp, vải vóc, biết đi đứng, nhìn nhau, nhường nhau, cầm đồ, tỉ thí. Hội nào có người thì xin thêm người ở đây, rồi tự soạn việc cho họ làm. */
export class Life {
  readonly group = new THREE.Group(); readonly beings: Being[] = []; readonly cast = new Cast(NAMES.map(n => ({ ...LOOKS[n], garb: GARB[n], gown: `nguoi/${GOWN[n] ?? n}-ao` }))); readonly props = new Props(); readonly slash = new Slash(); readonly turf: Turf; readonly air: Air; readonly matches: Match[] = [];
  private begun = false; private wind = new V(); private t = 0; private look = 0; private heed = new Map<Being, number>(); private head = new V(); private rang = 0;
  constructor(private world: World, private player: Player, private sound: Sound, private fx: Effects) {
    const o = new V(), me = player.pos, near = (p: THREE.Vector3, r: number) => clamp(1 - p.distanceTo(me) / r, 0, 1) ** 2; this.turf = new Turf((x, y, z) => { const h = world.raycast(o.set(x, y, z), DOWN, 3.4); return h ? h.point.y : null; });
    this.air = {
      dust: (p, k) => { if (p.distanceTo(me) < 70) fx.puff(p.clone().setY(p.y + 0.07), Math.ceil(2 + k * 9), { v: 0.7 + k * 2.2, up: 0.4 + k * 0.7, size: 0.30 + k * 0.5, a: 0.08 + 0.13 * k, life: 0.6 + k * 0.4 }); },
      glow: (p, size) => { if (p.distanceTo(me) < 120) fx.burst.flash(p.clone(), size * 1.7, [0.42, 0.85, 1.35], 0.26); }, whoosh: (p, k) => { const v = near(p, 42) * k * 0.55; if (v > 0.015) sound.whoosh(v); },
    };
    this.group.add(this.cast.group, this.props.group, this.slash.group);
  }
  /** Vào chơi rồi mới tải hình người. */
  start() { this.begun = true; void this.slash.load(); }
  /** Thêm một người kiểu `name`; `f`: thanh kiếm người ấy hay bay, nếu đã có. */
  add(name: LookName, seed: number, grow = 1, f?: Being['f']) { const b = new Being(NAMES.indexOf(name), LOOKS[name], seed, this.air, this.turf, grow, f); this.beings.push(b); return b; }
  ready(b: Being) { return this.cast.kinds[b.a.kind].ready; }
  /** Tải ngay một kiểu người, để thử nhanh. */
  async load(...names: LookName[]) { for (const n of names.length ? names : NAMES) await this.cast.fetch(NAMES.indexOf(n)); }
  /** Người này sắp có mặt: tải hình trước đi, hễ rảnh là tải. */
  call(b: Being) { if (this.begun && this.cast.idle) void this.cast.fetch(b.a.kind); }
  /** Ai ở gần nhất mà chưa có hình thì tải trước, mỗi lúc một kiểu. */
  private fetch(eye: THREE.Vector3) { if (!this.begun || !this.cast.idle) return; let k = -1, d = 620; for (const b of this.beings) { if (this.cast.kinds[b.a.kind].asked || b.a.hide) continue; const q = eye.distanceTo(b.m.pos) + (b.on === 'kiem' ? 0 : 230); if (q < d) { d = q; k = b.a.kind; } } if (k >= 0) void this.cast.fetch(k); }

  /** Một chỗ gần đó đi thẳng tới được: không vướng tường, cột, và mặt đất không hụt bậc. */
  readonly spot: Spot = (from, home, near, far) => { for (let k = 0; k < 7; k++) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * far, t = new V(home.x + Math.sin(a) * r, from.y, home.z + Math.cos(a) * r), l = Math.hypot(t.x - from.x, t.z - from.z); if (l >= near && this.clear(from, t, home.y)) return t; } return null; };
  /** Từ `from` đi bộ thẳng tới `to` được không; được thì `to` nằm đúng trên mặt đất. */
  clear(from: THREE.Vector3, to: THREE.Vector3, level: number | null = null) {
    const l = Math.hypot(to.x - from.x, to.z - from.z), w = A.set((to.x - from.x) / l, 0, (to.z - from.z) / l).clone(), o = new V(); for (const y of [0.35, 1.0]) for (const s of [-0.38, 0.38]) if (this.world.raycast(o.set(from.x + w.z * s, from.y + y, from.z - w.x * s), w, l + 0.6)) return false; let y = from.y;
    for (let q = 0.4; q <= l + 0.4; q += 0.4) { const h = this.world.raycast(o.set(from.x + w.x * q, y + 1.1, from.z + w.z * q), DOWN, 2.2); if (!h || Math.abs(h.point.y - y) > 0.2 || h.normal.y < 0.88 || (level !== null && Math.abs(h.point.y - level) > 0.5)) return false; y = h.point.y; } to.y = y; return true;
  }
  /** Đường bay có vướng gì không. */
  open(l: Loop) { const p = new V(), q = new V(), n = 22; along(l, 0.04, p); for (let i = 1; i <= n; i++) { along(l, 0.04 + 0.92 * (i / n), q); const d = A.subVectors(q, p), m = d.length(); if (m > 0.05 && this.world.raycast(p.setY(p.y + 0.5), d.divideScalar(m).clone(), m + 1.2)) return false; p.copy(q); } return true; }
  /** Đường bay từ chỗ `b` đang đứng sang `to` (điểm trên mặt đất); không tìm được đường trống thì thôi. */
  route(from: THREE.Vector3, to: THREE.Vector3): Loop | null { const l = Math.hypot(to.x - from.x, to.z - from.z); for (let k = 0; k < 5; k++) { const r: Loop = { from: from.clone().setY(from.y + 0.34), to: to.clone().setY(to.y + 0.34), dir: 0, R: 0, high: 5 + l * 0.12 + k * 9, T: 3 + l / 10 }; if (this.open(r)) return r; } return null; }
  /** Một vòng bay dạo từ `at` rồi về lại đó. */
  tour(at: THREE.Vector3, to: THREE.Vector3): Loop | null { for (let k = 0; k < 9; k++) { const R = some(15, 30), r: Loop = { from: at.clone().setY(at.y + 0.34), to: to.clone().setY(to.y + 0.34), dir: Math.random() * 6.283, R, high: some(9, 20) + k, T: 5 + R * 0.45 }; if (this.open(r)) return r; } return null; }
  /** Dò tìm khoảnh sân trống bán kính `r` gần `home` nhất để hai người đấu với nhau; mỗi khung hình chỉ dò một chỗ cho nhẹ. Tìm được thì `out` là giữa sân, và trả về `true`. */
  *arena(home: THREE.Vector3, r: number, far: number, out: THREE.Vector3): Generator<undefined, boolean, number> {
    for (let d = 0; d <= far; d += 1.5) for (let i = 0, n = d ? Math.ceil(d * 2.2) : 1; i < n; i++) { const a = (i / n) * 6.2832 + d, c = new V(home.x + Math.sin(a) * d, home.y, home.z + Math.cos(a) * d), h = this.ground(c.x, c.z, home.y + 1.4, 3); if (h === null || Math.abs(h - home.y) > 0.6) continue; c.y = h; let ok = true; for (let k = 0; ok && k < 12; k++) { const q = (k / 12) * 6.2832; ok = this.clear(c, new V(c.x + Math.sin(q) * r, c.y, c.z + Math.cos(q) * r), c.y); } if (ok) { out.copy(c); return true; } yield; } return false;
  }
  /** Mặt đất ngay dưới (x, z), dò từ độ cao `y` xuống. */
  ground(x: number, z: number, y: number, far = 6) { const h = this.world.raycast(B.set(x, y, z), DOWN, far); return h ? h.point.y : null; }

  /** Cho hai người đang đứng đối mặt nhau vào trận. `at`: giữa sân; `room`: được đi xa giữa sân mấy mét; `rounds`: mấy tràng. */
  duel(a: Being, b: Being, at: THREE.Vector3, room: number, rounds: number, guard: [PoseName[], PoseName[]] = [['kthe', 'kthe2'], ['kthe2', 'kgiau', 'kthe']]) {
    const p: [Being, Being] = [a, b], me = this.player.pos; for (const q of p) { q.on = 'dau'; q.to = q.eye = q.peek = null; q.take('kiem'); q.set = true; }
    const stage: Stage = { floor: this.turf.at, whoosh: this.air.whoosh, ribbon: (i, t) => { p[i].trail = Math.max(p[i].trail, t); }, dust: this.air.dust, clash: (at, d, k) => {
      const far = at.distanceTo(me); if (far > 130) return; const c = at.clone(); this.fx.burst.flash(c, 0.8 + k * 1.1, [1.7, 1.3, 0.7], 0.11); for (let i = 0; i < 4 + k * 9; i++) this.fx.mote(c, new V((Math.random() - 0.5) * 5, Math.random() * 3.4 - 0.4, (Math.random() - 0.5) * 5).addScaledVector(d, 1.5 + k * 2.4), 0.022 + Math.random() * 0.03, 0.20 + Math.random() * 0.25, [2.2, 1.45, 0.6]); const v = clamp(1 - far / 60, 0, 1) ** 2 * (0.16 + 0.28 * k); if (v > 0.01 && this.t - this.rang > 0.07) { this.rang = this.t; this.sound.clang(v); } } };
    const duelist = (q: Being, g: PoseName[]): Duelist => ({ body: q.b, m: q.m, guard: g }), m: Match = { p, over: false, bout: new Bout([duelist(a, guard[0]), duelist(b, guard[1])], at, Math.atan2(b.m.pos.x - a.m.pos.x, b.m.pos.z - a.m.pos.z), room, rounds, stage) }; this.matches.push(m); return m;
  }
  /** Dừng một trận giữa chừng. */
  part(m: Match) { if (m.over) return; m.over = true; const i = this.matches.indexOf(m); if (i >= 0) this.matches.splice(i, 1); for (const q of m.p) if (q.on === 'dau') q.free(); }

  update(dt: number, cam: THREE.Camera, on: boolean) {
    this.t += dt; const t = this.t, P = this.player, eye = cam.position; this.head.copy(P.pos).setY(P.pos.y + 1.5); this.wind.set(1.2, 0, 0.6).multiplyScalar(0.55 + 0.45 * Math.sin(t * 0.31) + 0.35 * Math.sin(t * 0.83 + 1)); if ((this.look -= dt) < 0) { this.look = 0.25; this.fetch(eye); }
    for (let i = this.matches.length - 1; i >= 0; i--) { const m = this.matches[i]; if (m.p[0].m.pos.distanceToSquared(eye) > REST) continue; m.bout.update(dt); if (m.bout.done) this.part(m); }
    for (const b of this.beings) { if (b.a.hide || (b.on !== 'kiem' && b.m.pos.distanceToSquared(eye) > REST)) continue; /* ở xa quá thì để yên, lại gần mới sống tiếp */ this.notice(b, dt, on); b.m.wind.copy(this.wind); b.update(dt); } this.apart(dt, on);
    this.cast.update(dt, cam, this.actors); this.props.update(dt, this.beings, this.wind); this.slash.update(dt, this.beings);
  }
  private get actors() { if (this.list.length !== this.beings.length) this.list = this.beings.map(b => b.a); return this.list; } private list: Being['a'][] = [];
  /** Ai tới gần thì liếc nhìn một lúc rồi lại thôi, chứ không dán mắt vào người ta mãi. */
  private notice(b: Being, dt: number, on: boolean) {
    const d = b.m.pos.distanceTo(this.player.pos), can = on && b.on !== 'dau' && d < (b.on === 'kiem' ? 18 : 13); if (!can) { b.peek = null; this.heed.set(b, some(0.1, 0.9)); return; } let h = (this.heed.get(b) ?? 0) - dt; const side = Math.abs(wrap(Math.atan2(this.head.x - b.m.pos.x, this.head.z - b.m.pos.z) - b.m.yaw)) < 2; if (b.peek && !side) h = Math.min(h, 0.1);
    if (h < 0) { if (b.peek) { b.peek = null; h = some(3.5, 9); } else if (side) { b.peek = this.head; h = some(1.7, 4.4); } else h = 0.4; } this.heed.set(b, h);
  }
  /** Đứng sát nhau thì nhích ra nhường chỗ; người chơi cũng không đi xuyên qua ai. */
  private apart(dt: number, on: boolean) {
    const L = this.beings, P = this.player, k = Math.min(1, dt * 8); for (const b of L) b.shove.multiplyScalar(1 - k);
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (a.a.hide || (a.on !== 'dat' && a.on !== 'ngoi')) continue; const p = a.m.pos; for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (b.on !== 'dat' && b.on !== 'ngoi') continue; const q = b.m.pos, x = q.x - p.x, z = q.z - p.z; if (Math.abs(x) > 0.95 || Math.abs(z) > 0.95 || Math.abs(q.y - p.y) > 1.5) continue; const l = Math.hypot(x, z) || 0.01; if (l > 0.95) continue; const f = (0.95 - l) * 3 * k; if (a.on === 'dat') a.shove.add(A.set(-x / l, 0, -z / l).multiplyScalar(f)); if (b.on === 'dat') b.shove.add(A.set(x / l, 0, z / l).multiplyScalar(f)); } }
    if (on && P.mode === 'ground') for (const b of L) { if (b.a.hide || b.on === 'kiem' || b.on === 'nhay') continue; const q = b.m.pos, x = P.pos.x - q.x, z = P.pos.z - q.z, l = Math.hypot(x, z), r = b.on === 'ngoi' ? 0.95 : 0.72; if (l < r && l > 1e-3 && Math.abs(P.pos.y - q.y) < 1.5) { P.pos.x += (x / l) * (r - l); P.pos.z += (z / l) * (r - l); } }
  }
}
