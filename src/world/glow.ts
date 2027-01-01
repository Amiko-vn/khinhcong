import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { uTime } from '../core/shading';

const ADD = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending } as const;
/** Xa hơn chừng này mét thì vật nhỏ phát sáng được vẽ gom; gần hơn thì từng cái một, để xếp trước sau cho đúng với nước, với sương. */
export const LUMP = 110;

/** Nhiều cột sáng cùng kiểu, mỗi cột là hai tấm bắt chéo, gom vào một lượt vẽ. Ánh sáng cộng dồn nên vẽ cột nào trước cũng ra đúng một hình. Trong `frag` có sẵn `vU`, `vD` (quãng tới mắt), `uTime` và bốn số riêng của cột `vV`. */
export class Pillars {
  readonly mesh: THREE.Mesh; private at: THREE.InstancedBufferAttribute; private own: THREE.InstancedBufferAttribute;
  constructor(private n: number, w: number, h: number, frag: string) {
    const two = mergeGeometries([0, Math.PI / 2].map(r => new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0).rotateY(r)))!, g = new THREE.InstancedBufferGeometry();
    g.setIndex(two.index); for (const a of ['position', 'uv']) g.setAttribute(a, two.getAttribute(a)); g.instanceCount = n;
    g.setAttribute('aAt', this.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('aV', this.own = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { uTime }, vertexShader: 'attribute vec4 aAt, aV; varying vec2 vU; varying float vD; varying vec4 vV; void main(){ vU = uv; vV = aV; vec4 w = vec4(position + aAt.xyz, 1.0); vD = distance(w.xyz, cameraPosition); gl_Position = aAt.w > 0.5 ? projectionMatrix * viewMatrix * w : vec4(2.0, 2.0, 2.0, 1.0); }', fragmentShader: `varying vec2 vU; varying float vD; varying vec4 vV; uniform float uTime; void main(){ ${frag} }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  /** Đặt cột thứ `i`: chân cột, có hiện không, và mấy số riêng. */
  put(i: number, p: THREE.Vector3, on: boolean, a = 0, b = 0, c = 0) {
    const A = this.at, V = this.own, o = i * 4, q = A.array, v = V.array, w = on ? 1 : 0;
    if (Math.abs(q[o] - p.x) + Math.abs(q[o + 1] - p.y) + Math.abs(q[o + 2] - p.z) > 1e-3 || q[o + 3] !== w) { A.setXYZW(i, p.x, p.y, p.z, w); A.needsUpdate = true; }
    if (Math.abs(v[o] - a) + Math.abs(v[o + 1] - b) + Math.abs(v[o + 2] - c) > 1e-4) { V.setXYZW(i, a, b, c, 0); V.needsUpdate = true; }
  }
}

/** Những vật nhỏ giống hệt nhau ở xa: mỗi phần (lõi, vỏ, vòng) một lượt vẽ cho tất cả, thêm một lượt cho mọi quầng sáng. */
export class Cluster {
  readonly group = new THREE.Group(); private parts: { m: THREE.InstancedMesh; at: THREE.Matrix4 }[]; private halo: THREE.Mesh; private spots: THREE.InstancedBufferAttribute; private k = 0; private M = new THREE.Matrix4();
  constructor(n: number, parts: THREE.Mesh[], glow: THREE.SpriteMaterial) {
    this.parts = parts.map(p => { p.updateMatrix(); const m = new THREE.InstancedMesh(p.geometry, p.material, n); m.frustumCulled = false; m.count = 0; this.group.add(m); return { m, at: p.matrix.clone() }; });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aAt', this.spots = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.instanceCount = 0;
    this.halo = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { uMap: { value: glow.map }, uC: { value: glow.color }, uO: { value: glow.opacity } }, vertexShader: 'attribute vec4 aAt; varying vec2 vU; void main(){ vU = uv; vec4 m = viewMatrix * vec4(aAt.xyz, 1.0); m.xy += position.xy * aAt.w; gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec2 vU; uniform sampler2D uMap; uniform vec3 uC; uniform float uO; void main(){ vec4 t = texture2D(uMap, vU); gl_FragColor = vec4(uC * t.rgb, uO * t.a); }' }));
    this.halo.frustumCulled = false; this.group.add(this.halo);
  }
  begin() { this.k = 0; }
  /** Thêm một vật: `o` là nhóm chứa lõi và vỏ, `size` là cỡ quầng sáng. */
  add(o: THREE.Matrix4, p: THREE.Vector3, size: number) { for (const q of this.parts) q.m.setMatrixAt(this.k, this.M.multiplyMatrices(o, q.at)); this.spots.setXYZW(this.k++, p.x, p.y, p.z, size); }
  end() {
    const g = this.halo.geometry as THREE.InstancedBufferGeometry; g.instanceCount = this.k; this.group.visible = this.k > 0; if (!this.k) return;
    this.spots.needsUpdate = true; for (const q of this.parts) { q.m.count = this.k; q.m.instanceMatrix.needsUpdate = true; }
  }
}
