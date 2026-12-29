/** Tiến độ người chơi, nằm trong bộ nhớ của trình duyệt. Hỏng hay bị chặn thì coi như người chơi mới, game vẫn chạy.
 *  `realm`: cảnh giới thứ mấy; `power`: tu vi trong cảnh giới ấy; `veins`: linh mạch thứ i còn mấy phần linh khí, tính ở thời điểm `at` (mili giây); `slain`: ổ yêu thú thứ i tới lúc nào thì có con khác tới (mili giây). */
export interface Save { v: 1; lesson: boolean; orbs: number[]; realm: number; power: number; veins: number[]; at: number; slain: number[] }

const KEY = 'dapvan.save', num = (x: unknown, lo: number, hi: number) => (typeof x === 'number' && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : lo);
export const save: Save = { v: 1, lesson: false, orbs: [], realm: 0, power: 0, veins: [], at: 0, slain: [] };
try {
  const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  save.lesson = s.lesson === true; if (Array.isArray(s.orbs)) save.orbs = s.orbs.filter((x: unknown) => Number.isInteger(x));
  save.realm = Math.floor(num(s.realm, 0, 9)); save.power = num(s.power, 0, 1e4); save.at = num(s.at, 0, 1e15); if (Array.isArray(s.veins)) save.veins = s.veins.map((x: unknown) => (typeof x === 'number' ? num(x, 0, 1) : 1));
  if (Array.isArray(s.slain)) save.slain = s.slain.map((x: unknown) => { const t = num(x, 0, 1e15); return t > Date.now() + 36e5 ? 0 : t; }); // đồng hồ máy bị vặn thì thôi, coi như đã về
  indexedDB.deleteDatabase('dapvan'); // bóng mờ của bản có đường bay (29-12-2026), nay không dùng nữa
} catch { /* dữ liệu cũ hỏng: chơi lại từ đầu */ }
export function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* trình duyệt chặn lưu trữ */ } }
