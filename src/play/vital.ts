import { save } from './save';
import type { Player } from '../player/controller';

/** Khí huyết theo cảnh giới, và chưởng nặng gấp mấy so với Luyện Khí. */
export const BODY = [{ hp: 100, might: 1 }, { hp: 170, might: 1.7 }, { hp: 280, might: 3 }, { hp: 460, might: 5 }, { hp: 760, might: 8.5 }, { hp: 1250, might: 14 }, { hp: 2000, might: 22 }, { hp: 3200, might: 35 }, { hp: 5000, might: 54 }, { hp: 8000, might: 84 }];
/** `calm`: mấy giây không trúng đòn thì bắt đầu hồi; `heal`: mỗi giây hồi mấy phần; `safe`: vừa trúng xong thì mấy giây không trúng thêm; `stay`: gượng dậy với mấy phần khí huyết. */
export const VITAL = { calm: 4, heal: 0.06, sit: 0.2, safe: 0.8, stay: 0.7 };

/** Khí huyết của người chơi. Đang lướt thì đòn nào cũng xuyên qua. */
export class Vital {
  hp = BODY[0].hp; private quiet = 9; private safe = 0;
  constructor(private player: Player) { this.hp = this.max; }
  get max() { return BODY[Math.min(save.realm, BODY.length - 1)].hp; }
  /** Hồng Lăng chỉ điểm: còn mấy giây kiếm ý, trong lúc ấy đòn nào cũng nặng thêm một phần tư. */ edge = 0; /** Phúc duyên của bốn cao nhân, còn mấy giây: pháp thuật hồi nhanh, đỡ bớt đòn và tự lành, sét theo chưởng. */ swift = 0; ward = 0; bolt = 0;
  /** Phúc lành của linh thú đi cùng. Đang tỉ thí thì thôi: thắng thua là chuyện của hai người. */ kin: { readonly aid: { might?: number; guard?: number; haste?: number }; rise(): boolean } | null = null; private get aid() { return this.mercy > 0 ? {} : (this.kin?.aid ?? {}); }
  get might() { return BODY[Math.min(save.realm, BODY.length - 1)].might * (this.edge > 0 ? 1.25 : 1) * (this.aid.might ?? 1); }
  get part() { return Math.max(0, this.hp / this.max); }
  get dodging() { return this.player.dash > 0; }
  /** Đang tỉ thí điểm tới là dừng: trúng đòn gì cũng còn lại từng này phần khí huyết. */ mercy = 0;
  /** Gọi khi một đòn sắp đánh gục người chơi. Đang giấu tu vi thì chân thân đỡ thay rồi trả về true, xem `src/play/hide.ts`. */ guard: (() => boolean) | null = null;
  /** Trúng một đòn; trả về 'miss' khi né được, 'ward' khi chân thân đỡ thay, 'down' khi gục. */
  hurt(n: number): 'miss' | 'hit' | 'ward' | 'down' {
    if (this.dodging || this.safe > 0 || this.hp <= 0) return 'miss'; if (this.mercy > 0) n = Math.min(n, Math.max(0, this.hp - this.max * this.mercy));
    n *= (this.ward > 0 ? 0.67 : 1) * (this.aid.guard ?? 1); if (n >= this.hp && this.guard?.()) { this.safe = VITAL.safe * 2; return 'ward'; } if (n >= this.hp && !this.mercy && this.kin?.rise()) { this.hp = this.max * 0.5; this.safe = 2.5; this.quiet = 0; return 'ward'; } this.hp -= n; this.quiet = 0; this.safe = VITAL.safe; return this.hp <= 0 ? 'down' : 'hit';
  }
  revive() { this.hp = this.max * VITAL.stay; this.safe = 3; this.quiet = 9; }
  full() { this.hp = this.max; }
  /** Hồi thêm `k` phần máu. */
  heal(k: number) { if (this.hp > 0) this.hp = Math.min(this.max, this.hp + this.max * k); }
  step(dt: number) { this.safe -= dt; this.edge = Math.max(0, this.edge - dt); this.swift = Math.max(0, this.swift - dt); this.bolt = Math.max(0, this.bolt - dt); if (this.ward > 0) { this.ward = Math.max(0, this.ward - dt); if (this.hp > 0) this.hp += this.max * 0.012 * dt; } this.player.gift.haste = (this.swift > 0 ? 1.5 : 1) * (this.aid.haste ?? 1); if ((this.quiet += dt) > VITAL.calm && this.hp > 0) this.hp = Math.min(this.max, this.hp + this.max * (this.player.sitting ? VITAL.sit : VITAL.heal) * dt); if (this.hp > this.max) this.hp = this.max; }
}
