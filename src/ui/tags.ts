import * as THREE from 'three';
import { clamp } from '../core/noise';
import { pierce, powerOf, titleOf, versus } from '../play/rank';
import type { World } from '../world/world';

/** Một người hay một con thú treo được bảng tên. `top`: chỗ ngay trên đầu; `rank`: cảnh giới, cách viết ở `src/play/rank.ts`; `away`: đã chết, chưa hiện thân hay chưa tải xong. */
export interface Mark { readonly name: string; /** Làm gì ở đâu; chỉ hiện ở người gần nhất. */ readonly role?: string; readonly pos: THREE.Vector3; readonly top: THREE.Vector3; readonly rank: number | undefined; readonly away: boolean }
/** Bảng tên: nhiều nhất mấy tấm một lúc; thấy kẻ địch và người quen từ bao xa (mét). */
export const TAG = { most: 8, foe: 80, folk: 46, /** Gần chừng này thì hiện thêm vai trò. */ role: 24 };
const NUM = new Intl.NumberFormat('vi-VN'); // làm sẵn một lần: toLocaleString gọi mỗi khung thì chậm
const TONES = ['nhe', 'duoi', 'ngang', 'tren', 'nguy'];
export const tint = (e: HTMLElement, tone: string) => { e.classList.remove(...TONES); e.classList.add(tone); };
/** Cảnh giới và tu vi của một người, đúng như người chơi nhìn ra: tu vi cao hơn thì đọc được hết, thấp hơn thì không nhìn thấu, chỉ còn màu chữ cho biết hơn kém. */
export const read = (rank: number) => (pierce(rank) ? `${titleOf(rank)}, tu vi ${NUM.format(powerOf(rank))}` : 'Không nhìn thấu tu vi');

/** Bảng tên và tu vi trên đầu những ai ở gần. */
export class Tags {
  private list: { e: HTMLElement; b: HTMLElement; s: HTMLElement; r: HTMLElement; m: Mark | null; clear: boolean; on: boolean; x: number; y: number; d: number }[] = []; private t = 0; private n = 0; private p = new THREE.Vector3(); private dir = new THREE.Vector3();
  constructor(before: HTMLElement, private world: World) {
    for (let i = 0; i < TAG.most; i++) { const e = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'), r = document.createElement('small'); e.className = 'tag'; e.append(b, s, r); before.before(e); this.list.push({ e, b, s, r, m: null, clear: false, on: false, x: 0, y: 0, d: 0 }); }
  }
  /** `who`: ai được treo bảng lúc này, xếp sẵn từ đáng chú ý nhất. */
  update(dt: number, cam: THREE.Camera, who: () => Mark[]) {
    if ((this.t -= dt) < 0) { this.t = 0.25; const L = who().slice(0, TAG.most); for (const t of this.list) if (t.m && !L.includes(t.m)) { t.m = null; t.clear = t.on = false; } for (const m of L) if (!this.list.some(t => t.m === m)) { const t = this.list.find(t => !t.m)!; t.m = m; t.clear = false; } }
    const first = this.list.reduce<(typeof this.list)[0] | null>((a, t) => (t.m?.role && t.on && t.d < TAG.role && (!a || t.d < a.d) ? t : a), null);
    this.n = (this.n + 1) % this.list.length; this.list.forEach((t, i) => {
      const m = t.m; if (!m || m.away || m.rank === undefined) { t.on = false; t.e.style.opacity = '0'; return; }
      const p = this.p.copy(m.top), d = p.distanceTo(cam.position); if (i === this.n) t.clear = !this.world.raycast(cam.position, this.dir.subVectors(p, cam.position).divideScalar(d), Math.max(0.1, d - 1.5)); // mỗi khung chỉ dò một bảng xem có bị núi, cây che không
      p.project(cam); const x = (p.x * 0.5 + 0.5) * innerWidth, y = (-p.y * 0.5 + 0.5) * innerHeight; t.on = t.clear && p.z < 1 && Math.abs(p.x) < 0.98 && p.y < 0.96 && p.y > -0.9; t.x = x; t.y = y; t.d = d;
      const free = t.on && !this.list.some(q => q !== t && q.on && q.d < d && Math.abs(q.x - x) < 190 && Math.abs(q.y - y) < 46); /* hai bảng đè nhau thì chỉ giữ của người đứng gần hơn */ t.e.style.opacity = free ? String(clamp((86 - d) / 22, 0, 1).toFixed(2)) : '0'; if (!t.on) return;
      t.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; const s = read(m.rank), tone = versus(m.rank).tone; if (t.b.textContent !== m.name) t.b.textContent = m.name; if (t.s.textContent !== s) t.s.textContent = s; { const r = t === first ? m.role! : ''; if (t.r.textContent !== r) t.r.textContent = r; } if (!t.e.classList.contains(tone)) tint(t.e, tone);
    });
  }
}
