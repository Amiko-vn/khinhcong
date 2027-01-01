import * as THREE from 'three';
import { uTime } from '../core/shading';
import { GOLD } from '../core/burst';
import { handMat, handU, loadHand, tailGeo, tailMat, type HandU } from '../core/qihand';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { openHand, wheelMat } from '../player/echo';
import { Puppet } from '../player/puppet';
import type { Body } from '../player/body';
import type { Character } from '../player/character';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { World } from '../world/world';
import { clamp, damp, mix, sstep } from '../core/noise';
import { FRAG, VERT } from './glsl';
import { NOISE } from '../core/qihand';
import { runes } from './flysword';
import { seaAt } from '../world/wild/regions';

const V = THREE.Vector3, UP = new V(0, 1, 0), DOWN = new V(0, -1, 0);
/** Pháp Tướng Hộ Trận, mỗi mục theo cảnh giới (từ Luyện Khí). `stay`: đứng ra bao nhiêu giây; `size`: to gấp mấy người thật; `gap`: mấy giây tự đánh một chưởng; `palm`: bàn tay đánh ra dài bao nhiêu phần `size`; `form`, `fly`: bàn tay tụ rồi bay mất mấy giây; `fan`: mỗi vành mấy cánh tay. */
export const DHARMA = { stay: [12, 14, 17, 20, 26, 32, 36, 40, 44, 50], size: [4.6, 5.2, 6.1, 7.2, 8.5, 10, 11, 12, 13, 14.5], gap: [2, 1.8, 1.55, 1.35, 1.1, 0.95, 0.88, 0.82, 0.76, 0.68], palm: 0.74, form: 0.30, fly: 0.34, fan: [11, 15] };
/** Thân người to gấp mấy lần `size`; người càng to cử động càng thong thả (từ Luyện Khí tới Luyện Hư); lúc đứng yên khớp ngực cách đất bao nhiêu, tính theo `size`. */
const BODY = 1.35, RATE = [0.88, 0.70], CHEST = 1.29;

/** Bàn tay mở nối thêm cẳng tay trong ống tay áo, để cánh tay mọc ra từ sau lưng chứ không lơ lửng. */
const longHand = () => { const h = openHand(), a = new THREE.LatheGeometry([[0.085, 0.36], [0.10, 0.50], [0.105, 0.62], [0.175, 0.60], [0.185, 0.66], [0.165, 0.72], [0.20, 1.1], [0.235, 1.9]].map(([x, y]) => new THREE.Vector2(x, y)), 14).toNonIndexed(); a.deleteAttribute('uv'); return mergeGeometries([h, a])!; };

interface Strike { g: THREE.Group; m: THREE.Mesh; tail: THREE.Mesh; u: HandU; t: number; side: number; big: number; from: THREE.Vector3; at: THREE.Vector3; d: THREE.Vector3; goal: () => THREE.Vector3; on: boolean }
/** Pháp tướng của người chơi: đứng sừng sững dưới đất bên cạnh trận đánh, sau lưng là pháp luân và nghìn tay; người chơi bay thì nó lơ lửng bay theo. Tự vung chưởng vào yêu thú, và đánh theo mỗi khi người chơi ra chưởng. */
export class Dharma {
  group = new THREE.Group(); /** Còn đứng bao nhiêu giây. */ left = 0; private show = 0; private size = 10; private body: Puppet | null = null; /** Pháp luân và nghìn tay, đeo sau lưng nên nghiêng ngả theo ngực. */ private rear = new THREE.Group(); private arms: { a: number; ring: number }[] = []; private aim = new V(0, 0, 1); private soar = false; private here = 0; private fan: THREE.InstancedMesh; private disc: THREE.Mesh; private pos = new V(); private vel = new V(); /** Trôi theo người: vận tốc của người chơi, lọc cho êm, để bay nhanh cỡ nào nó cũng không tụt lại. */ private drift = new V(); private yaw = 0; private side = 1; private wait = 0; private echo = 0; private turn = 1; private rank = 1; private last = false; private hands: Strike[] = [];
  private u = { uTime, uOpen: { value: 1 }, uA: { value: 0 }, uBase: { value: 0 }, uK: { value: 1 }, uHot: { value: 0 } }; private wu = { uA: { value: 0 }, uC: { value: new THREE.Color(1.9, 1.25, 0.5) } }; private tone = { uHue: { value: new THREE.Color(...GOLD) }, uTint: { value: 1 } };
  /** Vàng ròng đánh bóng: soi trời đất quanh mình, nếp vải và chỉ thêu lấy từ ảnh của chính bộ áo. */
  private mat = (defines: Record<string, string> = {}, src?: THREE.Mesh) => { const o = src && ([src.material].flat()[0] as THREE.MeshStandardMaterial), D = { ...defines }, u: Record<string, { value: any }> = { ...this.u }; if (src?.geometry.attributes.uv) { if (o?.normalMap) { D.USE_UV_MAP = D.NOR = ''; u.uNor = { value: o.normalMap }; } if (o?.map) { D.USE_UV_MAP = D.ALB = ''; u.uMap = { value: o.map }; } }
    return new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, defines: D, uniforms: u, vertexShader: VERT, fragmentShader: `${FRAG} uniform float uTime, uA, uBase, uK, uHot; uniform sampler2D uNor, uMap;
    vec3 sky(vec3 r){ float y = r.y; vec3 c = mix(vec3(0.050, 0.022, 0.010), vec3(0.62, 0.52, 0.42), smoothstep(-0.30, 0.10, y)); c = mix(c, vec3(1.0, 1.0, 1.05), smoothstep(0.10, 0.85, y)); c += vec3(1.5, 1.25, 0.9) * exp(-pow((y - 0.10) * 5.0, 2.0)) * (0.30 + 0.30 * sin(atan(r.x, r.z) * 3.0 + 1.0)); c += vec3(5.0, 4.2, 3.0) * pow(max(0.0, dot(r, normalize(vec3(0.52, 0.62, 0.46)))), 36.0); return c + vec3(1.4, 1.1, 0.8) * pow(max(0.0, dot(r, normalize(vec3(-0.75, 0.35, -0.3)))), 14.0); }
    void main(){ vec3 N = normalize(vN), E = normalize(vE); if (dot(N, E) < 0.0) N = -N; float h = (vW.y - uBase) / uK, z = length(vE), a = nn(vec3(vW * 0.42 / max(1.0, uK * 0.1)) - vec3(0.0, uTime * 0.7, 0.0)), up = uA * 3.9 - h + (a - 0.5) * 0.5; if (up < 0.0 || smoothstep(2.0, 7.0, z) < dots()) discard; float ao = 1.0;
      #ifdef NOR
        { vec3 q0 = dFdx(vW), q1 = dFdy(vW), S1, T1; vec2 s0 = dFdx(vU), s1 = dFdy(vU); vec3 p1 = cross(q1, N), p0 = cross(N, q0); S1 = p1 * s0.x + p0 * s1.x; T1 = p1 * s0.y + p0 * s1.y; float d = max(dot(S1, S1), dot(T1, T1)); vec3 m = texture2D(uNor, vU).xyz * 2.0 - 1.0; m.xy *= 1.5; if (d > 0.0) N = normalize((S1 * m.x + T1 * m.y) * inversesqrt(d) + N * m.z); if (dot(N, E) < 0.02) N = normalize(N + E * (0.04 - dot(N, E))); }
      #endif
      float lum = 0.6;
      #ifdef ALB
        lum = dot(texture2D(uMap, vU).rgb, vec3(0.3, 0.5, 0.2)); ao = mix(0.55, 1.12, smoothstep(0.05, 0.75, lum));
      #endif
      vec3 S = normalize(vec3(0.52, 0.62, 0.46)), R = reflect(-E, N); float l = 0.5 + 0.5 * dot(N, S), f = 1.0 - max(0.0, dot(N, E)), F = pow(f, 4.0);
      vec3 tint = mix(vec3(0.98, 0.50, 0.105), vec3(1.0, 0.80, 0.42), max(F, smoothstep(0.55, 0.95, lum) * 0.4)); // chỗ thêu sáng thành vàng nhạt, nền là vàng đậm
      vec3 c = tint * (sky(R) * 0.70 + vec3(0.42, 0.30, 0.18) * l * l) * (0.42 + 0.58 * l) * ao;
      c += vec3(1.5, 0.72, 0.15) * pow(f, 3.0) * 0.55;
      float run = pow(1.0 - abs(nn(vec3(vL.xz * 3.2, vL.y * 2.6 - uTime * 0.6)) * 2.0 - 1.0), 9.0); c += vec3(1.5, 0.80, 0.20) * run * (0.10 + 0.60 * uHot);
      #ifdef FAN
        c = c * vec3(0.50, 0.40, 0.30) + vec3(1.5, 0.80, 0.22) * (0.03 + 0.42 * f * f + 0.25 * run); /* tay bằng ánh sáng, tan dần về phía lưng */
      #endif
      c += vec3(2.4, 1.5, 0.55) * smoothstep(0.22, 0.0, up); float A = 0.97;
      #ifdef FAN
        A = (0.30 + 0.62 * f) * smoothstep(1.55, 0.10, vL.y) + 0.45 * smoothstep(0.30, -0.10, vL.y);
      #endif
      gl_FragColor = vec4(c, min(A, 0.97)); }` }); };
  constructor(private world: World, private fx: Effects, private sound: Sound) {
    this.fan = new THREE.InstancedMesh(longHand(), this.mat({ FAN: '' }), DHARMA.fan[0] + DHARMA.fan[1]);
    DHARMA.fan.forEach((k, ring) => { for (let j = 0; j < k; j++) this.arms.push({ a: ((j + 0.5) / k * 2 - 1) * (ring ? 1.95 : 1.8), ring }); }); this.sway(0);
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3.3), wheelMat(this.wu, 1.1)); this.disc.position.set(0, 1.75, -0.60); this.disc.renderOrder = 3; this.fan.renderOrder = 4; (this.fan.material as THREE.ShaderMaterial).depthWrite = false; this.halo(); this.rear.add(this.fan, this.disc); this.group.add(this.rear); this.group.traverse(o => { o.frustumCulled = false; }); this.group.visible = false;
    loadHand().then(art => { const tg = tailGeo(); for (let i = 0; i < 6; i++) { const u = handU(), g = new THREE.Group(), m = new THREE.Mesh(art.geo, handMat(art, u, this.tone)), tail = new THREE.Mesh(tg, tailMat(u, this.tone)); g.add(m, tail); g.visible = m.frustumCulled = tail.frustumCulled = false; m.renderOrder = 6; tail.renderOrder = 7; this.pool.add(g); this.hands.push({ g, m, tail, u, t: 0, side: 1, big: 1, from: new V(), at: new V(), d: new V(0, 0, 1), goal: () => this.pos, on: false }); } }).catch(e => console.warn('Không tải được bàn tay Pháp Tướng', e));
  }
  /** Những bàn tay đang đánh ra. */ pool = new THREE.Group();
  /** Nhập thân: một người cử động được, mặc theo người chơi. */
  embody(body: Body, hero: Character) { this.body = new Puppet(this.world, body, hero, src => this.mat({}, src), 5); this.pool.add(this.body.group); this.body.dress(); }
  /** Hào quang: cầu sáng và tia nắng sau lưng, lửa vàng viền thân, hai vòng kinh văn xoay quanh người, trận đồ dưới chân. */
  private glow!: THREE.Mesh; private bands: THREE.Mesh[] = []; private seal!: THREE.Mesh; private hu = { uTime, uA: { value: 0 }, uHot: this.u.uHot }; private su = { uA: { value: 0 }, uC: { value: new THREE.Color(1.9, 1.15, 0.40) } };
  private halo() {
    const add = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending };
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ ...add, uniforms: this.hu, vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(modelMatrix[0].xyz); m.xy += position.xy * s; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 vU; uniform float uTime, uA, uHot; ${NOISE} void main(){ float r = length(vU), a = atan(vU.y, vU.x); if (r > 1.0) discard; vec2 d = vU / max(r, 1e-3);
        float ray = pow(nn(vec3(d * 5.0, uTime * 0.12)), 2.0) * 1.3 + pow(nn(vec3(d * 13.0, 4.0 - uTime * 0.2)), 3.0), core = exp(-r * r * 5.0), rim = smoothstep(1.0, 0.25, r);
        float flame = pow(nn(vec3(vU.x * 7.0, vU.y * 3.5 - uTime * 1.6, 2.0)), 2.2) * smoothstep(0.42, 0.10, abs(vU.x)) * smoothstep(-0.75, -0.2, vU.y) * smoothstep(0.75, 0.0, vU.y);
        vec3 c = vec3(1.7, 0.95, 0.30) * (core * 0.05 + ray * rim * rim * (0.085 + 0.09 * uHot)) + vec3(1.9, 0.80, 0.14) * flame * 0.24; gl_FragColor = vec4(c * uA, 1.0); }` }));
    this.glow.position.set(0, 1.55, -0.85); this.glow.scale.setScalar(6.4); this.glow.renderOrder = 2; this.group.add(this.glow);
    for (const [r, w, y, tx, tz, sp] of [[1.40, 0.15, 0.92, 0.13, 0.09, 0.55], [1.78, 0.11, 0.62, -0.10, -0.12, -0.40]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 96, 1, true), new THREE.ShaderMaterial({ ...add, uniforms: { ...this.hu, uRune: { value: runes() }, uS: { value: sp } }, vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vF = normalize(normalMatrix * vec3(position.x, 0.0, position.z)).z; gl_Position = projectionMatrix * v; }',
        fragmentShader: 'varying vec2 vU; varying float vF; uniform float uTime, uA, uS, uHot; uniform sampler2D uRune; void main(){ float x = vU.x * 3.0 + uTime * 0.06 * uS * 4.0, g = texture2D(uRune, vec2(x, clamp((vU.y - 0.16) / 0.68, 0.0, 1.0))).a, e = smoothstep(0.05, 0.0, abs(vU.y - 0.04)) + smoothstep(0.05, 0.0, abs(vU.y - 0.96)), w = 0.6 + 0.4 * sin(vU.x * 18.85 - uTime * 2.0); gl_FragColor = vec4(vec3(1.9, 1.10, 0.36) * (g * (0.55 + 0.5 * uHot) * w + e * 0.28 + 0.012) * uA * mix(0.45, 1.0, smoothstep(-0.2, 0.5, vF)), 1.0); }' }));
      m.position.y = y; m.rotation.set(tx, 0, tz); m.renderOrder = 6; this.bands.push(m); this.group.add(m);
    }
    this.seal = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), wheelMat(this.su, 0.8)); this.seal.rotation.x = -Math.PI / 2; this.seal.renderOrder = 2; this.group.add(this.seal);
  }
  /** Dàn tay sau lưng đung đưa như sóng; mỗi lần vung chưởng (`hot`) thì cả dàn chồm tới trước. */
  private sway(hot: number) {
    const M = new THREE.Matrix4(), x = new V(), y = new V(), z = new V(), t = uTime.value; this.arms.forEach(({ a, ring }, i) => {
      const w = a + 0.055 * Math.sin(t * 0.9 + i * 0.7 + ring * 2), fore = 0.10 * Math.sin(t * 0.75 + a * 1.6 + ring) + hot * (0.42 + 0.25 * Math.sin(i * 2.4)), R = (ring ? 1.22 : 0.88) * (1 + 0.025 * Math.sin(t * 1.1 + i) + hot * 0.10), s = ring ? 0.42 : 0.34;
      y.set(-Math.sin(w), -Math.cos(w), -fore).normalize(); x.set(0, 0, -1).addScaledVector(y, y.z).normalize(); z.crossVectors(x, y); M.makeBasis(x.multiplyScalar(s), y.multiplyScalar(s), z.multiplyScalar(s)); M.setPosition(Math.sin(w) * R, 1.65 + Math.cos(w) * R, (ring ? -0.46 : -0.34) + fore * 0.25); this.fan.setMatrixAt(i, M);
    }); this.fan.instanceMatrix.needsUpdate = true;
  }
  get on() { return this.left > 0; }
  /** Vừa mới hiện ra. */
  get fresh() { return this.on && this.show < 1 && !this.last; }
  get busy() { return this.hands.some(h => h.on); }
  /** Chỗ nên ngự: chếch một bên mục tiêu, phía xa, để không chắn giữa người chơi và yêu thú; bên nào vướng núi, tường thì sang bên kia. */
  private seat(p: THREE.Vector3, ahead: THREE.Vector3, goal: THREE.Vector3 | null, side: number, out: THREE.Vector3) {
    const d = goal ? new V().subVectors(goal, p).setY(0) : ahead.clone().setY(0), l = Math.max(goal ? Math.min(d.length(), 34) + this.size * 0.55 : 0, this.size * 4.5); // đủ xa để thấy trọn từ bàn chân tới bàn tay cao nhất
    if (d.lengthSq() < 0.5) d.copy(ahead).setY(0); d.normalize(); const x = new V(-d.z, 0, d.x), r = this.size * 1.6 + 1, mid = goal ?? p; out.copy(p).addScaledVector(d, l).addScaledVector(x, r * side); return this.lift(out, mid.y, !!goal);
  }
  private lift(o: THREE.Vector3, y: number, fight: boolean) { const h = this.world.raycast(new V(o.x, y + this.size * 0.9, o.z), DOWN, this.size * 0.9 + 30), floor = this.ground = Math.max(h ? h.point.y : -1e3, seaAt(this.pos.x, this.pos.z) + 0.4), run = Math.hypot(this.drift.x, this.drift.z); o.y = Math.max(floor + this.size * 0.14 * sstep(15, 26, run), y - this.size * (fight ? 1.0 : 0.7)); return o; } // người đi bộ, chạy thì nó bước theo dưới đất; bay nhanh quá thì nhấc chân lên lướt
  private ground = 0;
  private blocked(p: THREE.Vector3, o: THREE.Vector3) { const a = p.clone().setY(p.y + 2), d = o.clone().setY(o.y + this.size * 1.4).sub(a), l = d.length(); return !!this.world.raycast(a, d.divideScalar(l), l + this.size * 0.5); }
  rise(rank: number, p: THREE.Vector3, ahead: THREE.Vector3, goal: THREE.Vector3 | null) {
    this.rank = clamp(rank, 0, DHARMA.stay.length - 1); this.left = DHARMA.stay[this.rank]; this.size = DHARMA.size[this.rank]; this.show = 0; this.wait = 1.5; this.last = false; this.vel.set(0, 0, 0); this.drift.set(0, 0, 0);
    const a = this.seat(p, ahead, goal, 1, new V()), b = this.seat(p, ahead, goal, -1, new V()); this.side = this.blocked(p, a) && !this.blocked(p, b) ? -1 : 1; this.pos.copy(this.side > 0 ? a : b); this.yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); this.soar = this.pos.y > this.ground + this.size * 0.06; this.aim.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.body?.place(this.pos, this.yaw, this.size * BODY);
    const c = this.pos.clone().setY(this.pos.y + 0.3), B = this.fx.burst; B.rune(c, UP, this.size * 1.0, GOLD, 2.4, 0.5); B.pillar(c.clone().setY(c.y - 2), this.size * 6, this.size * 1.1, GOLD, 1.5); this.fx.puff(c, 40, { v: this.size * 0.8, up: 3, size: this.size * 0.16, a: 0.3, life: 1.9, c: [1.1, 0.95, 0.7] }); for (const r of [0.9, 1.6]) this.fx.ring(c, this.size * r, undefined, true);
  }
  fade() { this.left = 0; }
  clear() { this.left = this.show = 0; this.group.visible = false; if (this.body) this.body.group.visible = false; for (const h of this.hands) { h.on = false; h.g.visible = false; } }
  /** Vung một chưởng về phía `goal`; `big`: to gấp mấy. */
  strike(goal: () => THREE.Vector3, big = 1) {
    const h = this.hands.find(h => !h.on); if (!h || this.show < 0.6) return; if (this.hands.every(h => !h.on || h.t > 0)) { this.turn = -this.turn; this.body?.cast(big > 1.6 ? 5 : big > 1.2 ? 3 : this.turn > 0 ? 1 : 2, DHARMA.form * this.rate); } else this.turn = -this.turn; /* hai chưởng cùng lúc thì vẫn một thế, hai tay cùng đẩy */ h.on = true; h.t = 0; h.big = big; h.side = this.turn; h.goal = goal; h.u.uGone.value = 0; h.u.uT.value = Math.random() * 9; const s = this.size, r = new V(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), f = new V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (this.body) this.body.hand(h.side, h.from); else h.from.copy(this.pos).addScaledVector(r, h.side * s * 0.8).addScaledVector(f, s * 0.45).setY(this.pos.y + s * 1.8); h.at.copy(h.from); h.d.copy(goal()).sub(h.from).normalize(); this.u.uHot.value = 1; this.sound.whoosh(0.5);
  }
  private get rate() { return mix(RATE[0], RATE[1], Math.min(1, this.rank / 5)); }
  /** Người chơi vừa ra chưởng: pháp tướng đánh theo. */
  follow(goal: () => THREE.Vector3, big: number) { if (this.echo > 0 || !this.on || this.last) return; this.echo = 0.55; this.wait = Math.max(this.wait, 0.7); this.strike(goal, big); }
  /** `hit`: bàn tay vừa tới nơi, bán kính trúng. Trả về độ rung. */
  step(dt: number, p: THREE.Vector3, pv: THREE.Vector3, ahead: THREE.Vector3, foe: (() => THREE.Vector3) | null, hit: (at: THREE.Vector3, r: number, d: THREE.Vector3, big: number) => void) {
    let kick = 0; const was = this.left; this.left = Math.max(0, this.left - dt); this.echo -= dt; const goal = foe?.() ?? null, k = this.rank;
    if (this.on) {
      const to = this.seat(p, ahead, goal, this.side, new V()), ty = to.y, far = to.distanceTo(this.pos); if (far > 160) { this.pos.copy(to); this.vel.set(0, 0, 0); } // bay vút đi xa thì hiện lại ở chỗ mới
      const f = 1.9 + sstep(20, 70, far) * 1.6; this.vel.addScaledVector(to.sub(this.pos).multiplyScalar(f * f).addScaledVector(this.vel, -2 * f), Math.min(dt, 0.05)); this.drift.lerp(pv, damp(3.5, dt)); this.pos.addScaledVector(this.vel, dt).addScaledVector(this.drift, dt); if (this.pos.y < this.ground + this.size * 0.3) this.pos.y -= this.drift.y * dt; /* đang đạp đất thì người chơi nhảy nó không nhảy theo */
      const g = this.here = Math.max(this.world.floor(this.pos.x, this.pos.y + this.size * 0.9, this.pos.z, this.size * 0.9 + 40), seaAt(this.pos.x, this.pos.z, this.pos.y) + 0.4), low = ty - this.ground < this.size * 0.02; if (this.pos.y < g || (low && this.pos.y < g + this.size * 0.10)) { this.pos.y += (g - this.pos.y) * damp(9, dt); if (low) this.vel.y = 0; else this.vel.y = Math.max(0, this.vel.y); } this.soar = this.pos.y > g + this.size * (this.soar ? 0.05 : 0.16);
      const see = new V().subVectors(p, this.pos).setY(0).normalize(); if (goal) this.aim.copy(goal).sub(this.pos).setY(goal.y - this.pos.y - this.size * 1.7).normalize(); else this.aim.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); const strike = !!this.body?.busy; if (goal) see.multiplyScalar(strike ? 0.12 : 0.75).add(new V().subVectors(goal, this.pos).setY(0).normalize()); const a = Math.atan2(see.x, see.z) - this.yaw; this.yaw += Math.atan2(Math.sin(a), Math.cos(a)) * damp(strike ? 6 : 2.4, dt);
      if (foe && !this.last) { this.wait -= dt; if (this.left < 1.1) { this.last = true; for (let i = 0; i < 2; i++) this.strike(foe, 1.7); this.sound.roar(0.4); } else if (this.wait <= 0) { this.wait = DHARMA.gap[k] * (0.85 + Math.random() * 0.3); this.strike(foe); } }
    } else if (was > 0) { const c = this.pos.clone().setY(this.pos.y + this.size * 1.2); this.fx.burst.petals(c, 70, GOLD, this.size, 0.34); this.fx.burst.flash(c, this.size * 1.6, GOLD, 0.5); this.sound.ascend(false); }
    for (const h of this.hands) if (h.on) {
      const t0 = h.t, A = DHARMA.form, B = A + DHARMA.fly; h.t += dt; if (h.t < A) this.body?.hand(h.side, h.from); if (h.t < B) { const g = h.goal(), e = clamp((h.t - A) / DHARMA.fly, 0, 1); h.d.lerp(g.clone().sub(h.from).normalize(), damp(12, dt)).normalize(); h.at.copy(h.from).addScaledVector(h.d, -this.size * 0.25 * Math.sin(Math.min(1, h.t / A) * Math.PI) * (1 - e)).lerp(g, e * e * (1.6 - 0.6 * e)); }
      if (t0 < B && h.t >= B) {
        const L = this.size * DHARMA.palm * h.big, c = h.goal(), F = this.fx.burst; h.at.copy(c); hit(c.clone(), L * 0.5 + 1, h.d.clone(), h.big); kick = Math.max(kick, 0.35 * h.big); F.flash(c.clone(), L * 1.35, GOLD, 0.26); F.petals(c.clone(), 14, GOLD, 10, 0.24); this.fx.ring(c.clone(), L * 0.9, h.d.clone(), true); this.sound.thud(0.55 * h.big);
        const G = this.world.raycast(c.clone().setY(c.y + 1), DOWN, 12); if (G) { this.fx.puff(G.point, 16, { v: 8, up: 3, size: 1, a: 0.26, life: 1.1 }); this.fx.ring(G.point.clone().setY(G.point.y + 0.15), L * 1.1, undefined, true); }
      }
      if (h.t > B + 0.42) { h.on = false; h.g.visible = false; }
    }
    return kick;
  }
  update(dt: number) {
    this.show = this.on ? Math.min(1, this.show + dt / 0.95) : Math.max(0, this.show - dt / 1.2); const s = this.size, G = this.group; G.visible = this.show > 0.004; if (this.body) this.body.group.visible = G.visible; this.u.uHot.value *= 1 - damp(3, dt);
    if (G.visible) {
      const bob = Math.sin(uTime.value * 1.1) * 0.035 * s * sstep(0.1, 0.5, (this.pos.y - this.here) / s), soar = clamp(this.vel.length() / 30, 0, 1); G.position.copy(this.pos).setY(this.pos.y + bob); G.rotation.set(0, this.yaw, 0); G.scale.setScalar(s); this.u.uA.value = this.show; this.u.uBase.value = this.pos.y + bob; this.u.uK.value = s; this.u.uOpen.value = sstep(0.05, 0.75, this.show) * (0.97 + 0.03 * Math.sin(uTime.value * 1.6)); this.wu.uA.value = sstep(0.5, 1, this.show) * (0.42 + 0.22 * this.u.uHot.value);
      const on = sstep(0.45, 1, this.show); this.hu.uA.value = on; this.su.uA.value = on * 0.42 * (this.soar ? 0.5 : 1); this.seal.position.y = 0.05; this.bands.forEach((b, i) => { b.scale.setScalar(mix(0.3, 1, on) * (1 + 0.05 * this.u.uHot.value)); b.position.y = (i ? 0.62 : 0.92) + 0.05 * Math.sin(uTime.value * 0.8 + i * 2); });
      this.sway(this.u.uHot.value * 0.8); if (this.body) { // thân người cử động trước, dàn tay và pháp luân đeo theo ngực
        const b = this.body, p = new V(), q = new THREE.Quaternion(), back = new THREE.Quaternion().setFromAxisAngle(UP, -this.yaw), c = new V(0, CHEST, 0), k = damp(10, dt); b.update(dt, G.position, this.yaw, this.soar, this.aim, this.rate); b.back(p, q); p.sub(G.position).applyQuaternion(back).divideScalar(s); q.premultiply(back); this.rear.quaternion.slerp(new THREE.Quaternion().slerp(q, 0.6), k); this.rear.position.lerp(p.sub(c.applyQuaternion(this.rear.quaternion)), k);
      }
      if (Math.random() < dt * 26) { const a = Math.random() * 6.283, r = s * (0.55 + Math.random() * 0.4), o = new V(Math.cos(a) * r, Math.random() * s * 2.4, Math.sin(a) * r).add(this.pos); this.fx.mote(o, new V(0, 1.6 + Math.random() * 2, 0).addScaledVector(this.drift, 0.7), 0.16, 1.4, [1.9, 1.3, 0.5]); } if (soar < 0.4 && Math.random() < dt * 7) this.fx.puff(this.pos, 1, { v: s * 0.18, up: 0.3, size: s * 0.2, a: 0.13, life: 2.2, r: s * 0.6, c: [1.05, 0.95, 0.78] });
    }
    for (const h of this.hands) { h.g.visible = h.on; if (!h.on) continue; const A = DHARMA.form, B = A + DHARMA.fly, f = sstep(0, A, h.t), e = clamp((h.t - A) / DHARMA.fly, 0, 1), g = clamp((h.t - B) / 0.42, 0, 1), L = s * DHARMA.palm * h.big * (0.45 + 0.55 * f) * (1 + 0.25 * g);
      const x = h.d.clone().negate(), y = UP.clone().addScaledVector(x, -x.y); if (y.lengthSq() < 0.02) y.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); y.normalize(); const z = new V().crossVectors(x, y); h.g.position.copy(h.at); h.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); h.g.scale.set(L, L, L * h.side);
      h.u.uT.value += dt; h.u.uA.value = f * (1 - g * g); h.u.uGone.value = Math.max(1 - f, g); h.u.uCurl.value = mix(0.5, -0.12, f) + 0.3 * g; h.tail.visible = e > 0; }
  }
}
