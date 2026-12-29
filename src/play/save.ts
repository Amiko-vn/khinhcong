/** Tiến độ người chơi, nằm trong bộ nhớ của trình duyệt. Hỏng hay bị chặn thì coi như người chơi mới, game vẫn chạy. */
export interface Best { t: number; splits: number[] }
export interface Save { v: 1; lesson: boolean; orbs: number[]; orbTime: number; best: Record<string, Best> }

const KEY = 'dapvan.save', num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
export const save: Save = { v: 1, lesson: false, orbs: [], orbTime: 0, best: {} };
try {
  const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  save.lesson = s.lesson === true; if (num(s.orbTime)) save.orbTime = s.orbTime;
  if (Array.isArray(s.orbs)) save.orbs = s.orbs.filter(num);
  for (const [k, b] of Object.entries((s.best ?? {}) as Record<string, Best>)) if (b && num(b.t) && b.t > 0 && Array.isArray(b.splits)) save.best[k] = { t: b.t, splits: b.splits.filter(num) };
} catch { /* dữ liệu cũ hỏng: chơi lại từ đầu */ }
export function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* trình duyệt chặn lưu trữ */ } }

/** Bóng mờ nặng vài trăm KB một đường bay nên để ở IndexedDB, chỗ localStorage không đủ. */
const db = new Promise<IDBDatabase | null>(ok => {
  try { const q = indexedDB.open('dapvan', 1); q.onupgradeneeded = () => q.result.createObjectStore('ghosts'); q.onsuccess = () => ok(q.result); q.onerror = q.onblocked = () => ok(null); } catch { ok(null); }
});
export async function putBlob(key: string, data: unknown) { const d = await db; if (d) try { d.transaction('ghosts', 'readwrite').objectStore('ghosts').put(data, key); } catch { /* bỏ qua */ } }
export async function getBlob<T>(key: string): Promise<T | null> {
  const d = await db; if (!d) return null;
  return new Promise(ok => { try { const q = d.transaction('ghosts').objectStore('ghosts').get(key); q.onsuccess = () => ok((q.result as T) ?? null); q.onerror = () => ok(null); } catch { ok(null); } });
}
