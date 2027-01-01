"""Ảnh lá cho ba miền mở đầu năm 2027: `tan` (bốn cụm tán Kiến Mộc) và `rong` (dây leo rủ, tảo bẹ, hai cây san hô quạt), mỗi tấm bốn ô. Ô xếp theo `QUARTER` trong src/world/wild/khu-look.ts: trên trái, trên phải, dưới trái, dưới phải; riêng ô rong lại chia bốn phiến đứng cạnh nhau.
Dùng: python3 tan.py <thư mục tranh> <nơi ra> [tan|rong], rồi `tools/pack/anh.py bong tan rong`."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); load = lambda f: compile(open(os.path.join(HERE, f), encoding='utf8').read(), f, 'exec')
exec(load('bake.py'))
C, M = 1024, 8
def o(n, how, soft, box=None, dye=None):
    """Một ô: tách lá khỏi nền trắng (c = a·F + (1 − a)·trắng), cắt sát, đặt vào ô. `how`: 'g' gốc nằm mép dưới ('x' cũng vậy, mà giữ cả chỗ xám tối), 't' treo mép trên, 'c' giữa ô, 'l' giữa ô rồi lật trái phải; `dye`: đổi kênh đỏ với lam rồi nhân màu, san hô tím thành san hô đỏ; `soft`: màu lá đặc cỡ nào thì coi là kín."""
    a = rd(n)
    if box: q = a.shape[0]; a = a[int(box[2] * q):int(box[3] * q), int(box[0] * q):int(box[1] * q)]  # chỉ lấy một khung của tranh: trái, phải, trên, dưới (0 tới 1)
    H, W = a.shape[:2]; m = cut(a, 'w', .10, 60); far = 1 - a.min(-1); conf = ((far > .45) & m).astype(np.float32); D = blur(far * conf, 10) / np.maximum(blur(conf, 10), 1e-4)
    k = np.clip((far - .07) / np.maximum(D * soft, .14), 0, 1) * m; sat = a.max(-1) - a.min(-1); k *= np.clip((sat - .035) / .07, 0, 1) if how != 'x' else 1
    full = blur((k > .62).astype(np.float32), 3) > .97; k = np.where(full, 1, k).astype(np.float32); a = np.clip((a - (1 - k)[..., None]) / np.maximum(k, .3)[..., None], 0, 1)
    keep = dilate(flood(dilate(k > .35, 3), erode(k > .5, 4)), 2); k *= keep; ys, xs = np.where(k > .4); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    sub, sa = a[y0:y1, x0:x1] * k[y0:y1, x0:x1, None], k[y0:y1, x0:x1]; w = h = C - 2 * M; s = min(w / (x1 - x0), h / (y1 - y0)) if how in 'gx' else None
    nw, nh = (int((x1 - x0) * s), int((y1 - y0) * s)) if s else (w, h); ox, oy = M + (w - nw) // 2, M + h - nh; c = np.zeros((C, C, 3), np.float32); t = np.zeros((C, C), np.float32); c[oy:oy + nh, ox:ox + nw] = resize(sub, nw, nh); t[oy:oy + nh, ox:ox + nw] = resize(sa, nw, nh)
    if how == 't': t[:M] = t[M]; c[:M] = c[M]  # dây treo phải liền tới mép trên
    if how == 'l': c, t = c[:, ::-1].copy(), t[:, ::-1].copy()  # lật trái phải để có thêm một cụm khác dáng
    t = np.clip(t, 0, 1); col = bleed(np.clip(c / np.maximum(t, 1e-3)[..., None], 0, 1), (t > .6).astype(np.float32)); col = np.clip(col[..., [2, 1, 0]] * np.array(dye, np.float32), 0, 1) if dye else col; print(f'{n:12s} phủ {t.mean():.2f}'); return col, t
def blades(l):
    """Ô rong: bốn dải đứng cạnh nhau, mỗi dải là một phiến tảo bẹ đã duỗi thẳng, thon ở gốc và ngọn. `l`: (tranh, x của gân giữa ở hàng trên, ở hàng dưới, hàng trên, hàng dưới), tính theo phần của khung tranh."""
    col, al, W = np.zeros((C, C, 3), np.float32), np.zeros((C, C), np.float32), C // len(l)
    for i, (n, xa, xb, ya, yb) in enumerate(l):
        a = rd(n); H, Q = a.shape[:2]; m = (1 - a.min(-1) > .30).astype(np.float32); ys = np.arange(int(ya * H), int(yb * H)); L, R = [], []
        for y in ys:
            c = int((xa + (xb - xa) * (y / H - ya) / (yb - ya)) * Q); r = m[y] > .5; j = k = c
            while j > 0 and r[j - 1]: j -= 1
            while k < Q - 1 and r[k + 1]: k += 1
            L.append(j); R.append(k); m[y, :j] = m[y, k + 1:] = 0  # bỏ phiến bên cạnh
        f = lambda v: np.convolve(np.pad(np.array(v, np.float32), 60, mode='edge'), np.ones(121) / 121, 'valid'); l0, r0 = f(L), f(R); mid, half = (l0 + r0) / 2, np.percentile((np.array(R) - np.array(L)) / 2, 90) * 1.10  # giữ nguyên mép nhăn, chỉ duỗi thẳng
        t = 1 - (np.arange(C) + .5) / C; u = t * 2 * (len(ys) - 1); u = np.where(u > len(ys) - 1, 2 * (len(ys) - 1) - u, u)  # soi gương một lần cho đủ dài, chỗ nối liền mạch
        sm = lambda e0, e1, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - e0) / (e1 - e0), 0, 1)); wid = (.20 + .80 * sm(.0, .30, t)) * np.sqrt(np.clip((1.0 - t) / .30, 0, 1)) ** .9
        x = (np.arange(W) + .5) / W * 2 - 1; yy = np.repeat((ys[0] + u)[:, None], W, 1); xx = mid[np.clip(u.round().astype(int), 0, len(ys) - 1)][:, None] + x[None] * 1.14 * half / np.maximum(wid, .05)[:, None]
        y0, x0 = np.clip(np.floor(yy).astype(int), 0, H - 2), np.clip(np.floor(xx).astype(int), 0, Q - 2); fy, fx = np.clip(yy - y0, 0, 1), np.clip(xx - x0, 0, 1); g = lambda b: (lambda z: z if b.ndim == 3 else z[..., 0])((lambda d: d[y0, x0] * ((1 - fy) * (1 - fx))[..., None] + d[y0 + 1, x0] * (fy * (1 - fx))[..., None] + d[y0, x0 + 1] * ((1 - fy) * fx)[..., None] + d[y0 + 1, x0 + 1] * (fy * fx)[..., None])(b if b.ndim == 3 else b[..., None]))
        k = np.clip((g(blur(m, 1)) - .35) / .3, 0, 1) * (np.abs(xx - mid[np.clip(u.round().astype(int), 0, len(ys) - 1)][:, None]) < half * 1.25) * (wid > .03)[:, None]; col[:, i * W:(i + 1) * W] = g(a); al[:, i * W:(i + 1) * W] = k; print(f'{n:12s} phiến {i} rộng {half * 2 / Q:.2f} phủ {k.mean():.2f}')
    return bleed(np.clip(col, 0, 1), (al > .6).astype(np.float32)), al
def sheet(name, cells):
    q = [blades(c) if isinstance(c, list) else o(*c) for c in cells]; wr(name + '.jpg', np.concatenate([np.concatenate([q[0][0], q[1][0]], 1), np.concatenate([q[2][0], q[3][0]], 1)]), 91); al = np.concatenate([np.concatenate([q[0][1], q[1][1]], 1), np.concatenate([q[2][1], q[3][1]], 1)]); wr(name + '-a.jpg', np.repeat(al[..., None], 3, 2), 92)
if __name__ == '__main__':
    only = sys.argv[3:] or ['tan', 'rong']
    if 'tan' in only: sheet('tan', [('f_tan_1', 'c', .8), ('f_tan_2', 'c', .8), ('f_tan_3', 'c', .8), ('f_tan_2', 'l', .8)])
    if 'rong' in only: sheet('rong', [('f_day_1', 't', .8, (.04, .97, .064, .80)), [('f_tao_2', .195, .225, .24, .52), ('f_tao_2', .493, .502, .13, .47), ('f_tao_1', .560, .535, .07, .345), ('f_tao_1', .315, .36, .24, .56)], ('f_quat_1', 'g', .8, None, (1.75, 1.25, .85)), ('f_quat_2', 'g', .8)])
