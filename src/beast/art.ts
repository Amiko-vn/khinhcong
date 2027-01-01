import * as THREE from 'three';
import type { DragonArt, SerpentArt } from './dragon';
import type { EagleArt } from './eagle';
import { rig, type ConArt, type KunForm } from './con';
import type { NgheArt } from './nghe';
import { ancient, type VienArt } from './vien';
import { seat, type LuanArt } from './loan';
import type { FaceSpec } from './face';
import { HEADS } from './faces';
import { loadQuad, type QuadArt } from './quad';
import { bytes, colour, relief } from '../core/files';

const at = (f: string) => (f.includes('/') ? f : `beast/${f}`);
/** Khối nén gọn: số đỉnh, số chỉ số, góc hộp, cỡ hộp; rồi vị trí (16 bit), pháp tuyến (8 bit), uv (16 bit), chỉ số tam giác. */
export async function shape(f: string, face = false) {
  const b = await bytes(at(f)), [n, m] = new Uint32Array(b, 0, 2), box = new Float32Array(b, 8, 6); let o = 32;
  const P = new Uint16Array(b, o, n * 4); o += n * 8; const N = new Int8Array(b, o, n * 4); o += n * 4; const T = new Uint16Array(b, o, n * 2); o += n * 4; const I = new Uint32Array(b, o, m), p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = box[k] + (P[i * 4 + k] / 65535) * box[k + 3];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2, true)); g.setIndex(new THREE.BufferAttribute(I, 1));
  if (face) { const a = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const w = P[i * 4 + 3]; a[i * 4] = w >> 8; a[i * 4 + 1] = w & 255; a[i * 4 + 2] = Math.max(0, N[i * 4 + 3]) * 2; } g.setAttribute('aFace', new THREE.BufferAttribute(a, 4, true)); return g; } // lưới đầu: hàm, tai, phần mềm nằm ở phần thứ tư của vị trí và pháp tuyến
  // ô thứ tư của vị trí: phần thuộc cánh tay trên (byte thấp) và cẳng tay (byte cao), chỉ khối nào có mới ghi; ô thứ tư của pháp tuyến: 1 tới 63 là phần theo bàn tay, 64 trở lên là ngón cái
  let arm = false; for (let i = 0; i < n && !arm; i++) arm = P[i * 4 + 3] > 0; if (arm) { const A = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { A[i * 4] = P[i * 4 + 3] & 255; A[i * 4 + 1] = P[i * 4 + 3] >> 8; const h = N[i * 4 + 3]; A[i * 4 + 2] = Math.min(63, Math.max(0, h)) * 4.05; A[i * 4 + 3] = Math.max(0, h - 64) * 4.05; } g.setAttribute('aArm', new THREE.BufferAttribute(A, 4, true)); } return g;
}
/** Ảnh màu (`color`) hay ảnh vân nổi, giải mã sẵn ở luồng nền. */
export async function image(f: string, color: boolean, wrap = false) { const t = await (color ? colour : relief)(at(f)); if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
/** Thanh Loan: tấm lông để ghép từng sợi (thân, cánh, đuôi) và khối đầu riêng. */
export async function loadLuan(): Promise<LuanArt> {
  const F = HEADS.loan, [plume, plumeN, geo, map, nor] = await Promise.all([image('loan-long.webp', true), image('loan-long-n.avif', false), shape('loan-dau.bin', true), image('loan-dau.webp', true), image('loan-dau-n.avif', false)]);
  return seat({ plume, plumeN, head: { geo, map, nor }, face: F.spec, light: F.light });
}
/** Chu Tước: cùng cách ghép từng sợi lông, khoác bộ lông lửa. */
export async function loadTuoc(): Promise<LuanArt> {
  const F = HEADS.tuoc, [plume, plumeN, geo, map, nor] = await Promise.all([image('tuoc-long.webp', true), image('loan-long-n.avif', false), shape('loan-dau.bin', true), image('tuoc-dau.webp', true), image('loan-dau-n.avif', false)]);
  return seat({ plume, plumeN, head: { geo, map, nor }, face: F.spec, light: F.light, dress: 'tuoc' });
}
/** Rồng: khối đầu, khối chân, da vảy, bờm. `n`: bộ ảnh màu của loài nào (giao xanh lục, Thanh Long lam ngọc); khối và vân nổi thì chung. */
async function wyrm(n: 'rong' | 'tlong', mane: number): Promise<DragonArt> {
  const [head, hc, hn, leg, lc, ln, sc, sn, hair] = await Promise.all([shape('rong-dau.bin', true), image(`${n}-dau.avif`, true), image('rong-dau-n.avif', false), shape('rong-chan.bin'), image(`${n}-chan.avif`, true), image('rong-chan-n.avif', false), image(`${n}-da.avif`, true, true), image('rong-da-n.avif', false, true), image('rong-bom.webp', true)]);
  return { head, leg, headMat: M({ map: hc, normalMap: hn, roughness: 0.48, metalness: 0.05, side: THREE.DoubleSide }), legMat: M({ map: lc, normalMap: ln, roughness: 0.42, metalness: 0.05, side: THREE.DoubleSide }), skin: M({ map: sc, normalMap: sn, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.34, metalness: 0.08 }), hair: M({ map: hair, color: mane, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.6 }) };
}
/** Thanh Long theo chủ. */
export const loadLong = () => wyrm('tlong', 0xe9dcae);
/** Tiểu Côn: thân của Côn, da non lam sáng, mắt to tròn. */
export async function loadCalf(): Promise<ConArt> {
  const [geo, map, normalMap] = await Promise.all([shape('con.bin'), image('tcon.avif', true), image('con-n.avif', false)]), F = CON_FORM.face; return { geo: rig(geo, CON_FORM), mat: M({ map, normalMap, roughness: 0.30, side: THREE.DoubleSide }), form: { ...CON_FORM, face: { ...F, eyes: F.eyes.map(e => ({ ...e, w: e.w * 1.75, h: e.h * 1.9 })), iris: [0.10, 0.42, 0.70], core: [0.80, 1.15, 1.15], fierce: 0, droop: 0.05, fill: 1.0 } } };
}
/** Chỗ nào trên ảnh màu ánh cam rực thì tự phát sáng (than hồng trong lông điêu). */
function ember<T extends THREE.MeshStandardMaterial>(m: T) {
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 c = diffuseColor.rgb; float e = smoothstep(0.30, 0.75, c.r) * smoothstep(0.55, 0.85, 1.0 - c.b / max(c.r, 1e-3)) * smoothstep(0.10, 0.25, c.g); totalEmissiveRadiance += vec3(2.4, 0.75, 0.12) * e; }'); };
  return m;
}
/** Mắt Xích Vũ Điêu: vàng rực, con ngươi tròn, mí sụp xếch của loài săn mồi. Đo bằng `~/.cache/khingcong-honthu/khoi/domat.py`. */
const DIEU_FACE: FaceSpec = { eyes: [{ at: [0.0872, 0.1362, 0.299], out: [0.80, 0.02, 0.60], w: 0.0235, h: 0.0175, tilt: 0.30 }], nose: [0, 0.08, 0.40], iris: [1.0, 0.55, 0.05], core: [1.0, 0.88, 0.35], lid: [0.30, 0.10, 0.05], glow: [1.0, 0.42, 0.06], pupil: 0, fill: 0.95, lit: [0.30, 2.4], fierce: 1, neck: { at: [0, 0.10, 0.19], from: 0.12, to: 0.27, wide: 0.115, reach: [0.95, 0.5] } };
/** Số đo Côn trên khối gốc dài 1 (`~/.cache/khingcong-yeuthu3/khoi/con.py`). */
const CON_FORM: KunForm = { thick: [0.023, 0.053, 0.078, 0.093, 0.097, 0.1, 0.099, 0.091, 0.076, 0.052, 0.027, 0.024, 0.01], blow: [0, 0.087, 0.315], fin: { root: [0.088, -0.002, 0.134], tip: [0.319, -0.076, -0.002], z: [-0.04, 0.178], x: 0.097 },
  face: { eyes: [{ at: [0.0955, 0.0285, 0.2545], out: [1, 0.05, 0.28], w: 0.0105, h: 0.0076 }, { at: [-0.0915, 0.0285, 0.2535], out: [-1, 0.05, 0.28], w: 0.0105, h: 0.0076 }], nose: [0, 0, 0.5], iris: [0.16, 0.55, 0.72], core: [0.70, 1.05, 1.0], lid: [0.035, 0.06, 0.13], glow: [0.3, 1.2, 1.5], pupil: 0, fill: 0.92, lit: [0.35, 2.2], fierce: 0.1, droop: 0.25 } };
export interface Art { giao: DragonArt; dieu: EagleArt; ho: QuadArt; ly: QuadArt; lang: QuadArt; hung: QuadArt; nguu: QuadArt; xa: SerpentArt; cungky: QuadArt; daongot: QuadArt; thaothiet: QuadArt; hondon: QuadArt; quy: QuadArt; vien: VienArt; nghe: NgheArt; con: ConArt }
const M = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
/** Hình của từng loài, tải riêng: tới gần ổ của loài nào thì mới tải loài ấy (`Beasts.step`). */
export const LOAD: { [K in keyof Art]: () => Promise<Art[K]> } = {
  ho: () => loadQuad('ho'), ly: () => loadQuad('ly'), lang: () => loadQuad('lang'), hung: () => loadQuad('hung'), nguu: () => loadQuad('nguu'),
  quy: () => loadQuad('quy'),
  vien: async () => { const [q, blade, map, normalMap] = await Promise.all([loadQuad('vien'), shape('kiem/ck1.bin'), image('kiem/ck1.avif', true), image('kiem/ck1-n.avif', false)]); return { ...q, ...ancient(blade, M({ map, normalMap, roughness: 0.38, metalness: 0.55 })) }; },
  nghe: async () => { const [q, ball, map, normalMap] = await Promise.all([loadQuad('nghe'), shape('cau.bin'), image('cau.avif', true), image('cau-n.avif', false)]); return { ...q, ball, brass: M({ map, normalMap, roughness: 0.34, metalness: 0.45 }) }; },
  con: async () => { const [geo, map, normalMap] = await Promise.all([shape('con.bin'), image('con.avif', true), image('con-n.avif', false)]); return { geo: rig(geo, CON_FORM), mat: M({ map, normalMap, roughness: 0.34, side: THREE.DoubleSide }), form: CON_FORM }; },
  cungky: () => loadQuad('cungky'), daongot: () => loadQuad('daongot'), thaothiet: () => loadQuad('thaothiet'), hondon: () => loadQuad('hondon'),
  xa: async () => {
    const [head, hc, hn, sc, sn] = await Promise.all([shape('xa-dau.bin', true), image('xa-dau.avif', true), image('xa-dau-n.avif', false), image('xa-da.avif', true, true), image('xa-da-n.avif', false, true)]);
    return { head, headMat: M({ map: hc, normalMap: hn, roughness: 0.40, metalness: 0.06, side: THREE.DoubleSide }), skin: M({ map: sc, normalMap: sn, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.32, metalness: 0.08 }) };
  },
  giao: () => wyrm('rong', 0x7d9a90),
  dieu: async () => { const [geo, map, normalMap] = await Promise.all([shape('dieu.bin'), image('dieu.avif', true), image('dieu-n.avif', false)]); return { geo, mat: ember(M({ map, normalMap, roughness: 0.72, side: THREE.DoubleSide })), face: DIEU_FACE }; },
};
