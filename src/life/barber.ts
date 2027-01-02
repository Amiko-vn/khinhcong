import { comb, type Order, type Tuft } from './comb';

/** Luồng nền chuyên chải tóc cho đạo hữu, để lúc có người mới tới gần game không khựng. */
self.onmessage = async (e: MessageEvent<{ id: number; q: Order }>) => {
  const { id, q } = e.data, to = self as unknown as Worker; try { const r: Tuft[] = await comb(q, async () => {}); to.postMessage({ id, r }, r.flatMap(t => [t.i.buffer as ArrayBuffer, ...t.lay.map(l => l[1].buffer as ArrayBuffer)])); } catch (x) { to.postMessage({ id, e: String(x) }); }
};
