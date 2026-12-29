/** Giữ nhịp theo đúng màn hình đang dùng (60, 100, 120 Hz…): đếm xem bao nhiêu khung lỡ nhịp; lỡ nhiều thì vẽ nhỏ lại, thong thả đủ lâu thì nâng lên. Vẽ nhỏ lại mà không đỡ thì trả độ nét về, vì chỗ nghẽn không nằm ở số điểm ảnh. */
export class Pace {
  /** Khoảng cách giữa hai lần màn hình làm mới (giây). */
  beat = 1 / 60;
  private gaps: number[] = []; private calm = 0; private roof = Infinity; private hold = 0; private quick = 0; private stiff = 0; /** Vừa hạ độ nét: hạ từ đâu, lúc ấy lỡ mấy khung, còn xem thêm mấy lượt. */ private trial: { pr: number; late: number; n: number } | null = null;
  constructor(public pr: number, private max: number, private apply: () => void, private min = 0.7) {}
  /** Đo nhịp màn hình lúc chưa vẽ gì: khi đó khung nào cũng kịp. */
  async measure() {
    const t: number[] = []; await Promise.race([new Promise<void>(ok => { const f = (n: number) => { t.push(n); t.length < 16 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); }), new Promise(r => setTimeout(r, 500))]);
    const d = t.slice(1).map((x, i) => (x - t[i]) / 1000).sort((a, b) => a - b); if (d.length > 8) this.beat = Math.min(1 / 30, Math.max(1 / 250, d[d.length >> 1]));
  }
  /** Chọn độ nét lúc mới vào theo thời gian vẽ thử một khung (giây), khỏi phải khựng dần rồi mới hạ. */
  guess(cost: number) { const k = cost / (this.beat * 0.9); if (k > 1) this.set(this.pr / Math.sqrt(k)); }
  /** `raw`: giây kể từ khung trước. Trả về bước thời gian đã khử rung: khung đúng nhịp thì tính tròn nhịp. */
  tick(raw: number) {
    const g = this.gaps, b = this.beat; this.hold -= raw; if (raw < 0.1) g.push(raw); else g.length = 0;
    if (g.length >= 100) this.judge(g.sort((x, y) => x - y));
    const n = Math.max(1, Math.round(raw / b)); return Math.abs(raw - n * b) < 0.25 * b ? n * b : raw;
  }
  private judge(g: number[]) {
    const mid = g[50], even = g[85] - g[15] < mid * 0.15, late = g.filter(x => x > this.beat * 1.5).length; g.length = 0;
    // màn hình nhanh hơn đã tưởng: phải là số đông các khung và hai lượt liền, chứ một khung trễ kéo theo một khung sớm thì không tính
    this.quick = mid < this.beat * 0.8 ? this.quick + 1 : 0; if (this.quick >= 2) { this.beat = mid; this.quick = 0; return; }
    if (this.trial && --this.trial.n <= 0) { const t = this.trial; this.trial = null; if (late > t.late * 0.75) { this.set(t.pr); this.hold = 45; } }
    this.stiff = this.hold > 0 && even && mid > this.beat * 1.5 ? this.stiff + 1 : 0; if (this.stiff >= 3) { this.beat = mid; this.stiff = this.hold = 0; return; } // chậm đều tăm tắp mà hạ nét không đỡ: cửa sổ vừa sang màn hình khác nhịp
    this.calm = late < 2 ? this.calm + 1 : 0;
    if (late > 7 && this.hold <= 0 && this.pr > this.min) { this.trial ??= { pr: this.pr, late, n: 2 }; this.roof = this.pr; this.set(this.pr * Math.min(0.93, Math.max(0.8, Math.sqrt(this.beat / mid)))); }
    else if (this.calm >= 6 && this.pr < this.max) { const to = Math.min(this.max, this.pr + 0.05); if (to < this.roof - 0.01 || this.calm >= 40) { this.calm = 0; if (to >= this.roof) this.roof = Infinity; this.set(to); } }
  }
  private set(pr: number) { this.pr = Math.min(this.max, Math.max(this.min, pr)); this.apply(); }
}
