import { clamp, damp, mix, sstep } from '../core/noise';

/** Nét mặt: cười (-1 mếu, 1 tươi), há miệng, nhướng mày (-1 sụp, 1 nhướng), cau mày, nheo mắt, chúm môi. */
type Face = readonly [number, number, number, number, number, number];
const FACES = {
  /** Thản nhiên. */ thuong: [0, 0, 0, 0, 0, 0], /** Mỉm cười. */ vui: [0.72, 0, 0.18, 0, 0.30, 0], /** Cười thành tiếng. */ cuoi: [1, 0.36, 0.30, 0, 0.80, 0], /** Nghiêm nghị. */ nghiem: [-0.12, 0, -0.12, 0.38, 0.10, 0],
  /** Chăm chú. */ cham: [0, 0, -0.14, 0.30, 0.16, 0], /** Nổi giận. */ gian: [-0.35, 0.10, -0.32, 1, 0.34, 0], /** Dồn sức, quát thành tiếng. */ gang: [-0.25, 0.62, -0.30, 0.95, 0.28, 0.10], /** Trúng đòn. */ dau: [-0.70, 0.36, -0.05, 0.85, 0.85, 0],
  /** Giật mình. */ ngac: [-0.05, 0.42, 1, 0, -0.1, 0.30], /** Buồn. */ buon: [-0.50, 0, 0.30, 0.35, 0.10, 0], /** Đắc ý. */ dacy: [0.42, 0, 0.35, 0.10, 0.30, 0],
} satisfies Record<string, Face>;
export type Mood = keyof typeof FACES;

/** Nét mặt một người: mặt nền theo tâm tính, nét thoáng qua lúc có chuyện, miệng mấp máy khi nói, mắt liếc đi trước đầu. Ghi ra tám số cho card đồ hoạ. */
export class Mien {
  /** Nét đang giữ lâu dài (đang đấu thì chăm chú, xem trò vui thì cười). */ base: Mood = 'thuong'; /** Tâm tính: nền tươi hay lạnh. */ cheer = 0; /** Còn nói thêm mấy giây. */ talk = 0;
  private now = new Float64Array(6); private flash: Mood = 'thuong'; private left = 0; private k = 9; private beat = 0; private open = 0; private round = 0; private goal: [number, number] = [0, 0]; private idle = 0; private bias = [0, 0]; private dart = 0; private jump = [0, 0]; private gx = 0; private gy = 0;
  constructor(private seed: number) { this.idle = 1 + (seed * 3.7) % 4; }
  /** Thoáng một nét mặt trong `t` giây rồi về nét nền. */
  show(m: Mood, t: number, quick = 11) { this.flash = m; this.left = t; this.k = quick; }
  /** `gx`, `gy`: đích nhìn còn lệch khỏi hướng mặt bao nhiêu (rad; trái, lên). `out`: tám số từ ô `o`. */
  update(dt: number, gx: number, gy: number, out: Float32Array, o: number) {
    const R = Math.random, n = this.now, on = (this.left -= dt) > 0, f: Face = FACES[on ? this.flash : this.base], k = damp(on ? this.k : 3.6, dt), warm = this.cheer * (on ? 0.3 : 1);
    if ((this.idle -= dt) < 0) { this.idle = 1.6 + R() * 5; this.bias[0] = (R() - 0.45) * 0.22; this.bias[1] = (R() - 0.5) * 0.34; } // mặt người sống không bao giờ nằm im
    for (let i = 0; i < 6; i++) n[i] += (f[i] + (i === 0 ? 0.10 + warm * 0.55 + this.bias[0] : i === 2 ? this.bias[1] : i === 4 ? Math.max(0, warm) * 0.12 : 0) - n[i]) * k;
    // nói: mỗi âm tiết há rồi khép, to nhỏ khác nhau, lâu lâu ngừng lấy hơi
    this.talk = Math.max(0, this.talk - dt); if ((this.beat -= dt) < 0) { const up = this.goal[0] < 0.2; this.goal = this.talk > 0 && up && R() > 0.10 ? [0.30 + R() * 0.55, R() < 0.35 ? 0.4 + R() * 0.6 : 0] : [this.talk > 0 ? R() * 0.12 : 0, this.goal[1] * 0.5]; this.beat = up ? 0.07 + R() * 0.07 : 0.06 + R() * (R() < 0.16 ? 0.34 : 0.07); }
    this.open += (this.goal[0] - this.open) * damp(24, dt); this.round += ((this.talk > 0 ? this.goal[1] : 0) - this.round) * damp(18, dt);
    // mắt: nhìn tới đích trước, đầu quay theo sau; đang nhìn một chỗ vẫn đảo nhẹ
    if ((this.dart -= dt) < 0) { this.dart = 0.35 + R() * 1.5; this.jump[0] = (R() - 0.5) * 0.24; this.jump[1] = (R() - 0.5) * 0.20; } const e = damp(32, dt); this.gx += (clamp(gx * 2.3 + this.jump[0], -1, 1) - this.gx) * e; this.gy += (clamp(gy * 2.6 + this.jump[1], -1, 1) - this.gy) * e;
    out[o] = this.gx; out[o + 1] = this.gy; out[o + 2] = clamp(n[0], -1, 1); out[o + 3] = clamp(Math.max(n[1], this.open) + Math.min(n[1], this.open) * 0.3, 0, 1); out[o + 4] = clamp(n[2] + this.open * 0.10, -1, 1); out[o + 5] = clamp(n[3], 0, 1); out[o + 6] = clamp(n[4], 0, 1); out[o + 7] = clamp(mix(n[5], Math.max(n[5], this.round), sstep(0, 0.3, this.talk)), 0, 1);
  }
}
