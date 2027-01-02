import type { World } from '../world/world';
import type { Player } from '../player/controller';
import { DAIS, FIELDS, FLOATS, LANDS, LODGE, NEST, rim, SKY_ISLE } from '../world/lands';
import { GW, GX, GZ } from '../world/ground';
import { LAM, lamHeight, ZONES, zones, type Zone } from '../world/wild/lam';
import { CELL, isleAt, isleTop, type Look } from '../world/wild/isles';
import { REGIONS, wrap, type Theme } from '../world/wild/regions';
import { VEINS, type Veins } from '../world/veins';
import { KINS } from '../beast/spirit';
import { PEOPLE } from '../folk/people';
import { clamp, mix, noise2, sstep } from '../core/noise';
import { REALMS } from '../play/realm';
import { save, truth } from '../play/save';
import { far, reachOf, way } from './way';

const $ = (id: string) => document.getElementById(id)!;
/** Độ cao và màu từng khu của phần rừng nới thêm, tính một lần trên lưới 5 m. */
const WOOD: Record<Zone, [number, number, number]> = { co: [88, 118, 76], nguyen: [156, 172, 104], truc: [104, 146, 84], dao: [206, 148, 160], phong: [186, 92, 58], tung: [92, 116, 98], trach: [92, 96, 72], ho: [134, 160, 104] };
let wood: { n: number; h: Float32Array; c: Float32Array } | null = null;
const lam = (x: number, z: number, ink?: number[]) => {
  const H = LAM.R * 1.3; if (!wood) { const n = 200; wood = { n, h: new Float32Array(n * n), c: new Float32Array(n * n * 3) }; const K = Object.keys(ZONES) as Zone[]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const X = (i / (n - 1) * 2 - 1) * H, Z = (j / (n - 1) * 2 - 1) * H, k = j * n + i; wood.h[k] = lamHeight(X, Z); if (wood.h[k] > -4) { const w = zones(X, Z); K.forEach((q, t) => { for (let u = 0; u < 3; u++) wood!.c[k * 3 + u] += WOOD[q][u] * w[t]; }); } } }
  const { n, h, c } = wood, u = (x / H * 0.5 + 0.5) * (n - 1), v = (z / H * 0.5 + 0.5) * (n - 1), i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return -28; const a = u - i, b = v - j, k = j * n + i; if (ink) { const q = (j + Math.round(b)) * n + i + Math.round(a); for (let t = 0; t < 3; t++) ink[t] = c[q * 3 + t]; } return mix(mix(h[k], h[k + 1], a), mix(h[k + n], h[k + n + 1], a), b);
};
/** Bản đồ vẽ từ đúng bản đồ độ cao của cảnh: `SPAN` mét từ tâm ra mép, `PX` điểm ảnh mỗi cạnh; `MX`, `MZ`: tâm tờ bản đồ, lệch về phía Vạn Thú Lâm cho vừa cả rừng. */
const SPAN = 1185, PX = 1290, MX = 198, MZ = -145, SVG = 'http://www.w3.org/2000/svg';
const at = (v: number, c: number) => `${((v - c + SPAN) / (SPAN * 2)) * 100}%`, inside = (x: number, z: number) => Math.max(Math.abs(x - MX), Math.abs(z - MZ)) < SPAN * 0.98;
/** Tên vùng trên bản đồ: chữ to là vùng đất, chữ nhỏ là chỗ đáng tới. */
const NAMES: [string, number, number, number?][] = [['Quần đảo Đạp Vân', 0, -292, 1], [LANDS.thu.name, LAM.x - 30, LAM.z - 392, 1], ...Object.values(ZONES).map((q): [string, number, number] => [q.name, LAM.x + q.x, LAM.z + q.z]), [LANDS.thuoc.name, LANDS.thuoc.x, LANDS.thuoc.z - 204, 1], [LANDS.kiem.name, LANDS.kiem.x, LANDS.kiem.z - 212, 1], [SKY_ISLE, FLOATS[0].x + 20, FLOATS[0].z - 190, 1], [NEST.name, NEST.x + 150, NEST.z + 118, 1], ['Kiếm đài', DAIS.x, DAIS.z + 52], ['Dược lư', LODGE.x + 6, LODGE.z - 28], ['Linh điền', FIELDS[1].x - 4, FIELDS[1].z - 2]];

/** Bản đồ rộng: cả các miền ngoài khơi. Ra quá xa quần đảo thì lấy người làm tâm. */
const FAR = 3200, INK: Record<Theme, [number, number, number]> = { huyet: [112, 62, 54], minh: [82, 104, 98], bang: [206, 222, 232], chien: [186, 148, 104], thien: [150, 178, 120], tri: [222, 206, 196], moc: [78, 118, 62], hai: [214, 200, 168] };
/** Màu đảo lẻ theo kiểu; không ghi là màu cỏ. */
const TINT: Partial<Record<Look, [number, number, number]>> = { truc: [112, 142, 88], dao: [214, 158, 166], phong: [190, 92, 58], hanh: [216, 172, 70], hoa: [104, 58, 50], bang: INK.bang, san: [226, 214, 182], cot: [104, 114, 98], kiem: [138, 140, 144], tich: [128, 136, 104], loi: [82, 82, 102], sa: [206, 168, 112], quy: [110, 124, 122], bach: [206, 168, 190] };
/** Bản đồ lớn (phím Tab). Mở ra thì game dừng lại, không ai rơi trong lúc xem đường. */
export class Atlas {
  open = false; wide = false; private drawn = false; private dots: HTMLElement[] = []; private far = document.createElement('canvas'); private c = { x: 1e9, z: 0 }; private p: Player | null = null; private altar: { x: number; z: number } | null = null; private lands: { e: HTMLElement; x: number; z: number; id: Theme | null }[] = []; private rows: HTMLElement[] = []; /** Lần trước xem tờ nào thì mở lại tờ ấy; lần đầu là bản đồ bốn bể, để biết ngoài khơi có gì. */ private last = true; private live: HTMLElement[] = []; private folk: HTMLElement[] = [];
  /** Môn sinh đang bay tới đâu và chỗ việc đang làm cần tới: mỗi lần mở bản đồ lại hỏi. */
  marks: () => { name: string; x: number; z: number; goal?: boolean }[] = () => [];
  constructor(private world: World, private veins: Veins) {}
  show(on: boolean, p: Player, where: string, realm: number, altar: { x: number; z: number } | null) {
    this.open = on; $('map').hidden = !on; if (!on) return; if (!this.drawn) this.draw(); this.p = p; this.altar = altar; this.view(this.last || !inside(p.pos.x, p.pos.z)); this.list();
    const m = $('map-me'); m.style.rotate = `${180 - (p.yaw * 180) / Math.PI}deg`; $('map-where').textContent = where || 'Ngoài khơi';
    this.dots.forEach((d, i) => { const l = this.veins.left[i]; d.className = `vein${this.veins.open(i, realm) ? '' : ' shut'}${l < 0.05 ? ' dry' : ''}`; });
  }
  /** Chọn miền muốn tới: dấu đỏ trên màn hình chơi sẽ chỉ tới đó. */
  choose(id: Theme) { (document.activeElement as HTMLElement | null)?.blur(); way.pick(id, this.p!.pos); this.view(this.last = true); this.list(); }
  /** Tay cầm: lần lượt qua các miền rồi tới tắt mốc. */
  turn(by: number) { const L = [...REGIONS.map(r => r.id as string), 'khong'], g = way.goal(this.p!.pos)?.id ?? 'khong'; save.aim = L[(L.indexOf(g) + by + L.length) % L.length]; this.view(this.last = true); this.list(); }
  /** Bảng các miền: xa bao nhiêu, vừa sức cảnh giới nào, đã tới chưa. */
  private list() {
    const p = this.p!.pos, g = way.goal(p); REGIONS.forEach((r, i) => { const e = this.rows[i], d = reachOf(r, p); e.className = `${r === g ? 'goal' : ''}${save.gone.includes(r.id) ? ' gone' : ''}`; e.lastElementChild!.textContent = `${d ? far(d) : 'đang ở đây'} · ${r.id === 'thien' ? 'trên tầng mây, không có phe ác' : r.level === null ? 'chốn yên lành, không có phe ác' : `${REALMS[r.level].name} tới ${REALMS[r.upto!].name}`}${save.gone.includes(r.id) && d ? ' · đã tới' : ''}`; });
    for (const l of this.lands) l.e.classList.toggle('goal', !!g && l.id === g.id);
  }
  /** Đổi giữa bản đồ quần đảo và bản đồ bốn bể. */
  view(wide: boolean) {
    this.wide = wide; const p = this.p!, m = $('map-me'), a = $('map-altar'); $('map').classList.toggle('wide', wide); $('map-ink').hidden = wide; this.far.hidden = !wide; $('map-turn').textContent = wide ? 'xem quần đảo' : 'xem bốn bể';
    if (wide) { const out = Math.max(Math.abs(p.pos.x), Math.abs(p.pos.z)) > FAR * 0.86, x = out ? p.pos.x : 0, z = out ? p.pos.z : 0; if (Math.hypot(wrap(x - this.c.x), wrap(z - this.c.z)) > 60 || !this.full) { this.c = { x, z }; this.chart(); } }
    const to = (e: HTMLElement, x: number, z: number) => { if (!wide) { e.style.left = at(x, MX); e.style.top = at(z, MZ); return; } e.style.left = `${50 + (wrap(x - this.c.x) / FAR) * 50}%`; e.style.top = `${50 + (wrap(z - this.c.z) / FAR) * 50}%`; };
    to(m, p.pos.x, p.pos.z); a.hidden = !this.altar; if (this.altar) to(a, this.altar.x, this.altar.z); for (const l of this.lands) to(l.e, l.x, l.z);
    const l = this.marks(); this.folk.forEach((e, i) => { e.hidden = truth() < (PEOPLE[i].rank ?? 0) || !inside(PEOPLE[i].at[0], PEOPLE[i].at[2]); }); for (const e of this.folk) e.classList.toggle('goal', l.some(q => q.goal && q.name === e.textContent)); for (const e of this.live) e.remove();
    this.live = l.filter(q => (wide ? q.goal : !this.folk.some(e => e.textContent === q.name))).map(q => { const e = document.createElement('span'); e.className = q.goal ? 'sect goal' : 'sect'; e.textContent = q.name; to(e, q.x, q.z); $('map-pins').append(e); return e; });
    // đội đang bay ngang tên người khác thì nhãn dạt lên hay xuống một dòng cho cả hai đều đọc được
    const box = (e: Element) => e.getBoundingClientRect(), all = [...$('map-pins').children].filter(e => e.textContent && !this.live.includes(e as HTMLElement)).map(box), free = (e: HTMLElement, y: number) => { e.style.margin = `${y}px 0 0 0`; const b = box(e); return !all.some(o => o.left < b.right + 4 && b.left < o.right + 4 && o.top < b.bottom - 4 && b.top < o.bottom - 4); };
    for (const e of this.live) { if (![15, -17, 47, -49].some(y => free(e, y))) free(e, 15); all.push(box(e)); }
  }
  flip() { this.view(this.last = !this.wide); }
  private full = false; private seen = 0;
  /** Mở bản đồ lúc các miền còn đang dựng thì dựng xong miền nào vẽ thêm miền ấy. */
  tick() { if (this.wide && !this.full && this.world.wild.sites.filter(s => s.chart).length > this.seen) this.chart(); }
  /** Vẽ bản đồ bốn bể quanh tâm `c`: quần đảo thu nhỏ, các miền và đảo lẻ. */
  private chart() {
    const N = 900, k = (FAR * 2) / N, c = this.far, x = c.getContext('2d')!; c.width = c.height = N; const I = x.createImageData(N, N), D = I.data, { x: cx, z: cz } = this.c, H = this.world.ground.h;
    const put = (i: number, j: number, y: number, dx: number, dz: number, w: number, ink: [number, number, number]) => { const o = (j * N + i) * 4, sl = Math.hypot(dx, dz) / w, L = clamp(0.88 + (dx + dz) * (0.62 / w) / Math.sqrt(1 + sl * sl), 0.42, 1.34), q = sstep(0.6, 1.4, sl) * 0.3, n = noise2(i * 0.11, j * 0.11) * 10; for (let t = 0; t < 3; t++) D[o + t] = mix(ink[t], 150, q) * L + n; void y; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const X = cx + (i + 0.5) * k - FAR, Z = cz + (j + 0.5) * k - FAR, n = noise2(X * 0.0035, Z * 0.0035) * 9 + noise2(i * 0.07 + 7, j * 0.07) * 4, o = (j * N + i) * 4; D[o] = 20 + n; D[o + 1] = 58 + n; D[o + 2] = 76 + n; D[o + 3] = 255; }
    const area = (X: number, Z: number, R: number, h: (x: number, z: number) => number, ink: [number, number, number], e: number) => { const ox = wrap(X - cx), oz = wrap(Z - cz); for (let j = Math.max(0, Math.floor((oz - R + FAR) / k)); j < Math.min(N, (oz + R + FAR) / k); j++) for (let i = Math.max(0, Math.floor((ox - R + FAR) / k)); i < Math.min(N, (ox + R + FAR) / k); i++) { const lx = (i + 0.5) * k - FAR - ox, lz = (j + 0.5) * k - FAR - oz, y = h(lx, lz); if (y > 0.4) put(i, j, y, h(lx + e, lz) - h(lx - e, lz), h(lx, lz + e) - h(lx, lz - e), e * 2, ink); else if (y < -40) { const o = (j * N + i) * 4, s = 0.5 + 0.5 * sstep(-88, -64, y); D[o] = mix(8, 58, s); D[o + 1] = mix(38, 150, s); D[o + 2] = mix(58, 164, s); } /* lòng Hải Nhãn */ else if (y > -26) { const o = (j * N + i) * 4, s = sstep(-26, -1, y) * 0.8; D[o] = mix(D[o], 96, s); D[o + 1] = mix(D[o + 1], 146, s); D[o + 2] = mix(D[o + 2], 150, s); } } };
    area(0, 0, 1020, (X, Z) => { const i = Math.round(X - GX), j = Math.round(Z - GZ); return i < 0 || j < 0 || i >= GW || j >= GW ? -28 : H[j * GW + i]; }, [126, 150, 104], 6);
    area(LAM.x, LAM.z, LAM.R * 1.25, lam, [118, 146, 98], 6);
    for (const s of this.world.wild.sites) if (s.chart && s.theme) { const { n, half, h } = s.chart; area(s.x, s.z, half, (X, Z) => { const u = clamp((X / half * 0.5 + 0.5) * n - 0.5, 0, n - 1.001), v = clamp((Z / half * 0.5 + 0.5) * n - 0.5, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j; return mix(mix(h[j * n + i], h[j * n + i + 1], a), mix(h[(j + 1) * n + i], h[(j + 1) * n + i + 1], a), b); }, INK[s.theme], 7); }
    const m = Math.ceil(FAR / CELL) + 1, ci = Math.round(cx / CELL), cj = Math.round(cz / CELL); for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { const o = isleAt(ci + i, cj + j); if (o) area(o.x, o.z, o.R * 1.25, (X, Z) => isleTop(o, X, Z), TINT[o.look] ?? [132, 148, 116], 5); }
    x.putImageData(I, 0, 0); this.seen = this.world.wild.sites.filter(s => s.chart).length; this.full = this.seen === this.world.wild.sites.length;
  }
  private draw() {
    this.drawn = true; this.far.id = 'map-far'; $('map-ink').after(this.far); $('map-turn').parentElement!.addEventListener('click', () => this.flip());
    for (const r of [{ id: null, name: 'Quần đảo Đạp Vân', x: 0, z: 0, R: 760 }, ...REGIONS]) { const e = document.createElement('span'), id = r.id; e.className = 'land realm'; e.textContent = r.name; $('map-pins').append(e); this.lands.push({ e, x: r.x, z: r.z - r.R * 0.98, id }); if (id) e.addEventListener('click', () => this.choose(id)); }
    this.rows = REGIONS.map((r, i) => { const e = document.createElement('button'); e.type = 'button'; e.innerHTML = '<kbd></kbd><b></b><small></small>'; e.children[0].textContent = String(i + 1); e.children[1].textContent = r.name; e.addEventListener('click', () => this.choose(r.id)); $('map-ways').append(e); return e; });
    const c = $('map-ink') as HTMLCanvasElement, x = c.getContext('2d')!, g = this.world.ground, H = g.h, I = x.createImageData(PX, PX), D = I.data, k = (SPAN * 2) / PX; c.width = c.height = PX;
    const h = (X: number, Z: number) => { const i = Math.round(X - GX), j = Math.round(Z - GZ), y = i < 0 || j < 0 || i >= GW || j >= GW ? -28 : H[j * GW + i]; return Math.max(y, lam(X - LAM.x, Z - LAM.z)); }, ink = [0, 0, 0], sea = (X: number, Z: number) => { const i = Math.round((X - GX) / 2), j = Math.round((Z - GZ) / 2); return i < 0 || j < 0 || i >= GW / 2 || j >= GW / 2 ? -28 : (g.depth[j * (GW / 2) + i] / 255) * 30 - 28; };
    for (let j = 0; j < PX; j++) for (let i = 0; i < PX; i++) {
      const X = i * k - SPAN + MX, Z = j * k - SPAN + MZ, y = h(X, Z), o = (j * PX + i) * 4, n = noise2(X * 0.012, Z * 0.012) * 0.5 + noise2(X * 0.05 + 7, Z * 0.05) * 0.25; let r, G, b;
      if (y < 0.4) { const s = sstep(-27, -1, sea(X, Z)); r = mix(20, 96, s) + n * 9; G = mix(58, 146, s) + n * 10; b = mix(76, 150, s) + n * 9; }
      else { // sáng từ góc trái trên, sườn dốc ngả màu đá, chỗ phẳng là cỏ
        const dx = h(X + 3, Z) - h(X - 3, Z), dz = h(X, Z + 3) - h(X, Z - 3), sl = Math.hypot(dx, dz) / 6, L = clamp(0.86 + (dx + dz) * 0.035 / Math.sqrt(1 + sl * sl), 0.42, 1.32), q = sstep(0.55, 1.1, sl), up = sstep(20, 150, y);
        r = mix(mix(112, 150, up), 176, q) * L + n * 16; G = mix(mix(138, 160, up), 166, q) * L + n * 16; b = mix(mix(92, 116, up), 146, q) * L + n * 12;
        if (lam(X - LAM.x, Z - LAM.z, ink) > y - 2 && ink[0]) { const w = (1 - q * 0.6) * 0.8; r = mix(r, ink[0] * L + n * 16, w); G = mix(G, ink[1] * L + n * 16, w); b = mix(b, ink[2] * L + n * 12, w); }
      }
      D[o] = r; D[o + 1] = G; D[o + 2] = b; D[o + 3] = 255;
    }
    x.putImageData(I, 0, 0); const P = (v: number, c: number) => (v - c + SPAN) / k;
    for (const t of this.world.veg.tops) { x.fillStyle = 'rgb(38 62 40 / .34)'; x.beginPath(); x.arc(P(t.x, MX) + 0.8, P(t.z, MZ) + 0.8, Math.max(1.1, (t.r * 0.8) / k), 0, 7); x.fill(); }
    // đảo treo: bóng đổ lệch xuống dưới và viền sáng cho biết là ở trên trời
    for (const f of FLOATS) { const path = (d: number) => { x.beginPath(); for (let i = 0; i <= 48; i++) { const a = (i / 48) * 6.2832, r = rim(f, a); x.lineTo(P(f.x + Math.cos(a) * r, MX) + d, P(f.z + Math.sin(a) * r, MZ) + d); } x.closePath(); }; x.save(); x.beginPath(); x.rect(0, 0, PX, PX); for (let i = 0; i <= 48; i++) { const a = (-i / 48) * 6.2832, r = rim(f, a); x[i ? 'lineTo' : 'moveTo'](P(f.x + Math.cos(a) * r, MX), P(f.z + Math.sin(a) * r, MZ)); } x.clip('evenodd'); path(9); x.fillStyle = 'rgb(6 24 34 / .45)'; x.filter = 'blur(4px)'; x.fill(); x.restore(); path(0); x.strokeStyle = 'rgb(240 248 246 / .85)'; x.lineWidth = 1.6; x.stroke(); }
    const pin = $('map-pins'); for (const [n, X, Z, big] of NAMES) { const e = document.createElement('span'); e.className = big ? 'land' : 'spot'; e.textContent = n; e.style.left = at(X, MX); e.style.top = at(Z, MZ); pin.append(e); }
    for (const p of PEOPLE) { const e = document.createElement('span'); e.className = 'folk'; e.textContent = p.name; e.style.left = at(p.at[0], MX); e.style.top = at(p.at[2], MZ); const [mx, my] = { hac: [0, 15], nhuoc: [58, 3], lang: [0, -15], huyen: [0, 15], coco: [0, -15], lacthan: [0, 15], loitrach: [0, 15], nude: [0, 15], diep: [0, 15], hoa: [0, 15], lien: [0, 15], phi: [0, 15], tinh: [0, 15], long: [0, 15], phuong: [0, -15], nguyet: [0, -15] }[p.id]; e.style.margin = `${my}px 0 0 ${mx}px`; pin.append(e); this.folk.push(e); }
    for (const k of KINS) { const e = document.createElement('span'); e.className = 'kin'; e.textContent = k.name; e.style.left = at(k.at[0], MX); e.style.top = at(k.at[2], MZ); e.style.margin = `${k.name === 'Bạch Ngọc Linh Lộc' ? 31 : 15}px 0 0 0`; pin.append(e); }
    this.dots = VEINS.map(v => { const e = document.createElement('i'); e.style.left = at(v[1], MX); e.style.top = at(v[3], MZ); e.hidden = !!v[6]; /* miền xa nằm ngoài tờ bản đồ này */ pin.append(e); return e; });
    const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '-12 -14 24 28'); s.innerHTML = '<path d="M0 -12 L8 9 L0 4 L-8 9 Z"/>'; $('map-me').append(s);
  }
}
