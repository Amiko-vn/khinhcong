# ô: (ảnh, nền, ngưỡng, [x0, y0, x1, y1] phần giữ lại, neo). neo: 'g' gốc ở giữa mép dưới, 't' treo từ mép trên, 'c' giữa ô
CELLS = {
 'peach0': ('f_peach_11', 'w', .035, [0, 0, 1, .80], 'g'), 'peach1': ('f_peach_12', 'w', .035, [0, 0, 1, .88], 'g'), 'peach2': ('f_peach_13', 'w', .035, [0, 0, 1, .88], 'g'),
 'pine0': ('f_pine_21', 'w', .16, [0, 0, 1, .77], 'g'), 'pine1': ('f_pine_22', 'w', .16, [0, 0, 1, .80], 'g'), 'pine2': ('f_pine_23', 'w', .16, [0, 0, 1, .85], 'g'),
 'maple0': ('f_maple_33', 'w', .20, [0, 0, 1, .76], 'g'), 'maple1': ('f_maple_34', 'w', .20, [0, 0, 1, .74], 'g'),
 'leaf0': ('f_leaf_44', 'w', .20, [0, 0, 1, .80], 'g'), 'leaf1': ('f_leaf_43', 'w', .20, [0, 0, 1, .80], 'g'),
 'ginkgo': ('f_ginkgo_51', 'w', .16, [0, 0, 1, .79], 'g'), 'bamboo0': ('f_bamboo_61', 'w', .16, [0, 0, 1, .92], 'g'), 'bamboo1': ('f_bamboo_62', 'w', .20, [0, 0, 1, .90], 'g'),
 'fern': ('f_fern_91', 'w', .16, [0, 0, 1, .82], 'g'), 'ivy': ('f_ivy_201', 'w', .16, [0, .082, 1, 1], 't'), 'wisteria': ('f_wisteria_81', 'w', .05, [.02, 0, .98, 1], 't'),
 'grass': ('f_grass_171', 'w', .12, [0, 0, 1, 1], 'g'), 'reed': ('f_reed_141', 'b', .10, [0, 0, 1, .93], 'g'), 'willow': ('f_willow_71', 'w', .16, [0, 0, 1, 1], 't'),
 'lily0': ('f_lily_101', 'w', .20, [0, 0, 1, 1], 'g'), 'lily1': ('f_lily_102', 'w', .20, [0, 0, 1, 1], 'g'), 'daisy': ('f_daisy_111', 'b', .11, [0, 0, 1, .935], 'g'),
 'violet': ('f_violet_121', 'w', .20, [0, 0, 1, 1], 'g'), 'cosmos': ('f_cosmos_131', 'w', .10, [0, 0, 1, .95], 'g'), 'azalea': ('f_azalea_151', 'w', .16, [0, 0, 1, .85], 'g'),
 'peony': ('f_peony_161', 'b', .09, [0, 0, 1, .915], 'g'), 'lotus': ('f_lotus_191', 'b', .10, [0, 0, 1, 1], 'g'), 'pad': ('f_lotusleaf_181', 'w', .16, [0, 0, 1, 1], 'c'),
 'pear': ('f_pear_211', 'b', .10, [0, 0, 1, .82], 'g'), 'mum': ('f_mum_221', 'b', .10, [0, 0, 1, .925], 'g'), 'lotusup': ('f_lotusup_231', 'b', .10, [0, 0, 1, 1], 'g'),
}
POS = dict(peach0=[0,0,1,1], peach1=[1,0,1,1], pine0=[2,0,1,1], pine1=[3,0,1,1], maple0=[4,0,1,1], maple1=[5,0,1,1], leaf0=[6,0,1,1], leaf1=[7,0,1,1],
 ginkgo=[0,1,1,1], bamboo0=[1,1,1,1], bamboo1=[2,1,1,1], fern=[3,1,1,1], ivy=[4,1,1,1], wisteria=[5,1,1,1], grass=[6,1,1,1], reed=[7,1,1,1],
 willow=[0,2,1,2], lily0=[1,2,1,1], lily1=[2,2,1,1], daisy=[3,2,1,1], violet=[4,2,1,1], cosmos=[5,2,1,1], azalea=[6,2,1,1], peony=[7,2,1,1],
 lotus=[1,3,1,1], pad=[2,3,1,1], peach2=[3,3,1,1], pine2=[4,3,1,1], pear=[5,3,1,1], mum=[6,3,1,1], lotusup=[7,3,1,1])

# những loài cần tách từng kẽ lá; số là độ đậm so với màu lá quanh đó
MATTE = {k: .72 for k in ['pine0', 'pine1', 'pine2', 'maple0', 'maple1', 'leaf0', 'leaf1', 'bamboo0', 'bamboo1', 'ginkgo', 'fern', 'ivy', 'grass', 'willow', 'lily0', 'lily1', 'violet', 'azalea', 'reed', 'cosmos']}
MATTE.update(reed=.62, cosmos=.5, violet=.6, lily0=.6, lily1=.6)
SHADOW = set()
MATTE.update(mum=.6)

# chỉnh màu: độ rực, gamma, nhân kênh
TONE = {'peach0': (.86, .80, (1, 1.02, 1.0)), 'peach1': (.86, .80, (1, 1.02, 1.0)), 'peach2': (.86, .80, (1, 1.02, 1.0)), 'maple0': (.90, .86, (1, 1.12, 1)), 'maple1': (.84, .84, (1, 1.18, .9)), 'ginkgo': (.92, .95, (1, 1, 1.1)), 'willow': (1, .80, (1.05, 1.05, .9)), 'pine0': (1, .86, (1, 1, 1)), 'pine1': (1, .86, (1, 1, 1)), 'pine2': (1, .86, (1, 1, 1)), 'bamboo0': (1, .82, (1.05, 1.05, .9)), 'bamboo1': (1, .82, (1.05, 1.05, .9)), 'leaf0': (.95, .9, (1, 1, 1))}
