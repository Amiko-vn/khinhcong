import type { Input } from '../core/input';
import type { Sound } from '../core/audio';
import { GREAT, KINS, type KinId } from '../beast/kin';
import type { Spirits } from '../beast/spirit';
import { REALMS } from '../play/realm';
import { save } from '../play/save';

const $ = (id: string) => document.getElementById(id)!, BASE = new URL(import.meta.env.BASE_URL, document.baseURI).href, WIDE = 5;
/** Chân dung của từng linh thú. */
export const faceOf = (id: KinId) => `${BASE}beast/anh/${id}.avif`;
const el = (tag: string, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };

/** Bảng linh thú (phím N): mỗi con một chân dung. Con đã kết duyên thì gọi đi cùng, con chưa gặp thì chỉ đường tới; và ô tuyệt kỹ của con đang đi cùng. */
export class Roster {
  open = false; private at = 0; private cards: HTMLElement[] = []; private shown = ''; private slot = $('pet');
  constructor(private spirits: Spirits, private sound: Sound) {}
  press() { if (this.open) { this.shut(); return; } this.open = true; this.at = Math.max(0, KINS.findIndex(k => k.id === save.pet)); this.list(); this.sound.chime(1); }
  shut() { this.open = false; $('kins').hidden = true; }
  private list() {
    this.cards = KINS.map((k, i) => {
      const e = el('li'), has = save.kin.includes(k.id), img = document.createElement('img'), key = el('kbd', String(i + 1), 'for-keys'); img.src = faceOf(k.id); img.alt = ''; e.style.setProperty('--hue', `rgb(${k.hue.map(v => Math.round(Math.min(1, 0.25 + v * 0.36) * 255)).join(' ')})`);
      e.append(img, key, el('b', k.name), el('span', has ? GREAT[k.id].name : this.spirits.seek === k.id ? 'đang chỉ đường' : `${k.place}, từ ${REALMS[k.realm].name}`)); e.classList.toggle('none', !has); e.classList.toggle('here', k.id === save.pet); return e;
    });
    const rest = el('li', '', 'rest'); rest.append(el('i'), el('kbd', '0', 'for-keys'), el('b', 'Cho nghỉ'), el('span', 'linh thú về núi')); this.cards.push(rest); $('kins-list').replaceChildren(...this.cards); this.mark(); $('kins').hidden = false;
  }
  /** Dòng lời dưới bảng: con đang trỏ tới (tay cầm) hoặc con đang đi cùng giúp được gì. */
  private mark() { this.cards.forEach((e, i) => e.classList.toggle('on', i === this.at)); const k = KINS[this.at]; $('kins-say').textContent = k ? (save.kin.includes(k.id) ? `${k.name}: ${k.boon}` : `${k.name}: chọn để được chỉ đường tới ${k.place}`) : 'Linh thú về núi nghỉ, khi nào gọi lại tới'; }
  /** Bảng đang mở thì phím số chọn con; tay cầm thì chữ thập trái phải, xuống để nhận. Gọi trước bước vật lý. */
  keys(input: Input) {
    if (!this.open) return; const n = this.cards.length;
    if (input.pad.on) { if (input.take('KeyQ')) { this.shut(); return; } const by = +input.take('Digit3') - +input.take('Digit2'), up = input.take('Digit1'); if (by || up) { this.at = (this.at + by + (up ? WIDE : 0) + n) % n; this.mark(); this.sound.chime(1); } if (input.take('KeyG')) this.pick(this.at); return; }
    for (let i = 0; i < 10; i++) if (input.take(`Digit${i}`)) { this.pick(i ? i - 1 : n - 1); return; }
  }
  private pick(i: number) { this.shut(); this.spirits.choose(KINS[i]?.id ?? null); }
  /** Ô tuyệt kỹ: chân dung con đang đi cùng, vòng tối rút dần trong lúc nó hồi linh lực. */
  draw(hidden: boolean) {
    const w = hidden ? null : this.spirits.wane, e = this.slot; e.hidden = !w; if (!w) return; if (this.shown !== w.id) { this.shown = w.id; (e.firstElementChild as HTMLImageElement).src = faceOf(w.id); e.lastElementChild!.textContent = w.name; }
    e.style.setProperty('--c', `${(w.part * 360).toFixed(0)}deg`); e.classList.toggle('dry', w.part === 0 && w.dry); if (e.classList.contains('live') !== w.live) e.classList.toggle('live', w.live);
  }
}
