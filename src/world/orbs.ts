import * as THREE from 'three';
import { Cluster, LUMP, Pillars } from './glow';

/** 14 Phong Linh giấu ở những chỗ phải dùng đủ chiêu mới tới. */
export const ORB_SITES: [string, number, number, number][] = [
  ['Nóc đại điện', 0, 68.6, 46], ['Vọng lâu phía đông', 41, 70, 37], ['Đỉnh tháp chuông', -40, 215, -170], ['Đỉnh thác', -164, 95, 10], ['Chân thác', -174, 30, 52],
  ['Mái hành lang', -76, 75.5, -20], ['Đỉnh đầu tượng đá', 196, 88, 48], ['Trụ đá thứ nhất', 262, 91, 168], ['Trụ đá cao nhất', 228, 110, 236], ['Vòm đá', 398, 107, 24],
  ['Đỉnh bảo tháp', -30, 98.5, 347], ['Dưới cầu treo', -25, 20, 262], ['Thuỷ đình phía tây', -345, 67, 100], ['Mặt biển phía nam', 80, 3, 285],
];
export class Orbs {
  group = new THREE.Group(); got = new Set<number>(); private items: { g: THREE.Group; p: THREE.Vector3 }[] = []; /** Cột sáng của mọi chiếc, và những chiếc ở xa: vẽ gom. */ private beams = new Pillars(ORB_SITES.length, 1.3, 60, 'float a = pow(max(0.0, 1.0 - vU.y), 2.0) * sin(vU.x * 3.1416) * smoothstep(25.0, 90.0, vD) * 0.34; gl_FragColor = vec4(vec3(0.45,1.0,0.82) * a, a);'); private lot: Cluster;
  constructor() {
    const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 3.0, 2.5), fog: false }), shell = new THREE.MeshStandardMaterial({ color: 0xbff5e2, emissive: 0x4fd6b0, emissiveIntensity: 1.3, metalness: 0.3, roughness: 0.2, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const halo = new THREE.SpriteMaterial({ map: haloTex(), color: 0x8fffe0, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    for (const [, x, y, z] of ORB_SITES) {
      const g = new THREE.Group(); g.position.set(x, y, z);
      g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.22), core), new THREE.Mesh(new THREE.LatheGeometry([[0.05, 0.5], [0.25, 0.42], [0.38, 0.1], [0.42, -0.3], [0.52, -0.45]].map(p => new THREE.Vector2(p[0], p[1])), 14), shell));
      const s = new THREE.Sprite(halo); s.scale.setScalar(3.2); g.add(s);
      this.group.add(g); this.items.push({ g, p: g.position.clone() });
    }
    this.lot = new Cluster(ORB_SITES.length, this.items[0].g.children.slice(0, 2) as THREE.Mesh[], halo); this.group.add(this.beams.mesh, this.lot.group); this.items.forEach((i, k) => this.beams.put(k, i.p, true));
  }
  /** Những chiếc đã nhặt ở lần chơi trước. */
  restore(got: number[]) { for (const k of got) if (this.items[k]) { this.got.add(k); this.items[k].g.visible = false; this.beams.put(k, this.items[k].p, false); } }
  reset() { this.got.clear(); this.items.forEach((i, k) => { i.g.visible = true; this.beams.put(k, i.p, true); }); }
  /** `eye` là chỗ đặt camera: ống kính lọt vào chuông thì chuông thu nhỏ lại, không loá kín màn hình. */
  update(t: number, p: THREE.Vector3, eye: THREE.Vector3) {
    let found = -1; this.lot.begin();
    this.items.forEach((i, k) => { if (this.got.has(k)) { this.beams.put(k, i.g.position, false); return; } i.g.position.y = i.p.y + Math.sin(t * 1.6 + k) * 0.25; i.g.children[0].rotation.y = i.g.children[1].rotation.y = t + k; const n = Math.max(1e-3, THREE.MathUtils.smoothstep(i.p.distanceTo(eye), 1.4, 3.8)); i.g.children[0].scale.setScalar(n); i.g.children[1].scale.setScalar(n); i.g.children[2].scale.setScalar(3.2 * n); if (i.p.distanceTo(p) < 3.4 || i.p.distanceTo(p.clone().setY(p.y + 1.5)) < 3.4) { this.got.add(k); found = k; }
      const on = found !== k, far = i.p.distanceTo(eye) > LUMP; i.g.visible = on && !far; this.beams.put(k, i.g.position, on); if (on && far) { const c = i.g.children[0]; i.g.updateMatrix(); c.updateMatrix(); this.lot.add(this.M.multiplyMatrices(i.g.matrix, c.matrix), i.g.position, 3.2 * n); } });
    this.lot.end();
    return found;
  }
  private M = new THREE.Matrix4();
  nearest(p: THREE.Vector3) { let b = -1, d = 1e9; this.items.forEach((i, k) => { const q = i.p.distanceTo(p); if (!this.got.has(k) && q < d) { d = q; b = k; } }); return b < 0 ? null : { i: b, d, p: this.items[b].p }; }
}
export function haloTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(0.25, 'rgba(255,255,255,.28)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }
