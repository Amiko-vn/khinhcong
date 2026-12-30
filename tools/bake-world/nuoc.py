"""Ảnh nước bắn dưới chân: hai ô 512 × 384 đặt cạnh nhau, một kênh vừa là độ sáng vừa là độ trong. Mặt nước nằm ở 0,115 chiều cao ô, gốc tia nước ở `LEFT` chiều rộng (xem src/core/spray.ts)."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); exec(compile(open(os.path.join(HERE, 'bake.py'), encoding='utf8').read(), 'bake.py', 'exec'))
W, H, step = 512, 384, lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); out = np.zeros((H, 2 * W), np.float32)
for i, (img, base, root, half) in enumerate([('n_toe_21', 684, 680, 150), ('n_toe_22', 692, 600, 170)]):
    a = rd(img).max(-1); h, w = a.shape; y, x = np.mgrid[0:h, 0:w].astype(np.float32); a = np.clip((a - .075) / .86, 0, 1) # bỏ nền đen lấm tấm
    a *= step(0, 130, x) * step(0, 130, w - 1 - x) * step(0, 60, y) # ra tới mép ô thì tan hẳn
    d = np.abs(x - root); low = step(base - 130, base - 60, y); a *= 1 - low * step(half * .8, half * 1.5, d) # dải bọt dẹt hai bên gốc: dựng đứng lên trông như một vạch kẻ ngang
    a *= 1 - step(base - 44 + 30 * step(half, 0, d), base + 6, y) # gốc tia tan vào mặt nước, giữa chìm sâu hơn hai bên
    k = np.roll(a, round((1 - .115) * h) - base, 0); out[:, i * W:(i + 1) * W] = resize(k, W, H); print(img, f'phủ {k.mean():.3f}')
wr('nuoc.jpg', out, 88)
