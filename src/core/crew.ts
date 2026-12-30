import { answer, type Ask, type Plate } from './unpack';

/** Luồng nền chuyên tải, mở gói và giải mã cho `files.ts`. */
self.onmessage = async (e: MessageEvent<{ id: number; q: Ask }>) => {
  const { id, q } = e.data, to = self as unknown as Worker; try { const r = await answer(q), give: Transferable[] = r instanceof ArrayBuffer ? [r] : r instanceof ImageBitmap ? [r] : (r as Plate[]).map(p => p.data.buffer as ArrayBuffer); to.postMessage({ id, r }, give); } catch (x) { to.postMessage({ id, e: String(x) }); }
};
