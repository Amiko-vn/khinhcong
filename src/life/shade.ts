import * as THREE from 'three';
import { SUN_DIR } from '../core/shading';
import { damp, sstep } from '../core/noise';
import { outdoors } from '../world/plant';

/**
 * Bóng đổ riêng, nét tới từng lọn tóc, cho vài đạo hữu đứng sát máy quay, như nhân vật chính (`src/player/herolight.ts`): bóng chung của cả đảo mỗi điểm rộng năm phân, không thấy nổi bóng tóc lên mặt hay tay áo lên thân.
 * Mỗi người một ô trong tấm bóng chung. `SPAN`: nửa bề rộng một ô (mét); `REACH`: xa hơn chừng này mét thì mắt không phân biệt được nữa, bóng nhạt dần rồi thôi.
 */
const SLOTS = 2, SIZE = 1024, SPAN = 1.15, DEEP = 7, REACH = 8.5, V = THREE.Vector3;
const uMap = { value: null as THREE.Texture | null }, uMat = { value: Array.from({ length: SLOTS }, () => new THREE.Matrix4()) }, uOn = { value: new Float32Array(SLOTS) };

const PARS = /* glsl */ `uniform highp sampler2DShadow uNearMap; uniform mat4 uNearMat[${SLOTS}]; uniform float uNearOn[${SLOTS}];
float nearShadow(vec3 vp, vec3 n){
  float all = 1.0;
  for (int k = 0; k < ${SLOTS}; k++) {
    if (uNearOn[k] <= 0.0) continue; vec3 c = (uNearMat[k] * vec4(vp + n * 0.006, 1.0)).xyz; if (any(lessThan(c, vec3(0.004, 0.004, 0.0))) || any(greaterThan(c, vec3(0.996, 0.996, 1.0)))) continue;
    float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, s = 0.0;
    for (int i = 0; i < 8; i++) { float r = sqrt((float(i) + 0.5) / 8.0) * 2.6 / ${SIZE}.0, t = float(i) * 2.399963 + a; vec2 p = c.xy + vec2(cos(t), sin(t)) * r; s += texture(uNearMap, vec3((p.x + float(k)) / ${SLOTS}.0, p.y, c.z - 0.0007)); }
    all *= mix(1.0, s / 8.0, uNearOn[k]);
  }
  return all;
}
`;
/** Chất liệu của đạo hữu ngoài trời: bóng tầm xa của đảo, thêm bóng riêng khi đứng gần. `selfSh` trong phần tô là bóng riêng ấy. */
export function close<T extends THREE.Material>(m: T): T {
  outdoors(m); const old = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s: any, r: any) => {
    old.call(m, s, r); Object.assign(s.uniforms, { uNearMap: uMap, uNearMat: uMat, uNearOn: uOn }); let f: string = s.fragmentShader;
    if (!f.includes('float selfSh')) f = f.replace('void main() {', 'float selfSh = 1.0;\nvoid main() {'); if (!f.includes('vec3 sunFar')) f = f.replace('void main() {', 'vec3 sunFar = vec3(0.0);\nvoid main() {');
    if (!f.includes('sunNow = directLight.color;')) console.warn('shade: không gắn được bóng riêng'); s.fragmentShader = f.replace('void main() {', PARS + 'void main() {').replace('sunNow = directLight.color;', 'sunFar = directLight.color; selfSh = nearShadow( geometryPosition, normal ); directLight.color *= selfSh; sunNow = directLight.color;');
  }; m.customProgramCacheKey = () => 'gan-' + key; return m;
}

/** Những khối vẽ nên một người, và số liệu của riêng người ấy trong khung hình này. */
export interface Sitter { id: unknown; d: number; at: THREE.Vector3; /** Khối thân, tóc đọc hàng xương `row`; tà áo đọc hàng vải `sewn`. */ body: THREE.InstancedMesh[]; robe: THREE.InstancedMesh[]; row: number; sewn: number; tint: number; seed: number }
interface Slot { who: unknown; k: number; cam: THREE.OrthographicCamera; group: THREE.Group; set: Sitter | null }

export class NearShade {
  private rt = new THREE.WebGLRenderTarget(SIZE * SLOTS, SIZE, { depthBuffer: true, depthTexture: new THREE.DepthTexture(SIZE * SLOTS, SIZE, THREE.UnsignedIntType) }); private vp = new THREE.Matrix4(); private aim = new V(); private last = 0; /** Khung trước có bóng; lần đầu cũng coi như có, để tấm bóng được dựng lên trước khi có ai đọc nó. */ private clear = true;
  private slots: Slot[] = Array.from({ length: SLOTS }, () => ({ who: null, k: 0, cam: new THREE.OrthographicCamera(-SPAN, SPAN, SPAN, -SPAN, 0.1, DEEP), group: new THREE.Group(), set: null })); private twins: Map<THREE.InstancedMesh, THREE.InstancedMesh>[] = Array.from({ length: SLOTS }, () => new Map());
  constructor() { const d = this.rt.depthTexture!; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; uMap.value = d; }
  /** Dựng tấm bóng trống: chưa dựng mà đã có chất liệu đọc nó thì card bỏ không vẽ. */
  open(r: THREE.WebGLRenderer) { const old = r.getRenderTarget(); r.setRenderTarget(this.rt); r.clear(); r.setRenderTarget(old); }
  /** Bản sao chỉ vẽ một người: dùng chung khối và chất liệu đổ bóng, riêng số hàng. */
  private twin(i: number, o: THREE.InstancedMesh) {
    let t = this.twins[i].get(o); if (t) return t; const g = new THREE.BufferGeometry(), q = o.geometry; for (const n in q.attributes) if (n !== 'iSelf') g.setAttribute(n, q.attributes[n]); g.setIndex(q.index); g.setAttribute('iSelf', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    t = new THREE.InstancedMesh(g, o.customDepthMaterial!, 1); t.frustumCulled = false; t.matrixAutoUpdate = false; this.twins[i].set(o, t); return t;
  }
  private dress(i: number, s: Sitter) {
    const g = this.slots[i].group; for (const c of g.children) c.visible = false; const put = (o: THREE.InstancedMesh, row: number) => { const t = this.twin(i, o), a = t.geometry.getAttribute('iSelf') as THREE.InstancedBufferAttribute; if (t.parent !== g) g.add(t); t.visible = true; t.setMatrixAt(0, M.makeTranslation(s.at.x, s.at.y, s.at.z)); t.instanceMatrix.needsUpdate = true; a.setXYZW(0, row, 0, s.tint, s.seed); a.needsUpdate = true; };
    for (const o of s.body) put(o, s.row); if (s.sewn >= 0) for (const o of s.robe) put(o, s.sewn);
  }
  /** Chọn ai được bóng riêng rồi vẽ bóng của họ. Người vừa ra khỏi tầm thì bóng nhạt dần mới nhường ô. `near`: những người đang hiện, gần trước. */
  render(r: THREE.WebGLRenderer, view: THREE.Camera, near: readonly Sitter[]) {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; const want = near.slice(0, SLOTS).filter(s => s.d < REACH);
    for (const s of this.slots) { s.set = near.find(q => q.id === s.who) ?? null; if (!s.set) { s.who = null; s.k = 0; } else if (!want.includes(s.set)) { const edge = want.length ? want[want.length - 1].d : 0; if (want.length < SLOTS || s.set.d > edge + 0.6) { s.k -= dt * 5; if (s.k <= 0) { s.who = s.set = null; s.k = 0; } } } else s.k += (1 - s.k) * damp(9, dt); }
    for (const q of want) if (!this.slots.some(s => s.who === q.id)) { const s = this.slots.find(x => !x.who); if (s) { s.who = q.id; s.set = q; s.k = 0.02; } }
    let any = false; for (let i = 0; i < SLOTS; i++) { const s = this.slots[i], on = s.set ? Math.min(1, s.k) * sstep(REACH, REACH - 2, s.set.d) : 0; uOn.value[i] = on; if (on > 0) any = true; } if (!any && !this.clear) return; this.clear = any;
    const old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, en = r.shadowMap.enabled, clean = r.autoClear; r.shadowMap.autoUpdate = false; r.shadowMap.enabled = false; r.autoClear = false; this.rt.viewport.set(0, 0, SIZE * SLOTS, SIZE); r.setRenderTarget(this.rt); r.clear(); view.updateMatrixWorld();
    for (let i = 0; i < SLOTS; i++) {
      const s = this.slots[i]; if (uOn.value[i] <= 0 || !s.set) continue; this.dress(i, s.set); const c = s.cam; this.aim.copy(s.set.at).y += 0.95; c.position.copy(this.aim).addScaledVector(SUN_DIR, 3); c.lookAt(this.aim); c.updateMatrixWorld();
      this.rt.viewport.set(SIZE * i, 0, SIZE, SIZE); r.setRenderTarget(this.rt); r.render(s.group as unknown as THREE.Scene, c); this.vp.makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); uMat.value[i].multiplyMatrices(this.vp, view.matrixWorld);
    }
    r.setRenderTarget(old); r.shadowMap.enabled = en; r.shadowMap.autoUpdate = auto; r.autoClear = clean;
  }
  /** Vẽ nháp một lần lúc nạp, để lần đầu đứng cạnh ai cũng không khựng. */
  warm(r: THREE.WebGLRenderer, body: THREE.InstancedMesh[], robe: THREE.InstancedMesh[]) {
    const s: Sitter = { id: null, d: 0, at: new V(0, -900, 0), body, robe, row: 0, sewn: 0, tint: 0, seed: 0 }, old = r.getRenderTarget(), clean = r.autoClear, en = r.shadowMap.enabled, auto = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.enabled = r.shadowMap.autoUpdate = false; for (let i = 0; i < SLOTS; i++) { this.dress(i, s); this.rt.viewport.set(SIZE * i, 0, SIZE, SIZE); r.setRenderTarget(this.rt); r.render(this.slots[i].group as unknown as THREE.Scene, this.slots[i].cam); } r.setRenderTarget(old); r.autoClear = clean; r.shadowMap.enabled = en; r.shadowMap.autoUpdate = auto;
  }
}
const M = new THREE.Matrix4();
