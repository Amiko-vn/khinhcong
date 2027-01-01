import * as THREE from 'three';
import { outdoors } from '../world/plant';
import { image } from '../folk/figure';
import { warm } from '../core/warm';
import { damp } from '../core/noise';
import { uTime } from '../core/shading';
import { blocks } from '../sect/rider';

/** Năm vòng khắc trên Trắc Linh Trụ nằm ở phần nào của chiều cao, và cột cao mấy mét. */
const BAND = [0.241, 0.378, 0.512, 0.649, 0.771], TALL = 6.4;
/** Trắc Linh Trụ: cột đá cổ, đặt tay lên thì linh khí dâng theo năm vòng khắc. Linh khí dồn vào quá nhiều thì nứt, và để nứt như thế. */
export class Pillar {
  readonly group = new THREE.Group(); private lod: THREE.Mesh[] = []; private asked = false; private u = { uLevel: { value: 0 }, uLit: { value: 0 }, uCrack: { value: 0 }, uTime };
  /** Linh khí dâng tới vạch thứ mấy; đang đo thì `lit` là 1. */ level = 0; lit = 0; /** Đã nứt chưa. */ broken = false;
  constructor(at: THREE.Vector3, yaw: number) { this.group.position.copy(at); this.group.rotation.y = yaw; }
  async fetch(r: THREE.WebGLRenderer, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget) {
    if (this.asked) return; this.asked = true;
    try {
      const [geo, map, nor] = await Promise.all([blocks('monphai/tru.bin'), image('monphai/tru.avif'), image('monphai/tru-n.avif')]), m = new THREE.MeshStandardMaterial({ map, normalMap: nor, roughness: 0.72, metalness: 0, envMapIntensity: 0.9 });
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vQ; uniform float uLevel, uLit, uCrack, uTime;
vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5); }
// khoảng cách tới đường ranh của các ô: dùng làm vết nứt toả ra từ vòng thứ năm
float rift(vec2 x){ vec2 n = floor(x), f = fract(x), mg, mr; float d = 8.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), r = g + h2(n + g) - f; float q = dot(r, r); if (q < d) { d = q; mr = r; mg = g; } } d = 8.0; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = mg + vec2(i, j), r = g + h2(n + g) - f; if (dot(mr - r, mr - r) > 1e-5) d = min(d, dot(0.5 * (mr + r), normalize(r - mr))); } return d; }`)
          .replace('#include <map_fragment>', `vec4 ink = texture2D(map, vMapUv); vec3 lin = mix(ink.rgb / 12.92, pow((ink.rgb + 0.055) / 1.055, vec3(2.4)), step(0.04045, ink.rgb)); diffuseColor.rgb *= lin;
float ang = atan(vQ.x, vQ.z), hy = vQ.y / ${TALL.toFixed(1)}; vec2 wob = vec2(sin(hy * 31.0 + ang * 3.0), cos(hy * 23.0 - ang * 2.0)) * 0.10; float away = length(vec2(ang * 0.55, (hy - 0.62) * 2.6)), cut = (1.0 - smoothstep(0.012, 0.05, rift(vec2(ang * 1.3 + 9.0, vQ.y * 1.25) + wob))) * smoothstep(uCrack * 1.5, uCrack * 1.5 - 0.35, away) * step(0.01, uCrack); diffuseColor.rgb *= 1.0 - 0.86 * cut;`)
          .replace('#include <emissivemap_fragment>', `float glowing = 0.0; ${BAND.map((b, i) => `{ float d = abs(hy - ${b.toFixed(3)}); glowing += smoothstep(${i}.05, ${i}.95, uLevel) * (exp(-d * d * 5200.0) * 1.4 + exp(-d * 34.0) * 0.16); }`).join(' ')}
glowing *= uLit * (0.86 + 0.14 * sin(uTime * 7.0 + hy * 40.0)); vec3 qi = mix(vec3(0.30, 0.85, 1.55), vec3(1.75, 1.15, 0.38), smoothstep(2.4, 4.6, uLevel)); totalEmissiveRadiance += qi * glowing * 1.5 + qi * cut * uLit * 1.6;`);
      }; m.customProgramCacheKey = () => 'trac-linh-tru'; outdoors(m);
      const tmp = new THREE.Group(); this.lod = geo.map((g, i) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.visible = !i; tmp.add(o); return o; }); tmp.position.copy(this.group.position);
      for (const t of [map, nor]) { await new Promise(f => requestAnimationFrame(f)); r.initTexture(t); } await warm(r, tmp, cam, scene, rt); for (const o of this.lod) this.group.add(o);
    } catch (e) { console.warn('Không tải được Trắc Linh Trụ', e); }
  }
  update(dt: number, cam: THREE.Vector3) {
    this.u.uLevel.value += (this.level - this.u.uLevel.value) * damp(9, dt); this.u.uLit.value += (this.lit - this.u.uLit.value) * damp(this.lit ? 4 : 1.2, dt); this.u.uCrack.value += ((this.broken ? 1 : 0) - this.u.uCrack.value) * damp(5, dt); const d = cam.distanceTo(this.group.position); this.lod.forEach((o, i) => { o.visible = d < 420 && (d < 45 ? i === 0 : i === this.lod.length - 1); });
  }
}
