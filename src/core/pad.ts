/** Nút trên tay cầm (thứ tự chuẩn của trình duyệt) ứng với phím nào của game. Đổi nút thì sửa ở đây, nhãn trên màn hình tự theo. */
export const PAD: Record<number, string> = {
  0: 'Space', 1: 'KeyQ', 2: 'KeyJ', 3: 'KeyE', 4: 'KeyC', 5: 'KeyF', 6: 'PadGlide', 7: 'ShiftLeft', 8: 'PadBack', 9: 'PadStart',
  10: 'KeyB', 11: 'KeyV', 12: 'Digit1', 13: 'KeyG', 14: 'Digit2', 15: 'Digit3',
};
/** Đang giữ nút lượn thì chữ thập đổi sang ba pháp thuật cao nhất và gọi Pháp Tướng; nhấn cần, nút bản đồ là ba bí thuật còn lại, nút tạm dừng là giấu tu vi. */
const SHIFT: Record<string, string> = { Digit1: 'Digit6', Digit2: 'Digit4', Digit3: 'Digit5', KeyG: 'KeyX', KeyB: 'Digit7', KeyV: 'Digit8', PadBack: 'Digit9', PadStart: 'KeyL' };
/** Có linh thú rồi thì giữ nút lượn rồi bấm nút này là gọi tuyệt kỹ của nó, giữ lâu hơn thì mở bảng linh thú. */
const PET = 'KeyJ', HOLD = 420;
/** Bốn bí thuật của bốn cảnh giới cao nhất: giữ nút lượn rồi nhấn nút này; chưa tới cảnh giới ấy thì nút vẫn làm việc cũ. */
const LATE: Record<string, [string, number]> = { KeyC: ['Digit0', 6], KeyF: ['Minus', 7], KeyQ: ['Equal', 8], KeyE: ['Backquote', 9] };
/** Tên nút in trên từng loại tay cầm, cùng thứ tự với `PAD`. */
const REST = ['L3', 'R3', '↑', '↓', '←', '→'], NAMES = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', ...REST],
  sony: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', ...REST],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', ...REST],
};
const kindOf = (id: string): keyof typeof NAMES => (/054c|sony|playstation|dualshock|dualsense|^wireless controller/i.test(id) ? 'sony' : /057e|nintendo|joy-con|^pro controller/i.test(id) ? 'nintendo' : 'xbox');
/** Cần nào cũng lệch tâm chút ít: bỏ khoảng chết ở giữa rồi giãn phần còn lại ra đủ 0 tới 1, giữ nguyên hướng đẩy. */
const DEAD = 0.16, FULL = 0.94;
const stick = (x = 0, y = 0) => { const l = Math.hypot(x, y), m = Math.min(1, Math.max(0, (l - DEAD) / (FULL - DEAD))); return m > 0 ? { x: (x / l) * m, y: (y / l) * m, m } : { x: 0, y: 0, m: 0 }; };

/** Đọc tay cầm mỗi khung hình. Trình duyệt chỉ cho thấy tay cầm sau khi người chơi nhấn một nút. */
export class Pad {
  /** Đang chơi bằng tay cầm (thứ được động tới sau cùng), để hiện đúng tên nút. */
  on = false; down = new Set<string>(); left = stick(); right = stick();
  /** Tay cầm có tín hiệu nhưng trình duyệt không biết sơ đồ nút. */
  odd = ''; usedAt = -1e9; /** Cảnh giới của người chơi. */ rank = 0;
  /** Đã có linh thú theo chưa. */ pet = false; private petT = 0;
  private id = -1; private kind: keyof typeof NAMES = 'xbox'; private nav = '';

  label(code: string): string { if (code === 'KeyY' || code === 'KeyN') return `${code === 'KeyN' ? 'giữ ' : ''}${this.label('PadGlide')}+${this.label(PET)}`; const base = Object.keys(SHIFT).find(k => SHIFT[k] === code) ?? Object.keys(LATE).find(k => LATE[k][0] === code); if (base) return `${this.label('PadGlide')}+${this.label(base)}`; const i = Object.keys(PAD).find(k => PAD[+k] === code); return i ? NAMES[this.kind][+i] : code; }
  /** Trả về các nút vừa nhấn; `lost`: tay cầm đang dùng bị rút hay hết pin. */
  poll(now: number) {
    let all: (Gamepad | null)[] = []; try { all = navigator.getGamepads?.() ?? []; } catch { /* trang nhúng bị chặn quyền */ }
    let g: Gamepad | null = null; const fresh: string[] = [];
    for (const p of all) {
      if (!p?.connected) continue; const press = p.buttons.some(b => b.pressed && b.value > 0.3);
      if (p.mapping !== 'standard') { if (press) this.odd = p.id; continue; } // chuột, bàn phím lạ cũng có khi tự xưng là tay cầm, trục kẹt cứng một bên
      const busy = press || stick(p.axes[0], p.axes[1]).m > 0.3 || stick(p.axes[2], p.axes[3]).m > 0.3;
      if (p.index === this.id) g = p; if (busy) { this.usedAt = now; this.on = true; if (p.index !== this.id && !(g && this.down.size)) { g = p; this.id = p.index; this.kind = kindOf(p.id); } }
    }
    if (!g) { const lost = this.on && this.id >= 0; this.id = -1; this.on = false; this.down.clear(); this.left = stick(); this.right = stick(); this.nav = ''; return { fresh, lost }; }
    this.left = stick(g.axes[0], g.axes[1]); this.right = stick(g.axes[2], g.axes[3]);
    for (const i in PAD) {
      const c = PAD[i], b = g.buttons[i], was = this.down.has(c), is = !!b && Math.max(b.value, +b.pressed * 0.3) > (was ? 0.2 : 0.35) /* cò bóp dần: nhấn và nhả ở hai mức khác nhau cho khỏi chập chờn */;
      if (is && !was) { this.down.add(c); if (c === PET && this.pet && this.down.has('PadGlide')) { this.petT = now; continue; } const late = LATE[c]; fresh.push(this.down.has('PadGlide') ? (late && this.rank >= late[1] ? late[0] : SHIFT[c] ?? c) : c); } else if (!is && was) { this.down.delete(c); if (c === PET && this.petT) { this.petT = 0; fresh.push('KeyY'); } }
    }
    if (this.petT && now - this.petT > HOLD) { this.petT = 0; fresh.push('KeyN'); }
    const nav = this.left.y < -0.6 ? 'NavUp' : this.left.y > 0.6 ? 'NavDown' : Math.abs(this.left.y) < 0.35 ? '' : this.nav; if (nav && nav !== this.nav) fresh.push(nav); this.nav = nav;
    return { fresh, lost: false };
  }
}
