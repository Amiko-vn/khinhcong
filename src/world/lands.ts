import { clamp, fbm2, mix, noise2, ridged2, rng, sstep } from '../core/noise';
import { save } from '../play/save';

/** Các vùng đất ngoài quần đảo cũ. Đổi chỗ, đổi cỡ thì sửa ở đây; đơn vị mét, bắc là -Z. Quần đảo cũ nằm trong `layout.ts` và không phụ thuộc tệp này. */
export interface Land { name: string; x: number; z: number; R: number; cell: number }
export const LANDS = {
  thu: { name: 'Vạn Thú Lâm', x: 700, z: -400, R: 215, cell: 2 },
  thuoc: { name: 'Linh Dược Cốc', x: -640, z: 480, R: 185, cell: 1.8 },
  kiem: { name: 'Vạn Kiếm Phong', x: -640, z: -560, R: 195, cell: 1.5 },
} satisfies Record<string, Land>;

/** Trảng trống trong Vạn Thú Lâm, chỗ cho yêu thú ở và đánh nhau: toạ độ so với tâm rừng, bán kính. Trảng đầu là trảng lớn nhất. */
export const GLADES = [[-20, -30, 36], [-118, 58, 24], [22, 112, 26], [112, -12, 28], [-92, -112, 24], [66, -128, 23]].map(([x, z, r]) => ({ x: LANDS.thu.x + x, z: LANDS.thu.z + z, r }));
/** Khoảnh rừng chừa trống ở quần đảo cũ và trên đảo treo cho ổ hổ, ổ hồ ly và nơi ở của linh thú: x, z, bán kính. Đất giữ nguyên, chỉ bớt cây. */
export const DENS = [[62, -6, 20], [-103, 39, 18], [114, 129, 20], [16, -480, 14], [-52, 158, 15], [-72, -564, 13], [-266, -594, 13]] as const;
/** Linh điền: ruộng phẳng để trồng tiên thảo. `hw`, `hd`: nửa cạnh; `h`: cao độ. */
export const FIELDS = [[-50, -30, 15, 9, 41], [-58, 4, 15, 9, 38], [-50, 38, 15, 9, 41], [12, 62, 17, 9, 38]].map(([x, z, hw, hd, h]) => ({ x: LANDS.thuoc.x + x, z: LANDS.thuoc.z + z, hw, hd, h }));
/** Nền dược lư, và hồ giữa cốc. */
export const LODGE = { x: LANDS.thuoc.x + 6, z: LANDS.thuoc.z - 58, hw: 17, hd: 13, h: 41 };
export const POND = { x: LANDS.thuoc.x + 6, z: LANDS.thuoc.z + 10, r: 23, y: 32.4 };
/** Kiếm đài giữa Vạn Kiếm Phong. */
export const DAIS = { x: LANDS.kiem.x, z: LANDS.kiem.z, r: 27, h: 44 };

/** Núi đá hình lưỡi kiếm: dẹt, dựng đứng, mũi nhọn; các lưỡi đều xoay cạnh về phía kiếm đài. */
interface Blade { x: number; z: number; r: number; h: number; c: number; s: number }
export const BLADES: Blade[] = (() => {
  const r = rng(4917), o: Blade[] = [], K = LANDS.kiem;
  for (let t = 0; o.length < 27 && t < 4000; t++) {
    const a = r() * 6.283, d = 52 + Math.sqrt(r()) * 112, x = K.x + Math.cos(a) * d, z = K.z + Math.sin(a) * d, big = r(), R = 13 + big * 13;
    if (o.some(b => Math.hypot(b.x - x, b.z - z) < (b.r + R) * 0.92 + 9)) continue; const w = a + (r() - 0.5) * 0.7; o.push({ x, z, r: R, h: 78 + big * 105 + r() * 45, c: Math.cos(w), s: Math.sin(w) });
  }
  return o;
})();

/** Đảo nhỏ nối đường từ quần đảo cũ ra các vùng mới; cùng kiểu với `ISLETS`. */
export const STEPS = [
  { x: 548, z: -196, R: 22, top: 66, steep: 0.32 }, { x: 470, z: -250, R: 16, top: 92, steep: 0.24 },
  { x: -400, z: 392, R: 24, top: 52, steep: 0.36 }, { x: -438, z: 300, R: 17, top: 84, steep: 0.24 },
  { x: -512, z: -362, R: 20, top: 88, steep: 0.28 }, { x: -430, z: -404, R: 16, top: 118, steep: 0.22 },
];

const base = {
  thu: (x: number, z: number) => 44 + fbm2(x * 0.0075 + 11, z * 0.0075, 3) * 34 + Math.max(0, ridged2(x * 0.0085 + 5, z * 0.0085, 4) - 0.52) * 78,
};
const GH = GLADES.map(g => clamp(base.thu(g.x, g.z), 34, 64));
export const gladeY = (i: number) => GH[i];

/** Mép bờ gồ ghề: 0 ở ngoài khơi, 1 trong đất liền. */
const shore = (l: Land, x: number, z: number, steep: number) => {
  const f = 9 / l.R, q = (Math.hypot(x - l.x, z - l.z) / l.R) * (1 + noise2(x * f * 0.3 + 7, z * f * 0.3) * 0.24 + noise2(x * f, z * f) * 0.08); return 1 - sstep(steep, 1, q);
};
const pad = (p: { x: number; z: number; hw: number; hd: number }, x: number, z: number, fall: number) => 1 - sstep(0, fall, Math.hypot(Math.max(0, Math.abs(x - p.x) - p.hw), Math.max(0, Math.abs(z - p.z) - p.hd)));

/** Nền đất của rừng cũ kéo dài ra ngoài bờ, và chỗ này còn bao nhiêu phần đất liền của rừng cũ: cho phần rừng nới thêm nối vào (`wild/lam.ts`). */
export const oldWood = (x: number, z: number) => base.thu(x, z) + fbm2(x * 0.04, z * 0.04, 3) * 4, thuShore = (x: number, z: number) => shore(LANDS.thu, x, z, 0.80);
/** Độ cao mặt đất ở các vùng mới; ngoài biển trả về -28. */
export function landHeight(x: number, z: number) {
  const { thu, thuoc, kiem } = LANDS, off = (l: Land) => Math.abs(x - l.x) > l.R * 1.35 || Math.abs(z - l.z) > l.R * 1.35;
  if (!off(thu)) {
    const k = shore(thu, x, z, 0.80); if (k <= 0) return -28; let h = base.thu(x, z); h += fbm2(x * 0.04, z * 0.04, 3) * 4;
    GLADES.forEach((g, i) => { const w = 1 - sstep(g.r, g.r + 17, Math.hypot(x - g.x, z - g.z) + noise2(x * 0.09, z * 0.09) * 5); if (w > 0) h = mix(h, GH[i] + fbm2(x * 0.03, z * 0.03, 2) * 0.8, w); }); return -28 + (h + 28) * k;
  }
  if (!off(thuoc)) {
    const k = shore(thuoc, x, z, 0.84); if (k <= 0) return -28; const dx = x - thuoc.x, dz = z - thuoc.z, d = Math.hypot(dx, dz) + fbm2(x * 0.014, z * 0.014, 3) * 26, a = Math.atan2(dz, dx) + 0.644, gate = sstep(0.32, 0.95, Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))); // cửa cốc mở về phía quần đảo cũ
    // lòng cốc dâng dần thành bậc, ngoài cùng là vòng núi ôm lấy
    const rise = 31 + Math.max(0, d - 24) * 0.17, q = rise / 3, f = Math.floor(q), step = (f + sstep(0.36, 0.64, q - f)) * 3, ring = Math.exp(-(((d - 132) / 30) ** 2)) * gate; let h = mix(rise, step, 0.8 * sstep(118, 92, d)) + ring * (62 + (ridged2(x * 0.017, z * 0.017, 4) - 0.4) * 58);
    h = mix(h, POND.y - 0.42, 1 - sstep(POND.r * 0.45, POND.r + 5, Math.hypot(x - POND.x, z - POND.z))); for (const p of [...FIELDS, LODGE]) { const w = pad(p, x, z, 7); if (w > 0) h = mix(h, p.h, w); } return -28 + (h + 28) * k;
  }
  if (!off(kiem)) {
    const k = shore(kiem, x, z, 0.78); let h = k > 0 ? -28 + (30 + fbm2(x * 0.012 + 3, z * 0.012, 3) * 15 + (ridged2(x * 0.03, z * 0.03, 3) - 0.5) * 11 + 28) * k : -28;
    for (const b of BLADES) {
      const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > b.r * 1.5 || Math.abs(dz) > b.r * 1.5) continue; const u = (dx * b.c + dz * b.s) / b.r, v = (dz * b.c - dx * b.s) / (b.r * 0.52), q = (Math.hypot(u, v) * 0.55 + Math.max(Math.abs(u), Math.abs(v), (Math.abs(u) + Math.abs(v)) * 0.74) * 0.45) * (1 + noise2(x * 0.11, z * 0.11) * 0.16); if (q >= 1) continue;
      const t = 1 - sstep(0.30, 1, q), top = b.h * (1 - 0.34 * Math.abs(u + 0.25)) + (ridged2(x * 0.06, z * 0.06, 3) - 0.5) * 16; h = Math.max(h, h + (top - h) * t);
    }
    const w = 1 - sstep(DAIS.r, DAIS.r + 13, Math.hypot(x - DAIS.x, z - DAIS.z)); return w > 0 ? mix(h, DAIS.h, w) : h;
  }
  return -28;
}

/** Lạc Nhạn Phong, nơi ở của Quy Nhạn Kiếm Tông: các ngọn núi treo xếp thành hàng nhạn, ngọn đầu ở (x, z), cả đàn bay về hướng `yaw` (phía quần đảo cũ). `slot(bên, thứ mấy)`: chỗ của từng ngọn, bên 1 là cánh trái, -1 là cánh phải. */
export const NEST = { name: 'Lạc Nhạn Phong', x: 560, z: 400, yaw: Math.atan2(-0.783, -0.622), open: 0.70, far: [0, 140, 240, 335] };
export const slot = (side: number, k: number) => { const a = NEST.yaw + Math.PI - side * NEST.open; return { x: NEST.x + Math.sin(a) * NEST.far[k], z: NEST.z + Math.cos(a) * NEST.far[k] }; };
/** Ngọn thứ hai bên cánh trái là của vị đại sư huynh đi chưa về, nó cũng rời hàng đi theo. Chuyện xong thì lần mở game sau nó đã về chỗ cũ. */
const back = save.sect.rank > 2;

/** Đảo treo giữa trời: `top` cao độ mặt đảo, `deep` phần đá thòng xuống dưới, `flat` phần giữa san phẳng để cất nhà; `crag`: mỏm đá dựng trên mặt đảo (tâm so với tâm đảo, bán kính, độ cao); `name`: tên vùng nếu không thuộc tiên đảo. */
export interface Float { x: number; z: number; R: number; top: number; deep: number; flat?: number; crag?: [number, number, number, number][]; name?: string; /** Lối đi ra tới mép đảo, nơi bắc cầu: hướng (radian, như `Math.atan2(dz, dx)`) và nửa bề rộng (mét); trên lối ấy mặt đất phẳng đúng cao độ `top`. */ lane?: [number, number][] }
export const FLOATS: Float[] = [
  { x: 60, z: -620, R: 90, top: 262, deep: 118, flat: 0.62 }, { x: 204, z: -694, R: 44, top: 284, deep: 72, flat: 0.45 }, { x: -72, z: -404, R: 25, top: 208, deep: 44 }, { x: 18, z: -486, R: 31, top: 230, deep: 54 },
  { x: 178, z: -512, R: 36, top: 246, deep: 60 }, { x: -76, z: -566, R: 34, top: 254, deep: 58 }, { x: -58, z: -724, R: 40, top: 296, deep: 68 }, back ? { ...slot(1, 2), R: 29, top: 202, deep: 50, name: NEST.name } : { x: -262, z: -590, R: 29, top: 236, deep: 50 }, { x: 392, z: -556, R: 32, top: 226, deep: 56 },
  // Lạc Nhạn Phong: ngọn đầu đàn, cánh trái (thứ nhất, thứ ba), cánh phải (ba ngọn), và mấy hòn đá vụn ở chỗ ngọn đã rời hàng
  { x: NEST.x, z: NEST.z, R: 72, top: 236, deep: 118, flat: 0.72, name: NEST.name, crag: [[36, 30, 27, 66], [14, 47, 19, 40], [52, 8, 18, 34]] },
  { ...slot(1, 1), R: 36, top: 218, deep: 66, flat: 0.62, name: NEST.name, crag: [[8, 21, 12, 30]] }, { ...slot(1, 3), R: 30, top: 187, deep: 56, flat: 0.52, name: NEST.name, crag: [[14, 13, 10, 19]] },
  { ...slot(-1, 1), R: 36, top: 222, deep: 68, flat: 0.58, name: NEST.name, crag: [[23, 4, 12, 34]] }, { ...slot(-1, 2), R: 32, top: 205, deep: 60, flat: 0.5, name: NEST.name, crag: [[17, 9, 12, 26], [2, 20, 8, 13]] }, { ...slot(-1, 3), R: 29, top: 190, deep: 52, flat: 0.56, name: NEST.name, crag: [[18, 6, 9, 15]] },
];
/** Chỗ này của biển nằm dưới một đảo treo chứ không phải dưới đất liền. Dùng cho bóng soi trên mặt nước. */
export const under = (x: number, z: number) => x * x + z * z > 1.4e5 && (z < -360 || (x > 470 && z > 280));
export const UNDER_GLSL = 'dot(p, p) > 1.4e5 && (p.y < -360.0 || (p.x > 470.0 && p.y > 280.0))';
export const SKY_ISLE = 'Phù Không Tiên Đảo';
/** Bán kính đảo treo theo hướng `a`. */
export const rim = (f: Float, a: number) => f.R * (1 + noise2(Math.cos(a) * 1.5 + f.x, Math.sin(a) * 1.5 + f.z) * 0.24 + noise2(Math.cos(a) * 5 + f.z, Math.sin(a) * 5) * 0.06);
/** Mặt trên của đảo treo tại (x, z); ở ngoài đảo thì -Infinity. */
export function floatTop(f: Float, x: number, z: number) {
  const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz); if (d > f.R * 1.35) return -Infinity; const q = d / rim(f, Math.atan2(dz, dx)); if (q > 1) return -Infinity;
  const hill = (fbm2(x * 0.022 + f.top, z * 0.022, 3) * 0.16 + 0.015) * f.R * sstep((f.flat ?? 0) + 0.02, (f.flat ?? 0) + 0.3, q); let y = f.top + hill - sstep(0.82, 1, q) * f.R * 0.05; if (f.lane) for (const [a, w] of f.lane) { const u = dx * Math.cos(a) + dz * Math.sin(a), v = Math.abs(dz * Math.cos(a) - dx * Math.sin(a)); if (u > 0 && v < w * 2.4) y += (f.top - y) * (1 - sstep(w, w * 2.4, v)); }
  // mỏm đá: chân thoải, thân dựng, đỉnh lởm chởm; ra tới mép đảo thì hạ dần
  if (f.crag) for (const [cx, cz, r, h] of f.crag) { const u = (Math.hypot(dx - cx, dz - cz) / r) * (1 + noise2(x * 0.075 + 3, z * 0.075) * 0.34 + noise2(x * 0.21, z * 0.21) * 0.10); if (u < 1) y = Math.max(y, f.top + h * (0.62 * (1 - sstep(0.10, 0.62, u)) + 0.38 * (1 - sstep(0.34, 1, u))) * (0.80 + ridged2(x * 0.045 + cx, z * 0.045, 3) * 0.36) * (1 - sstep(0.86, 1, q))); }
  return y;
}
/** Tên vùng đang đứng, để báo lên màn hình. */
export function region(x: number, y: number, z: number) {
  for (const l of Object.values(LANDS)) if (Math.hypot(x - l.x, z - l.z) < l.R * 1.02 && y > 1) return l.name;
  const f = FLOATS.find(f => Math.hypot(x - f.x, z - f.z) < f.R * 1.15 && y > f.top - f.deep); return f ? f.name ?? SKY_ISLE : Math.hypot(x, z) < 560 ? 'Quần đảo Đạp Vân' : '';
}
