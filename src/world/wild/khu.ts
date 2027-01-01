import { clamp, fbm2, mix, noise2, noise3, ridged2, rng, sstep } from '../../core/noise';

/** Số liệu riêng của ba miền mở thêm đầu năm 2027: Dao Trì Tiên Cảnh, Kiến Mộc Thần Vực, Hải Nhãn Long Cung. Chỉ có số và hàm thuần, luồng chính và luồng nền dùng chung. Toạ độ tính từ tâm miền, mét, bắc là -Z; `t`: ra phía trước (về hướng quần đảo cũ), `s`: sang bên. */
type Spire = (x: number, z: number, g: number, seed: number, f: (r: () => number, cx: number, cz: number) => { r: number; h: number; k: number } | null) => number;
/** Độ cao, và mức nước hay vỏ cây tại chỗ vừa hỏi (`mark` của `regions.ts`). */
type Spot = [h: number, mark: number];

/* ------------------------------ Dao Trì ------------------------------ */
/** Các bậc ao ngọc toả ra từ chân núi: mỗi bậc cao `step`, bậc trên cùng ở `top`; `t`: tâm vòng ao nằm lùi về phía núi chừng này. */
export const TRI = { top: 122, step: 8.7, t: -120, in: 74, out: 468 };
/** Cao độ sườn chưa chia bậc, và khoảng cách đã uốn lượn tới tâm vòng ao. */
export function triSlope(x: number, z: number, t: number, s: number) {
  const D = Math.hypot(t - TRI.t, s * 0.92) + noise2(x * 0.0105 + 3, z * 0.0105) * 36 + (Math.abs(noise2(x * 0.027, z * 0.027 + 8)) * 2 - 0.7) * 11 + (Math.abs(noise2(x * 0.071 + 5, z * 0.071)) * 2 - 0.7) * 3.2;
  return Math.pow(clamp(1 - (D - TRI.in) / (TRI.out - TRI.in), 0, 1), 1.22) * TRI.top;
}
/** Lối đá từ bến lên cung, uốn nhẹ: độ lệch ngang tại `t`. */
export const triPath = (t: number) => Math.sin(t * 0.013 + 0.5) * 30 * sstep(-90, 30, t) * sstep(470, 380, t);
/** Ngọn lớn sau lưng cung: lùi về sau, sang bên, bán kính, cao thêm. Hai ngọn đầu có thác đổ xuống hai vũng ở `pools`. */
export const CRAGS = [[-268, -96, 56, 168], [-264, 104, 54, 142], [-352, 6, 92, 262], [-330, -208, 70, 196], [-322, 214, 66, 176]] as const;
export const POOLS = [[-178, -92, 25, 121.4], [-176, 98, 24, 121.4]] as const;
export function triHeight(x: number, z: number, t: number, s: number, spires: Spire): Spot {
  const y = triSlope(x, z, t, s), u = y / TRI.step, i = Math.floor(u), f = u - i, E = 1.6, wall = 1 - clamp((Math.hypot(triSlope(x + E, z, t + E * frontX, s - E * frontZ) - y, triSlope(x, z + E, t + E * frontZ, s + E * frontX) - y) / E) * (5.2 / TRI.step), 0.16, 0.66), back = sstep(-150, -232, t + noise2(x * 0.0085, z * 0.0085) * 74 + noise2(x * 0.03, z * 0.03) * 16), side = sstep(296, 372, Math.abs(s) + noise2(x * 0.016, z * 0.016 + 4) * 30);
  const dry = clamp(sstep(0.20, 0.40, noise2(x * 0.0125 + 7, z * 0.0125)) + side + sstep(0.35, 0, u), 0, 1); // chỗ cạn mọc cỏ xen giữa các ao
  let h = (i + sstep(wall, 0.985, f)) * TRI.step + 0.5 + (1 - sstep(0.02, 0.10, f)) * 0.55, m = f < wall ? 0.5 + 0.5 * sstep(0.05, 0.05 + wall * 0.24, f) * sstep(wall, wall * 0.66, f) : 0.3; // ao phẳng, gờ cong giữ nước, rồi vách đổ xuống ao dưới; vách rộng chừng năm mét dù sườn thoải hay dốc, để khỏi răng cưa
  if (dry > 0) { h = mix(h, y + 1.4 + fbm2(x * 0.03, z * 0.03, 3) * 3.4, dry); m *= 1 - sstep(0.15, 0.5, dry); }
  const way = 1 - sstep(3.4, 8.5, Math.abs(s - triPath(t)) + noise2(x * 0.09, z * 0.09)); if (way > 0 && t > -150) { h = mix(h, y + 1.1, way); m *= 1 - sstep(0, 0.35, way); }
  if (back > 0 || side > 0) { // núi đá vôi dựng sau lưng cung và hai bên, kiểu Quế Lâm
    const hill = 108 + fbm2(x * 0.008 + 2, z * 0.008, 4) * 46 + (ridged2(x * 0.016, z * 0.016, 4) - 0.4) * 34; h = mix(h, mix(y + 14, hill, sstep(-170, -290, t)) * sstep(-500, -330, t), back); m *= 1 - sstep(0, 0.4, back);
    const peak = spires(x, z, 88, 41, (r, cx, cz) => { const T = cx * frontX + cz * frontZ, S = cz * frontX - cx * frontZ, far = T < -208, rim = Math.abs(S) > 330 && T < 230; return (!far && !rim) || r() < (far ? 0.16 : 0.5) ? null : { r: 27 + r() * 24, h: (far ? 96 : 52) + r() * r() * 190, k: 0.40 }; }); let big = 0; for (const [ct, cs, cr, ch] of CRAGS) { const q = (Math.hypot(t - ct, s - cs) / cr) * (1 + noise2(x * 0.05 + cr, z * 0.05) * 0.20 + noise2(x * 0.16, z * 0.16 + ch) * 0.08); if (q < 1) big = Math.max(big, ch * (1 - sstep(0.36, 1, q)) * (1 + 0.14 * (1 - q))); }
    h += Math.max(peak * Math.max(back, side), big) + (peak > 4 || big > 4 ? (ridged2(x * 0.045, z * 0.045, 3) - 0.5) * 9 : 0);
  }
  for (const [pt, ps, pr, ph] of POOLS) { const e = Math.hypot(t - pt, s - ps) + noise2(x * 0.07, z * 0.07) * 4; if (e < pr + 9) { const k = 1 - sstep(pr, pr + 9, e); h = mix(h, ph, k); m = Math.max(m * (1 - k), sstep(pr + 1, pr - 13, e) * 0.5 + 0.5 * step(pr, e)); } }
  return [h, m];
}
const step = (a: number, x: number) => (x < a ? 1 : 0);
/** Hướng mặt tiền của Dao Trì, `regions.ts` ghi vào: hàm rải núi cần đổi toạ độ từng ngọn. */
let frontX = 0, frontZ = -1; export const faceTri = (x: number, z: number) => { frontX = x; frontZ = z; };

/* ------------------------------ Kiến Mộc ------------------------------ */
/** Gốc cây thần ở giữa miền, thân chia ngọn ở cao độ `fork`. */
export const MOC = { base: 42, fork: 372, r: 24 };
export function mocHeight(x: number, z: number, d: number, spires: Spire): Spot {
  let h = 17 + fbm2(x * 0.0072 + 4, z * 0.0072, 4) * 34 + (ridged2(x * 0.013, z * 0.013, 3) - 0.42) * 20 + 27 * Math.exp(-((d / 128) ** 2)) + fbm2(x * 0.05, z * 0.05, 2) * 1.8;
  const crag = spires(x, z, 104, 57, (r, cx, cz) => { const e = Math.hypot(cx, cz); return e < 232 || r() < 0.52 ? null : { r: 24 + r() * 20, h: 34 + r() * 66, k: 0.38 }; }); h += crag + (crag > 3 ? (ridged2(x * 0.05, z * 0.05, 3) - 0.5) * 7 : 0);
  const brook = Math.abs(noise2(x * 0.0062 + 11, z * 0.0062)) * 60, w = 1 - sstep(2.5, 10, brook), wet = crag < 2 ? w * sstep(104, 140, d) * sstep(430, 396, d) * sstep(-0.12, 0.05, noise2(x * 0.0045 + 5, z * 0.0045)) : 0; if (wet > 0) h = mix(h, Math.min(h, mix(20, 5, sstep(120, 400, d))), wet); // suối cạn giữa rêu
  return [Math.max(h, 2.5), wet > 0.9 ? 0.5 : 0];
}
export type P3 = [number, number, number];
/** Một khúc thân, cành hay rễ: đường tâm, bán kính hai đầu; `flat`: mặt trên bè ra cho dễ đi. */
export interface Limb { at: P3[]; r0: number; r1: number; kind: 'than' | 'canh' | 'nhanh' | 're'; flat: number }
export interface Kien { limbs: Limb[]; /** Cụm lá: tâm, bề ngang, bề cao. */ tufts: [number, number, number, number, number][]; /** Dây rủ: điểm treo, dài, rộng. */ vines: [number, number, number, number, number][]; /** Sàn trên cành lớn: tâm mặt cành, hướng cành. */ decks: [number, number, number, number][]; /** Quả linh quang treo dưới cành. */ fruit: P3[] }
/** Bán kính thân tại cao độ `y` tính từ gốc, hướng `a`: chân bạnh ra thành những gờ rễ xoắn. */
export const trunkR = (y: number, a: number) => { const w = a + y * 0.0052, b = Math.exp(-Math.max(0, y) / 46), n = noise3(Math.cos(w) * 1.7, y * 0.011, Math.sin(w) * 1.7); return (MOC.r * mix(1, 0.74, sstep(40, 330, y)) + 39 * Math.exp(-Math.max(0, y) / 30)) * (1 + b * 0.30 * Math.cos(w * 9 + noise2(y * 0.02, 3) * 2) + 0.055 * Math.cos(w * 17 + n * 5) + n * 0.10); };
export const trunkAt = (y: number): P3 => [Math.sin(y * 0.0075) * 9, MOC.base + y, Math.sin(y * 0.0062 + 1.1) * 8 - 7];
let kien: Kien | null = null;
/** Cả cây thần, tính một lần: luồng nền dựng khối, luồng chính đặt lá và quả. `ground`: độ cao mặt đất, để rễ bò theo. */
export function kienMoc(ground: (x: number, z: number) => number): Kien {
  if (kien) return kien; const r = rng(7321), K: Kien = { limbs: [], tufts: [], vines: [], decks: [], fruit: [] }, tuft = (p: P3, s: number, up = 0.25) => K.tufts.push([p[0] + (r() - 0.5) * s * 0.5, p[1] + s * up + (r() - 0.5) * s * 0.25, p[2] + (r() - 0.5) * s * 0.5, s * (0.85 + r() * 0.35), s * (0.40 + r() * 0.16)]);
  const grow = (p0: P3, yaw: number, el: number, L: number, n: number, droop: number, lift: number, wob: number): P3[] => { const l: P3[] = [p0]; let [x, y, z] = p0, a = yaw, e = el; const w = r() * 9; for (let i = 1; i <= n; i++) { const t = i / n, st = L / n; a += noise2(i * 0.55 + w, 3) * wob; e += (-droop * (1 - t) + lift * t * t) * 0.5 + noise2(5, i * 0.6 + w) * wob * 0.5; x += Math.cos(a) * Math.cos(e) * st; z += Math.sin(a) * Math.cos(e) * st; y += Math.sin(e) * st; l.push([x, y, z]); } return l; };
  const along = (l: P3[], t: number): P3 => { const u = t * (l.length - 1), i = Math.min(l.length - 2, Math.floor(u)), f = u - i; return [0, 1, 2].map(k => mix(l[i][k], l[i + 1][k], f)) as P3; }, head = (l: P3[], t: number) => { const a = along(l, Math.max(0, t - 0.06)), b = along(l, Math.min(1, t + 0.06)); return Math.atan2(b[2] - a[2], b[0] - a[0]); };
  const dress = (l: P3[], L: number, r0: number, from: number, subs: number) => {
    for (let k = 0; k < subs; k++) { const t = mix(from, 0.94, (k + r() * 0.6) / subs), p = along(l, t), side = k % 2 ? 1 : -1, sl = L * mix(0.52, 0.26, t) * (0.8 + r() * 0.45), q = grow(p, head(l, t) + side * (0.62 + r() * 0.5), 0.10 + r() * 0.42, sl, 7, 0.05, 0.16, 0.24); K.limbs.push({ at: q, r0: r0 * mix(0.55, 0.30, t), r1: 0.5, kind: 'nhanh', flat: 1 }); for (const u of [0.42, 0.66, 0.86, 1]) tuft(along(q, u), mix(25, 19, u) * (0.85 + r() * 0.3)); if (r() < 0.75) { const v = along(q, 0.3 + r() * 0.5); K.vines.push([v[0], v[1], v[2], 20 + r() * 34, 7 + r() * 7]); } if (r() < 0.45) { const v = along(q, 0.5 + r() * 0.4); K.fruit.push([v[0], v[1] - 7 - r() * 5, v[2]]); } }
    for (const u of [0.55, 0.72, 0.88, 1]) tuft(along(l, u), 27 * (0.85 + r() * 0.3)); for (let i = 0; i < 2; i++) { const v = along(l, 0.25 + r() * 0.5); K.vines.push([v[0], v[1] - r0 * 0.5, v[2], 26 + r() * 40, 8 + r() * 8]); }
  };
  const trunk: P3[] = []; for (let i = 0; i <= 62; i++) trunk.push(trunkAt((i / 62) * (MOC.fork - MOC.base + 8) - 8)); K.limbs.push({ at: trunk, r0: MOC.r, r1: 12, kind: 'than', flat: 1 });
  for (let i = 0; i < 11; i++) { // cành lớn xoè quanh thân, cành thấp dài và bè, đi lại như trên đường
    const y = 118 + i * 20 + r() * 9, a = i * 2.399 + 0.6 + (r() - 0.5) * 0.4, L = mix(236, 150, i / 10) * (0.9 + r() * 0.2), c = trunkAt(y), R = trunkR(y, a) * 0.55, r0 = mix(9.6, 6.2, i / 10), l = grow([c[0] + Math.cos(a) * R, c[1], c[2] + Math.sin(a) * R], a, 0.34 + r() * 0.16, L, 16, 0.065, 0.10, 0.13); K.limbs.push({ at: l, r0, r1: 1.3, kind: 'canh', flat: i < 6 ? 0.72 : 0.9 }); dress(l, L, r0, 0.34, i < 6 ? 7 : 6);
    if (i === 0 || i === 2 || i === 4) { const p = along(l, 0.36), t = 0.36; K.decks.push([p[0], p[1] + mix(r0, 1.3, t) * 0.72, p[2], head(l, t)]); }
  }
  const top = trunkAt(MOC.fork - MOC.base); for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3 + r() * 0.5, L = 128 + r() * 46, l = grow([top[0], top[1] - 6, top[2]], a, i === 5 ? 1.35 : 0.72 + r() * 0.34, L, 12, 0.02, 0.05, 0.16); K.limbs.push({ at: l, r0: 9.5, r1: 1.0, kind: 'canh', flat: 1 }); dress(l, L, 8, 0.28, 7); }
  for (let i = 0; i < 13; i++) { // rễ trườn khỏi gốc, có chỗ vồng lên thành vòm đi chui qua được
    const a = i * 0.4833 + (r() - 0.5) * 0.2, L = 110 + r() * 130, l: P3[] = [], n = 20, hump = 9 + r() * 17, w = r() * 9, side = (r() - 0.5) * 0.9; for (let k = 0; k <= n; k++) { const t = k / n, d = 24 + t * L, b = a + side * t * t + noise2(t * 3 + w, 2) * 0.22, x = Math.cos(b) * d, z = Math.sin(b) * d - 7 * (1 - t), g = ground(x, z), lift = mix(26, 0, sstep(0, 0.24, t)) + hump * Math.max(0, Math.sin(t * 9.4 + w)) * (1 - t) * sstep(0.1, 0.3, t); l.push([x, g + lift + mix(2, -4.5, sstep(0.55, 1, t)), z]); } K.limbs.push({ at: l, r0: 8.6 + r() * 3.4, r1: 1.5, kind: 're', flat: 0.85 });
  }
  return (kien = K);
}
/** Nắng lọt qua tán: 1 là trống trải, nhỏ dần khi nằm dưới vòm lá. `sx`, `sz`: bóng đổ dời đi bao nhiêu mét trên mỗi mét cao. */
export const mocShade = (x: number, y: number, z: number, sx: number, sz: number) => { const up = Math.max(0, 330 - y), px = x + sx * up, pz = z + sz * up, d = Math.hypot(px, pz) / 236; if (d > 1.15) return 1; const hole = sstep(0.02, 0.34, noise2(px * 0.022, pz * 0.022) + noise2(px * 0.06, pz * 0.06) * 0.5); return mix(mix(0.16, 1, hole), 1, sstep(0.72, 1.12, d)); };

/* ------------------------------ Hải Nhãn ------------------------------ */
/** Miệng hố giữa biển: bán kính ở mặt nước, chân thác, cao độ đáy và hào nước quanh chân thác. */
export const EYE = { r: 204, foot: 189, floor: -84, moat: -89, in: 172 };
/** Màn nước ở cao độ `y` cách tâm hố bao xa. */
export const curtain = (y: number) => mix(EYE.r, EYE.foot, 1 - Math.pow(1 - clamp(-y / 89, 0, 1), 0.55) * 0.999);
export function haiHeight(x: number, z: number, d: number, spires: Spire): Spot {
  const a = Math.atan2(z, x), rough = fbm2(Math.cos(a) * 9, Math.sin(a) * 9, 3);
  if (d < 207.5) { // vách hố sau màn nước, rồi đáy biển phô ra
    const foot = 196 + rough * 2.2; if (d > foot) { const k = (207.5 - d) / (207.5 - foot); return [mix(-1.7, EYE.moat, Math.pow(k, 0.8)), 0]; }
    const inner = EYE.in - 6 + noise2(x * 0.03, z * 0.03) * 11, k = 1 - sstep(inner - 9, inner + 3, d); return [mix(EYE.moat, EYE.floor + fbm2(x * 0.017, z * 0.017, 3) * 9 + 9 * Math.exp(-((d / 96) ** 2)), k), k < 0.12 ? 1 : 0];
  }
  let h = -4.2 + fbm2(x * 0.0115 + 6, z * 0.0115, 3) * 13 + (ridged2(x * 0.03, z * 0.03, 3) - 0.5) * 3.4; const stack = spires(x, z, 62, 73, (r, cx, cz) => { const e = Math.hypot(cx, cz); return e < 262 || e > 410 || r() < 0.46 ? null : { r: 9 + r() * 15, h: 18 + r() * r() * 62, k: 0.42 }; }); h += stack + (stack > 2 ? (ridged2(x * 0.06, z * 0.06, 3) - 0.5) * 6 : 0);
  return [mix(-1.7, Math.min(h, h > 0 && stack < 1 ? 2.6 + h * 0.2 : h), sstep(209, 246, d)), 0];
}
