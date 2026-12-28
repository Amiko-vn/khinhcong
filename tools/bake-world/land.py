"""Ảnh nền đất, vách đá, rêu (land*.jpg) và vỏ cây (bark.jpg), lặp không lộ mép."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); load = lambda f: compile(open(os.path.join(HERE, f), encoding='utf8').read(), f, 'exec')
exec(load('bake.py'))
L = [layer('t_grass_302', fl=70, gain=3.0),
     layer('t_forest_311', (.33, .33, .16), .55, fl=90, fk=.9, gain=3.4),
     layer('t_dirt_321', (.52, .42, .31), .8, fl=60, fk=.9, gain=2.6, con=1.25),
     layer('t_cliff_332', (.56, .545, .52), .75, fl=170, fk=.55, band=260, gain=5.0, con=1.08),
     layer('t_moss_341', (.50, .50, .46), .6, fl=110, fk=.8, gain=3.4)]
wr('land.jpg', np.concatenate([l[0] for l in L]), 88); wr('land-h.jpg', np.concatenate([l[1] for l in L]), 84); wr('land-n.jpg', np.concatenate([l[2] for l in L]), 88)
# vỏ cây: tùng, đào, trúc
B = [layer('t_barkpine_351', (.40, .29, .23), .75, fl=70, fk=.95, gain=3, size=512, con=1.1)[0], layer('t_barkcherry_361', (.34, .29, .26), .7, fl=70, fk=.9, gain=3, size=512)[0]]
rng = np.random.default_rng(5); y, x = np.mgrid[0:512, 0:512] / 512.; g = np.zeros((512, 512, 3), np.float32); s = blur(rng.random((512, 512)).astype(np.float32), 2, True); s = np.repeat(s.mean(0, keepdims=True), 512, 0) * .5 + blur(np.tile(rng.random((1, 512)), (512, 1)).astype(np.float32), 1, True) * .5
base = np.array([.40, .47, .20]); g[:] = base; g *= (.86 + .28 * ((s - s.min()) / np.ptp(s)))[..., None]
for k in range(4):  # đốt trúc: vòng sáng rồi vòng sẫm
    d = (y - (k + .5) / 4); g *= (1 - .55 * np.exp(-(d / .006) ** 2))[..., None]; g += (.16 * np.exp(-((d - .018) / .010) ** 2))[..., None] * np.array([1, 1, .9]); g *= (1 - .18 * np.exp(-((d + .03) / .03) ** 2))[..., None]
B.append(np.clip(g, 0, 1).astype(np.float32)); wr('bark.jpg', np.concatenate(B), 88)
