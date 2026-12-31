import * as THREE from 'three';
import { clamp, damp, mix, sstep } from '../core/noise';
import { twist, wrap } from './limb';

/** Năm thế chưởng, sáu pháp thuật (6 tới 11) và tám bí thuật (12 tới 19). Mỗi thế là vài mốc tư thế nối nhau bằng một đường cong trơn: tay vòng qua mốc chứ không dừng ở từng mốc; hông xoay trước, vai theo, tay đi sau cùng. */
const V = THREE.Vector3;
export type PalmKind = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19;
/** Pháp thuật theo thứ tự phím 1 tới 6. */
export const SPELLS: PalmKind[] = [6, 7, 8, 9, 10, 11];
/** Bí thuật: phím riêng, và từ cảnh giới nào thì dùng được. Phần đánh ở `src/play/rites.ts`. */
export const RITES: { k: PalmKind; key: string; rank: number }[] = [{ k: 12, key: 'KeyX', rank: 1 }, { k: 13, key: 'Digit7', rank: 0 }, { k: 14, key: 'Digit8', rank: 2 }, { k: 15, key: 'Digit9', rank: 3 }, { k: 16, key: 'Digit0', rank: 6 }, { k: 17, key: 'Minus', rank: 7 }, { k: 18, key: 'Equal', rank: 8 }, { k: 19, key: 'Backquote', rank: 9 }];
/** `palm10`, `hit3` là thế thứ mấy; sự kiện khác thì 0. */
export const kindOf = (e: string) => +(/^(?:palm|hit)(\d+)$/.exec(e)?.[1] ?? 0) as PalmKind | 0;
/** `hit`: lúc đòn đánh ra; `dur`: hết thế; `next`: từ lúc nào thì nối được thế khác; `slow`: vừa ra chiêu vừa đi thì còn bao nhiêu phần tốc độ; `cool`: hồi chiêu mấy giây. */
export const PALMS: Record<PalmKind, { name: string; hit: number; dur: number; next: number; qi: number; slow: number; cool?: number }> = {
  1: { name: 'Thôi Vân', hit: 0.19, dur: 0.58, next: 0.28, qi: 2, slow: 0.55 },
  2: { name: 'Phất Liễu', hit: 0.19, dur: 0.62, next: 0.30, qi: 2, slow: 0.55 },
  3: { name: 'Song Hạc Chưởng', hit: 0.37, dur: 0.96, next: 0.66, qi: 5, slow: 0.52 },
  4: { name: 'Hồi Phong Chưởng', hit: 0.24, dur: 0.86, next: 0.6, qi: 10, slow: 0.58 },
  5: { name: 'Phá Vân Chưởng', hit: 0.74, dur: 1.45, next: 1.2, qi: 22, slow: 0.58 },
  6: { name: 'Vạn Kiếm Quyết', hit: 0.56, dur: 1.15, next: 0.95, qi: 24, slow: 0.6, cool: 7 },
  7: { name: 'Cửu Thiên Lôi Quyết', hit: 0.70, dur: 1.35, next: 1.1, qi: 32, slow: 0.5, cool: 13 },
  8: { name: 'Kình Thiên Chưởng', hit: 0.98, dur: 1.75, next: 1.45, qi: 42, slow: 0.45, cool: 22 },
  9: { name: 'Thần Long Hàng Thế', hit: 0.92, dur: 1.65, next: 1.35, qi: 46, slow: 0.45, cool: 26 },
  10: { name: 'Pháp Tướng Thiên Địa', hit: 1.46, dur: 2.45, next: 2.1, qi: 60, slow: 0.3, cool: 42 },
  11: { name: 'Hư Không Thôn Thiên', hit: 1.18, dur: 2.05, next: 1.7, qi: 70, slow: 0.35, cool: 55 },
  12: { name: 'Pháp Tướng Hộ Trận', hit: 0.88, dur: 1.55, next: 1.25, qi: 45, slow: 0.4, cool: 48 },
  13: { name: 'Băng Phách Liên Hoa', hit: 0.60, dur: 1.25, next: 1.0, qi: 26, slow: 0.5, cool: 15 },
  14: { name: 'Hoả Phượng Liệu Nguyên', hit: 0.78, dur: 1.45, next: 1.15, qi: 38, slow: 0.45, cool: 20 },
  15: { name: 'Thất Tinh Trụy', hit: 0.86, dur: 1.55, next: 1.25, qi: 44, slow: 0.45, cool: 25 },
  16: { name: 'Phiên Thiên Ấn', hit: 1.02, dur: 1.80, next: 1.5, qi: 54, slow: 0.4, cool: 34 },
  17: { name: 'Đại Nhật Lăng Thiên', hit: 1.34, dur: 2.25, next: 1.9, qi: 62, slow: 0.35, cool: 44 },
  18: { name: 'Vạn Kiếp Lôi Trì', hit: 0.90, dur: 1.65, next: 1.35, qi: 66, slow: 0.4, cool: 46 },
  19: { name: 'Vạn Cổ Trường Hà', hit: 1.12, dur: 1.95, next: 1.6, qi: 78, slow: 0.35, cool: 70 },
};

type N3 = [number, number, number];
/** p: vị trí cổ tay tính từ giữa hai vai; f: hướng ngón; n: hướng lòng bàn tay; k: khuỷu chĩa về phía nào. x dương là bên trái người. */
interface Hand { p: N3; f: N3; n: N3; k: N3 }
/** `t`: lúc tới mốc; `stop`: tay đẩy hết tầm, dừng ở đó. */
interface Mark { t: number; L: Hand; R: Hand; turn: number; lean: number; sink: number; step: number; stop: boolean }
const H = (p: N3, f: N3, n: N3, k: N3): Hand => ({ p, f, n, k });
const push = (s: number, x: number, y: number, z = 0.53) => H([s * x, y, z], [-s * 0.22, 0.95, 0.1], [0, 0.05, 1], [s * 0.62, -0.80, 0]);
const waist = (s: number, z = -0.02) => H([s * 0.24, -0.31, z], [-s * 0.15, 0, 1], [-s * 0.35, 1, 0.1], [s * 0.28, -0.52, -0.85]);
const guard = (s: number) => H([s * 0.09, -0.10, 0.33], [-s * 0.45, 0.85, 0.25], [-s * 0.7, 0, 0.7], [s * 0.45, -0.90, 0]);
const M = (t: number, L: Hand, R: Hand, turn: number, lean: number, sink: number, step: number, stop = false): Mark => ({ t, L, R, turn, lean, sink, step, stop });
/** Hai tay ôm cầu khí mà vần: `a` từ âm sang dương là tay trái từ trên vòng qua bên trái xuống dưới, tay phải ngược lại, nên hai tay không bắt chéo. */
const ball = (a: number, z: number): [Hand, Hand] => {
  const c = Math.cos(a), s = Math.sin(a);
  return [H([0.15 * c, -0.24 - 0.13 * s, z + 0.05 * s], [-0.8 * s - 0.2, 0.1, 0.6], [-c, s, 0], [0.75 - 0.2 * s, -0.5 - 0.25 * s, -0.3]), H([-0.15 * c, -0.24 + 0.13 * s, z - 0.05 * s], [0.8 * s + 0.2, 0.1, 0.6], [c, -s, 0], [-0.75 - 0.2 * s, -0.5 + 0.25 * s, -0.3])];
};
const pray = (s: number, up = 0) => H([s * 0.048, -0.13 + up, 0.275], [-s * 0.05, 1, 0.12], [-s, 0, 0], [s * 0.75, -0.65, 0]);
const wide = (s: number, y: number, z: number) => H([s * 0.44, y, z], [s * 0.5, 0.8, 0.2], [s * 0.3, 0, 1], [s * 0.35, -0.80, -0.50]);
const MARKS: Record<PalmKind, Mark[]> = {
  1: [M(0, waist(1, -0.04), guard(-1), 0.34, 0.02, 0.08, 0.4), M(0.07, waist(1, -0.08), guard(-1), 0.42, 0.02, 0.11, 0.5), M(0.205, push(1, 0.02, 0.0), waist(-1), -0.50, 0.12, 0.17, 1, true), M(0.46, push(1, 0.03, -0.01, 0.50), waist(-1), -0.42, 0.10, 0.15, 1)],
  2: [M(0, guard(1), H([-0.28, -0.35, -0.04], [0, -0.2, 1], [0.35, 1, 0], [-0.28, -0.52, -0.85]), -0.38, 0.09, 0.17, 0.8), M(0.07, guard(1), H([-0.30, -0.36, -0.08], [0, -0.2, 1], [0.35, 1, 0], [-0.28, -0.52, -0.85]), -0.45, 0.08, 0.18, 0.75), M(0.205, waist(1), push(-1, 0.0, 0.10), 0.52, 0.03, 0.12, 0.55, true), M(0.48, waist(1), push(-1, 0.02, 0.07, 0.50), 0.44, 0.02, 0.12, 0.55)],
  3: [M(0, wide(1, 0.08, 0.20), wide(-1, 0.08, 0.20), 0, -0.05, 0.05, 0.35), M(0.10, wide(1, 0.14, 0.16), wide(-1, 0.14, 0.16), 0, -0.10, 0.03, 0.35), M(0.24, waist(1, 0.05), waist(-1, 0.05), 0, 0.0, 0.17, 0.6), M(0.385, push(1, 0.11, 0, 0.53), push(-1, 0.11, 0, 0.53), 0, 0.17, 0.20, 1, true), M(0.74, push(1, 0.12, -0.01, 0.50), push(-1, 0.12, -0.01, 0.50), 0, 0.13, 0.18, 1)],
  4: [M(0, H([-0.08, -0.12, 0.31], [-0.9, 0.2, 0.3], [0, -1, 0.2], [0.90, -0.35, 0]), H([0.07, -0.25, 0.31], [0.9, 0, 0.3], [0, 1, 0], [-0.55, -0.75, -0.30]), 0.24, 0.10, 0.16, 0), M(0.08, H([-0.10, -0.12, 0.30], [-0.9, 0.2, 0.3], [0, -1, 0.2], [0.90, -0.35, 0]), H([0.08, -0.26, 0.30], [0.9, 0, 0.3], [0, 1, 0], [-0.55, -0.75, -0.30]), 0.3, 0.10, 0.18, 0), M(0.17, H([0.27, -0.05, 0.37], [-0.2, 0.55, 0.8], [0.45, -0.45, 0.75], [0.70, -0.55, -0.30]), H([-0.29, -0.17, 0.27], [-0.5, 0.35, 0.8], [0.35, -0.35, 0.85], [-0.60, -0.65, -0.45]), 0.12, 0.05, 0.16, 0), M(0.27, H([0.56, 0.04, 0.12], [0.45, 0.85, 0.1], [0.95, 0, 0.3], [0.10, -0.60, -0.80]), H([-0.54, -0.08, 0.02], [-0.45, 0.8, 0], [-0.95, 0, 0], [-0.10, -0.60, -0.80]), -0.1, 0, 0.12, 0), M(0.62, H([0.50, -0.02, 0.18], [0.45, 0.85, 0.2], [0.9, 0, 0.4], [0.10, -0.60, -0.80]), H([-0.50, -0.06, 0.12], [-0.45, 0.85, 0.2], [-0.9, 0, 0.4], [-0.10, -0.60, -0.80]), 0, 0, 0.08, 0)],
  5: [...[0, 1, 2, 3, 4, 5].map(i => M(i * 0.1, ...ball(-1.25 * Math.cos(i * 1.047), 0.30 - i * 0.012), Math.sin(i * 1.047) * 0.16, 0, 0.10 + i * 0.016, 0.2)), M(0.61, waist(1, 0.03), waist(-1, 0.03), 0, -0.08, 0.22, 0.5), M(0.755, push(1, 0.08, 0.02, 0.54), push(-1, 0.08, 0.02, 0.54), 0, 0.24, 0.22, 1, true), M(1.2, push(1, 0.09, 0, 0.51), push(-1, 0.09, 0, 0.51), 0, 0.18, 0.20, 1)],
  // bắt kiếm quyết trước mặt, vung lên quá đầu rồi chỉ thẳng ra trước
  6: [M(0, waist(1, 0.02), H([-0.10, -0.12, 0.30], [0.1, 0.95, 0.2], [0.9, 0, 0.3], [-0.55, -0.80, 0]), 0.05, 0, 0.06, 0.3), M(0.16, waist(1, 0.02), H([-0.04, 0.02, 0.33], [0, 1, 0.08], [1, 0, 0.1], [-0.60, -0.80, 0]), 0.10, -0.02, 0.10, 0.4), M(0.34, waist(1, 0.0), H([-0.05, 0.04, 0.32], [0, 1, 0.05], [1, 0, 0.1], [-0.62, -0.78, 0]), 0.14, -0.05, 0.12, 0.45), M(0.45, waist(1, -0.04), H([-0.19, 0.33, 0.20], [0, 1, 0.1], [0.7, 0, 0.7], [-0.85, -0.45, 0]), -0.20, -0.08, 0.08, 0.6), M(0.57, waist(1, -0.05), H([-0.03, 0.08, 0.53], [0, 0.18, 1], [0.35, -0.9, 0.2], [-0.62, -0.78, 0]), 0.46, 0.14, 0.18, 1, true), M(0.92, waist(1, -0.03), H([-0.04, 0.07, 0.50], [0, 0.2, 1], [0.35, -0.9, 0.2], [-0.62, -0.78, 0]), 0.40, 0.11, 0.16, 1)],
  // giơ tay dẫn sét từ trời, rồi vung xuống
  7: [M(0, guard(1), H([-0.20, -0.10, 0.28], [0, 0.9, 0.3], [0.3, 0, 0.9], [-0.70, -0.70, 0]), 0, 0, 0.05, 0.3), M(0.26, guard(1), H([-0.17, 0.42, 0.13], [0, 1, 0.05], [0.2, 0, 1], [-0.90, -0.20, -0.2]), -0.12, -0.12, 0.02, 0.35), M(0.56, guard(1), H([-0.16, 0.44, 0.10], [0, 1, 0.0], [0.2, 0, 1], [-0.90, -0.20, -0.2]), -0.16, -0.15, 0.02, 0.4), M(0.71, waist(1, 0.0), H([-0.08, -0.12, 0.50], [0, 0.55, 0.8], [0, -0.75, 0.6], [-0.70, -0.65, 0]), 0.34, 0.24, 0.24, 1, true), M(1.1, waist(1, 0.0), H([-0.09, -0.13, 0.47], [0, 0.55, 0.8], [0, -0.75, 0.6], [-0.70, -0.65, 0]), 0.30, 0.20, 0.22, 1)],
  // hai tay nâng trời, dừng một nhịp, rồi ấn cả xuống
  8: [M(0, waist(1, 0.12), waist(-1, 0.12), 0, 0.04, 0.12, 0.3), M(0.22, H([0.22, -0.22, 0.30], [-0.5, 0.2, 0.8], [0, 1, 0.1], [0.6, -0.7, 0]), H([-0.22, -0.22, 0.30], [0.5, 0.2, 0.8], [0, 1, 0.1], [-0.6, -0.7, 0]), 0, 0.02, 0.17, 0.35), M(0.52, H([0.25, 0.38, 0.14], [0.2, 0.5, -0.8], [0, 1, 0.3], [0.95, -0.1, 0]), H([-0.25, 0.38, 0.14], [-0.2, 0.5, -0.8], [0, 1, 0.3], [-0.95, -0.1, 0]), 0, -0.14, 0.01, 0.4), M(0.80, H([0.26, 0.40, 0.12], [0.2, 0.5, -0.8], [0, 1, 0.3], [0.95, -0.1, 0]), H([-0.26, 0.40, 0.12], [-0.2, 0.5, -0.8], [0, 1, 0.3], [-0.95, -0.1, 0]), 0, -0.17, 0.0, 0.4), M(0.99, H([0.17, -0.22, 0.44], [-0.2, 0.4, 0.9], [0, -0.95, 0.3], [0.75, -0.55, 0]), H([-0.17, -0.22, 0.44], [0.2, 0.4, 0.9], [0, -0.95, 0.3], [-0.75, -0.55, 0]), 0, 0.27, 0.27, 1, true), M(1.45, H([0.17, -0.23, 0.42], [-0.2, 0.4, 0.9], [0, -0.95, 0.3], [0.75, -0.55, 0]), H([-0.17, -0.23, 0.42], [0.2, 0.4, 0.9], [0, -0.95, 0.3], [-0.75, -0.55, 0]), 0, 0.22, 0.24, 1)],
  // vần hai tay thành vòng trước bụng, giơ vuốt lên, rồi đẩy cả hai tay cho rồng lao đi
  9: [...[0, 1, 2, 3].map(i => M(i * 0.11, ...ball(-1.25 * Math.cos(i * 1.047), 0.30 - i * 0.01), Math.sin(i * 1.047) * 0.22, 0, 0.12 + i * 0.02, 0.3)), M(0.56, H([0.30, 0.16, 0.10], [0.3, 0.9, 0.2], [0, 0, 1], [0.8, -0.6, -0.2]), H([-0.26, 0.34, 0.12], [-0.2, 0.95, 0.1], [0, 0, 1], [-0.9, -0.4, -0.2]), -0.22, -0.13, 0.05, 0.4), M(0.76, H([0.28, 0.04, 0.04], [0.2, 0.9, 0.3], [0, 0.1, 1], [0.7, -0.65, -0.4]), H([-0.24, 0.22, 0.04], [-0.2, 0.9, 0.3], [0, 0.1, 1], [-0.85, -0.5, -0.4]), -0.28, -0.14, 0.12, 0.5), M(0.93, push(1, 0.10, -0.12, 0.50), push(-1, 0.06, 0.14, 0.53), 0.24, 0.24, 0.24, 1, true), M(1.38, push(1, 0.11, -0.13, 0.48), push(-1, 0.07, 0.12, 0.50), 0.20, 0.19, 0.21, 1)],
  // vần khí giữa hai tay, úp hai mu bàn tay vào nhau rồi xé toạc không gian sang hai bên, tay phải đẩy ra trước mà nắm lại
  11: [...[0, 1, 2, 3].map(i => M(i * 0.11, ...ball(-1.25 * Math.cos(i * 1.047), 0.30 - i * 0.01), Math.sin(i * 1.047) * 0.2, 0, 0.10 + i * 0.015, 0.25)), M(0.56, H([0.05, 0.02, 0.36], [0, 0.75, 0.65], [1, 0, 0.1], [0.85, -0.5, 0]), H([-0.05, 0.02, 0.36], [0, 0.75, 0.65], [-1, 0, 0.1], [-0.85, -0.5, 0]), 0, 0.05, 0.12, 0.4), M(0.90, H([0.50, 0.10, 0.20], [0.35, 0.85, 0.35], [0.95, 0, 0.3], [0.4, -0.8, -0.35]), H([-0.50, 0.10, 0.20], [-0.35, 0.85, 0.35], [-0.95, 0, 0.3], [-0.4, -0.8, -0.35]), 0, -0.14, 0.06, 0.5), M(1.19, waist(1, 0.0), push(-1, 0.10, 0.02, 0.54), 0.42, 0.18, 0.22, 1, true), M(1.72, waist(1, 0.0), push(-1, 0.11, 0.0, 0.50), 0.36, 0.14, 0.20, 1)],
  // chắp tay trước ngực, dang rộng hai tay ra như ôm trời đất, vòng lên quá đầu, rồi ấn cả xuống
  10: [M(0, H([0.05, -0.14, 0.27], [-0.05, 1, 0.12], [-1, 0, 0], [0.75, -0.65, 0]), H([-0.05, -0.14, 0.27], [0.05, 1, 0.12], [1, 0, 0], [-0.75, -0.65, 0]), 0, 0, 0.04, 0.2), M(0.34, H([0.045, -0.10, 0.28], [-0.05, 1, 0.12], [-1, 0, 0], [0.75, -0.65, 0]), H([-0.045, -0.10, 0.28], [0.05, 1, 0.12], [1, 0, 0], [-0.75, -0.65, 0]), 0, -0.02, 0.07, 0.25), M(0.70, H([0.50, 0.02, 0.16], [0.75, 0.55, 0.2], [0.1, 0.3, 1], [0.3, -0.85, -0.3]), H([-0.50, 0.02, 0.16], [-0.75, 0.55, 0.2], [-0.1, 0.3, 1], [-0.3, -0.85, -0.3]), 0, -0.10, 0.02, 0.35), M(1.06, H([0.25, 0.40, 0.13], [0.2, 0.5, -0.8], [0, 1, 0.3], [0.95, -0.1, 0]), H([-0.25, 0.40, 0.13], [-0.2, 0.5, -0.8], [0, 1, 0.3], [-0.95, -0.1, 0]), 0, -0.17, 0, 0.4), M(1.26, H([0.25, 0.41, 0.11], [0.2, 0.5, -0.8], [0, 1, 0.3], [0.95, -0.1, 0]), H([-0.25, 0.41, 0.11], [-0.2, 0.5, -0.8], [0, 1, 0.3], [-0.95, -0.1, 0]), 0, -0.19, 0, 0.4), M(1.47, H([0.18, -0.20, 0.45], [-0.2, 0.4, 0.9], [0, -0.95, 0.3], [0.75, -0.55, 0]), H([-0.18, -0.20, 0.45], [0.2, 0.4, 0.9], [0, -0.95, 0.3], [-0.75, -0.55, 0]), 0, 0.27, 0.27, 1, true), M(2.1, H([0.18, -0.21, 0.43], [-0.2, 0.4, 0.9], [0, -0.95, 0.3], [0.75, -0.55, 0]), H([-0.18, -0.21, 0.43], [0.2, 0.4, 0.9], [0, -0.95, 0.3], [-0.75, -0.55, 0]), 0, 0.22, 0.24, 1)],
  // Pháp Tướng Hộ Trận: chắp tay, mở rộng hai tay đón pháp tướng, rồi lại chắp tay
  12: [M(0, pray(1), pray(-1), 0, 0, 0.04, 0.2), M(0.36, pray(1, 0.03), pray(-1, 0.03), 0, -0.02, 0.07, 0.25), M(0.62, H([0.46, 0.06, 0.18], [0.7, 0.6, 0.2], [0.1, 0.3, 1], [0.3, -0.85, -0.3]), H([-0.46, 0.06, 0.18], [-0.7, 0.6, 0.2], [-0.1, 0.3, 1], [-0.3, -0.85, -0.3]), 0, -0.10, 0.02, 0.35), M(0.88, H([0.40, 0.34, 0.12], [0.35, 0.9, 0.0], [-0.2, 0.2, 1], [0.8, -0.5, -0.2]), H([-0.40, 0.34, 0.12], [-0.35, 0.9, 0.0], [0.2, 0.2, 1], [-0.8, -0.5, -0.2]), 0, -0.15, 0.0, 0.4, true), M(1.25, pray(1, 0.02), pray(-1, 0.02), 0, 0, 0.05, 0.3)],
  // Băng Phách Liên Hoa: hai tay vốc xuống rồi nâng ngửa lên như nâng đoá sen
  13: [M(0, waist(1, 0.12), waist(-1, 0.12), 0, 0.04, 0.12, 0.3), M(0.24, H([0.20, -0.34, 0.30], [-0.5, -0.1, 0.8], [0, 1, 0.1], [0.6, -0.7, 0]), H([-0.20, -0.34, 0.30], [0.5, -0.1, 0.8], [0, 1, 0.1], [-0.6, -0.7, 0]), 0, 0.12, 0.24, 0.45), M(0.61, H([0.17, 0.05, 0.40], [-0.35, 0.35, 0.85], [0, 0.95, -0.3], [0.65, -0.7, 0]), H([-0.17, 0.05, 0.40], [0.35, 0.35, 0.85], [0, 0.95, -0.3], [-0.65, -0.7, 0]), 0, -0.08, 0.06, 0.6, true), M(1.0, H([0.24, 0.10, 0.36], [-0.1, 0.5, 0.85], [0, 0.95, -0.3], [0.65, -0.7, 0]), H([-0.24, 0.10, 0.36], [0.1, 0.5, 0.85], [0, 0.95, -0.3], [-0.65, -0.7, 0]), 0, -0.05, 0.05, 0.55)],
  // Hoả Phượng: vần cầu khí rồi đẩy như Thần Long. Thất Tinh: chỉ lên trời rồi chỉ vào mục tiêu như Lôi Quyết. Lấy lại mốc của hai thế ấy ở dưới
  14: [], 15: [],
  // Phiên Thiên Ấn: nâng trời rồi ấn xuống như Kình Thiên. Đại Nhật: chắp tay, dang rộng, giơ quá đầu rồi ấn xuống như gọi pháp tướng. Lôi Trì: dẫn sét như Lôi Quyết. Trường Hà: dang tay đón dòng sông như lúc mời pháp tướng ra
  16: [], 17: [], 18: [], 19: [],
};
/** Ba thế đầu, đứng trên đất thì cả người lao tới (m/s) ngay lúc tay bắt đầu đẩy. */
export const LUNGE = 2.4, lungeAt = (k: PalmKind) => (k <= 3 ? PALMS[k].hit - 0.13 : 9);
const pace = (from: PalmKind, to: PalmKind) => { const r = PALMS[to].hit / PALMS[from].hit; MARKS[to] = MARKS[from].map(m => ({ ...m, t: m.t * r })); }; pace(9, 14); pace(7, 15); pace(8, 16); pace(10, 17); pace(7, 18); pace(12, 19);
/** Từ chỗ tay đang ở về tới đường đi của thế mới mất bao lâu (giây). */
const JOIN: Record<PalmKind, number> = { 1: 0.18, 2: 0.18, 3: 0.24, 4: 0.20, 5: 0.34, 6: 0.22, 7: 0.26, 8: 0.24, 9: 0.30, 10: 0.28, 11: 0.28, 12: 0.28, 13: 0.24, 14: 0.30, 15: 0.26, 16: 0.26, 17: 0.28, 18: 0.26, 19: 0.28 };
const UP = 0.27, FORE = 0.27;
const basis = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));

const flip = (q: THREE.Quaternion) => q.set(-q.x, -q.y, -q.z, -q.w);
/** Nội suy góc xoay đúng theo chiều của hai đầu, không tự nhảy sang đường ngắn như `slerp`. */
function arc(p: THREE.Quaternion, q: THREE.Quaternion, w: number) {
  const t = Math.acos(clamp(p.dot(q), -0.999, 1)), s = Math.sin(t), a = s < 1e-3 ? 1 - w : Math.sin((1 - w) * t) / s, b = s < 1e-3 ? w : Math.sin(w * t) / s;
  return p.set(p.x * a + q.x * b, p.y * a + q.y * b, p.z * a + q.z * b, p.w * a + q.w * b).normalize();
}
/** Pha khớp `o` sang `q`: hai đầu luôn nối tiếp khung trước nên lệch quá nửa vòng cũng không lật chiều giữa chừng; đã vào hẳn thế chưởng thì chọn lại lối ngắn cho lúc buông tay. */
class Bind {
  private a = new THREE.Quaternion(); private b = new THREE.Quaternion();
  to(o: THREE.Object3D, q: THREE.Quaternion, w: number, fresh: boolean) { const p = o.quaternion; if (!fresh && p.dot(this.a) < 0) flip(p); if (q.dot(fresh ? p : this.b) < 0) flip(q); if (w > 0.98 && p.dot(q) < 0) flip(p); this.a.copy(p); this.b.copy(q); arc(p, q, w); }
}
/** Hướng bàn tay từ hướng ngón và lòng bàn tay. */
const facing = (s: number, h: Hand) => { const y = new V(...h.f).normalize().negate(), x = new V(...h.n).multiplyScalar(-s); x.addScaledVector(y, -x.dot(y)).normalize(); return basis(x, y, new V().crossVectors(x, y)); };
/** Xoay dần tới `to`. Ngửa ở eo rồi dựng lên đẩy là nửa vòng, hai lối đều dài như nhau: chọn lối lòng bàn tay quay vào trong, ngón chĩa ra trước, đúng chiều vặn của cẳng tay. */
function roll(q: THREE.Quaternion, to: THREE.Quaternion, k: number) {
  const d = q.dot(to), out = (e: number) => { const x = q.x + e * to.x, y = q.y + e * to.y, z = q.z + e * to.z, w = q.w + e * to.w; return (y * y + z * z + y * z + x * w) / (2 + 2 * e * d); }, e = Math.abs(d) < 0.35 ? (out(1) < out(-1) ? 1 : -1) : d < 0 ? -1 : 1; if (e < 0) flip(q); arc(q, to, k);
}
/** Cổ tay người: cẳng tay vặn được chừng ±100°, bàn tay gập được ±80°, lệch sang bên ±32°. Quá tầm thì dừng ở đó chứ không gãy khớp hay quay thêm một vòng. */
const ROLL = 1.75, BEND = 1.40, DEV = 0.56;
type Wrist = [number, number, number];
/** Bàn tay so với cẳng tay: [vặn, gập, lệch]; `last`: góc vặn khung trước, để góc mới luôn nối liền. */
function bendOf(q: THREE.Quaternion, last: number): Wrist {
  const r = twist(q), c = Math.cos(-r / 2), n = Math.sin(-r / 2), x = c * q.x + n * q.z, z = c * q.z - n * q.x, w = c * q.w - n * q.y, l = Math.hypot(x, z), a = l < 1e-6 ? 0 : (w < 0 ? -1 : 1) * 2 * Math.atan2(l, Math.abs(w)) / l, b = z * a, d = x * a;
  const over = Math.hypot(b / BEND, d / DEV), k = over > 0.8 ? (0.8 + 0.2 * Math.tanh((over - 0.8) / 0.2)) / over : 1; return [clamp(last + wrap(r - last), -ROLL, ROLL), b * k, d * k];
}
const HX = new THREE.Quaternion(), wristTo = (o: THREE.Object3D, [r, b, d]: Wrist) => { const a = Math.hypot(b, d), k = a < 1e-6 ? 0 : Math.sin(a / 2) / a; o.quaternion.set(0, Math.sin(r / 2), 0, Math.cos(r / 2)).multiply(HX.set(d * k, 0, b * k, Math.cos(a / 2))); };
/** Mỗi tư thế gồm 17 số: cổ tay trái, cổ tay phải, vai xoay, lưng ngả, hông hạ, bước chân, hông xoay, hướng hai khuỷu. `AHEAD`: mỗi số chạy trước tay bao lâu (giây). */
const SIZE = 17, AHEAD = [0, 0, 0, 0, 0, 0, 0.03, 0.02, 0.03, 0.12, 0.055, 0.02, 0.02, 0.02, 0.02, 0.02, 0.02];
interface Key { t: number; x: number[]; v: number[]; q: THREE.Quaternion[] }
const KEYS = Object.fromEntries(Object.entries(MARKS).map(([k, L]) => {
  const x = L.map(m => [...m.L.p, ...m.R.p, m.turn, m.lean, m.sink, m.step, m.turn * 0.38, ...m.L.k, ...m.R.k]);
  // đi qua mốc với vận tốc nào: theo hai mốc kề bên; mốc đầu, mốc cuối và lúc đẩy hết tay thì dừng
  return [k, L.map((m, i): Key => ({ t: m.t, x: x[i], v: x[i].map((_, j) => (i && L[i + 1] && !m.stop ? (x[i + 1][j] - x[i - 1][j]) / (L[i + 1].t - L[i - 1].t) : 0)), q: [facing(1, m.L), facing(-1, m.R)] }))];
})) as unknown as Record<PalmKind, Key[]>;
/** Thu chưởng: khuỷu gập, hai tay rút về gần sườn rồi mới buông, chứ cánh tay đang duỗi không rơi thẳng xuống (xuyên qua lan can). */
const BACK = [1, -1].map(s => { const h = H([s * 0.21, -0.12, 0.17], [-s * 0.20, -0.10, 0.95], [0, -0.95, -0.10], [s * 0.40, -0.80, -0.45]); return { p: h.p, k: h.k, q: facing(s, h) }; }), RECOIL = 0.24;
/** Ba đường cơ bản của một quãng đi êm, gia tốc hai đầu bằng không: phần quãng đường, phần do vận tốc đầu, phần do vận tốc cuối. */
const way = (k: number) => k * k * k * (10 - 15 * k + 6 * k * k), out = (k: number) => k - k * k * k * (6 - 8 * k + 3 * k * k), into = (k: number) => k * k * k * (-4 + 7 * k - 3 * k * k);
const seat = (L: Key[], t: number) => { let i = 0; while (i < L.length - 1 && t >= L[i + 1].t) i++; return i; };
function trace(L: Key[], t: number, j: number) {
  const i = seat(L, t), a = L[i], b = L[i + 1]; if (!b) return a.x[j]; const T = b.t - a.t, k = clamp((t - a.t) / T, 0, 1);
  return a.x[j] + (b.x[j] - a.x[j]) * way(k) + a.v[j] * T * out(k) + b.v[j] * T * into(k);
}
class HandState { q = new THREE.Quaternion(); g = new THREE.Quaternion(); h = new THREE.Quaternion(); arm = new Bind(); at: Wrist = [0, 0, 0]; base = 0; /** Mặt đá bắt lùi bao nhiêu (`need`), đang lùi bao nhiêu (`off`), phần còn đang nối cho êm (`gap`), và khung trước cổ tay, đầu ngón định tới đâu. */ need = new V(); off = new V(); offV = new V(); gap = new V(); gapV = new V(); last = [new V(), new V()]; /** Khuỷu đang nhấc ra khỏi chỗ vướng bao nhiêu (rad), và nhanh cỡ nào. */ up = 0; upV = 0; }
/** Cổ tay, giữa lòng bàn tay, đầu ngón: cách cổ tay bao xa, và phải cách mặt đá bao nhiêu. */
const TOUCH = [[0, 0.045], [0.085, 0.035], [0.165, 0.02]];
/** Dò mặt đá đầu tiên trên một tia. */
type Probe = (o: THREE.Vector3, d: THREE.Vector3, far: number) => { point: THREE.Vector3; normal: THREE.Vector3; distance: number } | null;
/** Nhìn trước đường tay sắp đi: mấy giây nữa, và chỗ vướng lúc ấy bắt tay tránh từ bây giờ bao nhiêu phần. */
const SOON = [[0.025, 0.75], [0.05, 0.42], [0.075, 0.15]];

export class PalmPose {
  /** Hai tay theo thế chưởng tới đâu (0 đến 1). */
  w = 0; private ws = [0, 0, 0, 0]; private fresh = true; private grab = false; private L = new HandState(); private R = new HandState(); private frame = new THREE.Quaternion();
  /** `x`: tư thế khung này, `v`: vận tốc; `e`, `u`: lúc vào thế còn lệch đường đi bao xa, đang lệch nhanh cỡ nào. */
  private x = new Array<number>(SIZE).fill(0); private v = new Array<number>(SIZE).fill(0); private e = new Array<number>(SIZE).fill(0); private u = new Array<number>(SIZE).fill(0);
  /** Đang đi theo thế nào; 0: đang thu tay về, -1: tay đã buông hẳn. */ private k: PalmKind | 0 | -1 = -1; private to = new Array<number>(SIZE).fill(0); private t = 0; private s = 0; private aim = 0; private aim1 = 0;
  /** Điểm giữa hai lòng bàn tay, để đặt hiệu ứng. */
  mid = new V();
  get turn() { return this.x[6]; } get lean() { return this.x[7]; } get sink() { return this.x[8]; } get hip() { return this.x[10]; }
  /** Đang giữ thế chưởng, chưa buông tay. */
  held = false; /** Buông tay lúc này thì cánh tay rơi trúng lan can, bờ tường. */ private bar = false;
  get stance() { return this.x[9] * sstep(0, 1, this.w); }

  /** `rush`: người đang lộn hay lướt thì buông tay khỏi thế chưởng cho nhanh. */
  update(dt: number, k: PalmKind | 0, t: number, rush = false) {
    const on = k !== 0 && t < PALMS[k].dur - 0.22, stay = !on && !rush && this.held && this.bar && (this.k > 0 || this.s < 0.2) /* dưới tay còn vướng thì rút tay về sát người đã rồi mới buông */, r = damp(on || stay ? 75 : rush ? 44 : 19, dt), rest = !this.w; this.held = on || stay; let a = this.held ? 1 : 0; // lọc bốn lần: vào thế và buông tay đều khởi động êm
    this.ws = this.ws.map(w => (a = mix(w, a, r))); this.w = a; if (!on && a < 0.003) { this.w = 0; this.ws.fill(0); this.k = -1; }
    if (on ? k !== this.k || t < this.t : this.k > 0) { // thế mới hay thu tay: nối liền từ chỗ tay đang ở, đang vung nhanh cỡ nào thì đi tiếp cỡ ấy
      this.k = on ? k : 0; this.s = 0; if (on) this.fresh = this.grab = rest; else { this.to = this.x.slice(); if (stay) for (let j = 6; j < 11; j++) this.to[j] *= 0.35; /* tay rút về tới đâu thì người thu thế tới đó */ BACK.forEach((h, i) => { const o = i * 3; if (this.x[o + 2] > h.p[2]) h.p.forEach((y, j) => { this.to[o + j] = y; this.to[11 + o + j] = h.k[j]; }); }); }
      AHEAD.forEach((a, j) => { this.e[j] = rest ? 0 : this.x[j] - (on ? trace(KEYS[k], t + a, j) : this.to[j]); this.u[j] = rest ? 0 : this.v[j]; });
    } else this.s += dt;
    if (this.k < 0) return; this.t = on ? t : 0; const L = this.k ? KEYS[this.k as PalmKind] : null, T = this.k ? JOIN[this.k as PalmKind] : RECOIL, c = Math.min(1, this.s / T), far = 1 - way(c), run = out(c) * T;
    for (let j = 0; j < SIZE; j++) { const x = (L ? trace(L, this.t + AHEAD[j], j) : this.to[j]) + this.e[j] * far + this.u[j] * run; this.v[j] = rest || !dt ? 0 : (x - this.x[j]) / dt; this.x[j] = x; }
    const f = damp(62, dt), to = L ? L[Math.min(L.length - 1, seat(L, this.t) + 1)].q : null, near = damp(24, dt); [this.L, this.R].forEach((s, i) => { if (to) roll(s.g, to[i], f); else if (this.to[i * 3 + 2] === BACK[i].p[2]) roll(s.g, BACK[i].q, near); roll(s.h, s.g, f); roll(s.q, s.h, f); });
  }

  /** Cổ tay bên `i` sẽ ở đâu sau `o` giây nữa nếu cứ theo đường đang đi, tính từ giữa hai vai. */
  private later(i: number, o: number) {
    const L = this.k > 0 ? KEYS[this.k as PalmKind] : null, T = this.k > 0 ? JOIN[this.k as PalmKind] : RECOIL, c = Math.min(1, (this.s + o) / T), far = 1 - way(c), run = out(c) * T, at = (j: number) => (L ? trace(L, this.t + AHEAD[j] + o, j) : this.to[j]) + this.e[j] * far + this.u[j] * run;
    return new V(at(i * 3), at(i * 3 + 1), at(i * 3 + 2));
  }
  /** Trước tay là tường, cột: lòng bàn tay áp lên mặt đá, khuỷu gập thêm, chứ tay không chui vào trong. `t`: chỗ cổ tay định tới, `soon`: những chỗ sắp tới, `from`: dò từ giữa hai vai và từ chính vai bên ấy. */
  private press(dt: number, st: HandState, t: THREE.Vector3, soon: THREE.Vector3[], from: THREE.Vector3[], probe: Probe, vel: THREE.Vector3) {
    const need = new V(), q = new V(), d = new V(), far = 0.2 + Math.min(0.4, vel.length() * 0.05);
    for (const soft of [true, false]) { // lượt đầu lấy chỗ vướng nhất, tay chậm dần trong chừng một gang rồi mới chạm; lượt sau lo góc tường, chỗ nào còn lấn thì đẩy ra nốt
      let x = 0; const n = new V();
      for (const [m, p] of [t, ...(soft ? soon : [])].entries()) for (const [l, pad] of TOUCH) for (const c of from) {
        if (m && l > 0 && l < 0.1) continue; q.set(0, -l, 0).applyQuaternion(m ? st.g : st.q).applyQuaternion(this.frame).add(p).add(need); const r = d.subVectors(q, c).length(), h = probe(c, d.divideScalar(r), r + pad + far); if (!h) continue;
        const E = 0.05 + Math.min(0.07, Math.max(0, -vel.dot(h.normal)) * 0.009) /* cả người đang lao vào thì tay đỡ sớm hơn */, k = pad - q.sub(h.point).dot(h.normal), e = (soft ? E * Math.log(1 + Math.exp((k - 0.02) / E)) : k) * (m ? SOON[m - 1][1] : 1); if (e > x) { x = e; n.copy(h.normal); }
      }
      need.addScaledVector(n, x);
    }
    // tay tiến vào hay rời mặt đá tới đâu thì lùi theo đúng tới đó; mép tường, cột tự dưng hiện ra hay biến mất thì chỗ đứt được nối êm, cả vận tốc
    const now = [t.clone(), new V(0, -0.165, 0).applyQuaternion(st.q).applyQuaternion(this.frame).add(t)], dn = d.subVectors(need, st.need), u = q.copy(need.lengthSq() > st.need.lengthSq() ? need : st.need).normalize(), into = now.map((p, i) => st.last[i].dot(u) - p.dot(u)), lag = Math.max(0, -st.gap.dot(u)); let own = clamp(dn.dot(u), Math.min(0, ...into), Math.max(0, ...into)); if (own < 0) own = Math.min(0, own + lag); // tay đang rời mặt đá mà chưa lùi kịp thì khỏi lùi thêm, chứ không trả lại mà lún vào
    if (this.grab || dt <= 0) { st.gap.copy(need).negate(); st.gapV.set(0, 0, 0); st.off.set(0, 0, 0); st.offV.set(0, 0, 0); }
    else {
      dn.addScaledVector(u, -own); if (dn.length() > 0.01) st.gapV.copy(st.offV).addScaledVector(u, -own / dt); st.gap.sub(dn);
      const stale = st.gap.dot(st.off) > 0 && st.off.lengthSq() > 9e-4 && from.some(c => { const r = d.addVectors(t, st.off).sub(c).length(); return !!probe(c, d.divideScalar(r), r); }); // vật chắn vụt qua rồi mà tay còn lùi theo chỗ cũ, lùi trúng vào nó
      const f = stale ? 45 : st.gap.dot(need) < 0 ? 30 : 17; st.gapV.addScaledVector(st.gap, -f * f * dt).divideScalar(1 + 2 * f * dt + f * f * dt * dt); st.gap.addScaledVector(st.gapV, dt);
      q.addVectors(need, st.gap); st.offV.subVectors(q, st.off).divideScalar(dt); st.off.copy(q);
    }
    st.need.copy(need); st.last = now; t.add(st.off);
  }
  /** Đặt hai cánh tay theo mốc; gọi sau khi thân đã có tư thế và ma trận đã cập nhật. */
  apply(dt: number, yaw: number, aim: number, spine: THREE.Object3D, arms: [THREE.Object3D, THREE.Object3D, THREE.Object3D][], probe: Probe, vel: THREE.Vector3) {
    if (!this.w) return; const x = this.x, f = damp(34, dt); if (this.grab) this.aim = this.aim1 = aim; this.aim1 = mix(this.aim1, aim, f); this.aim = mix(this.aim, this.aim1, f);
    this.frame.setFromEuler(new THREE.Euler(-this.aim * 0.8, yaw, 0, 'YXZ'));
    const sq = spine.getWorldQuaternion(new THREE.Quaternion()), inv = sq.clone().invert(), c = spine.localToWorld(new V(0, 0.368, 0)), back = this.frame.clone().invert(); let bar = false;
    arms.forEach(([a, e, h], i) => {
      const st = i ? this.R : this.L, o = i * 3, toSpine = (v: THREE.Vector3) => v.applyQuaternion(this.frame).applyQuaternion(inv);
      if (this.grab) { // đang buông tay mà ra chiêu: xuất phát đúng từ chỗ bàn tay đang ở
        const p = h.getWorldPosition(new V()).sub(c).applyQuaternion(back); [p.x, p.y, p.z].forEach((y, j) => { this.e[o + j] = y - x[o + j]; x[o + j] = y; }); h.getWorldQuaternion(st.q).premultiply(back); st.g.copy(st.q); st.h.copy(st.q); st.at = bendOf(h.quaternion, 0); st.base = st.at[0];
        const k = e.getWorldPosition(new V()).sub(a.getWorldPosition(new V())).applyQuaternion(back), d = p.sub(a.getWorldPosition(new V()).sub(c).applyQuaternion(back)).normalize(); k.addScaledVector(d, -k.dot(d)); if (k.length() > 0.02) k.normalize().toArray().forEach((y, j) => { const m = 11 + o + j; this.e[m] = y - x[m]; x[m] = y; });
      }
      const t = new V(x[o], x[o + 1], x[o + 2]).applyQuaternion(this.frame).add(c); const S = spine.localToWorld(a.position.clone()), v = new V().subVectors(S, c), r = v.length(); this.press(dt, st, t, SOON.map(([o]) => this.later(i, o).applyQuaternion(this.frame).add(c)), probe(c, v.divideScalar(r), r) ? [c] : [c, S], probe, vel);
      if (this.held && !bar) { const m = v.subVectors(t, S).length(), u = v.divideScalar(m).clone(); bar = [0.45, 0.9, 1.3].some(k => !!probe(S, v.copy(u).multiplyScalar(Math.cos(k)).setY(u.y * Math.cos(k) - Math.sin(k)).normalize(), m + 0.2)); }
      spine.worldToLocal(t).sub(a.position); t.x += (i ? -0.04 : 0.04) * Math.log(1 + Math.exp((0.19 - t.length()) / 0.04)); // tường ép cổ tay sát vai thì tay vòng ra phía ngoài vai
      const l = Math.max(0.12, t.length()), d = l > 0.49 ? 0.49 + 0.046 * Math.tanh((l - 0.49) / 0.046) : l /* gần thẳng tay thì chậm dần, không khựng */, T = t.normalize(), flex = Math.PI - Math.acos(clamp((UP * UP + FORE * FORE - d * d) / (2 * UP * FORE), -1, 1));
      const pole = toSpine(new V(x[11 + o], x[12 + o], x[13 + o])); pole.addScaledVector(T, -pole.dot(T)).normalize();
      { // khuỷu tì trúng lan can, bờ tường: nhấc sang ngang, hay khép vào nếu vướng phía ngoài
        let face = 0; const s = i ? -1 : 1, side = new V(s, 0, 0).applyQuaternion(this.frame), e1 = new V(), deep = (k: number, T: THREE.Vector3, l: number) => { // bắp tay rồi cẳng tay cắm vào vật chắn bao sâu, nếu nhấc khuỷu chừng `k`
          const c = clamp(l / (2 * UP), 0, 1); v.copy(pole).addScaledVector(T, -pole.dot(T)).normalize().applyAxisAngle(T, k * s).multiplyScalar(Math.sqrt(1 - c * c)).addScaledVector(T, c).applyQuaternion(sq); const h = probe(S, v, UP + 0.06); if (h) { face = h.normal.dot(side); return UP + 0.06 - h.distance; }
          e1.copy(S).addScaledVector(v, UP); v.copy(T).multiplyScalar(l).applyQuaternion(sq).add(S).sub(e1); const m = v.length(), g = probe(e1, v.divideScalar(m), m - 0.05); return g ? m - 0.05 - g.distance : 0;
        };
        const T1 = spine.worldToLocal(this.later(i, 0.07).applyQuaternion(this.frame).add(c).add(st.off)).sub(a.position), l1 = Math.min(0.53, T1.length()), both = (k: number) => Math.max(deep(k, T, d), 0.7 * deep(k, T1, l1)); T1.normalize(); const m = both(0); let go = 0; // cả chỗ khuỷu sắp tới, để nhấc cho kịp cú đẩy
        if (m > 0) { let least = m - 0.02; const beside = face < -0.75, up = [0.35, 0.7, 1.05, 1.4], down = [-0.35, -0.65]; for (const k of st.up < -0.1 || (beside && st.up < 0.1) ? [...down, ...up] : [...up, ...down]) { const q = both(k); if (q < least) { least = q; go = k; if (!q) break; } } }
        const to = go * Math.min(1, m / 0.03), f = Math.abs(to) > Math.abs(st.up) ? 40 : 14;
        if (dt > 0) { st.upV = (st.upV + (to - st.up) * f * f * dt) / (1 + 2 * f * dt + f * f * dt * dt); st.up += st.upV * dt; } pole.applyAxisAngle(T, st.up * s);
      }
      const u = new V(0, -UP - FORE * Math.cos(flex), FORE * Math.sin(flex)).normalize(), X = new V(1, 0, 0);
      const q = basis(new V().crossVectors(T, pole), T, pole).multiply(basis(X, u, new V().crossVectors(X, u)).invert());
      st.arm.to(a, q, this.w, this.fresh); e.rotation.x = mix(e.rotation.x, -flex, this.w);
      const own = bendOf(h.quaternion, st.base), go = bendOf(a.quaternion.clone().multiply(e.quaternion).invert().multiply(inv).multiply(this.frame).multiply(st.q), st.at[0]), g = damp(62, dt); st.base = own[0];
      wristTo(h, st.at.map((y, j) => mix(own[j], st.at[j] = mix(y, go[j], g), this.w)) as Wrist);
    });
    this.fresh = this.grab = false; this.bar = bar;
    spine.updateMatrixWorld(true); const p = new V(); arms[0][2].localToWorld(this.mid.set(0, -0.05, 0)); arms[1][2].localToWorld(p.set(0, -0.05, 0)); this.mid.lerp(p, 0.5);
    p.copy(this.mid).sub(c).applyQuaternion(back); const z = 0.27 + 0.05 * Math.log(1 + Math.exp((p.z - 0.27) / 0.05)); this.mid.add(p.set(0, 0, z - p.z).applyQuaternion(this.frame)); // hai tay thu về eo thì khối khí vẫn ở trước bụng, không lọt ra sau lưng
  }
}
