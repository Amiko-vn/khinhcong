import * as THREE from 'three';
import { frame } from '../core/files';
import type { Order, Tuft } from './comb';

/** Nhận việc chải tóc: gửi sang luồng nền, trình duyệt không cho thì chải ngay tại đây, vừa làm vừa nghỉ. */
let barber: Worker | null | undefined, next = 0; const jobs = new Map<number, { ok: (t: Tuft[]) => void; q: Order }>();
async function here(q: Order) { const { comb } = await import('./comb'); let t = performance.now(); return comb(q, async () => { if (performance.now() - t > 3) { await frame(); t = performance.now(); } }); }
function hire() {
  try { const w = new Worker(new URL('./barber.ts', import.meta.url), { type: 'module' }); const redo = (id: number) => { const j = jobs.get(id); if (j) { jobs.delete(id); void here(j.q).then(j.ok); } };
    w.onmessage = (e: MessageEvent<{ id: number; r?: Tuft[]; e?: string }>) => { if (!e.data.r) { redo(e.data.id); return; } const j = jobs.get(e.data.id); jobs.delete(e.data.id); j?.ok(e.data.r); }; w.onerror = () => { barber = null; for (const id of [...jobs.keys()]) redo(id); }; return w; } catch { return null; }
}
/** Hai khối tóc của một người: nhìn gần, nhìn xa. */
export async function groom(q: Order): Promise<THREE.BufferGeometry[]> {
  if (barber === undefined) barber = hire(); const w = barber, t = w ? await new Promise<Tuft[]>(ok => { const id = next++; jobs.set(id, { ok, q }); w.postMessage({ id, q }); }) : await here(q);
  return t.map(({ lay, i }) => { const g = new THREE.BufferGeometry(); for (const [n, d, k, unit] of lay) g.setAttribute(n, new THREE.BufferAttribute(d, k, unit)); g.setIndex(new THREE.BufferAttribute(i, 1)); return g; });
}
