import type { FaceSpec } from './face';

/** Gương mặt của từng loài thú bốn chân đã có khối đầu riêng (`public/beast/<tên>-dau.*`). Số đo lấy trên khối đầu đã đặt vào thân, bằng `~/.cache/khingcong-honthu/khoi/dau3.py` (in ra so_<tên>.json).
 *  `light`: da đầu sáng gấp mấy ảnh gốc, cho khớp màu với thân; `mouth`: chỗ họng, để phun lửa, phả hơi; `shine`: vân sáng riêng của đầu (răng, râu ngả vàng thì đừng để sáng theo bờm). */
export const HEADS: Record<string, { spec: FaceSpec; light: number; shine?: string; mouth?: [number, number, number] }> = {
  lan: {
    light: 1.15, mouth: [0, 0.664, 0.494], shine: 'vec3(1.7, 0.50, 0.06) * smoothstep(0.62, 0.95, c.r) * smoothstep(0.56, 0.80, c.r - c.b) * (0.26 + 0.12 * sin(uTime * 2.4))',
    spec: {
      eyes: [{ at: [0.0507, 0.7614, 0.4503], out: [0.6, 0.05, 0.8], w: 0.0157, h: 0.0095, tilt: 0.15 }, { at: [-0.0507, 0.7614, 0.4503], out: [-0.6, 0.05, 0.8], w: 0.0157, h: 0.0095, tilt: 0.15 }], nose: [0, 0.7368, 0.5164],
      iris: [0.62, 0.20, 0.02], core: [1.0, 0.62, 0.12], lid: [0.03, 0.12, 0.07], glow: [1.0, 0.42, 0.05], pupil: 1, fill: 0.95, lit: [0.35, 0.95],
      jaw: { at: [0.7088, 0.3484], shut: -0.34, wide: 0.04, rest: 0.08 }, ears: { at: [[0.0952, 0.8096, 0.3708], [-0.0952, 0.8096, 0.3708]], back: 0.6 }, soft: 0.014, fierce: 0.45,
    },
  },
  loan: {
    light: 1, mouth: [0, 0.2025, 0.3411],
    spec: {
      eyes: [{ at: [0.0555, 0.2583, 0.2786], out: [0.95, 0.02, 0.31], w: 0.0190, h: 0.0138, tilt: 0.16 }, { at: [-0.0555, 0.2583, 0.2786], out: [-0.95, 0.02, 0.31], w: 0.0190, h: 0.0138, tilt: 0.16 }], nose: [0, 0.239, 0.382],
      iris: [0.80, 0.42, 0.04], core: [1.0, 0.80, 0.28], lid: [0.03, 0.14, 0.40], glow: [1.0, 0.66, 0.14], pupil: 0, fill: 0.92, lit: [0.16, 0.8],
      jaw: { at: [0.2146, 0.2877], shut: -0.40, wide: 0.10, rest: 0.05 }, soft: 0.012, fierce: 0.35, neck: { at: [0, 0.07, 0.15], from: 0.13, to: 0.25, wide: 0.115, reach: [0.8, 0.45] },
    },
  },
};
