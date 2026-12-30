import * as THREE from 'three';
import { uTime } from '../core/shading';
import { U } from '../world/plant';
import { Dragon, type DragonArt } from '../beast/dragon';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import { clamp, damp, mix, sstep } from '../core/noise';

const V = THREE.Vector3;
/** Lôi long của thiên kiếp lên Nguyên Anh. `size`: to gấp mấy giao long; `orbit`, `high`: lượn quanh người rộng và cao bao nhiêu; `roam`: lượn mấy giây rồi mới ngắm; `lock`: chốt đường lao mấy giây trước khi lao; `dive`: tốc độ lao; `r`: thân quét trúng trong bán kính này; `reach`: chưởng phá được khi đầu rồng còn cách chừng ấy. */
export const LOONG = { size: 1.7, orbit: 46, high: 24, roam: 2.1, lock: 0.8, dive: 92, r: 4.4, reach: 62 };

/** Đổi cả con rồng sang thân khí: lõi sẫm, viền và vảy loé sáng, tia điện chạy dọc thân; `u.uA` là đã hiện tới đâu, `u.uRage` là ngả sang màu nổi giận tới đâu. */
export function spectral(d: Dragon, u: Record<string, { value: any }>, c: { deep: string; lit: string; hot: string; rage: string }) {
  d.group.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const old = m.material as THREE.MeshStandardMaterial, map = old.map; m.castShadow = m.receiveShadow = false; m.renderOrder = 7;
      m.material = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { ...u, uMap: { value: map }, uCut: { value: old.alphaTest || 0 }, uHas: { value: map ? 1 : 0 } },
        vertexShader: 'varying vec3 vN, vE, vW; varying vec2 vU; void main(){ vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vN, vE, vW; varying vec2 vU; uniform sampler2D uMap, uNoise; uniform float uTime, uA, uRage, uCut, uHas;
          float n(vec2 p){ return texture2D(uNoise, p).b * 0.62 + texture2D(uNoise, p * 2.7 + 0.37).b * 0.38; }
          void main(){
            vec4 t = uHas > 0.5 ? sRGBTransferEOTF(texture2D(uMap, vU)) : vec4(0.6); if (t.a < uCut) discard; float l = dot(t.rgb, vec3(0.3, 0.5, 0.2)), f = 1.0 - abs(dot(normalize(vN), normalize(vE)));
            vec2 q = vec2(vW.x + vW.y * 0.7, vW.z - vW.y * 0.6) * 0.045; float a = n(q + uTime * vec2(0.11, -0.17)), b = n(q * 1.9 - uTime * vec2(0.21, 0.09) + a * 0.35), arc = smoothstep(0.045, 0.0, abs(a - b)), jolt = 0.65 + 0.35 * sin(uTime * 37.0 + vW.y * 0.4) * sin(uTime * 23.0);
            vec3 hot = mix(${c.hot}, ${c.rage}, uRage), c = mix(${c.deep}, ${c.lit}, smoothstep(0.03, 0.42, l)); c += hot * (pow(f, 2.6) * 1.15 + arc * 1.9 * jolt + smoothstep(0.34, 0.8, l) * 0.5);
            float gone = n(vW.xz * 0.09 + vW.y * 0.05); if (gone > uA * 1.25) discard; c += hot * 2.5 * smoothstep(0.12, 0.0, uA * 1.25 - gone) * step(uA, 0.99);
            gl_FragColor = vec4(c, 0.94);
          }` }); });
}

/** Rồng kết bằng sét: lõi tím sẫm, viền và vảy loé sáng, tia điện chạy dọc thân. */
export class Loong {
  group = new THREE.Group(); state: 'off' | 'roam' | 'lock' | 'dive' | 'burst' = 'off'; t = 0; /** Đường lao: từ đâu, về hướng nào. */ from = new V(); dir = new V(0, 0, 1); head = new V();
  private body: Dragon; private u = { uTime, uA: { value: 0 }, uRage: { value: 0 }, uNoise: U.uNoise }; private vel = new V(); private spin = 1; hit = false; private beam: THREE.Mesh; private bu = { uTime, uK: { value: 0 } };
  constructor(art: DragonArt, private player: Player, private fx: Effects, private sound: Sound) {
    this.body = new Dragon(art, { keep: () => 99, floor: () => -1e4 } as unknown as World); const g = this.body.group; g.scale.setScalar(LOONG.size);
    spectral(this.body, this.u, { deep: 'vec3(0.05, 0.03, 0.16)', lit: 'vec3(0.42, 0.26, 1.0)', hot: 'vec3(1.05, 0.62, 2.3)', rage: 'vec3(2.4, 1.25, 0.55)' });
    // vệt đỏ báo trước đường lao
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.bu,
      vertexShader: 'varying vec3 vL; varying float vD; void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vD = distance(w.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying vec3 vL; varying float vD; uniform float uTime, uK; void main(){ float a = atan(vL.y, vL.x), run = fract(vL.z * 9.0 - uTime * 3.2), line = pow(0.5 + 0.5 * sin(a * 14.0 + vL.z * 30.0), 8.0); gl_FragColor = vec4(vec3(2.1, 0.30, 0.18) * (0.02 + 0.22 * line + 0.26 * smoothstep(0.8, 1.0, run)) * uK * smoothstep(0.0, 0.08, vL.z) * smoothstep(1.0, 0.8, vL.z) * mix(0.10, 1.0, smoothstep(5.0, 34.0, vD)), 1.0); }' }));
    this.beam.frustumCulled = false; this.beam.renderOrder = 8; this.group.add(g, this.beam); this.group.visible = false; this.beam.visible = false;
  }
  /** Đang tới lượt đánh, chưa lao qua xong. */
  get attacking() { return this.busy && !this.wait; }
  get busy() { return this.state === 'roam' || this.state === 'lock' || this.state === 'dive'; }
  private get size() { return LOONG.size; }
  /** Bắt đầu một lượt: lần đầu thì từ mây chui xuống, các lần sau vòng lại từ chỗ vừa lao qua. */
  call() {
    const p = this.player.pos; if (this.state === 'off' || this.state === 'burst') { this.spin = Math.random() < 0.5 ? 1 : -1; const a = Math.random() * 6.283; this.head.set(p.x + Math.cos(a) * 70, p.y + 150, p.z + Math.sin(a) * 70); this.vel.set(-Math.cos(a) * 14, -46, -Math.sin(a) * 14); const d = this.vel.clone().normalize(); this.body.chain.forEach((c, i) => c.copy(this.head).addScaledVector(d, -i * 1.0).divideScalar(this.size)); this.body.pose(0.016, d, 40, true); }
    this.state = 'roam'; this.t = 0; this.hit = this.wait = false; this.sound.roar(0.9);
  }
  stop() { if (this.state !== 'off') { this.state = 'burst'; this.t = 0; } this.beam.visible = false; }
  /** Bị một chưởng đánh tan. */
  shatter() {
    for (let i = 0; i < 52; i += 2) { const p = this.body.joints[i].clone().multiplyScalar(this.size); for (let j = 0; j < 7; j++) this.fx.mote(p.clone().add(new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(3)), new V(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(26), 0.22, 1.1, [1.7, 1.0, 2.2]); }
    this.fx.burst.flash(this.head.clone(), 16, [1.6, 1.1, 2.4], 0.5); this.stop();
  }
  /** Chưởng đánh ra lúc này có trúng đầu rồng đang lao tới không. */
  facing(palm: THREE.Vector3) { const d = new V().subVectors(this.head, this.player.pos); return (this.state === 'dive' || (this.state === 'lock' && this.t > LOONG.lock - 0.3)) && !this.hit && d.length() < LOONG.reach && d.normalize().dot(palm) > 0.55 && this.dir.dot(d) < 0; }

  /** Trả về 'hit' khi quét trúng người, 'past' khi đã lao qua hẳn. */
  step(dt: number): 'hit' | 'past' | null {
    if (!this.busy) return null; this.t += dt; const p = this.player, L = LOONG, me = new V(p.pos.x, p.pos.y + 1, p.pos.z), d = new V().subVectors(this.head, me); let say: 'hit' | 'past' | null = null;
    if (this.state === 'roam') {
      const a = Math.atan2(d.z, d.x) + this.spin * 0.55, to = new V(me.x + Math.cos(a) * L.orbit, me.y + L.high + Math.sin(this.t * 1.7) * 6, me.z + Math.sin(a) * L.orbit).addScaledVector(p.vel, 0.5); d.subVectors(to, this.head).setLength(58).add(p.vel.clone().multiplyScalar(0.7)); this.vel.lerp(d, damp(2.6, dt));
      if (!this.wait && this.t > L.roam && this.head.distanceTo(me) < 90) { this.state = 'lock'; this.t = 0; this.sound.charge(L.lock); }
    } else if (this.state === 'lock') { // ghìm lại, đầu quay về phía người, vệt đỏ hiện ra; đường lao chốt ngay từ lúc này
      if (this.t - dt <= 0) { const far = this.head.distanceTo(me), aim = me.clone().addScaledVector(p.vel, Math.min(1.2, (L.lock + far / L.dive) * 0.8)); this.dir.subVectors(aim, this.head).normalize(); this.from.copy(this.head); }
      this.vel.lerp(this.dir.clone().multiplyScalar(-7), damp(6, dt)); // lùi lấy đà
      if (this.t > L.lock) { this.state = 'dive'; this.t = 0; this.sound.whoosh(1); this.sound.thunder(0.8, 0); }
    } else {
      this.vel.lerp(this.dir.clone().multiplyScalar(L.dive), damp(9, dt)); for (let i = 0; i < 30 && !this.hit; i++) if (this.body.joints[i].clone().multiplyScalar(this.size).distanceToSquared(me) < (L.r * (1 - i * 0.012)) ** 2) { this.hit = true; say = 'hit'; }
      if (d.dot(this.dir) > 74 || this.t > 2.4) { this.state = 'roam'; this.t = 0; say = 'past'; this.wait = true; }
    }
    this.head.addScaledVector(this.vel, dt); if (this.head.y < 6) { this.head.y = 6; this.vel.y = Math.max(0, this.vel.y); } return say;
  }
  /** Vừa xong một lượt, còn lượn chờ lệnh kế. */
  wait = false;
  update(dt: number) {
    if (this.state === 'off') return; if (this.state === 'burst') { this.t += dt; this.head.addScaledVector(this.vel, dt * 0.5); }
    this.group.visible = true; this.u.uA.value = this.state === 'burst' ? clamp(1 - this.t / 1.1, 0, 1) : mix(this.u.uA.value, 1, damp(3, dt)); if (this.state === 'burst' && this.t > 1.1) { this.state = 'off'; this.group.visible = false; this.u.uA.value = 0; return; }
    const lock = this.state === 'lock', face = lock || this.state === 'dive' ? this.dir : this.vel; this.body.chain[0].copy(this.head).divideScalar(this.size); this.body.pose(dt, face.lengthSq() > 0.1 ? face.clone() : this.dir, this.vel.length() / this.size);
    this.u.uRage.value = mix(this.u.uRage.value, lock || this.state === 'dive' ? 1 : 0, damp(6, dt)); this.beam.visible = lock || (this.state === 'dive' && this.t < 0.25); this.bu.uK.value = lock ? sstep(0, 0.25, this.t) : 1 - this.t * 4;
    if (this.beam.visible) { this.beam.position.copy(this.from); this.beam.quaternion.setFromUnitVectors(new V(0, 0, 1), this.dir); this.beam.scale.set(LOONG.r, LOONG.r, 190); }
    if (this.busy && Math.random() < dt * 40) { const j = this.body.joints[Math.floor(Math.random() * 46)].clone().multiplyScalar(this.size); this.fx.mote(j, new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(9), 0.2, 0.7, [1.5, 0.9, 2.3]); }
  }
}
