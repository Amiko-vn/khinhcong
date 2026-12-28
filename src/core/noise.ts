// Nhiễu Perlin có hạt giống cố định: mọi lần chạy đều ra cùng một thế giới.
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const P = new Uint8Array(512);
{
  const r = rng(20251);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const G2 = Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * Math.PI * 2), Math.sin((i / 16) * Math.PI * 2)]);
const g2 = (h: number, x: number, y: number) => G2[h & 15][0] * x + G2[h & 15][1] * y;
const g3 = (h: number, x: number, y: number, z: number) => {
  h &= 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return (h & 1 ? -u : u) + (h & 2 ? -v : v);
};

/** Perlin 2D, kết quả xấp xỉ [-1, 1]. `per` > 0 thì lặp lại theo chu kỳ đó. */
export function noise2(x: number, y: number, per = 0) {
  const xf = Math.floor(x), yf = Math.floor(y);
  const fx = x - xf, fy = y - yf;
  let x0 = xf, x1 = xf + 1, y0 = yf, y1 = yf + 1;
  if (per > 0) {
    x0 = ((x0 % per) + per) % per; x1 = ((x1 % per) + per) % per;
    y0 = ((y0 % per) + per) % per; y1 = ((y1 % per) + per) % per;
  }
  x0 &= 255; x1 &= 255; y0 &= 255; y1 &= 255;
  const u = fade(fx), v = fade(fy);
  return 1.5 * lerp(
    lerp(g2(P[P[x0] + y0], fx, fy), g2(P[P[x1] + y0], fx - 1, fy), u),
    lerp(g2(P[P[x0] + y1], fx, fy - 1), g2(P[P[x1] + y1], fx - 1, fy - 1), u), v);
}

export function noise3(x: number, y: number, z: number) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const fx = x - X, fy = y - Y, fz = z - Z;
  const u = fade(fx), v = fade(fy), w = fade(fz);
  const h = (i: number, j: number, k: number) =>
    g3(P[P[P[(X + i) & 255] + ((Y + j) & 255)] + ((Z + k) & 255)], fx - i, fy - j, fz - k);
  return lerp(
    lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v),
    lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w);
}

export function fbm2(x: number, y: number, oct: number, per = 0) {
  let a = 0.5, s = 0, f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x * f + i * 17 * (per ? 0 : 1), y * f + i * 31 * (per ? 0 : 1), per * f);
    a *= 0.5; f *= 2;
  }
  return s;
}

/** Nhiễu sống núi: [0, 1], đỉnh sắc. */
export function ridged2(x: number, y: number, oct: number, per = 0) {
  let a = 0.5, s = 0, f = 1, prev = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(noise2(x * f + (per ? 0 : i * 13), y * f + (per ? 0 : i * 7), per * f));
    n *= n;
    s += n * a * prev; prev = n;
    a *= 0.5; f *= 2;
  }
  return s;
}

export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const sstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const mix = lerp;
/** Hệ số nội suy mũ, không phụ thuộc tốc độ khung hình. */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
