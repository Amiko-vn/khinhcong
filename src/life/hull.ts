import * as THREE from 'three';
import { BONES, CHEST, CLAV, HAIR, HAND, HIP, SLEEVE, UPPER, type Rest } from './frame';
import { clamp } from '../core/noise';

/**
 * Chu vi thân và váy lúc này, đo thành từng vòng ngang quanh hông. Ống tay áo rộng chỉ được tính bằng mươi điểm vải nên bề dày của nó lún vào hông, đai và váy lúc vung tay;
 * card đồ hoạ đọc chu vi này rồi ép phần lún ra nằm sát ngoài thân, như vải bị cánh tay đè lên người.
 */
export const RING = { n: 12, a: 16, y0: 0.40, dy: 0.08 };
/** Chỗ của chu vi trong hàng xương, tính bằng điểm ảnh: một điểm đầu mục, tâm các vòng, rồi bán kính (mỗi điểm bốn vòng liền nhau). */
export const HULL = BONES * 3 + 3, HULL_MID = HULL + 1, HULL_RIM = HULL_MID + RING.n / 2, HULL_END = HULL_RIM + (RING.a * RING.n) / 4;
const TAU = Math.PI * 2, { n: N, a: A, y0: Y0, dy: DY } = RING;

/** Bán kính thân ở dáng gốc theo từng vòng, từng hướng (0 là trước mặt, tăng dần sang trái), quanh trục đứng qua `(0, zc)`. */
export function girth(m: { p: Float32Array; b: Uint8Array; h: Uint8Array }, zc: number, from: number): Float32Array {
  const R = new Float32Array(N * A); for (let i = 0, n = m.p.length / 3; i < n; i++) {
    let w = 0; for (let c = 0; c < 4; c++) if (m.b[i * 4 + c] < CLAV) w += m.h[i * 4 + c]; const y = m.p[i * 3 + 1]; if (w < 235 || y < from - 0.01 || y > Y0 + DY * N) continue;
    const x = m.p[i * 3], z = m.p[i * 3 + 2] - zc, r = Math.hypot(x, z), a = (((Math.atan2(x, z) / TAU) * A) % A + A) % A, a0 = Math.round(a) % A; if (Math.abs(a - Math.round(a)) > 0.42 || r > 0.24) continue; const f = (y - Y0) / DY; for (let j = Math.max(0, Math.ceil(f - 1)); j <= Math.min(N - 1, f + 1); j++) { const o = j * A + a0; if (r > R[o]) R[o] = r; }
  }
  for (let j = 0; j < N; j++) for (let a = 0; a < A; a++) if (!R[j * A + a]) { let s = 0, k = 0; for (let d = 1; d < 4; d++) for (const e of [-d, d]) { const r = R[j * A + ((a + e + A) % A)]; if (r > 0) { s += r / d; k += 1 / d; } } if (k > 0) R[j * A + a] = s / k; }
  return R;
}

const V = THREE.Vector3, Q = new THREE.Quaternion(), P = new V(), O = new V(), rim = new Float64Array(A), last = new Float64Array(A);
/** Ghi chu vi vào hàng xương. `skirt`: các điểm vải quây quanh hông (x, y, z theo hệ của hông), từng hàng từ đai xuống gấu, mỗi hàng đi hết một vòng. */
export function write(row: Float32Array, rest: Rest, q: THREE.Quaternion[], j: THREE.Vector3[], body: Float32Array, zc: number, edge: number, skirt: (r: number, out: Float64Array) => number, rows: number) {
  const h = rest.j[HIP], c = rest.j[CHEST], inv = Q.copy(q[HIP]).invert(), o0 = HULL * 4, mid = HULL_MID * 4, rad = HULL_RIM * 4; row.fill(0, o0, HULL_END * 4);
  P.set(0, 0, 1).applyQuaternion(q[CHEST]).applyQuaternion(inv); const turn = (Math.atan2(P.x, P.z) / TAU) * A; row[o0] = 1; row[o0 + 1] = rest.j[UPPER][1] - 0.115;
  for (let k = 0; k < N; k++) {
    const y = Y0 + DY * k; if (y < edge - 0.03) continue; const w = clamp((y - h[1]) / Math.max(0.05, c[1] - h[1]), 0, 1); O.set(-c[0], y - c[1], zc - c[2]).applyQuaternion(q[CHEST]).add(j[CHEST]).sub(j[HIP]).applyQuaternion(inv); row[mid + k * 2] = (O.x + h[0]) * w; row[mid + k * 2 + 1] = zc + (O.z + h[2] - zc) * w;
    for (let a = 0; a < A; a++) { let t = a - turn * w; t -= Math.floor(t / A) * A; const i = Math.min(A - 1, Math.floor(t)), f = t - i; row[rad + (a + (k >> 2) * A) * 4 + (k & 3)] = body[k * A + i] * (1 - f) + body[k * A + ((i + 1) % A)] * f; }
  }
  let y1 = 1e9, x1 = 0, z1 = 0; for (let r = 0; r < rows; r++) {
    const n = skirt(r, LOOP); let mx = 0, my = 0, mz = 0; for (let i = 0; i < n * 3; i += 3) { mx += LOOP[i]; my += LOOP[i + 1]; mz += LOOP[i + 2]; } mx = mx / n + h[0]; my = my / n + h[1]; mz = mz / n + h[2]; if (my > y1 - 0.004) continue; /* váy trải trên đất: các hàng dưới chồng lên nhau, khỏi tính */
    rim.fill(0); let xa = LOOP[(n - 1) * 3] + h[0] - mx, za = LOOP[(n - 1) * 3 + 2] + h[2] - mz, ta = (Math.atan2(xa, za) / TAU) * A, ra = Math.hypot(xa, za);
    for (let i = 0; i < n; i++) { const xb = LOOP[i * 3] + h[0] - mx, zb = LOOP[i * 3 + 2] + h[2] - mz, rb = Math.hypot(xb, zb), t0 = (Math.atan2(xb, zb) / TAU) * A; let d = t0 - ta; d -= Math.round(d / A) * A; const lo = Math.min(0, d), hi = Math.max(0, d); for (let a = Math.ceil(ta + lo); a <= ta + hi; a++) { const f = Math.abs(d) < 1e-6 ? 0 : (a - ta) / d, l = Math.hypot(xa + (xb - xa) * f, za + (zb - za) * f), g = ((a % A) + A) % A; if (l > rim[g]) rim[g] = l; } xa = xb; za = zb; ta = t0; ra = rb; } void ra;
    for (let a = 0; a < A; a++) if (!rim[a]) rim[a] = Math.max(rim[(a + 1) % A], rim[(a + A - 1) % A]);
    if (y1 < 1e8) for (let k = Math.min(N - 1, Math.floor((y1 - Y0) / DY)); k >= 0; k--) { const y = Y0 + DY * k; if (y <= my && !(r === rows - 1 && y > my - DY)) break; const f = clamp((y1 - y) / (y1 - my), 0, 1), over = y >= edge - 0.03; if (!over) { row[mid + k * 2] = x1 + (mx - x1) * f; row[mid + k * 2 + 1] = z1 + (mz - z1) * f; } for (let a = 0; a < A; a++) { const e = rad + (a + (k >> 2) * A) * 4 + (k & 3), v = last[a] + (rim[a] - last[a]) * f; if (!over || v > row[e]) row[e] = v; } }
    y1 = my; x1 = mx; z1 = mz; last.set(rim);
  }
}
const LOOP = new Float64Array(64 * 3);

/** Tâm đẩy lệch khỏi trục người về phía tay bên kia chừng này mét: vải lún sâu vẫn được đẩy về phía cánh tay của nó, không lọt sang bên kia. */
const SHIFT = 0.07;
/** Bề dày ống tay áo quanh mỗi điểm vải, đo trên khối đã may: điểm vải phải cách thân chừng ấy thì cả ống tay mới nằm ngoài. */
export function girdle(m: { p: Float32Array; b: Uint8Array; h: Uint8Array }, soft: ArrayLike<number>): Float32Array {
  const n = HAIR - SLEEVE, L: number[][] = Array.from({ length: n }, () => []), out = new Float32Array(n); for (let i = 0; i < m.p.length / 3; i++) for (let c = 0; c < 4; c++) { const b = m.b[i * 4 + c] - SLEEVE; if (b >= 0 && b < n && m.h[i * 4 + c] > 90) L[b].push(Math.abs(m.p[i * 3 + 2] - soft[b * 3 + 2])); }
  for (let b = 0; b < n; b++) { const l = L[b].sort((a, b) => a - b); out[b] = l.length ? clamp(l[Math.floor(l.length * 0.85)], 0.02, 0.10) : 0.03; } return out;
}
/** Chu vi đã ghi trong hàng xương, hỏi được từ phía máy: đẩy điểm vải ra khỏi thân và váy. */
export class Hull {
  private m = new THREE.Matrix4(); private o = new V(); private row: Float32Array | null = null; private top = 0;
  /** Theo hông lúc này. */
  set(row: Float32Array, rest: Rest, q: THREE.Quaternion[], j: THREE.Vector3[]) { this.row = row; this.top = rest.j[UPPER][1] - 0.115; this.o.set(...rest.j[HIP]); this.m.compose(j[HIP], q[HIP], ONE); }
  private rim(k: number, a: number) { return this.row![(HULL_RIM + a + (k >> 2) * A) * 4 + (k & 3)]; }
  /** Đẩy điểm `(p[o], p[o+1], p[o+2])` ra, cách thân ít nhất `gap`; `side`: 1 tay trái, -1 tay phải. Phần đẩy cộng vào `out`. */
  push(p: Float64Array, o: number, gap: number, side: number, out: Float64Array) {
    const e = this.m.elements, R = this.row!, dx = p[o] - e[12], dy = p[o + 1] - e[13], dz = p[o + 2] - e[14], x = e[0] * dx + e[1] * dy + e[2] * dz + this.o.x, y = e[4] * dx + e[5] * dy + e[6] * dz + this.o.y, z = e[8] * dx + e[9] * dy + e[10] * dz + this.o.z, on = clamp((this.top - y) / 0.06, 0, 1); if (on <= 0) return;
    const f = clamp((y - Y0) / DY, 0, N - 1.001), k = Math.floor(f), w = f - k, mid = HULL_MID * 4 + k * 2, cx = R[mid] * (1 - w) + R[mid + 2] * w - side * SHIFT, cz = R[mid + 1] * (1 - w) + R[mid + 3] * w, ex = x - cx, ez = z - cz, l = Math.hypot(ex, ez) || 1e-6, ux = ex / l, uz = ez / l; if (l > 0.55) return;
    let T = 0.2; for (let i = 0; i < 4; i++) { const bx = ux * T - side * SHIFT, bz = uz * T; let t = (Math.atan2(bx, bz) / TAU) * A; if (t < 0) t += A; const u = Math.floor(t), g = t - u, a = u % A, b = (a + 1) % A, r = (this.rim(k, a) * (1 - g) + this.rim(k, b) * g) * (1 - w) + (this.rim(k + 1, a) * (1 - g) + this.rim(k + 1, b) * g) * w; if (r <= 0) return; T = Math.max(0.03, T + r + gap - Math.hypot(bx, bz)); }
    const d = (T - l) * on; if (d <= 0) return; const gx = ux * d, gz = uz * d, a = e[0] * gx + e[8] * gz, b = e[1] * gx + e[9] * gz, c = e[2] * gx + e[10] * gz; p[o] += a; p[o + 1] += b; p[o + 2] += c; out[o] += a; out[o + 1] += b; out[o + 2] += c;
  }
}
const ONE = new V(1, 1, 1);

/** Ép tay áo ra ngoài chu vi: `q` là chỗ của đỉnh sau khi uốn xương. Lớp trong lún sâu hơn thì vẫn nằm trong lớp ngoài. */
export const YIELD = /* glsl */ `
float vong(int a, int k, int y){ return texelFetch(uBones, ivec2(${HULL_RIM} + a + (k >> 2) * ${A}, y), 0)[k & 3]; }
vec2 tam(int k, int y){ vec4 c = texelFetch(uBones, ivec2(${HULL_MID} + (k >> 1), y), 0); return (k & 1) == 0 ? c.xy : c.zw; }
float vanh(vec2 e, int k, float f, int y){ float t = atan(e.x, e.y) * ${(A / TAU).toFixed(6)}; if (t < 0.0) t += ${A}.0; int u = int(t); t -= float(u); u = u % ${A}; int v = (u + 1) % ${A}; return mix(mix(vong(u, k, y), vong(v, k, y), t), mix(vong(u, k + 1, y), vong(v, k + 1, y), t), f); }
void yieldTo(inout vec3 q){
  float s = 0.0, h = 0.0; for (int i = 0; i < 4; i++) { float b = aBone[i] + 0.5, w = aHold[i]; if (b > ${UPPER}.0 && b < ${HAND}.0) { s += w; h += mod(floor(b) - ${UPPER}.0, 2.0) < 0.5 ? w : -w; } else if (b > ${SLEEVE}.0 && b < ${HAIR}.0) { s += w; h += b < ${SLEEVE + (HAIR - SLEEVE) / 2}.0 ? w : -w; } } if (s < 0.8) return;
  int y = int(iSelf.x + 0.5); vec4 H = texelFetch(uBones, ivec2(${HULL}, y), 0); if (H.x < 0.5) return; vec4 a, b, c; rig(${HIP}, y, a, b, c); vec3 d = q - vec3(a.w, b.w, c.w), r = (a.xyz * d.x + b.xyz * d.y + c.xyz * d.z) / dot(a.xyz, a.xyz);
  float on = smoothstep(0.8, 1.0, s) * (1.0 - smoothstep(H.y - 0.08, H.y, r.y)); if (on <= 0.0) return; float f = clamp((r.y - ${Y0.toFixed(2)}) / ${DY.toFixed(2)}, 0.0, ${(N - 1.001).toFixed(3)}); int k = int(f); f -= float(k);
  vec2 o = vec2(h > 0.0 ? -${SHIFT.toFixed(3)} : ${SHIFT.toFixed(3)}, 0.0), e = r.xz - mix(tam(k, y), tam(k + 1, y), f) - o; float l = length(e) + 1e-5; if (l > 0.5) return; e /= l; float T = 0.2; for (int i = 0; i < 3; i++) { vec2 m = o + e * T; float R = vanh(m, k, f, y); if (R <= 0.0) return; T = max(0.03, T + R - length(m)); }
  float x = l - T - 0.008; if (x >= 0.03) return; e *= (0.03 * exp(x / 0.03 - 1.0) - x) * on; q += vec3(a.x * e.x + a.z * e.y, b.x * e.x + b.z * e.y, c.x * e.x + c.z * e.y);
}
`;
