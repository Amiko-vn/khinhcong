import * as THREE from 'three';
import { U } from '../world/plant';
import { uTime } from '../core/shading';
import { PADS } from '../world/layout';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import { Loong } from './loong';
import { Eye } from './eye';
import { Rifts } from './rift';
import { Heavy, Sea, Wheel, type Verdict } from './heaven';
import type { Hue } from '../core/burst';
import type { DragonArt } from '../beast/dragon';
import { clamp, damp, mix, sstep } from '../core/noise';
import { seaAt } from '../world/wild/regions';

const V = THREE.Vector3;
/** Đài độ kiếp: sân đá quanh tháp chuông trên đỉnh núi cao nhất. */
export const ALTAR = new V(PADS.bell.x, PADS.bell.h + 0.6, PADS.bell.z + 9);
export const atAltar = (p: THREE.Vector3) => Math.hypot(p.x - PADS.bell.x, p.z - PADS.bell.z) < 15 && Math.abs(p.y - ALTAR.y) < 4;
/** Một đạo thiên lôi đánh xuống theo thế nào. `one`: một cột bám theo người; `side`: thêm một cột chặn bên; `row`: hàng ngang ba cột, lướt lên trước hoặc quay lại; `line`: hàng dọc ba cột theo hướng bay, phải tránh sang bên; `ring`: vòng sáu cột vây quanh; `giant`: cột khổng lồ, lướt ra thật xa hoặc tung Phá Vân Chưởng đỡ; `cross`: năm cột hình chữ thập, thoát theo đường chéo; `chase`: ba cột nối nhau đuổi theo, phải đổi hướng liên tục; `loong`: lôi long lao xuống (`loong.ts`); `eye`: Thiên Nhãn mở ra, tia nhìn đuổi theo (`eye.ts`); `rift`: hư không rách thành từng khe (`rift.ts`); `tamma`: Tâm Ma hiện hình, phải đánh hạ (`src/ma/demon.ts`); `luan`: Thiên Luân quay quanh người, bay vòng theo chiều quay hoặc lướt xuyên cánh; `tay`: Thiên Đạo Thủ ấn xuống, ra khỏi dấu tay hoặc đánh ngược lên; `hai`: Lôi Hải dâng từ dưới chân, phải bay lên cao (ba thế này ở `heaven.ts`); `thiendao`: Thiên Đạo Hoá Thân, đánh hạ như Tâm Ma. */
export type Kind = 'one' | 'side' | 'row' | 'line' | 'ring' | 'giant' | 'cross' | 'chase' | 'loong' | 'eye' | 'rift' | 'tamma' | 'luan' | 'tay' | 'hai' | 'thiendao';
/** `strikes`: nghỉ mấy giây rồi đạo thứ i đánh theo thế nào; `warn`: cột sáng báo trước; `lock`: bao lâu trước khi đánh thì cột đứng yên một chỗ; `hue`: 0 là sét xanh, 1 là sét tím, 2 là sét vàng, 3 là huyết lôi, 4 là hư không lôi, 5 lục kim lôi, 6 nhật quang lôi, 7 lam điện, 8 hỗn độn lôi; `say`: câu báo lúc mây kéo tới. */
export interface Trial { strikes: [number, Kind][]; warn: number; lock: number; hue: number; say: string }
/** Thiên kiếp thứ i đưa từ cảnh giới thứ i lên cảnh giới kế tiếp. */
export const TRIALS: Trial[] = [
  { warn: 1.7, lock: 0.62, hue: 0, say: 'Thiên kiếp giáng xuống. Cột sáng đỏ lên thì lướt hoặc đổi hướng', strikes: [[1.6, 'one'], [1.4, 'one'], [1.3, 'one'], [1.1, 'one'], [1.0, 'one'], [0.9, 'side'], [0.8, 'side'], [0.7, 'side'], [0.9, 'side']] },
  { warn: 1.75, lock: 0.74, hue: 1, say: 'Tử lôi kiếp, mười hai đạo. Sét đánh thành hàng, thành vòng, nhìn cột đỏ mà tìm khe', strikes: [[1.6, 'one'], [1.0, 'side'], [1.1, 'row'], [0.9, 'line'], [0.8, 'side'], [1.0, 'ring'], [0.9, 'row'], [0.8, 'line'], [0.7, 'side'], [0.9, 'ring'], [0.8, 'ring'], [1.6, 'giant']] },
  { warn: 1.65, lock: 0.72, hue: 2, say: 'Cửu cửu thiên kiếp, mười lăm đạo. Kim lôi đuổi theo từng bước, cuối cùng lôi long giáng thế', strikes: [[1.6, 'side'], [1.0, 'row'], [1.1, 'chase'], [1.3, 'ring'], [0.9, 'line'], [1.0, 'cross'], [1.1, 'chase'], [1.2, 'row'], [0.8, 'ring'], [1.0, 'cross'], [1.1, 'chase'], [1.8, 'giant'], [2.2, 'loong'], [0.6, 'loong'], [0.6, 'loong']] },
  { warn: 1.55, lock: 0.72, hue: 3, say: 'Hóa thần đại kiếp, mười tám đạo huyết lôi. Thiên Nhãn mở ra thì đừng đứng yên, đừng bay thẳng', strikes: [[1.6, 'cross'], [1.0, 'chase'], [1.0, 'ring'], [1.6, 'eye'], [1.2, 'row'], [0.8, 'line'], [1.0, 'chase'], [1.4, 'giant'], [1.8, 'loong'], [0.6, 'loong'], [1.6, 'cross'], [0.9, 'ring'], [1.5, 'eye'], [1.1, 'chase'], [1.5, 'giant'], [1.8, 'loong'], [0.5, 'loong'], [0.5, 'loong']] },
  { warn: 1.5, lock: 0.7, hue: 4, say: 'Luyện hư đại kiếp. Hư không nứt toác quanh người: lướt ngang ra khỏi khe. Cuối cùng là Tâm Ma', strikes: [[1.6, 'rift'], [1.0, 'cross'], [1.0, 'chase'], [1.4, 'rift'], [1.0, 'ring'], [1.4, 'eye'], [1.0, 'row'], [1.2, 'rift'], [1.6, 'loong'], [0.5, 'loong'], [0.5, 'loong'], [1.2, 'giant'], [1.3, 'rift'], [1.4, 'eye'], [2.2, 'tamma']] },
  { warn: 1.5, lock: 0.7, hue: 5, say: 'Hợp thể đại kiếp. Thiên Luân quay quanh người: bay vòng theo chiều quay, hoặc lướt xuyên qua cánh', strikes: [[1.6, 'luan'], [1.0, 'cross'], [1.0, 'chase'], [1.3, 'luan'], [1.0, 'ring'], [1.2, 'rift'], [1.3, 'luan'], [1.2, 'giant'], [1.0, 'row'], [1.6, 'loong'], [0.5, 'loong'], [0.5, 'loong'], [1.3, 'eye'], [1.0, 'cross'], [1.4, 'luan'], [1.4, 'giant']] },
  { warn: 1.45, lock: 0.68, hue: 6, say: 'Đại thừa đại kiếp. Thiên Đạo Thủ thò xuống từ mây: ra khỏi dấu tay, hoặc tung Phá Vân Chưởng [E] đánh thủng nó', strikes: [[1.6, 'tay'], [1.0, 'chase'], [1.0, 'ring'], [1.4, 'tay'], [1.2, 'luan'], [1.0, 'cross'], [1.3, 'eye'], [1.2, 'tay'], [0.6, 'tay'], [1.2, 'rift'], [1.0, 'chase'], [1.6, 'loong'], [0.5, 'loong'], [0.5, 'loong'], [1.3, 'luan'], [1.4, 'tay'], [0.5, 'tay'], [0.5, 'tay']] },
  { warn: 1.4, lock: 0.68, hue: 7, say: 'Vạn lôi đại kiếp. Lôi Hải dâng lên từ dưới chân: giữ [Space] bay lên cao hơn nó', strikes: [[1.6, 'hai'], [1.0, 'cross'], [1.0, 'chase'], [1.4, 'loong'], [0.4, 'loong'], [1.3, 'hai'], [1.2, 'tay'], [1.0, 'ring'], [1.2, 'luan'], [1.2, 'hai'], [1.2, 'rift'], [1.3, 'eye'], [1.6, 'loong'], [0.4, 'loong'], [0.4, 'loong'], [0.4, 'loong'], [0.4, 'loong'], [1.4, 'tay'], [1.3, 'hai']] },
  { warn: 1.4, lock: 0.66, hue: 8, say: 'Đế kiếp. Trời đất không cho ai đứng trên mình: qua hết mọi kiếp số, rồi đánh bại chính Thiên Đạo', strikes: [[1.6, 'tay'], [1.0, 'luan'], [1.2, 'hai'], [1.2, 'rift'], [1.0, 'chase'], [1.4, 'loong'], [0.4, 'loong'], [0.4, 'loong'], [1.2, 'eye'], [1.0, 'tay'], [0.5, 'tay'], [1.2, 'luan'], [1.0, 'ring'], [1.2, 'hai'], [1.2, 'giant'], [2.4, 'thiendao']] },
];
/** `r`: đứng trong bán kính này là trúng (`big`: của cột khổng lồ); `gap`: các cột trong một hàng cách nhau bao xa, `belt`: vòng vây rộng cỡ nào; `guard`: trúng mấy lần thì thất bại; `feed`: né được một đạo thì hấp thụ lôi khí, hồi bấy nhiêu khí; `slow`: cột khổng lồ báo trước bao lâu, `hold`: đứng yên bao lâu trước khi đánh; `gait`: các cột đuổi cách nhau mấy giây (dài hơn `lock` thì mỗi lúc chỉ một cột đỏ), `thin`: bán kính của chúng. */
export const TRIAL = { r: 4.6, big: 11, gap: 9.6, belt: 13, guard: 3, feed: 26, slow: 2.8, hold: 0.85, gait: 0.9, thin: 3.7 };
/** Vị trí các cột của mỗi thế so với chỗ người sắp tới: [sang bên, ra trước]. Cột đầu là cột chính. */
const SHAPE = (k: Kind, turn: number): [number, number][] => {
  const g = TRIAL.gap; if (k === 'side') return [[0, 0], [turn * 10, 0]]; if (k === 'row') return [[0, 0], [g, 0], [-g, 0]]; if (k === 'line') return [[0, 0], [0, g], [0, -g]]; if (k === 'cross') return [[0, 0], [g, 0], [-g, 0], [0, g], [0, -g]]; if (k === 'chase') return [[0, 0], [0, 0], [0, 0]];
  if (k === 'ring') return [[0, 0], ...[0, 1, 2, 3, 4, 5].map((i): [number, number] => [Math.cos(i * 1.0472 + turn * 0.26) * TRIAL.belt, Math.sin(i * 1.0472 + turn * 0.26) * TRIAL.belt])]; return [[0, 0]];
};

interface Mark { m: THREE.Mesh; u: Record<string, { value: number }>; p: THREE.Vector3; t: number; off: [number, number]; r: number; warn: number; lock: number; on: boolean; main: boolean }
interface Bolt { m: THREE.Mesh; t: number; u: { uA: { value: number }; uHue: { value: number } } }
const N = 40, BR = 5;
/** Màu sét theo `uHue`: 0 xanh, 1 tím, 2 vàng, 3 huyết, 4 hư không, 5 lục kim, 6 nhật quang, 7 lam điện, 8 hỗn độn. */
const tint = (...c: string[]) => c.slice(1).reduce((a, b, i) => `mix(${a}, vec3(${b}), clamp(uHue - ${i}.0, 0.0, 1.0))`, `vec3(${c[0]})`);
/** Màu đốm lôi khí và màu các thế đánh mới, theo `hue` của thiên kiếp. */
const TONE: Hue[] = [[0.8, 0.95, 1.9], [1.5, 0.8, 1.9], [1.9, 1.3, 0.5], [2.1, 0.7, 0.35], [1.2, 0.95, 2.3], [0.60, 1.95, 0.75], [2.3, 1.5, 0.55], [0.45, 1.45, 2.6], [2.3, 0.70, 1.25]];

/** Thiên kiếp: mây đen xoáy trên đỉnh núi, cột sáng ngắm theo người rồi sét đánh xuống. */
export class Storm {
  on = false; /** Trời tối tới đâu, 0 tới 1. */ dark = 0; flash = 0; /** Pháp thuật gọi mây tới, tối cỡ nào. */ veil = 0; hits = 0; fired = 0; private trial = TRIALS[0]; loong: Loong | null = null; eye: Eye; private hue = { value: 0 };
  rifts: Rifts; wheel: Wheel; hand: Heavy; sea: Sea; /** Gọi Tâm Ma ra và hỏi nó còn không. */ demon: { call(): void; readonly on: boolean; stop(): void } | null = null; private haunted = false;
  private t = 0; private wait = 0; private safe = 0; private sky: THREE.Mesh; private marks: Mark[] = []; private bolts: Bolt[] = [];
  constructor(private world: World, private player: Player, private fx: Effects, private sound: Sound, private end: (won: boolean) => void, private hurt: () => void, private note: (s: string) => void) {
    const s = world.scene; this.eye = new Eye(player, fx, sound); s.add(this.eye.group); this.rifts = new Rifts(player, fx, sound); s.add(this.rifts.group); this.wheel = new Wheel(player, fx, sound); this.hand = new Heavy(player, fx, sound); this.sea = new Sea(player, fx, sound); s.add(this.wheel.group, this.hand.group, this.sea.group); const cloud = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime, uK: { value: 0 }, uF: { value: 0 }, uHue: this.hue, uNoise: U.uNoise }, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vP; uniform float uTime, uK, uF, uHue; uniform sampler2D uNoise;
        float f(vec2 p){ return texture2D(uNoise, p).b * 0.55 + texture2D(uNoise, p * 2.3 + 0.31).b * 0.28 + texture2D(uNoise, p * 5.1 + 0.7).g * 0.17; }
        void main(){
          float r = length(vP), k = r / 1500.0, w = 1.5 * log(r / 60.0 + 0.35) - uTime * 0.05, c = cos(w), s = sin(w); vec2 q = mat2(c, -s, s, c) * vP * 0.00105;
          float a = f(q + uTime * 0.002), b = f(q * 1.7 - uTime * 0.003 + a * 0.25), d = smoothstep(0.30, 0.72, a * 0.6 + b * 0.4), eye = smoothstep(30.0, 190.0, r);
          vec3 col = mix(vec3(0.05, 0.06, 0.085), vec3(0.34, 0.37, 0.45), d * d) * mix(1.5, 1.0, eye); col *= ${tint('1.0', '1.10, 0.82, 1.22', '1.28, 0.98, 0.80', '1.45, 0.72, 0.72', '0.62, 0.48, 1.25', '0.86, 1.16, 0.84', '1.42, 1.16, 0.84', '0.50, 0.86, 1.36', '1.30, 0.62, 0.86')}; col += ${tint('0.55, 0.62, 1.0', '0.85, 0.50, 1.1', '1.15, 0.78, 0.38', '1.35, 0.30, 0.22', '0.62, 0.40, 1.65', '0.50, 1.30, 0.55', '1.55, 1.10, 0.48', '0.30, 0.95, 1.80', '1.60, 0.42, 0.85')} * uF * (0.35 + d) * exp(-r * r / 90000.0) * 2.2;
          float cov = smoothstep(1.0 - uK * 1.25, 1.35 - uK * 1.25, 1.0 - k + (a - 0.5) * 0.5); gl_FragColor = vec4(col, cov * (1.0 - smoothstep(0.62, 1.0, k)) * mix(0.86, 1.0, d));
        }` });
    this.sky = new THREE.Mesh(new THREE.CircleGeometry(1500, 64).rotateX(-Math.PI / 2), cloud); this.sky.position.set(PADS.bell.x, 430, PADS.bell.z); this.sky.renderOrder = -5; this.sky.frustumCulled = false; this.sky.visible = false; s.add(this.sky);
    const tube = new THREE.CylinderGeometry(TRIAL.r, TRIAL.r, 240, 48, 1, true);
    for (let i = 0; i < 9; i++) {
      const u = { uTime, uHue: this.hue, uT: { value: 0 }, uLock: { value: 0 } }, m = new THREE.Mesh(tube, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: u,
        vertexShader: 'varying vec3 vL; varying float vD; void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vD = distance(w.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vL; varying float vD; uniform float uTime, uT, uLock, uHue; void main(){ float a = atan(vL.z, vL.x) / 6.28318, y = vL.y, line = pow(0.5 + 0.5 * sin(a * 6.28318 * 18.0 + sin(y * 0.12 + uTime * 6.0) * 1.2), 10.0), ring = smoothstep(0.34, 0.06, abs(abs(y) - 0.0 - (1.0 - uT) * 9.0));
          float near = exp(-y * y / 900.0) + 0.12, k = (0.012 + 0.10 * line) * near + ring * 0.30; vec3 c = mix(${tint('0.40, 0.55, 1.4', '0.85, 0.42, 1.5', '1.35, 0.95, 0.32', '1.30, 0.62, 0.45', '0.62, 0.42, 1.75', '0.45, 1.45, 0.60', '1.70, 1.20, 0.45', '0.30, 1.05, 1.95', '1.75, 0.70, 0.95')}, vec3(1.9, 0.26, 0.18), uLock); gl_FragColor = vec4(c * k * (0.35 + 0.9 * uT + uLock * 0.7) * smoothstep(0.3, 2.5, vD), 1.0); }` }));
      m.visible = false; m.renderOrder = 8; m.frustumCulled = false; s.add(m); this.marks.push({ m, u: u as never, p: new V(), t: 0, off: [0, 0], r: TRIAL.r, warn: 1, lock: 1, on: false, main: false });
    }
    for (let i = 0; i < 9; i++) {
      const g = new THREE.BufferGeometry(), q = N * BR; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(q * 6), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q * 4), 2)); const I: number[] = [];
      for (let b = 0; b < BR; b++) for (let j = 0; j < N - 1; j++) { const o = (b * N + j) * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } g.setIndex(I);
      const u = { uA: { value: 0 }, uHue: this.hue }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vU; uniform float uA, uHue; void main(){ float x = abs(vU.x), c = smoothstep(0.16, 0.05, x) * 9.0, g = pow(1.0 - x, 3.0) * 0.9; gl_FragColor = vec4((vec3(1.0, 1.0, 1.15) * c + ${tint('0.55, 0.62, 1.6', '1.05, 0.45, 1.7', '1.75, 1.05, 0.35', '2.0, 0.32, 0.22', '0.85, 0.55, 2.3', '0.60, 1.95, 0.70', '2.30, 1.55, 0.60', '0.40, 1.40, 2.60', '2.30, 0.60, 1.25')} * g) * uA * vU.y, 1.0); }` }));
      m.visible = false; m.renderOrder = 9; m.frustumCulled = false; s.add(m); this.bolts.push({ m, t: 9, u });
    }
  }
  /** Lôi long dựng từ hình của giao long; chưa có hình thì các lượt lôi long thành cột khổng lồ. */
  summon(art: DragonArt) { const l = new Loong(art, this.player, this.fx, this.sound); return { g: l.group, on: () => { this.world.scene.add(l.group); this.loong = l; } }; }
  get total() { return this.trial.strikes.length; }
  /** `i`: thiên kiếp của cảnh giới thứ i. */
  start(i: number) { this.trial = TRIALS[Math.min(i, TRIALS.length - 1)]; this.hue.value = this.trial.hue; this.on = true; this.note(this.trial.say); this.t = this.hits = this.fired = 0; this.safe = 0; this.wait = 3.4 + this.trial.strikes[0][0]; this.sound.thunder(0.5, 0.4); }
  /** Pháp thuật mượn sét của trời: đổi màu sét theo `hue`; đang độ kiếp thì giữ màu của kiếp. */
  paint(hue: number) { if (!this.on) this.hue.value = hue; }
  /** Bỏ dở: về chùa hay mở màn tập giữa chừng. */
  stop() { this.on = false; for (const k of this.marks) { k.on = false; k.m.visible = false; } this.loong?.stop(); this.eye.stop(); this.rifts.stop(); this.wheel.stop(); this.hand.stop(); this.sea.stop(); this.haunted = false; this.demon?.stop(); }
  private finish(won: boolean) { this.stop(); this.end(won); }

  private aim(k: Mark, lead: number) {
    const p = this.player, v = p.vel, h = Math.hypot(v.x, v.z), fx = h > 1 ? v.x / h : Math.sin(p.yaw), fz = h > 1 ? v.z / h : Math.cos(p.yaw), [a, b] = k.off;
    k.p.set(p.pos.x + v.x * lead - fz * a + fx * b, p.pos.y, p.pos.z + v.z * lead + fx * a + fz * b);
  }
  private call(kind: Kind, cam: THREE.Vector3) {
    if (kind === 'eye') { this.eye.call(cam); this.note('Thiên Nhãn mở. Tia nhìn đuổi theo từng bước: vòng gấp hoặc lướt ngang để thoát'); return; }
    if (kind === 'rift') { this.rifts.call(); this.note('Hư không nứt: vệt sáng đứng yên thì lướt ngang ra, đừng chạy dọc theo nó'); return; }
    if (kind === 'luan') { this.wheel.call(this.tone); this.note('Thiên Luân: bay vòng theo chiều cánh quay, hoặc lướt xuyên qua cánh'); return; }
    if (kind === 'tay') { this.hand.call(this.tone, cam); this.note('Thiên Đạo Thủ: ra khỏi dấu tay, hoặc tung Phá Vân Chưởng [E] lúc nó ấn xuống'); return; }
    if (kind === 'hai') { this.sea.call(this.tone); this.note('Lôi Hải dâng: giữ [Space] bay lên cao hơn mặt biển sét'); return; }
    if (kind === 'tamma' || kind === 'thiendao') { if (this.demon) { this.haunted = true; this.demon.call(); return; } kind = 'giant'; }
    if (kind === 'loong') { if (this.loong) { if (this.loong.state === 'off') this.note('Lôi long giáng thế: thấy vệt đỏ thì lướt sang bên, hoặc đón đầu nó mà tung Phá Vân Chưởng [E]'); this.loong.call(); return; } kind = 'giant'; }
    const chase = kind === 'chase', big = kind === 'giant'; SHAPE(kind, this.fired % 2 ? 1 : -1).forEach((off, i) => {
      const k = this.marks.find(q => !q.on); if (!k) return; k.on = true; k.main = chase ? i === 2 : !i; k.t = chase ? -i * TRIAL.gait : 0; k.off = off; k.r = big ? TRIAL.big : chase ? TRIAL.thin : TRIAL.r; k.warn = big ? TRIAL.slow : this.trial.warn; k.lock = big ? TRIAL.hold : this.trial.lock;
      k.u.uLock.value = 0; this.aim(k, 0); k.m.scale.set(k.r / TRIAL.r, 1, k.r / TRIAL.r); k.m.visible = k.t >= 0;
    });
    this.sound.charge(big ? TRIAL.slow : this.trial.warn); if (big) this.note((this.fired === this.total - 1 ? 'Đạo cuối cùng' : 'Cột sét khổng lồ') + ': lướt ra thật xa, hoặc tung Phá Vân Chưởng [E] đỡ lấy');
  }
  private get tone() { return TONE[this.trial.hue]; }
  /** Đánh tan được một đạo: lấy lại một lớp hộ thể. */
  private mend() { this.hits = Math.max(0, this.hits - 1); this.feed(); }
  private feed() {
    const p = this.player; p.qi = Math.min(100, p.qi + TRIAL.feed); p.jumps = 0;
    for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283, o = new V(Math.cos(a) * 2, Math.random() * 2, Math.sin(a) * 2); this.fx.mote(o.clone().add(p.pos), o.multiplyScalar(-1.2).add(p.vel), 0.16, 0.6, this.tone); }
  }
  /** Phá Vân Chưởng vừa đánh ra: đạo khổng lồ sắp giáng xuống đầu thì bị đánh tan. */
  parry(cam: THREE.Vector3) {
    const L = this.loong; if (this.on && L?.facing(this.player.palmDir)) { L.shatter(); while (this.trial.strikes[this.fired]?.[1] === 'loong') this.fired++; this.wait = 2.2; this.flash = 1; for (const r of [8, 15, 24]) this.fx.ring(L.head.clone(), r, L.dir, true); this.mend(); this.sound.thunder(1, 0); this.note('Một chưởng đánh tan lôi long'); return true; }
    if (this.on && this.hand.parry()) { this.fired++; this.wait = 1.2; this.flash = 1; this.mend(); this.sound.thunder(1, 0); this.note('Một chưởng đánh thủng Thiên Đạo Thủ'); return true; }
    const k = this.marks.find(q => q.on && q.main && q.r === TRIAL.big), p = this.player.pos; if (!this.on || !k || k.t < k.warn - 1 || Math.hypot(p.x - k.p.x, p.z - k.p.z) > k.r) return false;
    k.on = false; k.m.visible = false; this.fired++; this.wait = 1.2; this.bolt(p.clone().add(new V(0, 14, 0)), cam, false, p.y + 14); for (const r of [6, 11, 17]) this.fx.ring(p.clone().setY(p.y + 14), r, undefined, true); this.mend(); this.note('Một chưởng phá tan thiên lôi'); return true;
  }

  /** `drowned`: vừa rơi xuống biển, tính như trúng một đạo. */
  step(dt: number, cam: THREE.Vector3, drowned: boolean) {
    if (this.on) {
      this.t += dt; this.safe -= dt; if (drowned) this.strike();
      if (this.on && !this.marks.some(k => k.on) && !this.loong?.attacking && !this.eye.attacking && !this.rifts.on && !this.wheel.on && !this.hand.on && !this.sea.on && !this.haunted && (this.wait -= dt) <= 0) { if (this.fired >= this.total) this.finish(true); else this.call(this.trial.strikes[this.fired][1], cam); }
      let fell = false, hit = false; const pass = this.loong?.step(dt); if (pass === 'hit') hit = true; if (pass === 'past') { this.fired++; this.wait = this.fired < this.total ? this.trial.strikes[this.fired][0] : 1; if (!this.loong!.hit) this.feed(); if (this.trial.strikes[this.fired]?.[1] !== 'loong') this.loong!.stop(); }
      const gaze = this.eye.step(dt); if (gaze) { this.fired++; this.wait = this.fired < this.total ? this.trial.strikes[this.fired][0] : 1; if (gaze === 'hit') hit = true; else this.feed(); }
      const torn = this.rifts.step(dt); if (torn === 'hit') hit = true; if (torn && !this.rifts.on) { this.fired++; this.wait = this.fired < this.total ? this.trial.strikes[this.fired][0] : 1; if (this.rifts.clean) this.feed(); }
      const turn = (say: Verdict, q: { on: boolean; clean: boolean }) => { if (say === 'hit') hit = true; if (say && !q.on) { this.fired++; this.wait = this.fired < this.total ? this.trial.strikes[this.fired][0] : 1; if (q.clean) this.feed(); } };
      turn(this.wheel.step(dt), this.wheel); turn(this.hand.step(dt), this.hand); const wet = this.sea.step(dt); turn(wet, this.sea);
      if (this.haunted && !this.demon!.on) { this.haunted = false; this.fired++; this.wait = 1.2; this.feed(); }
      for (const k of this.marks) if (k.on) {
        k.t += dt; if (k.t < 0) continue; k.m.visible = true; const free = k.warn - k.lock; k.u.uT.value = clamp(k.t / k.warn, 0, 1);
        // cột bám theo người, tới sát lúc đánh thì chốt lại ở chỗ người sắp tới: cứ bay thẳng là trúng, phải đổi hướng hoặc lướt
        if (k.t <= free) this.aim(k, k.lock * 0.9 * sstep(0.3, 1, k.t / free)); else k.u.uLock.value = Math.min(1, k.u.uLock.value + dt * 12);
        k.m.position.copy(k.p); k.m.position.y = this.player.pos.y + 0.2;
        if (k.t >= k.warn) { const p = this.player.pos; k.on = false; k.m.visible = false; this.bolt(k.p, cam, !k.main && this.trial.hue > 0); hit ||= Math.hypot(p.x - k.p.x, p.z - k.p.z) < k.r; fell ||= k.main; }
      }
      if (fell) { this.fired++; this.wait = this.trial.strikes[Math.min(this.fired, this.total - 1)][0]; if (!hit) this.feed(); } if (hit) this.strike(); if (wet === 'hit') this.sea.toss();
    }
  }
  private strike() {
    if (!this.on || this.safe > 0) return; this.safe = 1.2; this.hits++; const p = this.player; p.qi = Math.max(12, p.qi - 30); p.sitting = false; if (p.mode !== 'ground') p.vel.multiplyScalar(0.45).setY(Math.min(p.vel.y, -4)); this.hurt();
    if (this.hits >= TRIAL.guard) this.finish(false);
  }
  /** Một tia sét từ mây xuống chỗ `at`, kèm nhánh, chớp, sấm và khói bụi nơi chạm đất. */
  bolt(at: THREE.Vector3, cam: THREE.Vector3, soft = false, end?: number) {
    const b = this.bolts.reduce((a, c) => (c.t > a.t ? c : a)), g = b.m.geometry, P = g.getAttribute('position') as THREE.BufferAttribute, T = g.getAttribute('uv') as THREE.BufferAttribute;
    const lean = this.on ? 0.3 : 0, h = this.world.raycast(new V(at.x, at.y + 60, at.z), new V(0, -1, 0), 400), foot = new V(at.x, end ?? Math.max(seaAt(at.x, at.z), h ? h.point.y : 0), at.z), top = new V(mix(at.x, PADS.bell.x, lean) + (Math.random() - 0.5) * 60, 428, mix(at.z, PADS.bell.z, lean) + (Math.random() - 0.5) * 60);
    const line = (n: number, a: THREE.Vector3, z: THREE.Vector3, w: number, amp: number, lit: number) => {
      const pts: THREE.Vector3[] = []; let ox = 0, oz = 0;
      for (let j = 0; j < N; j++) { const k = j / (N - 1); ox = ox * 0.72 + (Math.random() - 0.5) * amp; oz = oz * 0.72 + (Math.random() - 0.5) * amp; const e = Math.min(1, k * 8, (1 - k) * 16); pts.push(new V().lerpVectors(a, z, k).add(new V(ox * e, 0, oz * e))); }
      pts.forEach((p, j) => { const d = new V().subVectors(pts[Math.min(N - 1, j + 1)], pts[Math.max(0, j - 1)]), s = d.cross(new V().subVectors(cam, p)).normalize().multiplyScalar(w * (n ? 1 - j / N : 1)), o = (n * N + j) * 2; P.setXYZ(o, p.x + s.x, p.y + s.y, p.z + s.z); P.setXYZ(o + 1, p.x - s.x, p.y - s.y, p.z - s.z); T.setXY(o, 1, lit); T.setXY(o + 1, -1, lit); });
      return pts;
    };
    const main = line(0, top, foot, soft ? 2.2 : 2.4, 15, 1); for (let n = 1; n < BR; n++) { const a = main[4 + Math.floor(Math.random() * (N - 10))], l = 30 + Math.random() * 60; line(n, a, a.clone().add(new V((Math.random() - 0.5) * l * 1.6, -l, (Math.random() - 0.5) * l * 1.6)), 1.5, 10, 0.5); }
    P.needsUpdate = T.needsUpdate = true; b.t = 0; b.m.visible = true; const near = clamp(1 - cam.distanceTo(at) / 260, 0.15, 1); this.flash = Math.max(this.flash, soft ? 0.35 : 0.9 * near); this.sound.thunder(soft ? 0.35 : near, soft ? 0.5 : 0);
    if (!soft) { this.fx.puff(foot.clone().setY(foot.y + 0.2), 26, { v: 7, up: 5, size: 0.9, a: 0.3, life: 1, g: 8 }); this.fx.ring(foot.clone().setY(foot.y + 0.15), 7); }
  }
  /** Phần nhìn, chạy cả khi kiếp đã tan. */
  update(dt: number, cam: THREE.Vector3) {
    this.dark = mix(this.dark, this.on ? 1 : this.veil, damp(this.on ? 0.9 : this.veil ? 3.2 : 1.6, dt)); if (!this.on && !this.veil && this.dark < 0.004) this.dark = 0; this.flash = Math.max(0, this.flash - dt * (this.flash > 0.45 ? 7 : 2.2));
    if (this.on && this.dark > 0.6 && Math.random() < dt * 0.35) { const a = Math.random() * 6.28, r = 160 + Math.random() * 260; this.bolt(new V(PADS.bell.x + Math.cos(a) * r, 0, PADS.bell.z + Math.sin(a) * r), cam, true); }
    const c = (this.sky.material as THREE.ShaderMaterial).uniforms; this.sky.visible = this.dark > 0; c.uK.value = this.dark; c.uF.value = this.flash;
    for (const b of this.bolts) if (b.m.visible) { b.t += dt; const k = b.t / 0.42; b.u.uA.value = k > 1 ? 0 : (1 - k) * (0.55 + 0.45 * Math.sign(Math.sin(b.t * 95))); if (k > 1) b.m.visible = false; }
    this.loong?.update(dt); this.rifts.update(cam); this.wheel.update(dt); this.hand.update(dt); this.sea.update(dt); this.eye.update(dt, cam, (p, d) => { const h = this.world.raycast(p, d, 400); return h ? h.point.clone() : p.clone().addScaledVector(d, d.y < -0.02 ? Math.min(400, Math.max(0, p.y) / -d.y) : 400); }); this.world.gloom(this.dark, this.flash);
  }
}
