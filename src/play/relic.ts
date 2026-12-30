import * as THREE from 'three';

/** Khối chạm nổi dựng từ tranh vẽ: `<tên>.bin` là lưới độ dày, `.jpg` màu, `-n.jpg` vân nổi, `-m.png` viền, phát sáng, khoảng cách tới mép. Cao đúng 1, đáy tranh ở gốc toạ độ, đỉnh về phía -z, bề mặt quay về ±y. */
export interface Relic { geo: THREE.BufferGeometry; map: THREE.Texture; nor: THREE.Texture; mask: THREE.Texture; wide: number }
const kept = new Map<string, Promise<Relic>>(), done = new Map<string, Relic>(), pics = new THREE.TextureLoader();
async function forge(name: string): Promise<Relic> {
  const url = (f: string) => `${import.meta.env.BASE_URL}${name}${f}`, [bin, map, nor, mask] = await Promise.all([fetch(url('.bin')).then(r => { if (!r.ok) throw new Error(`${name}.bin: ${r.status}`); return r.arrayBuffer(); }), pics.loadAsync(url('.jpg')), pics.loadAsync(url('-n.jpg')), pics.loadAsync(url('-m.png'))]);
  map.colorSpace = THREE.SRGBColorSpace; for (const t of [map, nor, mask]) t.anisotropy = 8;
  const [nx, ny, wide, deep, tall] = new Float32Array(bin, 0, 5), W = nx + 1, N = W * (ny + 1), H = new Uint8Array(bin, 20, N), D = new Int8Array(bin, 20 + N, N * 2), P: number[] = [], U: number[] = [], S: number[] = [], I: number[] = [], at = [new Map<number, number>(), new Map<number, number>()]; // H: 0 bỏ, 1 mép (kéo về viền theo D), từ 2 là độ dày
  const put = (k: number, side: number) => { const rim = H[k] < 2, m = at[rim ? 0 : side], old = m.get(k); if (old !== undefined) return old; const i = k % W, j = (k - i) / W, u = i / nx + D[k * 2] / 12 / (wide * tall), v = j / ny + D[k * 2 + 1] / 12 / tall, n = P.length / 3, s = side ? -1 : 1; P.push((u - 0.5) * wide, rim ? 0 : s * (H[k] - 2) / 253 * deep, v - 1); U.push(u, 1 - v); S.push(rim ? 0 : s); m.set(k, n); return n; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * W + i, q = [a, a + 1, a + W, a + W + 1]; if (q.some(k => !H[k]) || q.every(k => H[k] < 2)) continue; for (const s of [0, 1]) { const [p0, p1, p2, p3] = q.map(k => put(k, s)); if (s) I.push(p0, p1, p2, p1, p3, p2); else I.push(p0, p2, p1, p1, p2, p3); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('aSide', new THREE.Float32BufferAttribute(S, 1)); geo.setIndex(I); return { geo, map, nor, mask, wide };
}
/** Nạp trước một khối; đã nạp rồi thì thôi. */
export function relief(name: string) { let p = kept.get(name); if (!p) { p = forge(name).then(r => { done.set(name, r); return r; }); p.catch(e => { console.warn('Không tải được', name, e); }); kept.set(name, p); } return p; }
/** Thần kiếm của từng bậc: mũi ở gốc toạ độ, chuôi về phía -z. */
export const relic = (tier: number) => relief(`kiem/tk${tier}`), relicNow = (tier: number) => done.get(`kiem/tk${tier}`) ?? null;
/** Tranh vẽ dùng làm hiệu ứng; `flat`: dữ liệu chứ không phải màu. */
export async function picture(name: string, flat = false) { const t = await pics.loadAsync(`${import.meta.env.BASE_URL}${name}`); if (!flat) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
