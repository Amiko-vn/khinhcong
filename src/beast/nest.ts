import type { Isle, Look } from '../world/wild/isles';
import { LAM } from '../world/wild/lam';
import { clamp, mix, rng } from '../core/noise';
import type { Lair } from './foe';

/** Tu vi cho khi hạ một con ở cảnh giới `r`, và bao lâu thì có con khác tới. */
const GAIN = [10, 24, 46, 125, 340, 860, 1550, 2300], gain = (r: number) => { const i = clamp(Math.floor(r), 0, 6); return Math.round(mix(GAIN[i], GAIN[i + 1], r - i)); };
type Kind = 'ho' | 'ly' | 'dieu' | 'lang' | 'hung' | 'nguu' | 'xa' | 'quy' | 'vien' | 'nghe';
/** Con đầu đàn to gấp mấy, khoẻ gấp mấy đồng loại. */
const KING = { big: 1.28, k: 1.55 };
const one = (land: Lair['land'], kind: Kind, at: [number, number, number], rank: number, king = false, pack?: number): Lair => ({ kind, land, at, rank, gain: Math.round(gain(rank) * (king ? 2 : kind === 'lang' ? 0.4 : 1)), back: king ? 600 : 420, ...(king ? KING : {}), ...(kind === 'dieu' ? { k: 1.3 * (king ? 1.4 : 1) } : {}), ...(pack ? { pack } : {}) });
/** Bầy sói: Lang Vương đứng giữa, ba sói đàn quanh nó. */
const wolves = (land: Lair['land'], at: [number, number, number], rank: number, pack: number): Lair[] => [{ ...one(land, 'lang', at, rank, true, pack), big: 1.36, k: 3.2, gain: gain(rank) }, ...([[7, 4], [-6, 6], [1, -8]] as const).map(([a, b], i) => one(land, 'lang', [at[0] + a, at[1], at[2] + b], rank - 0.5 + i * 0.1, false, pack))];

const L = (x: number, y: number, z: number): [number, number, number] => [LAM.x + x, y, LAM.z + z];
/** Yêu thú trong phần nới của Vạn Thú Lâm, mỗi khu một loài một chúa; chỗ ở khớp với `CLEARS` trong `world/wild/lam.ts`. Thêm ổ mới thì viết vào cuối, vì giờ hồi sinh được lưu theo thứ tự. */
export const LAM_LAIRS: Lair[] = [
  ...wolves('dlam', L(-205, 50, -150), 3.0, 11), one('dlam', 'hung', L(-120, 58, -262), 3.3),
  one('dlam', 'ho', L(-18, 56, -208), 2.4), one('dlam', 'ho', L(62, 74, -300), 3.6, true),
  one('dlam', 'ly', L(190, 22, -190), 2.3), one('dlam', 'ly', L(255, 24, -262), 3.4, true),
  one('dlam', 'vien', L(262, 30, 52), 2.2), one('dlam', 'vien', L(318, 32, -52), 2.7), one('dlam', 'vien', L(210, 26, -62), 3.8, true),
  one('dlam', 'xa', L(-262, 5, 62), 3.2), one('dlam', 'xa', L(-300, 5, -62), 4.3, true),
  one('dlam', 'nguu', L(62, 15, 268), 2.9), one('dlam', 'quy', L(-58, 10, 74), 2.5),
  one('dlam', 'dieu', L(-120, 40, 190), 2.1), one('dlam', 'ho', L(-40, 38, 318), 2.0),
];

/** Loài nào ở kiểu đảo nào; loài đầu hay gặp hơn. */
const HOME: Partial<Record<Look, Kind[]>> = { truc: ['vien', 'vien', 'ho'], dao: ['ly'], phong: ['ho', 'ho', 'dieu'], hanh: ['dieu', 'ho'], thach: ['dieu'], hoa: ['nguu', 'xa'], bang: ['hung'], san: ['quy'], cot: ['xa', 'lang'], kiem: ['vien', 'vien', 'lang'], tich: ['nghe', 'xa'], loi: ['nguu'], nguyet: ['ly', 'quy'], treo: ['dieu'], sa: ['xa', 'lang'], quy: ['quy'], mon: ['dieu'], bach: ['ly', 'ho'], tung: ['lang', 'ho', 'dieu'] };
/** Yêu thú trên một đảo lẻ: càng xa quần đảo cũ cảnh giới càng cao, chừng ba đảo thì một đảo có chúa. `dens`: chỗ trống làm ổ, toạ độ trong thế giới. */
export function nest(o: Isle, land: string, dens: [number, number, number][]): Lair[] {
  const K = HOME[o.look]; if (!K || !dens.length) return []; const r = rng(o.seed * 3 + 11), d = Math.hypot(o.x, o.z), base = clamp(1.3 + (d - 1640) * 0.00072, 1.2, 6.4) + (r() - 0.5) * 0.4, id = land as Lair['land'], out: Lair[] = [], n = Math.min(Math.max(1, dens.length - 1) /* chỗ cuối để dành cho đàn thú lành */, 1 + Math.floor(r() * 2.6)), kind = K[Math.floor(r() * K.length)], king = r() < 0.34;
  for (let i = 0; i < n; i++) { const k = i ? K[Math.floor(r() * K.length)] : kind, lord = king && !i, rank = clamp(base + (lord ? 0.7 : 0) + (r() - 0.5) * 0.3, 1.1, 6.8); if (k === 'lang') { if (!out.some(q => q.kind === 'lang')) out.push(...wolves(id, dens[i], rank, 100 + Math.abs(o.seed))); } else out.push(one(id, k, dens[i], rank, lord)); }
  return out;
}
