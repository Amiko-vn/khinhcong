import * as THREE from 'three';
import { shape } from '../beast/art';
import { blank, colour, relief, send } from '../core/files';

const V = THREE.Vector3, UP = new V(0, 1, 0);
/** Bàn tay Kình Thiên Chưởng: tay người thật dựng từ tranh (`public/kiem/tay.*`), da thịt có chỉ tay, lằn khớp, móng; ánh vàng thấm từ trong ra. `size`: dài bao nhiêu mét; `knuckle`: gốc ngón ở đâu trên chiều dài tay (gốc toạ độ giữa tay, dài 1). */
export const HAND = { size: 24, knuckle: 0.06 };

/** Trong hệ của tay: +y về phía đầu ngón, -x là phía lòng bàn tay. */
export class SkyHand {
  group = new THREE.Group(); private got: Promise<void> | null = null; private mesh: THREE.Mesh; private mat: THREE.MeshStandardMaterial; private dep: THREE.MeshDepthMaterial; private a = new V(); private b = new V(); private m = new THREE.Matrix4();
  private u = { uT: { value: 0 }, uA: { value: 0 }, uHot: { value: 0 }, uCurl: { value: 0 } };
  constructor() {
      this.group.visible = false; this.group.scale.setScalar(HAND.size);
      const map = blank(true), mat = this.mat = new THREE.MeshStandardMaterial({ map, normalMap: blank(false), roughness: 0.46, metalness: 0, envMapIntensity: 0.8 }), dep = this.dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      const bend = `{ float up = position.y - ${HAND.knuckle.toFixed(3)}, w = smoothstep(-0.06, 0.10, up), a = uCurl * w * (0.55 + max(0.0, up) * 1.7), c = cos(a), s = sin(a); vec2 d = vec2(transformed.x, up); if (up > -0.06) { transformed.xy = vec2(d.x * c - d.y * s, ${HAND.knuckle.toFixed(3)} + d.x * s + d.y * c); } }`;
      const noise = `float hh(vec3 p){ return fract(sin(dot(p, vec3(41.3, 289.1, 73.7))) * 43758.5453); } float nn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
      const wire = (s: THREE.WebGLProgramParametersWithUniforms, look: boolean) => {
        Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uCurl; varying vec3 vL;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvL = position; ${bend}`);
        if (look) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n{ float up = position.y - ${HAND.knuckle.toFixed(3)}, a = uCurl * smoothstep(-0.06, 0.10, up) * (0.55 + max(0.0, up) * 1.7), c = cos(a), s = sin(a); objectNormal.xy = vec2(objectNormal.x * c - objectNormal.y * s, objectNormal.x * s + objectNormal.y * c); }`);
        // hiện ra và tan đi theo từng mảng sáng; cổ tay luôn tan vào mây sáng
        const gone = 'float gone = nn(vL * 17.0) * 0.6 + nn(vL * 43.0) * 0.4 - (1.0 - uA) * 1.10 - smoothstep(-0.36, -0.50, vL.y) * 0.95; if (gone < 0.0) discard;';
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uT, uA, uHot; varying vec3 vL; ${noise}`);
        if (!look) { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${gone}`); return; }
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${gone} if (smoothstep(5.0, 17.0, length(vViewPosition)) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
          float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, lum * vec3(1.42, 0.98, 0.52), 0.42) * mix(0.62, 1.05, smoothstep(0.10, 0.46, lum));`)
          .replace('#include <emissivemap_fragment>', `vec3 E = normalize(vViewPosition); float f = pow(1.0 - abs(dot(normalize(normal), E)), 2.4), run = nn(vL * vec3(7.0, 5.0, 7.0) - vec3(0.0, uT * 1.4, 0.0)), palm = smoothstep(0.16, 0.05, lum) * 0.8;
          float wrist = smoothstep(-0.20, -0.46, vL.y), edge = 1.0 - smoothstep(0.0, 0.13, gone);
          totalEmissiveRadiance += vec3(1.00, 0.50, 0.13) * (0.03 + 0.10 * run * run + 0.13 * uHot) * (0.2 + lum * 1.2) + vec3(1.35, 0.78, 0.24) * f * (0.70 + 0.35 * uHot) + vec3(1.7, 0.85, 0.20) * palm * (0.35 + 0.65 * run) + vec3(2.3, 1.45, 0.50) * edge + vec3(1.3, 0.80, 0.28) * wrist * 0.7;`);
      };
      mat.onBeforeCompile = s => wire(s, true); mat.customProgramCacheKey = () => 'tay-troi'; dep.onBeforeCompile = s => wire(s, false); dep.customProgramCacheKey = () => 'tay-troi-bong'; dep.map = map;
      const o = this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), mat); /* bàn tay thật tải sau, tới cảnh giới dùng được mới cần */ o.customDepthMaterial = dep; o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; this.group.add(o);
  }
  /** Tải bàn tay thật, chỉ một lần. */
  load(gl: THREE.WebGLRenderer) { return this.got ??= (async () => { const [g, map, nor] = await Promise.all([shape('kiem/tay.bin'), colour('kiem/tay.avif'), relief('kiem/tay-n.avif')]); await send(gl, [map, nor]); this.mat.map = this.dep.map = map; this.mat.normalMap = nor; this.mesh.geometry = g; })().catch(e => { this.got = null; console.warn('Không tải được bàn tay', e); }); }
  /** `to`: hướng nằm ngang về phía người ra chiêu, đầu ngón quay về đó; `tilt`: ngửa lòng bàn tay về phía người bao nhiêu radian (0 là úp phẳng xuống đất); `curl`: co ngón; `show`: hiện mấy phần. */
  pose(at: THREE.Vector3, to: THREE.Vector3, tilt: number, curl: number, show: number, hot: number, dt: number) {
    this.group.visible = show > 0.001; this.u.uT.value += dt; this.u.uA.value = show; this.u.uHot.value = hot; this.u.uCurl.value = curl; const c = Math.cos(tilt), s = Math.sin(tilt); this.a.copy(UP).multiplyScalar(c).addScaledVector(to, -s); this.b.copy(to).multiplyScalar(c).addScaledVector(UP, s);
    this.group.position.copy(at); this.group.quaternion.setFromRotationMatrix(this.m.makeBasis(this.a, this.b, new V().crossVectors(this.a, this.b)));
  }
  hide() { this.group.visible = false; }
}
