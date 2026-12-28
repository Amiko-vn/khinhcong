"""Rút gọn tripo-ref/hero.glb thành public/hero/hero.glb: bỏ váy và tóc cứng, vì game dùng vải và tóc mô phỏng (thân áo đã liền sẵn trong file gốc).
Chạy: python3 tools/trim-hero.py
"""
import json, os, struct
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); DROP = {'Skirt', 'HairLong', 'HairTop', 'HairNape'}
b = open(ROOT + '/tripo-ref/hero.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); data = b[28 + n:]
gone = {i for i, m in enumerate(j['meshes']) if m['name'] in DROP}
for x in j['nodes']:
    if x.get('mesh') in gone: del x['mesh'], x['skin']
acc, views, blob = {}, {}, bytearray()
def view(i):
    if i not in views:
        v = dict(j['bufferViews'][i]); s = v.get('byteOffset', 0); blob.extend(b'\0' * (-len(blob) % 4)); v['byteOffset'] = len(blob); blob.extend(data[s:s + v['byteLength']]); views[i] = (len(views), v)
    return views[i][0]
def keep(i):
    if i not in acc: a = dict(j['accessors'][i]); a['bufferView'] = view(a['bufferView']); acc[i] = (len(acc), a)
    return acc[i][0]
order = [i for i in range(len(j['meshes'])) if i not in gone]
for x in j['nodes']:
    if 'mesh' in x: x['mesh'] = order.index(x['mesh'])
j['meshes'] = [j['meshes'][i] for i in order]
for m in j['meshes']:
    for p in m['primitives']: p['attributes'] = {k: keep(v) for k, v in p['attributes'].items()}; p['indices'] = keep(p['indices'])
for s in j['skins']: s['inverseBindMatrices'] = keep(s['inverseBindMatrices'])
for i in j['images']: i['bufferView'] = view(i['bufferView'])
j['accessors'] = [a for _, a in acc.values()]; j['bufferViews'] = [v for _, v in views.values()]; blob.extend(b'\0' * (-len(blob) % 4)); j['buffers'] = [{'byteLength': len(blob)}]
t = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode(); t += b' ' * (-len(t) % 4)
out = ROOT + '/public/hero/hero.glb'
with open(out, 'wb') as f: f.write(b'glTF' + struct.pack('<II', 2, 28 + len(t) + len(blob)) + struct.pack('<I', len(t)) + b'JSON' + t + struct.pack('<I', len(blob)) + b'BIN\0' + blob)
print([m['name'] for m in j['meshes']], round(os.path.getsize(out) / 1e6, 2), 'MB')
