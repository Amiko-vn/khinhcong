import * as THREE from 'three';

/** Nạp ảnh trong `public/world/` thành texture. Ảnh do các script trong `tools/bake-world/` đóng gói. */
async function pixels(url: string) {
  const r = await fetch(import.meta.env.BASE_URL + 'world/' + url); if (!r.ok) throw new Error(`thiếu ảnh ${url}`);
  const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), c = document.createElement('canvas'); c.width = b.width; c.height = b.height;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(b, 0, 0); b.close(); return g.getImageData(0, 0, c.width, c.height);
}
const setup = <T extends THREE.Texture>(t: T, srgb: boolean, aniso: number, repeat: boolean) => {
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
};
/** Màu lấy từ ảnh thứ nhất, kênh alpha lấy từ kênh đỏ của ảnh thứ hai. */
async function join(rgb: string, a: string) {
  const [p, q] = await Promise.all([pixels(rgb), pixels(a)]), x = p.data, y = q.data; for (let i = 0; i < x.length; i += 4) x[i + 3] = y[i]; return p;
}
/** Ảnh dọc gồm nhiều ô vuông chồng lên nhau thành một xấp texture lặp. */
const stack = (p: ImageData, srgb: boolean, aniso = 8) => {
  const n = p.height / p.width, t = new THREE.DataArrayTexture(new Uint8Array(p.data.buffer), p.width, p.width, n); t.format = THREE.RGBAFormat; return setup(t, srgb, aniso, true);
};
export interface Art { flora: THREE.DataTexture; herbs: THREE.DataTexture; bark: THREE.DataArrayTexture; land: THREE.DataArrayTexture; landN: THREE.DataArrayTexture; build: THREE.DataArrayTexture; buildN: THREE.DataArrayTexture; statueN: THREE.DataTexture; statueM: THREE.DataTexture; spray: THREE.DataTexture }
const flat = (p: ImageData) => setup(new THREE.DataTexture(new Uint8Array(p.data.buffer), p.width, p.height, THREE.RGBAFormat), false, 8, false);
export async function loadArt(): Promise<Art> {
  const [f, b, l, n, c, d, sn, sm, th, sp] = await Promise.all([join('flora.jpg', 'flora-a.jpg'), pixels('bark.jpg'), join('land.jpg', 'land-h.jpg'), pixels('land-n.jpg'), join('build.jpg', 'build-h.jpg'), pixels('build-n.jpg'), pixels('tuong-n.jpg'), pixels('tuong-m.jpg'), join('thao.jpg', 'thao-a.jpg'), pixels('nuoc.jpg')]);
  return {
    herbs: setup(new THREE.DataTexture(new Uint8Array(th.data.buffer), th.width, th.height, THREE.RGBAFormat), true, 4, false),
    flora: setup(new THREE.DataTexture(new Uint8Array(f.data.buffer), f.width, f.height, THREE.RGBAFormat), true, 4, false),
    bark: stack(b, true, 4), land: stack(l, true), landN: stack(n, false), build: stack(c, true), buildN: stack(d, false), statueN: flat(sn), statueM: flat(sm),
    spray: setup(new THREE.DataTexture(Uint8Array.from({ length: sp.width * sp.height }, (_, i) => sp.data[i * 4]), sp.width, sp.height, THREE.RedFormat), false, 4, false),
  };
}
