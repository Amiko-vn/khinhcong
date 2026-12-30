#!/usr/bin/env python3
"""Đóng gói thân nhân vật chính: hero.glb (bản dựng ra từ Blender, để ngoài public) -> public/hero/hero.bin và sáu ảnh avif.
Dùng: python3 nguoi.py hero.glb thư-mục-public/hero   (Python của Blender)
hero.bin mở ra gồm: [dài của phần mô tả][mô tả JSON][số liệu]. Vị trí, pháp tuyến, uv làm tròn 16 bit (sai chừng ba phần trăm milimét)."""
import sys, os, json, struct, io, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import nen, anh
SO = {5120: ('i1', 1), 5121: ('u1', 1), 5122: ('<i2', 2), 5123: ('<u2', 2), 5125: ('<u4', 4), 5126: ('<f4', 4)}; COT = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
TEN = {'POSITION': 'position', 'NORMAL': 'normal', 'TEXCOORD_0': 'uv', 'JOINTS_0': 'skinIndex', 'WEIGHTS_0': 'skinWeight', 'COLOR_0': 'color'}
glb, ra = sys.argv[1:3]; d = open(glb, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; J = json.loads(d[20:20 + n]); G = 20 + n + 8
def doc(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t, w = SO[a['componentType']]; c = COT[a['type']]; o = G + v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride', 0) or w * c
    r = np.lib.stride_tricks.as_strided(np.frombuffer(d, 'u1', s * (a['count'] - 1) + w * c, o), (a['count'], w * c), (s, 1)); return r.tobytes(), t, c, a['count']
data, doan, mo_ta = [], [], {'joints': [J['nodes'][q]['name'] for q in J['skins'][0]['joints']], 'parts': []}
def bo(b, f=0): # mỗi đoạn kê cho chẵn 4 byte
    b += b'\0' * (-len(b) % 4); o = sum(map(len, data)); data.append(b); doan.append((len(b), f)); return o
mo_ta['inverses'] = bo(doc(J['skins'][0]['inverseBindMatrices'])[0])
for x in J['nodes']:
    if 'mesh' not in x: continue
    p, = J['meshes'][x['mesh']]['primitives']; A = {}; dau = 'Face' == x['name']
    for k, i in p['attributes'].items(): b, t, c, m = doc(i); A[TEN[k]] = [t[-2:], c, m, bo(b, c if t == '<f4' else 0)]
    b, t, c, m = doc(p['indices']); mo_ta['parts'].append({'name': x['name'], 'attrs': A, 'index': [t[-2:], m, bo(b)]})
h = json.dumps(mo_ta, separators=(',', ':')).encode(); h += b' ' * (-(4 + len(h)) % 4); goc = struct.pack('<I', len(h)) + h + b''.join(data); nho = nen.nen(goc, [(4 + len(h), 0), *doan]); open(f'{ra}/hero.bin', 'wb').write(nho); mo = nen.mo(nho); assert len(mo) == len(goc)
print(f'hero.bin {len(goc) / 1e6:.2f} -> {len(nho) / 1e6:.2f} MB')
import tempfile
for i in J['images']:
    v = J['bufferViews'][i['bufferView']]; ten = i['name']
    if ten.startswith('hair'): continue # tóc game tự dựng, không dùng ảnh này
    with tempfile.NamedTemporaryFile(suffix='.jpg') as f:
        f.write(d[G + v['byteOffset']:G + v['byteOffset'] + v['byteLength']]); f.flush(); a = anh.doc(f.name); khoi, loai = ten.split('_', 1)
        if loai == 'color': o = f'{ra}/{khoi}.avif'; anh.ghi(o, a[..., :3], 80)
        elif loai == 'normal': o = f'{ra}/{khoi}-n.avif'; anh.ghi(o, np.concatenate([a[..., 0], a[..., 1]], 1), 78)
        else: o = f'{ra}/{khoi}-r.avif'; anh.ghi(o, a[..., 1], 65) # game chỉ dùng độ nhám (kênh lục)
        print(ten, v['byteLength'] // 1024, '->', os.path.getsize(o) // 1024, 'KB')
