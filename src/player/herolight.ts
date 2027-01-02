import * as THREE from 'three';
import { SUN_DIR, VIEW } from '../core/shading';
import { FAR_PARS, U } from '../world/plant';

/** Bóng đổ riêng cho nhân vật (khoảng 2 mm mỗi điểm): bóng chung của cả đảo quá thô để thấy bóng tóc lên mặt, tay áo lên thân. */
const uMap = { value: null as THREE.Texture | null }, uMat = { value: new THREE.Matrix4() };
const SPAN = 1.7, SIZE = 1536;
/** Bề cao một điểm ảnh của khung vẽ (khung cao 2 đơn vị), để tóc mảnh biết mình có nhỏ hơn một điểm ảnh không. */
export const PIXEL = { value: 0.002 };

export class HeroShadow {
  private rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: true, depthTexture: new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType) });
  private cam = new THREE.OrthographicCamera(-SPAN, SPAN, SPAN, -SPAN, 0.1, 8); private vp = new THREE.Matrix4(); private depth = new Map<THREE.Material, THREE.Material>();
  constructor(private group: THREE.Group) { const d = this.rt.depthTexture!; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; uMap.value ??= d; /* thân thứ hai (Pháp Tướng) không đổ bóng, đừng giành chỗ */ }
  render(r: THREE.WebGLRenderer, center: THREE.Vector3, view: THREE.Camera) {
    PIXEL.value = 2 / Math.max(1, VIEW.h); const c = this.cam; c.position.copy(center).addScaledVector(SUN_DIR, 4); c.lookAt(center); c.updateMatrixWorld();
    const swap: [THREE.Mesh, THREE.Material][] = [];
    this.group.traverse(o => {
      const m = o as THREE.Mesh; if (!m.isMesh) return; const src = m.material as THREE.MeshStandardMaterial; swap.push([m, src]);
      let d = this.depth.get(src) ?? src.userData.shade; if (!d) { d = new THREE.MeshBasicMaterial({ map: src.alphaTest ? src.map : null, alphaTest: src.alphaTest, side: THREE.DoubleSide, colorWrite: false, fog: false }); this.depth.set(src, d); } m.material = d;
    });
    const old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, on = r.shadowMap.enabled; r.shadowMap.autoUpdate = false; r.shadowMap.enabled = false;
    r.setRenderTarget(this.rt); r.clear(); r.render(this.group as unknown as THREE.Scene, c); r.setRenderTarget(old); r.shadowMap.enabled = on; r.shadowMap.autoUpdate = auto;
    for (const [m, s] of swap) m.material = s;
    view.updateMatrixWorld(); this.vp.makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    uMat.value.multiplyMatrices(this.vp, view.matrixWorld);
  }
}

const PARS = `${FAR_PARS}uniform highp sampler2DShadow uHeroMap; uniform mat4 uHeroMat;
float heroShadow(vec3 vp, vec3 n){
  vec4 c = uHeroMat * vec4(vp + n * 0.005, 1.0); if (any(lessThan(c.xyz, vec3(0.0))) || any(greaterThan(c.xyz, vec3(1.0)))) return 1.0;
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, s = 0.0;
  for (int i = 0; i < 8; i++) { float r = sqrt((float(i) + 0.5) / 8.0) * 3.2 / ${SIZE}.0, t = float(i) * 2.399963 + a; s += texture(uHeroMap, vec3(c.xy + vec2(cos(t), sin(t)) * r, c.z - 0.0005)); }
  return s / 8.0;
}
`;
const LIGHTS = 'float wSh = 1.0, sunSh = 1.0;\n' + THREE.ShaderChunk.lights_fragment_begin.replace('vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\t#endif', `vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		#if UNROLLED_LOOP_INDEX == 0
		#ifdef USE_SHADOWMAP
		directLight.color *= farShadow(vDirectionalShadowCoord[0].xyz);
		#endif
		wSh = directLight.color.g / max(directionalLight.color.g, 1e-4);
		{ float hs = heroShadow(geometryPosition, normal); directLight.color *= hs; sunSh = wSh * hs; }
		#endif`);
if (!LIGHTS.includes('heroShadow')) console.warn('herolight: không vá được khối ánh sáng của three.js');

type Kind = 'plain' | 'silk' | 'skin' | 'hair' | 'gem';
const END: Record<Kind, string> = {
  plain: '',
  // lụa mỏng: nắng xuyên từ phía sau làm vải sáng lên
  silk: 'float back = max(dot(-normal, directionalLights[0].direction), 0.0); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * back * 0.05 * wSh;',
  // da: ánh sáng tán xạ dưới bề mặt, đỏ lan xa nhất nên rìa sáng tối ửng ấm
  skin: `{ float nl = dot(normal, directionalLights[0].direction); vec3 k = vec3(0.46, 0.17, 0.09);
    vec3 wr = clamp((nl + k) / (1.0 + k), 0.0, 1.0) - clamp(nl, 0.0, 1.0);
    reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * RECIPROCAL_PI * wr * mix(0.25, 1.0, sunSh) * wSh;
    float edge = sunSh / max(wSh, 1e-3); edge = 4.0 * edge * (1.0 - edge); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(0.055, 0.012, 0.005) * edge * max(nl, 0.0) * wSh; }`,
  hair: '',
  // đá mài vòm: ánh sáng vào một bên thì gom lại ở mép bên kia, nên lòng đá sáng ngược chiều nắng
  gem: `{ vec3 V = normalize(vViewPosition), L = directionalLights[0].direction; float f = 1.0 - max(dot(normal, V), 0.0); vec3 a = normal - V * dot(normal, V), b = V * dot(L, V) - L;
    float g = smoothstep(-0.35, 1.0, dot(a, b) / max(length(a) * length(b), 1e-3)) * f; reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * (0.10 + 0.85 * g) * mix(0.35, 1.0, sunSh) * wSh; }`,
};
/** Tóc: nắng khuếch tán mềm vòng quanh lọn trên nền ánh trời, hai dải sáng chạy ngang sợi (dải hẹp sát gốc, dải rộng lệch về ngọn), thêm ánh trời phủ trên đỉnh. Nắng được khử bớt vàng để tóc giữ màu nâu đen. */
export const HAIR_LIGHT = `{ vec3 L = directionalLights[0].direction, Vv = normalize(vViewPosition), H = normalize(L + Vv), T = vHT / max(length(vHT), 1e-4), Up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), sun = directionalLights[0].color; sun = mix(sun, vec3(dot(sun, vec3(0.30, 0.59, 0.11))), 0.55);
    float nl = dot(normal, L), sf = hx.g - 0.5, lum = (0.55 + 0.9 * hx.r) * hTone; vec3 T1 = normalize(T + normal * (0.08 + sf * 0.24)), T2 = normalize(T + normal * (-0.14 + sf * 0.32)); float d1 = dot(T1, H), d2 = dot(T2, H), d3 = dot(T1, normalize(Up + Vv));
    float a1 = pow(max(0.0, 1.0 - d1 * d1), 60.0), a2 = pow(max(0.0, 1.0 - d2 * d2), 12.0), a3 = pow(max(0.0, 1.0 - d3 * d3), 30.0);
    outgoingLight = diffuseColor.rgb * (mix(vec3(1.14, 1.09, 1.04), vec3(1.34, 1.31, 1.28), 0.5 + 0.5 * dot(normal, Up)) + sun * RECIPROCAL_PI * 0.20 * clamp((nl + 0.45) / 1.45, 0.0, 1.0) * mix(0.25 * wSh, 1.0, sunSh));
    // tóc bạc: cách bắt sáng ở trên chỉnh cho tóc đen, đem dùng cho tóc trắng thì cháy thành một khối. Nền ánh trời hạ xuống, nắng có bên sáng bên tối, khe giữa các sợi ngả xám lam
    float pale = smoothstep(0.10, 0.45, dot(diffuse, vec3(0.30, 0.59, 0.11)));
    if (pale > 0.0) { float st = (0.50 + hx.r) * hTone, up = 0.5 + 0.5 * dot(normal, Up), wr = clamp((nl + 0.30) / 1.30, 0.0, 1.0); vec3 k = diffuse / max(max(diffuse.r, diffuse.g), max(diffuse.b, 1e-3)), body = mix(vec3(0.300, 0.306, 0.325), vec3(0.86), smoothstep(0.30, 1.25, st)) * mix(vec3(1.0), k, 0.8) * hIn;
      outgoingLight = mix(outgoingLight, body * (mix(vec3(0.38, 0.385, 0.41), vec3(0.70, 0.705, 0.72), up) + sun * RECIPROCAL_PI * 0.34 * wr * wr * mix(0.12 * wSh, 1.0, sunSh)), pale); }
    outgoingLight += sun * sunSh * smoothstep(-0.25, 0.55, nl) * (a1 * vec3(0.0270, 0.0260, 0.0250) + a2 * vec3(0.0110, 0.0103, 0.0096)) * lum + vec3(0.030, 0.0300, 0.0300) * a3 * smoothstep(-0.35, 0.8, dot(normal, Up)) * lum; }\n`;

/** Gắn bóng riêng và cách bắt sáng theo loại chất liệu. */
export function lit<T extends THREE.Material>(m: T, kind: Kind = 'plain'): T {
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, { uHeroMap: uMap, uHeroMat: uMat, uFarMap: U.uFarMap, uFarS: U.uFarS, uFarO: U.uFarO, uFarOn: U.uFarOn, uCloudTex: U.uNoise, uCloudT: U.uCloudT }); // bóng tầm xa và bóng mây dùng chung với cảnh
    let f: string = s.fragmentShader; f = f.replace('void main() {', PARS + (kind === 'hair' ? 'varying vec3 vHT; varying vec2 vHU; varying float vHS, vHA;\n' : '') + 'void main() {').replace('#include <lights_fragment_begin>', LIGHTS).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + END[kind]);
    if (kind === 'skin') f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.34, smoothstep(0.56, 0.42, diffuseColor.g / max(diffuseColor.r, 1e-3)));'); // môi bóng hơn da
    if (kind === 'hair') {
      // hairZ = (xích về phía mắt, bề rộng tương đối): vân sợi nội suy theo bề rộng (phép chiếu) nên lọn vót nhanh thì sợi vẫn chụm thẳng về ngọn chứ không gãy khúc ở đường chéo từng ô lưới
      // lọn nhỏ hơn vài điểm ảnh: bỏ khe giữa các sợi và dàn đều độ đậm nhạt cho khỏi lấm tấm (trừ hai làn lông tơ, vốn phải thưa). Ở mép dải rất hẹp, khử răng cưa ngoại suy các giá trị ra ngoài tam giác nên phải kẹp lại, không thì sinh điểm đen
      f = f.replace('#include <map_fragment>', `vec2 hu = vec2(clamp(vHU.x / max(vHU.y, 0.01), 0.0, 64.0), vMapUv.y); vec4 hx = texture2D(map, hu); float hp = fwidth(hu.x) * 8.0, fz = step(0.75, hu.x), ha = mix(hx.a, 1.0, smoothstep(0.03, 0.09, hp) * (1.0 - fz)), hTone = mix(0.62, 1.0, hx.b) * clamp(vHS, 0.1, 1.6); ha = mix(clamp((ha - 0.5) / max(fwidth(ha) * 1.2, 0.25) + 0.5, 0.0, 1.0), ha, fz * smoothstep(0.03, 0.08, hp)) * vHA; if (ha < 0.05) discard;
  hTone = mix(hTone, sqrt(hTone), smoothstep(0.10, 0.45, hp) * 0.5); diffuseColor.rgb *= (0.50 + hx.r) * hTone; diffuseColor.a = ha;\n`)
        .replace('#include <normal_fragment_maps>', 'normal = vNormal / max(length(vNormal), 1e-4); float hIn = 1.0 - 0.35 * smoothstep(0.0, -0.5, dot(normal, normalize(vViewPosition))); if (dot(normal, normalize(vViewPosition)) < -0.15) normal = -normal; diffuseColor.rgb *= hIn;').replace('#include <opaque_fragment>', HAIR_LIGHT + '#include <opaque_fragment>');
      s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec4 hairT; attribute vec2 hairZ; varying vec3 vHT; varying vec2 vHU; varying float vHS, vHA;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\nmvPosition.xyz *= 1.0 - hairZ.x / max(length(mvPosition.xyz), 0.1); gl_Position = projectionMatrix * mvPosition;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHT = (modelViewMatrix * vec4(hairT.xyz, 0.0)).xyz; vHS = hairT.w; vHU = vec2(vMapUv.x, 1.0) * hairZ.y; vHA = 1.0;');
    }
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'hero-' + kind; return m;
}
