import * as THREE from 'three';
import { outdoors } from '../world/plant';
import { image } from '../folk/figure';
import { warm } from '../core/warm';
import { damp } from '../core/noise';
import { blocks } from './rider';

/** Vấn Tâm Thạch: tảng đá rêu phong dựng từ tranh. Hai chữ khắc son sáng rực lên trong lúc đá hỏi lòng người. */
export class HeartStone {
  group = new THREE.Group(); private lod: THREE.Mesh[] = []; private asked = false; private hold = 0; private glow = { value: 0 };
  constructor(at: THREE.Vector3, yaw: number) { this.group.position.copy(at); this.group.rotation.y = yaw; }
  async fetch(r: THREE.WebGLRenderer, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget) {
    if (this.asked) return; this.asked = true;
    try {
      const [geo, map, nor] = await Promise.all([blocks('monphai/da.bin'), image('monphai/da.avif'), image('monphai/da-n.avif')]), m = new THREE.MeshStandardMaterial({ map, normalMap: nor, roughness: 0.92, metalness: 0, envMapIntensity: 0.9 });
      // ảnh màu gửi lên card ở dạng thô cho nhanh, nên tự đổi về màu tuyến tính ở đây
      // mặt đá quay khỏi nắng thì bớt gồ ghề, không thì từng hạt sần bắt nắng thành đốm
      m.onBeforeCompile = s => { s.uniforms.uGlow = this.glow; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; float carved = 0.0;').replace('#include <map_fragment>', 'vec4 ink = texture2D(map, vMapUv); carved = smoothstep(0.12, 0.30, ink.r - max(ink.g, ink.b)); diffuseColor.rgb *= mix(ink.rgb / 12.92, pow((ink.rgb + 0.055) / 1.055, vec3(2.4)), step(0.04045, ink.rgb));').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#if NUM_DIR_LIGHTS > 0\nnormal = normalize(mix(nonPerturbedNormal, normal, mix(0.12, 1.0, smoothstep(0.06, 0.40, dot(nonPerturbedNormal, directionalLights[0].direction)))));\n#endif').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(2.6, 0.62, 0.20) * carved * uGlow;'); }; m.customProgramCacheKey = () => 'van-tam-thach'; outdoors(m);
      const tmp = new THREE.Group(); this.lod = geo.map((g, i) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.visible = !i; tmp.add(o); return o; }); tmp.position.copy(this.group.position);
      for (const t of [map, nor]) { await new Promise(f => requestAnimationFrame(f)); r.initTexture(t); } await warm(r, tmp, cam, scene, rt); for (const o of this.lod) this.group.add(o);
    } catch (e) { console.warn('Không tải được Vấn Tâm Thạch', e); }
  }
  /** Đá đang hỏi: chữ sáng lên thêm chừng `t` giây nữa rồi mới dịu đi. */
  ask(t = 1) { this.hold = Math.max(this.hold, t); }
  update(dt: number, cam: THREE.Vector3) {
    this.hold = Math.max(0, this.hold - dt); this.glow.value += ((this.hold > 0 ? 1 : 0.06) - this.glow.value) * damp(this.hold > 0 ? 3 : 1.1, dt); const d = cam.distanceTo(this.group.position); this.lod.forEach((o, i) => { o.visible = d < 420 && (d < 45 ? i === 0 : i === this.lod.length - 1); });
  }
}
