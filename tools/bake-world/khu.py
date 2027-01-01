"""Ảnh đất đá của ba miền mở đầu năm 2027 (public/mien/khu*.jpg): sáu lớp xếp dọc, theo đúng thứ tự `K` trong src/world/wild/look.ts. Dùng: python3 khu.py <thư mục tranh> <public/mien>, rồi `tools/pack/anh.py xap khu`"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); load = lambda f: compile(open(os.path.join(HERE, f), encoding='utf8').read(), f, 'exec')
exec(load('bake.py'))
_rd = rd
def rd(n):  # vỏ cây vẽ nguyên một thân đứng giữa nền trắng: chỉ lấy phần lòng thân
    a = _rd(n); k = a.shape[0] / 1024; c = lambda y0, y1, x0, x1: resize(a[int(y0 * k):int(y1 * k), int(x0 * k):int(x1 * k)], 1024, 1024)
    return c(0, 620, 210, 830) if n == 'd_vo' else a
# màu trung bình ghi theo sRGB (0 tới 1), không phải độ sáng tuyến tính
L = [layer('d_ngoc', (.80, .80, .76), .8, fl=120, fk=.9, gain=3.4, con=1.9),
     layer('d_vachngoc', (.62, .60, .55), .8, fl=170, fk=.6, band=260, gain=3.6, con=1.0),
     layer('d_reu', (.37, .445, .235), .85, fl=110, fk=.8, gain=3.6, con=1.05),
     layer('d_vo', (.47, .42, .355), .8, fl=150, fk=.7, band=260, gain=4.6, con=1.1),
     layer('d_cattrang', (.66, .60, .49), .8, fl=90, fk=.95, gain=3.4, con=1.1),
     layer('d_sanho', (.35, .44, .44), 1.0, fl=150, fk=.7, band=260, gain=4.0, con=1.05)]
wr('khu.jpg', np.concatenate([l[0] for l in L]), 90); wr('khu-h.jpg', np.concatenate([l[1] for l in L]), 86); wr('khu-n.jpg', np.concatenate([l[2] for l in L]), 90)
