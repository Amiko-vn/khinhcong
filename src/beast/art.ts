import * as THREE from 'three';
import type { DragonArt } from './dragon';
import type { EagleArt } from './eagle';
import { loadQuad, type QuadArt } from './quad';

const at = (f: string) => `${import.meta.env.BASE_URL}${f.includes('/') ? f : `beast/${f}`}`;
/** Khối nén gọn: số đỉnh, số chỉ số, góc hộp, cỡ hộp; rồi vị trí (16 bit), pháp tuyến (8 bit), uv (16 bit), chỉ số tam giác. */
export async function shape(f: string) {
  const b = await (await fetch(at(f))).arrayBuffer(), [n, m] = new Uint32Array(b, 0, 2), box = new Float32Array(b, 8, 6); let o = 32;
  const P = new Uint16Array(b, o, n * 4); o += n * 8; const N = new Int8Array(b, o, n * 4); o += n * 4; const T = new Uint16Array(b, o, n * 2); o += n * 4; const I = new Uint32Array(b, o, m), p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = box[k] + (P[i * 4 + k] / 65535) * box[k + 3];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2, true)); g.setIndex(new THREE.BufferAttribute(I, 1));
  // ô thứ tư của vị trí: phần thuộc cánh tay trên (byte thấp) và cẳng tay (byte cao), chỉ khối nào có mới ghi
  let arm = false; for (let i = 0; i < n && !arm; i++) arm = P[i * 4 + 3] > 0; if (arm) { const A = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { A[i * 4] = P[i * 4 + 3] & 255; A[i * 4 + 1] = P[i * 4 + 3] >> 8; } g.setAttribute('aArm', new THREE.BufferAttribute(A, 4, true)); } return g;
}
export async function image(f: string, color: boolean, wrap = false) { const t = await new THREE.TextureLoader().loadAsync(at(f)); if (color) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
/** Chỗ nào trên ảnh màu ánh cam rực thì tự phát sáng (than hồng trong lông điêu). */
function ember<T extends THREE.MeshStandardMaterial>(m: T) {
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 c = diffuseColor.rgb; float e = smoothstep(0.30, 0.75, c.r) * smoothstep(0.55, 0.85, 1.0 - c.b / max(c.r, 1e-3)) * smoothstep(0.10, 0.25, c.g); totalEmissiveRadiance += vec3(2.4, 0.75, 0.12) * e; }'); };
  return m;
}
export interface Art { giao: DragonArt; dieu: EagleArt; ho: QuadArt; ly: QuadArt }
export async function loadBeasts(): Promise<Art> {
  const [head, hc, hn, leg, lc, ln, sc, sn, hair, bird, bc, bn, ho, ly] = await Promise.all([shape('rong-dau.bin'), image('rong-dau.jpg', true), image('rong-dau-n.jpg', false), shape('rong-chan.bin'), image('rong-chan.jpg', true), image('rong-chan-n.jpg', false), image('rong-da.jpg', true, true), image('rong-da-n.jpg', false, true), image('rong-bom.webp', true), shape('dieu.bin'), image('dieu.jpg', true), image('dieu-n.jpg', false), loadQuad('ho'), loadQuad('ly')]);
  const M = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  return {
    ho, ly, giao: { head, leg, headMat: M({ map: hc, normalMap: hn, roughness: 0.48, metalness: 0.05, side: THREE.DoubleSide }), legMat: M({ map: lc, normalMap: ln, roughness: 0.42, metalness: 0.05, side: THREE.DoubleSide }), skin: M({ map: sc, normalMap: sn, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.34, metalness: 0.08 }), hair: M({ map: hair, color: 0x7d9a90, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.6 }) },
    dieu: { geo: bird, mat: ember(M({ map: bc, normalMap: bn, roughness: 0.72, side: THREE.DoubleSide })) },
  };
}
