/** Tiến độ người chơi, nằm trong bộ nhớ của trình duyệt. Hỏng hay bị chặn thì coi như người chơi mới, game vẫn chạy.
 *  `realm`: cảnh giới thứ mấy; `power`: tu vi trong cảnh giới ấy; `veins`: linh mạch thứ i còn mấy phần linh khí, tính ở thời điểm `at` (mili giây); `slain`: ổ yêu thú thứ i tới lúc nào thì có con khác tới (mili giây).
 *  `folk`: đạo hữu thứ i đã trò chuyện mấy lần, tặng quà lần cuối lúc nào.
 *  `sect`: chuyện với Quy Nhạn Kiếm Tông. `rank`: 0 khách, 1 ngoại môn, 2 nội môn, 3 chân truyền; `done`: đã xong mấy việc ở bậc này; `duty`, `data`, `got`: việc đang nhận, nhận kèm gì, làm được tới đâu; `ask`: đã đáp Vấn Tâm Thạch câu nào; `met`: đã trò chuyện mấy lần với từng người; `sword`: kiếm của đại sư huynh (0 chưa hay, 1 đang tìm, 2 đang mang về, 3 đã trả lại).
 *  `court`: chuyện ở Cửu Thiên Thiên Cung, xem `src/court/lore.ts`. `act`: tới hồi nào; `name`: tên giả; `told`: đã được giao việc; `stone`: kết quả đo linh căn; `rock`: tảng đá ở Bách Thảo Nhai (1 đã âm thầm ra tay); `leaves`: những đống lá đã quét, mỗi bit một đống; `wins`: thắng mấy trận tỷ thí; `end`: lộ tu vi lúc nào; `mercy`: xử Tiêu Cảnh Thần ra sao; `paid`: đã nhận quà một lần.
 *  `duel`: tỉ thí với từng đạo hữu: thắng mấy lần, lần được thưởng gần nhất ở cảnh giới nào (tính từ 1), lúc nào.
 *  `kin`: những linh thú đã kết duyên, `pet`: con đang đi cùng (rỗng là không có).
 *  `gone`: những miền ngoài khơi đã đặt chân tới; `aim`: miền đang nhờ chỉ đường (rỗng là để game tự chọn, `khong` là tắt mốc).
 *  `seeds`: số hạt từng loài tiên thảo; `beds`: luống thứ i trồng loài nào, gieo lúc nào (0 là trống); `wild`: khóm dại thứ i bị hái lúc nào. */
export interface Save { v: 1; lesson: boolean; orbs: number[]; realm: number; power: number; veins: number[]; at: number; seeds: number[]; beds: [number, number][]; wild: number[]; slain: number[]; folk: [number, number][]; sect: Sect; court: Court; duel: Record<string, [number, number, number]>; kin: string[]; pet: string; /** Trùm phe ác nào tới lúc nào thì sống lại. */ ma: Record<string, number>; gone: string[]; aim: string; /** Đảo lẻ đã ngộ được đạo vận, ghi theo ô. */ isles: string[]; /** Kỳ trân thứ i tới lúc nào thì có lại (mili giây). */ gems: number[] }
export interface Sect { rank: number; done: number; duty: string; data: number; got: number; ask: number[]; met: Record<string, number>; sword: number }
export const outsider = (): Sect => ({ rank: 0, done: 0, duty: '', data: 0, got: 0, ask: [], met: {}, sword: 0 });

export interface Court { act: number; name: string; told: boolean; stone: number; rock: number; leaves: number; basket: boolean; wins: number; end: string; mercy: number; paid: boolean; met: Record<string, number> }
export const guest = (): Court => ({ act: 0, name: '', told: false, stone: 0, rock: 0, leaves: 0, basket: false, wins: 0, end: '', mercy: 0, paid: false, met: {} });

const KEY = 'dapvan.save', num = (x: unknown, lo: number, hi: number) => (typeof x === 'number' && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : lo);
export const save: Save = { v: 1, lesson: false, orbs: [], realm: 0, power: 0, veins: [], at: 0, seeds: [3, 0, 0, 0, 0], beds: [], wild: [], slain: [], folk: [], sect: outsider(), court: guest(), duel: {}, kin: [], pet: '', ma: {}, gone: [], aim: '', isles: [], gems: [] };
try {
  const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  save.lesson = s.lesson === true; if (Array.isArray(s.orbs)) save.orbs = s.orbs.filter((x: unknown) => Number.isInteger(x));
  save.realm = Math.floor(num(s.realm, 0, 9)); save.power = num(s.power, 0, 1e6); save.at = num(s.at, 0, 1e15); if (Array.isArray(s.veins)) save.veins = s.veins.map((x: unknown) => (typeof x === 'number' ? num(x, 0, 1) : 1));
  const now = Date.now(); if (Array.isArray(s.seeds)) save.seeds = save.seeds.map((_, i) => Math.floor(num(s.seeds[i], 0, 999)));
  if (Array.isArray(s.beds)) save.beds = Array.from({ length: Math.min(s.beds.length, 99) }, (_, i) => [Math.floor(num(s.beds[i]?.[0], 0, save.seeds.length - 1)), num(s.beds[i]?.[1], 0, now)]); if (Array.isArray(s.wild)) save.wild = Array.from({ length: Math.min(s.wild.length, 999) }, (_, i) => num(s.wild[i], 0, now));
  if (Array.isArray(s.folk)) save.folk = Array.from({ length: Math.min(s.folk.length, 99) }, (_, i) => [Math.floor(num(s.folk[i]?.[0], 0, 1e6)), num(s.folk[i]?.[1], 0, now)]);
  if (s.sect && typeof s.sect === 'object') { const q = s.sect, o = save.sect; o.rank = Math.floor(num(q.rank, 0, 3)); o.done = Math.floor(num(q.done, 0, 1e6)); o.duty = typeof q.duty === 'string' ? q.duty.slice(0, 12) : ''; o.data = Math.floor(num(q.data, 0, 99)); o.got = num(q.got, 0, 1e4); o.sword = Math.floor(num(q.sword, 0, 3)); if (Array.isArray(q.ask)) o.ask = q.ask.slice(0, 3).map((x: unknown) => Math.floor(num(x, 0, 2))); if (q.met && typeof q.met === 'object') for (const k of ['yen', 'chu', 'man', 'quy']) if (q.met[k]) o.met[k] = Math.floor(num(q.met[k], 0, 1e6)); }
  if (s.court && typeof s.court === 'object') { const q = s.court, o = save.court; o.act = Math.floor(num(q.act, 0, 5)); o.name = typeof q.name === 'string' ? q.name.slice(0, 20) : ''; o.told = q.told === true; o.stone = Math.floor(num(q.stone, 0, 3)); o.rock = Math.floor(num(q.rock, 0, 2)); o.leaves = Math.floor(num(q.leaves, 0, 63)); o.basket = q.basket === true; o.wins = Math.floor(num(q.wins, 0, 3)); o.end = ['lo', 'kin', 'som'].includes(q.end) ? q.end : ''; o.mercy = Math.floor(num(q.mercy, 0, 2)); o.paid = q.paid === true; if (o.act > 0 && !o.name) o.act = 0; if (q.met && typeof q.met === 'object') for (const k of ['ngu', 'nghiem', 'dao', 'trieu', 'tuyet', 'phong', 'cung']) if (q.met[k]) o.met[k] = Math.floor(num(q.met[k], 0, 1e6)); }
  if (s.duel && typeof s.duel === 'object') for (const k of ['hac', 'chu', 'lang', 'trieu', 'tuyet', 'phong']) if (Array.isArray(s.duel[k])) save.duel[k] = [Math.floor(num(s.duel[k][0], 0, 1e6)), Math.floor(num(s.duel[k][1], 0, 99)), num(s.duel[k][2], 0, now)];
  if (Array.isArray(s.kin)) save.kin = [...new Set<string>(s.kin.filter((x: unknown) => typeof x === 'string' && ['loc', 'loan', 'con', 'lan', 'bho', 'tho', 'hvu', 'tuoc', 'tlong'].includes(x)))]; if (typeof s.pet === 'string' && save.kin.includes(s.pet)) save.pet = s.pet;
  if (s.ma && typeof s.ma === 'object') for (const k of Object.keys(s.ma).slice(0, 60)) { const t = num(s.ma[k], 0, 1e15); save.ma[k] = t > now + 36e5 ? 0 : t; }
  { const L = ['huyet', 'minh', 'bang', 'chien', 'thien', 'tri', 'moc', 'hai']; if (Array.isArray(s.gone)) save.gone = L.filter(x => s.gone.includes(x)); if (typeof s.aim === 'string' && [...L, 'khong'].includes(s.aim)) save.aim = s.aim; }
  if (Array.isArray(s.isles)) save.isles = [...new Set<string>(s.isles.filter((x: unknown) => typeof x === 'string' && /^\d{1,2},\d{1,2}$/.test(x)))];
  if (Array.isArray(s.gems)) save.gems = s.gems.slice(0, 60).map((x: unknown) => { const t = num(x, 0, 1e15); return t > now + 36e5 ? 0 : t; });
  if (Array.isArray(s.slain)) save.slain = s.slain.map((x: unknown) => { const t = num(x, 0, 1e15); return t > Date.now() + 36e5 ? 0 : t; }); // đồng hồ máy bị vặn thì thôi, coi như đã về
  indexedDB.deleteDatabase('dapvan'); // bóng mờ của bản có đường bay (29-12-2026), nay không dùng nữa
} catch { /* dữ liệu cũ hỏng: chơi lại từ đầu */ }
/** Đang giấu tu vi: `save.realm`, `save.power` lúc này là mức đang tỏ ra, còn tu vi thật cất ở đây. Lưu xuống máy thì luôn lưu tu vi thật, nên lỡ tắt giữa chừng cũng không mất gì. */
export const veil = { on: false, realm: 0, power: 0 };
/** Cảnh giới thật. */
export const truth = () => (veil.on ? veil.realm : save.realm);
export function store() { try { localStorage.setItem(KEY, JSON.stringify(veil.on ? { ...save, realm: veil.realm, power: veil.power } : save)); } catch { /* trình duyệt chặn lưu trữ */ } }
