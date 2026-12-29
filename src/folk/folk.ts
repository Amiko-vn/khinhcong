import * as THREE from 'three';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Sound } from '../core/audio';
import { save } from '../play/save';
import { Figure } from './figure';
import { PEOPLE, type Ctx, type Person } from './people';

const V = THREE.Vector3, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clip = (x: number, m: number) => Math.min(m, Math.max(-m, x));
/** `rest`: tặng quà xong thì chừng này giây sau mới tặng tiếp; `see`: xa hơn chừng này mét thì khỏi vẽ; `load`: lại gần chừng này mới tải khối và ảnh. */
export const FOLK = { rest: 600, see: 190, load: 300, shade: 70, greet: 11 };
interface One { p: Person; f: Figure; at: THREE.Vector3; yaw: number; ready: boolean; asked: boolean; bowT: number; met: boolean; note: number; hand: number }

/** Các nữ đạo hữu sống trên quần đảo: ngoái nhìn người tới gần, cúi chào, trò chuyện, tặng quà. */
export class Folk {
  group = new THREE.Group(); readonly all: One[] = []; near: One | null = null; talk: One | null = null; /** Đã nói chuyện được mấy giây. */ age = 0; private lines: string[] = []; private i = 0; private giving = false; private shown = 0; private to = new V(); private head = new V();
  constructor(world: World, private player: Player, private sound: Sound, private give: (id: Person['id']) => void) {
    const ray = new V(), down = new V(0, -1, 0);
    PEOPLE.forEach((p, i) => { const h = world.raycast(ray.set(p.at[0], p.at[1] + 2.2, p.at[2]), down, 8); this.all.push({ p, f: new Figure(p.build, i + 1), at: new V(p.at[0], h ? h.point.y : p.at[1], p.at[2]), yaw: p.yaw, ready: false, asked: false, bowT: 0, met: false, note: 0, hand: 0 }); });
  }
  private kit: [THREE.WebGLRenderer, THREE.Camera, THREE.Scene, THREE.WebGLRenderTarget] | null = null; private busy = false;
  /** Từ lúc này mới được tải: gọi khi đã vào game, để không ai phải đợi thêm ở màn mở đầu. */
  start(r: THREE.WebGLRenderer, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget) { this.kit = [r, cam, scene, rt]; }
  /** Tải một người, mỗi lúc một người thôi. Hỏng thì bỏ qua, game vẫn chơi được. */
  private async fetch(o: One) {
    const [r, cam, scene, rt] = this.kit!; o.asked = this.busy = true;
    try { const m = await o.f.build(); m.position.copy(o.at); m.rotation.y = o.yaw; r.setRenderTarget(rt); const made = r.compileAsync(m, cam, scene); r.setRenderTarget(null); /* chương trình vẽ vào khung HDR khác chương trình vẽ thẳng ra màn hình, phải dựng đúng loại */ await made; for (const t of [m.material.map, m.material.normalMap]) if (t) { await new Promise(f => requestAnimationFrame(f)); r.initTexture(t); } /* đẩy ảnh lên card trước, mỗi khung hình một tấm, kẻo khựng lúc hiện ra */ this.group.add(m); o.ready = true; } catch (e) { console.warn(`Không tải được ${o.p.name}`, e); }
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
  press(c: Omit<Ctx, 'talks'>) {
    if (!this.talk) {
      const o = this.near; if (!o) return; const r = this.rec(o), first = !r[0], due = this.due(o); this.talk = o; this.age = 0; this.i = 0; this.shown = 0; this.giving = due; o.bowT = o.bowT > 0 ? o.bowT : 1.9;
      this.lines = first ? [...o.p.first] : due ? o.p.again({ ...c, talks: r[0] }) : [o.p.idle[r[0] % o.p.idle.length]]; if (due) this.lines.push(o.p.gift); r[0]++; this.sound.word(o.p.id); return;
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
      if (!o.ready) { if (this.kit && !this.busy && !o.asked && cam.distanceTo(o.at) < FOLK.load) void this.fetch(o); continue; } const m = o.f.mesh, d = this.to.subVectors(P.pos, o.at), flat = Math.hypot(d.x, d.z), far = cam.distanceTo(o.at);
      m.visible = far < FOLK.see; m.castShadow = far < FOLK.shade; if (!m.visible) continue;
      const talking = this.talk === o, close = on && flat < FOLK.greet && Math.abs(d.y) < 5;
      if (on && flat < o.p.reach && Math.abs(d.y) < 1.8 && P.mode === 'ground' && flat < best) { best = flat; this.near = o; }
      if (talking && (flat > o.p.reach + 2.2 || !on)) this.talk = null;
      // đừng đi xuyên qua người
      if (on && P.mode === 'ground' && Math.abs(d.y) < 1.5 && flat < o.p.wide + 0.3 && flat > 1e-3) { const k = (o.p.wide + 0.3 - flat) / flat; P.pos.x += d.x * k; P.pos.z += d.z * k; }
      // xoay người lại khi trò chuyện, xong thì quay về chỗ cũ
      const face = Math.atan2(d.x, d.z); if (o.p.turns) { const want = talking ? face : close ? o.p.yaw + clip(wrap(face - o.p.yaw), 0.5) : o.p.yaw, e = wrap(want - o.yaw); o.yaw += clip(e * Math.min(1, dt * 2.4), dt * 1.5); } m.rotation.y = o.yaw;
      // ngoái nhìn: chỉ khi người tới gần và không ở hẳn sau lưng
      const a = wrap(face - o.yaw), see = close && Math.abs(a) < 2.1, t = performance.now() * 0.001 + o.p.at[0], hgt = o.p.build.neck + 0.1; this.head.set(P.pos.x, P.pos.y + 1.55, P.pos.z).sub(o.at);
      const nod = talking && this.shown < this.line.length ? Math.sin(t * 5.1) * 0.028 + Math.sin(t * 2.3) * 0.03 : 0;
      o.f.update(dt, see ? { x: clip(a, 0.85), y: Math.min(0.13, Math.max(-0.42, -Math.atan2(this.head.y - hgt, Math.max(flat, 0.8)) * 0.8)) + nod, z: Math.sin(t * 0.9) * 0.03 * +talking } : { x: Math.sin(t * 0.21) * 0.22 + Math.sin(t * 0.53) * 0.08, y: (o.p.id === 'huyen' ? 0.16 : 0.02) + Math.sin(t * 0.31) * 0.04, z: Math.sin(t * 0.17) * 0.03 }, see ? 1 : 0);
      if (close && !o.met) { o.met = true; o.bowT = 1.9; } if (!close && flat > 40) o.met = false;
      o.bowT = Math.max(0, o.bowT - dt); const b = o.bowT / 1.9; o.f.bow = b > 0 ? Math.sin(Math.PI * b) ** 1.4 : 0;
      if (o.p.id === 'huyen') this.strum(o, dt, on ? Math.max(0, 1 - far / 62) : 0, talking);
    }
  }
  /** Cầm tu gảy đàn: mỗi nốt một bàn tay nhấc lên rồi hạ xuống dây. */
  private strum(o: One, dt: number, loud: number, hush: boolean) {
    const w = o.f.play, k = Math.exp(-dt * 7); w.x *= k; w.y *= k; w.z += (Math.sin(uT() * 0.9) * 0.016 - w.z) * dt * 3; w.w += (Math.sin(uT() * 0.7 + 1) * 0.034 - w.w) * dt * 3;
    if ((o.note -= dt) > 0) return; o.note = [0.42, 0.42, 0.84, 0.84, 1.26, 2.6][Math.floor(Math.random() * 6)] * (hush ? 1.8 : 1); o.hand ^= 1; if (o.hand) w.x = 0.028; else w.y = 0.022; if (loud > 0.02) this.sound.qin(loud * loud * (hush ? 0.35 : 1));
  }
  /** Tên người ở gần nhất trong khoảng nhìn rõ, để ghi trên đầu. */
  label(cam: THREE.Vector3) { let b: One | null = null, d = 26; for (const o of this.all) { const q = cam.distanceTo(o.at); if (o.ready && q < d && this.talk !== o) { d = q; b = o; } } return b; }
}
const uT = () => performance.now() * 0.001;
