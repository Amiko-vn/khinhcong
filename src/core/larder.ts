import * as THREE from 'three';
import { send } from './files';
import { warm } from './warm';

/** Bộ đồ để đưa hình mới lên card giữa lúc chơi. */
export interface Kit { r: THREE.WebGLRenderer; cam: THREE.Camera; scene: THREE.Scene; rt: THREE.WebGLRenderTarget | null }
/** Có từ lúc vào chơi. */
export const stage: { kit: Kit | null } = { kit: null };
/** Vật mới tải giữa lúc chơi: đưa ảnh lên card, dịch và vẽ nháp xong rồi hãy cho hiện. Chưa vào chơi thì khỏi, vì lúc nạp game mọi thứ được vẽ thử một lượt. */
export async function ripen(g: THREE.Object3D) { const k = stage.kit; if (k) { await send(k.r, prints(g)); await warm(k.r, g, k.cam, k.scene, k.rt); } }
/** Mọi ảnh mà các chất liệu trong `g` đang dùng. */
export const prints = (g: THREE.Object3D) => { const l = new Set<THREE.Texture>(); g.traverse(o => { for (const m of [(o as THREE.Mesh).material].flat()) if (m) { for (const v of Object.values(m)) if ((v as THREE.Texture | null)?.isTexture) l.add(v as THREE.Texture); for (const u of Object.values((m as THREE.ShaderMaterial).uniforms ?? {})) if ((u?.value as THREE.Texture | null)?.isTexture) l.add(u.value as THREE.Texture); } }); return l; };

/** Kho hình tải dần giữa lúc chơi: cần món nào mới tải món ấy, mỗi lúc một món; ảnh lên card mỗi khung hình một tấm, chương trình vẽ dịch và vẽ nháp xong mới giao. Tải hỏng thì nửa phút sau thử lại. */
export class Larder<T extends object> {
  readonly got: Partial<T> = {}; private kit: Kit | null = null; private now: keyof T | null = null; private later = new Map<keyof T, number>(); /** Mỗi món giữ một vật mẫu: vật mẫu còn thì chương trình vẽ của nó không bị xoá khi con cuối cùng chết. */ private kept: THREE.Object3D[] = [];
  /** `load`: cách tải từng món; `model`: dựng vật mẫu từ món vừa tải để dịch và vẽ nháp; `done`: món ấy dùng được rồi. */
  constructor(private load: { [K in keyof T]: () => Promise<T[K]> }, private model: (k: keyof T, a: T[keyof T]) => THREE.Object3D[], private done?: (k: keyof T, a: T[keyof T]) => void) {}
  start(kit: Kit) { this.kit = kit; }
  /** Đang cần những món này, món gấp đứng trước. Gọi mỗi khung hình cũng được. */
  want(list: Iterable<keyof T>) {
    if (!this.kit || this.now !== null) return; const t = performance.now();
    for (const k of list) if (!(k in this.got) && (this.later.get(k) ?? 0) < t) { this.now = k; this.bring(k, this.kit).catch(e => { console.warn(`Chưa tải được ${String(k)}`, e); this.later.set(k, performance.now() + 30000); }).finally(() => { this.now = null; }); return; }
  }
  private async bring(k: keyof T, { r, cam, scene, rt }: Kit) {
    const a = await this.load[k](), list = this.model(k, a); for (const g of list) { await send(r, prints(g)); await warm(r, g, cam, scene, rt); } this.kept.push(...list); this.got[k] = a; this.done?.(k, a);
  }
}

/** Mảnh tí hon đổ bóng đủ kiểu (lưới thường, lưới có xương; ảnh có chỗ thủng hay không; một mặt, hai mặt). Vẽ một lần lúc nạp game thì mọi chương trình vẽ bóng của thú tải sau đã có sẵn. */
export function chips() {
  const o: THREE.Mesh[] = [], map = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); map.needsUpdate = true;
  for (const side of [THREE.FrontSide, THREE.DoubleSide] as const) for (const hole of [0, 0.45]) for (const bone of [false, true]) {
    const g = new THREE.PlaneGeometry(0.001, 0.001), m = new THREE.MeshStandardMaterial({ map, side, alphaTest: hole }); let q: THREE.Mesh;
    if (bone) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(16), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(16).fill(255), 4, true)); const s = new THREE.SkinnedMesh(g, m), b = new THREE.Bone(); s.add(b); s.bind(new THREE.Skeleton([b])); q = s; } else q = new THREE.Mesh(g, m);
    q.castShadow = true; q.visible = q.frustumCulled = false; o.push(q);
  }
  return o;
}
