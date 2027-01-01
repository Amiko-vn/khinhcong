import { clamp, fbm2, mix, noise2, ridged2, sstep } from '../../core/noise';
import { LANDS, landHeight, oldWood, thuShore } from '../lands';
import type { Isle } from './isles';

/** Phần nới rộng của Vạn Thú Lâm, liền bờ phía đông bắc rừng cũ: bảy khu quanh một cái hồ, một con sông chảy ra biển. Dựng ở luồng nền như đảo lẻ. Toạ độ trong tệp này tính từ tâm khu đất; bắc là -Z. */
export const LAM: Isle = { key: 'lam', i: 0, j: 0, seed: 4242, x: 960, z: -880, R: 380, h: 118, kind: 0, look: 'lam', name: 'Vạn Thú Lâm', a: Math.atan2(480, -260) };
export type Zone = 'co' | 'nguyen' | 'truc' | 'dao' | 'phong' | 'tung' | 'trach' | 'ho';
/** Từng khu: tên, câu hiện dưới tên khi vừa tới, tâm, tầm rộng. */
export const ZONES: Record<Zone, { name: string; say: string; x: number; z: number; s: number }> = {
  co: { name: 'Cổ Mộc Lâm', say: 'Long não ngàn năm che kín trời', x: -165, z: 255, s: 1.05 },
  nguyen: { name: 'Linh Thú Nguyên', say: 'Đồng cỏ ven sông, linh thú từng đàn thong thả', x: 120, z: 205, s: 1.15 },
  truc: { name: 'Trúc Hải', say: 'Biển trúc mênh mang, bóng vượn trắng thoắt ẩn thoắt hiện', x: 275, z: 0, s: 1.0 },
  dao: { name: 'Linh Hồ Cốc', say: 'Thung lũng hoa đào, nơi hồ ly tu luyện', x: 205, z: -225, s: 0.9 },
  phong: { name: 'Xích Diệp Lĩnh', say: 'Núi đỏ lá phong, tiếng hổ gầm vang vách đá', x: 5, z: -270, s: 0.95 },
  tung: { name: 'Khiếu Nguyệt Lĩnh', say: 'Rừng tùng trên vách, đêm nào cũng có tiếng sói tru', x: -210, z: -205, s: 1.0 },
  trach: { name: 'Hắc Thuỷ Trạch', say: 'Đầm lầy khí độc, mãng xà nằm dưới nước đen', x: -275, z: 10, s: 0.9 },
  ho: { name: 'Vạn Thú Hồ', say: 'Muông thú bốn phía cùng về đây uống nước', x: 5, z: -15, s: 0.72 },
};
const KEYS = Object.keys(ZONES) as Zone[];
/** Lòng hồ, và khúc sông từ hồ ra biển: điểm và nửa bề rộng. */
export const LAKE = { x: 5, z: -15, r: 78 };
const RIVER: [number, number, number][] = [[46, 34, 15], [70, 92, 10], [128, 130, 9], [142, 196, 10], [188, 244, 11], [204, 318, 15], [246, 420, 30]];
/** Cầu đá bắc qua sông. */
export const BRIDGE = { x: 99, z: 111, a: -0.98 };
/** Cách bờ sông bao xa (âm là giữa dòng). */
export function river(x: number, z: number) { const X = x + noise2(z * 0.03, 4) * 7, Z = z + noise2(x * 0.03, 9) * 7; let b = 1e9; for (let i = 1; i < RIVER.length; i++) { const [ax, az, aw] = RIVER[i - 1], [bx, bz, bw] = RIVER[i], dx = bx - ax, dz = bz - az, t = clamp(((X - ax) * dx + (Z - az) * dz) / (dx * dx + dz * dz), 0, 1); b = Math.min(b, Math.hypot(X - ax - dx * t, Z - az - dz * t) - mix(aw, bw, t)); } return b; }
/** Trảng của yêu thú: chỗ bằng để đánh nhau, chừa cây. */
export const CLEARS: [number, number, number, number][] = [
  [-205, -150, 27, 50], [-120, -262, 22, 58], [-18, -208, 24, 56], [62, -300, 25, 74], [190, -190, 23, 22], [255, -262, 21, 24], [262, 52, 25, 30], [318, -52, 22, 32], [210, -62, 22, 26], [-262, 62, 26, 5], [-300, -62, 24, 5], [62, 268, 30, 15], [212, 172, 27, 14], [-58, 74, 20, 10], [-120, 190, 24, 40], [-40, 318, 24, 38],
];
/** Chỗ dựng cổng vào từ rừng cũ; đất quanh cổng san bằng để hai chân cột cùng chạm đất. */
export const GATE: [number, number] = [-206, 262];
const FLAT: typeof CLEARS = [...CLEARS, [GATE[0], GATE[1], 15, 44]];
/** Mỗi khu nặng bao nhiêu phần tại một chỗ, cộng lại là 1; ranh giới lượn theo nhiễu. */
const W = new Float32Array(KEYS.length);
export function zones(x: number, z: number) { const X = x + fbm2(x * 0.011 + 3, z * 0.011, 2) * 62, Z = z + fbm2(x * 0.011, z * 0.011 + 7, 2) * 62; let t = 0; KEYS.forEach((k, i) => { const q = ZONES[k], d = ((X - q.x) ** 2 + (Z - q.z) ** 2) / (q.s * q.s); t += W[i] = Math.exp(-d / 5200); }); if (t < 1e-9) { let b = 0, m = 1e9; KEYS.forEach((k, i) => { const d = Math.hypot(X - ZONES[k].x, Z - ZONES[k].z); if (d < m) { m = d; b = i; } W[i] = 0; }); W[b] = t = 1; } for (let i = 0; i < W.length; i++) W[i] /= t; return W; }
export const zoneAt = (x: number, z: number): Zone => { const w = zones(x, z); let b = 0; for (let i = 1; i < w.length; i++) if (w[i] > w[b]) b = i; return KEYS[b]; };
export const weight = (k: Zone) => W[KEYS.indexOf(k)];

/** Độ cao; ngoài biển là -28. */
export function lamHeight(x: number, z: number): number {
  const wx = x + LAM.x, wz = z + LAM.z, R = LAM.R, d = Math.hypot(x, z); if (d > R * 1.3) return -28;
  const edge = 1 + noise2(x * 0.011 + 5, z * 0.011) * 0.20 + noise2(x * 0.034, z * 0.034 + 5) * 0.07, q = Math.min((d / R) * edge, (Math.hypot(x + 168, z - 300) / 150) * (1 + noise2(x * 0.02, z * 0.02) * 0.12)); if (q >= 1) return -28;
  const w = zones(x, z), f = (k: number, oct = 3) => fbm2(wx * k + 21, wz * k, oct), rg = (k: number, oct = 4) => ridged2(wx * k + 9, wz * k, oct); let h = 0;
  for (let i = 0; i < KEYS.length; i++) {
    const v = w[i]; if (v < 0.004) continue; switch (KEYS[i]) {
      case 'co': h += v * (oldWood(wx, wz) - 0.8); break;
      case 'nguyen': h += v * (14 + f(0.011) * 9); break;
      case 'truc': h += v * (27 + f(0.013) * 30); break;
      case 'dao': h += v * (21 + f(0.014) * 15); break;
      case 'phong': { const m = 46 + Math.max(0, rg(0.0068) - 0.30) * 150, s = 11, u = m / s, n = Math.floor(u); h += v * mix(m, (n + sstep(0.5, 0.92, u - n)) * s, 0.8); break; }
      case 'tung': h += v * (44 + Math.max(0, rg(0.0076) - 0.32) * 128 + (rg(0.03, 3) - 0.5) * 9); break;
      case 'trach': h += v * (4.6 + f(0.02) * 6 - sstep(0.52, 0.66, 0.5 + f(0.024, 2)) * 11); break;
      case 'ho': h += v * (12 + f(0.02) * 5); break;
    }
  }
  h += f(0.045, 2) * 2.2;
  for (const [cx, cz, r, y] of FLAT) { const e = Math.hypot(x - cx, z - cz); if (e > r + 24) continue; const k = 1 - sstep(r, r + 20, e + noise2(x * 0.08, z * 0.08) * 5); if (k > 0) h = mix(h, y + f(0.03, 2) * 1.2, k); }
  const l = Math.hypot(x - LAKE.x, z - LAKE.z) + noise2(x * 0.024, z * 0.024 + 3) * 15 - LAKE.r, bank = (e: number, w0: number) => (e < 0 ? Math.max(-7, -0.6 + e * 0.34) : 0.25 + e * w0 + e * e * 0.0016); // bờ thoải, lên xa dần thì hết cản
  if (l < 130) h = Math.min(h, bank(l, 0.11)); const v = river(x, z); if (v < 110) h = Math.min(h, bank(v, 0.16)); { const m = Math.hypot(x - 22, z + 32); if (m < 24) h = Math.max(h, 3.4 * (1 - sstep(8, 21, m + noise2(x * 0.1, z * 0.1) * 3)) - 2); }
  // giáp rừng cũ: nằm ngay dưới mặt đất cũ, chỉ nối tiếp từ chỗ vách cũ sụp xuống biển
  const k = thuShore(wx, wz); if (k > 0.9) h = mix(h, Math.min(h, landHeight(wx, wz) - 0.8), sstep(0.9, 0.985, k));
  return -28 + (h + 28) * (1 - sstep(weightOf(w, 'trach') > 0.4 || weightOf(w, 'nguyen') > 0.4 ? 0.90 : 0.88, 1, q));
}
const weightOf = (w: Float32Array, k: Zone) => w[KEYS.indexOf(k)];
/** Mặt đất nới thêm có phủ lên điểm này của bản đồ cũ không: cây cũ mọc ở vách ven biển mà bị vùi thì bỏ. */
export const swallowed = (x: number, y: number, z: number) => Math.abs(x - LAM.x) < 500 && Math.abs(z - LAM.z) < 500 && Math.hypot(x - LANDS.thu.x, z - LANDS.thu.z) < LANDS.thu.R * 1.3 && lamHeight(x - LAM.x, z - LAM.z) > y + 0.4;
