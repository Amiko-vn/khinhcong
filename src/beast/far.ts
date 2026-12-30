import type { Hue } from '../core/burst';
import type { Sect } from '../ma/brush';
import type { Far, Lair, Tu } from './foe';
import { HUNG } from './hung';
import { LANG } from './lang';
import { NGUU } from './nguu';
import { FIEND, isTu, TU } from './tuhung';
import { XA } from './xa';

/** Một bầy sói quanh một chỗ: Lang Vương đứng giữa, sói đàn rải quanh ổ. */
const pack = (n: number, x: number, y: number, z: number): Lair[] => [
  { kind: 'lang', land: 'huyet', pack: n, at: [x, y, z], realm: 1, gain: 42, back: 420, k: 2.6, big: 1.36 },
  ...([[7, 4], [-6, 6], [1, -8]] as const).map(([a, b]): Lair => ({ kind: 'lang', land: 'huyet', pack: n, at: [x + a, y, z + b], realm: 1, gain: 11, back: 300 })),
];
/** Ổ yêu thú ở bốn miền ngoài khơi, mỗi miền một loài: bầy sói ở Huyết Ma Uyên, mãng xà ở U Minh Cốc, gấu băng ở Huyền Băng Hải Vực, trâu sấm ở Cổ Chiến Trường. Chỗ nào cũng là bãi thoáng, xa doanh trại phe ác. Thêm ổ mới thì viết vào cuối, vì giờ hồi sinh được lưu theo thứ tự. */
export const FAR: Lair[] = [
  ...pack(1, 1464, 35.2, 1028), ...pack(2, 1296, 32.8, 1412),
  { kind: 'xa', land: 'minh', at: [-1365, 9.8, 1363], realm: 2, gain: 62, back: 420 }, { kind: 'xa', land: 'minh', at: [-1437, 8.6, 1539], realm: 2, gain: 62, back: 420 }, { kind: 'xa', land: 'minh', at: [-1693, 10.2, 1595], realm: 2, gain: 100, back: 600, k: 1.6, big: 1.25 },
  { kind: 'hung', land: 'bang', at: [32, 65.4, -1889], realm: 2, gain: 72, back: 420 }, { kind: 'hung', land: 'bang', at: [-457, 56.4, -1913], realm: 2, gain: 72, back: 420 }, { kind: 'hung', land: 'bang', at: [184, 67.5, -2337], realm: 2, gain: 115, back: 600, k: 1.6, big: 1.28 },
  { kind: 'nguu', land: 'chien', at: [2225, 19.3, -479], realm: 2, gain: 72, back: 420 }, { kind: 'nguu', land: 'chien', at: [1905, 17.2, -855], realm: 2, gain: 72, back: 420 }, { kind: 'nguu', land: 'chien', at: [1697, 18.6, -495], realm: 2, gain: 115, back: 600, k: 1.6, big: 1.25 },
  // Tứ Đại Hung Thú, mỗi cảnh giới từ Hợp Thể trở lên phá phong ấn một con
  { kind: 'cungky', land: 'minh', at: [-1374, 9.1, 1250.3], realm: 6, gain: 1600, back: 1200 }, { kind: 'daongot', land: 'chien', at: [2168, 17, -616], realm: 7, gain: 2600, back: 1200 }, { kind: 'thaothiet', land: 'bang', at: [-196, 58, -1888], realm: 8, gain: 4000, back: 1200 }, { kind: 'hondon', land: 'huyet', at: [2098.9, 28.3, 1267], realm: 9, gain: 6400, back: 1200 },
];
const grow = { hp: [1, 2.8, 8, 24, 62, 150, 290, 570, 1100, 2150], hit: [1, 1.5, 2.2, 3, 4, 5.6, 8, 11.3, 16, 22.8] };
/** Mạnh lên theo cảnh giới người chơi, máu gốc, và màu cánh hoa lúc tan xác. */
export const FAR_GROW: Record<Far | Tu, { hp: number[]; hit: number[] }> = { lang: grow, hung: grow, nguu: grow, xa: grow, cungky: grow, daongot: grow, thaothiet: grow, hondon: grow };
const four = <T,>(f: (k: Tu) => T) => Object.fromEntries(TU.map(k => [k, f(k)])) as Record<Tu, T>;
export const FAR_HP: Record<Far | Tu, number> = { lang: LANG.hp, hung: HUNG.hp, nguu: NGUU.hp, xa: XA.hp, ...four(k => FIEND[k].hp) };
export const FAR_TONE: Record<Far | Tu, Hue> = { ...four(k => FIEND[k].hue), lang: [2.2, 0.35, 0.3], hung: [0.7, 1.5, 2.3], nguu: [1.3, 0.6, 2.3], xa: [0.4, 1.8, 1.0] };
/** Bị hố đen hút mạnh cỡ nào: thân càng nặng càng khó dời. */
export const FAR_PULL: Record<Far | Tu, number> = { ...four(() => 0.12), lang: 1, hung: 0.3, nguu: 0.35, xa: 0.25 };
/** Loài nào mượn bộ tranh chiêu thức của phái nào. Bộ `kiem` có vầng trăng. */
export const FAR_BRUSH: Record<Far | Tu, Sect[]> = { ...four(k => [FIEND[k].sect]), lang: ['huyet', 'kiem'], hung: ['bang'], nguu: ['chien'], xa: ['quy'] };
export const isFar = (l: Lair): l is Lair & { kind: Far | Tu } => isTu(l.kind) || l.kind === 'lang' || l.kind === 'hung' || l.kind === 'nguu' || l.kind === 'xa';
/** Con này to cỡ giao long hay không: gục thì nổ to hơn. */
export const huge = (l: Lair) => l.kind === 'giao' || l.kind === 'xa' || isTu(l.kind) || (l.big ?? 1) > 1.2;
/** Loài đi dưới đất: khoá mắt thì máy quay lệch sang vai. */
export const afoot = (l: Lair) => l.kind === 'ho' || l.kind === 'ly' || isFar(l);
