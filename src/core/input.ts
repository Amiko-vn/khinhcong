/** Bàn phím + chuột. Khoá chuột nếu trình duyệt cho phép, nếu không thì giữ chuột trái để xoay. */
export class Input {
  down = new Set<string>();
  private pressed = new Set<string>();
  mx = 0; my = 0; wheel = 0;
  active = false;
  /** Khi mở bảng chỉnh: thả chuột ra, kéo để xoay thay vì khoá. */
  free = false;
  private dragging = false; private clickT = 0; private moved = 0;
  onLockLost: () => void = () => {};

  constructor(private el: HTMLElement) {
    addEventListener('keydown', e => {
      if (!this.active) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    addEventListener('keyup', e => this.down.delete(e.code));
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
    document.addEventListener('pointerlockchange', () => { if (!this.locked && this.active && !this.free) this.onLockLost(); });
  }
  get locked() { return document.pointerLockElement === this.el; }
  lock() { try { (this.el.requestPointerLock() as any)?.catch?.(() => {}); } catch { /* không hỗ trợ: dùng kéo chuột */ } }
  hit(code: string) { return this.pressed.has(code); }
  held(...c: string[]) { return c.some(k => this.down.has(k)); }
  axis() {
    return {
      f: (this.held('KeyW', 'ArrowUp') ? 1 : 0) - (this.held('KeyS', 'ArrowDown') ? 1 : 0),
      r: (this.held('KeyD', 'ArrowRight') ? 1 : 0) - (this.held('KeyA', 'ArrowLeft') ? 1 : 0),
    };
  }
  endFrame() { this.pressed.clear(); this.mx = this.my = this.wheel = 0; }
}
