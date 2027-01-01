/** Tiến độ người chơi, nằm trong bộ nhớ của trình duyệt. Hỏng hay bị chặn thì coi như người chơi mới, game vẫn chạy.
 *  `realm`: cảnh giới thứ mấy; `power`: tu vi trong cảnh giới ấy; `veins`: linh mạch thứ i còn mấy phần linh khí, tính ở thời điểm `at` (mili giây); `slain`: ổ yêu thú thứ i tới lúc nào thì có con khác tới (mili giây).
 *  `folk`: đạo hữu thứ i đã trò chuyện mấy lần, tặng quà lần cuối lúc nào.
 *  `sect`: chuyện với Quy Nhạn Kiếm Tông. `rank`: 0 khách, 1 ngoại môn, 2 nội môn, 3 chân truyền; `done`: đã xong mấy việc ở bậc này; `duty`, `data`, `got`: việc đang nhận, nhận kèm gì, làm được tới đâu; `ask`: đã đáp Vấn Tâm Thạch câu nào; `met`: đã trò chuyện mấy lần với từng người; `sword`: kiếm của đại sư huynh (0 chưa hay, 1 đang tìm, 2 đang mang về, 3 đã trả lại).
 *  `duel`: tỉ thí với từng đạo hữu: thắng mấy lần, lần được thưởng gần nhất ở cảnh giới nào (tính từ 1), lúc nào.
 *  `kin`: những linh thú đã kết duyên, `pet`: con đang đi cùng (rỗng là không có).
 *  `gone`: những miền ngoài khơi đã đặt chân tới; `aim`: miền đang nhờ chỉ đường (rỗng là để game tự chọn, `khong` là tắt mốc).
 *  `seeds`: số hạt từng loài tiên thảo; `beds`: luống thứ i trồng loài nào, gieo lúc nào (0 là trống); `wild`: khóm dại thứ i bị hái lúc nào. */
export interface Save { v: 1; lesson: boolean; orbs: number[]; realm: number; power: number; veins: number[]; at: number; seeds: number[]; beds: [number, number][]; wild: number[]; slain: number[]; folk: [number, number][]; sect: Sect; duel: Record<string, [number, number, number]>; kin: string[]; pet: string; /** Trùm phe ác nào tới lúc nào thì sống lại. */ ma: Record<string, number>; gone: string[]; aim: string; /** Đảo lẻ đã ngộ được đạo vận, ghi theo ô. */ isles: string[] }
export interface Sect { rank: number; done: number; duty: string; data: number; got: number; ask: number[]; met: Record<string, number>; sword: number }
export const outsider = (): Sect => ({ rank: 0, done: 0, duty: '', data: 0, got: 0, ask: [], met: {}, sword: 0 });

const KEY = 'dapvan.save', num = (x: unknown, lo: number, hi: number) => (typeof x === 'number' && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : lo);
export const save: Save = { v: 1, lesson: false, orbs: [], realm: 0, power: 0, veins: [], at: 0, seeds: [3, 0, 0, 0, 0], beds: [], wild: [], slain: [], folk: [], sect: outsider(), duel: {}, kin: [], pet: '', ma: {}, gone: [], aim: '', isles: [] };
try {
  const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  save.lesson = s.lesson === true; if (Array.isArray(s.orbs)) save.orbs = s.orbs.filter((x: unknown) => Number.isInteger(x));
  save.realm = Math.floor(num(s.realm, 0, 9)); save.power = num(s.power, 0, 1e6); save.at = num(s.at, 0, 1e15); if (Array.isArray(s.veins)) save.veins = s.veins.map((x: unknown) => (typeof x === 'number' ? num(x, 0, 1) : 1));
  const now = Date.now(); if (Array.isArray(s.seeds)) save.seeds = save.seeds.map((_, i) => Math.floor(num(s.seeds[i], 0, 999)));
  if (Array.isArray(s.beds)) save.beds = Array.from({ length: Math.min(s.beds.length, 99) }, (_, i) => [Math.floor(num(s.beds[i]?.[0], 0, save.seeds.length - 1)), num(s.beds[i]?.[1], 0, now)]); if (Array.isArray(s.wild)) save.wild = Array.from({ length: Math.min(s.wild.length, 999) }, (_, i) => num(s.wild[i], 0, now));
  if (Array.isArray(s.folk)) save.folk = Array.from({ length: Math.min(s.folk.length, 99) }, (_, i) => [Math.floor(num(s.folk[i]?.[0], 0, 1e6)), num(s.folk[i]?.[1], 0, now)]);
  if (s.sect && typeof s.sect === 'object') { const q = s.sect, o = save.sect; o.rank = Math.floor(num(q.rank, 0, 3)); o.done = Math.floor(num(q.done, 0, 1e6)); o.duty = typeof q.duty === 'string' ? q.duty.slice(0, 12) : ''; o.data = Math.floor(num(q.data, 0, 99)); o.got = num(q.got, 0, 1e4); o.sword = Math.floor(num(q.sword, 0, 3)); if (Array.isArray(q.ask)) o.ask = q.ask.slice(0, 3).map((x: unknown) => Math.floor(num(x, 0, 2))); if (q.met && typeof q.met === 'object') for (const k of ['yen', 'chu', 'man', 'quy']) if (q.met[k]) o.met[k] = Math.floor(num(q.met[k], 0, 1e6)); }
  if (s.duel && typeof s.duel === 'object') for (const k of ['hac', 'chu', 'lang']) if (Array.isArray(s.duel[k])) save.duel[k] = [Math.floor(num(s.duel[k][0], 0, 1e6)), Math.floor(num(s.duel[k][1], 0, 99)), num(s.duel[k][2], 0, now)];
  if (Array.isArray(s.kin)) save.kin = [...new Set<string>(s.kin.filter((x: unknown) => typeof x === 'string' && ['loc', 'loan', 'lan'].includes(x)))]; if (typeof s.pet === 'string' && save.kin.includes(s.pet)) save.pet = s.pet;
  if (s.ma && typeof s.ma === 'object') for (const k of Object.keys(s.ma).slice(0, 60)) { const t = num(s.ma[k], 0, 1e15); save.ma[k] = t > now + 36e5 ? 0 : t; }
  { const L = ['huyet', 'minh', 'bang', 'chien', 'thien']; if (Array.isArray(s.gone)) save.gone = L.filter(x => s.gone.includes(x)); if (typeof s.aim === 'string' && [...L, 'khong'].includes(s.aim)) save.aim = s.aim; }
  if (Array.isArray(s.isles)) save.isles = [...new Set<string>(s.isles.filter((x: unknown) => typeof x === 'string' && /^\d{1,2},\d{1,2}$/.test(x)))];
  if (Array.isArray(s.slain)) save.slain = s.slain.map((x: unknown) => { const t = num(x, 0, 1e15); return t > Date.now() + 36e5 ? 0 : t; }); // đồng hồ máy bị vặn thì thôi, coi như đã về
  indexedDB.deleteDatabase('dapvan'); // bóng mờ của bản có đường bay (29-12-2026), nay không dùng nữa
} catch { /* dữ liệu cũ hỏng: chơi lại từ đầu */ }
/** Đang giấu tu vi: `save.realm`, `save.power` lúc này là mức đang tỏ ra, còn tu vi thật cất ở đây. Lưu xuống máy thì luôn lưu tu vi thật, nên lỡ tắt giữa chừng cũng không mất gì. */
export const veil = { on: false, realm: 0, power: 0 };
/** Cảnh giới thật. */
export const truth = () => (veil.on ? veil.realm : save.realm);
export function store() { try { localStorage.setItem(KEY, JSON.stringify(veil.on ? { ...save, realm: veil.realm, power: veil.power } : save)); } catch { /* trình duyệt chặn lưu trữ */ } }
