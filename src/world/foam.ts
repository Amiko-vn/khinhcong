import * as THREE from 'three';
import { fbm2, clamp } from '../core/noise';

let tex: THREE.DataTexture | null = null;
/** R: đốm khói tròn mềm, G: nhiễu lặp để làm tơi mép. */
export function pfoamTex() {
  if (tex) return tex;
  const N = 128, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, r = Math.hypot(x / N - 0.5, y / N - 0.5) * 2, n = fbm2((x / N) * 4, (y / N) * 4, 4, 4);
    d[i] = clamp((1 - r) * 1.25 + n * 0.45 * (1 - r), 0, 1) ** 1.6 * 255;
    d[i + 1] = clamp(0.5 + n, 0, 1) * 255; d[i + 2] = 0; d[i + 3] = 255;
  }
  tex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  return tex;
}
