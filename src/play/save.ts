/** Tiến độ người chơi, nằm trong bộ nhớ của trình duyệt. Hỏng hay bị chặn thì coi như người chơi mới, game vẫn chạy.
 *  `realm`: cảnh giới thứ mấy; `power`: tu vi trong cảnh giới ấy; `veins`: linh mạch thứ i còn mấy phần linh khí, tính ở thời điểm `at` (mili giây); `slain`: ổ yêu thú thứ i tới lúc nào thì có con khác tới (mili giây).
 *  `folk`: đạo hữu thứ i đã trò chuyện mấy lần, tặng quà lần cuối lúc nào.
 *  `kin`: những linh thú đã kết duyên, `pet`: con đang đi cùng (rỗng là không có).
 *  `gone`: những miền ngoài khơi đã đặt chân tới; `aim`: miền đang nhờ chỉ đường (rỗng là để game tự chọn, `khong` là tắt mốc).
 *  `seeds`: số hạt từng loài tiên thảo; `beds`: luống thứ i trồng loài nào, gieo lúc nào (0 là trống); `wild`: khóm dại thứ i bị hái lúc nào. */
export interface Save { v: 1; lesson: boolean; orbs: number[]; realm: number; power: number; veins: number[]; at: number; seeds: number[]; beds: [number, number][]; wild: number[]; slain: number[]; folk: [number, number][]; kin: string[]; pet: string; /** Trùm phe ác nào tới lúc nào thì sống lại. */ ma: Record<string, number>; gone: string[]; aim: string }

const KEY = 'dapvan.save', num = (x: unknown, lo: number, hi: number) => (typeof x === 'number' && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : lo);
export const save: Save = { v: 1, lesson: false, orbs: [], realm: 0, power: 0, veins: [], at: 0, seeds: [3, 0, 0, 0, 0], beds: [], wild: [], slain: [], folk: [], kin: [], pet: '', ma: {}, gone: [], aim: '' };
try {
  const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  save.lesson = s.lesson === true; if (Array.isArray(s.orbs)) save.orbs = s.orbs.filter((x: unknown) => Number.isInteger(x));
  save.realm = Math.floor(num(s.realm, 0, 9)); save.power = num(s.power, 0, 1e6); save.at = num(s.at, 0, 1e15); if (Array.isArray(s.veins)) save.veins = s.veins.map((x: unknown) => (typeof x === 'number' ? num(x, 0, 1) : 1));
  const now = Date.now(); if (Array.isArray(s.seeds)) save.seeds = save.seeds.map((_, i) => Math.floor(num(s.seeds[i], 0, 999)));
  if (Array.isArray(s.beds)) save.beds = Array.from({ length: Math.min(s.beds.length, 99) }, (_, i) => [Math.floor(num(s.beds[i]?.[0], 0, save.seeds.length - 1)), num(s.beds[i]?.[1], 0, now)]); if (Array.isArray(s.wild)) save.wild = Array.from({ length: Math.min(s.wild.length, 999) }, (_, i) => num(s.wild[i], 0, now));
  if (Array.isArray(s.folk)) save.folk = Array.from({ length: Math.min(s.folk.length, 99) }, (_, i) => [Math.floor(num(s.folk[i]?.[0], 0, 1e6)), num(s.folk[i]?.[1], 0, now)]);
  if (Array.isArray(s.kin)) save.kin = [...new Set<string>(s.kin.filter((x: unknown) => typeof x === 'string' && ['loc', 'loan', 'lan'].includes(x)))]; if (typeof s.pet === 'string' && save.kin.includes(s.pet)) save.pet = s.pet;
  if (s.ma && typeof s.ma === 'object') for (const k of Object.keys(s.ma).slice(0, 60)) { const t = num(s.ma[k], 0, 1e15); save.ma[k] = t > now + 36e5 ? 0 : t; }
  { const L = ['huyet', 'minh', 'bang', 'chien', 'thien']; if (Array.isArray(s.gone)) save.gone = L.filter(x => s.gone.includes(x)); if (typeof s.aim === 'string' && [...L, 'khong'].includes(s.aim)) save.aim = s.aim; }
  if (Array.isArray(s.slain)) save.slain = s.slain.map((x: unknown) => { const t = num(x, 0, 1e15); return t > Date.now() + 36e5 ? 0 : t; }); // đồng hồ máy bị vặn thì thôi, coi như đã về
  indexedDB.deleteDatabase('dapvan'); // bóng mờ của bản có đường bay (29-12-2026), nay không dùng nữa
} catch { /* dữ liệu cũ hỏng: chơi lại từ đầu */ }
export function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* trình duyệt chặn lưu trữ */ } }
