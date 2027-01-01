import type { Look } from './isles';

/** Cỏ mọc trên từng kiểu đảo: `k` dày thưa, `f` bóng rừng, `c` màu nhân vào (như `grass` của `Turf` trong `isle-look.ts`). Kiểu nào không có mặt ở đây thì không mọc cỏ: núi lửa, băng, xương rồng, sa mạc, Lôi đảo. */
export const LAWN: Partial<Record<Look, { k: number; f: number; c: [number, number, number] }>> = {
  truc: { k: 0.45, f: 0.6, c: [0.82, 1.02, 0.8] }, dao: { k: 0.8, f: 0, c: [1.05, 1.12, 0.9] }, phong: { k: 0.7, f: 0.3, c: [1.35, 0.95, 0.7] }, hanh: { k: 0.8, f: 0, c: [1.5, 1.2, 0.7] }, thach: { k: 0.8, f: 0.1, c: [1, 1, 1] },
  san: { k: 0.8, f: 0, c: [1.1, 1.15, 0.85] }, kiem: { k: 0.62, f: 0, c: [1.15, 0.98, 0.72] }, tich: { k: 0.8, f: 0.4, c: [0.9, 1.0, 0.72] }, nguyet: { k: 1, f: 0, c: [0.92, 1.08, 0.95] }, treo: { k: 1, f: 0, c: [0.95, 0.98, 0.8] },
  quy: { k: 0.8, f: 0.1, c: [0.95, 1.05, 0.8] }, mon: { k: 0.8, f: 0.1, c: [1, 1, 1] }, bach: { k: 1, f: 0, c: [1.15, 1.25, 0.85] }, tung: { k: 0.7, f: 0.3, c: [1, 1, 1] },
};
