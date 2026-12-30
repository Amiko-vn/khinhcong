import * as THREE from 'three';
import { answer, type Ask, type Part, type Plate } from './unpack';

/** Mọi tệp trong `public` đi qua đây: tải, mở gói, giải mã đều ở luồng nền, game chỉ nhận thành phẩm. Đường dẫn tính từ gốc trang, ví dụ `beast/ho.bin`. */
const BASE = new URL(import.meta.env.BASE_URL, document.baseURI).href, CREW = 3;
interface Hand { w: Worker; busy: number }
let crew: Hand[] | null = null, next = 0; const jobs = new Map<number, { ok: (r: unknown) => void; no: (e: Error) => void; q: Ask; h: Hand }>();
function hire(): Hand[] {
  try { return Array.from({ length: CREW }, () => { const h: Hand = { w: new Worker(new URL('./crew.ts', import.meta.url), { type: 'module' }), busy: 0 };
    h.w.onmessage = (e: MessageEvent<{ id: number; r?: unknown; e?: string }>) => { const j = jobs.get(e.data.id); if (!j) return; jobs.delete(e.data.id); h.busy--; if (e.data.e) j.no(new Error(e.data.e)); else j.ok(e.data.r); };
    h.w.onerror = () => { crew = []; for (const [id, j] of jobs) if (j.h === h) { jobs.delete(id); answer(j.q).then(j.ok, j.no); } }; /* trình duyệt không cho chạy luồng nền: làm tại chỗ */ return h; }); } catch { return []; }
}
function ask<T>(q: Ask): Promise<T> {
  crew ??= hire(); if (!crew.length) return answer(q) as Promise<T>; const h = crew.reduce((a, b) => (b.busy < a.busy ? b : a)), id = next++; h.busy++;
  return new Promise<T>((ok, no) => { jobs.set(id, { ok: ok as (r: unknown) => void, no, q, h }); h.w.postMessage({ id, q }); });
}
/** Khối 3D hay bảng số, nén hay chưa nén đều đọc được. */
export const bytes = (f: string) => ask<ArrayBuffer>({ kind: 'bytes', url: BASE + f });
/** Ảnh màu; `flip`: lật cho hàng dưới cùng thành v = 0 như ảnh thường của three. */
export const photo = (f: string, flip = true) => ask<ImageBitmap>({ kind: 'photo', url: BASE + f, flip });
/** Ảnh vân nổi đóng gói hai lớp xám cạnh nhau (`-n.avif`, `_n.avif`); đuôi khác thì là ảnh thường. */
export const bumps = (f: string, flip = true) => (/[-_]n\.avif$/.test(f) ? ask<ImageBitmap>({ kind: 'bumps', url: BASE + f, flip }) : photo(f, flip));
/** Ghép nhiều tệp (màu, độ cao, vân nổi…) thành các tấm điểm ảnh RGBA. */
export const plates = (parts: Part[]) => ask<Plate[]>({ kind: 'plates', parts: parts.map(p => ({ ...p, url: BASE + p.url })) });

/** Ảnh đã giải mã sẵn, đưa lên card kiểu nhẹ: màu để nguyên mã sRGB, tới lúc vẽ mới giải (three tự lo, như ảnh của phim). Gửi kiểu card tự giải mã thì một tấm 2048 giữ khung hình gần 50 mili giây. */
export class Print extends THREE.Texture {
  isVideoTexture = false;
  constructor(b: ImageBitmap, color: boolean) { super(b); this.flipY = false; this.anisotropy = 8; if (color) { this.colorSpace = THREE.SRGBColorSpace; this.isVideoTexture = true; } this.needsUpdate = true; }
  update() {}
}
/** Ảnh một điểm, đứng tạm lúc ảnh thật chưa tải: chất liệu có đủ ảnh thì chương trình vẽ dịch sẵn được từ lúc nạp game. */
export const blank = (color: boolean) => new Print(new ImageData(new Uint8ClampedArray([128, 128, 255, 255]), 1, 1) as unknown as ImageBitmap, color);
/** Ảnh nạp trước khi vào chơi: để card tự giải mã màu, lặp theo hai chiều. */
export function print(b: ImageBitmap, color = false) { const t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (color) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
const wait = new Set<Promise<unknown>>();
/** Ghi tên một món đang tải; `settled` đợi cho hết. */
export const pending = (p: Promise<unknown>) => { const q = p.catch(e => console.warn(e)).finally(() => wait.delete(q)); wait.add(q); };
export const settled = async () => { while (wait.size) await Promise.all(wait); };
/** Ảnh màu và ảnh vân nổi thành texture dùng ngay được. */
export const colour = async (f: string) => new Print(await photo(f), true);
export const relief = async (f: string) => new Print(await bumps(f), false);

const line: (() => Promise<unknown>)[] = []; let open = false, busy = false;
async function drain() { if (busy || !open) return; busy = true; for (let f = line.shift(); f; f = line.shift()) await f(); busy = false; }
/** Việc tải chưa gấp: đợi vào chơi rồi mới làm, lần lượt từng việc một. */
export const later = <T>(f: () => Promise<T>) => new Promise<T>((ok, no) => { line.push(() => f().then(ok, no)); void drain(); });
/** Nút vào chơi đã sáng: từ giờ làm các việc chưa gấp. */
export const begin = () => { open = true; void drain(); };

const pipe = new MessageChannel(), queue: (() => void)[] = []; pipe.port1.onmessage = () => queue.shift()?.();
/** Chờ khung hình kế tiếp. Trang mở sẵn ở thẻ khuất thì trình duyệt không gọi khung nào, hẹn giờ cũng ghìm còn mỗi giây một lần: lúc ấy nhường máy một nhịp bằng tin nhắn rồi làm tiếp, để chuyển sang là vào chơi được ngay. */
export const frame = () => new Promise<void>(f => { if (document.hidden) { queue.push(f); pipe.port2.postMessage(0); return; } const t = setTimeout(f, 60); requestAnimationFrame(() => { clearTimeout(t); f(); }); });
/** Nghỉ một nhịp cho thanh chờ kịp vẽ lại. */
export const paint = () => (document.hidden ? frame() : new Promise<void>(f => setTimeout(f, 16)));
let tail: Promise<void> = Promise.resolve(); const sent = new WeakSet<THREE.Texture>();
/** Đưa từng ảnh lên card: cả game xếp chung một hàng, mỗi khung hình một tấm. */
export function send(r: THREE.WebGLRenderer, list: Iterable<THREE.Texture | null | undefined>) { const mine = [...new Set(list)].filter((t): t is THREE.Texture => !!t && !sent.has(t)); return (tail = tail.then(async () => { for (const t of mine) { if (sent.has(t)) continue; sent.add(t); await frame(); r.initTexture(t); } }).catch(e => console.warn(e))); }
