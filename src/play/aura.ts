import * as THREE from 'three';
import { later } from '../core/files';
import { uTime } from '../core/shading';
import type { Player } from '../player/controller';
import type { Character } from '../player/character';
import type { Effects } from '../core/fx';
import { wheelMat } from '../player/echo';
import { bitmap, rankOf } from '../player/regalia';
import { clamp, damp, sstep } from '../core/noise';

const V = THREE.Vector3;
/** Thần thái theo cảnh giới. `halo`: pháp luân sau đầu sáng cỡ nào lúc thường và lúc vận công; `motes`: mỗi giây mấy đốm khí bay quanh người; `lotus`: hoa sen nở dưới mỗi bước chân, rộng mấy mét (0 là không có). */
export const AURA = { halo: [[0, 0], [0, 0], [0, 0.28], [0.14, 0.6], [0.42, 1], [0.38, 0.8], [0.40, 0.85], [0.44, 0.95], [0.46, 1], [0.55, 1]], motes: [0, 2, 5, 9, 14, 20, 22, 24, 26, 30], lotus: [0, 0, 0.62, 0.80, 1.05, 1.25, 1.35, 1.45, 1.55, 1.75] };
const N = 14;

/** Hào quang, đốm khí quanh người, và "bộ bộ sinh liên": mỗi bước chân một đoá sen. */
export class Aura {
  group = new THREE.Group(); private halo: THREE.Mesh; private hu = { uA: { value: 0 }, uC: { value: new THREE.Color(1, 1, 1) } }; private k = 0; private lotus: { m: THREE.Mesh; u: { uA: { value: number }; uC: { value: THREE.Color }; uT: { value: number } }; t: number; life: number; s: number }[] = []; private next = 0; private side = 1; private debt = 0;
  constructor() {
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), wheelMat(this.hu, 1.15)); this.halo.renderOrder = 3; this.halo.visible = false; this.group.add(this.halo);
    const map = { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) as THREE.Texture }; map.value.needsUpdate = true; later(() => bitmap('sen.avif')).then(t => { map.value = t; }).catch(e => console.warn(e)); const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let i = 0; i < N; i++) { const u = { uA: { value: 0 }, uC: { value: new THREE.Color() }, uT: { value: 0 } }; const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...u, uMap: map, uTime }, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = uv * 2.0 - 1.0; vec4 v = modelViewMatrix * vec4(position, 1.0); vD = length(v.xyz); gl_Position = projectionMatrix * v; }',
      fragmentShader: 'varying vec2 vU; varying float vD; uniform sampler2D uMap; uniform float uA, uT; uniform vec3 uC; void main(){ float r = length(vU), o = smoothstep(0.0, 0.35, uT); if (r > 1.0) discard; vec3 t = sRGBTransferEOTF(texture2D(uMap, vU / mix(0.35, 1.0, o) * 0.5 + 0.5)).rgb * step(max(abs(vU.x), abs(vU.y)), mix(0.35, 1.0, o)); float l = dot(t, vec3(0.35, 0.5, 0.15)), ring = exp(-pow((r - mix(0.25, 0.98, sqrt(uT))) * 18.0, 2.0)) * (1.0 - uT); gl_FragColor = vec4((mix(uC * l, t, 0.12) * (0.40 - 0.31 * exp(-r * r * 4.5)) + uC * ring * 0.40 + uC * 0.02 * exp(-r * r * 6.0) * o) * uA * smoothstep(1.2, 5.0, vD), 1.0); }' })); m.visible = false; m.renderOrder = 5; this.group.add(m); this.lotus.push({ m, u, t: 1, life: 1, s: 1 }); }
  }
  private bloom(p: THREE.Vector3, n: THREE.Vector3, s: number, life: number, r: number) { const l = this.lotus[this.next = (this.next + 1) % N]; l.t = 0; l.life = life; l.s = s; l.m.visible = true; l.m.position.copy(p).addScaledVector(n, 0.035); l.m.quaternion.setFromUnitVectors(new V(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), Math.random() * 6.283)); l.u.uC.value.setRGB(...rankOf(r).qi); }
  onEvent(e: string, p: Player) {
    const r = p.gift.rank, s = AURA.lotus[Math.min(r, AURA.lotus.length - 1)]; if (!s || p.novice) return; const f = p.pos.clone(), up = new V(0, 1, 0);
    if (e === 'step' && p.mode === 'ground') { this.side *= -1; f.x += Math.cos(p.yaw) * 0.09 * this.side; f.z -= Math.sin(p.yaw) * 0.09 * this.side; f.y -= p.lift; this.bloom(f, p.onWater ? up : p.groundN, s, 1.25, r); }
    if (/^air|^(jump|tree|soar|leap|dash)$/.test(e)) this.bloom(f, up, s * (e === 'leap' ? 5 : e === 'soar' ? 3 : 2), e === 'leap' ? 1.1 : 0.9, r); if (e === 'land' || e === 'hardland') this.bloom(f, p.onWater ? up : p.groundN, s * (e === 'land' ? 2.2 : 4), 1.3, r);
  }
  /** `glory`: đang trong khoảnh khắc đột phá. */
  update(dt: number, p: Player, ch: Character, cam: THREE.Vector3, fx: Effects, glory: boolean, show: boolean) {
    const r = Math.min(p.gift.rank, AURA.halo.length - 1), c = rankOf(r).qi, act = p.palm > 5 || p.sitting || glory, [a, b] = AURA.halo[r], want = !show ? 0 : act ? b : a * (1 - 0.75 * sstep(16, 34, p.speed)); this.k += (want - this.k) * damp(act ? 5 : 2.5, dt); const o = this.halo; o.visible = this.k > 0.01;
    if (o.visible) { ch.skull.getWorldPosition(o.position); const q = ch.torso.getWorldQuaternion(new THREE.Quaternion()), back = new V(0, 0, -1).applyQuaternion(q); o.position.addScaledVector(back, 0.30).add(new V(0, 0.14, 0).applyQuaternion(q)); o.quaternion.copy(q); this.hu.uA.value = Math.min(1, this.k) * clamp((cam.distanceTo(o.position) - 1.2) / 2, 0, 1); this.hu.uC.value.setRGB(...c); o.scale.setScalar(1 + 0.015 * Math.sin(uTime.value * 1.6) + (act ? 0.12 : 0) * this.k); }
    this.debt += show ? dt * AURA.motes[r] * (act ? 3 : 1) : 0; while (this.debt > 1) { this.debt--; const w = Math.random() * 6.283, R = 0.45 + Math.random() * 0.55, q = new V(Math.cos(w) * R, 0.1 + Math.random() * 1.5, Math.sin(w) * R).add(p.pos); fx.mote(q, new V(-Math.sin(w) * 0.5, 0.45 + Math.random() * 0.7, Math.cos(w) * 0.5).addScaledVector(p.vel, 0.85), 0.045 + Math.random() * 0.045, 1.1 + Math.random() * 0.7, c); }
    for (const l of this.lotus) if (l.t < 1) { l.t += dt / l.life; if (l.t >= 1) { l.m.visible = false; continue; } const k = l.t; l.u.uT.value = k; l.u.uA.value = sstep(0, 0.12, k) * (1 - sstep(0.45, 1, k)); l.m.scale.setScalar(l.s * (1.4 + 0.5 * k)); }
  }
}
