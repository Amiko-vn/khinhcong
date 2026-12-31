import { Pad } from './pad';

/** Phím theo vị trí trên bàn phím; bộ gõ nào không báo vị trí thì suy từ chữ. */
const name = (e: KeyboardEvent) => (e.code === 'IntlBackslash' ? 'Backquote' /* bàn phím châu Âu trên máy Mac */ : e.code) || (e.key === ' ' ? 'Space' : /^[a-z]$/i.test(e.key) ? `Key${e.key.toUpperCase()}` : e.key);
/** Bàn phím + chuột + tay cầm. Khoá chuột nếu trình duyệt cho phép, nếu không thì giữ chuột trái để xoay. */
export class Input {
  down = new Set<string>();
  private pressed = new Set<string>();
  mx = 0; my = 0; wheel = 0;
  active = false;
  /** Khi mở bảng chỉnh: thả chuột ra, kéo để xoay thay vì khoá. */
  free = false;
  private dragging = false; private clickT = 0; private moved = 0;
  onLockLost: () => void = () => {};
  readonly pad = new Pad();
  /** Người chơi vừa đổi giữa tay cầm và bàn phím, chuột. */
  onDevice: () => void = () => {};
  /** Nút tay cầm nhấn lúc không ở trong màn chơi. */
  onMenu: (code: string) => void = () => {};
  onPadLost: () => void = () => {};
  /** Tay cầm mà trình duyệt không biết sơ đồ nút. */
  onPadOdd: (id: string) => void = () => {};

  constructor(private el: HTMLElement) {
    // phím đang giữ được ghi lại cả lúc còn ở bảng mở đầu hay đang tạm dừng: vào game là đi ngay, khỏi đợi máy lặp phím
    addEventListener('keydown', e => {
      this.desk();
      const c = name(e); if (e.metaKey || e.ctrlKey) { this.down.clear(); return; } // giữ Cmd thì máy Mac không báo lúc nhả các phím khác
      if (c.startsWith('Arrow') && e.target instanceof HTMLInputElement) return; // đang chỉnh thanh trượt bằng phím mũi tên
      if (!e.repeat && this.active) this.pressed.add(c); this.down.add(c);
      if (this.active && /^(Key.|Digit[0-9]|Minus|Equal|Backquote|Arrow.*|Space|Tab)$/.test(c)) e.preventDefault(); // ô tìm nhanh hay thanh cuộn của trình duyệt đừng giành phím của game
    }, true);
    addEventListener('mousedown', () => this.desk(), true); addEventListener('mousemove', e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3 && performance.now() - this.pad.usedAt > 500) this.desk(); }, true); // bàn rung làm chuột nhích thì chưa tính
    addEventListener('keyup', e => this.down.delete(name(e)), true);
    addEventListener('blur', () => this.down.clear());
    el.addEventListener('mousedown', e => {
      if (!this.active) return;
      if (e.button === 2) this.pressed.add('Mouse2');
      if (e.button === 0) { if (this.locked) this.pressed.add('Mouse0'); this.dragging = true; this.clickT = this.locked ? 0 : performance.now(); this.moved = 0; if (!this.locked && !this.free) this.lock(); }
    });
    addEventListener('mouseup', e => {
      // không khoá được chuột: bấm nhanh là đánh, giữ rồi kéo là xoay camera
      if (e.button === 0 && this.dragging && this.active && !this.locked && this.clickT && performance.now() - this.clickT < 260 && this.moved < 6) this.pressed.add('Mouse0');
      this.dragging = false;
    });
    addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => {
      if (!this.active || !(this.locked || this.dragging)) return;
      // vài trình duyệt thỉnh thoảng bắn ra bước nhảy chuột khổng lồ
      if (Math.abs(e.movementX) > 350 || Math.abs(e.movementY) > 350) return;
      this.moved += Math.abs(e.movementX) + Math.abs(e.movementY); this.mx += e.movementX; this.my += e.movementY;
    });
    addEventListener('wheel', e => { if (this.active) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { if (this.locked) { if (this.free) this.release(); return; } if (this.asked) { this.asked = false; return; } if (this.active && !this.free) this.onLockLost(); });
  }
  private desk() { if (this.pad.on) { this.pad.on = false; this.onDevice(); } }
  /** Đọc tay cầm; gọi một lần đầu mỗi khung hình, cả lúc đang ở bảng mở đầu. */
  poll() {
    const was = this.pad.on, name = this.pad.label('Space'), { fresh, lost } = this.pad.poll(performance.now()), play = this.active;
    if (this.pad.on !== was || this.pad.label('Space') !== name) this.onDevice();
    if (this.pad.odd) { this.onPadOdd(this.pad.odd); this.pad.odd = ''; }
    if (lost) this.onPadLost(); else for (const c of fresh) if (play) this.pressed.add(c); else this.onMenu(c);
  }
  /** Tự thả chuột để bấm vào bảng. Tin báo của trình duyệt tới muộn một nhịp, nên phải nhớ là do mình thả, kẻo tưởng người chơi bỏ đi mà tạm dừng. */
  release() { if (this.locked) { this.asked = true; document.exitPointerLock(); } }
  private asked = false;
  get locked() { return document.pointerLockElement === this.el; }
  lock() { try { (this.el.requestPointerLock() as any)?.catch?.(() => {}); } catch { /* không hỗ trợ: dùng kéo chuột */ } }
  hit(code: string) { return this.pressed.has(code); }
  /** Nhận lấy một phím vừa nhấn, không cho việc khác dùng nữa. */
  take(code: string) { return this.pressed.delete(code); }
  /** Chạm rồi nhả ngay trong một khung hình vẫn tính là có bấm. */
  held(...c: string[]) { return c.some(k => this.down.has(k) || this.pressed.has(k) || this.pad.down.has(k)); }
  /** Hướng đi: phím cho -1, 0, 1; cần trái cho cả khoảng giữa. */
  axis() {
    const s = this.pad.left; if (s.m > 0) return { f: -s.y, r: s.x };
    return {
      f: (this.held('KeyW', 'ArrowUp') ? 1 : 0) - (this.held('KeyS', 'ArrowDown') ? 1 : 0),
      r: (this.held('KeyD', 'ArrowRight') ? 1 : 0) - (this.held('KeyA', 'ArrowLeft') ? 1 : 0),
    };
  }
  endFrame() { this.pressed.clear(); this.mx = this.my = this.wheel = 0; }
}
