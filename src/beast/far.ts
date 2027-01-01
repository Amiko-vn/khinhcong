import type { Hue } from '../core/burst';
import type { Sect } from '../ma/brush';
import type { Far, Lair, Tu } from './foe';
import { CON } from './con';
import { HUNG } from './hung';
import { LANG } from './lang';
import { NGHE } from './nghe';
import { NGUU } from './nguu';
import { QUY } from './quy';
import { FIEND, isTu, TU } from './tuhung';
import { VIEN } from './vien';
import { XA } from './xa';
import { lay, REGION, wildHeight, type Theme } from '../world/wild/regions';

/** Một bầy sói quanh một chỗ: Lang Vương đứng giữa, sói đàn rải quanh ổ. `lord`: cảnh giới của Lang Vương; `cub`: của sói đàn. */
const pack = (n: number, x: number, y: number, z: number, lord: number, cub: number, gain: [number, number]): Lair[] => [
  { kind: 'lang', land: 'huyet', pack: n, at: [x, y, z], rank: lord, gain: gain[0], back: 420, k: 3.6, big: 1.36 },
  ...([[7, 4], [-6, 6], [1, -8]] as const).map(([a, b], i): Lair => ({ kind: 'lang', land: 'huyet', pack: n, at: [x + a, y, z + b], rank: cub + i * 0.1, gain: gain[1], back: 300 })),
];
/** Chỗ đặt ổ tính theo hướng mặt tiền của miền: `t` ra trước, `s` sang bên. */
const den = (id: Exclude<Theme, 'thien'>, t: number, s: number): [number, number, number] => { const q = lay(id, t, s), r = REGION[id]; return [r.x + q.x, wildHeight(id, q.x, q.z), r.z + q.z]; };
/** Ổ yêu thú ngoài Vạn Thú Lâm. Bốn miền ngoài khơi mỗi miền một loài: bầy sói ở Huyết Ma Uyên, mãng xà ở U Minh Cốc, gấu băng ở Huyền Băng Hải Vực, trâu sấm ở Cổ Chiến Trường. Càng xa nhà cảnh giới càng cao. Chỗ nào cũng là bãi thoáng, xa doanh trại phe ác. Thêm ổ mới thì viết vào cuối, vì giờ hồi sinh được lưu theo thứ tự. */
export const FAR: Lair[] = [
  ...pack(1, 1464, 35.2, 1028, 2.7, 2.2, [80, 22]), ...pack(2, 1296, 32.8, 1412, 3.3, 2.7, [190, 26]),
  { kind: 'xa', land: 'minh', at: [-1365, 9.8, 1363], rank: 3.2, gain: 170, back: 420 }, { kind: 'xa', land: 'minh', at: [-1437, 8.6, 1539], rank: 3.6, gain: 180, back: 420 }, { kind: 'xa', land: 'minh', at: [-1693, 10.2, 1595], rank: 4.4, gain: 520, back: 600, k: 1.6, big: 1.25 },
  { kind: 'hung', land: 'bang', at: [32, 65.4, -1889], rank: 4.2, gain: 400, back: 420 }, { kind: 'hung', land: 'bang', at: [-457, 56.4, -1913], rank: 4.6, gain: 430, back: 420 }, { kind: 'hung', land: 'bang', at: [184, 67.5, -2337], rank: 5.5, gain: 1200, back: 600, k: 1.6, big: 1.28 },
  { kind: 'nguu', land: 'chien', at: [2225, 19.3, -479], rank: 5.2, gain: 950, back: 420 }, { kind: 'nguu', land: 'chien', at: [1905, 17.2, -855], rank: 5.6, gain: 1000, back: 420 }, { kind: 'nguu', land: 'chien', at: [1697, 18.6, -495], rank: 6.4, gain: 1900, back: 600, k: 1.6, big: 1.25 },
  // Tứ Đại Hung Thú, mỗi cảnh giới từ Hợp Thể trở lên phá phong ấn một con. Thú không chứng đế được nên Hỗn Độn dừng ở đỉnh phong Độ Kiếp; nó bị đế ấn giữ, có người chứng đế thì ấn mới vỡ
  { kind: 'cungky', land: 'minh', at: [-1374, 9.1, 1250.3], rank: 6.5, gain: 1600, back: 1200, k: 2 }, { kind: 'daongot', land: 'chien', at: [2168, 17, -616], rank: 7.5, gain: 2600, back: 1200, k: 2 }, { kind: 'thaothiet', land: 'bang', at: [-196, 58, -1888], rank: 8.5, gain: 4000, back: 1200, k: 2 }, { kind: 'hondon', land: 'huyet', at: [2098.9, 28.3, 1267], rank: 8.97, seal: 9, hit: 1.45, gain: 6400, back: 1200, k: 4 },
  // rùa núi ở Linh Dược Cốc, vượn trắng ở Vạn Kiếm Phong, sư tử vàng trên đảo mây của Cửu Thiên Thiên Cung, Côn ngoài biển khơi
  { kind: 'quy', at: [-622, 32.9, 450], rank: 1.7, gain: 45, back: 420 }, { kind: 'quy', at: [-590, 36.1, 474], rank: 2.1, gain: 60, back: 420 }, { kind: 'quy', at: [-524, 51.9, 402], rank: 2.8, gain: 160, back: 600, k: 1.5, big: 1.3 },
  { kind: 'vien', at: [-660, 30.5, -645], rank: 2.1, gain: 60, back: 420 }, { kind: 'vien', at: [-680, 31.9, -475], rank: 2.6, gain: 80, back: 420 }, { kind: 'vien', at: [-520, 26.3, -480], rank: 3.5, gain: 260, back: 600, k: 1.5, big: 1.25 },
  { kind: 'nghe', land: 'thien', at: [-1657, 962, -716], rank: 5.4, gain: 980, back: 420 }, { kind: 'nghe', land: 'thien', at: [-2066, 990, -525], rank: 5.8, gain: 1050, back: 420 }, { kind: 'nghe', land: 'thien', at: [-2075, 1030, -797], rank: 6.8, gain: 2100, back: 600, k: 1.6, big: 1.25 },
  { kind: 'con', at: [40, 0, 780], rank: 3.8, gain: 320, back: 600 }, { kind: 'con', at: [-1000, 0, -100], rank: 5.8, gain: 1500, back: 900, k: 1.5, big: 1.28 },
  // Kiến Mộc Thần Vực: vượn giữ rừng, vượn chúa ở vòng nấm, mãng xà dưới gốc; Hải Nhãn Long Cung: giao long giữ cung, mãng xà biển, Côn lượn ngoài vành san hô
  { kind: 'vien', land: 'moc', at: den('moc', 222, 200), rank: 3.4, gain: 240, back: 420 }, { kind: 'vien', land: 'moc', at: den('moc', 204, 216), rank: 3.7, gain: 270, back: 420 }, { kind: 'vien', land: 'moc', at: den('moc', 70, -290), rank: 4.7, gain: 680, back: 600, k: 1.6, big: 1.35 }, { kind: 'xa', land: 'moc', at: den('moc', -206, 196), rank: 5.2, gain: 1000, back: 600, k: 1.5, big: 1.25 },
  { kind: 'xa', land: 'hai', at: den('hai', -128, 6), rank: 7.3, gain: 2100, back: 600, k: 1.5, big: 1.25 }, { kind: 'giao', land: 'hai', at: den('hai', 22, 0), rank: 8.5, gain: 3800, back: 900, k: 1.8 }, { kind: 'con', at: [REGION.hai.x + lay('hai', 700, 120).x, 0, REGION.hai.z + lay('hai', 700, 120).z], rank: 7.6, gain: 2700, back: 900, k: 1.5, big: 1.28 },
];
/** Máu gốc, và màu cánh hoa lúc tan xác. */
const four = <T,>(f: (k: Tu) => T) => Object.fromEntries(TU.map(k => [k, f(k)])) as Record<Tu, T>;
export const FAR_HP: Record<Far | Tu, number> = { lang: LANG.hp, hung: HUNG.hp, nguu: NGUU.hp, xa: XA.hp, quy: QUY.hp, vien: VIEN.hp, nghe: NGHE.hp, con: CON.hp, ...four(k => FIEND[k].hp) };
export const FAR_TONE: Record<Far | Tu, Hue> = { ...four(k => FIEND[k].hue), lang: [2.2, 0.35, 0.3], hung: [0.7, 1.5, 2.3], nguu: [1.3, 0.6, 2.3], xa: [0.4, 1.8, 1.0], quy: [0.7, 1.7, 0.7], vien: [1.0, 1.5, 2.1], nghe: [2.2, 1.4, 0.5], con: [0.5, 1.6, 2.2] };
/** Bị hố đen hút mạnh cỡ nào: thân càng nặng càng khó dời. */
export const FAR_PULL: Record<Far | Tu, number> = { ...four(() => 0.12), lang: 1, hung: 0.3, nguu: 0.35, xa: 0.25, quy: 0.15, vien: 0.45, nghe: 0.4, con: 0.1 };
/** Loài nào mượn bộ tranh chiêu thức của phái nào. Bộ `kiem` có vầng trăng. */
export const FAR_BRUSH: Record<Far | Tu, Sect[]> = { ...four(k => [FIEND[k].sect]), lang: ['huyet', 'kiem'], hung: ['bang'], nguu: ['chien'], xa: ['quy'], quy: ['quy'], vien: ['kiem'], nghe: ['kiem'], con: ['hai'] };
const KINDS = new Set<string>(['lang', 'hung', 'nguu', 'xa', 'quy', 'vien', 'nghe', 'con'] satisfies Far[]);
export const isFar = (l: Lair): l is Lair & { kind: Far | Tu } => isTu(l.kind) || KINDS.has(l.kind);
/** Con này to cỡ giao long hay không: gục thì nổ to hơn. */
export const huge = (l: Lair) => l.kind === 'giao' || l.kind === 'xa' || l.kind === 'con' || isTu(l.kind) || (l.big ?? 1) > 1.2;
/** Loài đi dưới đất: khoá mắt thì máy quay lệch sang vai. */
export const afoot = (l: Lair) => l.kind === 'ho' || l.kind === 'ly' || (isFar(l) && l.kind !== 'con');
