"""Ảnh công trình: 0 đá phiến, 1 vữa, 2 gỗ sơn, 3 ngói xám, 4 ngói lưu ly, 5 cửa, 6 xà vẽ hoa văn (4 dải), 7 phù điêu, 8 sân lát."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); load = lambda f: compile(open(os.path.join(HERE, f), encoding='utf8').read(), f, 'exec')
exec(load('bake.py'))
S = 1024
def samp(a, x, y):
    H, W = a.shape[:2]; x = np.clip(x, 0, W - 1.001); y = np.clip(y, 0, H - 1.001); i = x.astype(int); j = y.astype(int); u = (x - i)[..., None]; v = (y - j)[..., None]
    return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v
def roof(n, yt, yb, top, bot, k0, sat=None, gain=1.0, lum=None):
    a = rd(n); g = blur(a @ np.array([.3, .6, .1], np.float32), 2); top, bot = np.array(top, float), np.array(bot, float); w = np.median(np.diff(top)) * .24
    ys = np.linspace(yt, yb, 200)
    def score(t, b):
        x = t + (b - t) * (ys - yt) / (yb - yt); s = 1 + (ys - yt) / (yb - yt) * .27; f = lambda o: samp(g[..., None], x + o * s, ys)[..., 0].mean()
        return f(0) + .5 * (f(-w * .5) + f(w * .5)) - (f(-w * 1.25) + f(w * 1.25)) - abs(f(-w) - f(w)) * .6
    for k in range(len(top)):
        best = max(((score(top[k] + i, bot[k] + j), i, j) for i in range(-9, 10) for j in range(-9, 10))); top[k] += best[1]; bot[k] += best[2]
    print(n, 'tâm trên', top.astype(int), 'dưới', bot.astype(int))
    # duỗi phối cảnh: mỗi ống ngói thẳng đứng, khoảng cách đều nhau, chiều dọc đúng tỉ lệ
    s0 = np.diff(top).mean(); s1 = np.diff(bot).mean(); m = (s1 - s0) / (yb - yt); N = 8; px = S // N
    ul = (yb - yt) / (s0 + s1) * 2 * 1.15; tall = int(round(ul * px))
    vv = np.linspace(0, 1, tall); ss = 1 / (1 / s0 - vv * (1 / s0 - 1 / s1)); yy = yt + (ss - s0) / m; u = (np.arange(S) + .5) / px - .5 + k0; i = np.clip(np.floor(u).astype(int), 0, len(top) - 2); f = u - i
    r = (yy - yt) / (yb - yt); C = top[None] + (bot - top)[None] * r[:, None]; X = C[:, i] * (1 - f) + C[:, i + 1] * f; o = samp(a, X, np.repeat(yy[:, None], S, 1)); print('cao', tall, 'ống', ul)
    return o.astype(np.float32), ul
def close_v(a, h, band=70):
    """Cắt đúng h điểm theo chiều dọc rồi khép hai mép bằng đường nối ít lộ nhất."""
    best = min(range(0, a.shape[0] - h - band), key=lambda t: float(((a[t:t + band] - a[t + h:t + h + band]) ** 2).mean())); t = best; A, B = a[t:t + band], a[t + h:t + h + band]
    d = blur(((A - B) ** 2).sum(-1), 2); mid = np.abs(np.arange(band) - band / 2) / (band / 2); d = (d + .02 * mid[:, None] ** 4 + 10 * (mid[:, None] > .9)).T; C = np.concatenate([d, d, d]); D = C.copy()
    for i in range(1, len(C)): p = np.pad(C[i - 1], 1, constant_values=1e9); C[i] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
    k = int(C[-1].argmin()); path = [k]
    for i in range(len(C) - 2, -1, -1): lo = max(0, k - 1); k = lo + int(C[i, lo:k + 2].argmin()); path.append(k)
    path = np.array(path[::-1])[len(d):2 * len(d)]; m = (np.arange(band)[:, None] >= path[None]).astype(np.float32); m = blur(m, 3)[..., None]; o = a[t:t + h].copy(); o[:band] = B * (1 - m) + A * m; return o
def close_u(a, b=14):
    L, R = a[:, :b].copy(), a[:, -b:].copy(); w = (np.arange(b) + .5) / b * .5; a[:, :b] = L * (.5 + w)[None, :, None] + R[:, ::-1] * (.5 - w)[None, :, None]; a[:, -b:] = R * (1 - w)[None, :, None] + L[:, ::-1] * w[None, :, None]; return a
def tiles(n, args, rows, mean, k):
    o, ul = roof(n, *args); per = o.shape[0] / ul  # điểm ảnh trên một bước ống
    g = o @ np.array([.3, .6, .1], np.float32); tr = g[:, [int((q) * S // 8) % S for q in range(1, 8)]].mean(1); tr = tr - blur(np.repeat(tr[:, None], 3, 1), 30)[:, 1]
    ac = [(float((tr[:-t] * tr[t:]).mean()), t) for t in range(26, 60)]; p = max(ac)[1]; print('hàng ngói âm', p, 'điểm;', per)
    h = min((o.shape[0] - 90) // p, int(round(S / p))) * p; q = close_u(close_v(o, h)); q = resize(q, S, S); q = flatten(q, 150, .8); q = tint(q, mean, k)
    # độ cao: ống tròn theo giải tích, chi tiết lấy từ ảnh
    x = ((np.arange(S) + .5) / (S / 8)) % 1 - .5; R = .245; tube = np.where(np.abs(x) < R, np.sqrt(np.clip(1 - (x / R) ** 2, 0, 1)), 0) * .55; tro = np.where(np.abs(x) >= R, ((np.abs(x) - R) / (.5 - R)), 0); base = tube - .05 * tro
    _, d = relief(q, 2.0, r=(1, 3, 8)); hh, _ = relief(q, 1, r=(1, 3, 8)); base = np.repeat(base[None], S, 0) * 1.0; H = base * .8 + hh * .10; H = blur(H, 1, True)
    # đường viền ống mềm hơn để không răng cưa khi nhìn xa
    dx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 22; dy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 22; dx = np.clip(dx, -1.7, 1.7); l = np.sqrt(dx * dx + dy * dy + 1); ao = np.clip(.50 + tube[None] * 1.1 + (hh - .5) * .5, 0, 1)
    print('một ô dài', h / per, 'bước ống'); return q, H / H.max(), np.stack([-dx / l * .5 + .5, -dy / l * .5 + .5, np.broadcast_to(ao, (S, S))], -1)
def flat(n, box, gain, mean=None, k=1, r=(1, 4, 14), til=False, fl=0, inv=False):
    a = rd(n); H, W = a.shape[:2]; a = a[int(box[1] * H):int(box[3] * H), int(box[0] * W):int(box[2] * W)]
    if til: a = tileable(flatten(a, fl, .8), 150)
    a = resize(a, S, S); a = tint(a, mean, k) if mean else a; h, nn = relief(a, gain, r=r, inv=inv); return a, h, nn
if __name__ == '__main__':
    L = [layer('t_moss_341', (.56, .55, .52), .9, fl=40, fk=.95, gain=2.6, sat=.35, con=.8), layer('t_plaster_381', (.80, .775, .72), .9, fl=240, fk=.3, gain=1.6, con=1.5), layer('t_wood_391', (.42, .15, .11), .9, fl=200, fk=.6, gain=2.6)]
    L.append(tiles('b_roof_411', (100, 940, [164, 241, 315, 392, 470, 557, 633, 709, 785, 860], [76, 172, 265, 364, 463, 570, 668, 764, 857, 955], 1), 24, (.36, .375, .40), .55))
    L.append(tiles('b_roof_412', (130, 960, [234, 298, 355, 418, 477, 539, 602, 666, 731, 795], [170, 242, 323, 395, 469, 552, 621, 699, 778, 856], 1), 24, (.10, .40, .42), .45))
    L.append(flat('b_door_402', (.054, .040, .954, .958), 2.4, r=(1, 3, 9)))
    B = rd('b_beam_421'); bands = [resize(B[int(y0 * 1024):int(y1 * 1024), 6:1018], S, 256) for y0, y1 in ((.028, .168), (.218, .364), (.394, .500), (.538, .664))]; b = np.concatenate(bands); bh, bn = relief(b, 1.6, r=(1, 3, 8)); L.append((b, bh, bn))
    L.append(flat('b_rail_441', (.045, .045, .955, .955), 5.0, (.74, .73, .70), .6, r=(2, 6, 16)))
    L.append(flat('b_pave_431', (.0, .0, 1, 1), 3.0, (.52, .515, .50), .8, til=True, fl=230))
    wr('build.jpg', np.concatenate([l[0] for l in L]), 87); wr('build-h.jpg', np.concatenate([l[1] for l in L]), 80); wr('build-n.jpg', np.concatenate([l[2] for l in L]), 86)
