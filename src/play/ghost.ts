import * as THREE from 'three';
import type { Character } from '../player/character';
import { getBlob, putBlob } from './save';
import { clamp, sstep } from '../core/noise';

/**
 * Bóng mờ của lần bay nhanh nhất. Lúc bay thì cứ 0,1 giây chép lại một dáng: chỗ đứng, từng đốt xương, tà áo và tóc (lấy thưa).
 * Lúc phát thì nối liền các dáng, vẽ bằng chính khối thân của nhân vật nhưng chỉ có viền sáng, nên không tốn thêm phép mô phỏng nào.
 */
const STEP = 0.1, POS = 8000, COLS = 6, ROWS = 7, V = THREE.Vector3;
export interface Tape { v: 1; bones: number; root: Float32Array; body: Int16Array; cloth: Int16Array }

/** Các tấm vải được chép: bốn tà áo và mái tóc buông. Mỗi tấm trả về vị trí (toạ độ thế giới) của nút ở phần `u`, `v` (0 tới 1). */
function sheets(h: Character) {
  const M = h['hips'].matrixWorld, faces = h['gown']['drape']['faces'].slice(0, 4), m = h['mane'], step = m['len'].length / m['sheets'].reduce((n, s) => n + s.cols, 0), hair = m['sheets'][0], at = m.mesh.position;
  return [...faces.map(f => (u: number, v: number, o: THREE.Vector3) => o.fromArray(f.M, (Math.round(v * (f.rows - 1)) * f.cols + Math.round(u * (f.cols - 1))) * 3).applyMatrix4(M)),
    (u: number, v: number, o: THREE.Vector3) => o.fromArray(m['p'], ((m['row0'][0] + Math.round(u * (hair.cols - 1))) * step + Math.round(v * (hair.rows - 1))) * 3).add(at)];
}
const PATCH = 5, KNOTS = PATCH * COLS * ROWS;

function skeletonOf(h: Character) { let s: THREE.Skeleton | null = null; h.root.traverse(o => { if (!s && (o as THREE.SkinnedMesh).isSkinnedMesh) s = (o as THREE.SkinnedMesh).skeleton; }); return s! as THREE.Skeleton; }

/** Máy chép dáng trong lúc đang bay. */
export class Recorder {
  private root: number[] = []; private body: number[] = []; private cloth: number[] = []; private sk: THREE.Skeleton; private p = new V(); private q = new THREE.Quaternion(); private s = new V();
  constructor(private h: Character) { this.sk = skeletonOf(h); }
  start() { this.root = []; this.body = []; this.cloth = []; }
  /** Gọi mỗi khung hình với giờ của đường bay; tự bỏ qua khi chưa tới nhịp chép. */
  tick(t: number) {
    while (this.root.length / 3 <= t / STEP && this.root.length < 3 * 6000) { // quá mười phút thì thôi, khỏi phình bộ nhớ
      const o = this.h.root.position, { p, q, s } = this, put = (a: number[]) => { p.sub(o); a.push(p.x * POS, p.y * POS, p.z * POS); }; this.root.push(o.x, o.y, o.z);
      for (const b of this.sk.bones) { b.matrixWorld.decompose(p, q, s); put(this.body); this.body.push(q.x * 32767, q.y * 32767, q.z * 32767, q.w * 32767); }
      for (const at of sheets(this.h)) for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { at(i / (COLS - 1), j / (ROWS - 1), p); put(this.cloth); }
    }
  }
  tape(): Tape { const clip = (a: number[]) => Int16Array.from(a, x => clamp(Math.round(x), -32767, 32767)); return { v: 1, bones: this.sk.bones.length, root: Float32Array.from(this.root), body: clip(this.body), cloth: clip(this.cloth) }; }
}

const FRAG = 'varying vec3 vN, vP; uniform float uA; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vP))); vec3 c = mix(vec3(0.30, 0.72, 0.80), vec3(0.95, 1.25, 1.25), f * f); gl_FragColor = vec4(c, uA * (0.20 + 0.72 * pow(f, 1.5))); }';
export class Ghost {
  group = new THREE.Group(); private tape: Tape | null = null; private sk: THREE.Skeleton; private a = { value: 0 }; private rag: THREE.BufferGeometry; private pos: Float32Array;
  private q0 = new THREE.Quaternion(); private q1 = new THREE.Quaternion(); private p = new V(); private o = new V(); private one = new V(1, 1, 1);
  constructor(h: Character) {
    const src = skeletonOf(h); this.sk = new THREE.Skeleton(src.bones.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }), src.boneInverses.map(m => m.clone()));
    // vẽ hai lượt: lượt đầu chỉ ghi độ sâu, để lớp trong không lộ qua lớp ngoài
    const vs = (skin: boolean) => `varying vec3 vN, vP;
${skin ? '#include <skinning_pars_vertex>' : ''}
      void main(){ vec3 objectNormal = normal, transformed = position;
${skin ? '#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <skinning_vertex>\n' : ''}
        vec4 m = modelViewMatrix * vec4(transformed, 1.0); vN = normalMatrix * objectNormal; vP = m.xyz; gl_Position = projectionMatrix * m; }`;
    const mat = (skin: boolean, deep: boolean) => new THREE.ShaderMaterial({ uniforms: { uA: this.a }, vertexShader: vs(skin), fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide, colorWrite: !deep, depthWrite: deep, depthFunc: THREE.LessEqualDepth });
    const add = (m: THREE.Mesh, deep: boolean) => { m.frustumCulled = false; m.renderOrder = deep ? 3 : 4; this.group.add(m); };
    const meshes: THREE.SkinnedMesh[] = []; h.root.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && !['Gem', 'Enamel'].includes(o.name)) meshes.push(o as THREE.SkinnedMesh); });
    // tóc trên đầu của nhân vật vẽ từng lọn, không nằm trong khối thân: bóng chỉ cần chỏm tóc và búi tóc tròn gắn vào đầu
    const j = src.bones.indexOf(h['head'] as unknown as THREE.Bone), rest = src.boneInverses[j].clone().invert(), blob = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => { const b = new THREE.SphereGeometry(r, 24, 16).scale(sx, sy, sz).translate(x, y, z).applyMatrix4(rest), n = b.attributes.position.count; b.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(n * 4).fill(j), 4)); b.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4)); return b; };
    const shapes = [...meshes.map(m => m.geometry), blob(0.104, 0, 0.132, -0.014, 0.96, 1.02, 1.04), blob(0.042, 0, 0.268, -0.03, 1, 1.15, 1)];
    for (const deep of [true, false]) { const k = mat(true, deep); for (const g of shapes) { const s = new THREE.SkinnedMesh(g, k); s.bind(this.sk, new THREE.Matrix4()); add(s, deep); } }
    this.pos = new Float32Array(KNOTS * 3); this.rag = new THREE.BufferGeometry(); this.rag.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); const I: number[] = [];
    for (let s = 0; s < PATCH; s++) for (let j = 0; j < ROWS - 1; j++) for (let i = 0; i < COLS - 1; i++) { const k = (s * ROWS + j) * COLS + i; I.push(k, k + COLS, k + 1, k + 1, k + COLS, k + COLS + 1); }
    this.rag.setIndex(I); for (const deep of [true, false]) add(new THREE.Mesh(this.rag, mat(false, deep)), deep);
    this.group.visible = false;
  }
  get ready() { return !!this.tape; }
  use(t: Tape | null) { this.tape = t && t.v === 1 && t.bones === this.sk.bones.length && t.root.length > 3 && t.body.length === (t.root.length / 3) * t.bones * 7 && t.cloth.length === t.root.length * KNOTS ? t : null; if (!this.tape) this.group.visible = false; }
  hide() { this.group.visible = false; }
  /** Dựng dáng của bóng ở giây thứ `t`; `eye` là chỗ đặt máy quay, `me` là người chơi: lại gần quá thì bóng tan đi cho khỏi che tầm nhìn. */
  show(t: number, eye: THREE.Vector3, me: THREE.Vector3) {
    const T = this.tape; if (!T) return; const n = T.root.length / 3, f = clamp(t / STEP, 0, n - 1.0001), i = Math.floor(f), k = f - i, { o, p, q0, q1 } = this, R = T.root;
    const lerp = (a: ArrayLike<number>, x: number, w: number) => a[x] + (a[x + w] - a[x]) * k; o.set(lerp(R, i * 3, 3), lerp(R, i * 3 + 1, 3), lerp(R, i * 3 + 2, 3));
    const w = T.bones * 7, B = T.body; this.sk.bones.forEach((b, j) => {
      const x = i * w + j * 7; p.set(lerp(B, x, w), lerp(B, x + 1, w), lerp(B, x + 2, w)).divideScalar(POS).add(o);
      q0.fromArray(B as unknown as number[], x + 3).normalize(); q1.fromArray(B as unknown as number[], x + 3 + w).normalize(); b.matrixWorld.compose(p, q0.slerp(q1, k), this.one);
    });
    const cw = KNOTS * 3, C = T.cloth; for (let j = 0; j < cw; j += 3) { const x = i * cw + j; this.pos[j] = lerp(C, x, cw) / POS + o.x; this.pos[j + 1] = lerp(C, x + 1, cw) / POS + o.y; this.pos[j + 2] = lerp(C, x + 2, cw) / POS + o.z; }
    this.rag.attributes.position.needsUpdate = true; this.rag.computeVertexNormals();
    this.a.value = sstep(1.2, 5, o.distanceTo(eye)) * (0.35 + 0.65 * sstep(0.8, 4, o.distanceTo(me))) * (t > (n - 1) * STEP ? Math.max(0, 1 - (t - (n - 1) * STEP) * 1.5) : 1); this.group.visible = this.a.value > 0.01;
  }
}
export const loadTape = (key: string) => getBlob<Tape>(key), keepTape = (key: string, t: Tape) => putBlob(key, t);
