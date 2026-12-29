import * as THREE from 'three';
import { fbm2, ridged2, noise2, sstep, clamp, mix } from '../core/noise';
import { landHeight, STEPS } from './lands';

/** Toàn bộ sơ đồ đảo nằm ở đây: đổi số là đổi bản đồ. Đơn vị mét, bắc là -Z, mặt biển ở y = 0. */
export interface Pad { x: number; z: number; hw: number; hd: number; h: number; fall: number }
export const PADS: Record<string, Pad> = {
  basin: { x: -165, z: 68, hw: 24, hd: 22, h: 27, fall: 13 },
  pavilion: { x: -165, z: 2, hw: 27, hd: 18, h: 74, fall: 11 },
  temple: { x: 0, z: 70, hw: 64, hd: 58, h: 42, fall: 22 },
  bell: { x: -40, z: -170, hw: 11, hd: 11, h: 182, fall: 16 },
  statue: { x: 196, z: 48, hw: 26, hd: 26, h: 38, fall: 20 },
  south: { x: -20, z: 206, hw: 9, hd: 9, h: 41, fall: 14 },
  pagoda: { x: -30, z: 341, hw: 17, hd: 30, h: 47, fall: 12 },
  west: { x: -345, z: 100, hw: 11, hd: 11, h: 64, fall: 9 },
};
export interface Islet { x: number; z: number; R: number; top: number; steep: number }
export const ISLETS: Islet[] = [
  { x: -30, z: 345, R: 64, top: 47, steep: 0.68 },   // tháp bảy tầng
  { x: 262, z: 168, R: 24, top: 82, steep: 0.30 },
  { x: 306, z: 232, R: 27, top: 58, steep: 0.35 },
  { x: 228, z: 236, R: 18, top: 100, steep: 0.22 },
  { x: 356, z: 140, R: 30, top: 70, steep: 0.35 },
  { x: 440, z: -60, R: 98, top: 74, steep: 0.70 },
  { x: -345, z: 100, R: 48, top: 64, steep: 0.55 },  // thuỷ đình phía tây
  { x: -408, z: 20, R: 27, top: 108, steep: 0.25 },
  { x: -380, z: -200, R: 120, top: 92, steep: 0.60 },
  { x: 330, z: 390, R: 105, top: 60, steep: 0.72 },
  { x: -270, z: 335, R: 50, top: 40, steep: 0.62 },
  { x: 130, z: 330, R: 20, top: 66, steep: 0.28 },
];
const ALL = [...ISLETS, ...STEPS];
const PEAKS = [
  { x: -40, z: -170, r: 135, h: 150 },
  { x: -178, z: -110, r: 125, h: 105 },
  { x: 90, z: -165, r: 120, h: 98 },
  { x: 175, z: -80, r: 80, h: 50 },
];

/** Các tuyến cầu và hành lang; địa hình sẽ được khoét xuống bên dưới chúng. */
const curve = (pts: number[][]) => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
export const WALKS = {
  gallery: curve([[-140, 75, 4], [-108, 73, -4], [-76, 68, -20], [-42, 61, -26], [-14, 52, -12], [0, 43.6, 16]]),
  cliff: curve([[0, 42.6, 126], [26, 42.6, 160], [72, 42, 186], [122, 41, 178], [160, 40, 146], [184, 39, 108], [194, 38.8, 76]]),
  south: curve([[0, 42.6, 126], [-12, 42.4, 164], [-20, 42, 206]]),
};
const samples = Object.values(WALKS).map(c => c.getSpacedPoints(50));
export function walkDist(x: number, z: number) {
  let d = 1e9, y = 0;
  for (const line of samples) for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const ax = b.x - a.x, az = b.z - a.z;
    const t = clamp(((x - a.x) * ax + (z - a.z) * az) / (ax * ax + az * az), 0, 1);
    const q = (x - a.x - ax * t) ** 2 + (z - a.z - az * t) ** 2;
    if (q < d) { d = q; y = a.y + (b.y - a.y) * t; }
  }
  return { d: Math.sqrt(d), y };
}
export const padWeight = (p: Pad, x: number, z: number) => {
  const dx = Math.max(0, Math.abs(x - p.x) - p.hw), dz = Math.max(0, Math.abs(z - p.z) - p.hd);
  return 1 - sstep(0, p.fall, Math.hypot(dx, dz));
};

const terrace = (h: number, step: number, k: number) => {
  const q = h / step, f = Math.floor(q);
  return (f + sstep(0.5 - k, 0.5 + k, q - f)) * step;
};

export function islandHeight(x: number, z: number) {
  let h = -28;
  const r0 = Math.hypot(x, z);
  if (r0 < 330) {
    const wx = x + fbm2(x * 0.008, z * 0.008, 3) * 52, wz = z + fbm2(x * 0.008 + 40, z * 0.008, 3) * 52;
    const r = Math.hypot(wx, wz * 1.03);
    const inner = 243 - r;
    if (inner > -30) {
      h = mix(-28, 34 + inner * 0.035, sstep(-7, 15, inner));
      if (inner > 0) h += fbm2(x * 0.018, z * 0.018, 4) * 9 * sstep(0, 40, inner);
      let m = 0;
      for (const p of PEAKS) {
        const t = clamp(1 - Math.hypot(wx - p.x - 6, wz - p.z) / p.r, 0, 1);
        m = Math.max(m, m * 0.35 + p.h * Math.pow(t, 1.25));
      }
      if (m > 0.5) m *= 0.62 + 0.75 * ridged2(x * 0.0125 + 3, z * 0.0125, 5);
      m *= sstep(-2, 34, inner);
      h += m;
      if (h > 30) {
        const ph = noise2(x * 0.02, z * 0.02) * 9;
        h = mix(h, terrace(h + ph, 21, 0.17) - ph, 0.6 * sstep(6, 30, m));
        h += (ridged2(x * 0.05, z * 0.05, 3) - 0.5) * 7 * sstep(4, 26, m);
      }
    }
  }
  if (r0 > 380) h = Math.max(h, landHeight(x, z)); // các vùng đất mới, ở `lands.ts`
  for (const i of r0 > 380 ? ALL : ISLETS) {
    const dx = x - i.x, dz = z - i.z;
    if (Math.abs(dx) > i.R * 1.6 || Math.abs(dz) > i.R * 1.6) continue;
    const f = 9 / i.R;
    const q = (Math.hypot(dx, dz) / i.R) * (1 + noise2(x * f * 0.32, z * f * 0.32) * 0.26 + noise2(x * f, z * f) * 0.10);
    const prof = 1 - sstep(i.steep, 1, q);
    if (prof <= 0) continue;
    let t = -28 + (i.top + 28) * prof;
    t = mix(t, terrace(t, 17, 0.2), i.steep < 0.5 ? 0.45 : 0.25);
    t += fbm2(x * 0.05, z * 0.05, 3) * 7 * prof;
    h = Math.max(h, t);
  }
  for (const k in PADS) {
    const p = PADS[k], w = padWeight(p, x, z);
    if (w > 0) h = mix(h, p.h, w);
  }
  if (r0 < 260 && h > 0) {
    const w = walkDist(x, z);
    if (w.d < 26) h = Math.min(h, w.y - 0.9 + Math.max(0, w.d - 4.5) * 2.1);
  }
  return h;
}
