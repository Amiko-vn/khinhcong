#!/usr/bin/env python3
"""Nén khối 3D (.bin) cho nhẹ đường truyền; game mở ra (`src/core/unpack.ts`) đúng từng byte như tệp gốc.
Dùng: python3 nen.py tệp.bin …        ghi đè tệp, tệp đã nén rồi thì bỏ qua; --mo thì mở ngược lại
Nhận ra các kiểu bố cục của game để chọn cách nén từng đoạn; kiểu lạ thì nén cả tệp như một đoạn."""
import sys, zlib, struct, os
import numpy as np
MAGIC = b'KNB1'
def zz(d, w): m = (1 << (8 * w)) - 1; h = 1 << (8 * w - 1); s = ((d + h) & m) - h; return ((s << 1) ^ (s >> 63)) & m
def planes(a, w): return np.frombuffer(a.astype(f'<u{w}').tobytes(), np.uint8).reshape(-1, w).T.tobytes()
def pack(raw, w, s, m):
    a = np.frombuffer(raw, f'<u{w}').astype(np.int64).reshape(-1, s)
    return planes((zz(np.diff(a, axis=0, prepend=np.zeros((1, s), np.int64)), w) if m else a).T.ravel(), w)
def cost(b): return len(zlib.compress(b, 6))
def best(raw):
    """Cách tách nào cho ra nhỏ nhất: (dữ liệu, bề rộng, số cột, kiểu)."""
    r = [(cost(raw), raw, 1, 1, 3)]
    for w in (1, 2, 4):
        if len(raw) % w: continue
        for s in (1, 2, 3, 4, 6, 8, 12):
            if (len(raw) // w) % s: continue
            for m in (0, 1): b = pack(raw, w, s, m); r.append((cost(b), b, w, s, m))
    return min(r, key=lambda x: x[0])[1:]
def u32(d, o, n=1): return struct.unpack_from(f'<{n}I', d, o)
def cuts(d):
    """Ranh giới các đoạn, theo bố cục đoán được từ kích thước tệp."""
    L = len(d)
    if L > 32:
        n, m = u32(d, 0, 2)
        if L == 32 + n * 16 + m * 4: return [32, n * 8, n * 4, n * 4, m * 4]          # shape(): thú, phe ác, đạo hữu, vật
        for w in (16, 24):                                                               # nhiều mức nối nhau: môn sinh kiểu cũ (16 byte một đỉnh), người có khung xương (24)
            o, c = 0, []
            while o + 32 < L:
                n, m = u32(d, o, 2); k = (m * 2 + 3) & ~3
                if n == 0 or o + 32 + n * w + k > L: break
                c += [32, n * 8, *[n * 4] * ((w - 8) // 4), k]; o += 32 + n * w + k
            if o == L: return c
        k, m = u32(d, 0, 2)
        if L == 8 + k * 24 + m * 8: return [8, k * 24, m * 4, m * 4]                     # xương của thú
        m = u32(d, 0)[0]
        if L == 4 + m * 8: return [4, m * 4, m * 4]                                      # xương của đầu
    return [L]
def thuc(raw, s):
    """Số thực quy về 16 bit theo từng cột: (dữ liệu, 4, số cột, 2, tham số gốc và bước)."""
    a = np.frombuffer(raw, '<f4').reshape(-1, s).astype(np.float64); lo = a.min(0); st = np.maximum(a.max(0) - lo, 1e-9) / 65535; q = np.round((a - lo) / st).astype(np.int64)
    return planes(zz(np.diff(q, axis=0, prepend=np.zeros((1, s), np.int64)), 2).T.ravel(), 2), 4, s, 2, [x for k in range(s) for x in (float(lo[k]), float(st[k]))]
def nen(d, doan=None):
    """`doan`: tự chia sẵn thành (số byte, số cột nếu là số thực được phép làm tròn 16 bit, không thì 0)."""
    parts, o = [], 0
    for n, f in doan or [(n, 0) for n in cuts(d)]: parts.append((n, *(thuc(d[o:o + n], f) if f else (*best(d[o:o + n]), [])))); o += n
    assert o == len(d); z = zlib.compressobj(9, zlib.DEFLATED, -15, 9); body = z.compress(b''.join(p[1] for p in parts)) + z.flush()
    return MAGIC + struct.pack('<II', len(d), len(parts)) + b''.join(struct.pack('<IBBBB', n, w, s, m, len(q)) for n, _, w, s, m, q in parts) + b''.join(struct.pack(f'<{len(p[5])}f', *p[5]) for p in parts) + body
def mo(d):
    if d[:4] != MAGIC: return d
    size, k = u32(d, 4, 2); H = [struct.unpack_from('<IBBBB', d, 12 + i * 8) for i in range(k)]; h = 12 + k * 8; par = []
    for n, w, s, m, q in H: par.append(np.frombuffer(d, '<f4', q, h)); h += q * 4
    src = np.frombuffer(zlib.decompress(d[h:], -15), np.uint8); at, out = 0, []
    for (n, w, s, m, q), P in zip(H, par):
        if m == 3: out.append(src[at:at + n].tobytes()); at += n; continue
        c = n // w; b = 2 if m == 2 else w; x = sum(src[at + i * c:at + (i + 1) * c].astype(np.int64) << (8 * i) for i in range(b)); at += c * b
        if m: x = (x >> 1) ^ -(x & 1)
        a = x.reshape(s, -1).T
        if m: a = np.cumsum(a, 0)
        out.append((P[0::2] + (a & 65535) * P[1::2]).astype('<f4').tobytes() if m == 2 else (a & ((1 << (8 * w)) - 1)).astype(f'<u{w}').tobytes())
    return b''.join(out)
if __name__ == '__main__':
    A = sys.argv[1:]; nguoc = '--mo' in A; t0 = t1 = 0
    for f in [a for a in A if a != '--mo']:
        d = open(f, 'rb').read()
        if nguoc: open(f, 'wb').write(mo(d)); continue
        if d[:4] == MAGIC: continue
        e = nen(d); assert mo(e) == d, f; t0 += len(d); t1 += len(e); open(f, 'wb').write(e); print(f'{os.path.basename(f):24s} {len(d):9,d} -> {len(e):9,d}')
    if t0: print(f'tong {t0 / 1e6:.2f} -> {t1 / 1e6:.2f} MB')
