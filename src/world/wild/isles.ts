import { clamp, fbm2, mix, noise2, ridged2, rng, sstep } from '../../core/noise';
import { floatTop, type Float } from '../lands';
import { LOOP, REGIONS, wrap } from './regions';
import { LAM, lamHeight, ZONES, zoneAt } from './lam';
import { thuShore } from '../lands';

/** Đảo lẻ trên biển vô tận. Thế giới chia ô `CELL` mét, mỗi ô có thể có một đảo; hình dáng tính từ số thứ tự ô nên lúc nào quay lại cũng gặp đúng đảo ấy.
 *  Mỗi đảo mang một `look`: địa hình, mặt đất, cây, kiến trúc, thú ở đó đều theo kiểu ấy. Hai đảo ở gần nhau không bao giờ trùng kiểu. Tệp này chỉ có số liệu và hàm độ cao, luồng chính và luồng nền dùng chung; cất nhà trồng cây ở `isle-set.ts`. */
export const CELL = 1000;
export type Look = 'truc' | 'dao' | 'phong' | 'hanh' | 'thach' | 'hoa' | 'bang' | 'san' | 'cot' | 'kiem' | 'tich' | 'loi' | 'nguyet' | 'treo' | 'sa' | 'quy' | 'mon' | 'bach' | 'tung' | /** Phần nới của Vạn Thú Lâm, chỉ có một. */ 'lam';
export interface Isle { key: string; i: number; j: number; seed: number; /** Tâm, đã quy về trong khoảng nửa vòng thế giới. */ x: number; z: number; R: number; h: number; /** 2 là đảo treo, 0 là đảo mọc từ biển. */ kind: number; look: Look; name: string; /** Hướng mặt tiền: về phía quần đảo cũ. */ a: number }
/** Một kiểu đảo. `say`: câu hiện dưới tên khi vừa tới; `R`: bán kính nhỏ nhất, lớn nhất; `h`: cao độ đỉnh; `near`: hay gặp quanh miền nào; `names`: tên từng đảo. */
interface Kind { say: string; R: [number, number]; h: [number, number]; near?: string; names: string }
export const LOOKS: Record<Exclude<Look, 'lam'>, Kind> = {
  truc: { say: 'Trúc xanh kín đảo, gió qua nghe như tiếng tiêu', R: [92, 140], h: [26, 40], names: 'Tiêu Tương Trúc Đảo,Thanh Trúc Châu,Tử Trúc Đảo,Trúc Âm Đảo,Lục Yên Đảo,Thuý Trúc Châu,Trúc Phong Đảo,Bích Tiêu Đảo,Trúc Mộng Châu' },
  dao: { say: 'Đào nở quanh năm bên vịnh nước trong', R: [95, 140], h: [28, 44], names: 'Đào Hoa Đảo,Lạc Anh Đảo,Hồng Vũ Châu,Đào Nguyên Đảo,Phi Hồng Đảo,Xuân Thuỷ Châu,Yên Chi Đảo,Tàng Xuân Đảo,Vô Lăng Đảo' },
  phong: { say: 'Ruộng đá bậc thang nhuộm lá phong đỏ', R: [90, 135], h: [56, 92], names: 'Xích Diệp Đảo,Đan Phong Đảo,Tịch Chiếu Đảo,Hồng Diệp Châu,Thu Thanh Đảo,Lưu Đan Đảo,Vãn Thu Đảo,Sương Diệp Đảo,Phong Kiều Châu' },
  hanh: { say: 'Một gốc ngân hạnh vạn năm, lá vàng phủ kín gò', R: [84, 118], h: [34, 50], names: 'Kim Diệp Đảo,Ngân Hạnh Đảo,Hoàng Kim Khâu,Vạn Niên Thụ Đảo,Kim Vũ Châu,Trường Thọ Đảo,Hạnh Lâm Đảo,Diệu Kim Đảo,Lạc Kim Châu' },
  thach: { say: 'Trụ đá chen nhau như rừng, cầu dây bắc trên đầu sóng', R: [92, 135], h: [96, 168], names: 'Thạch Lâm Đảo,Vạn Trụ Đảo,Kình Thiên Đảo,Thiên Trụ Đảo,Lập Thạch Châu,Quần Phong Đảo,Trụ Hải Đảo,Thạch Măng Đảo,Bách Trụ Châu' },
  hoa: { say: 'Núi lửa còn thở, dung nham rơi xuống biển', R: [105, 148], h: [104, 150], near: 'huyet', names: 'Hoả Diệm Đảo,Xích Dung Đảo,Chúc Dung Đảo,Phần Thiên Đảo,Ly Hoả Đảo,Dung Tâm Đảo,Nam Minh Đảo,Hoả Linh Đảo,Tro Tàn Đảo' },
  bang: { say: 'Đảo băng trôi, tinh thể xanh mọc giữa tuyết', R: [88, 134], h: [70, 128], near: 'bang', names: 'Hàn Băng Đảo,Tuyết Phách Đảo,Huyền Sương Đảo,Băng Tâm Châu,Bạch Lộ Đảo,Hàn Nguyệt Đảo,Ngưng Sương Đảo,Lãnh Tinh Đảo,Băng Lăng Châu' },
  san: { say: 'Vòng cát trắng ôm một vũng nước xanh ngọc', R: [110, 150], h: [5, 8], names: 'Bích Loa Hoàn,Ngọc Hoàn Đảo,San Hô Châu,Minh Châu Hoàn,Lưu Ly Hoàn,Hải Đăng Châu,Bích Ba Hoàn,Trân Châu Đảo,Ngân Sa Hoàn' },
  cot: { say: 'Xương cự thú nằm đây từ thời thượng cổ', R: [88, 130], h: [10, 18], near: 'minh', names: 'Bạch Cốt Đảo,Long Hài Đảo,Táng Long Châu,Cự Hài Đảo,Vong Linh Đảo,Khô Cốt Châu,Di Hài Đảo,Cổ Long Mộ,U Hồn Đảo' },
  kiem: { say: 'Mồ kiếm vô danh, kiếm khí còn rít trong gió', R: [90, 130], h: [74, 128], near: 'chien', names: 'Kiếm Trủng Đảo,Tàng Kiếm Đảo,Vô Danh Kiếm Mộ,Đoạn Kiếm Đảo,Kiếm Ngân Đảo,Lãnh Nhận Đảo,Chú Kiếm Đảo,Thất Tinh Kiếm Đảo,Táng Kiếm Châu' },
  tich: { say: 'Phế tích của một tông môn không còn ai nhớ tên', R: [96, 134], h: [18, 26], names: 'Cổ Tích Đảo,Vong Danh Tông,Di Tích Châu,Hoang Điện Đảo,Thái Cổ Đảo,Đoạn Bi Đảo,Tịch Diệt Đảo,Trầm Hương Đảo,Cựu Mộng Châu' },
  loi: { say: 'Mây sét không bao giờ tan trên bàn đá đen', R: [86, 126], h: [44, 66], near: 'chien', names: 'Lôi Trạch Đảo,Kinh Lôi Đảo,Thiên Phạt Đảo,Lôi Bàn Đảo,Tử Điện Đảo,Dẫn Lôi Đài,Lôi Minh Đảo,Oanh Thiên Đảo,Chấn Hải Châu' },
  nguyet: { say: 'Đảo cong như trăng non, đình nhỏ giữa vịnh', R: [104, 146], h: [26, 42], names: 'Nguyệt Nha Đảo,Huyền Nguyệt Loan,Vọng Nguyệt Châu,Tàn Nguyệt Đảo,Ngân Câu Loan,Trầm Nguyệt Đảo,Lãm Nguyệt Loan,Nguyệt Ảnh Đảo,Tĩnh Nguyệt Loan' },
  treo: { say: 'Đảo treo giữa trời, thác đổ xuống tận mặt biển', R: [50, 84], h: [170, 430], near: 'thien', names: 'Lưu Vân Đảo,Huyền Không Đảo,Phi Bộc Đảo,Thừa Vân Đảo,Lăng Tiêu Đảo,Vân Đỉnh Đảo,Ngân Hà Đảo,Phù Vân Đảo,Bạch Hạc Đảo' },
  sa: { say: 'Cồn cát vàng quanh một ốc đảo liễu rủ', R: [96, 144], h: [14, 24], near: 'chien', names: 'Kim Sa Châu,Lưu Sa Đảo,Minh Sa Châu,Hoàng Sa Đảo,Sa Tuyền Đảo,Nguyệt Tuyền Châu,Sa Hải Đảo,Hạn Hải Châu,Ốc Châu Đảo' },
  quy: { say: 'Cột đá sáu cạnh xếp khít như mai rùa', R: [88, 126], h: [34, 54], names: 'Quy Bối Đảo,Huyền Giáp Đảo,Lục Giác Đảo,Linh Quy Đảo,Giáp Văn Đảo,Cự Ngao Đảo,Thần Ngao Châu,Quy Thọ Đảo,Ngao Đầu Đảo' },
  mon: { say: 'Hai vách núi chụm đầu thành cổng giữa biển', R: [92, 128], h: [92, 138], names: 'Hải Thiên Môn,Long Môn Đảo,Khuyết Nguyệt Môn,Triều Thiên Môn,Hải Môn Đảo,Song Phong Môn,Vọng Hải Môn,Thông Thiên Môn,Quan Triều Đảo' },
  bach: { say: 'Hoa dại trải thảm từ bờ cát lên tới đỉnh gò', R: [90, 128], h: [22, 34], names: 'Bách Hoa Đảo,Phương Phi Đảo,Hoa Triều Châu,Cẩm Tú Đảo,Diễm Dương Đảo,Mẫu Đơn Châu,Điệp Vũ Đảo,Thiên Hương Đảo,Quần Phương Châu' },
  tung: { say: 'Một ngọn cô phong, tùng già bám vách mây', R: [80, 118], h: [130, 210], names: 'Cô Phong Đảo,Vân Tùng Đảo,Nghênh Khách Phong,Lãnh Vân Đảo,Độc Tú Phong,Thương Tùng Đảo,Tuyệt Bích Đảo,Hạc Lệ Phong,Tiên Chưởng Phong' },
};
const KEYS = Object.keys(LOOKS) as Exclude<Look, 'lam'>[], M = LOOP / CELL, mod = (a: number) => ((a % M) + M) % M;
/** Cả bảng đảo của thế giới, xếp một lần: ô sau né kiểu của các đảo đã xếp quanh nó trong tầm mắt. */
let table: (Isle | null)[] | null = null;
function chart() {
  const T: (Isle | null)[] = Array(M * M).fill(null), used = Object.fromEntries(KEYS.map(k => [k, 0])) as Record<Exclude<Look, 'lam'>, number>, list: Isle[] = [], cells = Array.from({ length: M * M }, (_, k) => [k % M, Math.floor(k / M)]).map(([i, j]) => [i, j, Math.hypot(wrap((i + 0.5) * CELL), wrap((j + 0.5) * CELL))]).sort((a, b) => a[2] - b[2] || a[0] - b[0] || a[1] - b[1]); // từ gần nhà ra xa, để quanh nhà đủ mọi kiểu nhất
  for (const [i, j] of cells) {
    const r = rng(i * 48271 + j * 69621 + 77), x = wrap((i + 0.22 + r() * 0.56) * CELL), z = wrap((j + 0.22 + r() * 0.56) * CELL); if (r() < 0.38 || Math.hypot(x, z) < 1640) continue;
    const close = REGIONS.slice(0, 5).map(q => [q.id, Math.hypot(wrap(x - q.x), wrap(z - q.z)) - q.R] as const); if (close.some(q => q[1] < 250) || Math.hypot(wrap(x - LAM.x), wrap(z - LAM.z)) < LAM.R + 420) continue; let look: Exclude<Look, 'lam'> = 'truc', best = 1e9;
    for (const k of KEYS) { let s = used[k] * 0.9 + r() * 1.6; for (const o of list) if (o.look === k) { const d = Math.hypot(wrap(o.x - x), wrap(o.z - z)); if (d < 3100) s += 40 * (1 - d / 3100) + 6; } const n = LOOKS[k].near, near = n ? close.find(q => q[0] === n)![1] : 0; if (n) s += near < 1700 ? -2.6 : k === 'bang' || k === 'hoa' ? 1.4 : 0; if (k === 'bang' && close.some(q => (q[0] === 'huyet' || q[0] === 'chien') && q[1] < 1500)) s += 30; if (k === 'hoa' && close.some(q => q[0] === 'bang' && q[1] < 1500)) s += 30; if (s < best) { best = s; look = k; } }
    const K = LOOKS[look], n = K.names.split(','), c = used[look]++, R = mix(...K.R, r()), h = mix(...K.h, r()), o: Isle = { key: `${i},${j}`, i, j, seed: i * 91 + j * 1741, x, z, R, h, kind: look === 'treo' ? 2 : 0, look, name: (c >= n.length ? 'Tiểu ' : '') + n[c % n.length], a: Math.atan2(-z, -x) };
    T[j * M + i] = o; list.push(o);
  }
  // miền mở sau thì chỉ xoá đảo nằm đè lên nó, các đảo khác giữ nguyên kiểu và tên để người chơi cũ không lạc
  for (const o of list) if (REGIONS.slice(5).some(q => Math.hypot(wrap(o.x - q.x), wrap(o.z - q.z)) - q.R < 230)) T[o.j * M + o.i] = null;
  return T;
}
export const isleAt = (ci: number, cj: number): Isle | null => (table ??= chart())[mod(cj) * M + mod(ci)];
/** Hết các đảo của thế giới. */
export const allIsles = () => [LAM, ...(table ??= chart()).filter((o): o is Isle => !!o)];

/** Dung nham, mặt băng hay vũng nước tại chỗ vừa hỏi `isleHeight`: 0 tới 1. */
export let glow = 0;
/** Trụ đá, vách kiếm, hai ngọn núi của cổng biển: toạ độ so với tâm đảo, bán kính, cao độ. Hàm độ cao và chỗ bắc cầu cùng đọc một danh sách. */
export interface Stack { x: number; z: number; r: number; h: number; /** Dẹt và xoay về hướng nào (chỉ vách kiếm). */ c: number; s: number }
const stacks = new Map<string, Stack[]>();
export function stacksOf(o: Isle): Stack[] {
  let l = stacks.get(o.key); if (l) return l; l = []; const r = rng(o.seed * 7 + 19), ring = (n: number, d0: number, d1: number, gap: number, f: (d: number) => [number, number]) => { for (let t = 0; l!.length < n && t < 900; t++) { const a = r() * 6.283, d = mix(d0, d1, Math.sqrt(r())) * o.R, [R, h] = f(d / o.R), x = Math.cos(a) * d, z = Math.sin(a) * d; if (l!.some(q => Math.hypot(q.x - x, q.z - z) < (q.r + R) * gap)) continue; const w = a + (r() - 0.5) * 0.6; l!.push({ x, z, r: R, h, c: Math.cos(w), s: Math.sin(w) }); } };
  if (o.look === 'thach') ring(15, 0, 0.78, 0.98, d => [11.5 + r() * 9, o.h * (1 - d * 0.55) * (0.62 + r() * 0.38)]);
  else if (o.look === 'kiem') ring(8, 0.5, 0.76, 1.05, () => [12 + r() * 9, o.h * (0.6 + r() * 0.5)]);
  else if (o.look === 'mon') for (const s of [-1, 1]) { const a = o.a + Math.PI / 2, d = o.R * 0.5; l.push({ x: Math.cos(a) * d * s, z: Math.sin(a) * d * s, r: o.R * (s > 0 ? 0.52 : 0.45), h: o.h * (s > 0 ? 1 : 0.84), c: 1, s: 0 }); }
  stacks.set(o.key, l); return l;
}
/** Ô lục giác chứa (x, z): tâm ô và khoảng cách tới cạnh gần nhất (0 ở cạnh, 1 ở tâm). */
function hex(x: number, z: number, s: number) { const q = (x * 0.57735 - z / 3) / s, r = (z * 2) / 3 / s, y = -q - r; let a = Math.round(q), b = Math.round(r), c = Math.round(y); const da = Math.abs(a - q), db = Math.abs(b - r), dc = Math.abs(c - y); if (da > db && da > dc) a = -b - c; else if (db > dc) b = -a - c; return { x: s * 1.73205 * (a + b / 2), z: s * 1.5 * b }; }

/** Vũng biển khoét vào đảo: tâm so với tâm đảo, bán kính. */
export const cove = (o: Isle) => (o.look === 'dao' ? { x: Math.cos(o.a) * o.R * 0.68, z: Math.sin(o.a) * o.R * 0.68, r: o.R * 0.44 } : { x: Math.cos(o.a) * o.R * 0.3, z: Math.sin(o.a) * o.R * 0.3, r: o.R * 0.56 });
/** Những kiểu đảo có bãi cát quanh bờ; còn lại là vách đá. */
export const SHELF = new Set<Look>(['truc', 'dao', 'san', 'sa', 'bach', 'tich', 'cot']);
/** Độ cao trên đảo nhỏ, toạ độ tính từ tâm đảo; ngoài biển là -28. */
export function isleHeight(o: Isle, x: number, z: number): number {
  glow = 0; if (o.look === 'lam') return lamHeight(x, z); const R = o.R, d = Math.hypot(x, z); if (d > R * 1.32) return -28; const n = (o.seed % 977) * 1.37, q = (d / R) * (1 + noise2(x * 0.022 + n, z * 0.022) * 0.26 + noise2(x * 0.07, z * 0.07 + n) * 0.09); if (q >= (SHELF.has(o.look) ? 1.2 : 1)) return -28;
  const f = (k: number, oct = 3) => fbm2(x * k + n, z * k, oct), rg = (k: number, oct = 4) => ridged2(x * k + n, z * k, oct), up = (h: number, steep: number) => -28 + (h + 28) * (1 - sstep(steep, 1, q)),
    /** Bờ thoải: đất thấp dần thành bãi cát, rồi lài xuống biển. */ beach = (h: number, from: number) => { const k = sstep(from, 0.9, q), low = 4.6 - 9.5 * Math.pow(clamp((q - 0.8) / 0.2, 0, 1.6), 1.15) + f(0.05, 2) * 1.4; return q > 1 ? Math.max(-28, -5 - (q - 1) * 120) : mix(h, Math.min(h, low), k); };
  switch (o.look) {
    case 'truc': return beach(9 + o.h * (1 - sstep(0.05, 0.85, q)) + f(0.021) * 22, 0.56);
    case 'dao': { const c = cove(o), e = Math.hypot(x - c.x, z - c.z) / c.r + noise2(x * 0.04, z * 0.04 + n) * 0.2, hill = 1 - sstep(0.1, 0.8, Math.hypot(x + c.x * 0.55, z + c.z * 0.55) / (R * 0.8)), h = 8 + hill * o.h + f(0.026) * 13; return beach(mix(-7, h, sstep(0.72, 1.62, e)), 0.62); }
    case 'phong': { const h = 8 + o.h * (1 - sstep(0.04, 0.86, q + f(0.016) * 0.3)), s = 10.5, u = h / s, i = Math.floor(u), t = (i + sstep(0.56, 0.9, u - i)) * s; return up(mix(h, t, 0.9) + f(0.05, 2) * 2.4, 0.84); }
    case 'hanh': { const e = d / R + noise2(x * 0.02 + n, z * 0.02) * 0.12; return up(9 + (o.h - 9) * (1 - sstep(0.24, 0.62, e)) + f(0.03) * 6 * sstep(0.2, 0.5, e), 0.72); }
    case 'thach': { let y = 0; for (const s of stacksOf(o)) { const e = (Math.hypot(x - s.x, z - s.z) / s.r) * (1 + noise2(x * 0.085 + s.x, z * 0.085) * 0.24 + noise2(x * 0.22, z * 0.22) * 0.08); if (e < 1) y = Math.max(y, s.h * (1 - sstep(0.52, 1, e)) * (1 + 0.05 * (1 - e))); } return -28 + (1 - sstep(0.55, 1, q)) * 35 + y + (rg(0.05, 3) - 0.5) * 6 * sstep(0, 20, y) * (1 - sstep(o.h * 0.5, o.h * 0.8, y)); }
    case 'hoa': { // chóp núi lửa, miệng lõm, ba dòng dung nham chảy ra biển
      const e = d / R + noise2(x * 0.018 + n, z * 0.018) * 0.1, rim = 0.2, cone = e > rim ? o.h * Math.pow(1 - clamp((e - rim) / 0.86, 0, 1), 1.75) : o.h - (1 - sstep(rim * 0.42, rim * 0.96, e)) * o.h * 0.30; let h = 6 + cone + (rg(0.03, 4) - 0.45) * 13 * sstep(rim, 0.4, e); const lake = 6 + o.h * 0.71; if (e < rim * 0.72) { h = lake - 1.2; glow = 1 - sstep(rim * 0.56, rim * 0.72, e); }
      const a = Math.atan2(z, x); for (let i = 0; i < 3; i++) { const A = o.a + 0.7 + i * 2.1 + noise2(d * 0.02 + i * 7, n) * 0.5, v = Math.abs(Math.atan2(Math.sin(a - A), Math.cos(a - A))) * d; if (e < rim * 0.9) continue; const w = 1 - sstep(2.6, 7.5, v); if (w > 0) { h -= w * 3.2; glow = Math.max(glow, sstep(0.62, 0.95, w)); } } return up(h, 0.86);
    }
    case 'bang': { const a = (o.seed % 7) * 0.9, e = Math.hypot(x - Math.cos(a) * R * 0.28, z - Math.sin(a) * R * 0.28) / (R * 0.66), L = Math.hypot(x + Math.cos(a) * R * 0.38, z + Math.sin(a) * R * 0.38) / (R * 0.3) + noise2(x * 0.05, z * 0.05 + n) * 0.2, r5 = rg(0.02, 5); let h = 12 + f(0.02) * 16 + Math.pow(Math.max(0, 1 - e), 1.25) * o.h * (0.75 + r5 * 0.6) + (r5 - 0.4) * 14; const w = 1 - sstep(0.85, 1.35, L); h = mix(h, 7.5, w); glow = sstep(0.75, 0.97, w); return up(h, 0.8); }
    case 'san': { // vành cát, hai cửa biển, vũng nước nông, hòn đá con ở giữa
      const e = d / R + noise2(x * 0.02 + n, z * 0.02) * 0.1, a = Math.atan2(z, x), gate = Math.min(...[0, 2.5].map(g => Math.abs(Math.atan2(Math.sin(a - o.a - g), Math.cos(a - o.a - g))))) * d, band = Math.exp(-(((e - 0.76) / 0.15) ** 2)), isle = 1 - sstep(0.05, 0.14, e); const sand = band * sstep(5, 20, gate) * (o.h + 5 + f(0.03) * 3.5) - 4.2; return Math.max(-28 + 28 * (1 - sstep(0.86, 1.04, e)) - 3.6, sand, -4 + isle * (o.h + 9) + f(0.06, 2) * 2); }
    case 'cot': { const pool = sstep(0.56, 0.68, 0.5 + fbm2(x * 0.019 + n + 9, z * 0.019, 2)); const h = 4.5 + o.h * 0.6 * (1 - sstep(0.1, 0.7, q)) + f(0.025) * 9 - pool * 11; glow = clamp((3 - h) / 4, 0, 1); return beach(h, 0.66); }
    case 'kiem': { let h = 13 + f(0.02) * 8 * sstep(0.18, 0.4, q); for (const b of stacksOf(o)) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > b.r * 1.5 || Math.abs(dz) > b.r * 1.5) continue; const u = (dx * b.c + dz * b.s) / b.r, v = (dz * b.c - dx * b.s) / (b.r * 0.5), e = (Math.hypot(u, v) * 0.55 + Math.max(Math.abs(u), Math.abs(v), (Math.abs(u) + Math.abs(v)) * 0.74) * 0.45) * (1 + noise2(x * 0.11, z * 0.11) * 0.16); if (e < 1) { const top = b.h * (1 - 0.34 * Math.abs(u + 0.25)) + (rg(0.06, 3) - 0.5) * 14; h = Math.max(h, h + (top - h) * (1 - sstep(0.28, 1, e))); } } return up(h, 0.78); }
    case 'tich': { // nền điện cổ: hai bậc vuông vức giữa đảo thấp
      const c = Math.cos(o.a), s = Math.sin(o.a), u = Math.abs(x * c + z * s), v = Math.abs(z * c - x * s), box = (a: number, b: number) => 1 - sstep(0, 5, Math.hypot(Math.max(0, u - a), Math.max(0, v - b))); let h = 8 + f(0.022) * 9; h = mix(h, o.h - 7, box(R * 0.56, R * 0.42)); h = mix(h, o.h, box(R * 0.3, R * 0.25)); return beach(h, 0.74); }
    case 'loi': { const e = q + f(0.03) * 0.16, crack = Math.abs(noise2(x * 0.026 + n, z * 0.026)) * 1.4 + Math.abs(noise2(x * 0.06, z * 0.06 + n)) * 0.4, t = 1 - sstep(0.58, 0.74, e); return up(6 + t * (o.h - 6) - (1 - sstep(0.03, 0.13, crack)) * 15 * t * sstep(0.16, 0.3, d / R) + f(0.05, 2) * 3, 0.88); }
    case 'nguyet': { const c = cove(o), e = Math.hypot(x - c.x, z - c.z) / c.r, h = 7 + o.h * (1 - sstep(0, 0.34, Math.abs(d / R - 0.72) + f(0.03) * 0.1)) * sstep(-0.35, 0.9, -(x * Math.cos(o.a) + z * Math.sin(o.a)) / R + 0.55) + f(0.03) * 8; return up(mix(-10, h, sstep(0.94, 1.24, e + noise2(x * 0.05, z * 0.05) * 0.1)), 0.76); }
    case 'sa': { const w = x + f(0.01, 2) * 50, v = z + f(0.012, 2) * 40, a = w * 0.022 + v * 0.008, k = a - Math.floor(a), dune = k < 0.68 ? sstep(0, 0.68, k) : 1 - sstep(0.68, 1, k), e = Math.hypot(x, z) / R + noise2(x * 0.03, z * 0.03 + n) * 0.1; return beach(mix(-3.5, 6 + dune * o.h * (0.7 + 0.5 * noise2(x * 0.01, z * 0.01)) + f(0.012, 2) * 8, sstep(0.12, 0.34, e)), 0.6); }
    case 'quy': { const c = hex(x + f(0.02, 2) * 3, z, 6.2), e = Math.hypot(c.x, c.z) / R, j = noise2(c.x * 0.37 + n, c.z * 0.41) * 4.2; if (e > 0.99) return -28; const dome = o.h * Math.sqrt(Math.max(0, 1 - (e / 0.94) ** 2)); return Math.max(-28, Math.round((dome - 5 + j) / 1.8) * 1.8); }
    case 'mon': { let y = 0; for (const s of stacksOf(o)) { const e = (Math.hypot(x - s.x, z - s.z) / s.r) * (1 + noise2(x * 0.045 + s.x, z * 0.045) * 0.3 + noise2(x * 0.13, z * 0.13) * 0.1); if (e < 1) y = Math.max(y, (s.h + 28) * (1 - sstep(0.44, 1, e)) * (1 + (rg(0.03, 3) - 0.5) * 0.12)); } return -28 + y + (rg(0.06, 3) - 0.5) * 6 * sstep(4, 30, y); }
    case 'bach': return beach(7 + o.h * (1 - sstep(0.02, 0.8, d / R + f(0.018, 2) * 0.22)) + f(0.03, 2) * 5, 0.6);
    case 'tung': { const ax = (o.seed % 7) * 0.9, e = Math.hypot(x - Math.cos(ax) * R * 0.14, z - Math.sin(ax) * R * 0.14) / (R * 0.6), r4 = rg(0.018, 4), pk = 1 - sstep(0.14, 1, e + (0.5 - r4) * 0.42); return up(13 + f(0.026) * 15 + pk * o.h * (0.72 + r4 * 0.5) + (rg(0.055, 3) - 0.5) * 9 * sstep(0, 0.3, pk), 0.72); }
    default: return -28;
  }
}
/** Đảo treo ngoài khơi, theo kiểu của `Float`. */
export const isleFloat = (o: Isle): Float => ({ x: 0, z: 0, R: o.R, top: o.h, deep: o.R * 1.55, flat: 0.34 });
export const isleTop = (o: Isle, x: number, z: number) => (o.kind === 2 ? floatTop(isleFloat(o), x, z) : isleHeight(o, x, z));
/** Tên và câu giới thiệu của đảo; trong Vạn Thú Lâm thì theo từng khu. */
export const titleOf = (o: Isle, x: number, z: number) => { if (o.look !== 'lam') return { name: o.name, say: LOOKS[o.look].say }; const q = ZONES[zoneAt(wrap(x - o.x), wrap(z - o.z))]; return { name: q.name, say: q.say }; };
/** Đảo lẻ dưới chân (x, z), để báo tên khi vừa tới. */
export function isleUnder(x: number, y: number, z: number): Isle | null { if (Math.hypot(wrap(x - LAM.x), wrap(z - LAM.z)) < LAM.R * 1.1 && y < 260 && thuShore(x, z) < 0.93 && lamHeight(wrap(x - LAM.x), wrap(z - LAM.z)) > -8) return LAM; const o = isleAt(Math.floor(x / CELL), Math.floor(z / CELL)); return o && Math.hypot(wrap(x - o.x), wrap(z - o.z)) < o.R * 1.05 && y < (o.kind === 2 ? o.h + 90 : Math.max(60, o.h + 60)) && (o.kind !== 2 || y > o.h - 40) ? o : null; }
