import type { FaceSpec } from './face';
import type { Fur } from './quad';

/** Gương mặt của từng loài thú bốn chân đã có khối đầu riêng (`public/beast/<tên>-dau.*`). Số đo lấy trên khối đầu đã đặt vào thân, bằng `~/.cache/khingcong-honthu/khoi/dau3.py` (in ra so_<tên>.json).
 *  `light`: da đầu sáng gấp mấy ảnh gốc, cho khớp màu với thân; `mouth`: chỗ họng, để phun lửa, phả hơi; `shine`: vân sáng riêng của đầu (răng, râu ngả vàng thì đừng để sáng theo bờm). */
export const HEADS: Record<string, { spec: FaceSpec; light: number; shine?: string; mouth?: [number, number, number]; /** Lông mịn trên đầu; sừng, gạc, răng, mũi thì chừa ra. */ fur?: Fur }> = {
  ho: {
    light: 1.15, fur: { k: 0.5, mask: 'smoothstep(1.35, 1.10, c.r / max(c.b, 0.02)) * (1.0 - smoothstep(0.095, 0.11, abs(vAt.x)) * smoothstep(0.69, 0.71, vAt.y))' }, mouth: [0, 0.5476, 0.4778], shine: 'vec3(0.05, 1.0, 1.25) * smoothstep(0.45, 0.80, c.g) * smoothstep(0.35, 0.62, c.g - c.r) * (0.55 + 0.25 * sin(uTime * 2.1))',
    spec: {
      eyes: [{ at: [0.0467, 0.6548, 0.4478], out: [0.42, 0.141, 0.891], w: 0.0138, h: 0.0081, tilt: 0.24 }, { at: [-0.0467, 0.6548, 0.4478], out: [-0.42, 0.141, 0.891], w: 0.0138, h: 0.0081, tilt: 0.24 }], nose: [0, 0.6083, 0.5157],
      iris: [0.02, 0.40, 0.50], core: [0.40, 1.0, 0.95], lid: [0.04, 0.07, 0.13], glow: [0.12, 1.25, 1.45], pupil: 1, fill: 0.95, lit: [0.5, 1.1],
      jaw: { at: [0.5522, 0.3758], shut: -0.50, wide: 0.06, rest: 0.06 }, ears: { at: [[0.0966, 0.6793, 0.3504], [-0.0966, 0.6793, 0.3504]], back: 0.55 }, soft: 0.013, fierce: 0.75,
    },
  },
  bho: {
    light: 1.12, fur: { k: 0.5, mask: 'smoothstep(1.30, 1.12, c.r / max(c.b, 0.02)) * smoothstep(0.03, 0.12, c.g)' }, mouth: [-0.033, 0.5885, 0.4537], shine: 'vec3(0.35, 0.75, 1.25) * smoothstep(0.03, 0.10, c.b - c.r) * smoothstep(0.30, 0.12, c.r) * step(0.66, vAt.y) * (0.40 + 0.22 * sin(uTime * 2.0 + vAt.y * 24.0))',
    spec: {
      eyes: [{ at: [0.0158, 0.6998, 0.4278], out: [0.42, 0.078, 0.899], w: 0.0142, h: 0.0084, tilt: 0.20 }, { at: [-0.0818, 0.6998, 0.4278], out: [-0.42, 0.078, 0.899], w: 0.0142, h: 0.0084, tilt: 0.20 }], nose: [-0.033, 0.6614, 0.4965],
      iris: [0.62, 0.34, 0.04], core: [1.0, 0.86, 0.34], lid: [0.05, 0.05, 0.06], glow: [1.55, 1.0, 0.28], pupil: 1, fill: 0.95, lit: [0.5, 1.1],
      jaw: { at: [0.5886, 0.3421], shut: -0.41, wide: 0.05, rest: 0.05 }, ears: { at: [[0.067, 0.7163, 0.3349], [-0.133, 0.7163, 0.3349]], back: 0.5 }, soft: 0.013, fierce: 0.85,
    },
  },
  tho: {
    light: 0.74, fur: { k: 0.55, mask: 'smoothstep(0.10, 0.35, c.g) * smoothstep(0.22, 0.10, c.r - c.g)' }, mouth: [0.006, 0.4935, 0.3601], shine: 'vec3(0.62, 0.10, 0.48) * smoothstep(0.08, 0.26, c.r - c.g) * smoothstep(0.030, 0.022, abs(vAt.x - 0.006)) * smoothstep(0.572, 0.582, vAt.y) * smoothstep(0.34, 0.345, vAt.z + 0.3 * (vAt.y - 0.58)) * (0.75 + 0.35 * sin(uTime * 1.8)) + vec3(0.42, 0.41, 0.44) * smoothstep(0.14, 0.05, c.r) * smoothstep(0.31, 0.29, vAt.z) * smoothstep(0.56, 0.54, vAt.y)',
    spec: {
      eyes: [{ at: [0.0483, 0.5561, 0.3389], out: [0.42, 0.12, 0.90], w: 0.0166, h: 0.0088, tilt: 0.16 }, { at: [-0.0363, 0.5561, 0.3389], out: [-0.42, 0.12, 0.90], w: 0.0166, h: 0.0088, tilt: 0.16 }], nose: [0.006, 0.5363, 0.4038],
      iris: [0.26, 0.04, 0.58], core: [0.72, 0.30, 0.98], lid: [0.16, 0.06, 0.16], glow: [0.95, 0.34, 1.5], pupil: 1, fill: 0.95, lit: [0.5, 1.1],
      jaw: { at: [0.5142, 0.3003], shut: -0.37, wide: 0.08, rest: 0.02 }, ears: { at: [[0.0796, 0.5947, 0.2865], [-0.0676, 0.5947, 0.2865]], back: 0.5 }, soft: 0.012, fierce: 0.55,
    },
  },
  ly: {
    light: 1.0, fur: { k: 0.45, mask: 'smoothstep(0.02, 0.10, c.r)' }, mouth: [0.008, 0.5762, 0.3402], shine: 'vec3(2.4, 0.70, 0.08) * smoothstep(0.80, 0.95, c.r) * smoothstep(0.70, 0.86, c.r - c.b) * (0.75 + 0.35 * sin(uTime * 2.2))',
    spec: {
      eyes: [{ at: [0.0492, 0.6357, 0.328], out: [0.4, 0.14, 0.905], w: 0.0156, h: 0.0070, tilt: 0.16 }, { at: [-0.0332, 0.6357, 0.328], out: [-0.4, 0.14, 0.905], w: 0.0156, h: 0.0070, tilt: 0.16 }], nose: [0.008, 0.6142, 0.3782],
      iris: [0.70, 0.34, 0.02], core: [1.0, 0.82, 0.22], lid: [0.30, 0.05, 0.01], glow: [1.5, 0.72, 0.10], pupil: 1, fill: 0.95, lit: [0.35, 1.0],
      jaw: { at: [0.599, 0.2794], shut: -0.38, wide: 0.08, rest: 0.05 }, ears: { at: [[0.0726, 0.675, 0.287], [-0.0566, 0.675, 0.287]], back: 0.7 }, soft: 0.010, fierce: 0.5,
    },
  },
  loc: {
    light: 0.80, fur: { k: 0.6, mask: 'smoothstep(0.10, 0.35, c.r) * smoothstep(1.7, 1.3, c.r / max(c.b, 0.02)) * smoothstep(0.90, 0.84, vAt.y)' }, mouth: [0.055, 0.6468, 0.4736], shine: 'vec3(1.5, 0.95, 0.25) * smoothstep(0.55, 0.80, c.r) * smoothstep(0.24, 0.45, c.r - c.b) * (0.45 + 0.2 * sin(uTime * 1.8))',
    spec: {
      eyes: [{ at: [0.1127, 0.7236, 0.4016], out: [0.79, -0.04, 0.61], w: 0.0208, h: 0.0140, tilt: 0.08 }, { at: [-0.0027, 0.7236, 0.4016], out: [-0.79, -0.04, 0.61], w: 0.0208, h: 0.0140, tilt: 0.08 }], nose: [0.055, 0.6675, 0.4874],
      iris: [0.006, 0.045, 0.13], core: [0.03, 0.20, 0.36], lid: [0.13, 0.10, 0.09], glow: [0.22, 0.95, 1.15], pupil: 0, fill: 1.5, lit: [0.07, 0.75], droop: 0.12,
      ears: { at: [[0.124, 0.7802, 0.354], [-0.014, 0.7802, 0.354]], back: 0.5 }, soft: 0.010, fierce: 0,
    },
  },
  lan: {
    light: 1.15, mouth: [0, 0.664, 0.494], shine: 'vec3(1.7, 0.50, 0.06) * smoothstep(0.62, 0.95, c.r) * smoothstep(0.56, 0.80, c.r - c.b) * (0.26 + 0.12 * sin(uTime * 2.4))',
    spec: {
      eyes: [{ at: [0.0507, 0.7614, 0.4503], out: [0.6, 0.05, 0.8], w: 0.0157, h: 0.0095, tilt: 0.15 }, { at: [-0.0507, 0.7614, 0.4503], out: [-0.6, 0.05, 0.8], w: 0.0157, h: 0.0095, tilt: 0.15 }], nose: [0, 0.7368, 0.5164],
      iris: [0.62, 0.20, 0.02], core: [1.0, 0.62, 0.12], lid: [0.03, 0.12, 0.07], glow: [1.0, 0.42, 0.05], pupil: 1, fill: 0.95, lit: [0.35, 0.95],
      jaw: { at: [0.7088, 0.3484], shut: -0.34, wide: 0.04, rest: 0.08 }, ears: { at: [[0.0952, 0.8096, 0.3708], [-0.0952, 0.8096, 0.3708]], back: 0.6 }, soft: 0.014, fierce: 0.45,
    },
  },
  lang: {
    light: 0.92, fur: { k: 0.5, mask: 'smoothstep(0.55, 0.35, c.r - c.b)' }, mouth: [0.0, 0.7099, 0.4291], shine: 'vec3(2.4, 0.10, 0.06) * smoothstep(0.55, 0.85, c.r) * smoothstep(0.42, 0.62, c.r - c.g) * (0.85 + 0.4 * sin(uTime * 2.3))',
    spec: {
      eyes: [{ at: [0.046, 0.818, 0.3982], out: [0.5, -0.036, 0.861], w: 0.014, h: 0.008, tilt: 0.22 }, { at: [-0.046, 0.818, 0.3982], out: [-0.5, -0.036, 0.861], w: 0.014, h: 0.008, tilt: 0.22 }], nose: [0.0, 0.7668, 0.4971],
      iris: [0.62, 0.02, 0.01], core: [1.0, 0.34, 0.12], lid: [0.05, 0.04, 0.045], glow: [1.7, 0.12, 0.06], pupil: 0, fill: 0.95, lit: [0.45, 1.2],
      jaw: { at: [0.7328, 0.351], shut: -0.50, wide: 0.05, rest: 0.05 }, ears: { at: [[0.0825, 0.8835, 0.3511], [-0.0825, 0.8835, 0.3511]], back: 0.75 }, soft: 0.012, fierce: 0.85,
    },
  },
  thaothiet: { // mặt nạ đồng xanh, miệng lúc nào cũng há: nó chưa từng thấy no
    light: 1.25, fur: { k: 0.55, mask: 'smoothstep(1.06, 1.30, c.b / max(c.g, 0.02))' }, mouth: [0, 0.6347, 0.4113], shine: 'vec3(0.10, 1.0, 1.15) * smoothstep(0.30, 0.55, c.g - c.r) * (0.5 + 0.3 * sin(uTime * 2.6))',
    spec: {
      eyes: [{ at: [0.0676, 0.7997, 0.4243], out: [0.42, -0.004, 0.901], w: 0.0245, h: 0.0168, tilt: 0.20 }, { at: [-0.0676, 0.7997, 0.4243], out: [-0.42, -0.004, 0.901], w: 0.0245, h: 0.0168, tilt: 0.20 }], nose: [0, 0.7263, 0.541],
      iris: [0.01, 0.42, 0.46], core: [0.35, 1.15, 1.10], lid: [0.10, 0.24, 0.23], glow: [0.10, 1.5, 1.6], pupil: -1, fill: 1.0, lit: [0.8, 1.8],
      jaw: { at: [0.6646, 0.3262], shut: -0.52, wide: 0.10, rest: 0.42 }, ears: { at: [[0.1209, 0.8139, 0.3227], [-0.1209, 0.8139, 0.3227]], back: 0.5 }, soft: 0.012, fierce: 1.0,
    },
  },
  cungky: { // đầu sư tử quỷ sừng xoắn, mắt lục cháy, vệt lục trên trán và má
    light: 1.8, fur: { k: 0.5, mask: 'smoothstep(0.34, 0.20, c.r) * smoothstep(0.30, 0.16, c.g)' }, mouth: [0, 0.5478, 0.3721], shine: 'vec3(0.14, 1.25, 0.50) * smoothstep(0.10, 0.40, c.g - max(c.r, c.b) * 0.92) * (0.62 + 0.38 * sin(uTime * 2.4 + vAt.z * 7.0))',
    spec: {
      eyes: [{ at: [0.0673, 0.68, 0.41], out: [0.7, 0.014, 0.712], w: 0.0215, h: 0.0110, tilt: 0.16 }, { at: [-0.0673, 0.68, 0.41], out: [-0.7, 0.014, 0.712], w: 0.0215, h: 0.0110, tilt: 0.16 }], nose: [0, 0.6431, 0.5219],
      iris: [0.02, 0.62, 0.20], core: [0.55, 1.5, 0.50], lid: [0.03, 0.035, 0.035], glow: [0.18, 2.1, 0.80], pupil: 1, fill: 1.0, lit: [0.9, 2.0],
      jaw: { at: [0.5929, 0.2858], shut: -0.50, wide: 0.10, rest: 0.34 }, ears: { at: [[0.136, 0.7155, 0.2851], [-0.136, 0.7155, 0.2851]], back: 0.6 }, soft: 0.014, fierce: 1.0,
    },
  },
  daongot: { // đầu hổ bờm sư tử, hai ngà cong ngược lên trời
    light: 1.15, fur: { k: 0.55, mask: 'smoothstep(0.10, 0.22, c.r - c.b)' }, mouth: [0, 0.5167, 0.4282],
    spec: {
      eyes: [{ at: [0.0647, 0.68, 0.40], out: [0.45, -0.015, 0.89], w: 0.0205, h: 0.0098, tilt: 0.22 }, { at: [-0.0647, 0.68, 0.40], out: [-0.45, -0.015, 0.89], w: 0.0205, h: 0.0098, tilt: 0.22 }], nose: [0, 0.6171, 0.5204],
      iris: [0.95, 0.34, 0.02], core: [1.5, 0.80, 0.12], lid: [0.06, 0.04, 0.03], glow: [2.3, 0.90, 0.14], pupil: 1, fill: 1.0, lit: [0.6, 1.9],
      jaw: { at: [0.5483, 0.324], shut: -0.44, wide: 0.12, rest: 0.26 }, ears: { at: [[0.132, 0.7141, 0.3125], [-0.132, 0.7141, 0.3125]], back: 0.6 }, soft: 0.014, fierce: 1.0,
    },
  },
  hondon: { // đầu mãnh thú sừng gai giữa bờm khói, mắt vàng cháy, miệng gầm không bao giờ khép hẳn
    light: 2.0, fur: { k: 0.5, mask: 'smoothstep(0.42, 0.24, c.r)' }, mouth: [0, 0.6254, 0.3917], shine: 'vec3(1.05, 0.12, 1.5) * smoothstep(0.05, 0.16, c.r - c.g) * smoothstep(0.02, 0.10, c.b - c.g) * (0.8 + 0.5 * sin(uTime * 2.1 + vAt.y * 9.0))',
    spec: {
      eyes: [{ at: [0.0452, 0.7352, 0.4045], out: [0.40, 0.02, 0.916], w: 0.0185, h: 0.0082, tilt: 0.34 }, { at: [-0.0452, 0.7352, 0.4045], out: [-0.40, 0.02, 0.916], w: 0.0185, h: 0.0082, tilt: 0.34 }], nose: [0, 0.7013, 0.4852],
      iris: [0.85, 0.36, 0.01], core: [1.4, 0.85, 0.12], lid: [0.03, 0.03, 0.045], glow: [2.2, 1.2, 0.12], pupil: 1, fill: 1.0, lit: [0.9, 2.0],
      jaw: { at: [0.631, 0.2799], shut: -0.56, wide: 0.12, rest: 0.40 }, ears: { at: [[0.14, 0.7701, 0.3008], [-0.14, 0.7701, 0.3008]], back: 0.5 }, soft: 0.014, fierce: 1.0,
    },
  },
  nguu: {
    light: 1.9, shine: 'vec3(1.0, 0.28, 2.3) * smoothstep(0.30, 0.60, c.b) * smoothstep(0.14, 0.34, c.b - c.g) * (0.7 + 0.5 * sin(uTime * 7.0) * sin(uTime * 3.1))', mouth: [0.0, 0.5288, 0.4574],
    spec: {
      eyes: [{ at: [0.0565, 0.6523, 0.4067], out: [0.53, -0.032, 0.847], w: 0.0134, h: 0.0075, tilt: -0.104 }, { at: [-0.0565, 0.6523, 0.4067], out: [-0.53, -0.032, 0.847], w: 0.0134, h: 0.0075, tilt: -0.104 }], nose: [0.0, 0.5932, 0.5358],
      iris: [0.30, 0.05, 0.75], core: [0.85, 0.55, 1.0], lid: [0.03, 0.025, 0.045], glow: [0.95, 0.30, 2.2], pupil: -1, fill: 1.05, lit: [0.8, 1.8],
      jaw: { at: [0.5512, 0.3678], shut: -0.15, wide: 0.26, rest: 0.05 }, ears: { at: [[0.1064, 0.6548, 0.3062], [-0.1064, 0.6548, 0.3062]], back: 0.5 }, soft: 0.012, fierce: 0.7,
    },
  },
  hung: {
    light: 0.94, fur: { k: 0.5, mask: 'smoothstep(0.30, 0.12, c.b - c.r) * smoothstep(0.25, 0.45, c.g)' }, shine: 'vec3(0.10, 0.75, 1.7) * smoothstep(0.20, 0.42, c.b - c.r) * (0.17 + 0.10 * sin(uTime * 1.3))', mouth: [0.0, 0.6958, 0.4524],
    spec: {
      eyes: [{ at: [0.0454, 0.796, 0.4176], out: [0.345, -0.1, 0.933], w: 0.0111, h: 0.0053, tilt: 0.24 }, { at: [-0.0454, 0.796, 0.4176], out: [-0.345, -0.1, 0.933], w: 0.0111, h: 0.0053, tilt: 0.24 }], nose: [0.0, 0.7606, 0.5064],
      iris: [0.05, 0.42, 0.85], core: [0.65, 0.95, 1.0], lid: [0.05, 0.06, 0.08], glow: [0.25, 1.0, 1.9], pupil: 0, fill: 0.98, lit: [0.5, 1.6],
      jaw: { at: [0.7039, 0.3552], shut: -0.18, wide: 0.24, rest: 0.05 }, ears: { at: [[0.1053, 0.8011, 0.3147], [-0.1053, 0.8011, 0.3147]], back: 0.45 }, soft: 0.012, fierce: 0.75,
    },
  },
  tuoc: { // khối đầu chung với Thanh Loan, mắt phượng đỏ vàng, xếch và dữ hơn
    light: 1, mouth: [0, 0.2790, 0.500],
    spec: {
      eyes: [{ at: [0.0242, 0.2941, 0.4482], out: [0.95, 0.05, 0.30], w: 0.0104, h: 0.0070, tilt: 0.30 }], nose: [0, 0.2765, 0.530],
      iris: [0.95, 0.20, 0.02], core: [1.0, 0.86, 0.30], lid: [0.34, 0.03, 0.02], glow: [1.6, 0.62, 0.10], pupil: 0, fill: 1.05, lit: [0.45, 1.5],
      jaw: { at: [0.275, 0.439], shut: 0, wide: 0.36, rest: 0 }, fierce: 0.45, droop: 0.06,
    },
  },
  loan: { // khối đầu nặn bằng `~/.cache/khingcong-loan/khoi/dau.py`: đầu hạc, mắt phượng
    light: 1, mouth: [0, 0.2790, 0.500],
    spec: {
      eyes: [{ at: [0.0242, 0.2941, 0.4482], out: [0.95, 0.05, 0.30], w: 0.0098, h: 0.0068, tilt: 0.17 }], nose: [0, 0.2765, 0.530],
      iris: [0.30, 0.13, 0.03], core: [0.95, 0.60, 0.16], lid: [0.05, 0.16, 0.30], glow: [1.0, 0.62, 0.20], pupil: 0, fill: 1.12, lit: [0.10, 0.5],
      jaw: { at: [0.275, 0.439], shut: 0, wide: 0.36, rest: 0 }, fierce: 0, droop: 0.16,
    },
  },
  vien: { // đầu thần viên: mặt đen, ấn lam ngọc giữa trán, hai dải râu bạc
    light: 0.86, fur: { k: 0.5, mask: 'smoothstep(0.16, 0.34, c.g) * smoothstep(0.30, 0.15, c.b - c.r)' }, mouth: [0, 0.5744, 0.4144], shine: 'vec3(0.20, 1.0, 1.6) * smoothstep(0.18, 0.34, c.b - c.r) * smoothstep(0.55, 0.80, c.g) * (0.7 + 0.3 * sin(uTime * 1.7))',
    spec: {
      eyes: [{ at: [0.0484, 0.7149, 0.4462], out: [0.35, -0.024, 0.931], w: 0.0150, h: 0.0080, tilt: 0.16 }, { at: [-0.0484, 0.7149, 0.4462], out: [-0.35, -0.024, 0.931], w: 0.0150, h: 0.0080, tilt: 0.16 }], nose: [0, 0.692, 0.4985],
      iris: [0.03, 0.28, 0.75], core: [0.45, 0.90, 1.1], lid: [0.03, 0.035, 0.045], glow: [0.20, 0.95, 1.8], pupil: 0, fill: 0.95, lit: [0.45, 1.5],
      jaw: { at: [0.6107, 0.3489], shut: -0.94, wide: 0.05, rest: 0.03 }, ears: { at: [[0.1178, 0.6911, 0.3554], [-0.1178, 0.6911, 0.3554]], back: 0.3 }, soft: 0.010, fierce: 0.8,
    },
  },
  nghe: { // đầu kim nghê: bờm ngọc viền vàng, mắt hổ phách
    light: 1.15, fur: { k: 0.45, mask: 'smoothstep(0.10, 0.26, c.g)' }, mouth: [0.0, 0.4139, 0.4276], shine: 'vec3(0.10, 1.0, 1.05) * smoothstep(0.12, 0.34, c.g - c.r) * smoothstep(0.30, 0.62, c.g) * (0.20 + 0.10 * sin(uTime * 1.9))',
    spec: {
      eyes: [{ at: [0.0475, 0.535, 0.4245], out: [0.42, -0.031, 0.901], w: 0.0165, h: 0.0092, tilt: 0.10 }, { at: [-0.0475, 0.535, 0.4245], out: [-0.42, -0.031, 0.901], w: 0.0165, h: 0.0092, tilt: 0.10 }], nose: [0.0, 0.4794, 0.4823],
      iris: [0.85, 0.42, 0.03], core: [1.15, 0.85, 0.22], lid: [0.05, 0.035, 0.02], glow: [1.8, 0.95, 0.18], pupil: 0, fill: 0.95, lit: [0.4, 1.3],
      jaw: { at: [0.4333, 0.3318], shut: -0.46, wide: 0.05, rest: 0.05 }, ears: { at: [[0.1026, 0.5697, 0.3224], [-0.1026, 0.5697, 0.3224]], back: 0.55 }, soft: 0.012, fierce: 0.6,
    },
  },
  hvu: { // đầu Huyền Vũ: sừng lam ngọc vòng vàng, vây tai viền vàng, mắt hổ phách
    light: 1.25, mouth: [0, 0.650, 0.425], shine: 'vec3(0.10, 0.75, 1.10) * smoothstep(0.10, 0.34, c.b - c.r) * (0.10 + 0.07 * sin(uTime * 1.3))',
    spec: {
      eyes: [{ at: [0.0460, 0.7345, 0.4460], out: [0.84, 0.05, 0.52], w: 0.0135, h: 0.0104, tilt: 0.05 }, { at: [-0.0460, 0.7345, 0.4460], out: [-0.84, 0.05, 0.52], w: 0.0135, h: 0.0104, tilt: 0.05 }], nose: [0, 0.73, 0.545],
      iris: [0.95, 0.50, 0.03], core: [1.3, 0.95, 0.25], lid: [0.02, 0.05, 0.10], glow: [1.5, 0.95, 0.25], pupil: 1, fill: 0.95, lit: [0.45, 1.5],
      jaw: { at: [0.665, 0.385], shut: -0.70, wide: 0.06, rest: 0.03 }, ears: { at: [[0.060, 0.735, 0.365], [-0.060, 0.735, 0.365]], back: 0.4 }, soft: 0.006, fierce: 0.7, droop: 0.1,
    },
  },
  quy: { // đầu long quy: sừng nai, nanh dài, râu bạc mọc rêu, mắt hổ phách lim dim
    light: 1.35, mouth: [0, 0.7034, 0.5101], shine: 'vec3(0.10, 0.80, 0.40) * smoothstep(0.05, 0.20, c.g - c.r) * (0.22 + 0.14 * sin(uTime * 1.1))',
    spec: {
      eyes: [{ at: [0.0493, 0.7643, 0.4964], out: [0.86, 0.05, 0.5], w: 0.0150, h: 0.0098, tilt: 0.05 }, { at: [-0.0493, 0.7643, 0.4964], out: [-0.86, 0.05, 0.5], w: 0.0150, h: 0.0098, tilt: 0.05 }], nose: [0, 0.77, 0.5774],
      iris: [0.85, 0.48, 0.04], core: [1.2, 0.95, 0.30], lid: [0.03, 0.06, 0.055], glow: [0.9, 1.3, 0.35], pupil: 1, fill: 0.95, lit: [0.35, 1.5],
      jaw: { at: [0.6926, 0.4597], shut: -0.86, wide: 0.06, rest: 0.05 }, ears: { at: [[0.072, 0.7466, 0.4021], [-0.072, 0.7466, 0.4021]], back: 0.5 }, soft: 0.006, fierce: 0.6, droop: 0.22,
    },
  },
};
