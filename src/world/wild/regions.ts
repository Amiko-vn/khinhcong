import { clamp, fbm2, mix, noise2, ridged2, rng, sstep } from '../../core/noise';
import { floatTop, type Float } from '../lands';

/** Các miền ngoài khơi xa, dựng ở luồng nền khi người chơi bay tới gần. Tệp này chỉ có số liệu và hàm độ cao, luồng chính và luồng nền dùng chung. Đơn vị mét, bắc là -Z; toạ độ trong miền tính từ tâm miền.
 *  Cả thế giới lặp lại sau `LOOP` mét mỗi chiều: bay mãi một hướng thì vòng về chỗ cũ, không có rìa. */
export const LOOP = 16000;
export type Theme = 'huyet' | 'minh' | 'bang' | 'chien' | 'thien';
export interface Region { id: Theme; name: string; /** Câu hiện dưới tên khi vừa tới. */ say: string; x: number; z: number; R: number; cell: number; /** Đỉnh cao nhất, để biết khi nào người chơi còn ở trong miền. */ top: number; /** Từ cảnh giới nào thì vừa sức; `null` là không có phe ác. */ level: number | null; /** Kẻ mạnh nhất ở đấy cảnh giới nào (không kể hung thú). */ upto?: number }
export const REGIONS: Region[] = [
  { id: 'huyet', name: 'Huyết Ma Uyên', say: 'Hang ổ của Huyết Ma Giáo, dung nham đỏ cả trời', x: 1650, z: 1150, R: 520, cell: 2.5, top: 420, level: 1, upto: 3 },
  { id: 'minh', name: 'U Minh Cốc', say: 'Nơi âm hồn không tan, ngày cũng như đêm', x: -1500, z: 1500, R: 500, cell: 2.5, top: 380, level: 2, upto: 4 },
  { id: 'bang', name: 'Huyền Băng Hải Vực', say: 'Băng tuyết vạn năm, hàn khí thấu xương', x: -150, z: -2150, R: 530, cell: 2.5, top: 560, level: 4, upto: 5 },
  { id: 'chien', name: 'Cổ Chiến Trường', say: 'Vạn thanh cổ kiếm còn cắm giữa cát vàng', x: 2100, z: -700, R: 540, cell: 2.6, top: 330, level: 5, upto: 7 },
  { id: 'thien', name: 'Cửu Thiên Thiên Cung', say: 'Tiên môn giữ cung khuyết của người xưa, trên chín tầng mây', x: -1900, z: -650, R: 640, cell: 3, top: 1300, level: null },
];
export const REGION = Object.fromEntries(REGIONS.map(r => [r.id, r])) as Record<Theme, Region>;
/** Hướng từ tâm miền về quần đảo cũ: cổng, đường lên, mặt tiền cung điện đều quay về phía này. */
export const FRONT = Object.fromEntries(REGIONS.map(r => { const d = Math.hypot(r.x, r.z); return [r.id, { x: -r.x / d, z: -r.z / d, yaw: Math.atan2(-r.x, -r.z) }]; })) as Record<Theme, { x: number; z: number; yaw: number }>;
/** Đổi (ra trước `t`, sang bên `s`) của một miền thành toạ độ trong miền. */
export const lay = (id: Theme, t: number, s: number) => { const f = FRONT[id]; return { x: f.x * t - f.z * s, z: f.z * t + f.x * s }; };

/** Khoảng cách ngắn nhất theo một trục trên thế giới lặp vòng. */
export const wrap = (d: number) => d - Math.round(d / LOOP) * LOOP;

/** Lớp dung nham trong lòng Huyết Ma Uyên, và nền điện giữa hồ. */
export const LAVA = 24, HOLD = { r: 66, h: 54 };
/** Các khoảnh sân bằng phẳng trong từng miền: chỗ đặt cung điện và chỗ giao đấu. `t`, `s` như trong `lay`. */
export const YARDS: Record<Exclude<Theme, 'thien'>, { t: number; s: number; r: number; h: number }[]> = {
  huyet: [{ t: 0, s: 0, r: HOLD.r, h: HOLD.h }, { t: 400, s: 0, r: 34, h: 30 }, { t: 60, s: 395, r: 30, h: 34 }, { t: -120, s: -400, r: 30, h: 36 }],
  minh: [{ t: -270, s: 40, r: 60, h: 34 }, { t: 60, s: -48, r: 34, h: 9 }, { t: 330, s: 20, r: 32, h: 9 }],
  bang: [{ t: -30, s: 0, r: 66, h: 112 }, { t: 190, s: 10, r: 104, h: 58 }, { t: 60, s: 300, r: 30, h: 74 }],
  chien: [{ t: 0, s: 0, r: 118, h: 17 }, { t: -290, s: 0, r: 62, h: 46 }, { t: 260, s: 190, r: 36, h: 20 }, { t: 150, s: -270, r: 34, h: 22 }],
};
/** Tầng mây dưới chân Thiên Cung. */
export const CLOUDS = 842;
/** Đảo treo của Cửu Thiên, toạ độ so với tâm miền. Đảo đầu là nền Thiên Cung, năm đảo sau có tháp và đình. Linh mạch nhớ đảo theo số thứ tự: thêm đảo thì viết vào cuối. */
export const HEAVEN: Float[] = [
  { x: 0, z: 0, R: 150, top: 930, deep: 170, flat: 0.66 }, { x: 212, z: -66, R: 62, top: 962, deep: 92, flat: 0.5 }, { x: 150, z: 178, R: 56, top: 906, deep: 84, flat: 0.5 }, { x: -196, z: 112, R: 66, top: 990, deep: 96, flat: 0.45 },
  { x: -170, z: -168, R: 58, top: 1030, deep: 90, flat: 0.45 }, { x: 40, z: -262, R: 48, top: 1072, deep: 80, flat: 0.45 }, { x: 453, z: 81, R: 28, top: 872, deep: 50 }, { x: 292, z: -200, R: 26, top: 985, deep: 46 }, { x: -186, z: 512, R: 34, top: 884, deep: 60 },
  { x: -312, z: -30, R: 36, top: 1048, deep: 62 }, { x: -80, z: -330, R: 24, top: 1118, deep: 44 }, { x: 120, z: 40, R: 20, top: 1006, deep: 40 }, { x: 392, z: -60, R: 22, top: 872, deep: 40 },
  // tông môn Thiên Cung: Tiếp Dẫn Đài, Ngoại Môn, Đăng Tiên Đài, Bách Thảo Nhai, Vấn Thiên Các
  { x: 306, z: 126, R: 66, top: 898, deep: 96, flat: 0.7 }, { x: 23, z: 335, R: 80, top: 902, deep: 112, flat: 0.66, crag: [[24, 52, 24, 44], [-8, 60, 18, 30]] }, { x: 189, z: -369, R: 104, top: 956, deep: 140, flat: 0.76 },
  { x: -259, z: 355, R: 70, top: 936, deep: 104, flat: 0.5, crag: [[-34, 26, 27, 58], [-44, -6, 20, 36]] }, { x: -375, z: -139, R: 76, top: 1064, deep: 118, flat: 0.68 },
  // đá lẻ quanh cụm đảo
  { x: -218, z: -381, R: 30, top: 1004, deep: 54 }, { x: 372, z: -316, R: 24, top: 918, deep: 44 }, { x: -406, z: 168, R: 27, top: 1012, deep: 50 }, { x: 361, z: 303, R: 32, top: 880, deep: 56 }, { x: -531, z: -55, R: 24, top: 1092, deep: 44 }, { x: -37, z: -541, R: 30, top: 974, deep: 54 }, { x: 148, z: 498, R: 22, top: 934, deep: 40 },
];
/** Số thứ tự các đảo của tông môn Thiên Cung. */
export const ISLE = { cung: 0, tiep: 13, ngoai: 14, dai: 15, thao: 16, van: 17 };
/** Cầu mây bắc giữa các đảo: từ đảo nào sang đảo nào, võng lên mấy mét ở giữa. */
export const SPANS: [number, number, number][] = [[ISLE.tiep, ISLE.cung, 5], [ISLE.cung, ISLE.ngoai, 5], [ISLE.cung, ISLE.dai, 6], [ISLE.ngoai, ISLE.thao, 5], [ISLE.cung, ISLE.van, 4]];
for (const [a, b] of SPANS) { const A = HEAVEN[a], B = HEAVEN[b], y = Math.atan2(B.z - A.z, B.x - A.x); (A.lane ??= []).push([y, 6.5]); (B.lane ??= []).push([y + Math.PI, 6.5]); }

/** Núi mọc theo ô: mỗi ô rộng `g` có một ngọn đặt lệch ngẫu nhiên. Trả về độ cao phần nhô lên của ngọn cao nhất tại (x, z). */
function spires(x: number, z: number, g: number, seed: number, f: (r: () => number, cx: number, cz: number) => { r: number; h: number; k: number } | null) {
  const ci = Math.floor(x / g), cj = Math.floor(z / g); let top = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const r = rng(((ci + i) * 7919 + (cj + j) * 104729 + seed) | 0), cx = (ci + i + 0.18 + r() * 0.64) * g, cz = (cj + j + 0.18 + r() * 0.64) * g, s = f(r, cx, cz); if (!s) continue;
    const q = (Math.hypot(x - cx, z - cz) / s.r) * (1 + noise2(x * 0.07 + cx, z * 0.07) * 0.22 + noise2(x * 0.19, z * 0.19 + cz) * 0.09); if (q >= 1) continue; top = Math.max(top, s.h * (1 - sstep(s.k, 1, q)) * (1 + 0.16 * (1 - q)));
  }
  return top;
}

/** Mức phát sáng của dung nham, hay mặt băng của hồ, tại chỗ vừa hỏi `wildHeight`: 0 tới 1. */
export let mark = 0;
/** Độ cao mặt đất tại (x, z) trong miền `id`; ngoài biển là -28. */
export function wildHeight(id: Exclude<Theme, 'thien'>, x: number, z: number) {
  const L = REGION[id], F = FRONT[id], n = id.charCodeAt(0) * 3.7; mark = 0; const d = Math.hypot(x, z); if (d > L.R * 1.24) return -28;
  const q = (d / L.R) * (1 + noise2(x * 0.0042 + n, z * 0.0042) * 0.2 + noise2(x * 0.017, z * 0.017 + n) * 0.07), k = 1 - sstep(0.84, 1, q); if (k <= 0) return -28;
  const t = x * F.x + z * F.z, s = z * F.x - x * F.z; let h = 0;
  if (id === 'huyet') {
    const D = d + fbm2(x * 0.0085 + 3, z * 0.0085, 3) * 46, gate = t > 0 ? sstep(20, 62, Math.abs(s) + noise2(x * 0.03, z * 0.03) * 9) : 1;
    h = 32 + fbm2(x * 0.009 + n, z * 0.009, 4) * 26 + (ridged2(x * 0.021, z * 0.021, 4) - 0.35) * 22; h += spires(x, z, 74, 11, (r, cx, cz) => { const e = Math.hypot(cx, cz); return e < 330 || r() < 0.45 ? null : { r: 15 + r() * 15, h: 34 + r() * 74, k: 0.12 }; });
    const ring = Math.exp(-(((D - 262) / 52) ** 2)); h += ring * gate * (120 + ridged2(x * 0.0135 + 5, z * 0.0135, 5) * 170); // vành miệng núi lửa, phía trước hở ra làm cửa vào
    const pit = 1 - sstep(176, 222, D); h = mix(h, LAVA - 1, pit); mark = pit > 0.97 ? 1 : 0;
    // sông dung nham từ vành núi chảy ra biển
    for (const [a, bend] of [[0.9, 0.5], [2.5, -0.4], [4.2, 0.6], [5.5, -0.5]]) { const A = F.yaw + a + Math.sin(d * 0.011) * 0.1 * bend + noise2(d * 0.012, a * 9) * 0.12, u = x * Math.sin(A) + z * Math.cos(A), v = Math.abs(x * Math.cos(A) - z * Math.sin(A)); if (u < 285) continue; const w = 1 - sstep(5, 13, v), bed = 25 - (u - 285) * 0.07; if (w > 0) { h = mix(h, Math.min(h, bed), w); if (w > 0.72) mark = Math.max(mark, sstep(0.72, 0.95, w)); } }
    if (t > 40 && t < 430) { const w = 1 - sstep(8, 19, Math.abs(s) + noise2(x * 0.05, z * 0.05) * 2.5), y = mix(HOLD.h, 30, sstep(64, 290, t)); if (w > 0) { h = mix(h, y, w); mark *= 1 - sstep(0, 0.4, w); } }
  } else if (id === 'minh') {
    const c = Math.sin(t * 0.0125 + 0.6) * 74, W = 44 + Math.sin(t * 0.03 + 1) * 12 + noise2(x * 0.02, z * 0.02) * 12, v = 1 - sstep(W, W + 40, Math.abs(s - c)), back = sstep(-330, -290, t); // lòng cốc uốn khúc
    h = 40 + fbm2(x * 0.008 + n, z * 0.008, 3) * 30; h += spires(x, z, 66, 23, (r, cx, cz) => { const T = cx * F.x + cz * F.z, S = cz * F.x - cx * F.z, e = Math.abs(S - Math.sin(T * 0.0125 + 0.6) * 74); return e < 74 && T > -300 ? null : { r: 24 + r() * 17, h: 80 + r() * r() * 190 + (e < 150 ? 46 : 0), k: 0.36 }; }) + (ridged2(x * 0.03, z * 0.03, 3) - 0.5) * 12;
    const floor = 9.5 + fbm2(x * 0.02, z * 0.02, 3) * 6 - sstep(0.60, 0.75, 0.5 + fbm2(x * 0.013 + 9, z * 0.013, 2)) * 13; h = mix(h, floor, v * back); mark = clamp((4.5 - h) / 5, 0, 1);
  } else if (id === 'bang') {
    const px = t + 235, ps = s + 10, D = Math.hypot(px, ps) * (1 + noise2(x * 0.006, z * 0.006 + 4) * 0.22), rg = ridged2(x * 0.0062 + 2, z * 0.0062, 5); h = 46 + fbm2(x * 0.0065 + n, z * 0.0065, 4) * 40 + rg * 46;
    h += Math.pow(Math.max(0, 1 - D / 330), 1.35) * (330 + (rg - 0.45) * 260); const D2 = Math.hypot(t + 60, s - 270) * (1 + noise2(x * 0.008 + 7, z * 0.008) * 0.2); h += Math.pow(Math.max(0, 1 - D2 / 170), 1.25) * (165 + (rg - 0.45) * 120); const D3 = Math.hypot(t - 30, s + 285) * (1 + noise2(x * 0.008, z * 0.008 + 5) * 0.2); h += Math.pow(Math.max(0, 1 - D3 / 160), 1.2) * (190 + (rg - 0.45) * 120);
    h += (ridged2(x * 0.028, z * 0.028, 3) - 0.5) * (8 + h * 0.05);
  } else {
    const wx = x + fbm2(x * 0.006, z * 0.006, 2) * 60, wz = z + fbm2(x * 0.006 + 40, z * 0.006, 2) * 60, a = wx * 0.0165 + wz * 0.006, f = a - Math.floor(a), dune = f < 0.68 ? sstep(0, 0.68, f) : 1 - sstep(0.68, 1, f); // cồn cát: sườn đón gió thoải, sườn khuất gió dốc
    h = 13 + dune * (15 + noise2(x * 0.006, z * 0.006 + n) * 9) + fbm2(x * 0.004 + n, z * 0.004, 2) * 16;
    const mesa = spires(x, z, 178, 5, (r, cx, cz) => { const e = Math.hypot(cx, cz); return e < 185 || r() < 0.38 ? null : { r: 40 + r() * 38, h: 70 + r() * 105, k: 0.52 }; }); if (mesa > 0) { const st = mesa / 15, i = Math.floor(st); h += mix(mesa, (i + sstep(0.28, 0.72, st - i)) * 15, 0.75) + (ridged2(x * 0.045, z * 0.045, 3) - 0.5) * 5; } // núi đá phân tầng
  }
  for (const [i, y] of YARDS[id].entries()) { const p = lay(id, y.t, y.s), D = Math.hypot(x - p.x, z - p.z) + noise2(x * 0.06, z * 0.06) * 3, w = 1 - sstep(y.r, y.r + (id === 'huyet' && !i ? 15 : id === 'chien' && !i ? 60 : 24), D); if (w > 0) { h = mix(h, y.h + (id === 'chien' ? fbm2(x * 0.03, z * 0.03, 2) * 1.4 : id === 'huyet' && i ? fbm2(x * 0.04, z * 0.04, 2) : 0), w); if (id === 'bang' && i === 1) mark = sstep(0.82, 0.97, w); else if (id === 'huyet') mark *= 1 - sstep(0, 0.5, w); } }
  return -28 + (h + 28) * k;
}

/** Mặt đất của một miền bất kỳ, kể cả đảo treo; `y0`: chỉ tính đảo treo nằm dưới cao độ này. */
export function wildGround(id: Theme, x: number, z: number, y0 = 1e9) {
  if (id !== 'thien') return wildHeight(id, x, z); let h = -28; for (const f of HEAVEN) { const y = floatTop(f, x, z); if (y < y0) h = Math.max(h, y); } return h;
}

/** Biển vô tận: thế giới chia ô `CELL` mét, mỗi ô có thể có một đảo nhỏ, hình dáng tính từ số thứ tự ô nên lúc nào quay lại cũng gặp đúng đảo ấy. */
export const CELL = 1000;
export interface Isle { key: string; i: number; j: number; seed: number; /** Tâm, đã quy về trong khoảng nửa vòng thế giới. */ x: number; z: number; R: number; h: number; /** 0 đảo núi, 1 cụm cột đá, 2 đảo treo, 3 bãi thấp. */ kind: number }
const M = LOOP / CELL, mod = (a: number) => ((a % M) + M) % M;
export function isleAt(ci: number, cj: number): Isle | null {
  const i = mod(ci), j = mod(cj), r = rng(i * 48271 + j * 69621 + 77), x = wrap((i + 0.22 + r() * 0.56) * CELL), z = wrap((j + 0.22 + r() * 0.56) * CELL); if (r() < 0.16) return null;
  const u = r(), kind = u < 0.42 ? 0 : u < 0.62 ? 1 : u < 0.84 ? 2 : 3, R = kind === 2 ? 34 + r() * 44 : kind === 3 ? 60 + r() * 50 : 62 + r() * 78, h = kind === 2 ? 150 + r() * 420 : kind === 3 ? 12 + r() * 10 : kind === 1 ? 90 + r() * 130 : 80 + r() * 150;
  if (Math.hypot(x, z) < 1500 + R || REGIONS.some(q => Math.hypot(x - q.x, z - q.z) < q.R * 1.25 + R + 90)) return null; return { key: `${i},${j}`, i, j, seed: i * 91 + j * 1741, x, z, R, h, kind };
}
/** Độ cao trên đảo nhỏ, toạ độ tính từ tâm đảo. */
export function isleHeight(o: Isle, x: number, z: number) {
  const d = Math.hypot(x, z); if (d > o.R * 1.32) return -28; const n = (o.seed % 977) * 1.37, q = (d / o.R) * (1 + noise2(x * 0.022 + n, z * 0.022) * 0.3 + noise2(x * 0.07, z * 0.07 + n) * 0.1); if (q >= 1) return -28;
  if (o.kind === 1) { const y = spires(x + 500, z + 500, 46, o.seed, (r, cx, cz) => { const e = Math.hypot(cx - 500, cz - 500) / o.R; return e > 0.72 ? null : { r: 17 + r() * 13, h: o.h * (0.45 + r() * 0.75) * (1 - e * 0.55), k: 0.3 }; }), b = (1 - sstep(0.55, 1, q)) * 34; return -28 + b + y + (ridged2(x * 0.05 + n, z * 0.05, 3) - 0.5) * 7 * sstep(0, 20, y); }
  if (o.kind === 3) return -28 + (28 + o.h * 0.55 + fbm2(x * 0.02 + n, z * 0.02, 3) * o.h * 0.8) * (1 - sstep(0.62, 1, q));
  const ax = (o.seed % 7) / 7 * 6.28, off = Math.hypot(x - Math.cos(ax) * o.R * 0.22, z - Math.sin(ax) * o.R * 0.22) / (o.R * 0.62), rg = ridged2(x * 0.016 + n, z * 0.016, 4), pk = 1 - sstep(0.1, 1, off + (0.5 - rg) * 0.35); return -28 + (28 + 13 + fbm2(x * 0.025, z * 0.025 + n, 3) * 14 + pk * o.h * (0.72 + rg * 0.5) + (ridged2(x * 0.05, z * 0.05 + n, 3) - 0.5) * 7) * (1 - sstep(0.7, 1, q));
}
/** Đảo treo ngoài khơi, theo kiểu của `Float`. */
export const isleFloat = (o: Isle): Float => ({ x: 0, z: 0, R: o.R, top: o.h, deep: o.R * 1.55, flat: 0.3 });
export const isleTop = (o: Isle, x: number, z: number) => (o.kind === 2 ? floatTop(isleFloat(o), x, z) : isleHeight(o, x, z));

/** Đang ở miền nào, để đổi sắc trời và báo tên. */
export function wildAt(x: number, y: number, z: number): Region | null {
  for (const r of REGIONS) if (y < r.top + 160 && (r.id !== 'thien' || y > CLOUDS - 130) && Math.hypot(wrap(x - r.x), wrap(z - r.z)) < r.R * 1.06) return r; return null;
}
