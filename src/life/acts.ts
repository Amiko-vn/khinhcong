import * as THREE from 'three';
import { pick, some, Speech, type Act, type Being, type Chat } from './being';
import type { Key, PoseName } from './poses';
import type { RideName } from './ride';

const V = THREE.Vector3, A = new V(), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Hỏi quanh đây còn chỗ nào trống đi thẳng tới được. */
export type Spot = (from: THREE.Vector3, home: THREE.Vector3, near: number, far: number) => THREE.Vector3 | null;
/** Phần của người đang nói: lúc nói thì đưa tay, lúc nghe thì đứng yên gật đầu. */
const TALK: PoseName[] = ['moi', 'giang', 'mo', 'giang', 'tim', 'moi'], BROOM: PoseName[] = ['choi1', 'choi2', 'choi3'], TRAY: PoseName[] = ['bung1', 'bung2'], KNELT: PoseName[] = ['ngoi', 'moi', 'giang', 'tim'], RIDING: RideName[] = ['ky1', 'ky2', 'ky4', 'ky1'];
/** Thở: vai nhô lên rồi hạ xuống theo nhịp của bài quyền. */
const FORM: [PoseName, number, number][] = [['ch8', 1.5, 2.4], ['ch9', 1.4, 2.2], ['ch0', 1.5, 2.2], ['ch1', 1.9, 2.0], ['ch0_', 1.5, 2.2], ['ch1_', 1.9, 2.0], ['ch0', 1.4, 2.2], ['ch1', 1.8, 2.0], ['ch2', 2.4, 2.0], ['ch3', 1.8, 2.2], ['ch3_', 1.8, 2.2], ['ch3', 1.8, 2.2], ['ch4', 1.9, 2.3], ['ch5', 1.7, 1.9], ['ch5_', 1.7, 1.9], ['ch5', 1.7, 1.9], ['ch5_', 1.7, 1.9], ['ch7', 2.2, 2.1], ['ch7_', 2.2, 2.1], ['ch8', 1.6, 2.2], ['ch9', 1.8, 2.0]] as [PoseName, number, number][];
/** Bài kiếm: nhát chém, nhích tới mấy mét, nghỉ bao lâu sau nhát ấy, dáng đứng giữa các nhát. */
const CUTS: [string, number, number, PoseName | null][] = [['xi', 0.5, 0.34, null], ['ng', 0.4, 0.40, null], ['bo', 0.6, 0.85, 'kthe2'], ['li', 0.3, 0.42, null], ['xi', 0.4, 0.34, null], ['da', 0.9, 0.95, 'kthe'], ['qn', 0.1, 0.45, null], ['ng', 0.2, 0.40, null], ['li', 0.4, 0.80, 'kgiau'], ['da', 0.7, 0.38, null], ['xi', 0.2, 0.36, null], ['bo', 0.5, 1.10, 'kthe3']];

/** Đứng chơi một lúc: ngắm trời, vươn vai, che tay nhìn xa, chống cằm nghĩ, rồi lại đứng yên. */
export function* idle(b: Being, t: number, list: PoseName[] = ['ngong', 'vuon', 'nghi', 'ao1', 'ao1', 'toc1']): Act {
  const home = b.m.yaw, back = b.on === 'dat'; let left = t, last: PoseName | null = null, first = true;
  while (left > 0) {
    const w = some(first ? 0.8 : 1.6, first ? 2 : 4.2), at = b.age; first = false; yield* b.wait(Math.min(w, left)); if ((left -= w) < 1.6) break;
    const r = Math.random(); if (r < 0.34) b.b.hold(pick(b.idle), 3); else if (r < 0.52 && back) { b.face = home + some(-0.5, 0.5); yield* b.wait(0.5); } /* nghiêng người sang phía khác mà đứng */ else { let n = pick(list); if (n === last) n = pick(list); last = n; yield* gesture(b, n); } left -= Math.max(0, b.age - at - w);
  } if (back && b.on === 'dat') b.face = home; yield* b.wait(Math.max(0.3, left));
}
/** Một cử chỉ nhỏ lúc đứng chơi. */
function* gesture(b: Being, n: PoseName): Act {
  { if (n === 'vuon') yield* b.act([{ t: 0, p: 'vuon' }, { t: 1.5, p: 'vuon' }, { t: 2.1, p: 'dung' }], 3); else if (n === 'ao1' && b.b.rest.slim) yield* b.wait(1); else if (n === 'ao1' || n === 'toc1') { const m = (n === 'ao1' ? 'ao2' : 'toc2') as PoseName; yield* b.act([{ t: 0, p: n }, { t: 0.7, p: n }, { t: 1.35, p: m }, { t: 1.7, p: m }], 3.6); } else { b.set = true; try { yield* b.pose(n, some(1.9, 3.4), 3); } finally { b.set = false; } } }
}
/** Thong thả đi một vòng rồi dừng lại ngắm. */
export function* stroll(b: Being, spot: Spot, home: THREE.Vector3, far: number, pose: PoseName = 'dung', pace = some(0.85, 1.15)): Act { const p = spot(b.m.pos, home, 1.4, far); if (!p) { yield* b.wait(some(1, 2.5)); return; } b.set = pose !== 'dung'; try { yield* b.walkTo(p, pace, pose); if (Math.random() < 0.5) b.face = b.m.yaw + some(-1, 1); } finally { b.set = false; } }
/** Quét lá: chổi đưa qua đưa lại, cứ hai nhát thì nhích lên một bước; mỏi thì chống chổi đứng nghỉ. */
export function* sweep(b: Being, spot: Spot, home: THREE.Vector3, far: number, t: number): Act {
  b.take('choi'); b.set = true; b.b.hold('choi', 6); b.b.pose('choi', 6); try {
    yield* b.wait(0.7); while (t > 0) { const p = spot(b.m.pos, home, 1.2, far); if (p) yield* b.walkTo(p, 0.9, 'choi'); yield* b.wait(0.25); const y = b.m.yaw; let n = Math.floor(some(4, 8)); while (n-- > 0 && t > 0) {
      b.b.hold('quet1', 5); b.b.play(STROKE, 1, 5.2); let s = 0; while (s < 1.72) { const dt = yield; s += dt; t -= dt; if (s > 0.30 && s < 0.62 && Math.random() < dt * 26) b.air.dust(A.set(Math.sin(y - 0.5 + s * 2) * 0.95, 0.03, Math.cos(y - 0.5 + s * 2) * 0.95).add(b.m.pos), 0.10); if (s > 1.05) { b.pace = 0.42; b.to ??= A.set(Math.sin(y) * 0.30, 0, Math.cos(y) * 0.30).add(b.m.pos).clone(); b.face = y; } }
    } b.to = null; b.b.hold('choi', 4); b.b.pose('choi', 4); yield* b.wait(some(0.6, 1.4)); if (Math.random() < 0.6) { const q = pick(['choi3', 'choi'] as PoseName[]); b.b.hold(q, 3.4); b.b.pose(q, 3.4); const e = some(3, 6.5); t -= e; yield* b.wait(e); } }
  } finally { b.to = null; b.take(null); b.set = false; b.b.hold('dung', 5); b.b.rest_(5); }
}
const STROKE: Key[] = [{ t: 0, p: 'quet2' }, { t: 0.45, p: 'quet2' }, { t: 1.0, p: 'quet1' }, { t: 1.62, p: 'quet1' }];
/** Đi một bài quyền chậm, tay áo theo tay mà lượn. */
export function* palms(b: Being, from = 0): Act {
  b.set = true; const side = b.m.yaw; try { b.b.hold('khep', 3); b.b.pose('khep', 3); yield* b.wait(1.2); for (const [p, t, q] of FORM.slice(from)) { b.b.hold(p, q); b.b.pose(p, q); b.face = side + (p.endsWith('_') ? 0.32 : p === 'ch1' || p === 'ch3' ? -0.32 : 0); yield* b.wait(t); } b.b.hold('khep', 2.4); b.b.pose('khep', 2.4); b.face = side; yield* b.wait(2); } finally { b.set = false; b.b.hold('dung', 4); b.b.rest_(4); }
}
/** Điệu múa lụa: thế, giữ bao lâu, nhanh chậm, xoay người thêm bao nhiêu. */
const SILK: [PoseName, number, number, number][] = [['lua6', 1.3, 2.4, 0], ['lua1', 1.7, 2.3, 0.5], ['lua3', 1.4, 2.5, 0.7], ['lua4', 1.3, 2.7, 0.9], ['lua2', 1.9, 2.1, 0.5], ['lua4_', 1.2, 2.7, -0.9], ['lua1_', 1.7, 2.3, -0.6], ['lua3_', 1.4, 2.5, -0.8], ['lua5', 1.6, 2.6, 0.3], ['lua6_', 1.3, 2.4, -0.4], ['lua4', 1.1, 2.9, 1.5], ['lua3', 1.1, 2.9, 1.6], ['lua1', 1.2, 2.7, 1.6], ['lua2', 2.1, 2.0, 1.4], ['lua5_', 1.6, 2.6, 0], ['lua6', 1.6, 2.1, 0]] as [PoseName, number, number, number][];
export function* dance(b: Being, rounds = 1): Act {
  const y = b.m.yaw; b.set = true; try { while (rounds-- > 0) { let a = y; for (const [p, t, q, turn] of SILK) { a += turn; b.face = a; b.b.hold(p, q); b.b.pose(p, q); yield* b.wait(t * some(0.94, 1.06)); } b.face = y; } b.b.hold('khep', 2.4); b.b.pose('khep', 2.4); yield* b.wait(1.8); } finally { b.set = false; b.face = y; b.b.hold('dung', 4); b.b.rest_(4); }
}
/** Một nhát kiếm: thu về lấy đà, bung ra, trôi theo đà. */
export function* cut(b: Being, n: string, step: number, rest: number, stand: PoseName | null, lag = 0): Act {
  if (lag) yield* b.wait(lag); const w = `${n}0` as PoseName, c = `${n}1` as PoseName, f = (n === 'da' ? 'da1' : `${n}2`) as PoseName; b.b.hold(f, 14); b.b.play([{ t: 0, p: w }, { t: 0.20, p: w }, { t: 0.335, p: c }, { t: 0.46, p: f }, { t: 0.62, p: f }], 1, 17); let t = 0, on = false; b.m.dash = true;
  while (t < 0.6) { const dt = yield; t += dt; if (!on && t > 0.19) { on = true; b.trail = 0.34; b.air.whoosh(b.m.pos, 0.5); } if (t > 0.16 && t < 0.34) b.glide(step / 0.18, dt); }
  t = 0; while (t < rest) { t += yield; if (stand && t > 0.16) { b.b.hold(stand, 7); if (!b.b.busy) b.b.pose(stand, 7); } }
}
/** Múa kiếm một mình. `lag`: chậm hơn người dẫn bao nhiêu giây, để cả hàng cùng múa mà không giống máy. */
export function* swords(b: Being, rounds = 1, lag = 0, turn = true): Act {
  const y = b.m.yaw; b.take('kiem'); b.set = true; try { b.b.hold('kdung', 6); b.b.pose('kdung', 6); yield* b.wait(0.9 + lag); while (rounds-- > 0) { b.b.hold('kthe', 6); b.b.pose('kthe', 6); yield* b.wait(0.7); let k = 0; for (const [n, d, r, s] of CUTS) { b.face = y + (turn && k > 5 ? Math.PI : 0); if (k === 6 && turn) { b.b.hold('kgiau', 9); b.b.pose('kgiau', 9); yield* b.turn(b.face, 0.25); } k++; yield* cut(b, n, d * 0.8, r, s); } if (turn) { b.face = y; b.b.hold('kgiau', 7); b.b.pose('kgiau', 7); yield* b.turn(y, 0.2); } } b.b.hold('kdung', 5); b.b.pose('kdung', 5); yield* b.wait(1.2); } finally { b.set = false; b.m.dash = false; b.take(null); b.b.hold('dung', 5); b.b.rest_(5); }
}
/** Đứng ngắm lưỡi kiếm của mình, rồi chống kiếm nhìn xa. */
export function* blade(b: Being, t: number): Act { b.take('kiem'); b.set = true; try { b.b.hold('kdung', 5); b.b.pose('kdung', 5); yield* b.wait(t * 0.4); b.b.hold('kthe3', 2.6); b.b.pose('kthe3', 2.6); yield* b.wait(t * 0.35); b.b.hold('kdung', 3); b.b.pose('kdung', 3); yield* b.wait(t * 0.25); } finally { b.set = false; b.take(null); b.b.hold('dung', 5); b.b.rest_(5); } }
/** Hái thuốc ở mấy luống `beds`: cúi xuống hái vài lá, đưa lên ngửi, bỏ vào khay, rồi sang luống khác. */
export function* herbs(b: Being, beds: THREE.Vector3[], t: number): Act {
  b.take('gio'); b.set = true; b.b.hold('bung', 6); b.b.pose('bung', 6); let last = -1; try { yield* b.wait(0.6); while (t > 0) { let k = Math.floor(Math.random() * beds.length); if (k === last) k = (k + 1) % beds.length; last = k; const q = beds[k], p = b.m.pos; A.set(p.x - q.x, 0, p.z - q.z).normalize().multiplyScalar(0.62); const at = new V(q.x + A.x, p.y, q.z + A.z), t0 = b.age; yield* b.walkTo(at, 0.95, 'bung', Math.atan2(q.x - at.x, q.z - at.z)); yield* b.turn(Math.atan2(q.x - p.x, q.z - p.z)); t -= b.age - t0;
      for (let n = Math.floor(some(2, 5)); n > 0; n--) { b.b.hold('bung', 4.5); b.b.play([{ t: 0, p: 'hai1' }, { t: 0.95, p: 'hai1' }, { t: 1.5, p: 'hai2' }, { t: 1.95, p: 'hai2' }], 1, 4.4); yield* b.wait(2.05 + some(0, 0.4)); t -= 2.3; } if (Math.random() < 0.6) { b.b.play([{ t: 0, p: 'ngui' }, { t: 1.7, p: 'ngui' }], 1, 4); yield* b.wait(2.1); t -= 2.1; } b.b.pose('bung', 4); yield* b.wait(some(0.5, 1.6)); }
  } finally { b.take(null); b.set = false; b.b.hold('dung', 5); b.b.rest_(5); }
}
/** Đứng đọc sách, lâu lâu lật trang, ngẩng lên nghĩ. */
export function* read(b: Being, t: number): Act { b.take('sach'); b.set = true; b.b.hold('sach', 5); b.b.pose('sach', 5); const eye = new V(); try { while (t > 0) { const s = some(3, 6.5); let u = 0; b.eye = eye; while (u < s) { u += yield; const y = b.m.yaw + Math.sin(u * 1.6) * 0.10; eye.set(Math.sin(y) * 0.44, 1.12 * b.grow, Math.cos(y) * 0.44).add(b.m.pos); } t -= s; b.eye = null; if (Math.random() < 0.4) { const w = some(1, 2.4); yield* b.wait(w); t -= w; } } } finally { b.eye = null; b.take(null); b.set = false; b.b.hold('dung', 5); b.b.rest_(5); } }
/** Đứng thổi sáo, người đưa theo điệu. `note`: thổi một hơi dài mấy giây. */
export function* flute(b: Being, t: number, note: (len: number) => void): Act { b.take('sao'); b.set = true; b.b.hold('sao', 4); b.b.pose('sao', 4); let n = 1.4; try { while (t > 0) { const dt = yield; t -= dt; b.m.bear += Math.sin(b.age * 0.9) * dt * 0.5; if ((n -= dt) < 0 && t > 1) { n = pick([0.45, 0.6, 0.9, 1.2, 1.8]); note(n); if (Math.random() < 0.18) n += 0.7; } } } finally { b.take(null); b.set = false; b.b.hold('dung', 4); b.b.rest_(4); } }

/** Chào người vừa tới: ngoái nhìn trước, xoay người lại rồi mới chắp tay cúi. */
export function* greet(b: Being, who: () => THREE.Vector3, deep = true): Act {
  const at = b.eye = new V(), keep = () => at.copy(who()); try { keep(); let t = 0; const y = Math.atan2(at.x - b.m.pos.x, at.z - b.m.pos.z), far = Math.abs(wrap(y - b.m.yaw)); while (t < 0.35) { t += yield; keep(); } if (b.on === 'dat' && far > 0.5) { b.face = y; t = 0; while (t < 2.2 && Math.abs(wrap(Math.atan2(at.x - b.m.pos.x, at.z - b.m.pos.z) - b.m.yaw)) > 0.3) { t += yield; keep(); b.face = Math.atan2(at.x - b.m.pos.x, at.z - b.m.pos.z); } }
    if (b.thing === null || b.thing === 'kiem') { const s = b.salute(deep ? 6 : 5); for (;;) { const r = s.next(yield); keep(); if (r.done) break; } } else { b.b.pose(b.thing === 'choi' ? 'choi1' : b.thing === 'gio' ? 'bung1' : 'dung', 4); t = 0; while (t < 1.4) { t += yield; keep(); } } t = 0; while (t < 1.1) { t += yield; keep(); }
  } finally { b.eye = null; }
}
/** Đang trò chuyện với người chơi: quay mặt lại, lời đang chạy thì đưa tay theo lời, hết lời thì đứng đợi. `saying`: lời có đang chạy không. */
export function* talk(b: Being, who: () => THREE.Vector3, saying: () => boolean): Act {
  const eye = b.eye = new V(), hold = b.thing, say = hold === 'choi' ? BROOM : hold === 'gio' ? TRAY : b.on === 'ngoi' ? KNELT : b.on === 'kiem' ? [] : TALK, base: PoseName = hold === 'choi' ? 'choi' : hold === 'gio' ? 'bung' : hold === 'kiem' ? 'kdung' : b.on === 'ngoi' ? 'ngoi' : pick(['khep', 'dung', 'nang'] as PoseName[]); const words = new Speech(); let next = 0.7, was = false; b.set = true; if (b.on !== 'kiem') { b.b.hold(base, 4.5); b.b.pose(base, 4.5); }
  try { for (;;) { const dt = yield; eye.copy(who()); if (b.on === 'dat') b.face = Math.atan2(eye.x - b.m.pos.x, eye.z - b.m.pos.z); const on = saying(), ride = b.on === 'kiem'; next -= dt; if (on) { words.step(b, dt, ride || hold === 'kiem' ? [] : say, base, eye); if (ride && (!was || next < 0)) { next = some(1.8, 3.4); b.ride.sign(pick(RIDING), next); } } else if (was) { next = 0.35; words.hush(); } else if (next < 0) { next = some(4, 8); if (!ride && hold !== 'kiem') b.b.pose(base, 3.4); } was = on; } }
  finally { b.eye = null; b.set = false; if (b.on === 'dat') { b.b.hold('dung', 4); b.b.rest_(4); } }
}
/** Hai người hẹn nhau ra một chỗ nói chuyện: đi tới, đứng cách nhau hơn một mét, chuyện trò, rồi chào nhau. Trả về việc của từng người. */
export function pair(a: Being, b: Being, at: THREE.Vector3, yaw: number, t: number): [Act, Act] {
  const c: Chat = { who: Math.random() < 0.5 ? 0 : 1, t: some(2, 4) }, gap = 0.66, here = [false, false]; const one = function* (me: Being, o: Being, i: 0 | 1): Act { const s = i ? 1 : -1, p = new V(at.x + Math.sin(yaw) * s * gap, at.y, at.z + Math.cos(yaw) * s * gap); yield* me.walkTo(p, some(1.0, 1.25), undefined, yaw + (i ? Math.PI : 0)); here[i] = true; let w = 0; while (!here[1 - i] && w < 14) { w += yield; me.eye = A.copy(o.m.pos).setY(o.m.pos.y + 1.5 * o.grow).clone(); me.face = Math.atan2(o.m.pos.x - me.m.pos.x, o.m.pos.z - me.m.pos.z); } me.eye = null; if (!here[1 - i]) return; yield* me.wait(i * 0.25); yield* me.act([{ t: 0, p: 'bao' }, { t: 0.7, p: 'bao' }], 6); yield* me.chat(o, c, i, t); if (Math.random() < 0.5) yield* me.act([{ t: 0, p: 'bao' }, { t: 0.8, p: 'bao' }], 6); };
  return [one(a, b, 0), one(b, a, 1)];
}
/** Ra dấu trên kiếm. */
export function* sign(b: Being, n: RideName, t: number): Act { b.ride.sign(n, t); yield* b.wait(t); }

/** Đường bay một vòng: từ `from` lên cao, lượn ra xa rồi về `to`; `u` từ 0 tới 1, hai đầu êm. */
export interface Loop { from: THREE.Vector3; to: THREE.Vector3; dir: number; R: number; high: number; T: number }
export function along(l: Loop, u: number, out: THREE.Vector3) { const e = u * u * u * (u * (u * 6 - 15) + 10), a = e * Math.PI * 2, s = Math.sin(l.dir), c = Math.cos(l.dir), x = l.R * (1 - Math.cos(a)), z = l.R * Math.sin(a) * 0.8; return out.lerpVectors(l.from, l.to, e).add(A.set(x * s + z * c, l.high * Math.sin(Math.PI * e) ** 1.2, x * c - z * s)); }
/** Gọi kiếm (nếu chưa đứng trên kiếm), bay theo đường `l` rồi đáp xuống cuối đường. */
export function* flight(b: Being, l: Loop, face: number | null = null): Act {
  const p = new V(), q = new V(); let t = 0; if (b.on !== 'kiem') { yield* b.mount(); while (t < 0.35) { const dt = yield; t += dt; b.f.chase(dt, l.from, q.set(0, 0, 0), 4, 26, b.f.yaw); } }
  for (t = 0; t < l.T; ) { const dt = yield; t = Math.min(l.T, t + dt); along(l, t / l.T, p); along(l, Math.min(1, t / l.T + 0.01), q).sub(p).divideScalar(0.01 * l.T); b.f.chase(dt, p, q, 2.8, 30, t > l.T * 0.8 ? face : null); }
  p.copy(l.to); for (t = 0; t < 0.9; ) { const dt = yield; t += dt; b.f.chase(dt, p, q.set(0, 0, 0), 3.4, 26, face); } b.face = face; yield* b.dismount(q.copy(l.to).setY(l.to.y - 0.34).clone());
}
/** Chào từ biệt rồi nhìn theo người ta một lúc. */
export function* bye(b: Being, who: () => THREE.Vector3): Act { const eye = b.eye = who().clone(); try { let t = 0; while (t < 0.15) t += yield; if (b.on !== 'kiem') { const s = b.thing === null || b.thing === 'kiem' ? b.salute(5) : b.wait(0.6); for (;;) { const r = s.next(yield); eye.copy(who()); if (r.done) break; } } t = 0; while (t < 1.6) { t += yield; eye.copy(who()); } } finally { b.eye = null; } }
