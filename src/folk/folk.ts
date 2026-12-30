import * as THREE from 'three';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Sound } from '../core/audio';
import { save } from '../play/save';
import { Figure } from './figure';
import { PEOPLE, type Ctx, type Person } from './people';
import { warm } from '../core/warm';

const V = THREE.Vector3, DOWN = new V(0, -1, 0), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clip = (x: number, m: number) => Math.min(m, Math.max(-m, x));
/** `rest`: tặng quà xong thì chừng này giây sau mới tặng tiếp; `see`: xa hơn chừng này mét thì khỏi vẽ; `load`: lại gần chừng này mới tải khối và ảnh. */
export const FOLK = { rest: 600, see: 190, load: 300, shade: 70, greet: 11, /** Dạo xa chỗ ở nhất chừng này mét; bước nhanh cỡ nào (m/s); mỗi mét được mấy radian của nhịp chân. */ stroll: 4.2, pace: 0.72, step: 6.3 };
interface One { p: Person; f: Figure; at: THREE.Vector3; yaw: number; ready: boolean; asked: boolean; bowT: number; met: boolean; note: number; hand: number;
  /** Dạo quanh: chỗ ở, đích đang tới, tốc độ, nhịp chân, đứng nghỉ còn mấy giây, hướng mặt khi đứng yên, tốc độ xoay người. */ home: THREE.Vector3; to: THREE.Vector3 | null; go: number; phase: number; amt: number; rest: number; face: number; spin: number; lift: number; seed: number }

/** Các nữ đạo hữu sống trên quần đảo: ngoái nhìn người tới gần, cúi chào, trò chuyện, tặng quà. */
export class Folk {
  group = new THREE.Group(); readonly all: One[] = []; near: One | null = null; talk: One | null = null; /** Đã nói chuyện được mấy giây. */ age = 0; private lines: string[] = []; private i = 0; private giving = false; private shown = 0; private to = new V(); private head = new V();
  constructor(private world: World, private player: Player, private sound: Sound, private give: (id: Person['id']) => void) {
    const ray = new V(), down = new V(0, -1, 0);
    PEOPLE.forEach((p, i) => { const h = world.raycast(ray.set(p.at[0], p.at[1] + 2.2, p.at[2]), down, 8); const at = new V(p.at[0], h ? h.point.y : p.at[1], p.at[2]); this.all.push({ p, f: new Figure(p.build, i + 1), at, home: at.clone(), to: null, go: 0, phase: 0, amt: 0, rest: 4 + i * 2, face: p.yaw, spin: 0, lift: at.y, seed: i * 7.3 + 1, yaw: p.yaw, ready: false, asked: false, bowT: 0, met: false, note: 0, hand: 0 }); }); this.group.add(this.all[0].f.chip());
  }
  private kit: [THREE.WebGLRenderer, THREE.Camera, THREE.Scene, THREE.WebGLRenderTarget] | null = null; private busy = false;
  /** Từ lúc này mới được tải: gọi khi đã vào game, để không ai phải đợi thêm ở màn mở đầu. */
  start(r: THREE.WebGLRenderer, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget) { this.kit = [r, cam, scene, rt]; }
  /** Tải một người, mỗi lúc một người thôi. Hỏng thì bỏ qua, game vẫn chơi được. */
  private async fetch(o: One) {
    const [r, cam, scene, rt] = this.kit!; o.asked = this.busy = true;
    try { const m = await o.f.build(); m.position.copy(o.at); m.rotation.y = o.yaw; for (const g of m.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]) for (const t of [g.material.map, g.material.normalMap]) if (t) { await new Promise(f => requestAnimationFrame(f)); r.initTexture(t); } /* đẩy ảnh lên card trước, mỗi khung hình một tấm, kẻo khựng lúc hiện ra */ await warm(r, m, cam, scene, rt); /* chương trình vẽ vào khung HDR khác chương trình vẽ thẳng ra màn hình, phải dựng đúng loại */ this.group.add(m); o.ready = true; } catch (e) { console.warn(`Không tải được ${o.p.name}`, e); }
    this.busy = false;
  }
  /** Tải hết cả bốn người, để thử nhanh. */
  async load() { for (const o of this.all) if (!o.asked) await this.fetch(o); }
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
      const o = this.near; if (!o) return; const r = this.rec(o), first = !r[0], due = this.due(o); this.talk = o; this.age = 0; this.i = 0; this.shown = 0; this.giving = due; o.bowT = o.bowT > 0 ? o.bowT : 1.9;
      this.lines = first ? [...o.p.first] : due ? o.p.again({ ...c, talks: r[0] }) : [o.p.idle[r[0] % o.p.idle.length]]; if (due) this.lines.push(o.p.gift); if (extra) this.lines.unshift(extra); r[0]++; this.sound.word(o.p.id); return;
    }
    if (this.shown < this.line.length) { this.shown = this.line.length; return; }
    if (this.last) { const o = this.talk; this.talk = null; if (this.giving) { this.rec(o)[1] = Date.now(); this.give(o.p.id); } return; }
    this.i++; this.shown = 0; this.sound.word(this.talk.p.id);
  }
  leave() { this.talk = null; }
  /** Phần câu đã hiện ra: chữ chạy dần như đang nói. */
  get text() { return this.line.slice(0, Math.ceil(this.shown)); }
  reset() { save.folk = []; this.talk = null; }

  update(dt: number, cam: THREE.Vector3, on: boolean) {
    const P = this.player; this.near = null; let best = 1e9; if (this.talk) this.age += dt, this.shown = Math.min(this.line.length, this.shown + dt * 46);
    for (const o of this.all) {
      if (o.p.rank && save.realm < o.p.rank) { if (o.ready) o.f.mesh.visible = false; if (this.talk === o) this.talk = null; continue; } // chưa tới cảnh giới thì người ấy chưa hiện thân
      if (!o.ready) { if (this.kit && !this.busy && !o.asked && cam.distanceTo(o.at) < FOLK.load) void this.fetch(o); continue; } const m = o.f.mesh, d = this.to.subVectors(P.pos, o.at), flat = Math.hypot(d.x, d.z), far = cam.distanceTo(o.at);
      m.visible = far < FOLK.see; for (const g of m.children) g.castShadow = far < FOLK.shade; if (!m.visible) continue;
      const talking = this.talk === o, close = on && flat < FOLK.greet && Math.abs(d.y) < 5;
      if (on && flat < o.p.reach && Math.abs(d.y) < 1.8 && P.mode === 'ground' && flat < best) { best = flat; this.near = o; }
      if (talking && (flat > o.p.reach + 2.2 || !on)) this.talk = null;
      // đừng đi xuyên qua người
      if (on && P.mode === 'ground' && Math.abs(d.y) < 1.5 && flat < o.p.wide + 0.3 && flat > 1e-3) { const k = (o.p.wide + 0.3 - flat) / flat; P.pos.x += d.x * k; P.pos.z += d.z * k; }
      // dạo quanh, dừng lại khi có người tới gần; xoay người lại khi trò chuyện
      const face = Math.atan2(d.x, d.z), meet = talking || (close && flat < 6.5); if (o.p.turns && far < 90) this.stroll(o, dt, talking ? face : meet ? o.face + clip(wrap(face - o.face), 0.6) : null, meet); m.position.copy(o.at); m.rotation.y = o.yaw; this.carry(o, dt, talking);
      // ngoái nhìn: chỉ khi người tới gần và không ở hẳn sau lưng
      const a = wrap(face - o.yaw), see = close && Math.abs(a) < 2.1, t = performance.now() * 0.001 + o.p.at[0], hgt = o.p.build.neck + 0.1; this.head.set(P.pos.x, P.pos.y + 1.55, P.pos.z).sub(o.at);
      const nod = talking && this.shown < this.line.length ? Math.sin(t * 5.1) * 0.028 + Math.sin(t * 2.3) * 0.03 : 0;
      o.f.update(dt, see ? { x: clip(a, 0.85), y: Math.min(0.13, Math.max(-0.42, -Math.atan2(this.head.y - hgt, Math.max(flat, 0.8)) * 0.8)) + nod, z: Math.sin(t * 0.9) * 0.03 * +talking } : { x: Math.sin(t * 0.21) * 0.22 + Math.sin(t * 0.53) * 0.08, y: (o.p.id === 'huyen' ? 0.16 : 0.02) + Math.sin(t * 0.31) * 0.04, z: Math.sin(t * 0.17) * 0.03 }, see ? 1 : 0);
      if (close && !o.met) { o.met = true; o.bowT = 1.9; } if (!close && flat > 40) o.met = false;
      o.bowT = Math.max(0, o.bowT - dt); const b = o.bowT / 1.9; o.f.bow = b > 0 ? Math.sin(Math.PI * b) ** 1.4 : 0;
      if (o.p.id === 'huyen') this.strum(o, dt, on ? Math.max(0, 1 - far / 62) : 0, talking);
    }
  }
  /** Đi dạo quanh chỗ ở: chọn một chỗ trống trong sân, xoay người lại rồi thong thả bước tới, đứng ngắm cảnh một lúc. `look`: hướng cần quay mặt về khi đứng lại. */
  private stroll(o: One, dt: number, look: number | null, stop: boolean) {
    if (stop) o.to = null, o.rest = Math.max(o.rest, 3 + (o.seed % 3)); else if (!o.to && (o.rest -= dt) <= 0) { o.to = this.spot(o); o.rest = 5 + Math.random() * 9; if (!o.to) o.face = o.yaw; }
    let want = look ?? o.face, go = 0; if (o.to) { const x = o.to.x - o.at.x, z = o.to.z - o.at.z, l = Math.hypot(x, z); want = Math.atan2(x, z); const off = Math.abs(wrap(want - o.yaw)); go = FOLK.pace * Math.min(1, Math.max(0, 1.25 - off * 1.4)) * Math.min(1, l / 0.55 + 0.12); if (l < 0.10) { o.to = null; o.face = Math.random() < 0.5 ? o.p.yaw : o.yaw + (Math.random() - 0.5) * 1.6; } }
    // xoay có đà: tăng dần rồi hãm lại, không quay phắt như con rối
    const e = wrap(want - o.yaw), v = clip(e * 2.2, 1.35); o.spin += (v - o.spin) * Math.min(1, dt * 5); o.yaw = wrap(o.yaw + o.spin * dt); o.go += clip(go - o.go, dt * 1.1); if (o.go > 1e-3) { o.at.x += Math.sin(o.yaw) * o.go * dt; o.at.z += Math.cos(o.yaw) * o.go * dt; }
    const turn = Math.min(1, Math.abs(o.spin) / 0.9) * 0.42, amt = Math.max(Math.min(1, o.go / FOLK.pace), turn); o.amt += (amt - o.amt) * Math.min(1, dt * 4.5); o.phase = (o.phase + (o.go * FOLK.step + Math.abs(o.spin) * 2.6 * (1 - Math.min(1, o.go / 0.4))) * dt) % (Math.PI * 2); o.f.stride(o.phase, o.amt);
    if (o.go > 0.02) { const h = this.world.raycast(this.eye.set(o.at.x, o.at.y + 1.1, o.at.z), DOWN, 2.4); if (h) o.lift = h.point.y; } o.at.y += (o.lift - o.at.y) * Math.min(1, dt * 10);
  }
  private eye = new V(); private way = new V();
  /** Một chỗ gần đó đi thẳng tới được: không vướng tường, cột, và mặt đất không hụt bậc. */
  private spot(o: One) {
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * Math.PI * 2, r = 1.2 + Math.random() * (FOLK.stroll - 1.2), t = new V(o.home.x + Math.sin(a) * r, o.at.y, o.home.z + Math.cos(a) * r), l = Math.hypot(t.x - o.at.x, t.z - o.at.z); if (l < 1.4) continue; this.way.set((t.x - o.at.x) / l, 0, (t.z - o.at.z) / l); let ok = true;
      for (const y of [0.35, 1.0]) for (const s of [-0.38, 0.38]) if (ok && this.world.raycast(this.eye.set(o.at.x + this.way.z * s, o.at.y + y, o.at.z - this.way.x * s), this.way, l + 0.6)) ok = false;
      let y = o.at.y; for (let q = 0.4; ok && q <= l + 0.4; q += 0.4) { const h = this.world.raycast(this.eye.set(o.at.x + this.way.x * q, y + 1.1, o.at.z + this.way.z * q), DOWN, 2.2); if (!h || Math.abs(h.point.y - y) > 0.16 || h.normal.y < 0.9 || Math.abs(h.point.y - o.home.y) > 0.4) ok = false; else y = h.point.y; }
      if (ok) return t;
    }
    return null;
  }
  /** Dáng đứng: lâu lâu dồn trọng tâm sang chân kia, vai xoay nhẹ; khi nói chuyện thì người động theo lời. */
  private carry(o: One, dt: number, talking: boolean) {
    const t = uT() + o.seed * 3, p = o.f.pose, still = 1 - o.amt, saying = talking && this.shown < this.line.length, sit = o.p.id === 'huyen', lean = Math.tanh(Math.sin(t * 0.23) * 2.6 + Math.sin(t * 0.11 + 1) * 1.4);
    const x = sit ? Math.sin(t * 0.55) * 0.07 : (lean * 0.045 + Math.sin(t * 0.37) * 0.03) * still + (saying ? Math.sin(t * 1.9) * 0.045 : 0) + o.spin * 0.10, y = sit ? Math.sin(t * 0.55 + 0.7) * 0.075 : lean * 0.050 * still, z = sit ? 0.03 + Math.sin(t * 1.1) * 0.035 : o.go * 0.045 + (saying ? 0.025 + Math.sin(t * 2.6) * 0.018 : 0); const k = Math.min(1, dt * 2.6); p.x += (x - p.x) * k; p.y += (y - p.y) * k; p.z += (z - p.z) * k;
  }
  /** Cầm tu gảy đàn: mỗi nốt một bàn tay nhấc lên rồi hạ xuống dây. */
  private strum(o: One, dt: number, loud: number, hush: boolean) {
    const w = o.f.play, k = Math.exp(-dt * 7); w.x *= k; w.y *= k; w.z += (Math.sin(uT() * 0.9) * 0.016 - w.z) * dt * 3; w.w += (Math.sin(uT() * 0.7 + 1) * 0.034 - w.w) * dt * 3;
    if ((o.note -= dt) > 0) return; o.note = [0.42, 0.42, 0.84, 0.84, 1.26, 2.6][Math.floor(Math.random() * 6)] * (hush ? 1.8 : 1); o.hand ^= 1; if (o.hand) w.x = 0.028; else w.y = 0.022; if (loud > 0.02) this.sound.qin(loud * loud * (hush ? 0.35 : 1));
  }
  /** Vị cao nhân đã hiện thân mà người chơi chưa gặp lần nào. */
  get stranger() { return this.all.find((o, i) => o.p.rank && save.realm >= o.p.rank && !save.folk[i]?.[0]) ?? null; }
  /** Tên người ở gần nhất trong khoảng nhìn rõ, để ghi trên đầu. */
  label(cam: THREE.Vector3) { let b: One | null = null, d = 26; for (const o of this.all) { const q = cam.distanceTo(o.at); if (o.ready && save.realm >= (o.p.rank ?? 0) && q < d && this.talk !== o) { d = q; b = o; } } return b; }
}
const uT = () => performance.now() * 0.001;
