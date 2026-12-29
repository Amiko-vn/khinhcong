"""Cắt nền ảnh tiên thảo và xếp vào một tấm 4 × 2 ô: thao.jpg (màu) và thao-a.jpg (độ trong). Thứ tự ô khớp với HERBS trong src/play/herbs.ts, ô thứ sáu là mầm non."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); exec(compile(open(os.path.join(HERE, 'bake.py'), encoding='utf8').read(), 'bake.py', 'exec'))
# ảnh, ngưỡng tách nền, phần chiều cao giữ lại
PICK = [('h_thanh_13', .09, .985), ('h_chi_12', .17, .905), ('h_sam_13', .13, .955), ('h_hoa_13', .13, 1), ('h_lan_13', .13, .955), ('h_mam_11', .13, .97)]
C, M = 512, 5; rgb = np.zeros((2 * C, 4 * C, 3), np.float32); al = np.zeros((2 * C, 4 * C), np.float32)
for i, (img, thr, low) in enumerate(PICK):
    a = rd(img); H, W = a.shape[:2]; m = cut(a, 'w', thr); y = int(.74 * H); m[y:] &= cut(a, 'w', .45)[y:]; m[int(low * H):] = False # phần gốc tách gắt hơn để bỏ bóng đổ trên nền
    core = erode(m, 3); m &= flood(dilate(m, 3), core); s = blur(m.astype(np.float32), 1); s = np.clip((s - .5) * 2.4, 0, 1)
    ys, xs = np.where(m); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1; row = xs[ys > y1 - max(6, int(.03 * H))]; cx = float(np.median(row)); cx = (x0 + x1) / 2 + np.clip(cx - (x0 + x1) / 2, -.08 * (x1 - x0), .08 * (x1 - x0))
    half = max(cx - x0, x1 - cx); k = min((C - 2 * M) / (2 * half), (C - 2 * M) / (y1 - y0)); nw, nh = int(round(W * k)), int(round(H * k)); pa, sa = resize(a * s[..., None], nw, nh), resize(s, nw, nh); ox, oy = int(round(C / 2 - cx * k)), int(round(C - 2 - y1 * k))
    c = np.zeros((C, C, 3), np.float32); t = np.zeros((C, C), np.float32); tx0, ty0, tx1, ty1 = max(M, ox), max(M, oy), min(C - M, ox + nw), min(C, oy + nh); c[ty0:ty1, tx0:tx1] = pa[ty0 - oy:ty1 - oy, tx0 - ox:tx1 - ox]; t[ty0:ty1, tx0:tx1] = sa[ty0 - oy:ty1 - oy, tx0 - ox:tx1 - ox]
    t = np.clip(t, 0, 1); col = bleed(np.clip(c / np.maximum(t, 1e-3)[..., None], 0, 1), (t > .6).astype(np.float32)); X, Y = (i % 4) * C, (i // 4) * C; rgb[Y:Y + C, X:X + C] = col; al[Y:Y + C, X:X + C] = t; print(img, f'phủ {t.mean():.2f}')
wr('thao.jpg', rgb, 91); wr('thao-a.jpg', al, 90)
