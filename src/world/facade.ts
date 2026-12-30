import * as THREE from 'three';
import { CLEAR_GLSL, NOISE_GLSL, U, farLit } from './plant';
import { canvasTexture } from '../core/shading';
import type { MatName } from './builder';
import type { Art } from './art';
import { PADS } from './layout';

/** Lớp ảnh trong `build.avif`: đá hoa cương, vữa, gỗ, ngói xám, ngói lưu ly, cửa chạm, xà vẽ (4 dải), phù điêu, đá lát sân. */
const PARS = /* glsl */ `
uniform highp sampler2DArray uB, uBN; uniform sampler2D uNoise, uSN, uSM; varying vec3 vWP; varying vec3 vWN; varying vec2 vT;
vec3 bN; float bR, bA, bM; vec3 bE;
/** Hướng u và v của ảnh trong không gian thế giới, suy từ đạo hàm nên khối nào cũng dùng được. */
mat3 frame(vec3 p, vec3 n, vec2 t){
  vec3 a = dFdx(p), b = dFdy(p); vec2 s = dFdx(t), q = dFdy(t); vec3 u = cross(b, n), v = cross(n, a), T = u * s.x + v * q.x, B = u * s.y + v * q.y;
  float m = max(dot(T, T), dot(B, B)); m = m == 0.0 ? 0.0 : inversesqrt(m); return mat3(T * m, B * m, n);
}
vec3 bend(vec3 n, vec2 t, vec3 k, float s){ vec2 d = (k.xy * 2.0 - 1.0) * s; return normalize(frame(vWP, n, t) * vec3(d, 1.0)); }
struct Px { vec3 c; float h; vec3 n; float ao; };
/** Ốp một lớp ảnh lên ba mặt theo toạ độ thế giới. */
Px cube(float l, vec3 p, vec3 w, float s){
  Px r = Px(vec3(0.0), 0.0, vec3(0.0), 0.0); vec3 q = p * s, dx = dFdx(q), dy = dFdy(q); vec4 c; vec3 k;
  if (w.x > 0.02) { vec2 g = vec2(q.z, -q.y), a = vec2(dx.z, -dx.y), b = vec2(dy.z, -dy.y); c = textureGrad(uB, vec3(g, l), a, b); k = textureGrad(uBN, vec3(g, l), a, b).xyz; r.c += c.rgb * w.x; r.h += c.a * w.x; r.ao += k.z * w.x; r.n += vec3(0.0, 1.0 - k.y * 2.0, k.x * 2.0 - 1.0) * w.x; }
  if (w.z > 0.02) { vec2 g = vec2(q.x, -q.y), a = vec2(dx.x, -dx.y), b = vec2(dy.x, -dy.y); c = textureGrad(uB, vec3(g, l), a, b); k = textureGrad(uBN, vec3(g, l), a, b).xyz; r.c += c.rgb * w.z; r.h += c.a * w.z; r.ao += k.z * w.z; r.n += vec3(k.x * 2.0 - 1.0, 1.0 - k.y * 2.0, 0.0) * w.z; }
  if (w.y > 0.02) { vec2 g = q.xz; c = textureGrad(uB, vec3(g, l), dx.xz, dy.xz); k = textureGrad(uBN, vec3(g, l), dx.xz, dy.xz).xyz; r.c += c.rgb * w.y; r.h += c.a * w.y; r.ao += k.z * w.y; r.n += vec3(k.x * 2.0 - 1.0, 0.0, k.y * 2.0 - 1.0) * w.y; }
  return r;
}
float lum(vec3 c){ return dot(c, vec3(0.3, 0.6, 0.1)); }
`;
/** Nhìn xuyên qua phần nhà che mất người. Mái, tường, bệ đá, đồ đồng chỉ mở lỗ khi camera thật sự bị chắn (`uVeil`). */
const HOLE = NOISE_GLSL + CLEAR_GLSL + /* glsl */ `uniform float uVeil;
uniform vec4 uWall[2]; uniform vec2 uLedge;
/** Lưng sát tường, máy quay lùi vào lòng nhà: bức tường sau lưng và mọi phần nhà nằm sau mặt phẳng của nó, cao hơn chân, đều nhường hẳn; sàn và những gì ở phía người thì giữ. */
float cutaway(vec3 v, float c){
  if (uPress.x < 0.01) return c; vec3 p = cameraPosition - v * mat3(viewMatrix); vec2 b = vec2(dot(p, uWall[0].xyz) - uWall[0].w, dot(p, uWall[1].xyz) - uWall[1].w) - uLedge * smoothstep(uHeroV.z + 5.0, uHeroV.z + 3.0, v.z);
  b = smoothstep(0.03, -0.05, b) * uPress.zw; return c * (1.0 - max(b.x, b.y) * smoothstep(0.08, 0.22, p.y - uPress.y) * smoothstep(12.0, 9.0, length(v - uHeroV)));
}
float veil(vec3 v){
  if (uVeil < 0.01) return 1.0; float k = clamp(v.z / max(uHeroV.z, 0.1), 0.0, 1.0), d = length(v.xy - uHeroV.xy * k) / mix(0.6, 1.5, k);
  float o = mix(1.0, (v.z > uHeroV.z - 0.5 ? 1.0 : smoothstep(0.8, 1.35, d)) * smoothstep(0.5, 2.2, v.z), uVeil);
  // máy quay ở cao hơn bàn chân thì nền dưới chân không che được ai, khoét ra chỉ lộ bãi cỏ bên dưới
  return cameraPosition.y > uPress.y + 0.05 ? max(o, smoothstep(uPress.y + 0.25, uPress.y + 0.05, (cameraPosition - v * mat3(viewMatrix)).y)) : o;
}
float thick(vec3 v){ return cutaway(v, veil(v)); }
float solid(float c){ return c >= 0.999 ? 1.0 : clamp(c * 1.12 - 0.06 + (ign(gl_FragCoord.xy) - 0.5) * 0.24, 0.0, 1.0); }
`;
/** Bờ nóc, đầu rồng (`thin`), xà vẽ và đèn lồng (`slim`) không có va chạm nên lúc nào cũng có thể xen vào giữa, có khi ống kính chui thẳng qua: phần nào che thân người thì tự mờ đi như lá cây. Phần nằm dưới chân thì giữ nguyên, vì người đang đứng trên đó. */
const SEE_PARS = HOLE + /* glsl */ `uniform vec3 uHero;
float thin(vec3 v){
  float k = clamp(v.z / max(uHeroV.z, 0.1), 0.0, 1.0), up = vWP.y - uHero.y; vec2 q = (v.xy - (uHeroV.xy - vec2(0.0, 0.15)) * k) / (vec2(0.62, 1.0) * mix(0.4, 1.0, k)); // khung ngắm lấy từ ống chân lên tới búi tóc
  float c = mix(1.0, smoothstep(0.75, 1.25, length(q)), smoothstep(0.35, 0.7, max(up, uHeroV.z - 1.2 - v.z)) * smoothstep(0.5, 0.0, v.z - uHeroV.z));
  return cutaway(v, c * smoothstep(0.8, 2.8, v.z));
}
float slim(vec3 v){ return cutaway(v, clearView(v) * smoothstep(0.5, 1.6, v.z)); }
`;
const tiles = (l: number, look: string) => /* glsl */ `
  float tube = step(256.0, vT.y); vec2 t = vec2(vT.x, -(vT.y - tube * 512.0)) * 0.431; vec4 c = texture(uB, vec3(t, ${l}.0)); vec3 k = texture(uBN, vec3(t, ${l}.0)).xyz;
  float d = length(vWP - cameraPosition), trough = 1.0 - smoothstep(0.30, 0.44, k.z); k.x = mix(k.x, 0.5, tube * 0.85); k.xy = mix(k.xy, vec2(0.5), smoothstep(60.0, 240.0, d) * 0.6);
  col = c.rgb; ${look} bA = mix(0.55, 1.0, max(k.z, tube)); bN = bend(N, t, k, 0.85);`;
const LOOK: Partial<Record<MatName, string>> = {
  // rêu đọng trong lòng máng, ngói phai màu theo mảng
  roof: tiles(3, `col = mix(vec3(lum(col)), col, 0.55) * vec3(0.80, 0.86, 0.88) * mix(0.72, 1.12, n1.b) * mix(1.0, 0.72, smoothstep(0.55, 0.75, n2.b)); col = mix(col, vec3(0.085, 0.105, 0.030) * (0.6 + c.a), smoothstep(0.50, 0.72, n1.g * 0.5 + n2.b * 0.5 + trough * 0.12) * 0.62); bR = 0.72;`),
  glaze: tiles(4, `col *= mix(vec3(0.62, 0.78, 0.86), vec3(1.10, 1.12, 1.0), n1.b) * mix(1.0, 0.8, smoothstep(0.52, 0.75, n2.b)); col = mix(col, vec3(0.075, 0.095, 0.028), smoothstep(0.64, 0.84, n1.g * 0.45 + n2.b * 0.5 + trough * 0.15) * 0.42); bR = mix(0.26, 0.5, n2.g);`),
  // trần hiên: đòn tay xanh, ván đỏ
  under: `float f = fract(vT.x * 1.25 / 0.3625) - 0.5, aa = clamp(fwidth(vT.x * 3.45), 0.001, 0.5), m = 1.0 - smoothstep(0.17 - aa * 0.5, 0.17 + aa * 0.5, abs(f)); col = mix(vec3(0.42, 0.075, 0.040), vec3(0.070, 0.300, 0.235), m) * mix(0.75, 1.15, n2.g); bR = 0.6; bA = mix(1.0, 0.45, smoothstep(0.1, 2.4, vT.y)) * mix(0.55, 1.0, m); bE = col * 0.055 * vec3(1.0, 0.86, 0.68); bN = normalize(N + frame(vWP, N, vT)[0] * f * m * 2.6);`,
  timber: `Px a = cube(2.0, vWP.yxz, w.yxz, 0.55); float g = lum(a.c); col = mix(vec3(0.050, 0.028, 0.017), vec3(0.190, 0.112, 0.066), smoothstep(0.03, 0.12, g)) * mix(0.8, 1.15, n2.g); bN = normalize(N + a.n.yxz * 0.6); bA = a.ao; bR = 0.72;`,
  // cột sơn son: thớ gỗ mờ dưới lớp sơn bóng, chân cột sẫm
  column: `vec2 t = vec2(0.150 + 0.07 * abs(fract(vT.x * 2.0) * 2.0 - 1.0), vWP.y * 0.35); float g = lum(texture(uB, vec3(t, 2.0)).rgb); col = vec3(0.345, 0.040, 0.022) * mix(0.74, 1.22, smoothstep(0.03, 0.10, g)) * mix(0.82, 1.1, n2.g); bR = mix(0.34, 0.5, n2.g);`,
  painted: `vec4 c = texture(uB, vec3(vT.x, 1.0 - vT.y, 6.0)); vec3 k = texture(uBN, vec3(vT.x, 1.0 - vT.y, 6.0)).xyz; col = c.rgb; float au = smoothstep(0.02, 0.16, c.r - c.b) * smoothstep(0.10, 0.25, c.r); bM = au * 0.65; col = mix(col, vec3(0.86, 0.56, 0.18), au * 0.45); bR = mix(0.62, 0.36, au); bA = mix(0.75, 1.0, k.z); bN = bend(N, vec2(vT.x, 1.0 - vT.y), k, 0.7);`,
  wall: `Px a = cube(1.0, vWP, w, 0.22); col = a.c * vec3(0.98, 0.90, 0.76) * mix(0.82, 1.06, n1.b); float st = texture2D(uNoise, vec2((vWP.x + vWP.z) * 0.035, vWP.y * 0.012)).g; col *= mix(vec3(0.84, 0.82, 0.77), vec3(1.0), smoothstep(0.34, 0.60, st * 0.7 + n2.b * 0.35)); bN = normalize(N + a.n * 0.35); bR = 0.93;`,
  // sắt cổ của cự kiếm: thớ rèn dọc thân, gỉ đồng xanh chảy từ chắn tay xuống, hai mép lưỡi còn sáng
  steel: `Px a = cube(0.0, vWP.yxz, w.yxz, 0.20), b = cube(0.0, vWP, w, 0.75); float g = lum(a.c) * 0.6 + lum(b.c) * 0.4, e = fract(vT.x * 10.0), sd = floor(vT.x * 10.0 + 0.001), edge = max((1.0 - step(0.5, sd)) * smoothstep(0.22, 0.0, e), max((1.0 - step(0.5, abs(sd - 4.0))) * smoothstep(0.78, 1.0, e), max((1.0 - step(0.5, abs(sd - 5.0))) * smoothstep(0.22, 0.0, e), (1.0 - step(0.5, abs(sd - 9.0))) * smoothstep(0.78, 1.0, e))));
    col = mix(vec3(0.085,0.098,0.110), vec3(0.260,0.285,0.305), smoothstep(0.10, 0.45, g)) * mix(0.75, 1.15, n1.b); float run = texture2D(uNoise, vec2((vWP.x + vWP.z) * 0.11, vWP.y * 0.012)).g, pat = smoothstep(0.60, 0.92, run * 0.7 + n2.b * 0.4 + (0.5 - g) * 0.3); col = mix(col, vec3(0.075,0.205,0.180) * mix(0.7, 1.25, g * 2.0), pat * 0.75); col = mix(col, vec3(0.42,0.45,0.47), edge * 0.7 * (1.0 - pat * 0.6)); bM = mix(0.75, 0.15, pat); bR = mix(mix(0.42, 0.85, pat), 0.28, edge * (1.0 - pat)); bN = normalize(N + a.n.yxz * 0.35 + b.n * 0.25); bA = mix(1.0, b.ao, 0.6);`,
  // đá trắng ngả xám của lan can, bệ cột
  stone: `Px a = cube(0.0, vWP, w, 0.55); float g = lum(a.c); col = vec3(0.47, 0.455, 0.42) * mix(0.84, 1.10, smoothstep(0.08, 0.46, g)) * mix(0.78, 1.08, n1.b) * mix(0.88, 1.06, n2.g); col = mix(col, vec3(0.095, 0.115, 0.040), smoothstep(0.54, 0.76, n1.g * 0.45 + n2.b * 0.55 + max(N.y, 0.0) * 0.06) * 0.6); bN = normalize(N + a.n * 0.30); bA = mix(0.8, 1.0, a.ao); bR = 0.82;`,
  pave: `Px a; if (w.y > 0.6) a = cube(8.0, vWP, vec3(0.0, 1.0, 0.0), 0.150); else { a = cube(8.0, vWP.yxz, vec3(w.y, w.x, w.z), 0.19); a.n = a.n.yxz; } float g = lum(a.c); col = a.c * vec3(1.42, 1.38, 1.28) * mix(0.72, 1.10, n1.b);
    vec4 gr = texture2D(uNoise, vWP.xz * 0.31 + vWP.yy * 0.2); col = mix(col, vec3(0.085, 0.110, 0.030), smoothstep(0.54, 0.74, n1.g * 0.40 + n2.b * 0.50 + (0.5 - a.h) * 0.45) * 0.72); col *= mix(0.92, 1.05, gr.g); bN = normalize(N + a.n * 0.55); bA = a.ao; bR = mix(0.80, 0.92, n2.g);`,
  relief: `vec2 t = vec2(vT.x, 1.0 - vT.y); vec4 c = texture(uB, vec3(t, 7.0)); vec3 k = texture(uBN, vec3(t, 7.0)).xyz; col = c.rgb * vec3(1.05, 1.0, 0.92) * mix(0.7, 1.05, k.z) * mix(0.82, 1.05, n1.b); bN = bend(N, t, k, 1.0); bA = k.z; bR = 0.8;`,
  // cửa chạm: giấy dán ô cửa hắt sáng ấm
  door: `vec2 t = vec2(vT.x, 1.0 - vT.y); vec4 c = texture(uB, vec3(t, 5.0)); vec3 k = texture(uBN, vec3(t, 5.0)).xyz; col = c.rgb * vec3(0.86, 0.72, 0.68); float pp = smoothstep(0.32, 0.55, c.g) * step(t.y, 0.56); bE = vec3(1.0, 0.56, 0.20) * pp * lum(c.rgb) * 0.62; col = mix(col, col * vec3(1.0, 0.86, 0.62), pp); bN = bend(N, t, k, 0.9); bA = mix(0.7, 1.0, k.z); bR = mix(0.42, 0.85, pp);`,
  // đèn lồng: lụa đỏ căng trên nan tre, giữa sáng, hai đầu và chỗ khuất sẫm
  lamp: `float rib = abs(fract(vT.x * 14.0) - 0.5) * 2.0, face = clamp(dot(N, normalize(cameraPosition - vWP)), 0.0, 1.0); col = vec3(0.46, 0.030, 0.014) * mix(0.55, 1.0, smoothstep(0.02, 0.25, 1.0 - rib)); bE = mix(vec3(0.62, 0.035, 0.010), vec3(1.65, 0.36, 0.060), pow(face, 2.2) * sin(clamp(vT.y, 0.0, 1.0) * 3.1416)) * mix(0.45, 1.0, smoothstep(0.0, 0.22, 1.0 - rib)) * 0.72; bR = 0.6;`,
  // đèn đá: khung đá, ô giấy có nan chữ thập
  lantern: `vec2 e = abs(vT - 0.5); float fr = smoothstep(0.37, 0.40, max(e.x, e.y)), nan = max(1.0 - smoothstep(0.018, 0.034, abs(e.x - 0.13)), 1.0 - smoothstep(0.018, 0.034, abs(e.y - 0.13))) * (1.0 - fr); if (abs(N.y) > 0.6) fr = 1.0; col = mix(vec3(0.62, 0.42, 0.22), vec3(0.40, 0.385, 0.35), fr) * mix(1.0, 0.25, nan); bE = vec3(1.25, 0.62, 0.21) * (1.0 - fr) * (1.0 - nan * 0.9) * (1.15 - dot(e, e) * 3.6) * 0.8; bR = 0.85;`,
  stair: `Px a = cube(0.0, vWP, w, 0.5); float g = lum(a.c), e = fract(vT.y); col = vec3(0.45, 0.435, 0.40) * mix(0.82, 1.10, smoothstep(0.08, 0.46, g)) * mix(0.76, 1.06, n1.b); col *= mix(0.42, 1.0, smoothstep(0.0, 0.34, e)) * mix(1.0, 1.16, smoothstep(0.90, 0.97, e)); col = mix(col, vec3(0.085, 0.105, 0.036), smoothstep(0.52, 0.74, n1.g * 0.4 + n2.b * 0.5 + (1.0 - e) * 0.16) * 0.6); bN = normalize(N + a.n * 0.3); bR = 0.85;`,
  teal: `float j = abs(fract(vT.y * 2.2) - 0.5), aa = clamp(fwidth(vT.y * 2.2), 0.0, 0.5); col = mix(vec3(0.030, 0.150, 0.160), vec3(0.070, 0.300, 0.280), n2.g * 0.7 + n1.b * 0.4) * mix(1.0, 0.55, smoothstep(0.44 - aa, 0.5, j) * (1.0 - aa)); bR = 0.26 + n2.b * 0.2;`,
  ridge: `float j = abs(fract(vT.y * 2.2) - 0.5), aa = clamp(fwidth(vT.y * 2.2), 0.0, 0.5); col = mix(vec3(0.060, 0.068, 0.076), vec3(0.170, 0.180, 0.190), n2.g * 0.7 + n1.b * 0.4) * mix(1.0, 0.55, smoothstep(0.44 - aa, 0.5, j) * (1.0 - aa)); bR = 0.7;`,
  /* Tượng tiên ông: nét khắc, chỗ khuất, đường nước mưa, mép mòn đều in sẵn trong `tuong-n.avif`, `tuong-m.avif`.
     Thân áo ghép từ những khối đá cao hơn một mét, mạch mờ dần khi lên tới tay và mặt; sàn bệ lát đá vòng quanh chân tượng. */
  statue: `
    vec4 sn = texture2D(uSN, vT), sm = texture2D(uSM, vT); vec2 sd = (sn.xy * 2.0 - 1.0) * 1.15; vec3 G = normalize(frame(vWP, N, vT) * vec3(sd, sqrt(max(1.0 - dot(sd, sd), 0.02))));
    vec3 L = vWP - vec3(${PADS.statue.x.toFixed(1)}, ${(PADS.statue.h + 0.9).toFixed(1)}, ${PADS.statue.z.toFixed(1)}); float skin = smoothstep(32.5, 36.5, L.y);
    Px a = cube(0.0, vWP, w, 0.17), b = cube(0.0, vWP.zyx + 3.1, w.zyx, 0.62); float g = smoothstep(0.10, 0.42, lum(a.c) * 0.5 + lum(b.c) * 0.5), cav = max(1.0 - sm.g * 2.0, 0.0), rim = max(sm.g * 2.0 - 1.0, 0.0), net = sm.b * 2.0 - 1.0, sky = smoothstep(0.10, 0.85, G.y) * sn.b;
    vec4 n3 = texture2D(uNoise, vWP.xz * 0.045 + vWP.yy * vec2(0.031, 0.052)), n4 = texture2D(uNoise, vWP.xy * 0.37 + vWP.zz * 0.29);
    col = vec3(0.500, 0.468, 0.408) * mix(mix(0.80, 1.14, g), mix(0.90, 1.06, g), skin) * mix(0.88, 1.08, n1.b) * mix(vec3(1.05, 1.0, 0.92), vec3(0.95, 1.0, 1.05), n3.b);
    // mạch ghép: tường đứng thì so le từng hàng, mặt sàn thì lát thành vòng
    float flatly = smoothstep(0.55, 0.80, N.y), r = length(L.xz), K = L.y > 8.6 ? 20.0 : 32.0, H = mix(1.38, 1.62, step(0.5, flatly)), hy = (flatly > 0.5 ? r : L.y) / H, row = floor(hy), u = (atan(L.z, L.x) / 6.28319 + 0.5) * K + 0.5 * mod(row, 2.0) + 0.23 * sin(row * 12.9), cell = floor(u);
    float px = length(fwidth(vWP)) * 0.6 + 1e-4, dj = min((0.5 - abs(fract(u) - 0.5)) * 6.28319 * r / K, (0.5 - abs(fract(hy) - 0.5)) * H), on = max(smoothstep(30.0, 24.0, L.y) * smoothstep(0.45, 0.2, N.y), step(L.y, 8.6) * smoothstep(0.92, 0.98, N.y) * smoothstep(8.1, 8.3, L.y)), joint = clamp((0.014 + px * 0.5 - dj) / px, 0.0, 1.0) * min(1.0, 0.030 / px) * on, tone = fract(sin(dot(vec2(mod(cell, K), row), vec2(12.9898, 78.233))) * 43758.5453);
    col *= mix(1.0, 0.91 + 0.18 * tone, on * 0.8);
    // bụi đất trong khe, mép mòn sáng, nét khắc nhỏ giữ bóng
    col = mix(col, col * vec3(0.36, 0.33, 0.29), clamp(cav * 1.2 + (1.0 - sn.b) * 0.30 + (n4.g - 0.5) * 0.25 * cav, 0.0, 1.0) * 0.8); col = mix(col, vec3(0.63, 0.605, 0.545), rim * 0.45 * mix(0.6, 1.0, n4.g)); col *= (net < 0.0 ? 1.0 + net * 0.62 : 1.0 + net * 0.14) * (1.0 - joint * 0.55);
    // nước mưa chảy để lại vệt rêu đen
    float st = smoothstep(0.24, 0.66, sm.r + (n2.b - 0.5) * 0.30 + (n1.g - 0.5) * 0.18) * mix(1.0, 0.45, skin); col = mix(col, col * vec3(0.39, 0.39, 0.365), st * 0.64);
    // rêu và địa y trên mặt hứng trời, dày hơn ở gần đất và sát khe
    float mo = smoothstep(0.42, 0.98, n1.b * 0.52 + n3.b * 0.46 + (n4.g - 0.5) * 0.16 + (n2.b - 0.5) * 0.30 + cav * 0.45 + smoothstep(10.0, 0.0, L.y) * 0.08) * smoothstep(0.12, 0.60, sky) * mix(1.0, 0.4, skin); col = mix(col, mix(col, vec3(0.170, 0.190, 0.080), 0.72) * mix(0.72, 1.18, n4.g), mo * 0.72);
    bN = normalize(G + (a.n * 0.28 + b.n.zyx * 0.20) * mix(1.0, 0.55, skin)); bA = sn.b * mix(0.82, 1.0, a.ao); bR = mix(0.90, 0.74, st * 0.5);`,
};

function facade(art: Art, kind: MatName, side: THREE.Side = THREE.FrontSide, tone = '', key = '') {
  const see = kind === 'teal' || kind === 'ridge' ? 'thin' : kind === 'painted' || kind === 'lamp' ? 'slim' : 'thick', m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, side }); m.alphaToCoverage = true;
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, { uB: { value: art.build }, uBN: { value: art.buildN }, uNoise: U.uNoise, uHeroV: U.uHeroV, uPress: U.uPress, uWall: U.uWall, uLedge: U.uLedge, uHero: U.uHero, uVeil: U.uVeil, uSN: { value: art.statueN }, uSM: { value: art.statueM } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying vec2 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.0)).xyz; vWN = mat3(modelMatrix) * normal; vT = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS + SEE_PARS)
      .replace('#include <map_fragment>', `
        diffuseColor.a = solid(${see}(vViewPosition)); if (diffuseColor.a <= 0.001) discard;
        vec3 N = normalize(vWN)${side === THREE.DoubleSide ? ' * (gl_FrontFacing ? 1.0 : -1.0)' : ''}, w = pow(abs(N), vec3(8.0)), col = vec3(0.5); w /= w.x + w.y + w.z; bN = N; bR = 0.8; bA = 1.0; bM = 0.0; bE = vec3(0.0);
        vec4 n1 = texture2D(uNoise, (vWP.xz + vWP.yy * vec2(0.7, 0.4)) * 0.021), n2 = texture2D(uNoise, (vWP.xz + vWP.yy * vec2(0.9, 0.5)) * 0.13 + 0.4);
        ${LOOK[kind]}
        ${tone}
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = bR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = bM;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(bN, 0.0)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += bE;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= bA; reflectedLight.indirectSpecular *= bA; reflectedLight.directDiffuse *= mix(1.0, bA, ' + (kind === 'statue' ? '0.85' : '0.3') + ');');
    farLit(s);
  };
  m.customProgramCacheKey = () => 'nha-' + kind + side + key; return m;
}

/** Chữ khắc phát sáng dọc sống cự kiếm. */
const runes = () => canvasTexture(256, 1024, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 1024); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 218px "Kaiti SC","STKaiti","KaiTi","Songti SC","Noto Serif CJK SC",serif'; g.shadowColor = '#fff'; for (const [k, c] of [[34, '#666'], [8, '#fff']] as const) { g.shadowBlur = k; g.fillStyle = c; [...'萬劍歸宗'].forEach((s, i) => g.fillText(s, 128, 128 + i * 256)); } });

/** Hoành phi: chữ vàng trên nền sơn thẫm. Mỗi tấm là một nửa ảnh. */
function sign() {
  const map = canvasTexture(1024, 768, g => ['踏雲', '凌霄殿'].forEach((s, i) => {
    const y = i * 384; g.fillStyle = '#0c1a2b'; g.fillRect(0, y, 1024, 384); g.strokeStyle = '#b98a36'; g.lineWidth = 16; g.strokeRect(22, y + 22, 980, 340); g.lineWidth = 4; g.strokeRect(44, y + 44, 936, 296);
    g.fillStyle = '#f0c566'; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = s.length, k = n > 2 ? 230 : 262; g.font = `900 ${k}px "Kaiti SC","STKaiti","KaiTi","Songti SC","Noto Serif CJK SC",serif`; [...s].forEach((c, j) => g.fillText(c, 512 + (j - (n - 1) / 2) * (n > 2 ? 288 : 350), y + 200));
  }));
  return map;
}

/** `tone`: đoạn mã đổi sắc từng vật liệu, cho công trình ở các miền xa. */
export function buildMaterials(art: Art, outdoors: <T extends THREE.Material>(m: T) => T, tone?: (k: MatName) => string, key = ''): Record<MatName, THREE.Material> {
  const facadeOf = (a: Art, k: MatName, side?: THREE.Side) => facade(a, k, side, tone?.(k) ?? '', key);
  const D = THREE.DoubleSide, map = sign(), std = (o: THREE.MeshStandardMaterialParameters) => {
    const m = outdoors(new THREE.MeshStandardMaterial({ ...o, alphaToCoverage: true })), old = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (s, r) => {
      old.call(m, s, r); Object.assign(s.uniforms, { uHeroV: U.uHeroV, uPress: U.uPress, uWall: U.uWall, uLedge: U.uLedge, uVeil: U.uVeil });
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HOLE).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a = solid(thick(vViewPosition)); if (diffuseColor.a <= 0.001) discard;');
    };
    m.customProgramCacheKey = () => 'xuyen-' + key; return m;
  };
  return {
    roof: facadeOf(art, 'roof', D), glaze: facadeOf(art, 'glaze', D), under: facadeOf(art, 'under', D), timber: facadeOf(art, 'timber', D), column: facadeOf(art, 'column'), painted: facadeOf(art, 'painted'), wall: facadeOf(art, 'wall', D), stone: facadeOf(art, 'stone', D),
    pave: facadeOf(art, 'pave', D), relief: facadeOf(art, 'relief'), door: facadeOf(art, 'door'), teal: facadeOf(art, 'teal'), ridge: facadeOf(art, 'ridge'), statue: facadeOf(art, 'statue'),
    bronze: std({ color: 0x7a6238, roughness: 0.42, metalness: 0.85, side: D }), gold: std({ color: 0xd9a441, roughness: 0.32, metalness: 0.9 }), rope: std({ color: 0x4a3a28, roughness: 1 }),
    lantern: facadeOf(art, 'lantern'), lamp: facadeOf(art, 'lamp'), stair: facadeOf(art, 'stair', D), sign: std({ map, roughness: 0.5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.16 }),
    steel: facadeOf(art, 'steel', D), rune: new THREE.MeshBasicMaterial({ map: runes(), color: new THREE.Color(0.55, 1.5, 1.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: D }),
  };
}
