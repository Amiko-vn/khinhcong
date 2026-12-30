import type * as THREE from 'three';
import type { Hue } from '../core/burst';
import type { SerpentArt } from './dragon';
import type { Arena, Far, Foe, Lair } from './foe';
import { Hung, HUNG } from './hung';
import { Lang, LANG } from './lang';
import { Nguu, NGUU } from './nguu';
import type { QuadArt } from './quad';
import { Xa, XA } from './xa';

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
];
const grow = { hp: [1, 2.8, 8, 24, 62, 150], hit: [1, 1.5, 2.2, 3, 4, 5.6] };
/** Mạnh lên theo cảnh giới người chơi, máu gốc, và màu cánh hoa lúc tan xác. */
export const FAR_GROW: Record<Far, { hp: number[]; hit: number[] }> = { lang: grow, hung: grow, nguu: grow, xa: grow };
export const FAR_HP: Record<Far, number> = { lang: LANG.hp, hung: HUNG.hp, nguu: NGUU.hp, xa: XA.hp };
export const FAR_TONE: Record<Far, Hue> = { lang: [2.2, 0.35, 0.3], hung: [0.7, 1.5, 2.3], nguu: [1.3, 0.6, 2.3], xa: [0.4, 1.8, 1.0] };
/** Bị hố đen hút mạnh cỡ nào: thân càng nặng càng khó dời. */
export const FAR_PULL: Record<Far, number> = { lang: 1, hung: 0.3, nguu: 0.35, xa: 0.25 };
/** Hình của bốn loài; loài nào chưa tải thì chưa có. */
export interface FarArt { lang: QuadArt; hung: QuadArt; nguu: QuadArt; xa: SerpentArt }
export const isFar = (l: Lair): l is Lair & { kind: Far } => l.kind === 'lang' || l.kind === 'hung' || l.kind === 'nguu' || l.kind === 'xa';
export function raise(l: Lair & { kind: Far }, home: THREE.Vector3, a: Arena, A: FarArt): Foe { return l.kind === 'lang' ? new Lang(l, home, a, A.lang) : l.kind === 'hung' ? new Hung(l, home, a, A.hung) : l.kind === 'nguu' ? new Nguu(l, home, a, A.nguu) : new Xa(l, home, a, A.xa); }
/** Con này to cỡ giao long hay không: gục thì nổ to hơn. */
export const huge = (l: Lair) => l.kind === 'giao' || l.kind === 'xa' || (l.big ?? 1) > 1.2;
/** Loài đi dưới đất: khoá mắt thì máy quay lệch sang vai. */
export const afoot = (l: Lair) => l.kind === 'ho' || l.kind === 'ly' || isFar(l);
