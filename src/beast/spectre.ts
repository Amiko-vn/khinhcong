import * as THREE from 'three';
import type { Hue } from '../core/burst';
import { uTime } from '../core/shading';

/** Hư ảnh: thân thật, xương thật, mắt thật, nhưng da thịt hoá thành linh quang. `uGA`: rõ cỡ nào; `uGK`: đã hiện từ chân lên tới đâu (0 chưa có gì, 1 đủ cả thân). */
export interface Shade { uGA: { value: number }; uGK: { value: number }; uGC: { value: THREE.Color }; uGH: { value: THREE.Color }; uGT: { value: number } }
/** Biến cả con thú `g` thành hư ảnh. `low`, `tall`: chân và đỉnh đầu ở độ cao nào trên khối gốc. Mỗi lưới vẽ hai lượt: lượt đầu chỉ ghi độ sâu, để không nhìn xuyên thấy chân bên kia qua bụng. */
export function spectre(g: THREE.Object3D, body: Hue, rim: Hue, low: number, tall: number): Shade {
  const u: Shade = { uGA: { value: 1 }, uGK: { value: 1 }, uGC: { value: new THREE.Color(...body) }, uGH: { value: new THREE.Color(...rim) }, uGT: uTime }, list: THREE.Mesh[] = []; g.traverse(o => { if ((o as THREE.Mesh).isMesh) list.push(o as THREE.Mesh); });
  const dress = (m: THREE.MeshStandardMaterial, deep: boolean) => {
    const old = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (s, r) => {
      old.call(m, s, r); Object.assign(s.uniforms, u); const eyed = s.fragmentShader.includes('vec3 eyeLight');
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vGh;\nvoid main() {\nvGh = position;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vGh; uniform float uGA, uGK, uGT; uniform vec3 uGC, uGH;
        float hg(vec3 p){ return fract(sin(dot(p, vec3(41.3, 289.1, 73.7))) * 43758.5453); }
        float ng(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hg(i), hg(i + vec3(1,0,0)), f.x), mix(hg(i + vec3(0,1,0)), hg(i + vec3(1,1,0)), f.x), f.y), mix(mix(hg(i + vec3(0,0,1)), hg(i + vec3(1,0,1)), f.x), mix(hg(i + vec3(0,1,1)), hg(i + vec3(1,1,1)), f.x), f.y), f.z); }
        void main() {`).replace('#include <opaque_fragment>', `{
        float gs = 1.0 / ${(tall - low).toFixed(3)}, gy = clamp((vGh.y - ${low.toFixed(3)}) * gs, 0.0, 1.0); vec3 gp = vGh * gs; float ga = ng(vec3(gp.xz * 7.0, gp.y * 5.0 - uGT * 1.1)), gb = ng(vec3(gp.zx * 19.0, gp.y * 13.0 - uGT * 2.3)), gn = ga * 0.62 + gb * 0.38;
        float gu = smoothstep(uGK * 1.45 - 0.22, uGK * 1.45, gy + (gn - 0.5) * 0.45); if (gu > 0.97 || uGA < 0.004) discard;
        float gf = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 1.8), gl = dot(outgoingLight, vec3(0.34, 0.46, 0.20)), ge = gu * (1.0 - gu) * 4.0;
        vec3 gc = uGC * (0.03 + 1.25 * gl) * (0.60 + 0.70 * gn) + uGH * (gf * (0.75 + 0.9 * gn) + ge * 1.3 + smoothstep(0.66, 0.84, gn) * 0.16) + totalEmissiveRadiance * 0.25;
        float go = clamp(0.80 + 0.10 * gl + 0.15 * gf, 0.0, 0.95); ${eyed ? 'gc = mix(gc, diffuseColor.rgb * 0.6, eyeIn) + eyeLight * 1.4; go = max(go, eyeIn * 0.95);' : ''}
        float gk = uGA * (1.0 - gu) * smoothstep(1.5, 7.0, length(vViewPosition)); /* sát ống kính thì tan, khỏi che mắt người chơi */ gl_FragColor = vec4(gc * gk, go * gk); }`);
    };
    m.customProgramCacheKey = () => `hu-anh-${deep}-${low}-${tall}-${key()}`; m.transparent = true; m.alphaToCoverage = false; m.fog = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.depthWrite = deep; m.colorWrite = !deep; if (!deep) m.depthFunc = THREE.LessEqualDepth; return m;
  };
  const done = new Map<THREE.Material, THREE.MeshStandardMaterial>(); // hai lưới chung một chất liệu (cánh và đuôi Chu Tước) thì chỉ hoá một lần: hoá hai lần là hỏng shader, mất cả cánh
  for (const m of list) {
    const first = m.material as THREE.MeshStandardMaterial, was = first.onBeforeCompile, key = first.customProgramCacheKey; let twin = done.get(first)!; if (!twin) { done.set(first, twin = first.clone()); twin.onBeforeCompile = was; twin.customProgramCacheKey = key.bind(first); dress(twin, true); dress(first, false); }
    const s = m as unknown as THREE.SkinnedMesh, o = s.isSkinnedMesh ? new THREE.SkinnedMesh(m.geometry, twin) : new THREE.Mesh(m.geometry, twin), b = o as unknown as THREE.SkinnedMesh; if (s.isSkinnedMesh) { b.bind(s.skeleton, s.bindMatrix); b.boundingSphere = s.boundingSphere; } if (s.isSkinnedMesh) { o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale); } o.frustumCulled = m.frustumCulled; o.renderOrder = 9.8; m.renderOrder = 10; m.castShadow = m.receiveShadow = false; (s.isSkinnedMesh ? m.parent! : m).add(o); // lưới thường thì gắn thẳng vào bản gốc: chân rồng đi đâu bản ghi độ sâu theo đó
  }
  return u;
}
