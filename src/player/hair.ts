import * as THREE from 'three';
import type { Cap } from './gown';
import { PIXEL } from './herolight';
import { clamp, mix, sstep } from '../core/noise';

/**
 * Tóc dài: vài tấm sợi dẫn mô phỏng trên CPU (mỗi tấm: cột × nút, gốc ghim vào đầu), hàng trăm lọn tóc uốn theo tấm ngay trong vertex shader.
 * Mỗi khung chỉ tải lên một ảnh nhỏ chứa vị trí các nút, nên thêm lọn gần như không tốn thêm CPU.
 */
const V = THREE.Vector3;
const NODES = 16;
/** Đầu nhích bao nhiêu so với khối vật lý thì tóc đi theo ngay chừng ấy phần, còn lại là quán tính. */
const CARRY = 0.6;

/** Một tấm sợi dẫn. `rest`: dáng gốc trong hệ toạ độ của đầu; cột tăng theo chiều sao cho (ngang × dọc) hướng ra ngoài, nút 0 ở gốc tóc. */
export interface Sheet {
  cols: number; rows: number; rest: (c: number, r: number) => THREE.Vector3;
  /** Số nút đầu gắn cứng vào đầu; các nút sau được kéo về dáng gốc theo `hold` (1/giây). */
  pin: number; hold: (r: number) => number;
  /** Khoảng hở với cơ thể, sức cản gió, độ xoè cho phép giữa hai cột ở ngọn, độ thẳng (0..1). */
  pad: number; drag: number; spread: number; bend: number;
  /** Nằm ngoài tấm nào, cách bao nhiêu. */
  over?: { sheet: number; gap: number };
  /** Tóc sau lưng: không cho vòng ra trước vai. `fold`: hai nút cách một được gập lại tới mức nào so với dáng gốc (1 là không gập). `calm`: gió mạnh thì lực kéo về dáng gốc còn bao nhiêu phần. */
  back?: boolean; fold?: number; calm?: number;
  /** Số đoạn của mỗi lọn (mặc định 20) và cách rải đoạn dọc lọn: chỗ uốn gắt cần dày hơn. */
  segs?: number; knots?: (x: number) => number;
  /** Gốc tóc: quãng (theo t) lọn nở dần từ mảnh ra đủ rộng, và độ sáng ngay ở gốc (tối vì khuất). */
  grow?: number; dim?: number;
}
/** Một lọn: trượt từ cột u0 (gốc) về u1 (ngọn) trên tấm, cách mặt tấm `off`, mặt quay góc `ang` (0 là ra ngoài), dài `len` lần tấm. `free`: mức bay lượn riêng; `thin`: độ vót của bề dày bó tóc về ngọn. `tuft`: pha riêng của chòm; `sway`, `fan`: khi gió mạnh, ngọn chòm lượn bao nhiêu và xoè hẳn ra ngoài bao nhiêu (m). */
export interface Lock { sheet: number; u0: number; u1: number; off: number; ang: number; len: number; w: number; lane: number; shade: number; ph: number; free: number; start: number; thin: number; tuft: number; sway: number; fan: number }

/** Dải lưới dọc theo mỗi lọn; vị trí thật do `BEND` tính. position = (dọc 0..1, bên -1/1, nửa bề rộng), normal = (`thin`, `grow`, `dim`). */
function weave(locks: Lock[], sheets: Sheet[]) {
  // các lọn trên cùng một tấm gấp khúc ở cùng những độ cao, nên sai số gấp khúc giống nhau và chúng không cắt răng cưa vào nhau
  const row0: number[] = [], cols = sheets.reduce((a, s) => a + s.cols, 0), grid = sheets.map(s => Array.from({ length: (s.segs ?? 20) + 1 }, (_, j) => (s.knots ?? (x => Math.pow(x, 1.15)))(j / (s.segs ?? 20)))); sheets.reduce((a, s) => (row0.push(a), a + s.cols), 0);
  const cuts = locks.map(q => { const g = grid[q.sheet], k = q.w > 0.0016 ? g : g.flatMap((x, j) => (j ? [(x + g[j - 1]) / 2, x] : [x])); return [0, ...k.map(x => (x - q.start) / (q.len - q.start)).filter(t => t > 0.012 && t < 0.975), 1]; }), // sợi lơi chia dày gấp đôi, vì chỗ gãy trên một nét mảnh rất dễ thấy
     n = cuts.reduce((a, c) => a + c.length * 2, 0), idx: number[] = [];
  const P = new Float32Array(n * 3), uv = new Float32Array(n * 2), A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 4), D = new Float32Array(n * 3), S = new Float32Array(n * 4); let i = 0;
  locks.forEach((q, k) => {
    const s = sheets[q.sheet]; cuts[k].forEach((t, j) => {
      if (j) idx.push(i - 2, i - 1, i, i - 1, i + 1, i);
      for (const e of [-1, 1]) { P.set([t, e, q.w], i * 3); uv.set([(q.lane + 0.5 + e * 0.47) / 8, t], i * 2); A.set([q.u0, q.u1, q.off, q.ang], i * 4); B.set([q.len, q.ph, q.shade, q.free], i * 4); C.set([row0[q.sheet], s.cols - 1, s.rows - 1, q.start], i * 4); D.set([q.thin, s.grow ?? 0.12, s.dim ?? 0.5], i * 3); S.set([q.tuft, q.sway, q.fan, cols + q.sheet], i * 4); i++; }
    });
  });
  const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', P, 3], ['uv', uv, 2], ['aA', A, 4], ['aB', B, 4], ['aC', C, 4], ['aD', S, 4], ['normal', D, 3]] as [string, Float32Array, number][]) g.setAttribute(k, new THREE.BufferAttribute(a, m));
  g.setIndex(idx); return g;
}

/** Nội suy bậc ba trên tấm sợi dẫn (cả ngang lẫn dọc) ra tâm, hướng sợi và mặt ngoài của lọn. Lọn chỉ lượn ngang trên mặt tấm hoặc nhấc ra ngoài, nên không lún vào người. */
const BEND = /* glsl */ `
attribute vec4 aA, aB, aC, aD; uniform highp sampler2D uHG; uniform vec3 uHF; uniform float uPx;
vec4 cr(float x){ float y = x * x, z = y * x; return 0.5 * vec4(-x + 2.0 * y - z, 2.0 - 5.0 * y + 3.0 * z, x + 4.0 * y - 3.0 * z, z - y); }
vec4 dr(float x){ float y = x * x; return 0.5 * vec4(-1.0 + 4.0 * x - 3.0 * y, -10.0 * x + 9.0 * y, 1.0 + 8.0 * x - 9.0 * y, 3.0 * y - 2.0 * x); }
vec3 h0(int c, int r){ return texelFetch(uHG, ivec2(r, c), 0).xyz; }
vec3 h1(int c, int r, int m){ return r < 0 ? 2.0 * h0(c, 0) - h0(c, 1) : r > m ? 2.0 * h0(c, m) - h0(c, m - 1) : h0(c, r); }
void strand(out vec3 P, out vec3 N, out vec4 T, out float A, out float Q){
  float t = position.x, l0 = mix(aC.w, aB.x, t), tt = t * t, k = tt * (3.0 - 2.0 * t), free = aB.w * tt, ph = aB.y * 6.2832;
  float w1 = sin(uHF.x * (0.8 + 0.35 * fract(aB.y * 7.0)) - t * 5.0 + ph), w2 = sin(uHF.x * (1.1 + 0.4 * fract(aB.y * 13.0)) - t * 6.5 + ph * 3.0);
  // lặng gió chỉ chụm ở đoạn ngọn; gió mạnh thì các chòm tách nhau từ giữa lọn, mỗi chòm xoè cao thấp và lượn riêng
  float s1 = sin(uHF.x * 0.50 - l0 * 4.2 + aD.x * 6.2832), s2 = sin(uHF.x * 0.70 - l0 * 3.4 + aD.x * 17.0), far = pow(l0, 1.6) * uHF.y; // tính theo vị trí trên tấm, nên lọn dài lọn ngắn trong một chòm vẫn nằm sát nhau
  float U = mix(aA.x, aA.y, mix(0.50, 1.0, uHF.y) * pow(t, mix(6.0, 2.2, uHF.y))) + far * aD.y * 1.6 * s2 + free * w1 * (0.010 + 0.022 * uHF.y), u = clamp(U, 0.0, 1.0) * aC.y, v = l0 * aC.z, c = min(floor(u), aC.y - 1.0), r = min(floor(v), aC.z - 1.0);
  vec4 x = cr(u - c), y = cr(v - r), dx = dr(u - c), dy = dr(v - r); vec3 Du = vec3(0.0), Dv = vec3(0.0); P = vec3(0.0); int a0 = int(aC.x), m = int(aC.y), l = int(aC.z);
  for (int j = 0; j < 4; j++) {
    int q = int(c) + j - 1, e = clamp(q, 0, m); vec3 a = vec3(0.0), b = vec3(0.0);
    for (int i = 0; i < 4; i++) { int s = int(r) + i - 1; vec3 g = h1(a0 + e, s, l); if (q != e) g = 2.0 * g - h1(a0 + (q < 0 ? 1 : m - 1), s, l); a += g * y[i]; b += g * dy[i]; }
    P += a * x[j]; Dv += b * x[j]; Du += a * dx[j];
  }
  P += Du * (U * aC.y - u); vec3 F = normalize(Dv), M = mix(h0(int(aD.w), int(r)), h0(int(aD.w), int(r) + 1), v - r); M = normalize(M - F * dot(M, F)); // M: hướng ra ngoài chung của cả tấm ở độ cao này, trượt êm từ gốc xuống nên không bao giờ lật
  Du += cross(F, M) * 0.014 * smoothstep(2.0, 5.0, v); vec3 S = normalize(Du - F * dot(Du, F)), O = cross(S, F); float ca = cos(aA.w), sa = sin(aA.w); N = O * ca + S * sa; vec3 W = S * ca - O * sa;
  P += O * (aA.z * (1.0 - normal.x * k * k) * smoothstep(-0.12, 0.20, t) + sign(ca) * free * (0.5 + 0.5 * w2) * (0.001 + 0.007 * uHF.y));
  P += h0(int(aD.w), 15) * far * (aD.z * (1.0 + 0.2 * s1) + aD.y * (0.6 + 0.6 * s1)); // một hướng duy nhất cho cả tấm: chỗ tóc uốn gắt, lọn tách xa vẫn cong êm chứ không gấp khúc
  // lọn mảnh xoay về phía mắt để không mỏng dính. Nhỏ hơn một điểm ảnh thì: ngọn lọn khép lại luôn, còn sợi lơi giữ đủ rộng mà nhạt đi, khỏi đứt thành nét chấm
  vec3 E = cameraPosition - (modelMatrix * vec4(P, 1.0)).xyz; float el = length(E); E /= el; vec3 X = cross(F, E); float xl = length(X); W = normalize(mix(W, X * sign(dot(X, W)) / max(xl, 0.05), mix(0.8, 0.35, smoothstep(0.002, 0.005, position.z)) * smoothstep(0.25, 0.65, xl)));
  float g = smoothstep(0.0, normal.y, t), e = mix(1.0, mix(0.58, 1.0, sqrt(fract(aB.y * 53.0))), uHF.y), w = position.z * mix(0.10, 1.0, g) * max(0.0, 1.0 - 0.93 * pow(t / e, mix(4.2, 2.0, uHF.y))), // lặng gió thì mái tóc dày đều tới gần ngọn; gió mạnh thì nhiều lọn vót sớm, ngọn chòm thưa dần thành dải nhọn dài
     lo = min(0.0016, 0.62 * uPx * el / projectionMatrix[1][1]), fine = step(position.z, 0.0016);
  A = mix(1.0, smoothstep(0.25, 0.9, w / lo), fine); w = mix(w * smoothstep(0.35, 0.8, w / lo), max(w, lo), fine); P += W * position.y * w; Q = max(w / position.z, 0.02);
  P += E * 0.0035 * fract(aB.y * 31.0) * smoothstep(0.05, 0.16, t); // mỗi lọn một bậc sâu riêng dọc tia nhìn: hai lọn gần trùng mặt không cắt răng cưa vào nhau
  N = normalize(N + W * position.y * 0.30); T = vec4(F, mix(aB.z, 1.0, smoothstep(0.5, 0.9, t)) * mix(normal.z, 1.0, smoothstep(0.0, normal.y * 2.2, t)));
}
`;
/** Khoác áo choàng thì cả mái tóc dài nhích về phía mắt chừng này mét, để luôn phủ ngoài áo choàng khi nhìn từ sau lưng. */
export const LIFT = { value: 0 };
/** Cho một chất liệu uốn theo tấm sợi dẫn: dùng cho cả chất liệu chính lẫn hai loại vẽ bóng. */
export function bend<T extends THREE.Material>(m: T, U: Record<string, any>): T {
  const old = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s: any, r: any) => {
    old.call(m, s, r); Object.assign(s.uniforms, U, { uLift: LIFT });
    s.vertexShader = (s.vertexShader as string).replace('attribute vec4 hairT; attribute vec2 hairZ;', '').replace('void main() {', BEND + 'uniform float uLift;\nvoid main() {\nvec3 hP, hN; vec4 hairT; float hairA; vec2 hairZ = vec2(0.0, 1.0); strand(hP, hN, hairT, hairA, hairZ.y); hairZ.x = uLift;').replace('vHA = 1.0;', 'vHA = hairA;').replace('#include <begin_vertex>', 'vec3 transformed = hP;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = hN;');
  };
  m.customProgramCacheKey = () => key + '-uon'; return m;
}

/** Số truyền vào `pair` (dài bao nhiêu, đẩy ra, kéo lại, phần dịch của nút a) và `push` (4: bề dày đệm, 5: mức đẩy). Đi qua mảng vì tham số số thực gọi mấy vạn lần mỗi khung hình thì đẻ rác, máy phải dừng để dọn. */
const K = new Float64Array(6);
/** Giữ khoảng cách hai nút. */
function pair(p: Float32Array, a: number, b: number) {
  const L = K[0], i = a * 3, j = b * 3, x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6, g = ((l - L) / l) * (l < L ? K[1] : K[2]); if (g === 0) return;
  const A = g * K[3], C = g * (1 - K[3]); p[i] += x * A; p[i + 1] += y * A; p[i + 2] += z * A; p[j] -= x * C; p[j + 1] -= y * C; p[j + 2] -= z * C;
}

export class Mane {
  mesh: THREE.Mesh; /** Số liệu tấm sợi dẫn cho shader, để vẽ lại mái tóc bằng chất liệu khác. */ uniforms: Record<string, { value: any }>; private p: Float32Array; private o: Float32Array; private w: Float32Array; private rest: THREE.Vector3[] = []; private len: Float32Array; private side: Float32Array; private diag: Float32Array; private far: Float32Array; private room: Float32Array; private row0: number[] = [];
  private tex: THREE.DataTexture; private flow = new V(); private sway = 0.7; private fresh = true; private v = new V(); private wind = new V(); private e = new THREE.Matrix4(); private h = new THREE.Matrix4(); private at = new V(); private kick = new V(); private one: Cap[] = []; private hem = 0.1;

  /** `skull`: từ điểm `at` trong hệ của đầu nhìn theo một phương, mặt ngoài của đầu (da và tóc chải) cách bao xa. */
  constructor(private bone: THREE.Object3D, private spine: THREE.Object3D, private sheets: Sheet[], locks: Lock[], private body: Cap[], private arms: Cap[], private skull: { at: THREE.Vector3; r: (x: number, y: number, z: number) => number }, mat: THREE.MeshLambertMaterial) {
    let n = 0; for (const s of sheets) { this.row0.push(n); n += s.cols; }
    this.p = new Float32Array(n * NODES * 3); this.o = new Float32Array(n * NODES * 3); this.w = new Float32Array(n * NODES * 3); this.len = new Float32Array(n * NODES); this.side = new Float32Array(n * NODES); this.diag = new Float32Array(n * NODES); this.far = new Float32Array(n * NODES); this.room = new Float32Array(n * NODES);
    sheets.forEach((s, k) => {
      for (let c = 0; c < s.cols; c++) for (let r = 0; r < NODES; r++) {
        const i = (this.row0[k] + c) * NODES + r, q = this.rest; q[i] = s.rest(c, Math.min(r, s.rows - 1)); if (r >= s.rows) continue;
        if (r) { this.len[i] = q[i].distanceTo(q[i - 1]); if (r >= s.pin) this.far[i] = (r > s.pin ? this.far[i - 1] : 0) + this.len[i]; } if (c) this.side[i] = q[i].distanceTo(q[i - NODES]); if (r > 1) this.diag[i] = q[i].distanceTo(q[i - 2]);
        const d = q[i].clone().sub(skull.at); this.room[i] = Math.min(s.pad, d.length() - skull.r(d.x, d.y, d.z)); // dáng gốc luôn được coi là không chạm
      }
    });
    const t = this.tex = new THREE.DataTexture(new Float32Array(NODES * (n + sheets.length) * 4), NODES, n + sheets.length, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false;
    const U = { uHG: { value: t }, uHF: { value: this.flow }, uPx: PIXEL }, m = this.mesh = new THREE.Mesh(weave(locks, sheets), bend(mat, U)), cut = { side: THREE.DoubleSide }; // bóng không cần từng sợi: dải lưới đã vót theo lọn
    this.uniforms = U; mat.userData.shade = bend(new THREE.MeshBasicMaterial({ ...cut, colorWrite: false, fog: false }), U); m.customDepthMaterial = bend(new THREE.MeshDepthMaterial(cut), U);
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'tóc dài';
  }
  reset() { this.fresh = true; this.kick.set(0, 0, 0); }
  /** Khung này không tính tóc: cả mái đi theo đầu. */
  ride(origin: THREE.Vector3) { const B = this.bone.matrixWorld.elements; if (!this.fresh) this.mesh.position.set(B[12] - this.at.x, B[13] - this.at.y, B[14] - this.at.z); else this.mesh.position.copy(origin); }
  /** Khối vật lý đổi tốc tức thì (chạm đất, bật nhảy, đạp vách) còn thân thì đi tiếp bằng đà cũ `x, y, z` rồi mới theo kịp: tóc cũng giữ đà ấy. Nhờ vậy đáp xuống thì tóc đổ theo người, bật lên thì tóc trễ lại phía dưới, chứ không bị bỏ lơ lửng trên đầu. */
  jolt(x: number, y: number, z: number) { this.kick.x += x * (1 - CARRY); this.kick.y += y * (1 - CARRY); this.kick.z += z * (1 - CARRY); }

  /** `part`: phần đường đầu đi trong bước này trên quãng còn lại tới dáng của khung hình (1/2 rồi 1 khi chia hai bước). */
  step(dt: number, origin: THREE.Vector3, air: THREE.Vector3, floor: number, part = 1) {
    const { p, o, w, v, rest, wind } = this, B = this.bone.matrixWorld.elements, S = this.spine.matrixWorld.elements, inv = this.e.copy(this.spine.matrixWorld).invert().elements, H = this.h.copy(this.bone.matrixWorld).invert().elements;
    const home = (i: number) => { const { x, y, z } = rest[i]; return v.set(B[0] * x + B[4] * y + B[8] * z + B[12] - origin.x, B[1] * x + B[5] * y + B[9] * z + B[13] - origin.y, B[2] * x + B[6] * y + B[10] * z + B[14] - origin.z); };
    if (this.fresh) { for (let i = 0; i < rest.length; i++) { home(i); p[i * 3] = o[i * 3] = v.x; p[i * 3 + 1] = o[i * 3 + 1] = v.y; p[i * 3 + 2] = o[i * 3 + 2] = v.z; } this.fresh = false; this.at.set(B[12], B[13], B[14]).sub(origin); part = 1; }
    // đầu nhún theo bước chạy thì cả mái tóc nhún theo quá nửa, phần còn lại mới là quán tính: tóc không quất như roi
    { const { at } = this, x = (B[12] - origin.x - at.x) * part, y = (B[13] - origin.y - at.y) * part, z = (B[14] - origin.z - at.z) * part, k = CARRY; at.x += x; at.y += y; at.z += z; for (let i = 0; i < p.length; i += 3) { p[i] += x * k; p[i + 1] += y * k; p[i + 2] += z * k; o[i] += x * k; o[i + 1] += y * k; o[i + 2] += z * k; } }
    // gió lặng thì tóc buông thẳng như bản vẽ; gió từ sau lưng chỉ ép tóc vào lưng chứ không lùa ra trước mặt
    const fly = sstep(1.0, 3.6, air.length()); wind.copy(air).multiplyScalar(mix(0.14, 1, fly)); const f = wind.x * S[8] + wind.y * S[9] + wind.z * S[10]; if (f > 0) { wind.x -= S[8] * f * 0.85; wind.y -= S[9] * f * 0.85; wind.z -= S[10] * f * 0.85; }
    // rơi nhanh thì gió hất ngược từ dưới lên, nhưng vai và đầu chắn bớt: tóc chếch ra sau rồi lượn dần sang bên này bên kia như dải lụa, không dựng đứng trên đầu
    this.sway += dt; if (wind.y > 0) {
      const m = wind.length(), k = sstep(0, 0.5, (wind.x * S[4] + wind.y * S[5] + wind.z * S[6]) / (m + 1e-3)), t = this.sway * 1.05, l = 1 / Math.max(0.3, Math.hypot(S[8], S[10])), b = wind.y * k * 0.55 * l, g = wind.y * k * 0.85 * Math.tanh(1.8 * Math.sin(t + 0.6 * Math.sin(t * 0.41))) * l;
      const x = wind.x - S[8] * b - S[10] * g, z = wind.z - S[10] * b + S[8] * g, h = Math.hypot(x, z) + 1e-4, a = Math.atan2(wind.y, h), e = mix(a, 0.42 * Math.tanh(a / 0.42), k), c = (Math.cos(e) * m) / h; wind.set(x * c, Math.sin(e) * m, z * c);
    }
    const sp = wind.length(), nx = wind.x / (sp + 1e-3), ny = wind.y / (sp + 1e-3), nz = wind.z / (sp + 1e-3), sn = S[4] * nx + S[5] * ny + S[6] * nz, ux = S[4] - nx * sn, uy = S[5] - ny * sn, uz = S[6] - nz * sn;
    this.flow.x += dt * (2.2 + sp * 1.0); this.flow.y = clamp(sp / 8, 0, 1); const T = this.flow.x;
    const { x: kx, y: ky, z: kz } = this.kick; this.kick.set(0, 0, 0); const erect = sstep(0.2, 0.7, B[5]); // lộn vai xong đầu bật lên, đà quất tóc dựng ngược: đầu đã thẳng thì ghìm lại, tóc đổ về sau
    this.hem = mix(0.10, 0.02, fly);
    this.sheets.forEach((q, k) => {
      const a0 = this.row0[k], { cols, rows, pin } = q, d = q.drag;
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { // vận tốc của từng nút; nút ghim đi theo đầu
        const n = (a0 + c) * NODES + r, i = n * 3; if (r < pin) { home(n); const x = (v.x - p[i]) * part, y = (v.y - p[i + 1]) * part, z = (v.z - p[i + 2]) * part; w[i] = x / dt; w[i + 1] = y / dt; w[i + 2] = z / dt; o[i] = p[i] += x; o[i + 1] = p[i + 1] += y; o[i + 2] = p[i + 2] += z; } else { w[i] = (p[i] - o[i]) / dt + kx; w[i + 1] = (p[i + 1] - o[i + 1]) / dt + ky; w[i + 2] = (p[i + 2] - o[i + 2]) / dt + kz; }
      }
      for (let c = 0; c < cols; c++) for (let r = pin; r < rows; r++) {
        // tóc kéo tóc: mỗi nút ngả theo vận tốc các nút quanh nó, nên cả khối trôi cùng nhau chứ không vò lại
        const n = (a0 + c) * NODES + r, i = n * 3, u = i - 3, e = r < rows - 1 ? i + 3 : i, l = c ? i - NODES * 3 : i, g = c < cols - 1 ? i + NODES * 3 : i, m = 0.30, vx = w[i] + ((w[u] + w[e] + w[l] + w[g]) / 4 - w[i]) * m, vy = w[i + 1] + ((w[u + 1] + w[e + 1] + w[l + 1] + w[g + 1]) / 4 - w[i + 1]) * m, vz = w[i + 2] + ((w[u + 2] + w[e + 2] + w[l + 2] + w[g + 2]) / 4 - w[i + 2]) * m;
        // sóng chạy từ gốc ra ngọn, vuông góc với gió, biên độ lớn dần về ngọn
        const s = r / rows, ph = c * 0.28 + k * 2.1, A = (0.05 + sp * 1.15) * s, w1 = Math.sin(T - r * 0.52 + ph) * A * 1.5, w2 = Math.sin(T * 0.77 - r * 0.44 + ph * 0.6 + 1.7) * A * 1.8;
        const high = erect * sstep(0.45, 0.85, (p[i + 1] - p[((a0 + c) * NODES + pin - 1) * 3 + 1]) / this.far[n]);
        const ax = (wind.x - vx) * d + S[0] * w1 + ux * w2, ay = (wind.y - vy) * d - 9.8 + S[1] * w1 + uy * w2 - high * Math.max(0, vy) * 45, az = (wind.z - vz) * d + S[2] * w1 + uz * w2;
        o[i] = p[i]; o[i + 1] = p[i + 1]; o[i + 2] = p[i + 2]; p[i] += (vx + ax * dt) * dt; p[i + 1] += (vy + ay * dt) * dt; p[i + 2] += (vz + az * dt) * dt;
        if (high > 0) { const m = high * this.far[n] * (1 - Math.exp(-13 * dt)); p[i + 1] -= m; o[i + 1] -= m * 0.7; }
        const h = q.hold(r) * mix(1, q.calm ?? 0.16, fly); if (h > 0) { home(n); const m = 1 - Math.exp(-h * dt); p[i] += (v.x - p[i]) * m; p[i + 1] += (v.y - p[i + 1]) * m; p[i + 2] += (v.z - p[i + 2]) * m; }
      }
      const fold = q.fold ?? 0.98, len = this.len, diag = this.diag, wide = this.side;
      for (let it = 0; it < 7; it++) {
        for (let c = 0; c < cols; c++) for (let r = pin; r < rows; r++) {
          const n = (a0 + c) * NODES + r; K[0] = len[n]; K[1] = K[2] = 1; K[3] = r === pin ? 0 : 0.38; pair(p, n - 1, n); if (r > 1) { K[0] = diag[n]; K[1] = q.bend; K[2] = 0; K[3] = r < pin + 2 ? 0 : 0.4; pair(p, n - 2, n); K[0] = diag[n] * fold; K[1] = 0.7; pair(p, n - 2, n); } // cong mềm thì được, gập gắt thì không
          if (c) { const L = wide[n], s = (r - pin) / (rows - pin); K[0] = L * mix(1, q.spread, s); K[1] = 0; K[2] = K[3] = 0.5; pair(p, n - NODES, n); K[0] = L * mix(0.92, 0.55, s); K[1] = 0.35; K[2] = 0; pair(p, n - NODES, n); }
        }
        if (it % 2 === 0) for (let c = 0; c < cols; c++) {
          const root = ((a0 + c) * NODES + pin - 1) * 3;
          for (let r = pin; r < rows; r++) {
            const n = (a0 + c) * NODES + r, i = n * 3, x = p[i] - p[root], y = p[i + 1] - p[root + 1], z = p[i + 2] - p[root + 2], l = Math.sqrt(x * x + y * y + z * z), m = this.far[n]; if (l > m) { const s = m / l; p[i] = p[root] + x * s; p[i + 1] = p[root + 1] + y * s; p[i + 2] = p[root + 2] + z * s; }
            if (q.back) { // trong hệ của lưng: từ vai trở xuống, tóc phải ở sau mặt phẳng vai
              const X = p[i] + origin.x, Y = p[i + 1] + origin.y, Z = p[i + 2] + origin.z, ly = inv[1] * X + inv[5] * Y + inv[9] * Z + inv[13], lz = inv[2] * X + inv[6] * Y + inv[10] * Z + inv[14] - mix(-0.075, 0.02, sstep(0.36, 0.56, ly));
              if (lz > 0 && ly < 0.62) { const m = Math.min(0.02, lz); p[i] -= S[8] * m; p[i + 1] -= S[9] * m; p[i + 2] -= S[10] * m; o[i] -= S[8] * m * 0.8; o[i + 1] -= S[9] * m * 0.8; o[i + 2] -= S[10] * m * 0.8; }
            }
            this.clear(i, this.room[n], origin, B, H); K[4] = q.pad; K[5] = 1; this.push(i, it === 6, this.body); if (q.back) this.drape(i, origin, S, it === 6); else this.push(i, it === 6, this.arms); if (p[i + 1] < floor) p[i + 1] = floor;
          }
        }
        if (q.over && it > 2 && fly < 0.9) this.above(a0, q, this.row0[q.over.sheet], this.sheets[q.over.sheet], q.over.gap, 0.6 * (1 - fly)); // bay thì hai luồng tóc hoà vào nhau, khỏi tách
      }
    });
  }
  /** Đẩy một nút ra khỏi mặt ngoài của đầu, theo phương từ tâm đầu ra. */
  private clear(i: number, room: number, at: THREE.Vector3, B: ArrayLike<number>, H: ArrayLike<number>) {
    const { p, o, skull } = this, X = p[i] + at.x, Y = p[i + 1] + at.y, Z = p[i + 2] + at.z, x = H[0] * X + H[4] * Y + H[8] * Z + H[12] - skull.at.x, y = H[1] * X + H[5] * Y + H[9] * Z + H[13] - skull.at.y, z = H[2] * X + H[6] * Y + H[10] * Z + H[14] - skull.at.z, l = Math.sqrt(x * x + y * y + z * z);
    if (l > 0.2 || l < 1e-4) return; const g = skull.r(x, y, z) + room - l; if (g <= 0) return;
    const s = Math.min(0.025, g) / l, a = (B[0] * x + B[4] * y + B[8] * z) * s, b = (B[1] * x + B[5] * y + B[9] * z) * s, c = (B[2] * x + B[6] * y + B[10] * z) * s; p[i] += a; p[i + 1] += b; p[i + 2] += c; o[i] += a * 0.9; o[i + 1] += b * 0.9; o[i + 2] += c * 0.9;
  }
  /** Đẩy một nút ra khỏi cơ thể; bỏ phần vận tốc do va chạm sinh ra và ma sát bớt ở lượt cuối để tóc nằm yên. */
  private push(i: number, last: boolean, caps: Cap[]) {
    const { p, o } = this, pad = K[4], k = K[5];
    for (let e = 0; e < caps.length; e++) { const { a, b, ra, rb } = caps[e];
      const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, wx = p[i] - a.x, wy = p[i + 1] - a.y, wz = p[i + 2] - a.z, t = clamp((wx * ux + wy * uy + wz * uz) / (ux * ux + uy * uy + uz * uz + 1e-9), 0, 1);
      const x = wx - ux * t, y = wy - uy * t, z = wz - uz * t, l2 = x * x + y * y + z * z, R = ra + (rb - ra) * t + pad; if (l2 >= R * R || l2 < 1e-9) continue;
      const l = Math.sqrt(l2), s = (Math.min(0.025, R - l) / l) * k; p[i] += x * s; p[i + 1] += y * s; p[i + 2] += z * s; o[i] += x * s * 0.9; o[i + 1] += y * s * 0.9; o[i + 2] += z * s * 0.9;
      if (last) for (let k = 0; k < 3; k++) o[i + k] += (p[i + k] - o[i + k]) * 0.12;
    }
  }
  /**
   * Tóc sau lưng với cánh tay. Tay ở bên người: đẩy ra như mọi khối khác. Tay chắp sau lưng: tóc phủ ra ngoài cánh tay chứ không kẹt giữa tay và lưng,
   * xét trên mặt phẳng song song với lưng rồi đẩy thẳng ra sau; quanh cánh tay một khoảng `hem` tóc thoải dần về lưng như vải vắt qua sào, nên không có chỗ nào nhảy bậc.
   */
  private drape(i: number, at: THREE.Vector3, S: ArrayLike<number>, last: boolean) {
    const { p, o, one, hem } = this, pad = K[4], bx = -S[8], by = -S[9], bz = -S[10], c = (S[12] - at.x) * bx + (S[13] - at.y) * by + (S[14] - at.z) * bz, h = p[i] * bx + p[i + 1] * by + p[i + 2] * bz - c;
    for (const q of this.arms) {
      const { a, b, ra, rb } = q, da = a.x * bx + a.y * by + a.z * bz - c, db = b.x * bx + b.y * by + b.z * bz - c; one[0] = q; if (Math.max(da, db) < 0.05) { K[5] = 1; this.push(i, last, one); continue; }
      const D = db - da, H = h - da, ux = b.x - a.x - bx * D, uy = b.y - a.y - by * D, uz = b.z - a.z - bz * D, wx = p[i] - a.x - bx * H, wy = p[i + 1] - a.y - by * H, wz = p[i + 2] - a.z - bz * H, t = clamp((wx * ux + wy * uy + wz * uz) / (ux * ux + uy * uy + uz * uz + 1e-9), 0, 1);
      const x = wx - ux * t, y = wy - uy * t, z = wz - uz * t, R = ra + (rb - ra) * t + pad, l = Math.sqrt(x * x + y * y + z * z), d = da + D * t, k = sstep(0.05, 0.10, d); if (k < 1) { K[5] = 1 - k; this.push(i, last, one); } if (k === 0 || l > R + hem) continue;
      const m = (l < R ? d + Math.sqrt(R * R - l * l) : d * (1 - sstep(0, hem, l - R))) - h; if (m <= 0) continue; const s = Math.min(0.02, m) * k; p[i] += bx * s; p[i + 1] += by * s; p[i + 2] += bz * s; o[i] += bx * s * 0.9; o[i + 1] += by * s * 0.9; o[i + 2] += bz * s * 0.9;
    }
  }
  /** Tấm ngoài (đuôi ngựa) luôn nằm ngoài tấm trong một khoảng, tính theo pháp tuyến tấm trong tại nút gần nhất. */
  private above(a0: number, q: Sheet, b0: number, w: Sheet, gap: number, k: number) {
    const { p, o } = this, ce = w.cols - 1, re = w.rows - 1;
    for (let c = 0; c < q.cols; c++) for (let r = q.pin; r < q.rows; r++) {
      const i = ((a0 + c) * NODES + r) * 3; let best = 1e9, bc = 0, br = 0;
      for (let C = 0; C < w.cols; C++) for (let R = 1; R < w.rows; R++) { const j = ((b0 + C) * NODES + R) * 3, x = p[i] - p[j], y = p[i + 1] - p[j + 1], z = p[i + 2] - p[j + 2], d = x * x + y * y + z * z; if (d < best) { best = d; bc = C; br = R; } }
      const j = ((b0 + bc) * NODES + br) * 3, l = bc > 0 ? j - NODES * 3 : j, m = bc < ce ? j + NODES * 3 : j, u = br > 0 ? j - 3 : j, d = br < re ? j + 3 : j, ax = p[m] - p[l], ay = p[m + 1] - p[l + 1], az = p[m + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const L = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= L; ny /= L; nz /= L;
      const h = (p[i] - p[j]) * nx + (p[i + 1] - p[j + 1]) * ny + (p[i + 2] - p[j + 2]) * nz; if (h > gap || h < -0.12 || best - h * h > 0.0064) continue;
      const s = Math.min(0.02, gap - h) * k; p[i] += nx * s; p[i + 1] += ny * s; p[i + 2] += nz * s; o[i] += nx * s * 0.9; o[i + 1] += ny * s * 0.9; o[i + 2] += nz * s * 0.9;
    }
  }
  /** Tải vị trí các nút lên card đồ hoạ; mỗi tấm thêm một hàng: hướng ra ngoài chung, lấy ở gốc rồi trượt dọc theo dòng tóc; ô cuối hàng là hướng trung bình của cả tấm. */
  sync(at: THREE.Vector3) {
    const { p, tex, rest, v, row0 } = this, D = tex.image.data as unknown as Float32Array, B = this.bone.matrixWorld.elements, n = rest.length / NODES, a = new V(), b = new V();
    this.sheets.forEach((q, k) => {
      for (let c = 0; c < q.cols; c++) for (let r = 0; r < q.rows; r++) { const m = (row0[k] + c) * NODES + r, i = m * 3, j = m * 4; D[j] = p[i]; D[j + 1] = p[i + 1]; D[j + 2] = p[i + 2]; }
      const c = (row0[k] + (q.cols >> 1)) * NODES, g = q.pin - 1; a.subVectors(rest[c + NODES + g], rest[c - NODES + g]); b.subVectors(rest[c + g], rest[c + g - 1]); a.cross(b); v.set(B[0] * a.x + B[4] * a.y + B[8] * a.z, B[1] * a.x + B[5] * a.y + B[9] * a.z, B[2] * a.x + B[6] * a.y + B[10] * a.z).normalize();
      const m = ((n + k) * NODES + NODES - 1) * 4; D[m] = D[m + 1] = D[m + 2] = 0;
      for (let r = 0; r < q.rows; r++) { const u = Math.max(r - 1, 0) + c, d = Math.min(r + 1, q.rows - 1) + c; b.set(0, 0, 0); if (r >= g) for (const e of [-NODES, 0, NODES]) b.add(a.set(p[(d + e) * 3] - p[(u + e) * 3], p[(d + e) * 3 + 1] - p[(u + e) * 3 + 1], p[(d + e) * 3 + 2] - p[(u + e) * 3 + 2])); b.normalize(); v.addScaledVector(b, -v.dot(b)).normalize(); const j = ((n + k) * NODES + r) * 4; D[j] = v.x; D[j + 1] = v.y; D[j + 2] = v.z; D[m] += v.x * r; D[m + 1] += v.y * r; D[m + 2] += v.z * r; }
      const l = Math.hypot(D[m], D[m + 1], D[m + 2]) || 1; D[m] /= l; D[m + 1] /= l; D[m + 2] /= l;
    });
    tex.needsUpdate = true; this.mesh.position.copy(at);
  }
}
