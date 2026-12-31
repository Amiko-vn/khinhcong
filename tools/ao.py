"""Đóng gói tranh thêu thành ảnh cho game: tà áo ao-1..9.jpg (bốn thân xếp ngang: trước, sau, trái, phải), áo choàng choang-3..9.jpg, gấm, pháp luân, sen, thiên nhãn, hắc động.
Tranh vẽ ra là tấm lụa hơi hình thang trên nền sáng: dò hai mép từng hàng, nắn lại thành chữ nhật rồi mới xếp.
Dùng (máy mac, cần numpy và sips): python3 tools/ao.py <thư mục tranh .png> [tên tranh thay thế, ví dụ kd_truoc=kd_truoc_2 ...]"""
import os, struct, subprocess, sys, tempfile, zlib
import numpy as np
SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'hero'); ALT = dict(a.split('=') for a in sys.argv[2:])

def load(name):
    d = open(os.path.join(SRC, ALT.get(name, name) + '.png'), 'rb').read(); w, h = struct.unpack('>II', d[16:24]); z, i = b'', 8
    while i < len(d):
        n = struct.unpack('>I', d[i:i + 4])[0]
        if d[i + 4:i + 8] == b'IDAT': z += d[i + 8:i + 8 + n]
        i += 12 + n
    return np.frombuffer(zlib.decompress(z), np.uint8).reshape(h, 1 + w * 3)[:, 1:].reshape(h, w, 3).astype(np.float32)  # bộ vẽ ghi PNG không lọc hàng

def save(name, a, q=88):
    a = np.clip(a + 0.5, 0, 255).astype(np.uint8); h, w = a.shape[:2]; ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as f: f.write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(b''.join(b'\0' + r.tobytes() for r in a), 3)) + ch(b'IEND', b''))
    p = os.path.join(OUT, name); subprocess.run(['sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', str(q), f.name, '--out', p], check=True, stdout=subprocess.DEVNULL); os.unlink(f.name); print(name, w, h, os.path.getsize(p) // 1024, 'KB')

def grid(a, X, Y):
    """Lấy mẫu song tuyến tính tại các toạ độ X, Y."""
    h, w = a.shape[:2]; X = np.clip(X, 0, w - 1.001); Y = np.clip(Y, 0, h - 1.001); x, y = X.astype(int), Y.astype(int); u, v = (X - x)[..., None], (Y - y)[..., None]
    return (a[y, x] * (1 - u) + a[y, x + 1] * u) * (1 - v) + (a[y + 1, x] * (1 - u) + a[y + 1, x + 1] * u) * v

def line(v, y):
    """Đường thẳng khớp mép vải, bỏ các hàng dò sai."""
    ok = np.ones(len(v), bool)
    for _ in range(5): k = np.polyfit(y[ok], v[ok], 1); e = np.abs(np.polyval(k, y) - v); ok = e <= max(2, np.percentile(e[ok], 80))
    return k

def flat(a, W, H, inset=0.02):
    """Nắn tấm lụa về hình chữ nhật W × H."""
    h, w = a.shape[:2]; lo, hi = a.min(2), a.max(2); bg = ((hi - lo) < 26) & (lo > 118)  # nền: xám hoặc trắng
    edge = bg[:, :3].mean() + bg[:, -3:].mean(); y = np.arange(int(h * .06), int(h * .94)); L = np.array([np.argmin(bg[r]) for r in y], float); R = np.array([w - 1 - np.argmin(bg[r, ::-1]) for r in y], float)
    if edge < 0.3: L[:] = 0; R[:] = w - 1
    l, r = line(np.minimum(L, w * .3), y), line(np.maximum(R, w * .7), y); mid = ~bg[:, int(w * .4):int(w * .6)].all(1); t, b = np.argmax(mid), h - 1 - np.argmax(mid[::-1])
    v = t + (b - t) * (0.008 + 0.984 * (np.arange(H) + .5) / H); x0, x1 = np.polyval(l, v), np.polyval(r, v); g = x1 - x0; u = inset + (1 - 2 * inset) * (np.arange(W) + .5) / W
    s = max(1, round((b - t) / H)); return sum(grid(a, x0[:, None] + g[:, None] * u, np.repeat((v + k - (s - 1) / 2)[:, None], W, 1)) for k in range(s)) / s

# lụa trắng trên nền trắng thì không dò mép được: ghi sẵn bốn góc. Trên trái, trên phải, dưới trái, dưới phải (phần bề rộng), hàng trên, hàng dưới (phần bề cao)
QUAD = {'lh_truoc': (.150, .845, .030, .975, .012, .992), 'lh_sau': (.085, .920, .050, .950, .014, .990), 'lh_ben': (.150, .850, .045, .960, .046, .853), 'lh_choang': (.060, .945, .062, .950, .050, .945),
        'hop_ben': (.020, .982, .022, .984, .014, .952)}
def quad(a, k, W, H):
    h, w = a.shape[:2]; l0, r0, l1, r1, t, b = k; v = (np.arange(H) + .5) / H; u = (np.arange(W) + .5) / W; l, r = l0 + (l1 - l0) * v, r0 + (r1 - r0) * v
    return grid(a, (l[:, None] + (r - l)[:, None] * u) * w, np.repeat((t + (b - t) * v)[:, None] * h, W, 1))
cut = lambda n, W, H: quad(load(n), QUAD[n], W, H) if n in QUAD else flat(load(n), W, H)

# áo choàng nào vẽ thành áo có tay thì cắt lấy phần thân: mép trái ở hàng trên cùng và dưới cùng, hàng trên, hàng dưới (phần của ảnh, hai bên đối xứng)
BODY = {'na_choang': (.205, .022, .075, .945)}
def body(a, k, W, H):
    h, w = a.shape[:2]; l0, l1, t, b = k; v = (np.arange(H) + .5) / H; u = (np.arange(W) + .5) / W; l = l0 + (l1 - l0) * v; return grid(a, (l[:, None] + (1 - 2 * l)[:, None] * u) * w, np.repeat((t + (b - t) * v)[:, None] * h, W, 1))

if __name__ == '__main__':
    has = lambda n: os.path.exists(os.path.join(SRC, ALT.get(n, n) + '.png'))
    for r, k in ((1, 'tc'), (2, 'kd'), (3, 'na'), (4, 'ht'), (5, 'lh'), (6, 'hop'), (7, 'dai'), (8, 'kiep'), (9, 'de')):
        if all(has(f'{k}_{s}') for s in ('truoc', 'sau', 'ben')): b = cut(k + '_ben', 512, 2048); save(f'ao-{r}.jpg', np.concatenate([cut(k + '_truoc', 512, 2048), cut(k + '_sau', 512, 2048), b, b[:, ::-1]], 1), 86)
        if has(k + '_choang'): save(f'choang-{r}.jpg', body(load(k + '_choang'), BODY[k + '_choang'], 1024, 1536) if k + '_choang' in BODY and k + '_choang' not in ALT else cut(k + '_choang', 1024, 1536), 87)
    for n in ('gam', 'phapluan', 'sen', 'thiennhan', 'phapluan5', 'phapluan6', 'phapluan7', 'phapluan8', 'phapluan9', 'hacdong'):
        if has(n): save(n + '.jpg', load(n), 86)
