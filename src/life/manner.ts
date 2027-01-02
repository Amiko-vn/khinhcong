/** Phong thái: cùng một cách bước mà mỗi người đi đứng một kiểu. 1 là mức thường. */
export interface Manner {
  /** Hông đánh sang hai bên; hông và vai xoay ngược nhau; tay đung đưa. */ hip: number; twist: number; arm: number; /** Nhấp nhô theo bước chân: thấp thì như lướt đi. */ lift: number; /** Người đổ tới trước bao nhiêu lúc đi (radian). */ lean: number;
  /** Đứng yên thì đung đưa, thở sâu cỡ nào. */ breath: number; /** Đi nhanh hay chậm hơn người ta. */ pace: number; /** Hai bàn chân đặt gần một đường thẳng cỡ nào: 0 là đi hai hàng, 1 là đi trên một đường. */ line: number; /** Nhìn ngó nhiều hay ít. */ curious: number; /** Nét mặt nền: dưới 0 là lạnh lùng, trên 0 là tươi. */ cheer: number;
}
const plain: Manner = { hip: 1, twist: 1, arm: 1, lift: 1, lean: 0.03, breath: 1, pace: 1, line: 0.5, curious: 1, cheer: 0.1 };
const LIST: Record<string, Partial<Manner>> = {
  /** Vân Hạc: khoan thai như lướt trên mây. */ su: { cheer: 0.28, hip: 0.95, twist: 0.85, arm: 0.72, lift: 0.55, lean: 0.015, pace: 0.92, line: 0.75, curious: 0.7 },
  /** Thanh Nhược: trẻ, nhẹ chân, hay ngó nghiêng. */ duoc: { cheer: 0.5, hip: 1.15, twist: 1.15, arm: 1.15, lift: 1.15, lean: 0.04, pace: 1.06, line: 0.6, curious: 1.5 },
  /** Hồng Lăng: con nhà kiếm, bước dứt khoát. */ kiem: { cheer: -0.05, hip: 0.85, twist: 1.05, arm: 1.1, lift: 1, lean: 0.05, pace: 1.12, line: 0.45, curious: 0.8 },
  /** Tử Huyền: mềm mại, tay áo lả lướt. */ cam: { cheer: 0.38, hip: 1.25, twist: 1.05, arm: 0.85, lift: 0.7, lean: 0.01, breath: 1.15, pace: 0.9, line: 0.85, curious: 0.8 },
  yen: { cheer: 0.02, hip: 0.9, twist: 0.95, arm: 0.9, lift: 0.75, lean: 0.03, line: 0.6, curious: 0.6 }, nu: { cheer: 0.25, hip: 1.1, line: 0.65, curious: 1.2 },
  tctrieu: { cheer: 0.05, hip: 0.7, twist: 1.15, arm: 1.15, lift: 1, lean: -0.01, pace: 0.95, line: 0.4, curious: 1.1 }, tctuyet: { cheer: -0.12, hip: 0.8, twist: 0.9, arm: 0.75, lift: 0.7, lean: 0.01, pace: 0.92, line: 0.75, curious: 0.5 },
  /** Thiên Cung. Tiêu Cảnh Thần: ưỡn ngực, bước chậm, không thèm nhìn ai. Đại Ngưu: bước to, tay vung, thấy gì cũng ngó. */ tcphong: { cheer: 0.08, hip: 0.62, twist: 1, arm: 0.85, lift: 0.8, lean: -0.005, pace: 0.96, line: 0.4, curious: 0.45 }, tcnguu: { cheer: 0.55, hip: 0.75, twist: 1.25, arm: 1.3, lift: 1.25, lean: 0.045, pace: 1.06, line: 0.22, curious: 1.6 },
  /** Nghiêm Bất Cẩu: thẳng lưng, tay khép. Cung chủ: thong dong như mây. Dao trưởng lão: nhẹ mà chững chạc. */ tcnghiem: { cheer: -0.35, hip: 0.55, twist: 0.75, arm: 0.6, lift: 0.7, lean: 0, pace: 0.95, line: 0.4, curious: 0.5 }, tccung: { cheer: 0.22, hip: 0.9, twist: 0.8, arm: 0.65, lift: 0.5, lean: 0, line: 0.7, pace: 0.86, curious: 0.5 }, tcdao: { cheer: 0.32, hip: 1, twist: 0.9, arm: 0.8, lift: 0.7, lean: 0.01, line: 0.75, pace: 0.94, curious: 0.9 },
  nam: { cheer: 0.12, hip: 0.6, twist: 0.9, arm: 1, lift: 0.95, lean: 0.035, line: 0.25 }, chu: { cheer: 0.32, hip: 0.62, twist: 1, arm: 1.15, lift: 1.05, lean: 0.03, pace: 1.05, line: 0.28, curious: 1.3 },
  /** Người học việc: chân sáo, còn vụng. */ man: { cheer: 0.5, hip: 1, twist: 1.25, arm: 1.3, lift: 1.25, lean: 0.05, pace: 1.08, line: 0.35, curious: 1.6 },
  /** Bốn trưởng lão. */ coco: { cheer: 0.35, hip: 0.9, twist: 0.8, arm: 0.7, lift: 0.55, line: 0.7, pace: 0.9, curious: 0.6 }, lacthan: { cheer: 0.34, hip: 1.2, twist: 0.95, arm: 0.8, lift: 0.5, line: 0.85, pace: 0.92, curious: 0.8 }, nude: { cheer: -0.2, hip: 0.9, twist: 0.95, arm: 0.95, lift: 0.8, line: 0.5, curious: 0.6 }, loitrach: { cheer: -0.3, hip: 0.55, twist: 0.8, arm: 0.9, lift: 0.85, lean: 0.03, line: 0.2, pace: 0.95, curious: 0.6 },
};
/** Phong thái của người có tệp đầu `head`, hơi khác nhau theo hạt giống. */
export function manner(head: string, seed: number): Manner { const m = { ...plain, ...LIST[head.slice(head.lastIndexOf('/') + 1).replace(/-dau$/, '')] }, k = (n: number) => 1 + 0.10 * Math.sin(seed * 57.3 + n * 2.1); m.hip *= k(1); m.twist *= k(2); m.arm *= k(3); m.pace *= 1 + (k(4) - 1) * 0.5; return m; }
export const usual: Manner = plain;
