/** Giữ nhịp theo đúng màn hình đang dùng (60, 100, 120 Hz…): đếm xem bao nhiêu khung lỡ nhịp; lỡ nhiều thì vẽ nhỏ lại một nấc, thong thả đủ lâu thì thử nâng lên. */
export class Pace {
  /** Khoảng cách giữa hai lần màn hình làm mới (giây). */
  beat = 1 / 60;
  private gaps: number[] = []; private bad = 0; private calm = 0; private roof = Infinity; private roofT = 0; private mid = 0; private futile = 0;
  constructor(public pr: number, private max: number, private apply: () => void) {}
  /** Đo nhịp màn hình lúc chưa vẽ gì: khi đó khung nào cũng kịp. */
  async measure() {
    const t: number[] = []; await Promise.race([new Promise<void>(ok => { const f = (n: number) => { t.push(n); t.length < 16 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); }), new Promise(r => setTimeout(r, 500))]);
    const d = t.slice(1).map((x, i) => (x - t[i]) / 1000).sort((a, b) => a - b); if (d.length > 8) this.beat = Math.min(1 / 30, Math.max(1 / 250, d[d.length >> 1]));
  }
  /** `raw`: giây kể từ khung trước. Trả về bước thời gian đã khử rung: khung đúng nhịp thì tính tròn nhịp. */
  tick(raw: number) {
    const g = this.gaps, b = this.beat; this.roofT -= raw; if (raw < 0.1) g.push(raw); else g.length = this.bad = 0;
    if (g.length >= 100) this.judge(g.sort((x, y) => x - y));
    const n = Math.max(1, Math.round(raw / b)); return Math.abs(raw - n * b) < 0.25 * b ? n * b : raw;
  }
  private judge(g: number[]) {
    if (g[10] < this.beat * 0.8) this.beat = g[10]; const late = g.filter(x => x > this.beat * 1.5).length, mid = g[50]; g.length = 0;
    this.bad = late > 6 ? this.bad + 1 : Math.max(0, this.bad - 1); this.calm = late < 2 ? this.calm + 1 : 0;
    if (this.bad >= 2) {
      // đã vẽ nhỏ lại mà nhịp vẫn y nguyên thì không phải do máy chậm: cửa sổ vừa sang màn hình khác nhịp
      this.futile = this.mid && Math.abs(mid / this.mid - 1) < 0.04 && mid > this.beat * 1.5 ? this.futile + 1 : 0; this.mid = mid; this.bad = 0;
      if (this.futile >= 2) { this.beat = mid; this.futile = this.mid = 0; this.set(this.max); } else if (this.pr > 0.7) { this.roof = this.pr; this.roofT = 60; this.set(this.pr - 0.1); }
    } else if (this.calm >= 8 && this.pr < this.max && (this.pr + 0.1 < this.roof - 0.01 || this.roofT < 0)) { this.calm = 0; this.set(this.pr + 0.1); }
  }
  private set(pr: number) { this.pr = Math.min(this.max, Math.max(0.7, pr)); this.apply(); }
}
