import * as THREE from 'three';
import { uTime } from '../core/shading';
import type { World } from './world';
import { haloTex } from './orbs';
import { lay, REGION, YARDS, HEAVEN, type Theme } from './wild/regions';
import { DAIS, FLOATS, GLADES, gladeY, landHeight, LODGE } from './lands';

/** Linh mạch: tên, chỗ đặt, tổng tu vi hút được khi đầy, và cảnh giới thấp nhất hút được (không ghi thì ai cũng hút được). Chỗ càng khó tới càng dày. Bốn chỗ cuối là linh nhãn, ánh tím, từ Trúc Cơ mới hút nổi.
 *  Thêm chỗ mới thì viết vào cuối, vì phần đã hút được lưu theo thứ tự. */
type Spot = [string, number, number, number, number, number?, Theme?];
/** Linh mạch thiên cấp ở miền xa, cạnh chỗ trùm trấn giữ. `t`, `s`: ra trước, sang bên so với sân thứ `yard`. */
const deep = (name: string, id: Exclude<Theme, 'thien'>, yard: number, t: number, s: number, cap: number): Spot => { const y = YARDS[id][yard], q = lay(id, y.t + t, y.s + s), r = REGION[id]; return [name, r.x + q.x, y.h, r.z + q.z, cap, 3, id]; }, /* trên sân tròn trước cửa tháp của đảo treo thứ `i` */ sky = (name: string, i: number, cap: number): Spot => { const f = HEAVEN[i], k = 1 - 12.4 / Math.hypot(f.x, f.z); return [name, REGION.thien.x + f.x * k, f.top + 0.4, REGION.thien.z + f.z * k, cap, 3, 'thien']; };
/** Như `deep`, mà chỉ cảnh giới từ `min` trở lên mới hút nổi. */
const dive = (name: string, id: Exclude<Theme, 'thien'>, yard: number, t: number, s: number, cap: number, min: number): Spot => { const q = deep(name, id, yard, t, s, cap); q[5] = min; return q; };
export const VEINS: Spot[] = [
  ['Sân chùa', 0, 42.2, 104.5, 10], ['Mặt hồ chân thác', -165, 27.4, 68, 12], ['Đỉnh thác', -151.5, 75, 2, 14], ['Chân tượng đá', 193, 38.8, 81, 12], ['Vườn bảo tháp', -33.5, 47, 313, 14],
  ['Vòm đá phía đông', 405, 96.5, 11.5, 18], ['Thuỷ đình phía tây', -338.5, 64, 91.5, 18], ['Đỉnh núi phía đông', 81, 148.6, -154.5, 18], ['Đảo tây bắc', -354.5, 92.5, -173, 20], ['Đảo đông nam', 315, 59.7, 369, 20],
  ['Linh nhãn trụ đá tây', -409, 103.7, 20, 40, 1], ['Linh nhãn trụ đá nam', 228, 102.6, 236, 40, 1], ['Linh nhãn cột đá giữa biển', 130, 69.9, 332, 40, 1], ['Linh nhãn đảo tây nam', -246, 40.9, 335, 40, 1],
  ['Linh Dược Cốc', LODGE.x - 24, landHeight(LODGE.x - 24, LODGE.z + 26), LODGE.z + 26, 26], ['Vạn Thú Lâm', GLADES[0].x + 15, gladeY(0), GLADES[0].z + 12, 30], ['Tiên cung trên mây', FLOATS[0].x, FLOATS[0].top + 0.2, FLOATS[0].z + 18, 34], ['Kiếm đài', DAIS.x + 11, DAIS.h + 0.8, DAIS.z, 60, 1], ['Đình đón gió', FLOATS[6].x, FLOATS[6].top, FLOATS[6].z, 60, 1],
  deep('Địa tâm hoả mạch', 'huyet', 0, 34, 30, 260), deep('Cửu U âm mạch', 'minh', 0, 8, -30, 260), deep('Vạn niên băng mạch', 'bang', 1, 10, 48, 320), deep('Sát khí chiến mạch', 'chien', 0, 22, -52, 340), sky('Cửu Thiên thần mạch', 1, 420), sky('Tinh hà linh nhãn', 5, 520),
  // Thần mạch cạnh hang của Tứ Đại Hung Thú, mỗi cảnh giới từ Hợp Thể mở một chỗ
  ['U Minh thần mạch', -1330.2, 7.9, 1243, 1500, 6, 'minh'], ['Cổ Chiến thần mạch', 2146.8, 16.9, -641.3, 1800, 7, 'chien'], ['Huyền Băng thần mạch', -173.4, 58, -1879.8, 2200, 8, 'bang'], ['Huyết Uyên thần mạch', 1997.4, 30.9, 1307.8, 2600, 9, 'huyet'],
  deep('Dao Trì tiên mạch', 'tri', 0, 27, 0, 380), deep('Bàn Đào viên', 'tri', 1, -15, -8, 320), deep('Kiến Mộc sinh mạch', 'moc', 0, 12, 0, 420), dive('Long Cung thuỷ mạch', 'hai', 0, 36, 0, 1700, 6), dive('Châu mẫu linh nhãn', 'hai', 2, -12, 0, 1500, 6),
];
/** Bán kính vòng linh khí, số giây để linh mạch cạn đầy lại. Hút nhanh hay chậm là theo cảnh giới: `REALMS` trong `src/play/realm.ts`. */
export const VEIN = { r: 4.2, refill: 420 };
/** Cảnh giới từ Hợp Thể trở lên hút được sâu hơn: cùng một linh mạch cho nhiều tu vi gấp mấy. */
const DEPTH = [1, 1, 1, 1, 1, 1, 1.5, 2.2, 3.2, 4.5];

const GOLD = 'mix(vec3(1.35, 0.92, 0.36), vec3(1.02, 0.62, 1.55), uEye)', PALE = 'vec3(0.45, 1.15, 1.10)';
const add = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending } as const;
const WORLD = 'vec4 w = modelMatrix * vec4(position, 1.0); vD = distance(w.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * w;';

export class Veins {
  group = new THREE.Group(); left: number[] = VEINS.map(() => 1);
  /** Điểm ngồi của từng linh mạch, sát mặt đất thật. */
  at: THREE.Vector3[] = []; /** Linh mạch ở miền xa chỉ trải xuống đất khi miền ấy đã dựng xong. */ private far: { i: number; id: string; lay(): void; done: boolean }[] = []; private items: { u: { uK: { value: number }; uOn: { value: number } }; g: THREE.Group }[] = [];

  /** Quầng sáng quanh người đang tĩnh toạ. */
  private aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: 0xffe2a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); private lit = 0;

  constructor(private world: World) {
    this.aura.scale.setScalar(4.6); this.aura.renderOrder = 4; this.group.add(this.aura);
    const ray = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
    VEINS.forEach(([, x, y, z, , min = 0, land], i) => {
      const u = { uTime, uK: { value: 1 }, uOn: { value: 0 }, uId: { value: i * 1.7 }, uEye: { value: min ? 1 : 0 } }, g = new THREE.Group(), R = 11, S = 40, P: number[] = [], Q: number[] = [], I: number[] = [];
      const floor = (a: number, b: number) => { if (land) { const h = world.raycast(ray.set(a, y + 9, b), down, 24); return h ? h.point.y : y; } const h = world.raycast(ray.set(a, y + 3, b), down, 6); return h ? Math.max(h.point.y, y - 1.6) : y; };
      const mid = i === 1 ? y : floor(x, z); this.at.push(new THREE.Vector3(x, mid, z)); g.position.set(x, mid, z);
      // tấm vòng trận trải theo mặt đất
      for (let a = 0; a <= R; a++) for (let b = 0; b <= S; b++) { const r = (a / R) * VEIN.r, t = (b / S) * Math.PI * 2, px = Math.cos(t) * r, pz = Math.sin(t) * r; P.push(px, (i === 1 ? y : floor(x + px, z + pz)) - mid + 0.05, pz); Q.push(px / VEIN.r, pz / VEIN.r); }
      for (let a = 0; a < R; a++) for (let b = 0; b < S; b++) { const o = a * (S + 1) + b; I.push(o, o + 1, o + S + 1, o + 1, o + S + 2, o + S + 1); }
      const disc = new THREE.BufferGeometry(); disc.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (land) this.far.push({ i, id: land, done: false, lay: () => { const m = floor(x, z), q = disc.getAttribute('position') as THREE.BufferAttribute; this.at[i].y = g.position.y = m; for (let k = 0; k < q.count; k++) q.setY(k, ((d: number) => (Math.abs(d) > 0.9 ? 0 : d) /* chân đèn, bậc cao: đừng leo lên */)(floor(x + q.getX(k), z + q.getZ(k)) - m) + 0.05); q.needsUpdate = true; } }); disc.setAttribute('uv', new THREE.Float32BufferAttribute(Q, 2)); disc.setIndex(I);
      const m0 = new THREE.Mesh(disc, new THREE.ShaderMaterial({ ...add, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: u, vertexShader: `varying vec2 vU; varying float vD; void main(){ vU = uv; ${WORLD} }`, fragmentShader: `varying vec2 vU; varying float vD; uniform float uTime, uK, uOn, uId, uEye;
        float ln(float r, float a, float w){ float d = abs(r - a), f = fwidth(r) + 1e-4; return smoothstep(w + f, w, d); }
        void main(){
          float r = length(vU), a = atan(vU.y, vU.x), t = uTime * (0.25 + uOn * 0.9) + uId, n = a / 6.28318;
          float rings = ln(r, 0.95, 0.010) + ln(r, 0.86, 0.004) + ln(r, 0.42, 0.006);
          float k = fract(n * 24.0 + t * 0.10), ticks = smoothstep(0.46, 0.42, abs(k - 0.5)) * step(0.885, r) * step(r, 0.925) * step(0.35, fract(floor(n * 24.0 + t * 0.10) * 0.37));
          float sp = 0.5 + 0.5 * sin(a * 4.0 + log(r + 0.04) * 5.0 + t * 3.0), flow = pow(sp, 6.0) * smoothstep(0.84, 0.5, r) * smoothstep(0.03, 0.25, r);
          float core = exp(-r * r * 9.0);
          vec3 c = ${GOLD} * (rings * 0.62 + ticks * 0.42) + ${PALE} * (flow * (0.20 + uOn * 0.18) + core * (0.14 + uOn * 0.12)); float edge = smoothstep(1.0, 0.94, r);
          gl_FragColor = vec4(c * edge * mix(0.12, 1.0, smoothstep(0.0, 0.35, uK)) * (1.0 - smoothstep(160.0, 420.0, vD)), 1.0);
        }` }));
      // đốm linh khí xoáy lên từ mặt đất
      const n = 70, seed = new Float32Array(n * 3).map(() => Math.random()), pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(seed, 3));
      const m1 = new THREE.Points(pg, new THREE.ShaderMaterial({ ...add, uniforms: u, vertexShader: `uniform float uTime, uK, uOn, uId; varying float vA; void main(){
          float k = fract(position.x + uTime * (0.05 + 0.05 * position.y) * (1.0 + uOn)), a = position.z * 6.283 + uTime * 0.5 + k * 5.0, r = ${VEIN.r.toFixed(1)} * (0.95 - 0.75 * k * mix(0.4, 1.0, uOn)) * (0.5 + 0.5 * position.y);
          vec4 m = viewMatrix * modelMatrix * vec4(cos(a) * r, 0.1 + k * mix(9.0, 5.0, uOn), sin(a) * r, 1.0); vA = smoothstep(0.0, 0.12, k) * (1.0 - k) * step(position.y, 0.15 + uK); gl_Position = projectionMatrix * m; gl_PointSize = clamp((0.09 + 0.12 * position.z) * projectionMatrix[1][1] * 420.0 / max(-m.z, 0.3), 1.0, 26.0); }`,
        fragmentShader: `varying float vA; uniform float uK, uEye; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(mix(${GOLD}, ${PALE}, 0.35) * vA * pow(max(0.0, 1.0 - d), 2.0) * 1.7, 1.0); }` }));
      // cột sáng để nhìn thấy từ xa; đứng gần thì mờ đi
      const bm = new THREE.ShaderMaterial({ ...add, uniforms: u, vertexShader: `varying vec2 vU; varying float vD; void main(){ vU = uv; ${WORLD} }`, fragmentShader: `varying vec2 vU; varying float vD; uniform float uTime, uK, uId, uEye; void main(){ float x = sin(vU.x * 3.14159); float a = pow(max(0.0, 1.0 - vU.y), 1.6) * x * x * (0.75 + 0.25 * sin(uTime * 1.3 + vU.y * 9.0 + uId)); gl_FragColor = vec4(${GOLD} * a * 0.55 * smoothstep(0.05, 0.5, uK) * smoothstep(14.0, 60.0, vD), 1.0); }` });
      g.add(m0, m1); for (const q of [0, Math.PI / 2]) g.add(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 80).translate(0, 40, 0).rotateY(q), bm));
      g.children.forEach(c => { c.renderOrder = 5; c.frustumCulled = false; }); this.group.add(g); this.items.push({ u, g });
    });
  }
  /** Nối lại phần linh khí đã lưu, cộng thêm phần tự đầy trong lúc vắng mặt. */
  restore(left: number[], at: number) { const more = Math.max(0, (Date.now() - at) / 1000) / VEIN.refill; this.left = VEINS.map((_, i) => Math.min(1, (left[i] ?? 1) + more)); }
  /** Linh mạch đang đứng trong vòng, không có thì -1. */
  here(p: THREE.Vector3) { return this.at.findIndex(a => Math.hypot(a.x - p.x, a.z - p.z) < VEIN.r && Math.abs(a.y - p.y) < 2.5); }
  /** Cảnh giới `realm` hút được linh mạch `i` không. */
  open(i: number, realm: number) { return realm >= (VEINS[i][5] ?? 0); }
  /** Linh mạch gần nhất còn đáng ngồi. */
  /** `past`: bỏ qua linh mạch gần hơn chừng này mét, khi muốn chỉ sang chỗ khác. */
  nearest(p: THREE.Vector3, realm: number, past = 0) { let b = -1, d = 1e9; this.at.forEach((a, i) => { const q = a.distanceTo(p); if (this.left[i] > 0.3 && q < d && q >= past && this.open(i, realm)) { d = q; b = i; } }); return b < 0 ? null : { i: b, d, p: this.at[b] }; }
  /** Hút linh khí ở linh mạch `i`, mỗi giây `pull`; trả về tu vi nhận được. */
  drain(i: number, dt: number, pull: number, realm = 0) { const cap = VEINS[i][4] * (DEPTH[realm] ?? 1), q = Math.min(this.left[i] * cap, pull * dt); this.left[i] = Math.max(0, this.left[i] - q / cap); return q; }
  update(dt: number, on: number, cam: THREE.Vector3, hero: THREE.Vector3) {
    for (const f of this.far) { const up = this.world.bodies.some(b => b.id === f.id); if (up && !f.done) f.lay(); f.done = up; this.items[f.i].g.visible = up; }
    this.lit += ((on >= 0 ? 1 : 0) - this.lit) * Math.min(1, dt * 1.5); this.aura.position.copy(hero).add(new THREE.Vector3().subVectors(hero, cam).setY(0).normalize().multiplyScalar(0.7)); this.aura.position.y += 1; // nằm sau lưng người, viền sáng quanh vai
    this.aura.material.opacity = this.lit * (0.24 + 0.05 * Math.sin(uTime.value * 1.1)); this.aura.visible = this.lit > 0.01;
    this.items.forEach(({ u, g }, i) => {
      if (i !== on) this.left[i] = Math.min(1, this.left[i] + dt / VEIN.refill);
      u.uK.value += (this.left[i] - u.uK.value) * Math.min(1, dt * 3); u.uOn.value += ((i === on ? 1 : 0) - u.uOn.value) * Math.min(1, dt * 1.6);
      const near = this.at[i].distanceTo(cam) < 420; g.children[0].visible = g.children[1].visible = near;
    });
  }
}
