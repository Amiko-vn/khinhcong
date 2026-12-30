import * as THREE from 'three';
import { plates } from '../core/files';
import type { Part, Plate } from '../core/unpack';

/** Nạp ảnh trong `public/world/` thành texture. Ảnh do các script trong `tools/bake-world/` đóng gói, rồi `tools/pack/anh.py` nén lại. */
const setup = <T extends THREE.Texture>(t: T, srgb: boolean, aniso: number, repeat: boolean) => {
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
};
const get = (l: Part[]) => plates(l.map(p => ({ ...p, url: `world/${p.url}.avif` })));
/** Ảnh dọc gồm nhiều ô vuông chồng lên nhau thành một xấp texture lặp. */
const stack = (p: Plate, srgb: boolean, aniso = 8) => { const t = new THREE.DataArrayTexture(p.data as Uint8Array<ArrayBuffer>, p.width, p.width, p.height / p.width); t.format = THREE.RGBAFormat; return setup(t, srgb, aniso, true); };
const sheet = (p: Plate, srgb: boolean, aniso: number) => setup(new THREE.DataTexture(p.data as Uint8Array<ArrayBuffer>, p.width, p.height, THREE.RGBAFormat), srgb, aniso, false);
/** Một bộ vật liệu: màu kèm độ cao ở kênh alpha, và vân nổi kèm bóng khe ở kênh xanh dương. */
const ground = (f: string) => get([{ url: f, rgb: 0 }, { url: `${f}-h`, to: [[0, 3]] }, { url: `${f}-n`, to: [[1, 0], [1, 1]] }, { url: `${f}-b`, to: [[1, 2]] }]);
/** Ảnh cây cỏ: độ phủ nằm ở kênh alpha. */
const leaves = (f: string) => get([{ url: f, rgb: 0 }, { url: `${f}-a`, to: [[0, 3]] }]);
export interface Art { flora: THREE.DataTexture; herbs: THREE.DataTexture; bark: THREE.DataArrayTexture; land: THREE.DataArrayTexture; landN: THREE.DataArrayTexture; build: THREE.DataArrayTexture; buildN: THREE.DataArrayTexture; statueN: THREE.DataTexture; statueM: THREE.DataTexture; spray: THREE.DataTexture }
export async function loadArt(): Promise<Art> {
  const [[l, n], [c, d], [f], [b], [sn], [sm], [th], [sp]] = await Promise.all([ground('land'), ground('build'), leaves('flora'), get([{ url: 'bark', rgb: 0 }]), get([{ url: 'tuong-n', to: [[0, 0], [0, 1]] }, { url: 'tuong-b', to: [[0, 2]] }]), get([{ url: 'tuong-m', to: [[0, 0], [0, 1], [0, 2]] }]), leaves('thao'), get([{ url: 'nuoc', to: [[0, 0]] }])]);
  return {
    herbs: sheet(th, true, 4), flora: sheet(f, true, 4), bark: stack(b, true, 4), land: stack(l, true), landN: stack(n, false), build: stack(c, true), buildN: stack(d, false), statueN: sheet(sn, false, 8), statueM: sheet(sm, false, 8),
    spray: setup(new THREE.DataTexture(Uint8Array.from({ length: sp.width * sp.height }, (_, i) => sp.data[i * 4]), sp.width, sp.height, THREE.RedFormat), false, 4, false),
  };
}
