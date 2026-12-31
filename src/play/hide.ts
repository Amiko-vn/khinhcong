import * as THREE from 'three';
import type { Beasts } from '../beast/beasts';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { Hue } from '../core/burst';
import type { Character } from '../player/character';
import type { Player } from '../player/controller';
import type { Input } from '../core/input';
import { rankOf } from '../player/regalia';
import { gapOf } from './rank';
import { REALMS, type Path } from './realm';
import { save, veil } from './save';
import type { Vital } from './vital';

const V = THREE.Vector3, UP = new V(0, 1, 0), $ = (id: string) => document.getElementById(id)!;
/** Liễm Tức Thuật. `from`: từ cảnh giới nào thì giấu được; `rest`: bộc phát xong bao lâu mới giấu lại được; `far`: bộc phát thì ai trong chừng này mét cũng đứng khựng, `awe` là mấy giây. */
export const HIDE = { from: 3, rest: 45, far: 70, awe: 2.8, wear: 1.3, burst: 0.75 };
/** Màu khí của một cảnh giới, hạ xuống để ánh sáng rộng không loá trắng. */
const soft = (r: number, k = 0.8): Hue => { const q = rankOf(r).qi, m = Math.max(...q); return [(q[0] / m) * k, (q[1] / m) * k, (q[2] / m) * k]; };

export interface HideEvents { toast(s: string, t?: number): void; /** Cảnh giới vừa đổi: thay pháp luân, phi kiếm, phím. */ changed(): void; /** Nạp sẵn chiêu và áo của một cảnh giới. */ ready(r: number): Promise<unknown>; /** Bộc phát: thẻ tên, chậm lại, trời sáng. */ reveal(name: string, /** Bị ép phải lộ, không phải tự mình bộc phát. */ forced: boolean): void; busy(): string }

/** Giấu tu vi xuống một cảnh giới thấp hơn: áo, khí, chiêu thức, khí huyết, sức đánh đều chỉ còn mức ấy. Bộc phát thì trở về tu vi thật. */
export class Hide {
  /** Đang mở bảng chọn mức giấu. */ open = false; /** Còn mấy giây mới giấu lại được. */ rest = 0; private at = 0; private t = -1; private rows: HTMLElement[] = []; private wait = false; private born = 0;
  constructor(private player: Player, private hero: Character, private fx: Effects, private sound: Sound, private path: Path, private vital: Vital, private beasts: Beasts, private on: HideEvents) {
    vital.guard = () => { if (!veil.on) return false; this.burst(false, true); return true; }; // giấu chỉ là thu khí tức, thân thể vẫn là thân thể của tu vi thật: đòn đủ hạ mức đang giấu thì chân thân hiện ra đỡ, từ đó chỉ ai đánh nổi tu vi thật mới hạ được
  }
  get able() { return veil.on || save.realm >= HIDE.from; }
  /** Phím L: đang giấu thì bộc phát, không thì mở bảng chọn. */
  press() {
    if (veil.on) { this.burst(); return; } if (this.open) { this.shut(); return; } if (this.wait) return;
    if (!this.able) { this.on.toast(`Từ ${REALMS[HIDE.from].name} mới giấu được tu vi`, 2.4); return; } const no = this.on.busy(); if (no) { this.on.toast(no, 2.4); return; } if (this.rest > 0) { this.on.toast(`Khí tức còn đang cuộn trào, đợi thêm ${Math.ceil(this.rest)} giây`, 2.2); return; }
    this.open = true; this.at = Math.max(0, save.realm - 2); this.list();
  }
  shut() { this.open = false; $('veil').hidden = true; }
  private list() {
    const L = $('veil-list'); L.replaceChildren(...(this.rows = REALMS.slice(0, save.realm).map((r, i) => { const e = document.createElement('li'), k = document.createElement('kbd'); k.textContent = String(i + 1); k.className = 'for-keys'; e.append(k, r.name); return e; }))); this.mark(); $('veil').hidden = false;
  }
  private mark() { this.rows.forEach((e, i) => e.classList.toggle('on', i === this.at)); }
  /** Bảng đang mở thì phím số chọn mức; tay cầm thì chữ thập trái phải rồi xuống để nhận. Gọi trước bước vật lý. */
  keys(input: Input) {
    if (!this.open) return; if (this.on.busy()) { this.shut(); return; } if (input.pad.on) { const by = +input.take('Digit3') - +input.take('Digit2'); if (by) { this.at = (this.at + by + save.realm) % save.realm; this.mark(); this.sound.chime(1); } if (input.take('KeyG')) void this.sink(this.at); return; }
    for (let i = 0; i < 9; i++) if (input.take(`Digit${i + 1}`) && i < save.realm) { void this.sink(i); return; }
  }
  /** Thu khí tức về, chỉ còn tỏ ra ở cảnh giới `r`. */
  async sink(r: number) {
    this.shut(); if (this.wait) return; this.wait = true; try { await this.on.ready(r); } finally { this.wait = false; } const was = this.vital.part, from = save.realm; if (this.on.busy() || !this.path.hide(r)) return;
    this.vital.hp = this.vital.max * was; const p = this.player; if (!p.gift.fly) { p.aloft = false; if (p.mode === 'fly') p.mode = 'air'; } this.on.changed(); void this.hero.robe.wear(r, HIDE.wear); this.t = 0;
    const c = soft(from), f = p.pos.clone().setY(p.pos.y + 0.12), at = () => p.pos.clone().setY(p.pos.y + 0.12); this.fx.burst.rune(f, UP, 3.4, c, 1.5, -1.6, at); this.fx.burst.rune(f, UP, 1.7, c, 1.7, 2.2, at); this.sound.charge(1.1); this.on.toast(`Khí tức thu lại, chỉ còn ${REALMS[r].name}. [L] bộc phát`, 3.6);
  }
  /** Bộc phát, trở về tu vi thật. `quiet`: rời trận mà về, không phô trương; `forced`: suýt bị đánh gục nên chân thân tự hộ thể. */
  burst(quiet = false, forced = false) {
    if (!veil.on) return; const low = save.realm; this.path.show(); this.on.changed(); void this.hero.robe.wear(save.realm, quiet ? 0 : HIDE.burst); this.t = -1; if (quiet) { this.vital.hp = this.vital.max * Math.max(0.5, this.vital.part); return; }
    this.rest = HIDE.rest; this.vital.full(); const p = this.player, r = save.realm, c = soft(r), hot = rankOf(r).qi, B = this.fx.burst, f = p.pos.clone().setY(p.pos.y + 0.12), chest = p.pos.clone().setY(p.pos.y + 1.1), at = () => p.pos.clone().setY(p.pos.y + 0.12), k = r - low; p.qi = 100; p.cool.fill(0); p.wane.fill(0); if (p.sitting) p.sitting = false;
    B.rune(f, UP, 7 + r * 1.3, c, 2.8, 0.9, at); B.rune(f, UP, 3.5 + r * 0.6, c, 2.4, -1.4, at); B.pillar(f, 60 + r * 16, 6 + r, c, 2); B.flash(chest, 5 + r * 0.7, hot, 0.32); B.petals(chest, 50 + r * 12, c, 15, 0.24); for (const q of [6, 14, 28, 46]) this.fx.ring(f, q, undefined, true); this.fx.puff(f, 40, { v: 13, up: 1, size: 1.6, a: 0.34 });
    for (let i = 0; i < 90; i++) { const a = Math.random() * 6.283, q = 0.5 + Math.random() * 1.2; this.fx.mote(new V(Math.cos(a) * q, Math.random() * 1.8, Math.sin(a) * q).add(p.pos), new V(Math.cos(a) * (5 + Math.random() * 10), 4 + Math.random() * 12, Math.sin(a) * (5 + Math.random() * 10)), 0.12 + Math.random() * 0.1, 1.2, hot); }
    // uy áp: ai kém cảnh giới đứng khựng, kém càng xa khựng càng lâu
    for (const f of this.beasts.near(HIDE.far)) { if (f.lair.rank === undefined) continue; const g = gapOf(f.lair.rank); if (g < 1) continue; f.ice = Math.max(f.ice, HIDE.awe * Math.min(1, 0.4 + g * 0.2)); f.danger = false; const h = f.heart; B.flash(h, 2.4, c, 0.3); }
    this.sound.thunder(1, 0); this.sound.roar(0.5 + k * 0.05); this.sound.ascend(true); this.on.reveal(this.path.title, forced);
  }
  step(dt: number) {
    this.rest = Math.max(0, this.rest - dt); if (this.t < 0) return; this.t += dt; const p = this.player, chest = p.pos.clone().setY(p.pos.y + 1.1); // khí quanh người chảy ngược vào đan điền
    if (this.t > 1.3) { this.t = -1; this.fx.burst.flash(chest, 1.6, soft(save.realm, 1), 0.25); return; } this.born += dt * 110; while (this.born > 1) { this.born--; const a = Math.random() * 6.283, r = (2.6 - this.t * 1.4) * (0.7 + Math.random() * 0.5), q = new V(Math.cos(a) * r, (Math.random() - 0.4) * 2.2, Math.sin(a) * r); this.fx.mote(q.clone().add(chest), q.multiplyScalar(-2.1).add(new V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(2)).add(p.vel), 0.07 + Math.random() * 0.06, 0.45, rankOf(veil.realm).qi); }
  }
}
