/** Mở các tệp đóng gói của game (`tools/pack/`). Không dính tới three, để luồng nền nào cũng dùng được. */

/** Khối 3D nén gọn: 'KNB1', dài bao nhiêu byte khi mở ra, số đoạn, rồi mỗi đoạn 8 byte (dài, bề rộng một số, mấy số một hàng, kiểu, số tham số); tham số; cuối cùng là một luồng deflate.
 *  Kiểu 0: tách lớp byte; 1: ghi hiệu với hàng trước rồi tách lớp byte; 2: số thực đã quy về 16 bit (tham số: gốc và bước của từng cột); 3: để nguyên. */
const MAGIC = 0x31424e4b;
async function inflate(b: Uint8Array): Promise<Uint8Array> { return new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
/** Tệp thường thì trả lại y nguyên. */
export async function unwrap(buf: ArrayBuffer): Promise<ArrayBuffer> {
  if (buf.byteLength < 12 || new DataView(buf).getUint32(0, true) !== MAGIC) return buf;
  const v = new DataView(buf), size = v.getUint32(4, true), k = v.getUint32(8, true), out = new ArrayBuffer(size); let h = 12 + k * 8, o = 0;
  const parts = Array.from({ length: k }, (_, i) => { const a = 12 + i * 8, n = v.getUint32(a, true), w = v.getUint8(a + 4), s = v.getUint8(a + 5), m = v.getUint8(a + 6), q = v.getUint8(a + 7), par = Array.from({ length: q }, (_, j) => v.getFloat32(h + j * 4, true)); h += q * 4; return { n, w, s, m, par }; });
  const src = await inflate(new Uint8Array(buf, h)); let at = 0;
  for (const { n, w, s, m, par } of parts) {
    if (m === 3) { new Uint8Array(out, o, n).set(src.subarray(at, at + n)); at += n; o += n; continue; }
    const c = n / w, rows = c / s, V = m === 2 ? new Float32Array(out, o, c) : w === 1 ? new Uint8Array(out, o, c) : w === 2 ? new Uint16Array(out, o, c) : new Uint32Array(out, o, c), b = m === 2 ? 2 : w, A = src.subarray(at, at + c), B = b > 1 ? src.subarray(at + c, at + 2 * c) : null, C = b > 2 ? src.subarray(at + 2 * c, at + 3 * c) : null, D = b > 2 ? src.subarray(at + 3 * c, at + 4 * c) : null;
    for (let q = 0, i = 0; q < s; q++) { let p = 0; for (let r = 0, j = q; r < rows; r++, i++, j += s) {
      let x = A[i]; if (B) x |= B[i] << 8; if (C) x |= (C[i] << 16) | (D![i] << 24);
      if (m) { x = (x >>> 1) ^ -(x & 1); p = (p + x) | 0; x = p; } V[j] = m === 2 ? par[q * 2] + (x & 65535) * par[q * 2 + 1] : x;
    } }
    at += c * b; o += n;
  }
  return out;
}

/** Mạng chập chờn làm rớt một tệp thì tự tải lại vài lần, lần sau đợi lâu hơn lần trước; thiếu tệp thật (404…) thì báo ngay. */
const TRIES = [250, 700, 1600, 3200];
export async function read<K extends 'blob' | 'arrayBuffer'>(url: string, as: K): Promise<K extends 'blob' ? Blob : ArrayBuffer> {
  for (let i = 0; ; i++) {
    let why: unknown; try { const r = await fetch(url); if (r.ok) return await r[as]() as K extends 'blob' ? Blob : ArrayBuffer; why = r.status; } catch (e) { why = e; }
    if (typeof why === 'number' && why < 500 && why !== 408 && why !== 429) throw new Error(`${url}: ${why}`); if (i >= TRIES.length) throw new Error(`${LOST}: ${url} (${why})`);
    await new Promise(f => setTimeout(f, TRIES[i] * (0.7 + 0.6 * Math.random())));
  }
}
/** Mở đầu câu lỗi khi mạng rớt hẳn, để trang chủ báo đúng lý do. */
export const LOST = 'Mất mạng';
const bitmap = async (url: string, flip: boolean) => createImageBitmap(await read(url, 'blob'), { imageOrientation: flip ? 'flipY' : 'from-image', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
/** Lấy điểm ảnh, từng dải một cho đỡ tốn bộ nhớ: `put(dữ liệu, từ hàng nào, mấy hàng)`. `k`: ảnh gốc nhỏ bằng mấy phần tấm cần có. */
function scan(b: ImageBitmap, x: number, y: number, w: number, h: number, put: (d: Uint8ClampedArray, y: number, n: number) => void, k = 1) {
  const S = 1024, c = new OffscreenCanvas(w, Math.min(S, h)), g = c.getContext('2d', { willReadFrequently: true })!; g.globalCompositeOperation = 'copy';
  for (let o = 0; o < h; o += S) { const n = Math.min(S, h - o); g.drawImage(b, x, y + o * k, w * k, n * k, 0, 0, w, n); put(g.getImageData(0, 0, w, n).data, o, n); }
}
export interface Plate { data: Uint8Array; width: number; height: number }
/** Một tệp ảnh góp vào các tấm: `rgb` thì ba kênh màu vào tấm số `rgb`; không thì là các tấm xám đứng cạnh nhau, tấm thứ i vào [tấm nào, kênh nào]. Tấm xám nhỏ hơn thì kéo giãn cho bằng. */
export interface Part { url: string; rgb?: number; to?: [number, number][] }
/** Ghép nhiều tệp thành các tấm RGBA; cỡ tính theo tệp đầu, kênh alpha không ai góp thì là 255. */
export async function plates(parts: Part[]): Promise<Plate[]> {
  const all = parts.map(p => bitmap(p.url, false)), out: Plate[] = [], has = new Set<number>(); let w = 0, h = 0; for (const a of all) a.catch(() => {});
  const plate = (i: number) => (out[i] ??= { data: new Uint8Array(w * h * 4), width: w, height: h }).data;
  for (let i = 0; i < parts.length; i++) {
    const b = await all[i], { rgb, to = [] } = parts[i]; w ||= b.width / (to.length || 1); h ||= b.height; if (rgb !== undefined) { const D = plate(rgb), a = has.has(rgb); scan(b, 0, 0, w, h, (d, y) => { if (!a) D.set(d, y * w * 4); else for (let i = 0, j = y * w * 4; i < d.length; i += 4, j += 4) { D[j] = d[i]; D[j + 1] = d[i + 1]; D[j + 2] = d[i + 2]; } }); has.add(rgb); }
    to.forEach(([p, k], c) => { const D = plate(p); if (k === 3) has.add(p); scan(b, c * b.width / to.length, 0, w, h, (d, y, n) => { for (let i = 0, j = y * w * 4 + k, m = w * n * 4; i < m; i += 4, j += 4) D[j] = d[i]; }, b.width / to.length / w); }); b.close();
  }
  out.forEach((p, i) => { if (!has.has(i)) for (let k = 3; k < p.data.length; k += 4) p.data[k] = 255; }); return out;
}
/** Ảnh vân nổi: nửa trái là độ nghiêng ngang, nửa phải là độ nghiêng dọc; chiều thứ ba tính lại từ hai chiều kia. */
async function bumps(url: string, flip: boolean) {
  const b = await bitmap(url, flip), w = b.width / 2, h = b.height, o = new ImageData(w, h), D = o.data;
  for (const k of [0, 1]) scan(b, k * w, 0, w, h, (d, y, n) => { for (let i = 0, j = y * w * 4 + k, m = w * n * 4; i < m; i += 4, j += 4) D[j] = d[i]; }); b.close();
  for (let i = 0; i < D.length; i += 4) { const x = D[i] / 127.5 - 1, y = D[i + 1] / 127.5 - 1; D[i + 2] = 127.5 + 127.5 * Math.sqrt(Math.max(0, 1 - x * x - y * y)); D[i + 3] = 255; }
  return createImageBitmap(o, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}
export type Ask = { kind: 'bytes'; url: string } | { kind: 'photo'; url: string; flip: boolean } | { kind: 'bumps'; url: string; flip: boolean } | { kind: 'plates'; parts: Part[] };
export async function answer(q: Ask): Promise<unknown> {
  switch (q.kind) { case 'bytes': return unwrap(await read(q.url, 'arrayBuffer')); case 'photo': return bitmap(q.url, q.flip); case 'bumps': return bumps(q.url, q.flip); case 'plates': return plates(q.parts); }
}
