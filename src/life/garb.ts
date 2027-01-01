/** Số đo may tà áo cho từng người (mét, theo dáng gốc của khối, bàn chân ở y = 0). */
export interface Garb {
  /** Miệng áo nằm khuất trong đai: cao, nửa rộng, nửa dày, tâm z; mép dưới của đai. */ tie: readonly [number, number, number, number]; edge: number;
  /** Gấu: cao, nửa rộng, nửa dày, tâm z. */ hem: readonly [number, number, number, number];
  /** Nửa bề ngang tà trước và vạt sau, ở đai rồi ở gấu. */ front: readonly [number, number]; back: readonly [number, number];
  /** Quần, giày dày mỏng so với nhân vật chính. */ leg: number; /** Nếp xếp sâu cỡ nào. */ pleat: number; /** Mặt trong của tà (sRGB). */ inner: readonly [number, number, number]; /** Màu tóc dài, không ghi thì đen. */ hair?: readonly [number, number, number];
}
const woman = (edge: number, a: number, b: number, z: number, hem: number, o: Partial<Garb> = {}): Garb => ({ tie: [edge + 0.025, a, b, z], edge, hem: [hem, 0.285, 0.225, z - 0.012], front: [0.080, 0.118], back: [0.078, 0.140], leg: 1.04, pleat: 1, inner: [0.62, 0.68, 0.74], ...o });
const man = (edge: number, a: number, b: number, z: number, hem: number, o: Partial<Garb> = {}): Garb => woman(edge, a, b, z, hem, { hem: [hem, 0.300, 0.215, z - 0.010], front: [0.088, 0.116], back: [0.080, 0.130], leg: 1.08, pleat: 0.8, ...o });
export const GARB: Record<string, Garb> = {
  su: woman(1.039, 0.096, 0.079, 0.007, 0.135), duoc: woman(1.040, 0.092, 0.075, 0.007, 0.150, { inner: [0.50, 0.62, 0.52] }), kiem: woman(1.066, 0.110, 0.090, 0.009, 0.260, { inner: [0.24, 0.05, 0.05] }), cam: woman(1.045, 0.095, 0.078, 0.007, 0.130, { inner: [0.55, 0.46, 0.70] }),
  nu: woman(1.043, 0.099, 0.081, 0.007, 0.230), yen: woman(1.049, 0.104, 0.085, 0.008, 0.180), man: woman(1.032, 0.095, 0.078, 0.007, 0.330, { inner: [0.45, 0.52, 0.64] }), lacthan: woman(1.052, 0.104, 0.085, 0.008, 0.110, { inner: [0.70, 0.62, 0.48] }), nude: woman(1.074, 0.104, 0.085, 0.008, 0.150, { inner: [0.30, 0.03, 0.04], hair: [0.60, 0.58, 0.57] }),
  nam: man(1.036, 0.123, 0.101, 0.010, 0.270), chu: man(1.036, 0.123, 0.101, 0.010, 0.270), coco: man(1.054, 0.125, 0.103, 0.010, 0.190, { inner: [0.30, 0.22, 0.12], hair: [0.76, 0.76, 0.74] }), loitrach: man(1.104, 0.135, 0.111, 0.011, 0.250, { leg: 1.18, inner: [0.05, 0.08, 0.16] }),
  /** Thiên Cung: áo vải thô của ngoại môn, lụa trắng tím của nội môn, rồi tới thủ tịch, trưởng lão, Cung chủ. */
  tcphong: man(1.036, 0.123, 0.101, 0.010, 0.235, { inner: [0.52, 0.42, 0.66] }), tcdao: woman(1.043, 0.099, 0.081, 0.007, 0.130, { inner: [0.66, 0.50, 0.62] }), tcnghiem: man(1.036, 0.123, 0.101, 0.010, 0.200, { inner: [0.07, 0.06, 0.12], hair: [0.40, 0.40, 0.41] }),
  tccung: man(1.054, 0.125, 0.103, 0.010, 0.165, { inner: [0.20, 0.12, 0.34] }), tctrieu: man(1.036, 0.123, 0.101, 0.010, 0.255, { inner: [0.55, 0.48, 0.72] }), tctuyet: woman(1.049, 0.104, 0.085, 0.008, 0.170, { inner: [0.55, 0.48, 0.72] }),
  tcnguu: man(1.036, 0.123, 0.101, 0.010, 0.340, { inner: [0.42, 0.45, 0.48], leg: 1.15, pleat: 0.6 }), tcngu: man(1.036, 0.123, 0.101, 0.010, 0.330, { inner: [0.42, 0.45, 0.48], pleat: 0.6 }), tcnu: woman(1.043, 0.099, 0.081, 0.007, 0.270, { inner: [0.48, 0.52, 0.56], pleat: 0.6 }),
  tcnam: man(1.036, 0.123, 0.101, 0.010, 0.255, { inner: [0.55, 0.48, 0.72] }), tcyen: woman(1.049, 0.104, 0.085, 0.008, 0.170, { inner: [0.55, 0.48, 0.72] }),
};
