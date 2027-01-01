import * as THREE from 'three';
import { uTime } from '../core/shading';

/** Vẻ ngoài chung của yêu thú: loé trắng khi trúng chưởng, ửng đỏ lúc sắp ra đòn, và tan thành linh khí khi bị hạ. */
export interface Glow { uHit: { value: number }; uRage: { value: number }; uDie: { value: number } }
export const glow = (): Glow => ({ uHit: { value: 0 }, uRage: { value: 0 }, uDie: { value: 0 } });
/** `n0`, `n1`: máy quay gần hơn `n1` mét thì thân thưa dần, tới `n0` thì mất hẳn. `tone`: màu của đốm tan; `at`: biến vị trí dùng để rắc nhiễu (dính theo thân). */
export function enchant<T extends THREE.MeshStandardMaterial>(m: T, g: Glow, tone: string, [n0, n1] = [1.6, 5.2]): T {
  const old = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    old.call(m, s, r); Object.assign(s.uniforms, g); s.uniforms.uWrath = uTime;
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vWas;\nvoid main() {\nvWas = vec3(uv * 9.0, position.x * 0.7);');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vWas; uniform float uHit, uRage, uDie, uWrath;
      float hb(vec3 p){ return fract(sin(dot(p, vec3(41.3, 289.1, 73.7))) * 43758.5453); }
      float nb(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hb(i), hb(i + vec3(1,0,0)), f.x), mix(hb(i + vec3(0,1,0)), hb(i + vec3(1,1,0)), f.x), f.y), mix(mix(hb(i + vec3(0,0,1)), hb(i + vec3(1,0,1)), f.x), mix(hb(i + vec3(0,1,1)), hb(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main() { float gone = 1.0; if (uDie > 0.0) { gone = nb(vWas * 3.0) * 0.65 + nb(vWas * 9.0) * 0.35 - uDie * 1.1 + 0.05; if (gone < 0.0) discard; }
      { float see = smoothstep(${n0.toFixed(2)}, ${n1.toFixed(2)}, length(vViewPosition)); if (see < 1.0 && see < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; } /* thân nằm sát máy quay thì thưa dần, không che người */`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rimB = pow(max(0.0, 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)))), 2.5)${m.alphaTest > 0 ? ' * 0.12' : ''};
      totalEmissiveRadiance += vec3(1.0, 0.86, 0.62) * uHit * (0.07 + 0.75 * rimB) + (uRage > 0.003 ? mix(vec3(0.70, 0.08, 0.02), ${tone} * 0.55, 0.75) * uRage * rimB * smoothstep(0.30, 0.85, nb(vWas * 1.7 - vec3(0.0, 0.0, uWrath * 2.6)) * 0.65 + nb(vWas * 4.3 - vec3(0.0, 0.0, uWrath * 4.4)) * 0.35 + rimB * 0.35) : vec3(0.0)) + ${tone} * (1.0 - smoothstep(0.0, 0.12, gone)) * step(0.001, uDie) * 3.0;`);
  };
  m.customProgramCacheKey = () => `beast-${tone}-${m.alphaTest > 0}-${n1}`; return m;
}
