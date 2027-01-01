import * as THREE from 'three';
import { clamp, mix, rng, sstep } from '../core/noise';
import { lanes } from '../player/looks';
import { CLAV, HAIR, HEAD, HIP, TRESS, type Rest } from './frame';
import { SKIN } from './skin';

/** Khối đã đọc từ tệp: vị trí, khúc xương, sức nặng, chỉ số tam giác. */
interface Solid { p: Float32Array; b: Uint8Array; h: Uint8Array; i: Uint16Array }
const YS = 0.012, AS = 5, AN = 19;
/** Mặt ngoài của đầu, gáy và lưng áo nhìn từ trục đứng giữa đầu: ở độ cao `y`, hướng `a` (độ, 0 là thẳng ra sau, dương là bên trái) thì cách trục bao xa. */
function bark(r: Rest, zc: number, low: number, high: number, parts: Solid[]) {
  const H = Math.ceil((high - low) / YS) + 1, W = AN * 2 + 1, g = new Float32Array(H * W), put = (x: number, y: number, z: number) => { const a = Math.atan2(x, zc - z) * 57.2958, i = Math.round(a / AS) + AN, j = Math.round((y - low) / YS); if (i >= 0 && i < W && j >= 0 && j < H) g[j * W + i] = Math.max(g[j * W + i], Math.hypot(x, z - zc)); };
  for (const m of parts) {
    const own = (k: number) => { let b = 0, w = 0; for (let c = 0; c < 4; c++) if (m.h[k * 4 + c] > w) { w = m.h[k * 4 + c]; b = m.b[k * 4 + c]; } return b <= HEAD ? b : b <= CLAV + 1 ? b : -1; };
    for (let t = 0; t < m.i.length; t += 3) { const [a, b, c] = [m.i[t], m.i[t + 1], m.i[t + 2]]; if (own(a) < HIP || own(b) < HIP || own(c) < HIP) continue; const P = m.p; if (Math.min(P[a * 3 + 2], P[b * 3 + 2], P[c * 3 + 2]) > zc + 0.05 || Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) < low - 0.02 || Math.min(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) > high + 0.02) continue; const d = Math.max(Math.abs(P[a * 3 + 1] - P[b * 3 + 1]), Math.abs(P[b * 3 + 1] - P[c * 3 + 1]), Math.abs(P[a * 3] - P[c * 3]), Math.abs(P[a * 3] - P[b * 3])), n = Math.min(6, Math.ceil(d / 0.008)); for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const s = u / n, q = v / n, w = 1 - s - q; put(P[a * 3] * w + P[b * 3] * s + P[c * 3] * q, P[a * 3 + 1] * w + P[b * 3 + 1] * s + P[c * 3 + 1] * q, P[a * 3 + 2] * w + P[b * 3 + 2] * s + P[c * 3 + 2] * q); } }
  }
  // chỗ trống (vai, cổ áo hở) thì lấy của hàng ngay trên
  for (let j = H - 2; j >= 0; j--) for (let i = 0; i < W; i++) if (!g[j * W + i]) g[j * W + i] = g[(j + 1) * W + i];
  // làm êm: vết lồi lõm của cổ áo, chân tóc chỉ vài phân thì mái tóc phủ qua chứ không lượn theo
  for (let it = 0; it < 2; it++) { const o = g.slice(); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) g[j * W + i] = Math.max(o[j * W + i], o[j * W + Math.max(0, i - 1)], o[j * W + Math.min(W - 1, i + 1)], o[Math.max(0, j - 1) * W + i], o[Math.min(H - 1, j + 1) * W + i]); }
  for (let it = 0; it < 5; it++) { const o = g.slice(); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let t = 0; for (let e = -2; e <= 2; e++) t += o[clamp(j + e, 0, H - 1) * W + i]; const e = (o[j * W + Math.max(0, i - 1)] + o[j * W + Math.min(W - 1, i + 1)]) / 2; g[j * W + i] = Math.max(o[j * W + i] * 0.6 + (t / 5 * 0.7 + e * 0.3) * 0.4, t / 5 * 0.7 + e * 0.3); } }
  void r; return (y: number, a: number) => { const v = clamp((y - low) / YS, 0, H - 1.001), u = clamp(a / AS + AN, 0, W - 1.001), j = Math.floor(v), i = Math.floor(u), f = v - j, e = u - i; return mix(mix(g[j * W + i], g[j * W + i + 1], e), mix(g[(j + 1) * W + i], g[(j + 1) * W + i + 1], e), f); };
}
/** Chỗ mái tóc của một người tựa vào. */
export const nape = (r: Rest, body: Solid, head: Solid, belt: number) => bark(r, r.j[HEAD][2] + 0.03, belt, r.eyes[0][1] + 0.10, [body, head]);
/** Mái tóc dài xoã sau lưng của một người: nhiều lọn mảnh xếp ba lớp, chân tóc lẫn vào tóc trên đầu, thân tóc rủ ngoài lưng áo. `belt`: mép dưới của đai, từ đó xuống tà áo xoè dần. `fine`: 1 là nhìn gần, nhỏ hơn thì ít lọn mà to hơn. */
export function tresses(r: Rest, R: ReturnType<typeof nape>, belt: number, fine: number, seed: number) {
  const zc = r.j[HEAD][2] + 0.03, eye = r.eyes[0][1], s = r.soft, o = 72, end = s[o + (TRESS - 1) * 3 + 1], rnd = rng(11 + seed), far = fine < 1, rows = far ? 9 : 21;
  const knot = [r.tie[25], ...Array.from({ length: TRESS }, (_, i) => s[o + i * 3 + 1])], pos: number[] = [], nor: number[] = [], uv: number[] = [], tan: number[] = [], bone: number[] = [], hold: number[] = [], lock: number[] = [], idx: number[] = []; let n = 0;
  const weigh = (y: number) => { let i = 0; while (i < TRESS && y < knot[i + 1]) i++; if (i >= TRESS) { bone.push(HAIR + TRESS - 1, 0, 0, 0); hold.push(255, 0, 0, 0); return; } const f = clamp((knot[i] - y) / (knot[i] - knot[i + 1]), 0, 1), w = Math.round(sstep(0, 1, f) * 127.5 + f * 127.5); bone.push(i ? HAIR + i - 1 : HEAD, HAIR + i, 0, 0); hold.push(255 - w, w, 0, 0); };
  const layers: [number, number, number, number, number][] = far ? [[13, 0.022, 0.004, -0.02, 0], [14, 0.018, 0.012, 0.035, 2]] : [[24, 0.0175, 0.004, -0.030, 0], [44, 0.0125, 0.010, 0.012, 1], [56, 0.0080, 0.016, 0.042, 2]];
  for (const [count, half, lift, top, tier] of layers) for (let k = 0; k < count; k++) {
    const u = clamp(((k + 0.5) / count) * 2 - 1 + (rnd() - 0.5) * 1.4 / count, -1, 1), side = Math.abs(u), a0 = u * (tier === 2 ? 60 : 67), y0 = eye + top - side ** 2 * 0.045 - rnd() * 0.022, tip = mix(y0, end, (1 - 0.13 * side ** 2) * mix(tier === 1 ? 0.84 : 0.90, 1.02, rnd())), ph = rnd() * 6.283, clump = (Math.round(u * 3.2 + (rnd() - 0.5) * 0.5) / 3.2), w = half * mix(0.8, 1.2, rnd()), lane = Math.floor(rnd() * 6), flip = rnd() < 0.5, lean = (rnd() - 0.5) * 0.55, up = lift + rnd() * 0.004, bow = mix(0.003, 0.008, rnd());
    const x0 = R(y0, a0) * Math.sin(a0 / 57.2958); let z = 9, py = y0; const line: number[][] = [];
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1), y = mix(y0, tip, t ** 1.25), fall = clamp((y0 - y) / 0.5, 0, 1), goal = mix(u * 0.072, mix(u, clump, 0.55) * 0.060, fall), x = mix(x0, goal, sstep(0, 0.14, y0 - y)) + bow * Math.sin(t * 7 + ph) * sstep(0.1, 0.5, t);
      let a = 0, d = 0; for (let e = 0; e < 3; e++) { d = R(Math.max(y, belt), a) ; a = Math.asin(clamp(x / Math.max(d, 0.03), -0.985, 0.985)) * 57.2958; } d = R(Math.max(y, belt), a) + Math.max(0, belt - y) * 0.13; const at = zc - Math.sqrt(Math.max(0.0004, d * d - x * x)) - up * mix(-0.30, 1, sstep(0, 0.06, y0 - y)); z = Math.min(at, z + (py - y) * 0.22); py = y; line.push([x, y, z, at]);
    }
    for (let it = 0; it < (far ? 3 : 9); it++) for (let i = 1; i < rows - 1; i++) { const f = (line[i - 1][1] - line[i][1]) / (line[i - 1][1] - line[i + 1][1]); line[i][2] = Math.min(line[i][2], mix(line[i - 1][2], line[i + 1][2], f)); line[i][0] = mix(line[i][0], mix(line[i - 1][0], line[i + 1][0], f), 0.3); }
    for (let it = 0; it < (far ? 1 : 5); it++) for (let i = 1, w = line[0][2]; i < rows - 1; i++) { const f = (line[i - 1][1] - line[i][1]) / (line[i - 1][1] - line[i + 1][1]), v = mix(w, line[i + 1][2], f); w = line[i][2]; line[i][2] = mix(line[i][2], v, 0.8); } // bo tròn chỗ tóc rời khỏi sau đầu
    for (let i = 1; i < rows; i++) line[i][2] = mix(line[i][2], Math.min(line[i][2], line[i][3]), sstep(0.06, 0.16, y0 - line[i][1])); for (let it = 0; it < (far ? 1 : 3); it++) for (let i = 1; i < rows - 1; i++) line[i][2] = Math.min(line[i][2], mix(line[i - 1][2], line[i + 1][2], (line[i - 1][1] - line[i][1]) / (line[i - 1][1] - line[i + 1][1])));
    for (let i = 0; i < rows; i++) {
      const [x, y, z] = line[i], t = i / (rows - 1), p = line[Math.max(0, i - 1)], q = line[Math.min(rows - 1, i + 1)], tx = q[0] - p[0], ty = q[1] - p[1], tz = q[2] - p[2], tl = Math.hypot(tx, ty, tz), ang = Math.atan2(x, Math.max(0.03, zc - z)) * mix(1, 0.8, t), c = Math.cos(ang), sn = Math.sin(ang), W = w * mix(0.75, 1, sstep(0, 0.2, t)) * mix(1, 0.20, sstep(0.45, 1, t) ** 1.4);
      for (const e of [-1, 1]) { const m = ang + lean + e * 0.38; pos.push(x + c * W * e, y, z + sn * W * e); nor.push(Math.sin(m), 0.10, -Math.cos(m)); tan.push(tx / tl, ty / tl, tz / tl); const q = flip ? -e : e; uv.push((lane + 0.5 + q * 0.47) / 8, mix(0.015, 0.995, t)); lock.push(t, ph, tier / 2); weigh(y); }
      if (i) { const b = n + i * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b); }
    } n += rows * 2;
  }
  const g = new THREE.BufferGeometry(), F = (a: number[], k: number) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', F(pos, 3)); g.setAttribute('normal', F(nor, 3)); g.setAttribute('uv', F(uv, 2)); g.setAttribute('aRun', F(tan, 3)); g.setAttribute('aLock', F(lock, 3)); g.setAttribute('aBone', new THREE.Uint8BufferAttribute(bone, 4)); g.setAttribute('aHold', new THREE.Uint8BufferAttribute(hold, 4, true)); g.setIndex(idx); return g;
}
/** Giờ chạy, chung cho mọi mái tóc. */
export const BREEZE = { value: 0 };
const MOVE = 'bones(); vec3 hN = normalize(way(normal)), hP = put(position), hS = way(vec3(1.0, 0.0, 0.0)); hP += (hS * sin(uNow * 1.9 + aLock.y) + hN * (0.5 + 0.5 * sin(uNow * 1.3 + aLock.y * 2.0))) * 0.006 * aLock.x * aLock.x; cover(hP, hN, position);';
/** Chất tóc: sợi lấy từ ảnh sợi của nhân vật chính, vệt sáng chạy ngang mái tóc. */
export function silkHair(own: Record<string, { value: unknown }>, tint: readonly [number, number, number]): [THREE.MeshStandardMaterial, THREE.MeshDepthMaterial] {
  const u = { ...own, uNow: BREEZE, uHairC: { value: new THREE.Color().setRGB(...tint, THREE.SRGBColorSpace) } }, m = new THREE.MeshStandardMaterial({ map: lanes(), roughness: 0.72, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: true });
  m.onBeforeCompile = (q: any) => {
    Object.assign(q.uniforms, u); q.vertexShader = q.vertexShader.replace('void main() {', `${SKIN}\nattribute vec3 aRun, aLock; uniform float uNow; varying vec3 vRun, vLock;\nvoid main() {`).replace('#include <beginnormal_vertex>', `${MOVE} vec3 objectNormal = hN; vLock = aLock; vRun = normalMatrix * mat3(instanceMatrix) * way(aRun);`).replace('#include <begin_vertex>', 'vec3 transformed = hP;');
    q.fragmentShader = q.fragmentShader.replace('void main() {', 'uniform vec3 uHairC; varying vec3 vRun, vLock;\nvoid main() {')
      .replace('#include <map_fragment>', 'vec4 hair = texture2D(map, vMapUv); float cut = hair.a * mix(smoothstep(0.0, 0.10, vLock.x + (hair.g - 0.5) * 0.08), 1.0, step(0.10, vLock.x)); cut = clamp((cut - 0.42) / max(fwidth(cut), 0.02) + 0.5, 0.0, 1.0); if (cut < 0.06) discard; diffuseColor.rgb = uHairC * (0.45 + 1.9 * hair.r * hair.r + 0.5 * hair.r) * mix(0.55, 1.0, hair.b) * mix(0.66, 1.0, vLock.z); diffuseColor.a = cut;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec3 v = normalize(vViewPosition), L = directionalLights[0].direction, Sd = directionalLights[0].color, T = normalize(vRun - normal * dot(vRun, normal) + normal * (hair.g - 0.5) * 0.5), H = normalize(L + v), U = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz + v); float nl = dot(normal, L), lit = clamp(reflectedLight.directDiffuse.g / max(diffuseColor.g * Sd.g * RECIPROCAL_PI * max(nl, 0.05), 1e-4), 0.0, 1.0), a = dot(T, H), b = dot(T, U), k = clamp(hair.r * 1.5, 0.2, 1.2) * mix(0.5, 1.0, hair.b), pale = smoothstep(0.1, 0.4, uHairC.g); vec3 Sw = mix(Sd, vec3(dot(Sd, vec3(0.30, 0.59, 0.11))), 0.55); // khử bớt vàng của nắng như tóc nhân vật chính, không thì tóc đen hoe vàng
  reflectedLight.directDiffuse *= mix(0.45, 1.0, pale) * Sw / max(Sd, vec3(1e-3)); reflectedLight.directSpecular = k * Sw * lit * smoothstep(-0.1, 0.4, nl) * (vec3(0.027, 0.0255, 0.0240) * pow(max(1.0 - a * a, 0.0), 40.0) + vec3(0.0110, 0.0102, 0.0094) * pow(max(1.0 - a * a, 0.0), 8.0)); reflectedLight.indirectSpecular = k * reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(0.004)) * vec3(0.170, 0.190, 0.220) * (1.0 - 0.7 * pale) * pow(max(1.0 - b * b, 0.0), 7.0); }`);
  }; m.customProgramCacheKey = () => 'toc-dao-huu';
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); d.onBeforeCompile = (q: any) => { Object.assign(q.uniforms, u); q.vertexShader = q.vertexShader.replace('void main() {', `${SKIN}\nattribute vec3 aRun, aLock; uniform float uNow;\nvoid main() {`).replace('#include <begin_vertex>', `${MOVE} vec3 transformed = hP;`); }; d.customProgramCacheKey = () => 'toc-dao-huu-bong';
  return [m, d];
}
