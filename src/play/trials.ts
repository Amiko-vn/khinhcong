import * as THREE from 'three';
import { FEEL, type Player } from '../player/controller';
import type { Character } from '../player/character';
import type { Sound } from '../core/audio';
import type { Effects } from '../core/fx';
import { COURSES, courseKey, medalOf, MEDALS, type Course } from './courses';
import { Ghost, keepTape, loadTape, Recorder } from './ghost';
import { Rings } from './rings';
import { save, store } from './save';

const V = THREE.Vector3, $ = (id: string) => document.getElementById(id)!;
/** 0:41,23 */
export const clock = (s: number) => { const c = Math.floor(s * 100 + 1e-6); return `${Math.floor(c / 6000)}:${String(Math.floor(c / 100) % 60).padStart(2, '0')},${String(c % 100).padStart(2, '0')}`; };
const secs = (s: number) => Math.abs(s).toFixed(2).replace('.', ',');
export interface Result { course: Course; t: number; medal: number; before: number | null }
type Phase = 'off' | 'count' | 'run' | 'done';

/** Một lượt bay thử thách: đếm ngược, qua lần lượt từng vòng gió, chấm hạng, đua với bóng mờ của lần nhanh nhất. */
export class Trials {
  course: Course | null = null; phase: Phase = 'off'; /** Giờ của lượt bay. */ t = 0; next = 0;
  rings = new Rings(); private wait = 0; private beat = 0; private prev = new V(); private splits: number[] = []; private rec: Recorder; ghost: Ghost; private key = ''; private feel: typeof FEEL | null = null; private noteT = 0;
  constructor(scene: THREE.Scene, private hero: Character, private player: Player, private sound: Sound, private fx: Effects, private to: { place(at: THREE.Vector3, yaw: number): void; finish(r: Result): void }) {
    this.ghost = new Ghost(hero); this.rec = new Recorder(hero); scene.add(this.rings.group, this.ghost.group);
  }
  get on() { return this.phase !== 'off'; }
  /** Đang đếm ngược: người đứng chờ, chưa nhận phím. */
  get held() { return this.phase === 'count'; }
  get target() { return this.on && this.phase !== 'done' ? this.rings.at(this.next).p : null; }

  start(c: Course) {
    if (this.course !== c) { this.course = c; this.key = courseKey(c); this.rings.lay(c.rings, new V(...c.start).setY(c.start[1] + 1)); this.ghost.use(null); const k = this.key; void loadTape(k).then(t => { if (this.key === k && save.best[k]) this.ghost.use(t); }); }
    // ai cũng bay bằng cùng một thông số thì giờ mới so được với nhau; độ nhạy chuột và độ nhòe là chuyện của mắt và tay nên giữ nguyên
    if (!this.feel) { this.feel = { ...FEEL }; for (const k of Object.keys(FEEL) as (keyof typeof FEEL)[]) if (k !== 'sens' && k !== 'blur') FEEL[k] = 1; }
    this.phase = 'count'; this.wait = 2.4; this.beat = 4; this.t = this.next = 0; this.splits = []; this.rec.start(); this.ghost.hide(); this.rings.light(0); this.to.place(new V(...c.start), c.yaw); $('delta').className = ''; this.noteT = 0;
  }
  again() { if (this.course) this.start(this.course); }
  quit() { if (this.feel) { Object.assign(FEEL, this.feel); this.feel = null; } this.phase = 'off'; this.course = null; this.key = ''; this.rings.clear(); this.ghost.hide(); $('count').textContent = ''; }

  /** Rơi xuống biển: trở lại vòng vừa qua, đồng hồ vẫn chạy. */
  fell() {
    if (this.phase !== 'run') return false; const c = this.course!, i = this.next - 1, at = i < 0 ? new V(...c.start) : this.rings.at(i).p.clone(), d = this.rings.at(this.next).p.clone().sub(at);
    this.to.place(at, i < 0 ? c.yaw : Math.atan2(d.x, d.z)); if (i >= 0) { this.player.vel.copy(d.setY(0).normalize().multiplyScalar(12)); this.player.vel.y = 6; } this.player.qi = 70; this.prev.copy(this.player.pos).setY(this.player.pos.y + 1); return true;
  }

  /** Gọi sau khi người đã đi xong bước của khung hình. */
  step(dt: number, eye: THREE.Vector3) {
    this.rings.update(dt); if ((this.noteT -= dt) < 0) $('delta').classList.remove('on'); const c = this.course, at = this.player.pos.clone().setY(this.player.pos.y + 1); if (!c) return;
    if (this.phase === 'count') {
      this.wait -= dt; const n = Math.ceil(this.wait / 0.8); if (n !== this.beat) { this.beat = n; const e = $('count'); e.textContent = n > 0 ? String(n) : 'Bay!'; e.classList.remove('tick'); void e.offsetWidth; e.classList.add('tick'); this.sound.beat(n <= 0); }
      if (this.wait <= 0) { this.phase = 'run'; this.prev.copy(at); }
    } else if (this.phase === 'run') {
      this.t += dt; if (this.t > 0.7) $('count').textContent = ''; const k = this.rings.cross(this.next, this.prev, at); this.prev.copy(at);
      if (k >= 0) this.pass(this.t - dt * (1 - k));
      if (this.phase === 'run') this.ghost.show(this.t, eye, this.player.pos);
    }
  }
  /** Chép dáng sau khi nhân vật đã dựng xong tư thế của khung hình. */
  record() { if (this.phase === 'run') this.rec.tick(this.t); }

  private pass(t: number) {
    const c = this.course!, r = this.rings.at(this.next), best = save.best[this.key], old = best?.splits[this.next]; this.splits.push(t); this.rings.pass(this.next); this.fx.ring(r.p, r.r + 1, r.n); this.sound.chime(this.next); this.player.qi = Math.min(100, this.player.qi + 30); this.next++;
    if (old !== undefined) { const d = t - old, e = $('delta'); e.textContent = `${d <= 0 ? '−' : '+'}${secs(d)}`; e.className = `on ${d <= 0 ? 'fast' : 'slow'}`; this.noteT = 1.8; }
    if (this.next < this.rings.count) { this.rings.light(this.next); return; }
    this.phase = 'done'; this.t = t; this.ghost.hide(); const before = best?.t ?? null, medal = medalOf(c, t);
    if (before === null || t < before) { save.best[this.key] = { t, splits: this.splits }; store(); this.rec.tick(t); const tape = this.rec.tape(); this.ghost.use(tape); void keepTape(this.key, tape); }
    this.sound.fanfare(medal); this.to.finish({ course: c, t, medal, before });
  }

  hud() {
    const c = this.course; if (!c) return; $('got').textContent = String(this.next); $('all').textContent = `${this.rings.count} vòng gió`; $('timer').textContent = clock(this.t);
    const m = medalOf(c, this.t), e = $('goal'); e.dataset.medal = String(m); e.textContent = m < 0 ? 'Quá mốc xếp hạng' : `${MEDALS[m]} ${clock(c.medals[m])}`;
  }
}

/** Danh sách đường bay trong bảng Thử thách. */
export function listCourses(el: HTMLElement, pick: (c: Course) => void) {
  el.replaceChildren(...COURSES.map(c => {
    const b = document.createElement('button'), best = save.best[courseKey(c)], m = best ? medalOf(c, best.t) : -1, add = (cls: string, s: string, tag = 'span') => { const x = document.createElement(tag); x.className = cls; x.textContent = s; b.append(x); return x; };
    b.type = 'button'; const disc = add('disc', ''); disc.dataset.medal = String(m); disc.title = m < 0 ? 'Chưa có hạng' : `Hạng ${MEDALS[m]}`; add('name', c.name, 'b'); add('best', best ? clock(best.t) : 'Chưa bay'); add('skill', c.skill); const goal = m === 0 ? -1 : m < 0 ? 2 : m - 1; add('mark', goal < 0 ? 'Đã đạt Vàng' : `${MEDALS[goal]} ${clock(c.medals[goal])}`); b.onclick = () => pick(c); return b;
  }));
}
export function showResult(r: Result) {
  const { course: c, t, medal: m, before } = r; $('r-name').textContent = c.name; $('r-time').textContent = clock(t); $('r-disc').dataset.medal = String(m); $('r-medal').textContent = m < 0 ? 'Chưa đạt hạng' : `Hạng ${MEDALS[m]}`;
  const goal = m === 0 ? -1 : m < 0 ? 2 : m - 1, a = before === null ? 'Đã về đích lần đầu. Lần sau sẽ có bóng mờ của chính bạn bay cùng.' : t < before ? `Kỷ lục mới, nhanh hơn lần trước ${secs(before - t)} giây.` : `Chậm hơn kỷ lục ${secs(t - before)} giây.`;
  $('r-note').textContent = goal < 0 ? a : `${a} Nhanh thêm ${secs(t - c.medals[goal])} giây nữa là đạt hạng ${MEDALS[goal]}.`;
}
