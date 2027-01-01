import * as THREE from 'three';
import { rng } from '../core/noise';
import { outdoors } from '../world/plant';
import { rockGeo } from '../world/terrain';

const V = THREE.Vector3, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new V(), EACH = 190;
interface Leaf { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Vector3; w: THREE.Vector3; s: number }
/** Một chiếc lá phong năm thuỳ, hơi cong, có cuống. */
function leaf() {
  const R = [1, 0.42, 0.92, 0.38, 0.66, 0.30], P: number[] = [0, 0, 0], I: number[] = [], pts: [number, number][] = []; for (let i = -5; i <= 5; i++) { const a = (i / 5) * 2.55, r = R[Math.abs(i)]; pts.push([Math.sin(a) * r, Math.cos(a) * r]); }
  for (const [x, y] of pts) P.push(x, 0.16 * (x * x + y * y) - 0.05, y); for (let i = 1; i < pts.length; i++) I.push(0, i, i + 1); const n = P.length / 3; P.push(-0.035, 0, -0.1, 0.035, 0, -0.1, 0, 0.16, -0.95); I.push(n, n + 1, n + 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/** Sáu đống lá trong sân ngoại môn. Phẩy tay áo thì cả đống xoáy lên rồi bay ra khỏi sân. */
export class Leaves {
  readonly mesh: THREE.InstancedMesh; private all: Leaf[] = []; private gone: number[]; private way: THREE.Vector3[];
  constructor(readonly at: THREE.Vector3[]) {
    const m = outdoors(new THREE.MeshStandardMaterial({ roughness: 0.82, side: THREE.DoubleSide })); this.mesh = new THREE.InstancedMesh(leaf(), m, at.length * EACH); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.gone = at.map(() => -1); this.way = at.map(() => new V());
    const r = rng(77), c = new THREE.Color(), HUE = [0xb4381d, 0xcf6a1f, 0xd89a2c, 0x9a2a1c, 0xa8702a, 0xc24f22]; for (let i = 0; i < at.length * EACH; i++) { this.all.push({ p: new V(), v: new V(), r: new V(), w: new V(), s: 0 }); this.mesh.setColorAt(i, c.set(HUE[Math.floor(r() * HUE.length)]).multiplyScalar(0.75 + r() * 0.4)); }
  }
  /** Bày lại: đống nào đã quét (`done`, mỗi bit một đống) thì không còn. */
  lay(done: number) {
    const r = rng(311); this.at.forEach((c, k) => { this.gone[k] = done & (1 << k) ? 9 : -1; for (let i = 0; i < EACH; i++) { const l = this.all[k * EACH + i], a = r() * 6.283, q = r() ** 0.8 * 1.25, h = 0.40 * Math.max(0, 1 - (q / 0.95) ** 2) * r() ** 0.7; l.p.set(c.x + Math.sin(a) * q, c.y + 0.03 + h, c.z + Math.cos(a) * q); l.r.set((r() - 0.5) * (0.5 + h * 3), r() * 6.283, (r() - 0.5) * (0.5 + h * 3)); l.s = 0.085 + r() * 0.06; this.set(k * EACH + i, done & (1 << k) ? 0 : 1); } }); this.mesh.instanceMatrix.needsUpdate = true;
  }
  private set(i: number, k: number) { const l = this.all[i]; this.mesh.setMatrixAt(i, M.compose(l.p, Q.setFromEuler(E.set(l.r.x, l.r.y, l.r.z)), S.setScalar(Math.max(1e-4, l.s * k)))); }
  blow(k: number, dir: THREE.Vector3) { this.gone[k] = 0; this.way[k].copy(dir).setY(0).normalize(); for (let i = 0; i < EACH; i++) { const l = this.all[k * EACH + i], a = Math.random(); l.v.copy(this.way[k]).multiplyScalar(1 + a * 3).add(S.set((Math.random() - 0.5) * 1.6, 1.4 + Math.random() * 2.6, (Math.random() - 0.5) * 1.6)); l.w.set((Math.random() - 0.5) * 11, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 11); } }
  update(dt: number) {
    let any = false; for (let k = 0; k < this.at.length; k++) { const t = this.gone[k]; if (t < 0 || t > 3.2) continue; any = true; this.gone[k] = t + dt; const c = this.at[k], w = this.way[k]; for (let i = 0; i < EACH; i++) { const l = this.all[k * EACH + i], x = l.p.x - c.x - w.x * t * 3.2, z = l.p.z - c.z - w.z * t * 3.2; /* xoáy quanh tâm đang trôi theo gió */ l.v.x += (-z * 3.4 - x * 1.5 + w.x * 4.6) * dt; l.v.z += (x * 3.4 - z * 1.5 + w.z * 4.6) * dt; l.v.y += (1.5 - t * 1.1) * dt; l.p.addScaledVector(l.v, dt); l.r.addScaledVector(l.w, dt); this.set(k * EACH + i, t > 2.2 ? Math.max(0, 1 - (t - 2.2)) : 1); } }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
/** Tảng đá lở ở Bách Thảo Nhai: rơi nguyên khối, trúng một chỉ thì vỡ thành mảnh vụn. */
export class Boulder {
  readonly group = new THREE.Group(); private whole: THREE.Mesh; private bits: THREE.InstancedMesh; private b: Leaf[] = []; private t = -1; private floor = 0;
  constructor(mat: THREE.Material) { this.whole = new THREE.Mesh(rockGeo(5, 7), mat); this.whole.scale.set(2.1, 1.75, 1.9); this.bits = new THREE.InstancedMesh(rockGeo(3, 2), mat, 46); for (const m of [this.whole, this.bits]) { m.castShadow = m.receiveShadow = true; this.group.add(m); } this.bits.frustumCulled = false; for (let i = 0; i < 46; i++) this.b.push({ p: new V(), v: new V(), r: new V(), w: new V(), s: 0 }); this.hide(); }
  get p() { return this.whole.position; } get r() { return this.whole.rotation; }
  show(p: THREE.Vector3) { this.p.copy(p); this.whole.visible = true; this.bits.visible = false; this.t = -1; } hide() { this.whole.visible = this.bits.visible = false; this.t = -1; }
  /** Vỡ ra; `v`: vận tốc lúc vỡ. */
  burst(v: THREE.Vector3, floor: number, fine: boolean) { this.whole.visible = false; this.bits.visible = true; this.t = 0; this.floor = floor; for (const l of this.b) { l.v.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize(); l.p.copy(this.p).addScaledVector(l.v, 1.2); l.v.multiplyScalar(3 + Math.random() * 6).addScaledVector(v, 0.35); l.s = (fine ? 0.10 : 0.16) + Math.random() ** 2 * (fine ? 0.28 : 0.6); l.r.set(Math.random() * 6, Math.random() * 6, 0); l.w.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, 0); } this.bit(0); }
  private bit(dt: number) { const k = this.t < 5 ? 1 : Math.max(0, 6 - this.t); this.b.forEach((l, i) => { if (l.p.y > this.floor + l.s * 0.5 || l.v.y > 0) { l.v.y -= 11 * dt; l.p.addScaledVector(l.v, dt); l.r.addScaledVector(l.w, dt); } else { l.p.y = this.floor + l.s * 0.4; if (l.v.y < -2) l.v.set(l.v.x * 0.4, -l.v.y * 0.24, l.v.z * 0.4); else l.v.set(0, 0, 0); } this.bits.setMatrixAt(i, M.compose(l.p, Q.setFromEuler(E.set(l.r.x, l.r.y, l.r.z)), S.setScalar(Math.max(1e-4, l.s * k)))); }); this.bits.instanceMatrix.needsUpdate = true; }
  update(dt: number) { if (this.t < 0) return; this.t += dt; if (this.t > 6) { this.hide(); return; } this.bit(dt); }
}
