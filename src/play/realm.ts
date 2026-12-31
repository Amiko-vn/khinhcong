import { save, store, truth, veil } from './save';
import type { Player } from '../player/controller';
import { clamp } from '../core/noise';

/** Cảnh giới. Thêm cảnh giới mới hay đổi con số thì sửa ở đây. `need`: tu vi cần để viên mãn; `steps`: các tầng nhỏ bên trong;
 *  `pull`: hút linh khí nhanh cỡ nào (tu vi mỗi giây); `cost`: hao khí từ tầng đầu tới tầng cuối (1 là mức chuẩn, nhỏ hơn thì bay lâu hơn); `water`: hao khí riêng lúc đạp nước; `dash`: lướt dài gấp mấy; `leap`: đại khinh công vút cao gấp mấy; `palm`: chưởng to và xa gấp mấy, từ hơn 1 thì chưởng ánh vàng; `gain`: câu báo khi vừa đột phá. */
export interface Realm { name: string; need: number; steps: string[]; pull: number; cost: [number, number]; water: number; dash: number; leap: number; palm: number; /** Ngự kiếm: hao khí bao nhiêu phần (0 là bay mãi), nhanh gấp mấy. */ sword: [number, number]; /** Ngự không: bay hẳn trên trời, không rơi. */ fly?: boolean; /** Đạp hư: cú lướt nhanh gấp mấy; ngự không nhanh gấp mấy. */ blink?: number; soar?: number; gain: string }
export const REALMS: Realm[] = [
  { name: 'Luyện Khí', need: 100, steps: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `tầng ${i}`), pull: 1.5, cost: [1.2, 1], water: 1, dash: 1, leap: 1, palm: 1, sword: [1, 1], gain: '' },
  { name: 'Trúc Cơ', need: 300, steps: ['sơ kỳ', 'trung kỳ', 'hậu kỳ'], pull: 2.5, cost: [0.6, 0.45], water: 0.35, dash: 1.35, leap: 1, palm: 1, sword: [0.4, 1.15], gain: 'Khí dày gần gấp đôi, ngự kiếm rất lâu. Mở Cửu Thiên Lôi Quyết [2] và Pháp Tướng Hộ Trận [X]' },
  { name: 'Kim Đan', need: 800, steps: ['sơ kỳ', 'trung kỳ', 'hậu kỳ'], pull: 4, cost: [0.42, 0.34], water: 0.2, dash: 1.5, leap: 1.45, palm: 1.7, sword: [0, 1.35], gain: 'Ngự kiếm không còn hao khí, chưởng mạnh gấp bội. Mở Kình Thiên Chưởng [3] và Hoả Phượng Liệu Nguyên [8]' },
  { name: 'Nguyên Anh', need: 2000, steps: ['sơ kỳ', 'trung kỳ', 'hậu kỳ'], pull: 6.5, cost: [0.3, 0.24], water: 0, dash: 1.6, leap: 1.75, palm: 2.1, sword: [0, 1.7], fly: true, gain: 'Ngự không phi hành: trên không giữ [Space] là bay, thả ra cũng không rơi. Mở Thần Long Hàng Thế [4] và Thất Tinh Trụy [9]' },
  { name: 'Hóa Thần', need: 5000, steps: ['sơ kỳ', 'trung kỳ', 'hậu kỳ', 'đại viên mãn'], pull: 10, cost: [0.22, 0.16], water: 0, dash: 2.4, leap: 2.1, palm: 2.6, sword: [0, 2.1], fly: true, gain: 'Thần thông đại thành, một bước lướt xa gần bốn mươi mét. Mở Pháp Tướng Thiên Địa [5]' },
  { name: 'Luyện Hư', need: 12000, steps: ['sơ kỳ', 'trung kỳ', 'hậu kỳ', 'đại viên mãn'], pull: 16, cost: [0.14, 0.10], water: 0, dash: 1.5, blink: 2.5, leap: 2.5, palm: 3.1, sword: [0, 3], soar: 1.7, fly: true, gain: 'Hoà thân vào hư không: lướt là đạp hư mà đi, bay xa tận chân trời. Mở Hư Không Thôn Thiên [6]' },
  { name: 'Hợp Thể', need: 20000, steps: ['sơ kỳ', 'trung kỳ', 'hậu kỳ', 'đại viên mãn'], pull: 25, cost: [0.10, 0.07], water: 0, dash: 1.5, blink: 2.7, leap: 2.7, palm: 3.3, sword: [0, 3.3], soar: 1.9, fly: true, gain: 'Thân hợp thiên địa, núi sông nghe hiệu lệnh. Mở Phiên Thiên Ấn, phím [0]' },
  { name: 'Đại Thừa', need: 32000, steps: ['sơ kỳ', 'trung kỳ', 'hậu kỳ', 'đại viên mãn'], pull: 38, cost: [0.07, 0.05], water: 0, dash: 1.5, blink: 2.85, leap: 2.9, palm: 3.5, sword: [0, 3.6], soar: 2.1, fly: true, gain: 'Công đức viên mãn, thân toả nhật quang. Mở Đại Nhật Lăng Thiên, phím [-]' },
  { name: 'Độ Kiếp', need: 50000, steps: ['sơ kỳ', 'trung kỳ', 'hậu kỳ', 'đại viên mãn'], pull: 58, cost: [0.05, 0.03], water: 0, dash: 1.55, blink: 3, leap: 3.1, palm: 3.7, sword: [0, 3.9], soar: 2.3, fly: true, gain: 'Vạn kiếp không diệt, thiên lôi nay về dưới trướng. Mở Vạn Kiếp Lôi Trì, phím [=]' },
  { name: 'Đại Đế', need: 80000, steps: ['sơ kỳ', 'trung kỳ', 'hậu kỳ', 'chí tôn'], pull: 90, cost: [0.03, 0.02], water: 0, dash: 1.6, blink: 3.2, leap: 3.4, palm: 4, sword: [0, 4.3], soar: 2.6, fly: true, gain: 'Chứng đạo thành đế, vạn đạo tới chầu. Mở Vạn Cổ Trường Hà, phím [~]' },
];
/** Mỗi chiếc Phong Linh là một lần ngộ đạo nhỏ. */
export const BELL = 3;

export class Path {
  constructor(private player: Player) { save.realm = Math.min(save.realm, REALMS.length - 1); this.apply(); }
  /** Cảnh giới và tu vi thật, kể cả lúc đang giấu. */
  get realm() { return REALMS[truth()]; }
  get power() { return veil.on ? veil.power : save.power; }
  get step() { const r = this.realm; return Math.min(r.steps.length - 1, Math.floor((this.power / r.need) * r.steps.length)); }
  get title() { return `${this.realm.name} ${this.realm.steps[this.step]}`; }
  get part() { return clamp(this.power / this.realm.need, 0, 1); }
  get full() { return this.power >= this.realm.need; }
  /** Đã viên mãn và còn cảnh giới phía trên: lên đỉnh núi độ kiếp được. */
  get ripe() { return this.full && truth() < REALMS.length - 1; }
  /** Thêm tu vi; trả về true khi vừa lên một tầng nhỏ hoặc vừa viên mãn. */
  add(n: number) {
    const s = this.step, f = this.full; const p = Math.min(this.realm.need, this.power + n); if (veil.on) veil.power = p; else save.power = p; this.apply();
    const up = this.step > s || this.full !== f; if (up) store(); return up;
  }
  /** Giấu tu vi xuống cảnh giới `r`: từ lúc này sức đánh, khí huyết, chiêu thức đều chỉ còn chừng ấy. */
  hide(r: number) { if (veil.on || r >= save.realm || r < 0) return false; veil.on = true; veil.realm = save.realm; veil.power = save.power; save.realm = r; save.power = REALMS[r].need * 0.5; this.apply(); store(); return true; }
  /** Bộc phát: trở về tu vi thật. */
  show() { if (!veil.on) return false; veil.on = false; save.realm = veil.realm; save.power = veil.power; this.apply(); store(); return true; }
  /** Mức người ngoài nhìn thấy. */
  get face() { const r = REALMS[save.realm]; return `${r.name} ${r.steps[Math.min(r.steps.length - 1, Math.floor((save.power / r.need) * r.steps.length))]}`; }
  rise() { if (!this.ripe) return; this.show(); save.realm++; save.power = 0; this.apply(); store(); }
  reset() { veil.on = false; save.realm = save.power = 0; save.veins = []; this.apply(); store(); }
  private apply() { const r = REALMS[save.realm], g = this.player.gift; g.cost = r.cost[0] + (r.cost[1] - r.cost[0]) * Math.min(1, save.power / r.need); g.water = r.water; g.dash = r.dash; g.leap = r.leap; g.palm = r.palm; g.sword = r.sword; g.arts = Math.min(6, save.realm + 1); g.rank = save.realm; g.fly = !!r.fly; g.blink = r.blink ?? 1; g.soar = r.soar ?? 1; }
}
