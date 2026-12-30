import { FEEL, Feel } from '../player/controller';

const KEY = 'dapvan.feel';
const ROWS: [keyof Feel, string, number, number][] = [
  ['jump', 'Độ cao nhảy', 0.5, 2.5], ['float', 'Lơ lửng', 0.6, 2], ['glide', 'Tốc độ lượn', 0.6, 1.8], ['turn', 'Độ gắt khi rẽ', 0.5, 2],
  ['dash', 'Lực lướt', 0.6, 1.8], ['leap', 'Đại khinh công', 0.5, 2.5], ['qi', 'Hao khí', 0, 2], ['blur', 'Nhòe tốc độ', 0, 1.5], ['sens', 'Độ nhạy chuột', 0.3, 2.5], ['stick', 'Độ nhạy cần', 0.3, 2.5],
];
const BASE: Feel = { ...FEEL };
const PRESETS: [string, Partial<Feel>][] = [
  ['Cân bằng', {}],
  ['Bồng bềnh', { jump: 1.25, float: 1.6, glide: 0.8, turn: 0.8, dash: 0.85, leap: 1.3, qi: 0.7, blur: 0.6 }],
  ['Thần tốc', { jump: 1.2, float: 0.9, glide: 1.4, turn: 1.4, dash: 1.35, leap: 1.4, qi: 0.7 }],
];

/** Bảng chỉnh cảm giác bay ngay trong lúc chơi; thông số được nhớ cho lần sau. */
export class Tuning {
  open = false;
  private el = document.getElementById('tune')!;
  private sync: (() => void)[] = [];

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      for (const [k, , lo, hi] of ROWS) if (Number.isFinite(s[k])) FEEL[k] = Math.min(hi, Math.max(lo, s[k]));
    } catch { /* dữ liệu cũ hỏng hoặc bị chặn lưu trữ: dùng mặc định */ }
    const presets = document.createElement('div'); presets.className = 'presets';
    for (const [name, p] of PRESETS) {
      const b = document.createElement('button'); b.textContent = name;
      b.onclick = () => { const { sens, stick } = FEEL; Object.assign(FEEL, BASE, p, { sens, stick }); this.save(); b.blur(); };
      this.sync.push(() => b.classList.toggle('on', ROWS.every(([k]) => k === 'sens' || k === 'stick' || Math.abs(FEEL[k] - ({ ...BASE, ...p })[k]) < 0.001)));
      presets.append(b);
    }
    this.el.append(presets);
    for (const [k] of ROWS) this.el.append(this.row(k));
    const c = document.createElement('button'); c.className = 'copy'; c.textContent = 'Chép thông số';
    c.onclick = async () => {
      try { await navigator.clipboard.writeText(JSON.stringify(FEEL)); c.textContent = 'Đã chép'; } catch { c.textContent = 'Không chép được'; }
      c.blur(); setTimeout(() => (c.textContent = 'Chép thông số'), 1500);
    };
    this.el.append(c);
    this.sync.forEach(f => f());
  }
  /** Một thanh trượt; trang Cài đặt cũng lấy từ đây, kéo ở đâu thì chỗ kia đổi theo. `flying`: đang ở trong màn chơi. */
  row(key: keyof Feel, flying = true) {
    const [k, label, lo, hi] = ROWS.find(r => r[0] === key)!, l = document.createElement('label'), n = document.createElement('span'), r = document.createElement('input'), o = document.createElement('output');
    n.textContent = label; r.type = 'range'; r.min = String(lo); r.max = String(hi); r.step = '0.05';
    r.oninput = () => { FEEL[k] = +r.value; this.save(); };
    if (flying) r.onchange = () => r.blur(); // trả bàn phím lại cho nhân vật
    const f = () => { r.value = String(FEEL[k]); o.textContent = `${Math.round(FEEL[k] * 100)}%`; }; this.sync.push(f); f();
    l.append(n, r, o); return l;
  }
  private save() { this.sync.forEach(f => f()); try { localStorage.setItem(KEY, JSON.stringify(FEEL)); } catch { /* bỏ qua */ } }
  show(on: boolean) { this.open = on; this.el.hidden = !on; }
}
