import type { World } from '../world/world';
import type { Player } from '../player/controller';
import { DAIS, FIELDS, FLOATS, LANDS, LODGE, rim, SKY_ISLE } from '../world/lands';
import { GW, GX, GZ } from '../world/ground';
import { VEINS, type Veins } from '../world/veins';
import { KINS } from '../beast/spirit';
import { PEOPLE } from '../folk/people';
import { clamp, mix, noise2, sstep } from '../core/noise';

const $ = (id: string) => document.getElementById(id)!;
/** Bản đồ vẽ từ đúng bản đồ độ cao của cảnh: `SPAN` mét từ tâm ra mép, `PX` điểm ảnh mỗi cạnh. */
const SPAN = 1010, PX = 1100, SVG = 'http://www.w3.org/2000/svg';
const at = (v: number) => `${((v + SPAN) / (SPAN * 2)) * 100}%`;
/** Tên vùng trên bản đồ: chữ to là vùng đất, chữ nhỏ là chỗ đáng tới. */
const NAMES: [string, number, number, number?][] = [['Quần đảo Đạp Vân', 0, 175, 1], [LANDS.thu.name, LANDS.thu.x, LANDS.thu.z - 232, 1], [LANDS.thuoc.name, LANDS.thuoc.x, LANDS.thuoc.z - 204, 1], [LANDS.kiem.name, LANDS.kiem.x, LANDS.kiem.z - 212, 1], [SKY_ISLE, FLOATS[0].x + 20, FLOATS[0].z - 190, 1], ['Kiếm đài', DAIS.x, DAIS.z + 52], ['Dược lư', LODGE.x + 6, LODGE.z - 28], ['Linh điền', FIELDS[1].x - 4, FIELDS[1].z - 2]];

/** Bản đồ lớn (phím Tab). Mở ra thì game dừng lại, không ai rơi trong lúc xem đường. */
export class Atlas {
  open = false; private drawn = false; private dots: HTMLElement[] = [];
  constructor(private world: World, private veins: Veins) {}
  show(on: boolean, p: Player, where: string, realm: number, altar: { x: number; z: number } | null) {
    this.open = on; $('map').hidden = !on; if (!on) return; if (!this.drawn) this.draw();
    const m = $('map-me'); m.style.left = at(p.pos.x); m.style.top = at(p.pos.z); m.style.rotate = `${180 - (p.yaw * 180) / Math.PI}deg`; $('map-where').textContent = where || 'Ngoài khơi';
    this.dots.forEach((d, i) => { const l = this.veins.left[i]; d.className = `vein${this.veins.open(i, realm) ? '' : ' shut'}${l < 0.05 ? ' dry' : ''}`; });
    const a = $('map-altar'); a.hidden = !altar; if (altar) { a.style.left = at(altar.x); a.style.top = at(altar.z); }
  }
  private draw() {
    this.drawn = true; const c = $('map-ink') as HTMLCanvasElement, x = c.getContext('2d')!, g = this.world.ground, H = g.h, I = x.createImageData(PX, PX), D = I.data, k = (SPAN * 2) / PX; c.width = c.height = PX;
    const h = (X: number, Z: number) => { const i = Math.round(X - GX), j = Math.round(Z - GZ); return i < 0 || j < 0 || i >= GW || j >= GW ? -28 : H[j * GW + i]; }, sea = (X: number, Z: number) => { const i = Math.round((X - GX) / 2), j = Math.round((Z - GZ) / 2); return i < 0 || j < 0 || i >= GW / 2 || j >= GW / 2 ? -28 : (g.depth[j * (GW / 2) + i] / 255) * 30 - 28; };
    for (let j = 0; j < PX; j++) for (let i = 0; i < PX; i++) {
      const X = i * k - SPAN, Z = j * k - SPAN, y = h(X, Z), o = (j * PX + i) * 4, n = noise2(X * 0.012, Z * 0.012) * 0.5 + noise2(X * 0.05 + 7, Z * 0.05) * 0.25; let r, G, b;
      if (y < 0.4) { const s = sstep(-27, -1, sea(X, Z)); r = mix(20, 96, s) + n * 9; G = mix(58, 146, s) + n * 10; b = mix(76, 150, s) + n * 9; }
      else { // sáng từ góc trái trên, sườn dốc ngả màu đá, chỗ phẳng là cỏ
        const dx = h(X + 3, Z) - h(X - 3, Z), dz = h(X, Z + 3) - h(X, Z - 3), sl = Math.hypot(dx, dz) / 6, L = clamp(0.86 + (dx + dz) * 0.035 / Math.sqrt(1 + sl * sl), 0.42, 1.32), q = sstep(0.55, 1.1, sl), up = sstep(20, 150, y);
        r = mix(mix(112, 150, up), 176, q) * L + n * 16; G = mix(mix(138, 160, up), 166, q) * L + n * 16; b = mix(mix(92, 116, up), 146, q) * L + n * 12;
      }
      D[o] = r; D[o + 1] = G; D[o + 2] = b; D[o + 3] = 255;
    }
    x.putImageData(I, 0, 0); const P = (v: number) => (v + SPAN) / k;
    for (const t of this.world.veg.tops) { x.fillStyle = 'rgb(38 62 40 / .34)'; x.beginPath(); x.arc(P(t.x) + 0.8, P(t.z) + 0.8, Math.max(1.1, (t.r * 0.8) / k), 0, 7); x.fill(); }
    // đảo treo: bóng đổ lệch xuống dưới và viền sáng cho biết là ở trên trời
    for (const f of FLOATS) { const path = (d: number) => { x.beginPath(); for (let i = 0; i <= 48; i++) { const a = (i / 48) * 6.2832, r = rim(f, a); x.lineTo(P(f.x + Math.cos(a) * r) + d, P(f.z + Math.sin(a) * r) + d); } x.closePath(); }; x.save(); x.beginPath(); x.rect(0, 0, PX, PX); for (let i = 0; i <= 48; i++) { const a = (-i / 48) * 6.2832, r = rim(f, a); x[i ? 'lineTo' : 'moveTo'](P(f.x + Math.cos(a) * r), P(f.z + Math.sin(a) * r)); } x.clip('evenodd'); path(9); x.fillStyle = 'rgb(6 24 34 / .45)'; x.filter = 'blur(4px)'; x.fill(); x.restore(); path(0); x.strokeStyle = 'rgb(240 248 246 / .85)'; x.lineWidth = 1.6; x.stroke(); }
    const pin = $('map-pins'); for (const [n, X, Z, big] of NAMES) { const e = document.createElement('span'); e.className = big ? 'land' : 'spot'; e.textContent = n; e.style.left = at(X); e.style.top = at(Z); pin.append(e); }
    for (const p of PEOPLE) { const e = document.createElement('span'); e.className = 'folk'; e.textContent = p.name; e.style.left = at(p.at[0]); e.style.top = at(p.at[2]); const [mx, my] = { hac: [0, 15], nhuoc: [58, 3], lang: [0, -15], huyen: [0, 15] }[p.id]; e.style.margin = `${my}px 0 0 ${mx}px`; pin.append(e); }
    for (const k of KINS) { const e = document.createElement('span'); e.className = 'kin'; e.textContent = k.name; e.style.left = at(k.at[0]); e.style.top = at(k.at[2]); e.style.margin = '15px 0 0 0'; pin.append(e); }
    this.dots = VEINS.map(v => { const e = document.createElement('i'); e.style.left = at(v[1]); e.style.top = at(v[3]); pin.append(e); return e; });
    const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '-12 -14 24 28'); s.innerHTML = '<path d="M0 -12 L8 9 L0 4 L-8 9 Z"/>'; $('map-me').append(s);
  }
}
