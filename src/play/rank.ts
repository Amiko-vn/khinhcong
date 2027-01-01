import { clamp } from '../core/noise';
import { REALMS } from './realm';
import { save, truth, veil } from './save';
import { BODY } from './vital';

/** Cảnh giới của đối thủ viết gọn trong một số: phần nguyên là cảnh giới (0 Luyện Khí tới 9 Đại Đế), phần lẻ là đã đi được bao xa trong cảnh giới ấy. 3.6 là Nguyên Anh, sáu phần mười chặng, tức trung kỳ.
 *  Mỗi đối thủ giữ nguyên cảnh giới của mình, không lớn lên theo người chơi: ai tu cao hơn thì đè được kẻ thấp hơn. */
export const realmOf = (rank: number) => clamp(Math.floor(rank), 0, REALMS.length - 1);
/** Thiên quy: chỉ người mới chứng đế được. Thú mạnh tới đâu, dù là hung thú hay linh thú theo chủ, cũng dừng ở đỉnh phong Độ Kiếp. */
export const BEAST_TOP = REALMS.length - 1 - 0.01;
/** Cảnh giới của một con thú, đã chặn dưới ngôi đế. */
export const tame = (rank: number) => Math.min(rank, BEAST_TOP);
/** Cảnh giới của linh thú đi theo: lớn lên cùng chủ, tới đỉnh phong Độ Kiếp thì thôi. */
export const kinRank = () => tame(truth() + clamp((veil.on ? veil.power : save.power) / REALMS[Math.min(truth(), REALMS.length - 1)].need, 0, 0.999));
/** Linh thú đánh theo sức của chủ; chủ đã chứng đế thì nó vẫn chỉ có sức của Độ Kiếp. */
export const kinMight = () => Math.min(1, BODY[realmOf(BEAST_TOP)].might / BODY[realmOf(save.realm)].might);
const part = (rank: number) => clamp(rank - realmOf(rank), 0, 0.999);
export const titleOf = (rank: number) => { const r = REALMS[realmOf(rank)]; return `${r.name} ${r.steps[Math.floor(part(rank) * r.steps.length)]}`; };
/** Tu vi trong cảnh giới ấy, cùng cách đếm với dòng tu vi của người chơi. */
export const powerOf = (rank: number) => Math.round(REALMS[realmOf(rank)].need * part(rank));
/** Người chơi hơn đối thủ mấy cảnh giới; âm là kém. Đang giấu tu vi thì tính theo mức đang tỏ ra, vì lúc ấy cũng chỉ dùng được chừng ấy sức. */
export const gapOf = (rank: number) => Math.min(save.realm, REALMS.length - 1) - realmOf(rank);
/** Có nhìn thấu tu vi của người ấy không: phải bằng hoặc hơn, tính cả tầng nhỏ. Giấu tu vi thì chỉ sức là thu lại, mắt vẫn là mắt của cảnh giới thật. */
export const pierce = (rank: number) => { const r = Math.min(truth(), REALMS.length - 1); return r + clamp((veil.on ? veil.power : save.power) / REALMS[r].need, 0, 1) >= rank; };

/** `full`: khí huyết gấp mấy sức một chưởng, theo cảnh giới của đối thủ (người chơi càng lên cao càng nhiều chiêu nên cũng phải dày theo). `hard`: đòn nặng gấp mấy. */
export const RANK = {
  full: [1, 1.3, 1.7, 2.2, 2.9, 3.7, 4.4, 5.1, 5.8, 6.5], hard: [1, 1.5, 2.2, 3, 4, 5.6, 8, 11.3, 16, 22.8],
  /** Chênh mấy cảnh giới thì chưởng của người chơi nặng gấp mấy: kém ba, kém hai, kém một, ngang, hơn một, hơn hai, hơn ba trở lên. */ deal: [0.08, 0.3, 0.6, 1, 1.5, 2.5, 4],
  /** Cũng theo thứ tự ấy, đòn của đối thủ lên người chơi nặng gấp mấy. */ take: [3, 2.2, 1.5, 1, 0.7, 0.4, 0.1],
  /** Hơn hẳn thì một chưởng thường lấy ít nhất mấy phần khí huyết, dù con ấy dày tới đâu: hơn hai, ba, bốn, năm cảnh giới. */ crush: { foot: [0.3, 1.8, 1.8, 1.8], boss: [0.05, 0.16, 0.36, 1.8] },
  /** Hơn từng này cảnh giới thì kẻ yếu không dám tự lao vào. */ awe: 3,
  /** Trong cùng một cảnh giới, hơn kém nhau cả chặng thì mạnh yếu hơn mấy phần. */ inch: 0.3,
  /** Hạ được kẻ cao cảnh giới hơn mình thì tu vi nhận gấp mấy. */ bold: 1.5,
};
/** Ngang cảnh giới thì hơn nhau ở tầng nhỏ. */
const inch = (rank: number) => (gapOf(rank) ? 0 : RANK.inch * (clamp(save.power / REALMS[save.realm].need, 0, 1) - part(rank)));
/** Khí huyết gấp mấy một kẻ Luyện Khí cùng loài. */
export const bulk = (rank: number) => BODY[realmOf(rank)].might * RANK.full[realmOf(rank)];
/** Một đòn của người chơi: `n` là sức đòn, `max` là khí huyết tối đa của đối thủ, `heft` là đòn nặng nhẹ (chưởng thường chừng 1). */
export function blow(n: number, rank: number, max: number, heft: number, boss: boolean) {
  const g = gapOf(rank), k = RANK.deal[clamp(g, -3, 3) + 3] * (1 + inch(rank)), low = g > 1 ? (boss ? RANK.crush.boss : RANK.crush.foot)[Math.min(3, g - 2)] * heft * max : 0; return Math.max(n * k, low);
}
/** Đòn của đối thủ lên người chơi nặng gấp mấy vì chênh cảnh giới. */
export const wrath = (rank: number) => RANK.take[clamp(gapOf(rank), -3, 3) + 3] * (1 - inch(rank));
/** Nhận thêm tu vi khi vượt cấp. Tính theo cảnh giới thật, giấu tu vi rồi đánh thì không được. */
export const bold = (rank: number) => (truth() < realmOf(rank) ? RANK.bold : 1);
const NUM = ['', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
/** So với người chơi: chữ để hiện, và `tone` để tô màu (yếu hơn hẳn, yếu hơn, ngang, mạnh hơn, mạnh hơn hẳn). */
export function versus(rank: number): { say: string; tone: 'nhe' | 'duoi' | 'ngang' | 'tren' | 'nguy' } {
  const g = gapOf(rank); return g === 0 ? { say: 'ngang bạn', tone: 'ngang' } : { say: `${g > 0 ? 'kém' : 'hơn'} bạn ${NUM[Math.abs(g)]} cảnh giới`, tone: g > 2 ? 'nhe' : g > 0 ? 'duoi' : g === -1 ? 'tren' : 'nguy' };
}
