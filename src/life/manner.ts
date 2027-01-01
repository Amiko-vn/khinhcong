/** Phong thái: cùng một cách bước mà mỗi người đi đứng một kiểu. 1 là mức thường. */
export interface Manner {
  /** Hông đánh sang hai bên; hông và vai xoay ngược nhau; tay đung đưa. */ hip: number; twist: number; arm: number; /** Nhấp nhô theo bước chân: thấp thì như lướt đi. */ lift: number; /** Người đổ tới trước bao nhiêu lúc đi (radian). */ lean: number;
  /** Đứng yên thì đung đưa, thở sâu cỡ nào. */ breath: number; /** Đi nhanh hay chậm hơn người ta. */ pace: number; /** Hai bàn chân đặt gần một đường thẳng cỡ nào: 0 là đi hai hàng, 1 là đi trên một đường. */ line: number; /** Nhìn ngó nhiều hay ít. */ curious: number;
}
const plain: Manner = { hip: 1, twist: 1, arm: 1, lift: 1, lean: 0.03, breath: 1, pace: 1, line: 0.5, curious: 1 };
const LIST: Record<string, Partial<Manner>> = {
  /** Vân Hạc: khoan thai như lướt trên mây. */ su: { hip: 0.95, twist: 0.85, arm: 0.72, lift: 0.55, lean: 0.015, pace: 0.92, line: 0.75, curious: 0.7 },
  /** Thanh Nhược: trẻ, nhẹ chân, hay ngó nghiêng. */ duoc: { hip: 1.15, twist: 1.15, arm: 1.15, lift: 1.15, lean: 0.04, pace: 1.06, line: 0.6, curious: 1.5 },
  /** Hồng Lăng: con nhà kiếm, bước dứt khoát. */ kiem: { hip: 0.85, twist: 1.05, arm: 1.1, lift: 1, lean: 0.05, pace: 1.12, line: 0.45, curious: 0.8 },
  /** Tử Huyền: mềm mại, tay áo lả lướt. */ cam: { hip: 1.25, twist: 1.05, arm: 0.85, lift: 0.7, lean: 0.01, breath: 1.15, pace: 0.9, line: 0.85, curious: 0.8 },
  yen: { hip: 0.9, twist: 0.95, arm: 0.9, lift: 0.75, lean: 0.03, line: 0.6, curious: 0.6 }, nu: { hip: 1.1, line: 0.65, curious: 1.2 },
  tctrieu: { hip: 0.7, twist: 1.15, arm: 1.15, lift: 1, lean: -0.01, pace: 0.95, line: 0.4, curious: 1.1 }, tctuyet: { hip: 0.8, twist: 0.9, arm: 0.75, lift: 0.7, lean: 0.01, pace: 0.92, line: 0.75, curious: 0.5 },
  /** Thiên Cung. Tiêu Cảnh Thần: ưỡn ngực, bước chậm, không thèm nhìn ai. Đại Ngưu: bước to, tay vung, thấy gì cũng ngó. */ tcphong: { hip: 0.62, twist: 1, arm: 0.85, lift: 0.8, lean: -0.005, pace: 0.96, line: 0.4, curious: 0.45 }, tcnguu: { hip: 0.75, twist: 1.25, arm: 1.3, lift: 1.25, lean: 0.045, pace: 1.06, line: 0.22, curious: 1.6 },
  /** Nghiêm Bất Cẩu: thẳng lưng, tay khép. Cung chủ: thong dong như mây. Dao trưởng lão: nhẹ mà chững chạc. */ tcnghiem: { hip: 0.55, twist: 0.75, arm: 0.6, lift: 0.7, lean: 0, pace: 0.95, line: 0.4, curious: 0.5 }, tccung: { hip: 0.9, twist: 0.8, arm: 0.65, lift: 0.5, lean: 0, line: 0.7, pace: 0.86, curious: 0.5 }, tcdao: { hip: 1, twist: 0.9, arm: 0.8, lift: 0.7, lean: 0.01, line: 0.75, pace: 0.94, curious: 0.9 },
  nam: { hip: 0.6, twist: 0.9, arm: 1, lift: 0.95, lean: 0.035, line: 0.25 }, chu: { hip: 0.62, twist: 1, arm: 1.15, lift: 1.05, lean: 0.03, pace: 1.05, line: 0.28, curious: 1.3 },
  /** Người học việc: chân sáo, còn vụng. */ man: { hip: 1, twist: 1.25, arm: 1.3, lift: 1.25, lean: 0.05, pace: 1.08, line: 0.35, curious: 1.6 },
  /** Bốn trưởng lão. */ coco: { hip: 0.9, twist: 0.8, arm: 0.7, lift: 0.55, line: 0.7, pace: 0.9, curious: 0.6 }, lacthan: { hip: 1.2, twist: 0.95, arm: 0.8, lift: 0.5, line: 0.85, pace: 0.92, curious: 0.8 }, nude: { hip: 0.9, twist: 0.95, arm: 0.95, lift: 0.8, line: 0.5, curious: 0.6 }, loitrach: { hip: 0.55, twist: 0.8, arm: 0.9, lift: 0.85, lean: 0.03, line: 0.2, pace: 0.95, curious: 0.6 },
};
/** Phong thái của người có tệp đầu `head`, hơi khác nhau theo hạt giống. */
export function manner(head: string, seed: number): Manner { const m = { ...plain, ...LIST[head.slice(head.lastIndexOf('/') + 1).replace(/-dau$/, '')] }, k = (n: number) => 1 + 0.10 * Math.sin(seed * 57.3 + n * 2.1); m.hip *= k(1); m.twist *= k(2); m.arm *= k(3); m.pace *= 1 + (k(4) - 1) * 0.5; return m; }
export const usual: Manner = plain;
