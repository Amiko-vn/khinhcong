#!/usr/bin/env python3
"""Đổi ảnh của game sang AVIF cho nhẹ (chừng nửa tới một phần ba JPEG). Cần Python của Blender (numpy, OpenImageIO).
  anh.py mau  a.jpg …      ảnh màu                      -> a.avif
  anh.py noi  a-n.jpg …    vân nổi                      -> a-n.avif: hai tấm xám đứng cạnh nhau (nghiêng ngang, nghiêng dọc), chiều thứ ba game tính lại
  anh.py bong a …          a.jpg + a-a.jpg (độ phủ)     -> a.avif + a-a.avif (xám)
  anh.py xap  a …          a.jpg + a-h.jpg + a-n.jpg    -> a.avif, a-h.avif (độ cao), a-n.avif (hai chiều nghiêng), a-b.avif (bóng khe, cỡ một nửa)
  anh.py noib a …          a-n.jpg có kênh ba là bóng khe -> a-n.avif, a-b.avif
  anh.py xam  a.jpg …      ảnh một kênh                 -> a.avif xám
  anh.py lop  a.jpg …      ba kênh là ba số liệu riêng  -> a.avif: ba tấm xám đứng cạnh nhau
Nén màu kiểu thường làm hỏng vân nổi (lệch tới 5 độ), nên mọi thứ không phải màu đều tách ra tấm xám.
Thêm --q 80 để đổi mức nén (mặc định 75). Ảnh gốc giữ lại; đổi xong thì tự xoá khỏi public."""
import sys, os, numpy as np, OpenImageIO as oiio
from concurrent.futures import ThreadPoolExecutor
def doc(f): b = oiio.ImageBuf(f); assert not b.has_error, b.geterror(); return b.get_pixels(oiio.UINT8)
def ghi(f, a, q):
    if a.ndim == 2: a = a[..., None]
    h, w, c = a.shape; s = oiio.ImageSpec(w, h, c, oiio.UINT8); s.attribute('Compression', f'avif:{q}'); s.attribute('oiio:ColorSpace', 'sRGB'); b = oiio.ImageBuf(s); b.set_pixels(oiio.ROI(0, w, 0, h, 0, 1, 0, c), np.ascontiguousarray(a)); assert b.write(f, oiio.UINT8), b.geterror()
def nua(a): b = a.astype(np.uint16); return ((b[::2, ::2] + b[1::2, ::2] + b[::2, 1::2] + b[1::2, 1::2] + 2) >> 2).astype(np.uint8)
def kb(*l): return sum(os.path.getsize(f) for f in l) / 1024
def lam(kieu, f, q):
    if kieu == 'mau': ra = [f[:f.rindex('.')] + '.avif']; ghi(ra[0], doc(f)[..., :3], q); vao = [f]
    elif kieu == 'noi': a = doc(f); ra = [f[:f.rindex('.')] + '.avif']; ghi(ra[0], np.concatenate([a[..., 0], a[..., 1]], 1), q); vao = [f]
    elif kieu == 'bong': vao = [f + '.jpg', f + '-a.jpg']; ra = [f + '.avif', f + '-a.avif']; ghi(ra[0], doc(vao[0])[..., :3], q); ghi(ra[1], doc(vao[1])[..., 0], q - 10)
    elif kieu == 'lop': a = doc(f); ra = [f[:f.rindex('.')] + '.avif']; ghi(ra[0], np.concatenate([a[..., k] for k in range(3)], 1), q - 13); vao = [f]
    elif kieu == 'xap':
        vao = [f + '.jpg', f + '-h.jpg', f + '-n.jpg']; ra = [f + '.avif', f + '-h.avif', f + '-n.avif', f + '-b.avif']; n = doc(vao[2]); ghi(ra[0], doc(vao[0])[..., :3], q); ghi(ra[1], doc(vao[1])[..., 0], q - 20)
        ghi(ra[2], np.concatenate([n[..., 0], n[..., 1]], 1), q - 8); ghi(ra[3], nua(n[..., 2]), q - 15)
    elif kieu == 'noib': a = doc(f + '-n.jpg'); ra = [f + '-n.avif', f + '-b.avif']; ghi(ra[0], np.concatenate([a[..., 0], a[..., 1]], 1), q); ghi(ra[1], nua(a[..., 2]), q - 15); vao = [f + '-n.jpg']
    elif kieu == 'xam': ra = [f[:f.rindex('.')] + '.avif']; ghi(ra[0], doc(f)[..., 0], q); vao = [f]
    print(f'{os.path.basename(f):22s} {kb(*vao):7.0f} -> {kb(*ra):6.0f} KB', flush=True); return kb(*vao), kb(*ra)
if __name__ == '__main__':
    A = sys.argv[1:]; q = 75
    if '--q' in A: i = A.index('--q'); q = int(A[i + 1]); del A[i:i + 2]
    with ThreadPoolExecutor(4) as x: r = list(x.map(lambda f: lam(A[0], f, q), A[1:]))
    print(f'tong {sum(a for a, _ in r) / 1024:.2f} -> {sum(b for _, b in r) / 1024:.2f} MB')
