import { save, store } from './save';
import type { Player } from '../player/controller';
import { clamp } from '../core/noise';

/** Cảnh giới. Thêm cảnh giới mới hay đổi con số thì sửa ở đây. `need`: tu vi cần để viên mãn; `steps`: các tầng nhỏ bên trong;
 *  `cost`: hao khí từ tầng đầu tới tầng cuối (1 là mức chuẩn, nhỏ hơn thì bay lâu hơn); `water`: hao khí riêng lúc đạp nước; `dash`: lướt dài gấp mấy; `gain`: câu báo khi vừa đột phá. */
export interface Realm { name: string; need: number; steps: string[]; cost: [number, number]; water: number; dash: number; gain: string }
export const REALMS: Realm[] = [
  { name: 'Luyện Khí', need: 100, steps: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `tầng ${i}`), cost: [1.2, 1], water: 1, dash: 1, gain: '' },
  { name: 'Trúc Cơ', need: 300, steps: ['sơ kỳ', 'trung kỳ', 'hậu kỳ'], cost: [0.6, 0.45], water: 0.35, dash: 1.35, gain: 'Khí dày gần gấp đôi, lướt xa hơn, đạp nước rất lâu' },
];
/** Mỗi chiếc Phong Linh là một lần ngộ đạo nhỏ. */
export const BELL = 3;

export class Path {
  constructor(private player: Player) { this.apply(); }
  get realm() { return REALMS[save.realm]; }
  get step() { const r = this.realm; return Math.min(r.steps.length - 1, Math.floor((save.power / r.need) * r.steps.length)); }
  get title() { return `${this.realm.name} ${this.realm.steps[this.step]}`; }
  get part() { return clamp(save.power / this.realm.need, 0, 1); }
  get full() { return save.power >= this.realm.need; }
  /** Đã viên mãn và còn cảnh giới phía trên: lên đỉnh núi độ kiếp được. */
  get ripe() { return this.full && save.realm < REALMS.length - 1; }
  /** Thêm tu vi; trả về true khi vừa lên một tầng nhỏ hoặc vừa viên mãn. */
  add(n: number) {
    const s = this.step, f = this.full; save.power = Math.min(this.realm.need, save.power + n); this.apply();
    const up = this.step > s || this.full !== f; if (up) store(); return up;
  }
  rise() { if (!this.ripe) return; save.realm++; save.power = 0; this.apply(); store(); }
  reset() { save.realm = save.power = 0; save.veins = []; this.apply(); store(); }
  private apply() { const r = this.realm, g = this.player.gift; g.cost = r.cost[0] + (r.cost[1] - r.cost[0]) * (this.step / (r.steps.length - 1)); g.water = r.water; g.dash = r.dash; }
}
