/** Ảnh đất của các miền ngoài khơi: giải nén, trộn và thu nhỏ dần ở một luồng riêng rồi mới gửi về. Để trình duyệt tự làm ngay trong game thì khung hình đứng 60 đến 70 mili giây, vài giây sau khi vào chơi. */
export interface Level { data: Uint8Array; width: number; height: number }
export interface Soil { land: Level[]; landN: Level[]; layers: number }

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
/** Từ sáng thật về mã sRGB, tra bảng cho nhanh. */
const COD = Uint8Array.from({ length: 4096 }, (_, i) => { const c = i / 4095; return Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255); });
/** Các bậc nhỏ dần của một xấp ảnh vuông. Ảnh màu thì lấy trung bình theo độ sáng thật, để ở xa không bị tối đi. */
function shrink(data: Uint8Array, size: number, layers: number, colour: boolean): Level[] {
  const out: Level[] = [{ data, width: size, height: size }];
  for (let a = data, n = size; n > 1;) {
    const m = n >> 1, b = new Uint8Array(m * m * 4 * layers);
    for (let l = 0, o = 0; l < layers; l++) for (let y = 0; y < m; y++) for (let x = 0, i = (l * n * n + y * 2 * n) * 4, j = i + n * 4; x < m; x++, i += 8, j += 8, o += 4) {
      if (colour) for (let k = 0; k < 3; k++) b[o + k] = COD[Math.round((LIN[a[i + k]] + LIN[a[i + 4 + k]] + LIN[a[j + k]] + LIN[a[j + 4 + k]]) * 1023.75)];
      else for (let k = 0; k < 3; k++) b[o + k] = (a[i + k] + a[i + 4 + k] + a[j + k] + a[j + 4 + k] + 2) >> 2;
      b[o + 3] = (a[i + 3] + a[i + 7] + a[j + 3] + a[j + 7] + 2) >> 2;
    }
    out.push({ data: b, width: m, height: m }); a = b; n = m;
  }
  return out;
}
export async function soil(base: string): Promise<Soil> {
  const px = async (f: string) => { const r = await fetch(base + f); if (!r.ok) throw new Error(`thiếu ảnh ${f}`); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(b, 0, 0); b.close(); return x.getImageData(0, 0, c.width, c.height); };
  const [c, h, n] = await Promise.all([px('dat.jpg'), px('dat-h.jpg'), px('dat-n.jpg')]); for (let i = 0; i < c.data.length; i += 4) c.data[i + 3] = h.data[i]; // độ cao nằm ở kênh alpha của màu
  const layers = c.height / c.width, bytes = (p: ImageData) => new Uint8Array(p.data.buffer); return { land: shrink(bytes(c), c.width, layers, true), landN: shrink(bytes(n), n.width, layers, false), layers };
}
/** Nhờ một luồng riêng làm, xong thì luồng ấy nghỉ hẳn; trình duyệt không cho mở luồng thì làm tại chỗ. */
export const dig = (base: string) => new Promise<Soil>((ok, no) => {
  const here = () => void soil(base).then(ok, no); let w: Worker; try { w = new Worker(new URL('./soil.ts', import.meta.url), { type: 'module' }); } catch { here(); return; }
  w.onmessage = (e: MessageEvent<Soil | null>) => { w.terminate(); if (e.data) ok(e.data); else here(); }; w.onerror = () => { w.terminate(); here(); }; w.postMessage(base);
});
declare const WorkerGlobalScope: { new (): object; prototype: object };
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = async (e: MessageEvent<string>) => { const to = self as unknown as Worker; try { const s = await soil(e.data); to.postMessage(s, [...s.land, ...s.landN].map(l => l.data.buffer as ArrayBuffer)); } catch { to.postMessage(null); } };
