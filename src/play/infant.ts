import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { uTime } from '../core/shading';
import { haloTex } from '../world/orbs';
import type { Character } from '../player/character';
import type { Effects } from '../core/fx';
import { clamp, damp, mix, sstep } from '../core/noise';

const V = THREE.Vector3;
/** `birth`: từ lúc đan vỡ tới lúc nguyên anh nhập thể, mấy giây; `size`: cao mấy phần người thật lúc vừa sinh ra và lúc tĩnh toạ; `head`: đầu to gấp mấy so với thân, cho ra dáng trẻ nhỏ. */
export const INFANT = { birth: 6, size: [0.62, 0.30], head: 1.5 };

/** Chụp lại dáng hiện thời của nhân vật (cả áo và tóc) thành một khối; `head`: đầu to gấp mấy. */
export function statue(hero: Character, head = 1) {
  const root = hero.base, parts: THREE.BufferGeometry[] = [], q = new V(), back = new THREE.Matrix4(); hero.group.updateMatrixWorld(true); back.copy(root.matrixWorld).invert(); const neck = hero.crown.y;
  const grow = (q: THREE.Vector3) => { const k = sstep(neck - 0.03, neck + 0.05, q.y) * (1 - sstep(0.22, 0.34, Math.hypot(q.x, q.z - 0.02))), s = mix(1, head, k); q.set(q.x * s, neck + (q.y - neck) * s, q.z * s); };
  hero.group.traverse(o => {
    const m = o as THREE.SkinnedMesh; if (!m.isMesh || !m.visible || ['tóc dài', 'tóc tơ', 'lông tơ', 'dải lụa'].includes(m.name)) return; /* tóc dài dựng bằng shader, không chụp được: làm riêng ở dưới */ const g = m.geometry, P = g.getAttribute('position'); if (!P || !g.index) return; const p = new Float32Array(P.count * 3), M = new THREE.Matrix4().multiplyMatrices(back, m.matrixWorld);
    for (let i = 0; i < P.count; i++) { m.getVertexPosition(i, q).applyMatrix4(M); grow(q); p.set([q.x, q.y, q.z], i * 3); }
    const r = g.drawRange, all = Array.from(g.index.array), n = new THREE.BufferGeometry(); n.setAttribute('position', new THREE.BufferAttribute(p, 3)); n.setIndex(r.count < Infinity ? all.slice(r.start, r.start + r.count) : all); n.computeVertexNormals(); parts.push(n);
  });
  // đuôi tóc: từ mão vồng ra sau rồi buông dọc lưng
  const S = 26, A = 10, path = new THREE.CatmullRomCurve3([[0, 0.335, -0.055], [0, 0.36, -0.115], [0, 0.27, -0.175], [0, 0.05, -0.185], [0.01, -0.22, -0.20], [0.03, -0.46, -0.235]].map(([x, y, z]) => new V(x, neck + y, z))), tail = new THREE.TubeGeometry(path, S, 1, A), tp = tail.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i <= S; i++) { const k = i / S, c = path.getPointAt(k), w = 0.012 + 0.052 * sstep(0, 0.45, k) * (1 - sstep(0.62, 1, k)); for (let j = 0; j <= A; j++) { const o = i * (A + 1) + j; q.fromBufferAttribute(tp, o).sub(c); tp.setXYZ(o, c.x + q.x * w * (1 + 0.12 * Math.sin(j * 4)), c.y + q.y * w * 0.5, c.z + q.z * w * 0.5); } }
  tail.deleteAttribute('uv'); tail.computeVertexNormals(); parts.push(tail);
  return mergeGeometries(parts);
}

/** Nguyên anh: chính người chơi thu nhỏ, bằng ánh vàng, ngồi trên đài sen. Hiện ra lúc phá đan thành anh, và ngự trên đỉnh đầu mỗi khi tĩnh toạ. */
export class Infant {
  group = new THREE.Group(); private body: THREE.Mesh | null = null; private seat: THREE.Mesh; private halo: THREE.Sprite; private ring: THREE.Mesh; private u = { uTime, uA: { value: 0 } }; private t = 99; private show = 0; private yaw = 0;
  private mat = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: this.u,
    vertexShader: 'varying vec3 vN, vE; varying float vY; void main(){ vY = position.y; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vN, vE; varying float vY; uniform float uTime, uA; void main(){ vec3 n = normalize(vN), e = normalize(vE); if (dot(n, e) < 0.0) n = -n; float f = 1.0 - dot(n, e), l = 0.5 + 0.5 * dot(n, normalize(vec3(0.35, 0.8, 0.45))), run = smoothstep(0.86, 1.0, sin(vY * 16.0 - uTime * 3.0));
      vec3 c = mix(vec3(0.40, 0.17, 0.035), vec3(1.25, 0.80, 0.30), l * l) + vec3(1.7, 1.15, 0.45) * pow(f, 2.4) + vec3(0.5, 0.36, 0.14) * run; gl_FragColor = vec4(c, uA); }` });
  constructor() {
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false } as const, petals: THREE.BufferGeometry[] = [];
    for (const [n, r, tip, k] of [[12, 0.40, 0.42, 1], [9, 0.29, 0.85, 0.8]] as const) for (let i = 0; i < n; i++) { const g = new THREE.SphereGeometry(1, 10, 8); g.scale(0.115 * k, 0.026, 0.24 * k).translate(0, 0, 0.2 * k).rotateX(-tip).translate(0, 0, r * 0.62).rotateY((i / n) * Math.PI * 2 + (n < 10 ? 0.3 : 0)); petals.push(g); }
    this.seat = new THREE.Mesh(mergeGeometries(petals), this.mat); this.seat.position.y = 0.16; this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ ...add, map: haloTex(), color: 0xffc95e }));
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.008, 6, 72), new THREE.MeshBasicMaterial({ ...add, color: new THREE.Color(1.6, 1.15, 0.5) })); this.ring.position.set(0, 1.32, -0.16);
    this.halo.renderOrder = 5; this.halo.position.y = 0.85; this.seat.renderOrder = this.ring.renderOrder = 6; this.group.add(this.seat, this.halo, this.ring); this.group.visible = false;
  }
  /** Lấy dáng đang tĩnh toạ của nhân vật. Gọi một lần lúc nạp game, khi người đã ngồi yên. */
  bake(hero: Character) { const g = statue(hero, INFANT.head); this.body = new THREE.Mesh(g, this.mat); this.body.renderOrder = 6; this.group.add(this.body); g.computeBoundingBox(); const low = g.boundingBox!.min.y; this.body.position.y = 0.20 - Math.max(low, 0.0); }
  /** Đan vừa vỡ: nguyên anh sinh ra. */
  begin() { this.t = 0; this.show = 0; }
  get born() { return this.t < INFANT.birth; }
  update(dt: number, sit: boolean, pos: THREE.Vector3, yaw: number, vel: THREE.Vector3, top: number, fx: Effects) {
    this.t += dt; const making = this.born, k = this.t / INFANT.birth; this.show = mix(this.show, making ? 1 : sit ? 0.92 : 0, damp(making ? 7 : sit ? 1.8 : 4, dt)); this.group.visible = !!this.body && this.show > 0.012; if (!this.group.visible) return;
    const sink = making ? sstep(0.72, 0.98, k) : 0, size = making ? mix(INFANT.size[0] * sstep(0, 0.16, k), 0.05, sink) : INFANT.size[1] * mix(0.5, 1, this.show), out = making ? 0.5 * (1 - sink) : 0, up = making ? mix(1.95, 0.75, sink) : top + 0.10, bob = Math.sin(uTime.value * 1.3) * 0.035;
    let d = yaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * damp(making ? 5 : 20, dt); this.group.position.set(pos.x + Math.sin(yaw) * out, pos.y + up + bob, pos.z + Math.cos(yaw) * out); this.group.rotation.y = this.yaw; this.group.scale.setScalar(Math.max(1e-3, size));
    this.u.uA.value = clamp(this.show * 1.15, 0, 1) * (1 - sstep(0.86, 1, making ? k : 0)); this.seat.rotation.y += dt * 0.25; this.ring.rotation.z += dt * 0.5; this.ring.scale.setScalar(1 + 0.03 * Math.sin(uTime.value * 1.7)); (this.ring.material as THREE.MeshBasicMaterial).opacity = this.show * 0.85; this.halo.scale.setScalar(making ? 4.4 : 3.2); this.halo.material.opacity = this.show * (making ? 0.42 : 0.24 + 0.04 * Math.sin(uTime.value * 1.3));
    if (Math.random() < dt * (making ? 55 : 9)) { const a = Math.random() * 6.283, r = (making ? 1.5 : 0.7) + Math.random() * 0.8, o = new V(Math.cos(a) * r, Math.random() * 0.9 - 0.2, Math.sin(a) * r); fx.mote(o.clone().add(this.group.position), o.multiplyScalar(-0.9).add(new V(-Math.sin(a) * 1.3, 0.5, Math.cos(a) * 1.3)).add(vel), 0.08, 0.9, [1.9, 1.35, 0.5]); }
  }
}
