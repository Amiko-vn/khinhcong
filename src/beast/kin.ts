import type { Hue } from '../core/burst';
import type { Art } from './art';
import { loadLuan, loadTuoc, loadCalf, loadLong } from './art';
import { loadQuad, type QuadArt } from './quad';
import type { LuanArt } from './loan';

export type KinId = 'loc' | 'loan' | 'con' | 'lan' | 'bho' | 'tho' | 'hvu' | 'tuoc' | 'tlong';
/** Thân kiểu gì: chạy bốn chân, bay bằng cánh, hay bơi giữa trời. */
export type Build = 'thu' | 'chim' | 'boi';
/** Phúc lành của linh thú lúc đi cùng: đòn của chủ nặng gấp mấy; chủ trúng đòn thì chịu mấy phần; chủ sắp gục thì nó hoá lửa cứu dậy, bao nhiêu giây một lần; pháp thuật hồi nhanh gấp mấy. */
export interface Aid { might?: number; guard?: number; rise?: number; haste?: number }
/** Linh thú kết duyên được. `at`: nơi ở (mặt đất tìm lại lúc tải); `realm`: cảnh giới nào thì chịu theo; `qi`: khí hồi thêm mỗi giây lúc đi cùng, `heal`: máu hồi thêm mỗi giây (phần trăm); `bite`: ra trận cùng thì mấy giây đánh một đòn. */
export interface Kin { id: KinId; build: Build; name: string; /** Nơi ở, để chỉ đường. */ place: string; at: [number, number, number]; realm: number; hue: Hue; pale: Hue; qi: number; heal: number; bite: number; boon: string; aid?: Aid }
export const KINS: Kin[] = [
  { id: 'loc', build: 'thu', name: 'Bạch Ngọc Linh Lộc', place: 'Quần đảo Đạp Vân', at: [-52, 37, 158], realm: 0, hue: [0.75, 1.5, 1.35], pale: [2.0, 0.95, 1.25], qi: 4, heal: 0.8, bite: 6.5, boon: 'khí huyết và khí tự hồi, lúc nguy thì mọc cây hồi xuân' },
  { id: 'loan', build: 'chim', name: 'Thanh Loan', place: 'đảo mây Đạp Vân', at: [-72, 254.5, -564], realm: 1, hue: [0.45, 1.35, 1.9], pale: [1.3, 1.9, 2.0], qi: 9, heal: 0, bite: 5.5, boon: 'nâng gió cho bạn, khí hồi rất nhanh, phóng vũ tiễn giúp bạn' },
  { id: 'con', build: 'boi', name: 'Bắc Minh Tiểu Côn', place: 'Vạn Thú Hồ', at: [985, 0.2, -850], realm: 1, hue: [0.35, 1.45, 2.1], pale: [0.9, 1.9, 2.3], qi: 7, heal: 0.3, bite: 5, boon: 'linh lực như biển, khí luôn đầy, phun sao rơi đánh địch' },
  { id: 'lan', build: 'thu', name: 'Hoả Vân Kỳ Lân', place: 'đảo mây Đạp Vân', at: [-266, 236.5, -594], realm: 2, hue: [2.1, 1.05, 0.28], pale: [2.4, 1.7, 0.6], qi: 2, heal: 0, bite: 4, boon: 'xông trận cùng bạn, phun lửa và húc địch' },
  { id: 'bho', build: 'thu', name: 'Tây Phương Bạch Hổ', place: 'Vạn Kiếm Phong', at: [-622, 44, -541], realm: 3, hue: [1.25, 1.55, 1.9], pale: [2.2, 1.75, 0.85], qi: 2, heal: 0, bite: 3.4, boon: 'sát khí trợ uy, đòn nào của bạn cũng nặng thêm một phần tám', aid: { might: 1.125 } },
  { id: 'tho', build: 'thu', name: 'Cửu Vĩ Thiên Hồ', place: 'Linh Hồ Cốc', at: [1258, 23.8, -1043], realm: 3, hue: [1.35, 1.15, 2.1], pale: [2.1, 1.35, 1.85], qi: 6, heal: 0.5, bite: 4.6, boon: 'hồ hoả hộ thân, pháp thuật của bạn hồi nhanh thêm một phần năm', aid: { haste: 1.2 } },
  { id: 'hvu', build: 'thu', name: 'Bắc Phương Huyền Vũ', place: 'Huyền Băng Hải Vực', at: [-93, 58, -1926], realm: 4, hue: [0.35, 1.35, 1.45], pale: [1.5, 1.9, 1.6], qi: 3, heal: 0.4, bite: 5.5, boon: 'mai ngọc che thân, đòn đánh vào bạn nhẹ đi một phần năm, lúc nguy thì dựng thuẫn', aid: { guard: 0.8 } },
  { id: 'tuoc', build: 'chim', name: 'Nam Phương Chu Tước', place: 'Hoả Diệm Đảo', at: [520, 100.6, 2413], realm: 4, hue: [2.3, 0.80, 0.14], pale: [2.5, 1.75, 0.55], qi: 6, heal: 0, bite: 4.6, boon: 'bạn sắp gục thì nó hoá lửa niết bàn cứu bạn dậy, bốn phút một lần', aid: { rise: 240 } },
  { id: 'tlong', build: 'boi', name: 'Đông Phương Thanh Long', place: 'Trúc Hải', at: [1235, 30, -880], realm: 5, hue: [0.30, 1.75, 1.35], pale: [1.9, 2.0, 1.0], qi: 8, heal: 0.3, bite: 4.2, boon: 'hô mưa gọi sét, đòn nặng thêm và đòn đánh vào bạn nhẹ đi', aid: { might: 1.08, guard: 0.9 } },
];
/** Chiêu đang ra. Kỳ lân: xung, thổ, đạp. Linh lộc: hoa, xuân, bôn. Thanh loan: vũ, trảm, phong. Bạch hổ: vồ, gầm, liệt. Thiên hồ: hồ hoả, ảo bộ, nguyệt. Huyền vũ: sơn, thuẫn, nhạc. Chu tước: vũ, trảm, phần. Thanh long: châu, lôi, long. Tiểu côn: phun, lượn, minh. Chiêu cuối mỗi bộ là tuyệt kỹ, chủ gọi mới ra. */
export type Move = 'xung' | 'tho' | 'dap' | 'hoa' | 'xuan' | 'bon' | 'vu' | 'tram' | 'phong' | 'vo' | 'gam' | 'liet' | 'hoho' | 'ao' | 'nguyet' | 'son' | 'thuan' | 'nhac' | 'phan' | 'chau' | 'loi' | 'long' | 'phun' | 'luon' | 'minh';
/** Tuyệt kỹ của từng con: tên, bao lâu hồi một lần, tốn bao nhiêu khí của chủ. */
const great = (move: Move, name: string, wait = 38, qi = 25) => ({ move, name, wait, qi });
export const GREAT: Record<KinId, ReturnType<typeof great>> = {
  lan: great('dap', 'Kỳ Lân Đạp Thiên'), loc: great('bon', 'Vạn Lộc Bôn Nguyệt'), loan: great('phong', 'Cửu Thiên Loan Vũ'), con: great('minh', 'Bắc Minh Phù Dao'), bho: great('liet', 'Bạch Hổ Liệt Thiên'),
  tho: great('nguyet', 'Cửu Vĩ Nguyệt Vũ'), hvu: great('nhac', 'Huyền Vũ Trấn Nhạc', 42), tuoc: great('phan', 'Chu Tước Phần Thiên', 40, 28), tlong: great('long', 'Thanh Long Hành Vũ', 44, 30),
};
/** Hình của từng con, tải riêng lúc tới gần hay lúc gọi. */
export interface KinArt { loc: QuadArt; lan: QuadArt; bho: QuadArt; tho: QuadArt; hvu: QuadArt; loan: LuanArt; tuoc: LuanArt; tlong: Art['giao']; con: Art['con'] }
export const LOAD: { [K in KinId]: () => Promise<KinArt[K]> } = { loc: () => loadQuad('loc'), lan: () => loadQuad('lan'), bho: () => loadQuad('bho'), tho: () => loadQuad('tho'), hvu: () => loadQuad('hvu'), loan: loadLuan, tuoc: loadTuoc, tlong: loadLong, con: loadCalf };
/** Bốn chân. */
export type Paw = 'loc' | 'lan' | 'bho' | 'tho' | 'hvu';
export const kinOf = (id: string) => KINS.find(k => k.id === id) ?? null;
