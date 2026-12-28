"""Hàm dùng chung để đóng gói ảnh cho game; `flora.py`, `land.py`, `facade.py` nạp file này."""
import numpy as np, OpenImageIO as oiio
SRC, OUT = sys.argv[1:3]
def rd(n):
    b = oiio.ImageBuf(os.path.join(SRC, n + '.png')); a = np.asarray(b.get_pixels(oiio.FLOAT)); return a[..., :3].astype(np.float32)
def wr(p, a, q=90):
    a = np.clip(a, 0, 1).astype(np.float32); a = a[..., None] if a.ndim == 2 else a
    s = oiio.ImageSpec(a.shape[1], a.shape[0], a.shape[2], oiio.UINT8); s.attribute('CompressionQuality', q); s.attribute('jpeg:subsampling', '4:4:4' if a.shape[2] == 3 else '4:2:0')
    o = oiio.ImageBuf(s); o.set_pixels(o.roi, a); assert o.write(os.path.join(OUT, p)), o.geterror()
def box(a, r, wrap=False):
    if r < 1: return a
    for ax in (0, 1):
        p = [(0, 0)] * a.ndim; p[ax] = (r + 1, r); b = np.pad(a, p, mode='wrap' if wrap else 'edge'); c = np.cumsum(b.astype(np.float64), ax); n = a.shape[ax]
        hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), ax); lo = np.take(c, np.arange(0, n), ax); a = ((hi - lo) / (2 * r + 1)).astype(np.float32)
    return a
def blur(a, r, wrap=False):
    for _ in range(3): a = box(a, max(1, int(round(r / 1.7))), wrap)
    return a
def flood(cand, seed):
    m = seed & cand
    while True:
        n = m.copy()
        for _ in range(24):
            k = n.copy(); k[1:] |= n[:-1]; k[:-1] |= n[1:]; k[:, 1:] |= n[:, :-1]; k[:, :-1] |= n[:, 1:]; n = k & cand
        if (n == m).all(): return m
        m = n
def erode(m, k):
    for _ in range(k):
        n = m.copy(); n[1:] &= m[:-1]; n[:-1] &= m[1:]; n[:, 1:] &= m[:, :-1]; n[:, :-1] &= m[:, 1:]; m = n
    return m
dilate = lambda m, k: ~erode(~m, k)
def resize(a, w, h):
    H, W = a.shape[:2]; C = 1 if a.ndim == 2 else a.shape[2]
    s = oiio.ImageBuf(oiio.ImageSpec(W, H, C, oiio.FLOAT)); s.set_pixels(s.roi, a.reshape(H, W, C).astype(np.float32)); d = oiio.ImageBufAlgo.resize(s, roi=oiio.ROI(0, w, 0, h, 0, 1, 0, C), filtername='lanczos3' if w > W else 'triangle')
    r = np.asarray(d.get_pixels(oiio.FLOAT)).reshape(h, w, C); return r[..., 0] if a.ndim == 2 else r
def cut(im, bg, thr, hole=260):
    """Tách nền trắng hoặc đen; trả về mặt nạ cứng ở độ phân giải gốc."""
    lo, hi = im.min(-1), im.max(-1); sat = hi - lo
    cand = (lo > 1 - thr) & (sat < 0.05) if bg == 'w' else (hi < thr)
    seed = np.zeros(cand.shape, bool); seed[0] = seed[-1] = True; seed[:, 0] = seed[:, -1] = True
    out = flood(cand, seed)
    # lỗ hổng giữa các lá: vùng nền đủ lớn nằm bên trong
    core = erode(cand & ~out, 4); inner = flood(cand & ~out, core); return ~(out | inner)
def bleed(rgb, a):
    """Loang màu ra ngoài mép để ảnh thu nhỏ không bị viền sáng."""
    c, w = rgb * a[..., None], a.copy(); out, ow = c.copy(), w.copy()
    for r in (2, 5, 12, 30, 80):
        bc, bw = blur(c, r), blur(w, r); k = np.clip(1 - ow * 1.0001, 0, 1); f = bw > 1e-5; m = np.where(f, np.minimum(k, np.clip(bw * 40, 0, 1)), 0)
        out += np.where(f[..., None], bc / np.maximum(bw, 1e-6)[..., None], 0) * m[..., None]; ow += m
    return out / np.maximum(ow, 1e-6)[..., None]

def tileable(a, band=200):
    """Khép mép ảnh theo đường nối ít lộ nhất (quy hoạch động), trộn mềm vài điểm quanh đường nối."""
    for ax in (1, 0):
        b = a if ax == 1 else a.transpose(1, 0, 2); W = b.shape[1]; L, R = b[:, :band], b[:, W - band:]
        d = blur(((L - R) ** 2).sum(-1), 2); mid = np.abs(np.arange(band) - band / 2) / (band / 2); d = d + 0.02 * mid ** 4 + 10 * (mid > .93); n = d.shape[0]
        # đường nối khép kín theo chiều dọc: chạy hai vòng rồi lấy đoạn giữa
        D = np.concatenate([d, d, d]); C = D.copy()
        for i in range(1, len(D)):
            p = np.pad(C[i - 1], 1, constant_values=1e9); C[i] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
        k = int(C[-1].argmin()); path = [k]
        for i in range(len(D) - 2, -1, -1):
            lo = max(0, k - 1); k = lo + int(C[i, lo:k + 2].argmin()); path.append(k)
        path = np.array(path[::-1])[n:2 * n]; m = (np.arange(band)[None] >= path[:, None]).astype(np.float32); m = blur(m, 5)[..., None]
        b = np.concatenate([R * (1 - m) + L * m, b[:, band:W - band]], 1); a = b if ax == 1 else b.transpose(1, 0, 2)
    return a
def flatten(a, r, k=1.0):
    """Bỏ mảng sáng tối lớn để ảnh lặp không lộ ô."""
    l = blur(a, r, True); return np.clip(a * (a.mean((0, 1)) / np.maximum(l, .02)) ** k, 0, 1)
def relief(a, gain, r=(1, 4, 14), w=(.35, .4, .25), inv=False):
    """Độ cao ước lượng từ độ sáng ở nhiều cỡ; trả về cao độ, pháp tuyến và độ khuất."""
    g = a @ np.array([.3, .6, .1], np.float32); h = np.zeros_like(g)
    for q, k in zip(r, w): s = blur(g, q, True); b = blur(g, q * 5, True); d = s - b; h += k * d / (d.std() + 1e-5)
    if inv: h = -h
    h = np.tanh(h * .75) * .5 + .5; s = blur(h, 1, True); dx = (np.roll(s, -1, 1) - np.roll(s, 1, 1)) * gain; dy = (np.roll(s, -1, 0) - np.roll(s, 1, 0)) * gain; l = np.sqrt(dx * dx + dy * dy + 1)
    ao = np.clip(1 - np.clip(blur(h, 9, True) - h, 0, 1) * 1.7, 0, 1); return h, np.stack([-dx / l * .5 + .5, -dy / l * .5 + .5, ao], -1)
def tint(a, mean, k=1.0):
    """Đưa màu trung bình về `mean` (sRGB) mà giữ nguyên vân."""
    m = a.mean((0, 1)); return np.clip(a * (1 - k + k * np.array(mean, np.float32) / m), 0, 1)
N = 1024
def layer(img, mean=None, k=1., fl=60, fk=.8, band=200, gain=3., inv=False, sat=1., con=1., size=N):
    a = rd(img); a = flatten(a, fl, fk) if fk else a; a = tileable(a, band); a = resize(a, size, size) if a.shape[:2] != (size, size) else a
    if sat != 1: g = a.mean(-1, keepdims=True); a = np.clip(g + (a - g) * sat, 0, 1)
    if con != 1: m = a.mean((0, 1)); a = np.clip(m + (a - m) * con, 0, 1)
    if mean is not None: a = tint(a, mean, k)
    h, n = relief(a, gain, inv=inv); return a, h, n
