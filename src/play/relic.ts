import * as THREE from 'three';

/** Thân thần kiếm: khối chạm nổi dựng từ tranh vẽ (`public/kiem/tk<bậc>.*`). Kiếm dài đúng 1, mũi ở gốc toạ độ, chuôi về phía -z, bề mặt quay về ±y. */
export interface Relic { geo: THREE.BufferGeometry; map: THREE.Texture; nor: THREE.Texture; mask: THREE.Texture; wide: number }
const kept = new Map<number, Promise<Relic>>(), done = new Map<number, Relic>(), pics = new THREE.TextureLoader();
async function forge(tier: number): Promise<Relic> {
  const url = (f: string) => `${import.meta.env.BASE_URL}kiem/tk${tier}${f}`, [bin, map, nor, mask] = await Promise.all([fetch(url('.bin')).then(r => { if (!r.ok) throw new Error(`tk${tier}.bin: ${r.status}`); return r.arrayBuffer(); }), pics.loadAsync(url('.jpg')), pics.loadAsync(url('-n.jpg')), pics.loadAsync(url('-m.png'))]);
  map.colorSpace = THREE.SRGBColorSpace; for (const t of [map, nor, mask]) t.anisotropy = 8;
  const [nx, ny, wide, deep, tall] = new Float32Array(bin, 0, 5), W = nx + 1, N = W * (ny + 1), H = new Uint8Array(bin, 20, N), D = new Int8Array(bin, 20 + N, N * 2), P: number[] = [], U: number[] = [], S: number[] = [], I: number[] = [], at = [new Map<number, number>(), new Map<number, number>()]; // H: 0 bỏ, 1 mép (kéo về viền theo D), từ 2 là độ dày
  const put = (k: number, side: number) => { const rim = H[k] < 2, m = at[rim ? 0 : side], old = m.get(k); if (old !== undefined) return old; const i = k % W, j = (k - i) / W, u = i / nx + D[k * 2] / 12 / (wide * tall), v = j / ny + D[k * 2 + 1] / 12 / tall, n = P.length / 3, s = side ? -1 : 1; P.push((u - 0.5) * wide, rim ? 0 : s * (H[k] - 2) / 253 * deep, v - 1); U.push(u, 1 - v); S.push(rim ? 0 : s); m.set(k, n); return n; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * W + i, q = [a, a + 1, a + W, a + W + 1]; if (q.some(k => !H[k]) || q.every(k => H[k] < 2)) continue; for (const s of [0, 1]) { const [p0, p1, p2, p3] = q.map(k => put(k, s)); if (s) I.push(p0, p1, p2, p1, p3, p2); else I.push(p0, p2, p1, p1, p2, p3); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('aSide', new THREE.Float32BufferAttribute(S, 1)); geo.setIndex(I); return { geo, map, nor, mask, wide };
}
/** Nạp trước thanh kiếm của bậc này; đã nạp rồi thì thôi. */
export function relic(tier: number) { let p = kept.get(tier); if (!p) { p = forge(tier).then(r => { done.set(tier, r); return r; }); p.catch(e => { console.warn('Không tải được thần kiếm', e); }); kept.set(tier, p); } return p; }
export const relicNow = (tier: number) => done.get(tier) ?? null;
