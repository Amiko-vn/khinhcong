import { relief, send } from '../core/files';
import * as THREE from 'three';
import type { Hue } from '../core/burst';

/** Trang phục và thần thái theo cảnh giới. Đổi màu áo, màu chưởng, số dấu tay ở `RANKS`; ảnh thêu nằm ở `public/hero/ao-<cảnh giới>.avif` và `choang-<cảnh giới>.avif`. */
export interface Rank {
  /** Vải sáng, vải nhuộm, vải sẫm, chỉ thêu và viền; `gem`: màu đá quý. */ main: number; mid: number; dark: number; trim: number; gem: number;
  /** Chỉ thêu ánh kim tới đâu, hoa văn gấm nổi cỡ nào, vải tự phát sáng (sao, chỉ vàng) cỡ nào. */ metal: number; brocade: number; shine: number;
  /** Có ảnh thêu cho vạt áo, có áo choàng, có dải lụa bay. */ gown?: boolean; cape?: boolean; sash?: boolean;
  /** Màu tóc (không ghi là đen), mắt sáng và ấn giữa trán tới đâu. */ hair?: number; eye: number; mark: number;
  /** Màu khí: chưởng, vệt gió, hào quang. `tint`: khí nhuốm màu ấy tới đâu; `hands`: mỗi thế chưởng (1 tới 5) kèm mấy dấu bàn tay lớn. */ qi: Hue; tint: number; hands: [number, number, number, number, number];
}
export const RANKS: Rank[] = [
  { main: 0xffffff, mid: 0x3f86c8, dark: 0x16264f, trim: 0xe8eef2, gem: 0x4fd0a8, metal: 0, brocade: 0, shine: 0, eye: 0, mark: 0, qi: [0.80, 1.05, 1.15], tint: 0, hands: [1, 1, 1, 0, 1] },
  { main: 0xe2f1ea, mid: 0x2f9a86, dark: 0x0c4343, trim: 0xe6eef0, gem: 0x37e0b0, metal: 0.9, brocade: 0.35, shine: 0, gown: true, eye: 0, mark: 0, qi: [0.42, 1.55, 1.12], tint: 0.85, hands: [1, 1, 1, 4, 2] },
  { main: 0xb8232c, mid: 0x7d101d, dark: 0x2b0710, trim: 0xffc558, gem: 0xff5a4a, metal: 1, brocade: 0.55, shine: 0.10, gown: true, eye: 0.35, mark: 0.8, qi: [1.95, 1.22, 0.42], tint: 1, hands: [1, 1, 2, 6, 3] },
  { main: 0xc9b6ec, mid: 0x5a35ad, dark: 0x1a0f3d, trim: 0xf6dc9c, gem: 0xb48cff, metal: 1, brocade: 0.6, shine: 0.20, gown: true, cape: true, sash: true, eye: 0.7, mark: 0.9, qi: [1.25, 0.72, 2.15], tint: 1, hands: [1, 1, 3, 8, 5] },
  { main: 0x1a1826, mid: 0x1d2360, dark: 0x07070d, trim: 0xffc85c, gem: 0x6fc4ff, metal: 1, brocade: 0.75, shine: 1, gown: true, cape: true, sash: true, hair: 0xaeb4c4, eye: 1, mark: 1, qi: [1.95, 0.98, 0.26], tint: 1, hands: [3, 3, 4, 10, 9] },
  { main: 0xe4e4f4, mid: 0x4a55b4, dark: 0x15103c, trim: 0xd3e0ff, gem: 0x9a86ff, metal: 1, brocade: 0.8, shine: 0.55, gown: true, cape: true, sash: true, hair: 0xd2d9ec, eye: 1, mark: 1, qi: [0.74, 0.98, 2.35], tint: 1, hands: [4, 4, 5, 14, 12] },
  // Hợp Thể: lụa vàng cổ vẽ núi xanh sông biếc
  { main: 0xd9bd7c, mid: 0x1d7468, dark: 0x0b2c46, trim: 0xffe0a0, gem: 0x3fe08a, metal: 1, brocade: 0.8, shine: 0.45, gown: true, cape: true, sash: true, hair: 0xb9c2b8, eye: 1, mark: 1, qi: [0.52, 1.95, 0.80], tint: 1, hands: [4, 4, 6, 14, 12] },
  // Đại Thừa: trắng ngà ngả vàng nghệ, vầng nhật giữa thân
  { main: 0xfdf0d2, mid: 0xdc8f2a, dark: 0x7a3608, trim: 0xffedb4, gem: 0xffb03a, metal: 1, brocade: 0.8, shine: 0.60, gown: true, cape: true, sash: true, hair: 0xeee2c6, eye: 1, mark: 1, qi: [2.35, 1.45, 0.42], tint: 1, hands: [5, 5, 6, 15, 13] },
  // Độ Kiếp: chàm giông bão, chỉ bạc ánh điện
  { main: 0x1b2b52, mid: 0x1f5a96, dark: 0x060c1e, trim: 0xcfeaff, gem: 0x58dcff, metal: 1, brocade: 0.75, shine: 0.90, gown: true, cape: true, sash: true, hair: 0xdfe9fb, eye: 1, mark: 1, qi: [0.48, 1.45, 2.70], tint: 1, hands: [5, 5, 7, 15, 13] },
  // Đại Đế: đế bào đen huyền viền huyết ngọc, kim long
  { main: 0x1d0c14, mid: 0x7d1424, dark: 0x090306, trim: 0xffd680, gem: 0xc070ff, metal: 1, brocade: 0.85, shine: 1, gown: true, cape: true, sash: true, hair: 0xf6f2ea, eye: 1, mark: 1, qi: [2.30, 1.02, 1.55], tint: 1, hands: [6, 6, 8, 16, 15] },
];
export const rankOf = (r: number) => RANKS[Math.min(Math.max(0, r), RANKS.length - 1)];

/** Ảnh giải mã sẵn ngoài luồng chính, đưa lên card như ảnh thường (giải mã màu trong shader): không khựng lúc đang chơi. */
export async function bitmap(name: string, repeat = false) { const t = await relief(`hero/${name}`); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t as THREE.Texture; }
const dot = (r: number, g: number, b: number) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; }, BLANK = dot(0, 0, 0);

/** Hai bộ áo: bộ đang cởi (0) và bộ đang mặc (1), ngăn nhau ở độ cao `uRgWipe` (mét, tính ở dáng đứng). Dùng chung cho mọi chất liệu trên người. */
export const LOOK = {
  uRgC: { value: Array.from({ length: 10 }, () => new THREE.Color(1, 1, 1)) }, /** có đổi màu không, ánh kim, gấm, phát sáng. */ uRgK: { value: [new THREE.Vector4(), new THREE.Vector4()] }, /** tóc nhuộm, mắt, ấn, chưa dùng. */ uRgF: { value: [new THREE.Vector4(), new THREE.Vector4()] },
  uRgWipe: { value: 9 }, uRgT: { value: 0 }, uRgHue: { value: new THREE.Color(1, 1, 1) }, uRgGam: { value: BLANK as THREE.Texture }, uRgA: { value: BLANK as THREE.Texture }, uRgB: { value: BLANK as THREE.Texture }, uRgCa: { value: BLANK as THREE.Texture }, uRgCb: { value: BLANK as THREE.Texture }, uRgHair: { value: [new THREE.Color(), new THREE.Color()] },
};
export const LOOK_PARS = /* glsl */ `uniform vec3 uRgC[10]; uniform vec4 uRgK[2]; uniform vec4 uRgF[2]; uniform vec3 uRgHair[2]; uniform float uRgWipe, uRgT; uniform vec3 uRgHue; uniform sampler2D uRgGam;
  /** Chỉ vàng trong ảnh thêu. */ float rgGold(vec3 c){ return smoothstep(0.34, 0.62, c.g / max(c.r, 1e-3)) * smoothstep(0.18, 0.50, 1.0 - c.b / max(c.r, 1e-3)) * smoothstep(0.10, 0.34, c.r); }
  float rgGam(vec3 p, vec3 n){ n = abs(n); vec2 q = n.z > n.x && n.z > n.y ? p.xy : n.x > n.y ? p.zy : p.xz; return smoothstep(0.25, 0.75, texture2D(uRgGam, q * 3.4).r); }
  float rgEdge(float y, vec2 q){ return y + (texture2D(uRgGam, q * 1.7).r - 0.4) * 0.05; }
  vec3 rgFire(float e){ return uRgHue * (exp(-abs(e) * 60.0) * 3.2 + exp(-abs(e) * 14.0) * 0.45); }
`;
type Kind = 'cloth' | 'gear' | 'belt' | 'metal' | 'enamel' | 'gem' | 'gown' | 'skin' | 'cape';
const HEAD_ = /* glsl */ `int rk = rgE < uRgWipe ? 1 : 0; vec4 K = uRgK[rk]; vec3 A = uRgC[rk * 5], B = uRgC[rk * 5 + 1], D = uRgC[rk * 5 + 2], T = uRgC[rk * 5 + 3], J = uRgC[rk * 5 + 4]; rgGlow += rgFire(rgE - uRgWipe);`;
const DYE = /* glsl */ `vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.25, 0.60, 0.15)), dye = 1.0 - c.r / max(max(c.g, c.b), 1e-3), t = smoothstep(0.14, 0.52, dye), n = smoothstep(0.17, 0.045, l) * t;`;
const BODY: Record<Kind, string> = {
  // vải: trắng thành `main`, lam thành `mid`, chàm thành `dark`; nếp vải vẽ sẵn giữ nguyên độ đậm nhạt
  cloth: `${DYE} if (K.x > 0.5) { vec3 q = mix(A, mix(B, D, n), t) * clamp(mix(l / 0.74, mix(l / 0.24, l / 0.055, n), t), 0.30, 1.30); float g = rgGam(vRg, vRgN) * K.z, pale = smoothstep(0.55, 0.75, dot(A, vec3(0.3, 0.6, 0.1))) * step(0.4, K.w) * (1.0 - t); /* vải trắng: gấm dệt chỉ bạc sẫm hơn nền */ q = mix(q, mix(mix(q * 1.55 + 0.012, T * 0.75, 0.38 * K.y), T * vec3(0.42, 0.50, 0.72), pale), g * mix(0.35 + 0.35 * t, 0.80, pale)); rgMetal = g * 0.45 * K.y; float th = smoothstep(0.42, 0.62, l) * smoothstep(0.02, 0.10, fwidth(l)) * K.y * 0.5; q = mix(q, T, th); rgMetal = max(rgMetal, th); diffuseColor.rgb = q; rgGlow += T * rgMetal * K.w * 0.16; }`,
  // hộ uyển, nẹp vai, ủng: chỗ sáng là chỉ thêu và viền kim loại
  gear: `${DYE} if (K.x > 0.5) { float th = smoothstep(0.16, 0.42, l) * (1.0 - t * 0.8) * (1.0 - smoothstep(0.35, 0.75, -vRgN.y)); vec3 q = mix(mix(B, D, smoothstep(0.20, 0.03, l)) * clamp(l / 0.075, 0.45, 1.5), T * clamp(0.35 + l, 0.4, 1.15), th); float g = rgGam(vRg * 1.4, vRgN) * K.z * (1.0 - th); q = mix(q, T * 0.8, g * 0.4); rgMetal = max(th, g * 0.6) * K.y; diffuseColor.rgb = q; rgGlow += T * rgMetal * K.w * 0.20; }`,
  belt: `vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.25, 0.60, 0.15)), jade = smoothstep(0.03, 0.12, c.g - c.b), warm = smoothstep(0.02, 0.10, c.r - c.b); if (K.x > 0.5) { float th = smoothstep(0.20, 0.46, l); vec3 q = mix(mix(D, B, smoothstep(0.02, 0.16, l)) * clamp(l / 0.08, 0.45, 1.4), T * clamp(0.35 + l, 0.4, 1.1), th); q = mix(q, J * clamp(l * 3.2, 0.25, 1.2), jade * (1.0 - warm)); rgMetal = th * K.y; diffuseColor.rgb = q; rgGlow += J * jade * (1.0 - warm) * K.w * 0.35; }`,
  metal: `if (K.x > 0.5) { diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * T * 1.5, K.y); rgGlow += T * K.w * 0.05; }`,
  enamel: `if (K.x > 0.5) diffuseColor.rgb = mix(B, D, 0.3) * clamp(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * 6.0, 0.5, 1.6);`,
  gem: `if (K.x > 0.5) { diffuseColor.rgb = J * clamp(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * 2.4, 0.4, 1.4); rgGlow += J * (0.10 + K.w * 0.5); }`,
  gown: `if (K.x > 0.5) { vec3 g = sRGBTransferEOTF(rk == 1 ? texture2D(uRgB, vTile) : texture2D(uRgA, vTile)).rgb, lin = mix(D, B, 0.25 + 0.6 * vTile.y) * 0.85; float in_ = clamp(vTone.a, 0.0, 1.0), th = rgGold(g); diffuseColor.rgb = mix(g, lin, in_); rgMetal = th * K.y * (1.0 - in_); float lum = dot(g, vec3(0.3, 0.5, 0.2)); rgGlow += (g * (th * 0.35 + smoothstep(0.02, 0.25, g.b - g.r) * 0.55 + smoothstep(0.35, 0.8, lum) * 0.5 * mix(1.0, smoothstep(0.62, 0.40, vTile.y), step(0.55, dot(A, vec3(0.3, 0.6, 0.1)))))) * K.w * (1.0 - in_) * (0.85 + 0.15 * sin(uRgT * 1.6 + vTile.y * 9.0)); }`,
  cape: `{ vec3 g = sRGBTransferEOTF(rk == 1 ? texture2D(uRgCb, vCu) : texture2D(uRgCa, vCu)).rgb; float in_ = gl_FrontFacing ? 0.0 : 1.0, th = rgGold(g), e = min(min(vCu.x, 1.0 - vCu.x) * 0.95, vCu.y * 1.2), hem = smoothstep(0.030, 0.026, e) * smoothstep(0.004, 0.008, e), li = rgGam(vec3(vCu * vec2(0.9, 1.2), 0.0), vec3(0.0, 0.0, 1.0)); diffuseColor.rgb = mix(g, mix(B, B * 1.6 + 0.02, li * 0.6) * 0.8, in_); diffuseColor.rgb = mix(diffuseColor.rgb, T, hem); rgMetal = max(hem, th * (1.0 - in_)) * K.y; float lum = dot(g, vec3(0.3, 0.5, 0.2)); rgGlow += g * (th * 0.35 + smoothstep(0.02, 0.25, g.b - g.r) * 0.55 + smoothstep(0.35, 0.8, lum) * 0.5 * mix(1.0, smoothstep(0.80, 0.55, vCu.y), step(0.55, dot(A, vec3(0.3, 0.6, 0.1))))) * K.w * (1.0 - in_) * (0.85 + 0.15 * sin(uRgT * 1.6 + vCu.y * 9.0)); }`,
  // mặt: chân tóc vẽ sẵn trên da đổi theo màu tóc, tròng mắt sáng, ấn hình lửa giữa trán
  skin: `{ vec4 F = uRgF[rk]; float cs = atan(vRg.x, vRg.z - 0.012) * 0.085, l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); if (vRg.y > 1.655 || (abs(cs) > 0.058 && vRg.y > 1.55)) diffuseColor.rgb = mix(diffuseColor.rgb, uRgHair[rk] * 0.8 * (0.5 + l * 12.0), F.x * smoothstep(0.10, 0.03, l));
    float open = 1.0 - smoothstep(0.15, 0.5, uShut); vec2 e = vec2(abs(cs) - 0.0255, vRg.y - 1.6237) / 0.0049; float ir = smoothstep(1.0, 0.75, length(e)) * F.y * open * step(0.05, vRg.z), pu = smoothstep(0.42, 0.30, length(e)); diffuseColor.rgb = mix(diffuseColor.rgb, J * 0.5, ir * 0.8 * (1.0 - pu)); rgGlow += mix(J, vec3(1.0), 0.2) * ir * (1.0 - pu) * (0.25 + 1.1 * F.y * F.y);
    vec2 m = vec2(abs(cs), vRg.y - 1.6525); float f = 0.0, a; a = m.y / 0.0125; f = 1.0 - smoothstep(0.75, 1.0, m.x / (0.0030 * (1.0 - a * a) * (1.0 - 0.35 * a) + 1e-5)) * 1.0; f *= step(abs(a), 1.0); vec2 s = m - vec2(0.0042, -0.0035); s = mat2(0.88, 0.47, -0.47, 0.88) * s; a = s.y / 0.0080; f = max(f, (1.0 - smoothstep(0.75, 1.0, abs(s.x) / (0.0018 * (1.0 - a * a) + 1e-5))) * step(abs(a), 1.0)); f *= F.z * step(0.05, vRg.z);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.55, 0.03, 0.02), T, K.w), f * 0.92); rgGlow += mix(vec3(0.9, 0.12, 0.05), T, 0.6) * f * (0.10 + 0.9 * K.w) * (0.8 + 0.2 * sin(uRgT * 2.2)); }`,
};
/** Khoác thêm lớp đổi màu lên một chất liệu có sẵn. `gown`, `cape` tính độ cao theo ảnh, còn lại theo dáng gốc. */
export function regal<T extends THREE.Material>(m: T, kind: Kind): T {
  const old = m.onBeforeCompile, base = m.customProgramCacheKey(), own = kind === 'gown' || kind === 'cape', y = kind === 'gown' ? 'rgEdge(0.23 + 0.83 * vTile.y, vTile * vec2(1.0, 0.8))' : kind === 'cape' ? 'rgEdge(0.18 + 1.2 * vCu.y, vCu)' : 'rgEdge(vRg.y, vRg.xy + vRg.z)';
  m.onBeforeCompile = (s: any, r: any) => {
    old.call(m, s, r); Object.assign(s.uniforms, LOOK); if (!own) s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vRg, vRgN;\nvoid main() {\nvRg = position; vRgN = normal;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${LOOK_PARS}${kind === 'gown' ? 'uniform sampler2D uRgA, uRgB;' : kind === 'cape' ? 'uniform sampler2D uRgCa, uRgCb;' : 'varying vec3 vRg, vRgN;'}\nvoid main() {\nvec3 rgGlow = vec3(0.0); float rgMetal = 0.0, rgOn = 0.0;`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ float rgE = ${y}; ${HEAD_} rgOn = K.x; ${BODY[kind]} }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.92, rgMetal); roughnessFactor = mix(roughnessFactor, 0.36, rgMetal);').replace('#include <opaque_fragment>', 'outgoingLight += rgGlow;\n#include <opaque_fragment>');
  };
  if (kind === 'gown') { const was = m.onBeforeCompile; m.onBeforeCompile = (s: any, r: any) => { // ánh bù và lớp lông tơ trắng là để dành cho lụa trắng xanh; áo sẫm mà giữ nguyên thì ám màu rêu
    was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('outgoingLight += vec3(0.030, 0.036, 0.006);', 'outgoingLight += mix(vec3(0.030, 0.036, 0.006), diffuseColor.rgb * 0.05, rgOn);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.sheenColor *= mix(vec3(1.0), diffuseColor.rgb * 0.7 + 0.08, rgOn);'); }; }
  m.customProgramCacheKey = () => `${base}-rg-${kind}`; return m;
}

interface Set { gown: THREE.Texture; cape: THREE.Texture }
/** Tủ áo: nạp ảnh, mặc ngay hoặc thay áo dần từ chân lên trong ánh khí. */
export class Wardrobe {
  rank = 0; private sets = new Map<number, Promise<Set>>(); private from = 0; private t = 9; private span = 1.6;
  constructor(private hair: { m: THREE.MeshLambertMaterial; base: THREE.Color }[]) {}
  /** Gấm thêu, từ Trúc Cơ mới mặc. */ private gam: Promise<void> | null = null;
  private load(r: number) { if (r) this.gam ??= bitmap('gam.avif', true).then(t => { LOOK.uRgGam.value = t; }).catch(e => console.warn(e)); let p = this.sets.get(r); if (!p) { const k = rankOf(r); p = Promise.all([k.gown ? bitmap(`ao-${r}.avif`) : BLANK, k.cape ? bitmap(`choang-${r}.avif`) : BLANK].map(q => Promise.resolve(q).catch(e => { console.warn(e); return BLANK; }))).then(([gown, cape]) => ({ gown, cape })); this.sets.set(r, p); } return p; }
  /** Nạp sẵn và đẩy lên card, mỗi khung hình một tấm. */
  async ready(r: number, gl: THREE.WebGLRenderer) { const s = await this.load(Math.min(r, RANKS.length - 1)); await this.gam; await send(gl, [s.gown, s.cape, LOOK.uRgGam.value].filter(t => t !== BLANK)); }
  private put(i: 0 | 1, r: number, s: Set) {
    const k = rankOf(r), C = LOOK.uRgC.value, on = r > 0 ? 1 : 0; [k.main, k.mid, k.dark, k.trim, k.gem].forEach((c, j) => C[i * 5 + j].setHex(c)); LOOK.uRgK.value[i].set(on, k.metal, k.brocade, k.shine); LOOK.uRgF.value[i].set(k.hair ? 1 : 0, k.eye, k.mark, 0); LOOK.uRgHair.value[i].setHex(k.hair ?? 0x2f2c2a);
    (i ? LOOK.uRgB : LOOK.uRgA).value = s.gown; (i ? LOOK.uRgCb : LOOK.uRgCa).value = s.cape;
  }
  /** `slow`: thay dần trong mấy giây (lúc đột phá); không có thì mặc luôn. Lùi cảnh giới (chơi lại) thì bỏ các bộ cao hơn khỏi bộ nhớ card. */
  async wear(r: number, slow = 0) {
    r = Math.min(r, RANKS.length - 1); const was = this.rank; if (r === was && this.t < 0) return; const [a, b] = await Promise.all([this.load(was), this.load(r)]); this.from = was; this.rank = r; this.put(0, was, a); this.put(1, r, b); LOOK.uRgHue.value.setRGB(...rankOf(r).qi); this.span = slow; this.t = slow ? 0 : 1e3;
  }
  /** Đang thay áo tới đâu, 0 tới 1. */
  get part() { return this.span ? Math.min(1, this.t / this.span) : 1; }
  /** Bộ đang mặc (nửa đã thay xong) có áo choàng, dải lụa không; và phần thân nào đã hiện. */
  has(k: 'cape' | 'sash') { return !!rankOf(this.rank)[k] || (this.part < 1 && !!rankOf(this.from)[k]); }
  /** `cape` chỉ có ở một trong hai bộ thì phải cắt phần của bộ kia: 1 giữ dưới vạch, -1 giữ trên vạch, 0 giữ cả. */
  cut(k: 'cape' | 'sash') { const a = !!rankOf(this.from)[k], b = !!rankOf(this.rank)[k]; return this.part >= 1 || a === b ? 0 : b ? 1 : -1; }
  update(dt: number) {
    LOOK.uRgT.value += dt; const busy = this.part < 1; this.t += dt; const p = this.part; LOOK.uRgWipe.value = p < 1 ? -0.1 + 2.15 * p * p * (3 - 2 * p) : 9;
    if (!busy && this.t < 1e2) return; this.t = p < 1 ? this.t : 1e2 - 1; const a = rankOf(this.from).hair, b = rankOf(this.rank).hair, k = Math.min(1, Math.max(0, (p - 0.72) / 0.28)); for (const { m, base } of this.hair) { const x = a ? C1.setHex(a) : C1.copy(base), y = b ? C2.setHex(b).multiplyScalar(base.r / 0.059) : C2.copy(base); if (a) x.multiplyScalar(base.r / 0.059); m.color.lerpColors(x, y, k); }
  }
}
const C1 = new THREE.Color(), C2 = new THREE.Color();
