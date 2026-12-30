import { clamp } from '../core/noise';

/** [giá trị, vận tốc] của một lò xo. */
export type Pair = [number, number];
/** Lò xo tắt dần tới hạn: `s` trôi dần về `to` trong khoảng `time` giây, khởi động êm và dừng êm, không vọt quá đích; `max` là tốc độ trần. Trả về giá trị mới. */
export function ease(s: Pair, to: number, time: number, dt: number, max = Infinity) {
  const w = 2 / Math.max(1e-4, time), x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = clamp(s[0] - to, -max * time, max * time), goal = s[0] - d, t = (s[1] + w * d) * dt; s[1] = (s[1] - w * t) * e; let out = goal + (d + t) * e;
  if (to - s[0] > 0 === out > to) { out = to; s[1] = 0; } s[0] = out; return out;
}
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
