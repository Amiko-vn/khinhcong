import { Vector3 } from 'three';
import type { Player } from '../player/controller';
import type { Sound } from '../core/audio';
import { save, store } from './save';

const $ = (id: string) => document.getElementById(id)!;
/** Chỗ bắt đầu: sân trước đại điện, đủ rộng để tập mọi chiêu mà không rơi xuống biển. */
export const YARD = new Vector3(0, 43, 104), YARD_YAW = Math.PI;
/** `need`: phải làm bao nhiêu; `did`: khung hình này làm được bao nhiêu. */
interface Step { say: string; keys: string[]; need: number; did(p: Player, e: string[], dt: number): number }
const has = (e: string[], ...k: string[]) => (e.some(x => k.includes(x)) ? 1 : 0);
const STEPS: Step[] = [
  { keys: ['W', 'A', 'S', 'D'], say: 'Rê chuột để nhìn quanh, giữ phím để chạy', need: 14, did: (p, _, dt) => (p.mode === 'ground' && p.going ? p.speed * dt : 0) },
  { keys: ['Space'], say: 'Nhảy lên', need: 1, did: (_, e) => has(e, 'jump') },
  { keys: ['Space', 'Space', 'Space'], say: 'Nhảy, rồi đạp mây nhảy thêm ba đoạn nữa trên không', need: 1, did: (_, e) => has(e, 'air3') },
  { keys: ['Shift'], say: 'Nhảy lên rồi lướt trên không', need: 1, did: (_, e) => has(e, 'dash') },
  { keys: ['F'], say: 'Đại khinh công: phóng vút lên trời, tốn nhiều khí', need: 1, did: (_, e) => has(e, 'leap') },
  { keys: ['F', 'Giữ Space'], say: 'Từ trên cao, giữ phím để lượn theo hướng nhìn', need: 2, did: (p, _, dt) => (p.mode === 'glide' ? dt : 0) },
  { keys: ['G'], say: 'Đáp xuống đất, đứng yên rồi ngồi tĩnh toạ', need: 2.6, did: (p, _, dt) => (p.sitting ? dt : 0) },
];

/** Màn tập: mỗi lần chỉ hiện một chiêu, làm được mới sang chiêu sau. Không ép giờ, rơi cũng không sao. */
export class Lesson {
  on = false; i = 0; private sum = 0; private rest = 0;
  constructor(private player: Player, private sound: Sound, private end: (skipped: boolean) => void) {}
  start() { this.on = true; this.i = this.sum = this.rest = 0; this.draw(); }
  stop(skipped: boolean) { if (!this.on) return; this.on = false; $('lesson').hidden = true; save.lesson = true; store(); this.end(skipped); }
  step(dt: number, events: string[]) {
    if (!this.on) return; const s = STEPS[this.i];
    if (this.rest > 0) { if ((this.rest -= dt) <= 0) { this.sum = 0; if (this.i === STEPS.length - 1) this.stop(false); else { this.i++; this.draw(); } } return; }
    this.sum += s.did(this.player, events, dt);
    ($('l-fill') as HTMLElement).style.width = `${Math.min(1, this.sum / s.need) * 100}%`; if (this.sum >= s.need) { this.rest = 0.9; this.sound.chime(this.i); $('lesson').classList.add('ok'); }
  }
  private draw() {
    const s = STEPS[this.i], e = $('lesson'); e.hidden = false; e.classList.remove('ok'); $('l-step').textContent = `${this.i + 1} / ${STEPS.length}`; $('l-say').textContent = s.say; ($('l-fill') as HTMLElement).style.width = '0';
    $('l-keys').replaceChildren(...s.keys.map(k => { const x = document.createElement('kbd'); x.textContent = k; return x; }));
  }
}
