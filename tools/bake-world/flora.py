"""Cắt nền ảnh hoa lá và xếp vào một tấm: flora.jpg (màu) và flora-a.jpg (độ trong)."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); load = lambda f: compile(open(os.path.join(HERE, f), encoding='utf8').read(), f, 'exec')
exec(load('bake.py')); exec(load('cells.py'))
FR = {}; C, M = 512, 5; rgb = np.zeros((4 * C, 8 * C, 3), np.float32); al = np.zeros((4 * C, 8 * C), np.float32)
for name, (img, bg, thr, keep, anchor) in CELLS.items():
    if not os.path.exists(os.path.join(SRC, img + '.png')): print('thiếu', img); continue
    a = rd(img); H, W = a.shape[:2]; m = cut(a, bg, thr); x0, y0, x1, y1 = int(keep[0] * W), int(keep[1] * H), int(keep[2] * W), int(keep[3] * H)
    if name == 'fern': m &= ~((a.max(-1) < .16) & (np.arange(H)[:, None] > .6 * H))
    m[:y0] = m[y1:] = False; m[:, :x0] = m[:, x1:] = False
    # bỏ đốm lẻ: chỉ giữ vùng nối với khối chính sau khi nở nhẹ
    core = erode(m, 3); m &= dilate(flood(dilate(m, 3), core), 0)
    s = m.astype(np.float32)
    if name in MATTE:
        # tách màu lá khỏi màu nền ở từng điểm: c = a·F + (1 − a)·nền
        far = 1 - a.min(-1) if bg == 'w' else a.max(-1); conf = ((far > (.5 if bg == 'w' else .22)) & m).astype(np.float32); D = blur(far * conf, 10) / np.maximum(blur(conf, 10), 1e-4)
        k = np.clip((far - .05) / np.maximum(D * MATTE[name], .12), 0, 1) * s
        if name in SHADOW: sat = a.max(-1) - a.min(-1); k *= np.clip((sat - .07) / .12, 0, 1)
        full = blur((k > .62).astype(np.float32), 3) > .97; k = np.where(full, 1, k); base = 1. if bg == 'w' else 0.
        a = np.clip((a - (1 - k)[..., None] * base) / np.maximum(k, .3)[..., None], 0, 1); s = k
    else: s = blur(s, 1); s = np.clip((s - .5) * 2.4, 0, 1) if bg == 'w' else np.clip((s - .42) * 2.2, 0, 1)
    ys, xs = np.where(m); bx0, bx1, by0, by1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1; w, h = POS[name][2] * C - 2 * M, POS[name][3] * C - 2 * M
    if anchor == 'g':
        row = xs[ys > by1 - max(6, int(.02 * H))]; cx = (row.min() + row.max()) / 2; half = max(cx - bx0, bx1 - cx); k = min(w / (2 * half), h / (by1 - by0))
        # ảnh lệch trục: cho phép gốc lệch nhẹ để tận dụng ô
        if 2 * half > 1.18 * (bx1 - bx0): cx = (bx0 + bx1) / 2 + np.clip(cx - (bx0 + bx1) / 2, -.09 * (bx1 - bx0), .09 * (bx1 - bx0)); half = max(cx - bx0, bx1 - cx); k = min(w / (2 * half), h / (by1 - by0))
        ox, oy = M + w / 2 - cx * k, M + h - by1 * k
    elif anchor == 't': k = min(w / (bx1 - bx0), h / (by1 - by0)); kx = w / (bx1 - bx0); k = kx if name in ('wisteria', 'ivy') else k; ox, oy = M + w / 2 - (bx0 + bx1) / 2 * k, M - by0 * k
    else: k = min(w / (bx1 - bx0), h / (by1 - by0)); ox, oy = M + w / 2 - (bx0 + bx1) / 2 * k, M + h / 2 - (by0 + by1) / 2 * k
    sc = k; nw, nh = int(round(W * k)), int(round(H * k)); pa = resize(a * s[..., None], nw, nh); sa = resize(s, nw, nh); ox, oy = int(round(ox)), int(round(oy))
    X, Y, CW, CH = POS[name][0] * C, POS[name][1] * C, POS[name][2] * C, POS[name][3] * C; tx0, ty0, tx1, ty1 = max(M, ox), max(M, oy), min(CW - M, ox + nw), min(CH - M, oy + nh)
    c = np.zeros((CH, CW, 3), np.float32); t = np.zeros((CH, CW), np.float32); c[ty0:ty1, tx0:tx1] = pa[ty0 - oy:ty1 - oy, tx0 - ox:tx1 - ox]; t[ty0:ty1, tx0:tx1] = sa[ty0 - oy:ty1 - oy, tx0 - ox:tx1 - ox]
    if name in TONE: f = TONE[name]; g = (c @ np.array([.3, .6, .1], np.float32))[..., None]; c = g + (c - g) * f[0]; c = np.power(np.clip(c / np.maximum(t, 1e-3)[..., None], 0, 1), f[1]) * np.array(f[2], np.float32) * t[..., None]
    t = np.clip(t, 0, 1); col = np.clip(c / np.maximum(t, 1e-3)[..., None], 0, 1); solid = (t > .6).astype(np.float32); col = bleed(col, solid)
    rgb[Y:Y + CH, X:X + CW] = col; al[Y:Y + CH, X:X + CW] = t; top = np.where((t > .4).sum(1) > 2)[0]; FR[name] = [round(1 - top.min() / CH, 3), round(1 - top.max() / CH, 3)]; print(f'{name:9s} phủ {t.mean():.2f} tỉ lệ {sc:.2f} dùng {FR[name]}')
wr('flora.jpg', rgb, 91); wr('flora-a.jpg', al, 90)
