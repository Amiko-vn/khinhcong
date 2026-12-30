import type { Sound } from '../core/audio';
import type { Tuning } from './tuning';

/** Mã để chơi thử cho nhanh: gõ mã nào thì được thêm bấy nhiêu tu vi. Thêm mã mới thì thêm vào đây; chỉ dùng chữ cái không dấu, vì bộ gõ tiếng Việt kiểu VNI biến chữ số thành dấu. */
export const CODES: Record<string, number> = { TUVI: 1000 };

/** Bỏ dấu, khoảng trắng và chữ hoa chữ thường, để bộ gõ tiếng Việt có tự thêm dấu thì mã vẫn đúng. */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/[^a-z0-9]/gi, '').toUpperCase();
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export interface Hooks { sound: Sound; tuning: Tuning; /** Nhận số tu vi của mã; trả về có thêm được không, và lời báo. */ use: (gain: number) => [boolean, string]; /** Cảnh giới và tu vi đang có. */ state: () => { title: string; power: string; part: number } }

/** Trang Cài đặt, thay chỗ bảng mở đầu: phiếu nhập mã, rồi các mục cài đặt. */
export class Setup {
  open = false;
  private sync: (() => void)[] = [];
  constructor(private on: Hooks) {
    const form = $<HTMLFormElement>('code'), box = $<HTMLInputElement>('code-box'), say = $('code-say'), stamp = $('code-stamp');
    form.onsubmit = e => { // nhập đúng thì chữ được bôi sẵn: nhấn Enter lần nữa là dùng tiếp, gõ mã khác thì đè lên
      e.preventDefault(); const key = plain(box.value), gain = CODES[key], [good, word] = gain ? on.use(gain) : [false, key ? 'Mã này không đúng, bạn xem lại nhé' : 'Gõ mã vào phiếu rồi bấm Nhận'];
      say.textContent = word; say.classList.toggle('good', good); stamp.classList.remove('on'); if (good) { void stamp.offsetWidth; stamp.classList.add('on'); } this.stand(); box.focus(); box.select();
    };
    box.oninput = () => { stamp.classList.remove('on'); say.textContent = ''; };
    this.flip('Âm thanh', () => !on.sound.muted, () => on.sound.toggle()); this.flip('Bảng phím lúc chơi', () => !$('keys').classList.contains('off'), () => $('keys').classList.toggle('off'));
    $('opts').append(on.tuning.row('sens', false), on.tuning.row('blur', false));
  }
  show(open: boolean) {
    this.open = open; $('home').hidden = open; $('setup').hidden = !open; if (!open) return;
    $('menu').scrollTop = 0; $('code-stamp').classList.remove('on'); $('code-say').textContent = ''; $('s-go').textContent = $('go').textContent; this.sync.forEach(f => f()); this.stand(); $('code-box').focus();
  }
  private stand() { const s = this.on.state(); $('s-realm').textContent = s.title; $('s-power').textContent = s.power; $('s-fill').style.width = `${s.part * 100}%`; }
  /** Một công tắc bật tắt. */
  private flip(name: string, get: () => boolean, turn: () => void) {
    const l = document.createElement('button'), n = document.createElement('span'), t = document.createElement('i'), o = document.createElement('output'); l.type = 'button'; l.className = 'flip'; l.setAttribute('role', 'switch'); n.textContent = name; l.append(n, t, o);
    const f = () => { l.setAttribute('aria-checked', String(get())); o.textContent = get() ? 'Bật' : 'Tắt'; }; l.onclick = () => { turn(); f(); }; this.sync.push(f); $('opts').append(l);
  }
}
