"""Ảnh đất đá của các miền ngoài khơi xa (public/mien/dat*.jpg): tám lớp xếp dọc, theo đúng thứ tự `G` trong src/world/wild/look.ts. Dùng: python3 mien.py <thư mục tranh> <public/mien>"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); load = lambda f: compile(open(os.path.join(HERE, f), encoding='utf8').read(), f, 'exec')
exec(load('bake.py'))
_rd = rd
def rd(n):  # cát vẽ hơi nghiêng: chỉ lấy phần gần, nơi gợn cát cách đều
    a = _rd(n); return resize(a[420:1010, 40:630], 1024, 1024) if n == 'd_cat' else a
L = [layer('d_dung', (.165, .150, .150), .8, fl=110, fk=.75, gain=4.2, con=1.25),
     layer('d_tuyet', (.84, .87, .92), .8, fl=60, fk=1, gain=1.5, con=1.1),
     layer('d_cat', (.70, .55, .37), .7, fl=80, fk=.95, gain=3.6, con=1.05),
     layer('d_minh', (.33, .37, .31), .7, fl=70, fk=1, gain=3.4, con=1.2),
     layer('d_bang', (.67, .76, .83), .75, fl=170, fk=.75, band=260, gain=3.2, sat=.75, con=.85),
     layer('d_vach', (.255, .250, .255), .75, fl=170, fk=.6, band=260, gain=5.0, con=1.15),
     layer('d_sa', (.60, .42, .29), .65, fl=150, fk=.7, band=260, gain=4.4),
     layer('d_ho', (.30, .47, .60), .5, fl=140, fk=.8, band=260, gain=2.0)]
wr('dat.jpg', np.concatenate([l[0] for l in L]), 88); wr('dat-h.jpg', np.concatenate([l[1] for l in L]), 84); wr('dat-n.jpg', np.concatenate([l[2] for l in L]), 88)
