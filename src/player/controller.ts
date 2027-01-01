import * as THREE from 'three';
import type { Hit, World } from '../world/world';
import type { Input } from '../core/input';
import { UPDRAFTS } from '../world/environment';
import { clamp, damp, mix, sstep } from '../core/noise';
import { cycleTime, PICK } from './motion';
import { LUNGE, lungeAt, PALMS, RITES, SPELLS, type PalmKind } from './palm';
import { seaAt } from '../world/wild/regions';

const V = THREE.Vector3;
export type Mode = 'ground' | 'air' | 'glide' | 'dive' | 'wall' | 'sword' | 'fly';
export type Ev = 'jump' | 'air1' | 'air2' | 'air3' | 'dash' | 'leap' | 'land' | 'hardland' | 'step' | 'kick' | 'tree' | 'splash' | 'drown' | 'empty' | 'vault' | 'glide' | 'eave' | `palm${PalmKind}` | `hit${PalmKind}` | 'lunge' | 'sit' | 'rise' | 'mount' | 'unmount' | 'soar' | 'sealed' | 'cooling';

/** Mọi con số quyết định cảm giác bay nằm ở đây. */
export const TUNE = {
  walk: 1.55, run: 7.4, sprint: 17, sprintRamp: 1.1,
  gravityUp: 21, gravityDown: 26, gravityHold: 15,
  jump: 11.5, airJump: [13.5, 15.5, 18], airPush: 4.5,
  dashSpeed: 44, dashTime: 0.36, dashExit: 29, /** Lướt né dưới đất: nhanh lúc đầu, lúc cuối (m/s), và mấy giây. */ dodge: [27, 8, 0.32],
  leapUp: 31, leapForward: 33,
  glideSink: 0.085, glideMin: 9, glideTurn: 2.3, glideThrust: 2.9, glideDrag: 0.0042,
  wallSpeed: 11.5, diveAccel: 46, diveMax: 62,
  /** Ngự kiếm: bay thong thả, bay nhanh (Shift), lùi, lên xuống bằng phím, tốc độ bẻ lái, tầm cao nhất. */
  sword: { cruise: 24, fast: 42, back: 6, climb: 13, turn: 2.7, top: 2400 },
  /** Ngự không (Nguyên Anh): bay thong thả, bay nhanh (Shift), lên xuống bằng phím, cú vọt lúc nhấn Shift và tốc độ còn lại sau cú vọt, tầm cao nhất, khí hồi mỗi giây. */
  fly: { cruise: 21, fast: 50, climb: 14, zip: [66, 46], top: 2400, regen: 12 },
  qi: { airJump: 7, dash: 14, dodge: 9, leap: 30, glide: 2.6, wall: 13, water: 11, regen: 42, updraft: 45, /** Ngự kiếm mỗi giây: đứng lơ lửng, bay, bay nhanh. */ sword: [0.7, 2.5, 5.5] },
};
/** Hệ số người chơi tự chỉnh (phím T). 1 là mặc định. */
export const FEEL = { jump: 1, float: 1, glide: 1, turn: 1, dash: 1, leap: 1, qi: 1, blur: 1, sens: 1, stick: 1 };
export type Feel = typeof FEEL;
/** Vận tốc bật để độ cao chỉ phụ thuộc `k`, còn `float` chỉ kéo dài thời gian trên không. */
const hop = (k: number) => Math.sqrt(k / FEEL.float);
const R = 0.36, HGT = 1.74;

/** Một điểm trên đường nhào: chỗ, lúc nào tới (giây), vận tốc lúc đi qua. */
interface Knot { p: THREE.Vector3; t: number; v: THREE.Vector3 }
/** Chỗ trên đường trơn đi qua các điểm `way` lúc `t`. */
function along(way: Knot[], t: number, to: THREE.Vector3) {
  let i = 0; while (i < way.length - 2 && t > way[i + 1].t) i++; const a = way[i], b = way[i + 1], h = b.t - a.t, k = clamp((t - a.t) / h, 0, 1), q = k * k, c = q * k;
  return to.set(0, 0, 0).addScaledVector(a.p, 2 * c - 3 * q + 1).addScaledVector(a.v, (c - 2 * q + k) * h).addScaledVector(b.p, 3 * q - 2 * c).addScaledVector(b.v, (c - q) * h);
}
export class Player {
  pos = new V(); vel = new V();
  yaw = 0; mode: Mode = 'air'; grounded = false; onWater = false;
  qi = 100; jumps = 0; speed = 0; sprint = 0;
  dash = 0; dashDir = new V(); boost = 0; private dashLen = 0.36; /** Chỗ đứng lúc bắt đầu lướt. */ dashFrom = new V(); /** Chỗ kẻ địch đang giao chiến; có thì Shift dưới đất là một bước lướt né. */ duel: THREE.Vector3 | null = null;
  /** Góc còn phải quay tới hướng muốn đi: đầu và vai dùng để quay trước thân. */
  steer = 0; yawRate = 0; /** Đang bẻ lái lúc lượn: tốc độ quay mà người chơi muốn (radian/giây, dương là sang trái); người nghiêng theo ý định này trước khi đường bay kịp cong. */ helm = 0; /** Phím tới (1), lui (-1) đang giữ. */ urge = 0; /** Người chơi đang giữ phím di chuyển. */ going = false; glidePitch = 0; wallN = new V(); wallSide = 0; /** Hướng đang muốn chạy trên vách. */ wallDir = new V(0, 1, 0);
  landT = 0; airT = 0; inUpdraft = false; safe = new V(); safeYaw = 0;
  /** Thế chưởng đang ra (0 là không) và thời gian từ lúc bắt đầu. */
  palm: PalmKind | 0 = 0; palmT = 0; palmDir = new V(0, 0, 1); private palmBuf: PalmKind | 0 = 0; private palmWait = 0; private combo = 0; private hang = 0; private stuck = 0; /** Chỗ vừa trèo mà vướng trần, và còn nhớ nó bao lâu. */ private balk = new V(); private balkT = 0; /** Chỗ bắt đầu trèo lần gần nhất, và đã bị gầm khoét hất ra ở đó mấy lần liền. */ private foot = new V(); private slips = 0;
  /** Đang đi bộ thong thả (phím Z để đổi). */
  walk = false;
  /** Đang nhào qua mép mái, hoặc nhún nhảy lên bệ (`v`: tốc độ chạy giữ lại lúc đáp), theo quỹ đạo định sẵn. */
  arc: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; t: number; T: number; v?: number; /** Có thì đi theo đường trơn qua các điểm này. */ way?: Knot[]; grip?: THREE.Vector3 } | null = null;
  groundN = new V(0, 1, 0); private ceil = false; private bump = false; private arcCool = 0;
  /** Trên dốc, đáy viên nang nổi cao hơn mặt đất một chút; hình vẽ hạ xuống đúng khoảng này. */
  lift = 0;
  /** Còn bao lâu nữa thì chạm đất nếu cứ bay thế này (giây): để chân kịp vươn ra đón. */
  eta = 9;
  events: Ev[] = [];
  /** Cảnh giới cho thêm: `cost` hao khí bao nhiêu phần, `water` riêng lúc đạp nước, `dash` lướt dài gấp mấy, `leap` đại khinh công cao gấp mấy, `palm` chưởng mạnh gấp mấy. Đặt ở `src/play/realm.ts`. */
  gift = { cost: 1, water: 1, dash: 1, leap: 1, palm: 1, /** Dùng được mấy pháp thuật (phím 1 tới 5). */ arts: 1, /** Cảnh giới thứ mấy, từ 0: quyết định trang phục, màu khí, số dấu tay. */ rank: 0, /** Ngự kiếm hao khí bao nhiêu phần, bay nhanh gấp mấy. */ sword: [1, 1], /** Ngự không được: bay hẳn, không rơi. */ fly: false, /** Đạp hư: cú lướt nhanh gấp mấy; ngự không nhanh gấp mấy. */ blink: 1, soar: 1, /** Pháp thuật hồi nhanh gấp mấy. */ haste: 1 }; /** Mỗi pháp thuật còn mấy giây mới hồi chiêu. */ cool = SPELLS.map(() => 0); /** Hồi chiêu của bốn bí thuật, theo thứ tự `RITES`. */ wane = RITES.map(() => 0);
  /** Đang tĩnh toạ (phím G). */
  sitting = false; /** Đang cúi xuống hái hoặc gieo: còn bao nhiêu giây, và hướng tới cây. */ pick = 0; private pickYaw = 0;
  /** Đang ở màn tập: học lượn như người mới, chưa ngự không. */ novice = false;
  /** Còn đang ngự không, dù vừa lướt hay phóng vút lên: hết đà thì lại bay tiếp chứ không rơi. */ aloft = false; /** Bay nhanh tới đâu, 0 là lơ lửng, 1 là xé gió: càng nhanh thì A D càng là bẻ lái chứ không dạt ngang. */ wing = 0; private zip = [0, 0];
  get skyborne() { return this.gift.fly && !this.novice; }
  /** Đang bay trong hàng của một đội ngự kiếm: chỗ dành cho mình, vận tốc của chỗ ấy, hướng bay, và cả đội đang rẽ nhanh cỡ nào (rad/s). Nhấn bất kỳ phím lái nào thì rời hàng ngay. */
  flock: { p: THREE.Vector3; v: THREE.Vector3; yaw: number; turn: number; /** Vừa vào hàng thì bắt nhịp nhẹ, rồi mới giữ chặt chỗ. */ ease?: number } | null = null; /** Đang bẻ lái, lên xuống, hãm hay vọt: lúc ấy không mời vào hàng. */ steering = false;
  /** Có người đỡ lấy giữa trời: khí hồi tới mức này và phi kiếm lại ở dưới chân. */
  buoy(qi: number) { this.qi = Math.max(this.qi, qi); if (this.mode !== 'sword' && this.mode !== 'fly') { this.vel.y = Math.max(this.vel.y, -26); this.summon(); } }
  private get thrift() { return FEEL.qi * this.gift.cost; }
  private coyote = 0; private jumpBuf = 0; private dashBuf = 0; private spaceT = 0; private stepAcc = 0; private wallCool = 0; private noSnap = 0; private safeT = 0;
  private glideReady = false; private lastAir = new V();
  private seg = new THREE.Line3(); private box = new THREE.Box3(); private a = new V(); private b = new V(); private t = new V();

  constructor(readonly world: World) {}

  spawn(p: THREE.Vector3, yaw: number) {
    this.pos.copy(p); this.safe.copy(p); this.yaw = this.safeYaw = yaw;
    this.vel.set(0, 0, 0); this.qi = 100; this.jumps = 0; this.mode = 'air'; this.dash = 0; this.arc = null; this.palm = 0; this.sitting = false; this.pick = 0; this.aloft = false; this.wing = 0;
  }
  private emit(e: Ev) { this.events.push(e); }
  private spend(q: number) {
    q *= this.thrift;
    if (this.qi < q) { this.emit('empty'); return false; }
    this.qi -= q; return true;
  }

  update(dt: number, input: Input, camYaw: number, camPitch: number) {
    const ax = input.axis(), T = TUNE;
    const fwd = new V(Math.sin(camYaw), 0, Math.cos(camYaw)), right = new V(-fwd.z, 0, fwd.x);
    const wish = fwd.clone().multiplyScalar(ax.f).addScaledVector(right, ax.r);
    const moving = wish.lengthSq() > 0;
    this.tilt = Math.min(1, wish.length()); if (moving) wish.normalize();
    const look = new V(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch));
    this.jumpBuf -= dt; this.dashBuf -= dt; this.urge = Math.abs(ax.f) < 0.35 ? 0 : ax.f; this.going = moving; if (this.mode !== 'glide' && this.mode !== 'sword') this.helm = this.yawRate;
    const space = input.hit('Space'), hold = input.held('Space', 'PadGlide'), shift = input.held('ShiftLeft', 'ShiftRight');
    const dashKey = input.hit('ShiftLeft') || input.hit('ShiftRight');
    this.spaceT = hold ? this.spaceT + dt : 0;
    this.wallCool -= dt; this.balkT -= dt; this.curbT -= dt; this.noSnap -= dt; this.landT += dt; this.boost = Math.max(0, this.boost - dt * 1.6);
    const yaw0 = this.yaw; this.arcCool -= dt; if (input.hit('KeyZ')) this.walk = !this.walk;
    this.rest(input, moving, space);
    if (this.arc?.v && (space || ((input.hit('KeyF') || input.hit('Mouse2')) && this.qi >= T.qi.leap * this.thrift))) { this.arc = null; this.coyote = 0.1; } // đang nhún qua bậc mà bấm nhảy thì bật đi luôn từ đó, không đợi đáp xong
    if (this.arc) { if (this.arc.v) this.strike(dt, input, camYaw, camPitch); /* nhún qua bậc thì chưởng vẫn đi tiếp */ else this.palm = 0; if (space) this.jumpBuf = (1 - this.arc.t) * this.arc.T + 0.15; this.follow(dt); return; }
    this.strike(dt, input, camYaw, camPitch); if (input.hit('KeyB')) this.summon();

    // Đại khinh công: phóng vút theo hướng nhìn
    if ((input.hit('KeyF') || input.hit('Mouse2')) && this.spend(T.qi.leap)) {
      const d = moving ? wish : fwd;
      const far = FEEL.leap * this.gift.leap, lf = T.leapForward * Math.sqrt(FEEL.leap * mix(1, this.gift.leap, 0.4));
      this.vel.set(d.x * lf, (T.leapUp + Math.max(0, look.y) * 8) * hop(far), d.z * lf);
      this.leave(); this.jumps = 0; this.boost = 1; this.dash = 0; this.yaw = Math.atan2(d.x, d.z); this.glideReady = false; this.spaceT = 0;
      this.emit('leap');
    }

    if (this.mode === 'fly' && !this.skyborne) this.leave(); if (this.mode !== 'fly') this.wing = mix(this.wing, 0, damp(4, dt));
    if (this.aloft && this.mode === 'air' && this.dash <= 0 && this.vel.y < 8) this.mode = 'fly'; // hết đà lướt hay đà phóng thì về lại thế bay
    if (this.dash > 0) {
      this.dash -= dt;
      // bung hết lực nửa đầu, nửa sau thả dần để nối mượt sang bay thường
      const s = sstep(0.4, 1, 1 - Math.max(0, this.dash) / this.dashLen);
      this.vel.copy(this.dashDir).multiplyScalar(mix(this.zip[0], this.zip[1], s) * FEEL.dash);
      if (this.dash <= 0 && !this.aloft) this.vel.y = this.dashDir.y > 0 ? Math.max(this.vel.y, 3) : this.vel.y * 0.8;
      if (dashKey) this.dashBuf = 0.2;
      if (space && this.jumps < 3 && !this.aloft) { this.dash = 0; this.airJump(wish, moving); }
    } else if (this.mode === 'ground' && this.duel && dashKey && !this.onWater && this.spend(T.qi.dodge)) { // lướt né: theo hướng đang bấm, không bấm thì bật lùi khỏi kẻ địch
      const d = moving ? wish.clone() : this.pos.clone().sub(this.duel).setY(0); if (d.lengthSq() < 1e-4) d.copy(fwd).negate(); d.setY(0).normalize(); const ahead = this.world.raycast(this.pos.clone().addScaledVector(d, 2.6).setY(this.pos.y + 2.4), new V(0, -1, 0), 6); this.leave(); this.dashDir.set(d.x, 0.05 + (ahead ? clamp((ahead.point.y - this.pos.y) / 2.6, -0.5, 0.7) : 0), d.z).normalize(); /* men theo dốc */ this.dash = this.dashLen = T.dodge[2]; this.zip = [T.dodge[0], T.dodge[1]]; this.vel.copy(this.dashDir).multiplyScalar(this.zip[0] * FEEL.dash); this.yaw = Math.atan2(d.x, d.z); this.palm = 0; this.dashFrom.copy(this.pos); this.emit('dash');
    } else if (this.mode === 'ground') this.ground(dt, wish, moving, space, shift);
    else if (this.mode === 'wall') this.wall(dt, wish, moving, space, ax.r, right);
    else if (this.mode === 'sword') this.sword(dt, ax, camYaw, camPitch, +hold - +input.held('KeyC'), shift);
    else if (this.mode === 'fly') this.soar(dt, ax, fwd, right, camPitch, +hold - +input.held('KeyC'), shift, dashKey || this.dashBuf > 0);
    else {
      this.airT += dt; this.coyote -= dt;
      if ((dashKey || this.dashBuf > 0) && this.spend(T.qi.dash)) {
        const p = clamp(camPitch + 0.18, -0.9, 0.75);
        const d = moving && ax.f < 0.3 ? wish.clone() : new V(fwd.x, 0, fwd.z).addScaledVector(right, ax.r * 0.5).normalize();
        this.dashDir.set(d.x * Math.cos(p), Math.sin(p), d.z * Math.cos(p));
        this.dashBuf = 0; this.dash = this.dashLen = T.dashTime * this.gift.dash; this.zip = [T.dashSpeed * this.gift.blink, T.dashExit]; this.vel.copy(this.dashDir).multiplyScalar(this.zip[0] * FEEL.dash); this.boost = 1; this.yaw = Math.atan2(d.x, d.z); this.mode = 'air';
        this.dashFrom.copy(this.pos); this.emit('dash');
      } else if (space) {
        const tree = this.world.treeTopNear(this.pos);
        if (this.coyote > 0) this.jump(wish, moving);
        else if (tree) { this.jumps = 0; this.vel.y = 17 * hop(FEEL.jump); this.qi = Math.min(100, this.qi + 25); this.leave(); this.push(wish, moving, 5); this.emit('tree'); }
        else if (this.jumps < 3) this.airJump(wish, moving);
        else this.jumpBuf = 0.15; // bấm hơi sớm trước khi chạm đất vẫn được tính
      }
      const dive = input.held('KeyC'); if (dive) this.aloft = false;
      if (!hold) this.glideReady = true;
      const canGlide = hold && !dive && this.qi > 0 && (this.vel.y < 1.5 || this.mode === 'glide') && this.spaceT > 0.14;
      if (dive) this.mode = 'dive';
      else if (this.skyborne && hold && (this.spaceT > 0.3 || (this.spaceT > 0.14 && this.vel.y < 1.5))) this.soarUp();
      else if (canGlide) { if (this.mode !== 'glide') { this.emit('glide'); this.enterGlide(); } }
      else this.mode = 'air';
      if (this.mode === 'glide') this.glide(dt, ax, camYaw, camPitch);
      else if ((this.mode as Mode) === 'fly') { /* vừa cất mình lên: khung sau mới bay */ }
      else if (this.mode === 'dive') {
        this.vel.y = Math.max(-T.diveMax, this.vel.y - T.diveAccel * dt);
        const k = damp(1.4, dt), sp = 16;
        this.vel.x = mix(this.vel.x, fwd.x * sp, k); this.vel.z = mix(this.vel.z, fwd.z * sp, k); this.turn(camYaw, 6, dt);
      } else this.air(dt, wish, moving, hold);
      if (moving && this.wallCool <= 0 && !this.palm) this.tryWall(wish);
    }
    if (this.arc) { this.follow(dt); return; }
    if (this.palm) {
      const go = moving && this.mode === 'ground' ? this.freed : 0; // đánh xong mà muốn đi thì quay theo hướng đi; hướng ấy ngược với hướng đánh thì thôi luôn thế chưởng
      if (this.mode !== 'glide' && this.mode !== 'sword') this.turn(camYaw, 16 * (1 - go), dt); if ((go > 0.3 && wish.x * this.palmDir.x + wish.z * this.palmDir.z < 0.5) || (go === 1 && this.palm > 2 && this.palmT > PALMS[this.palm].hit + 0.24)) this.palm = this.palmT = 0; // thế dài thì đang chạy là buông tay sớm, khỏi chìa tay mà chạy
      if (this.mode === 'air' && this.vel.y < -1.5 && this.hang > 0) { this.hang -= dt; this.vel.y = mix(this.vel.y, -1.5, damp(14, dt)); } // ra chưởng trên không thì treo người lại một nhịp
    }
    if (this.mode === 'ground') this.hang = 1.1;
    if (this.pick > 0) { this.pick -= dt; if (moving || space || this.palm || this.mode !== 'ground') this.pick = 0; else this.turn(this.pickYaw, 12, dt); }

    this.updraft(dt);
    this.move(dt);
    if (this.mode === 'wall' && this.world.raycast(this.a.copy(this.pos).setY(this.pos.y + 1.2), this.b.set(0, 1, 0), 0.9)) this.ceil = true;
    if (this.ceil && moving && this.mode !== 'ground' && this.mode !== 'sword' && !this.aloft) this.overEave(this.mode === 'wall' ? this.wallN : wish.clone().negate());
    if (this.bump && moving && this.mode === 'ground' && !this.onWater) this.stepUp(wish);
    this.water(dt);
    this.recover(dt); this.foresee();

    let dy = this.yaw - yaw0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yawRate = mix(this.yawRate, dy / Math.max(dt, 1e-3), damp(7, dt));
    this.speed = this.vel.length();
    if (this.mode === 'ground' && this.speed > 0.8) {
      this.stepAcc += dt * Math.hypot(this.vel.x, this.vel.z);
      const h = Math.hypot(this.vel.x, this.vel.z); if (this.stepAcc > h * cycleTime(h) * 0.5) { this.stepAcc = 0; this.emit(this.onWater ? 'splash' : 'step'); }
    }
  }

  /** Cúi xuống hái hay gieo ở điểm `at`. */
  gather(at: THREE.Vector3) { this.pick = PICK; this.pickYaw = Math.hypot(at.x - this.pos.x, at.z - this.pos.z) > 0.3 ? Math.atan2(at.x - this.pos.x, at.z - this.pos.z) : this.yaw; }

  /** Phím G: ngồi xuống tĩnh toạ trên đất liền; đi, nhảy hay ra chưởng thì đứng dậy. */
  private rest(input: Input, moving: boolean, space: boolean) {
    const can = this.mode === 'ground' && !this.onWater && !this.arc, tap = input.hit('KeyG');
    if (this.sitting) { if (tap || !can || moving || space || ['KeyF', 'Mouse2', 'KeyE', 'KeyQ', 'Mouse0', 'KeyJ', ...SPELLS.map((_, i) => `Digit${i + 1}`), ...RITES.map(q => q.key)].some(k => input.hit(k))) { this.sitting = false; this.emit('rise'); } }
    else if (tap && can && !this.palm && !moving) { this.sitting = true; this.emit('sit'); }
  }

  /** Chuột trái hoặc J: liên hoàn ba chưởng. Q: xoay người quét quanh. E: tụ khí rồi đẩy một chưởng lớn. 1 tới 5: pháp thuật. */
  private strike(dt: number, input: Input, yaw: number, pitch: number) {
    this.palmWait -= dt; if (this.palmWait < 0) this.palmBuf = 0; if (!this.palm && (this.combo > 0) && (this.palmT += dt) > 0.45) this.combo = 0;
    this.cool = this.cool.map(c => Math.max(0, c - dt * this.gift.haste)); const n = SPELLS.findIndex((_, i) => input.hit(`Digit${i + 1}`)) + 1; if (n > this.gift.arts) this.emit('sealed'); else if (n && this.cool[n - 1] > 0.45) this.emit('cooling');
    this.wane = this.wane.map(c => Math.max(0, c - dt * this.gift.haste)); const j = RITES.findIndex(q => input.hit(q.key)), rite = j < 0 || this.novice ? null : RITES[j]; if (rite) { if (this.gift.rank < rite.rank) this.emit('sealed'); else if (this.wane[j] > 0.45) this.emit('cooling'); }
    const want: PalmKind | 0 = rite && this.gift.rank >= rite.rank && this.wane[j] <= 0.45 ? rite.k : n && n <= this.gift.arts && this.cool[n - 1] <= 0.45 ? ((n + 5) as PalmKind) : input.hit('KeyE') ? 5 : input.hit('KeyQ') ? 4 : input.hit('Mouse0') || input.hit('KeyJ') ? 1 : 0;
    if (want) { this.palmBuf = want; this.palmWait = 0.45; }
    if (this.dash > 0 || this.mode === 'wall' || this.mode === 'dive') { this.palm = 0; return; }
    if (this.palm) {
      const m = PALMS[this.palm], t0 = this.palmT; this.palmT += dt; if (t0 < m.hit) this.aimPalm(yaw, pitch); // vận chiêu tới đâu, tay ngắm theo mắt tới đó
      if (t0 < m.hit && this.palmT >= m.hit) {
        this.emit(`hit${this.palm}`);
        if (this.palm === 5) this.vel.addScaledVector(this.palmDir, this.mode === 'ground' ? -2.5 : -7 * this.gift.palm ** 2); // phản lực; Kim Đan đánh xuống dưới thì tự hất mình lên cao
      }
      const go = lungeAt(this.palm); if (this.mode === 'ground' && t0 < go && this.palmT >= go) { this.vel.addScaledVector(this.palmDir.clone().setY(0), LUNGE); this.emit('lunge'); } // cả người lao tới cùng cú đẩy chứ không đợi đẩy xong
      if (this.palmT >= m.dur) { this.palm = 0; this.palmT = 0; }
    }
    if (this.palmBuf && (!this.palm || this.palmT > PALMS[this.palm].next)) {
      const k = (this.palmBuf === 1 ? (this.combo % 3) + 1 : this.palmBuf) as PalmKind; this.palmBuf = 0;
      const [C, c] = k > 11 ? [this.wane, RITES.findIndex(q => q.k === k)] : [this.cool, k - 6]; if (k > 5 && C[c] > 0) { this.palmBuf = k; return; } if (!this.spend(PALMS[k].qi)) return; if (k > 5) C[c] = PALMS[k].cool!;
      this.combo = k <= 3 ? k : 0; this.palm = k; this.palmT = 0; this.aimPalm(yaw, pitch); this.emit(`palm${k}`);
    }
  }

  /** Thế chưởng giữ chân tới lúc vừa đẩy xong rồi thả dần: 0 là còn đứng tấn, 1 là đi lại tự do. */
  private get freed() { if (!this.palm) return 1; const h = PALMS[this.palm].hit + (this.palm === 5 ? 0.06 : 0.03); return sstep(h, h + 0.12, this.palmT); }
  /** Chỗ chưởng nên nhắm (yêu thú trước mặt), không có thì đánh theo hướng nhìn. */
  mark: THREE.Vector3 | null = null;
  private aimPalm(yaw: number, pitch: number) {
    if (this.mark && this.palm !== 4) { const d = this.palmDir.copy(this.mark).sub(this.pos); d.y -= 1.2; d.normalize(); const lo = this.mode === 'ground' ? -0.12 : -0.92, hi = this.mode === 'ground' ? 0.86 : 0.92, y = clamp(d.y, lo, hi), h = Math.hypot(d.x, d.z) || 1, k = Math.sqrt(1 - y * y) / h; d.set(d.x * k, y, d.z * k); return; }
    const n = this.groundN, rise = this.mode === 'ground' ? Math.atan2(-(n.x * Math.sin(yaw) + n.z * Math.cos(yaw)), n.y) : 0; // đứng trên mái dốc thì đẩy men theo dốc
    const a = clamp(pitch + 0.10, this.mode === 'ground' ? Math.max(-0.06, rise + 0.03) : -1.0, 1.0); this.palmDir.set(Math.sin(yaw) * Math.cos(a), Math.sin(a), Math.cos(yaw) * Math.cos(a));
  }

  private turn(to: number, rate: number, dt: number) {
    let d = to - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * damp(rate, dt);
  }
  private leave() { this.mode = 'air'; this.grounded = this.onWater = false; this.noSnap = 0.18; this.airT = 0; this.coyote = 0; }
  private push(wish: THREE.Vector3, moving: boolean, n: number) {
    if (!moving) return;
    const h = Math.hypot(this.vel.x, this.vel.z), sp = Math.min(Math.max(h, 9) + n, Math.max(h, 26));
    this.vel.x = mix(this.vel.x, wish.x * sp, 0.75); this.vel.z = mix(this.vel.z, wish.z * sp, 0.75);
    this.yaw = Math.atan2(wish.x, wish.z);
  }
  private jump(wish: THREE.Vector3, moving: boolean) {
    this.vel.y = (TUNE.jump + this.sprint * 3.5) * hop(FEEL.jump); this.jumps = 0; this.jumpBuf = 0; this.leave();
    this.push(wish, moving, 1.5); this.glideReady = false; this.emit('jump');
  }
  private airJump(wish: THREE.Vector3, moving: boolean) {
    if (!this.spend(TUNE.qi.airJump)) return;
    this.vel.y = Math.max(this.vel.y * 0.35, 0) + TUNE.airJump[this.jumps] * hop(FEEL.jump);
    this.jumps++; this.push(wish, moving, TUNE.airPush); this.mode = 'air'; this.airT = 0; this.glideReady = false;
    this.emit(('air' + this.jumps) as Ev);
  }

  private ground(dt: number, wish: THREE.Vector3, moving: boolean, space: boolean, shift: boolean) {
    const T = TUNE, fast = shift && moving;
    this.sprint = clamp(this.sprint + (fast ? dt / T.sprintRamp : -dt * 3), 0, 1);
    const full = moving ? (fast ? mix(T.run * 1.25, T.sprint, this.sprint) : this.walk ? T.walk : mix(T.walk, T.run, sstep(0.3, 0.85, this.tilt))) : 0, target = this.palm ? mix(Math.min(full, clamp(full * PALMS[this.palm].slow, T.walk, 5.5)), full, this.freed) : full; // vừa vận chiêu vừa lướt đi được, đánh xong thì chạy hết tốc
    const along0 = this.vel.x * wish.x + this.vel.z * wish.z, k = damp(moving ? (this.speed > target + 2 && along0 > 0 ? 2.2 : mix(10, 6.5, sstep(0.25, 0.8, along0 / Math.max(target, 1))) * clamp(full / Math.max(target, 1), 1, 1.8)) : 7, dt); // lấy đà và hãm có quán tính, nhưng vừa bấm hay vừa đổi hướng thì đạp mạnh cho người đi ngay
    this.vel.x = mix(this.vel.x, wish.x * target, k); this.vel.z = mix(this.vel.z, wish.z * target, k);
    // chạy dọc theo mặt dốc để lên dốc không bị khựng
    const g = this.groundN, along = -(this.vel.x * g.x + this.vel.z * g.z) / g.y;
    this.vel.y = this.onWater ? 0 : clamp(along, -20, 9); // bám dốc do bước dò mặt đất lo, không đẩy xuống để khỏi trượt mái
    this.steer = 0; if (moving) { const to = Math.atan2(wish.x, wish.z), d = to - this.yaw, k = this.freed; this.steer = Math.atan2(Math.sin(d), Math.cos(d)) * k; this.turn(to, 10 * k, dt); } // đang ra chiêu thì mặt hướng về đòn, chỉ chân đi theo phím
    if (space || this.jumpBuf > 0) { this.jump(wish, moving); return; }
    if (moving && this.wallCool <= 0) this.tryWall(wish);
    const v = Math.hypot(this.vel.x, this.vel.z); if (moving && v > 2.5 && this.mode === 'ground' && (this.vel.x * wish.x + this.vel.z * wish.z) > 0.6 * v && this.mount(this.b.set(this.vel.x / v, 0, this.vel.z / v), v, R + Math.max(0.12, v * 0.11))) return;
    if (v > 3 && this.mode === 'ground') this.brake(new V(this.vel.x / v, 0, this.vel.z / v), v);
    if (moving && this.mode === 'ground') this.around(dt, wish, target); else this.skirt = 0;
  }
  private skirt = 0;
  /** Vướng đúng giữa vật hẹp (cột, đèn đá, trụ lan can) mà bên cạnh còn trống thì lách sang bên ấy, đừng đứng khựng. Tường rộng thì vẫn đứng lại. */
  private around(dt: number, d: THREE.Vector3, target: number) {
    const W = this.world, ray = (s: number, y: number, far: number) => W.raycast(this.b.set(this.pos.x + d.z * s, this.pos.y + y, this.pos.z - d.x * s), d, far), see = R + 0.6 + Math.hypot(this.vel.x, this.vel.z) * 0.12, h = ray(0, 1.1, see) ?? ray(0, 0.6, see);
    if (!h || Math.abs(h.normal.y) > 0.4 || -(h.normal.x * d.x + h.normal.z * d.z) < 0.4) { this.skirt = 0; return; }
    const open = (s: number) => !W.raycast(this.b.set(this.pos.x, this.pos.y + 1.1, this.pos.z), this.a.set(d.z * s, 0, -d.x * s), 0.75 + R) && [0.6, 1.3].every(y => !ray(s * 0.75, y, h.distance + 1.1)), t = h.normal.x * d.z - h.normal.z * d.x, first = this.skirt || (Math.abs(t) > 0.02 ? Math.sign(t) : 1);
    const s = this.skirt = open(first) ? first : open(-first) ? -first : 0; if (!s) return; // `t`: mặt cột nghiêng về bên nào thì trượt sang bên đó cho thuận
    const v = (this.vel.x * d.z - this.vel.z * d.x) * s, want = Math.min(target, 4.5) * sstep(see, mix(see, R, 0.6), h.distance); if (v < want) { const k = (want - v) * damp(14, dt) * s; this.vel.x += d.z * k; this.vel.z -= d.x * k; }
  }
  /** Sắp đâm vào tường hay cột mà không trèo được: ghìm chân dần cho dừng êm sát vật, chứ đừng đập vào rồi khựng. */
  private brake(d: THREE.Vector3, v: number) {
    for (const s of [0, -0.28, 0.28]) for (const y of [0.6, 1.4]) { // ngang gối và ngang ngực: miệng đỉnh đồng, xà thấp chìa ra phía trên cũng thấy
      const see = (y: number) => this.world.raycast(this.b.set(this.pos.x - d.z * s, this.pos.y + y, this.pos.z + d.x * s), d, R * 2 + v * 0.075), h = see(y); if (!h || h.normal.y > 0.5) continue;
      if (y < 1) { const g = see(0.35); if (!g || h.distance > g.distance + 0.15) continue; } // bậc thang hay sườn dốc thì cứ chạy lên
      const f = Math.hypot(h.normal.x, h.normal.z), x = h.normal.x / f, z = h.normal.z / f, c = -(d.x * x + d.z * z); if (!(c > 0.25)) continue;
      const into = -(this.vel.x * x + this.vel.z * z) - 0.4 - Math.sqrt(230 * Math.max(0, h.distance * c - R)); if (into > 0) { this.vel.x += x * into; this.vel.z += z * into; }
    }
  }
  private air(dt: number, wish: THREE.Vector3, moving: boolean, hold: boolean) {
    const T = TUNE, h = Math.hypot(this.vel.x, this.vel.z);
    if (moving) {
      const sp = Math.max(9.5, h * 0.995), k = damp(h > 12 ? 2.8 : 5, dt);
      this.vel.x = mix(this.vel.x, wish.x * sp, k); this.vel.z = mix(this.vel.z, wish.z * sp, k);
      this.turn(Math.atan2(wish.x, wish.z), 7, dt);
    } else { const k = damp(0.7, dt); this.vel.x = mix(this.vel.x, 0, k); this.vel.z = mix(this.vel.z, 0, k); }
    // trọng lực nhẹ hẳn quanh đỉnh: khoảnh khắc lơ lửng của khinh công
    const g = this.vel.y > 0 ? (hold ? T.gravityHold : T.gravityUp) : T.gravityDown, apex = mix(0.45, 1, sstep(1, 7, Math.abs(this.vel.y)));
    this.vel.y = Math.max(-46, this.vel.y - (g * apex / FEEL.float) * dt);
  }

  private enterGlide() {
    this.mode = 'glide';
    const h = Math.hypot(this.vel.x, this.vel.z);
    if (h > 3) this.yaw = Math.atan2(this.vel.x, this.vel.z);
    // tốc độ rơi được chuyển thành tốc độ bay
    this.gs = Math.max(15, Math.hypot(h, Math.min(0, this.vel.y) * 0.85) / FEEL.glide);
    this.glidePitch = clamp(Math.atan2(this.vel.y, Math.max(h, 6)), -0.9, 0.1); this.turnV = clamp(this.yawRate, -1.5, 1.5); this.tiltV = 0;
  }
  /** Đẩy cần sâu tới đâu, 0 tới 1; phím thì luôn là 1. */
  private tilt = 0; private gs = 0; private turnV = 0; private tiltV = 0;
  /** Lượn đổi độ cao lấy tốc độ: nhìn xuống thì lao nhanh, ngửa lên thì vọt cao rồi chậm lại. */
  private glide(dt: number, ax: { f: number; r: number }, camYaw: number, camPitch: number) {
    const T = TUNE;
    this.qi = Math.max(0, this.qi - T.qi.glide * this.thrift * dt);
    let d = camYaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    // bay chậm thì xoay gọn, bay nhanh thì vòng rộng
    const tr = T.glideTurn * FEEL.turn * mix(1.35, 0.85, clamp((this.gs - 10) / 35, 0, 1));
    this.helm = clamp(d * 3.5 * FEEL.turn - ax.r * 1.3, -tr, tr); this.turnV = mix(this.turnV, this.helm, damp(12, dt)); this.yaw += this.turnV * dt; // có quán tính: vào cua và ra cua đều êm
    let want = clamp((camPitch + 0.13) * 1.15, -1.05, 0.7) - T.glideSink;
    if (ax.f < 0) want -= 0.25 * ax.f;
    if (this.gs < T.glideMin + 5) want = Math.min(want, mix(-0.24, 0.35, clamp((this.gs - T.glideMin) / 5, 0, 1)));
    // sát đất thì tự nâng mình để đáp êm, trừ khi cố ý lao xuống
    let rate = 4;
    if (want < -0.06 && want > -0.6) {
      const h = this.world.raycast(this.a.copy(this.pos).setY(this.pos.y + 0.5), this.b.set(0, -1, 0), 5.5);
      if (h && h.normal.y > 0.5) { want = mix(-0.06, want, clamp((h.distance - 1) / 4.5, 0, 1)); rate = 8; }
    }
    this.tiltV = mix(this.tiltV, (want - this.glidePitch) * rate, damp(11, dt)); this.glidePitch = clamp(this.glidePitch + this.tiltV * dt, -1.2, 0.8);
    this.gs += (-Math.sin(this.glidePitch) * 19 - T.glideDrag * this.gs * this.gs + (ax.f > 0 ? mix(0.5, T.glideThrust, ax.f) : mix(0.5, -5, -ax.f))) * dt;
    this.gs = clamp(this.gs, 7, 56);
    const v = this.gs * FEEL.glide, c = Math.cos(this.glidePitch) * v, k = damp(8, dt);
    this.vel.x = mix(this.vel.x, Math.sin(this.yaw) * c, k); this.vel.z = mix(this.vel.z, Math.cos(this.yaw) * c, k);
    this.vel.y = mix(this.vel.y, Math.sin(this.glidePitch) * v, k);
  }

  /** Phím B: gọi phi kiếm tới dưới chân, đang bay thì thu kiếm. */
  private summon() {
    if (this.mode === 'sword') { this.leave(); this.vel.y = Math.max(this.vel.y, 5); this.jumps = 0; this.glideReady = false; this.aloft = this.skyborne; this.emit('unmount'); return; }
    if (this.qi < 8) { this.emit('empty'); return; }
    const h = Math.hypot(this.vel.x, this.vel.z), low = this.mode === 'ground' || this.mode === 'wall'; this.leave(); this.mode = 'sword'; this.dash = 0; this.sink = false; this.noSnap = 0.3;
    if (h > 3) this.yaw = Math.atan2(this.vel.x, this.vel.z); this.gs = h; this.lifting = low ? 6 : clamp(this.vel.y, -14, 12); this.glidePitch = 0; this.turnV = clamp(this.yawRate, -1.5, 1.5); this.emit('mount');
  }
  /** Đáp xuống được: đất nổi trên biển, hay mép nước cạn đủ thoải. Dưới là đáy biển, là sườn đá dốc sát sóng thì là là trên mặt nước chứ không đáp. */
  private shore(h: Hit) { const w = seaAt(h.point.x, h.point.z, h.point.y); return h.point.y > w + 1.2 || (h.point.y > w - 0.3 && h.normal.y > 0.6); }
  /** Tốc độ lên xuống riêng của phím, và đang chủ ý hạ xuống đất. */
  private lifting = 0; private sink = false;
  /** Ngự kiếm: tới thì bay theo hướng nhìn, thả phím thì kiếm trôi chậm lại rồi đứng lơ lửng; A D bẻ lái, Space lên, C xuống tới đất là thu kiếm. */
  private sword(dt: number, ax: { f: number; r: number }, camYaw: number, camPitch: number, lift: number, fast: boolean) {
    if (this.inFile(dt, ax, lift, fast)) return;
    const S = TUNE.sword, far = this.gift.sword[1], go = Math.max(0, ax.f), top = (fast ? S.fast : S.cruise) * far * go - S.back * Math.max(0, -ax.f), busy = Math.abs(this.gs) / S.cruise, q = TUNE.qi.sword;
    this.qi = Math.max(0, this.qi - mix(mix(q[0], q[1], Math.min(1, busy)), q[2], sstep(1.1, 1.6, busy)) * FEEL.qi * this.gift.sword[0] * dt); if (!this.gift.sword[0]) this.qi = Math.min(100, this.qi + 9 * dt);
    if (this.qi <= 0) { this.leave(); this.emit('empty'); this.emit('unmount'); return; }
    let d = camYaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const tr = S.turn * FEEL.turn * mix(1.5, 0.9, clamp(this.gs / 40, 0, 1));
    this.helm = clamp(d * 4.2 * FEEL.turn - ax.r * 1.3, -tr, tr); this.turnV = mix(this.turnV, this.helm, damp(13, dt)); this.yaw += this.turnV * dt;
    // đạp ga thì vọt đi ngay, thả ra thì trôi theo đà rồi mới dừng, kéo lui là ghìm kiếm
    this.gs = mix(this.gs, top, damp(ax.f < 0 && this.gs > 0 ? 3.6 : go && top > this.gs ? 1.9 : 1.15, dt));
    let climb = lift * S.climb; const under = this.world.raycast(this.a.copy(this.pos).setY(this.pos.y + 0.6), this.b.set(0, -1, 0), 4.6), high = this.pos.y - this.sea, room = Math.min(under ? under.distance - 0.6 : 9, high);
    this.sink = lift < 0 && !!under && this.shore(under);
    let want = clamp((camPitch + 0.10) * 1.1, -1.1, 0.95) * sstep(1, 9, this.gs); if (!this.sink && want < 0) want *= Math.min(sstep(0.9, 3, room), sstep(0.9, 3 + this.gs * 0.12, high)); // sát đất thì tự nâng mũi kiếm, xuống biển càng nhanh càng nâng sớm
    // càng gần càng hãm, tới cách mặt nước một mét thì đứng yên ở đó: hãm kiểu bật tắt là người nảy lên nảy xuống
    if (!this.sink) climb = Math.max(climb, (1.0 - room) * (room < 1 ? 6 : 3.5)); if (this.sink) climb = Math.max(climb, -2.5 - room * 4);
    if (this.pos.y > S.top - 40) { want = Math.min(want, 0.9 * clamp((S.top - this.pos.y) / 40, -0.3, 1)); climb = Math.min(climb, S.climb * clamp((S.top - this.pos.y) / 40, -0.5, 1)); }
    this.tiltV = mix(this.tiltV, (want - this.glidePitch) * 5, damp(13, dt)); this.glidePitch += this.tiltV * dt; this.lifting = mix(this.lifting, climb, damp(!this.sink && room < 3 && lift <= 0 ? 12 : lift ? 7 : 4, dt));
    const c = Math.cos(this.glidePitch) * this.gs, k = damp(11, dt);
    this.vel.set(mix(this.vel.x, Math.sin(this.yaw) * c, k), mix(this.vel.y, Math.sin(this.glidePitch) * this.gs + this.lifting, k), mix(this.vel.z, Math.cos(this.yaw) * c, k));
    if (!this.sink) this.vel.y = Math.max(this.vel.y, -6 * Math.max(0, high - 0.8)); // lao thẳng xuống biển cũng hãm êm, không dập vào mặt nước
  }
  /** Giữ chỗ trong hàng: trôi êm vào chỗ của mình rồi rẽ, lên, xuống cùng cả đội. */
  private inFile(dt: number, ax: { f: number; r: number }, lift: number, fast: boolean) {
    this.steering = Math.abs(ax.r) > 0.35 || ax.f < -0.35 || !!lift || fast; const F = this.flock; if (!F) return false; if (this.steering) { this.flock = null; return false; }
    const e = this.a.subVectors(F.p, this.pos), l = e.length(); e.multiplyScalar(Math.min(1.9, Math.max(15, this.vel.distanceTo(F.v)) / Math.max(l, 1e-3))) /* lao tới nhanh thì giữ đà, càng gần chỗ càng hãm */.add(F.v); this.vel.lerp(e, damp(4.5 * (F.ease ?? 1), dt)); const h = Math.hypot(this.vel.x, this.vel.z); let d = (h > 3 ? Math.atan2(this.vel.x, this.vel.z) : F.yaw) - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.helm = clamp(d * 4.2, -2.2, 2.2); this.turnV = mix(this.turnV, this.helm, damp(10, dt)); this.yaw += this.turnV * dt; this.gs = h; this.tiltV = 0; this.glidePitch = mix(this.glidePitch, clamp(Math.atan2(this.vel.y, Math.max(h, 6)), -1, 1), damp(5, dt)); this.lifting = 0; this.sink = false; this.wing = mix(this.wing, sstep(24, 42, this.speed), damp(3.5, dt)); this.airT += dt; return true;
  }
  private soarUp() { this.mode = 'fly'; this.aloft = true; this.dash = 0; this.jumps = 0; this.sink = false; this.noSnap = 0.3; this.glidePitch = 0; this.emit('soar'); }
  /** Ngự không: đẩy hướng nào bay hướng ấy, ngẩng lên cúi xuống thì bay chếch theo mắt nhìn; thả hết phím thì trôi theo đà rồi đứng lơ lửng. Nhấn Shift thì vọt đi, giữ thì bay nhanh. Thả tay lúc còn là là mặt đất thì tự đáp. */
  private soar(dt: number, ax: { f: number; r: number }, fwd: THREE.Vector3, right: THREE.Vector3, camPitch: number, lift: number, fast: boolean, zip: boolean) {
    if (this.inFile(dt, ax, lift, fast || zip)) return;
    const S = TUNE.fly, T = TUNE, on = Math.max(0, ax.f), tilt = camPitch + 0.10, up = clamp(Math.sign(tilt) * Math.max(0, Math.abs(tilt) - 0.05) * 1.12, -1.25, 1.1); this.qi = Math.min(100, this.qi + S.regen * dt); this.airT += dt;
    this.wing = mix(this.wing, on * sstep(24, 42, this.speed), damp(3.5, dt));
    const go = new V().addScaledVector(fwd, ax.f).addScaledVector(right, ax.r * (1 - 0.8 * this.wing)), m = Math.min(1, go.length()); if (m > 0) go.normalize(); const climb = up * (m > 0 ? on / Math.max(on, Math.abs(ax.f) + Math.abs(ax.r)) : 0); go.multiplyScalar(Math.cos(climb)).setY(Math.sin(climb));
    if (zip && this.qi >= T.qi.dash * this.thrift && this.spend(T.qi.dash)) {
      this.dashDir.copy(m > 0 ? go : lift ? new V(0, lift, 0) : new V(fwd.x * Math.cos(up), Math.sin(up), fwd.z * Math.cos(up))); if (lift && m > 0) this.dashDir.setY(this.dashDir.y + lift * 0.5).normalize();
      this.dashBuf = 0; this.dash = T.dashTime * this.gift.dash * 0.8; this.dashLen = T.dashTime * this.gift.dash; this.zip = [S.zip[0] * this.gift.blink * (this.gift.blink > 1 ? 0.8 : 1), S.zip[1] * this.gift.soar]; this.vel.copy(this.dashDir).multiplyScalar(this.zip[0] * FEEL.dash); this.boost = 1; this.mode = 'air'; if (Math.hypot(this.dashDir.x, this.dashDir.z) > 0.2) this.yaw = Math.atan2(this.dashDir.x, this.dashDir.z); this.dashFrom.copy(this.pos); this.emit('dash'); return;
    }
    const want = go.clone().multiplyScalar((fast ? S.fast * this.gift.soar : S.cruise * Math.min(1.35, this.gift.soar)) * m * FEEL.glide); want.y += lift * S.climb * (fast ? 1.9 : 1);
    const h = this.world.raycast(this.a.copy(this.pos).setY(this.pos.y + 0.6), this.b.set(0, -1, 0), 5.6), floor = h ? h.distance - 0.6 : 9, room = Math.min(floor, this.pos.y - this.sea), rest = m === 0 && lift === 0 && floor < 1.9;
    this.sink = (lift < 0 || rest) && !!h && this.shore(h);
    if (this.sink) want.y = rest ? -1.6 - floor * 1.8 : Math.max(want.y, -2.5 - floor * 4); // chạm đất êm
    else { if (want.y < 0) want.y *= sstep(1.2, 5, room); if (room < 1.4) want.y = Math.max(want.y, (1.4 - room) * 7); }
    if (this.pos.y > S.top - 40) want.y = Math.min(want.y, S.climb * clamp((S.top - this.pos.y) / 40, -0.5, 1));
    // đạp gió vọt đi ngay, đang bay nhanh thì vòng rộng hơn, thả tay thì trôi êm rồi mới dừng
    const k = damp(m > 0 || lift ? mix(3.6, 2.6, this.wing) : 2.2, dt); this.vel.x = mix(this.vel.x, want.x, k); this.vel.z = mix(this.vel.z, want.z, k); this.vel.y = mix(this.vel.y, want.y, damp(this.sink ? 7 : lift ? 4.5 : 3.4, dt));
    if (m > 0 && !this.palm) this.turn(mix(0, 1, this.wing) > 0.5 && Math.hypot(this.vel.x, this.vel.z) > 6 ? Math.atan2(this.vel.x, this.vel.z) : Math.atan2(go.x, go.z), 6.5, dt);
    this.glidePitch = mix(this.glidePitch, Math.atan2(this.vel.y, Math.max(9, Math.hypot(this.vel.x, this.vel.z))), damp(7, dt));
  }
  /** Vòng quanh thế giới: dời người sang phía bên kia mà không đổi gì khác. */
  carry(d: THREE.Vector3) { this.pos.add(d); this.safe.add(d); }

  private tryWall(wish: THREE.Vector3) {
    if (this.qi < 6 || this.dash > 0) return;
    const o = this.a.copy(this.pos).setY(this.pos.y + 0.95), early = Math.max(0, Math.hypot(this.vel.x, this.vel.z) * 0.075 - 0.45), h = this.world.raycast(o, wish, R + 0.45 + early); // chạy càng nhanh càng nhún sớm, để đường đi cong êm lên vách
    if (!h || Math.abs(h.normal.y) > 0.6 || h.normal.dot(wish) > -0.45) return;
    // cần tường đủ cao, không bám vào bậc thềm
    const h2 = this.world.raycast(this.b.copy(this.pos).setY(this.pos.y + 1.7), wish, R + 1.2 + early);
    if (!h2 || Math.abs(h2.normal.y) > 0.6) return;
    const low = this.world.raycast(this.b.copy(this.pos).setY(this.pos.y + 0.7), h.normal.clone().negate(), 2.2); if (low && low.normal.y < -0.55) { this.wallCool = 0.3; return; } // chân vách khoét vào trong (gấu áo tượng): bám vào là tuột ngay, thì đừng bám
    // bỏ qua cột mảnh: hai bên cũng phải có mặt tường
    for (const s of [-0.5, 0.5]) if (!this.world.raycast(new V(this.pos.x - wish.z * s, this.pos.y + 0.95, this.pos.z + wish.x * s), wish, R + 1.3 + early)) return;
    // xà thấp ngay trên đầu, hoặc vừa trèo chỗ này mà vướng, lại không có mép mái để nhào ra: đứng lại chứ đừng nhảy vào tường mãi
    const n = new V(h.normal.x, 0, h.normal.z).normalize(), beam = this.world.raycast(this.b.copy(this.pos).setY(this.pos.y + 1.2), new V(0, 1, 0), 1.8);
    if ((this.balkT > 0 && this.balk.distanceToSquared(this.pos) < 9) || (beam && !this.outlet(n, Math.max(0, beam.distance - 0.54)))) { this.wallCool = 0.3; return; }
    if (this.foot.distanceToSquared(this.pos) > 9) this.slips = 0; this.foot.copy(this.pos);
    this.wallN.copy(h.normal); this.wallDir.set(0, 1, 0); this.mode = 'wall'; this.aloft = false; this.stuck = 0; this.grounded = this.onWater = false; this.noSnap = 0.25; this.emit('kick');
  }
  private wall(dt: number, wish: THREE.Vector3, moving: boolean, space: boolean, side: number, right: THREE.Vector3) {
    const T = TUNE, n = this.wallN;
    this.qi = Math.max(0, this.qi - T.qi.wall * this.thrift * dt);
    if (space) {
      const nh = new V(n.x, 0, n.z).normalize(), away = moving && wish.dot(nh) > 0.2 ? wish : nh;
      this.vel.copy(nh).multiplyScalar(7).addScaledVector(away, 5); this.vel.y = 15;
      this.jumps = Math.min(this.jumps, 1); this.leave(); this.wallCool = 0.35; this.yaw = Math.atan2(this.vel.x, this.vel.z); this.glideReady = false; this.emit('jump');
      return;
    }
    const o = this.a.copy(this.pos).setY(this.pos.y + 0.7), into = n.clone().negate();
    const h = this.world.raycast(o, into, 2.2);
    if (!moving || this.qi <= 0 || wish.dot(n) > 0.35) { this.leave(); this.wallCool = 0.4; this.vel.copy(n).multiplyScalar(2.5); return; }
    if (!h || h.normal.y > 0.62) { // qua mép: đạp vọt lên
      this.slips = 0; this.leave(); this.wallCool = 0.3; this.vel.copy(into).setY(0).normalize().multiplyScalar(6.5); this.vel.y = 9; this.emit('vault'); return;
    }
    // gầm khoét ngược (đáy ống tay áo tượng, vách đá nhô): bị hất ra; hai lần liền ở một chỗ thì thôi, đứng lại chứ đừng trèo mãi
    if (h.normal.y < -0.55) { if (++this.slips > 1) { this.balk.copy(this.foot); this.balkT = 5; this.slips = 0; } this.leave(); this.wallCool = 0.5; this.vel.copy(h.normal).multiplyScalar(4); return; }
    n.lerp(h.normal, damp(16, dt)).normalize();
    const up = new V(0, 1, 0).addScaledVector(n, -n.y).normalize(), lat = right.clone().addScaledVector(n, -right.dot(n)).normalize();
    const upK = Math.max(0, -wish.dot(n));
    const dir = up.multiplyScalar(0.25 + upK).addScaledVector(lat, side * 0.95).normalize();
    this.wallSide = mix(this.wallSide, side, damp(6, dt)); this.wallDir.copy(dir);
    const v = dir.multiplyScalar(T.wallSpeed).addScaledVector(n, -(h.distance - R - 0.06) * 6);
    this.vel.lerp(v, damp(12, dt));
    this.turn(Math.atan2(-n.x, -n.z), 14, dt);
    // bị xà, mái chặn đứng: đừng treo lơ lửng tại chỗ, thả người ra
    this.stuck = this.vel.lengthSq() < 6 ? this.stuck + dt : 0; if (this.stuck > (this.ceil ? 0.12 : 0.28)) { if (this.ceil) { this.balk.copy(this.pos); this.balkT = 5; } this.stuck = 0; this.leave(); this.wallCool = 0.7; this.vel.set(n.x * 3.5, 1.5, n.z * 3.5); return; }
    this.stepAcc += dt; if (this.stepAcc > cycleTime(this.speed) * 0.5) { this.stepAcc = 0; this.emit('step'); }
  }

  /** Tìm rìa mái hiên phía ngoài theo hướng `n`: lần theo gầm mái ra từng gang một, mái dốc tới đâu dò thấp theo tới đó. Trả về rìa cách bao xa (`rim`), mép dưới cao bao nhiêu (`low`), mặt cắt gầm mái và điểm đáp trên mặt mái; phía trên rìa mà dựng đứng (tay áo tượng, mỏm đá nhô) thì điểm đáp nằm trên vách ấy, `grip` là hướng ngửa của vách, `face` là mặt cắt của nó. Không có lối thì trả về null. `lift`: tính từ chỗ cao hơn chỗ đang đứng chừng ấy. */
  private eave(n: THREE.Vector3, lift = 0): { land: THREE.Vector3; rim: number; low: number; under: number[][]; face?: number[][]; grip?: THREE.Vector3 } | null {
    const W = this.world, up = new V(0, 1, 0), dn = new V(0, -1, 0), y = this.pos.y + lift, at = (d: number, h: number) => this.pos.clone().addScaledVector(n, d).setY(h);
    let u = W.raycast(at(0, y + 1.2), up, 2.4)?.point.y ?? y + 1.8, rim = 0; const under = [[0, u]];
    for (let d = 0.35; d < 6.7; d += 0.35) {
      let h = W.raycast(at(d, u - 0.8), up, 2.8); if (h) { u = h.point.y; rim = d; under.push([d, u]); continue; } if (d - rim < 0.6) continue; // hở một khe giữa hai thanh xà thì chưa phải rìa
      const wall = W.raycast(this.pos.clone().setY(y + 0.4), n, d); if (wall && Math.abs(wall.normal.y) < 0.3) return null; // có tường chắn phía ngoài
      for (let k = 0.175; k > 0.02; k /= 2) { h = W.raycast(at(rim + k, u - 0.8), up, 2.8); if (h) { rim += k; u = h.point.y; } } under.push([rim, u]);
      const g = W.raycast(at(rim - 1.25, u + 3), dn, 3.2); if (g && g.normal.y > 0.45) { const land = g.point.clone(); land.y += 0.15; return { land, rim, low: u, under }; }
      const face: number[][] = []; let f: ReturnType<typeof W.raycast> = null; for (const k of [0.45, 0.8, 1.2, 1.9]) { const q = W.raycast(at(rim + 1.3, u + k), new V(-n.x, 0, -n.z), 2.6); if (!q || q.normal.y > 0.6 || q.normal.y < -0.35 || q.normal.dot(n) < 0.35) return null; face.push([rim + 1.3 - q.distance, u + k]); if (k === 1.2) f = q; }
      const grip = f!.normal, land = f!.point.clone().addScaledVector(new V(grip.x, 0, grip.z).normalize(), R + 0.12); land.y -= 0.7; if (W.raycast(land.clone().setY(land.y + 0.9), up, 1.5)) return null; return { land, rim, low: u, under, face, grip };
    }
    return null;
  }
  /** Các lối ra rìa mái quanh đây, lối gần nhất trước: thẳng hướng `n`, theo chiều mái dốc xuống, rồi chếch dần sang hai bên. Bay chéo vào gầm mái thì ngược lại đúng hướng cũ có khi cả chục mét mới tới rìa. `all`: xem đủ các hướng, dù đã thấy một lối gần. */
  private exits(n: THREE.Vector3, lift = 0, all = false) {
    const c = this.world.raycast(this.a.copy(this.pos).setY(this.pos.y + lift + 1.2), this.b.set(0, 1, 0), 2.4)?.normal, out: ({ n: THREE.Vector3; cost: number } & NonNullable<ReturnType<typeof this.eave>>)[] = [];
    const see = (k: number) => { const d = n.clone().applyAxisAngle(this.b.set(0, 1, 0), k), e = this.eave(d, lift); if (e) out.push({ n: d, cost: e.rim + 1.2 * Math.abs(k), ...e }); return !all && !!e && e.rim < 3; };
    if (see(0)) return out;
    if (c && Math.hypot(c.x, c.z) > 0.12) { const k = Math.atan2(-c.x, -c.z) - Math.atan2(n.x, n.z), w = Math.atan2(Math.sin(k), Math.cos(k)); if (Math.abs(w) > 0.15 && Math.abs(w) < 1.9 && see(w)) return out; }
    for (const k of [0.6, -0.6, 1.2, -1.2]) see(k);
    return out.sort((a, b) => a.cost - b.cost);
  }
  /** Đường vòng từ gầm mái ra ngoài rìa rồi lộn lên mặt mái: hông luôn cách mái một quãng đủ cho cả người cuộn tròn. Phía ngoài vướng tường hay cây thì vòng hẹp lại, không vòng nổi thì trả về null. */
  private round(n: THREE.Vector3, e: { land: THREE.Vector3; rim: number; low: number; under: number[][]; face?: number[][] }): Knot[] | null {
    const W = this.world, dn = new V(0, -1, 0), HIP = 0.93, y0 = this.pos.y, { land, rim, low, face } = e, at = (x: number, h: number) => this.pos.clone().addScaledVector(n, rim + x).setY(h), top = face ? low + 0.35 : Math.max(low, W.raycast(at(-0.08, low + 1.6), dn, 1.6)?.point.y ?? low + 0.35), floor = Math.max(...[[rim + 0.4, low], ...e.under.filter((_, i) => i % 3 === 1)].map(([x, u]) => W.raycast(at(x - rim, u - 0.3), dn, 5)?.point.y ?? -1e3)); // mặt cao nhất dưới chân trên quãng này: nóc tường, lan can
    const roof = [...e.under.map(([d, u]) => [d - rim, u]), ...(face ? face.map(([d, u]) => [d - rim, u]) : [[0, top], [-1.25, land.y - 0.15]])]; let best: Knot[] | null = null, wide = 0; const o = new V(), d = new V();
    for (const r of [0.8, 0.95, 1.1, 0.65, 0.5]) {
      const P = [[-rim, y0], [-0.12, Math.max(floor - 0.2, Math.min(y0, low - r - HIP))], [r, (low + top) / 2 + 0.1 - HIP], ...(face ? [] : [[-0.1, Math.max(top + 0.35, land.y + 0.75)], [-1.25, land.y]])]; if (rim < 0.6) P.splice(1, 1);
      const way: Knot[] = P.map(([x, h]) => ({ p: at(x, h), t: 0, v: new V() })); if (face) way.push({ p: land.clone(), t: 0, v: new V() }); const N = way.length, long = rim < 0.6 ? 0 : 1, go = [13, 10.5, 9.5, 9.5].slice(1 - long);
      way.forEach((k, i) => { if (i) k.t = way[i - 1].t + Math.max(0.06, k.p.distanceTo(way[i - 1].p) / go[i - 1]) + (i === 1 ? 0.05 : 0); });
      // đạp gầm mái lấy đà, sát rìa thì đi ngang, ngang rìa thì đi thẳng lên, lên hết tầm thì lượn ngang vào trên mái
      way[0].v.subVectors(way[1].p, way[0].p).setLength(7); if (long) way[1].v.copy(n).multiplyScalar(12); way[1 + long].v.set(0, 11, 0); if (face) way[N - 1].v.copy(n).multiplyScalar(-2).setY(7); else { way[N - 2].v.copy(n).multiplyScalar(-8.5); way[N - 1].v.copy(n).multiplyScalar(-6).setY(-4.5); }
      let room = 9; const T = way[way.length - 1].t, q = new V();
      for (let i = 1; i <= (face ? 15 : 20); i++) { // bám vào vách thì quãng cuối phải sát vách, không kể
        along(way, T * i / 20, q); const x = d.subVectors(q, this.pos).dot(n) - rim, h = q.y + HIP;
        for (let k = 0; k < roof.length - 1; k++) { const [ax, ay] = roof[k], ex = roof[k + 1][0] - ax, ey = roof[k + 1][1] - ay, w = clamp(((x - ax) * ex + (h - ay) * ey) / (ex * ex + ey * ey + 1e-6), 0, 1); room = Math.min(room, Math.hypot(x - ax - ex * w, h - ay - ey * w)); }
      }
      if (room <= wide) continue; let hit = 0; // 1: vướng cột hay tường ngay dưới mái, 2: vướng ở phía ngoài
      for (const z of [0, 0.4, -0.4]) { const last = way[0].p.clone(); for (let i = 1; i <= (face ? 7 : 9) && !hit; i++) { along(way, T * i / 10, q); const out = d.subVectors(q, this.pos).dot(n) > rim, l = d.subVectors(q, last).length(); if (l > 1e-3 && W.raycast(o.set(last.x - n.z * z, last.y + HIP, last.z + n.x * z), d.divideScalar(l), l + (out ? 0.35 : 0.1))) hit = out ? 2 : 1; last.copy(q); } }
      if (hit === 1) return best; const open = !hit;
      if (open && room > wide) { best = way; wide = room; if (room > 0.72) break; }
    }
    return best;
  }
  /** Từ lúc rời chỗ bám tới khi ra khỏi rìa mái, hông có lúc nào lướt sát cột hay xà không: khoảng hở hẹp nhất trên đường, tính bằng mét. */
  private spare(way: Knot[], rim: number) {
    if (rim < 0.6) return 9; const q = new V(), near = { point: new V(), distance: 0, faceIndex: 0 }, D: number[] = []; for (let i = 0; i <= 14; i++) { along(way, way[1].t * i / 14, q); q.y += 0.93; const c = this.world.touch(q, 1, near); D.push(c ? c.distance : 1); }
    let m = 9; for (let i = 1; i < 14; i++) if (D[i] <= D[i - 1] && D[i] <= D[i + 1]) m = Math.min(m, D[i]); return Math.min(m, D[13]); // chỉ kể chỗ lại gần rồi mới rời xa: lúc đầu đang bám tường thì đương nhiên là sát
  }
  /** Trèo cao thêm `lift` tới đụng gầm mái thì có thật sự nhào ra được không: có lối ra rìa mà vướng cột cũng như không. */
  private outlet(n: THREE.Vector3, lift: number) { const y = this.pos.y; this.pos.y += lift; const ok = this.exits(n, 0, true).some(e => this.round(e.n, e)); this.pos.y = y; return ok; }
  /** Đụng gầm mái thì nhào ra ngoài rìa mái hiên theo hướng `out` rồi đáp lên mặt mái, hoặc bám lên mặt ngoài nếu phía trên rìa là vách. */
  private overEave(out: THREE.Vector3) {
    if (this.arcCool > 0 || this.qi < 4) return;
    const dir = new V(out.x, 0, out.z).normalize(), EASY = 0.55; type Exit = ReturnType<typeof this.exits>[0]; let e = null as Exit | null, way = null as Knot[] | null, gap = -1;
    const weigh = (c: Exit) => { const w = this.round(c.n, c), g = w ? this.spare(w, c.rim) : -1; if (g > gap + 0.05) { e = c; way = w; gap = g; } return gap >= EASY; };
    for (const all of [false, true]) if (this.exits(dir, 0, all).some(weigh) || way) break;
    // lối vừa chọn sượt sát đầu cột hay thanh xà thì xoè thêm vài hướng hai bên, lấy lối thoáng nhất
    if (e && gap < EASY) { const n = e.n.clone(); [0.25, -0.25, 0.45, -0.45, 0.7, -0.7].some(k => { const d = n.clone().applyAxisAngle(this.b.set(0, 1, 0), k), c = this.eave(d); return !!c && weigh({ n: d, cost: 0, ...c }); }); }
    if (!e || !way) { this.arcCool = 0.25; return; }
    this.arc = { a: this.pos.clone(), b: e.land, c: e.land, t: 0, T: way[way.length - 1].t, way, grip: e.grip };
    this.qi = Math.max(0, this.qi - 6); this.mode = 'air'; this.dash = 0; this.arcCool = 0.8; this.yaw = Math.atan2(-e.n.x, -e.n.z);
    this.emit('eave');
  }
  private follow(dt: number) {
    const q = this.arc!, p0 = this.pos.clone(), over = Math.max(0, q.t * q.T + dt - q.T); q.t = Math.min(1, q.t + dt / q.T);
    const s = q.t, u = 1 - s;
    if (q.way) along(q.way, s * q.T, this.pos); else this.pos.set(0, 0, 0).addScaledVector(q.a, u * u).addScaledVector(q.b, 2 * u * s).addScaledVector(q.c, s * s);
    this.vel.subVectors(this.pos, p0).divideScalar(Math.max(dt, 1e-3)); this.speed = this.vel.length(); this.airT += dt;
    this.eta = q.v ? u * q.T : 9;
    if (q.t >= 1 && q.grip) { this.arc = null; this.vel.copy(q.way![q.way!.length - 1].v); this.wallN.copy(q.grip); this.wallDir.set(0, 1, 0); this.wallSide = this.stuck = this.slips = 0; this.foot.copy(this.pos); this.mode = 'wall'; this.ceil = false; this.emit('kick'); return; } // nhào quanh mỏm nhô ra rồi đạp luôn lên mặt ngoài mà chạy tiếp
    if (q.t >= 1) { const e = q.way ? q.way[q.way.length - 1].v : new V().subVectors(q.c, q.b).multiplyScalar(2 / q.T), v = q.v ?? clamp(Math.hypot(e.x, e.z), 5, 9); this.arc = null; this.vel.set(Math.sin(this.yaw) * v, Math.min(-2, e.y), Math.cos(this.yaw) * v); this.noSnap = 0; this.jumps = 0; this.pos.addScaledVector(this.vel, over); } // rời cung với đúng vận tốc đang có
  }
  /** Trước mặt là bệ cao quá gối: nhún chân nhảy lên, giữ nguyên đà chạy. `dir`: hướng chạy, `far`: nhìn trước bao xa. */
  private mount(dir: THREE.Vector3, v: number, far: number) {
    const W = this.world, o = new V(), dn = new V(0, -1, 0), { x, y, z } = this.pos, d = dir.clone(), face = W.raycast(o.set(x, y + 0.42, z), d, far); if (!face || Math.abs(face.normal.y) > 0.5 || face.normal.dot(d) > -0.5) return false;
    const at = (l: number, h: number) => o.set(x + d.x * l, y + h, z + d.z * l), q = face.distance, top = W.raycast(at(q + 0.14, 1.4), dn, 1); if (!top || top.normal.y < 0.7) return false;
    // phía trên phải thoáng, có chỗ đặt chân; chỗ đáp ưu tiên giữ đúng nhịp chạy, hụt thì đáp ngay mép bệ
    const h = top.point.y - y, T = 0.30; let D = Math.max(v * T, q + 0.4); if (h < 0.42 || h > 1.25) return false;
    for (const k of [0.5, 1.35]) { const b = W.raycast(at(0, h + k), d, D + R); if (b) D = Math.min(D, b.distance - R - 0.06); } if (D < q + 0.3) return false;
    let g = W.raycast(at(D, h + 1), dn, 2.2); if (!g || g.normal.y < 0.6 || g.point.y > top.point.y + 0.35) { D = q + 0.4; g = W.raycast(at(D, h + 1), dn, 1.5); } const c = at(D, 0).clone().setY((g && g.normal.y > 0.6 ? g.point.y : top.point.y) + 0.02);
    if (W.raycast(o.copy(c).setY(c.y + 0.3), new V(0, 1, 0), 1.6)) return false;
    const u = 0.42, w = 2 * u * (1 - u), b = this.pos.clone().addScaledVector(d, clamp((q - 0.16 - D * u * u) / w, 0, D * 0.65)).setY(y + (h + 0.06 - (c.y - y) * u * u) / w); // đi được 42% quãng thì chân vừa qua mép bệ
    this.leave(); this.noSnap = 0; this.jumps = 0; this.arc = { a: this.pos.clone(), b, c, t: 0, T, v: Math.max(v, 3) }; this.yaw = Math.atan2(d.x, d.z); this.emit('vault'); return true;
  }
  /** Bước lên gờ thấp (bệ đá, bậc thềm) thay vì khựng lại. */
  private stepUp(wish: THREE.Vector3) {
    if (this.mount(wish, Math.hypot(this.vel.x, this.vel.z), R + 0.3)) return;
    const o = this.pos.clone().addScaledVector(wish, R + 0.22); o.y += 0.95;
    const h = this.world.raycast(o, new V(0, -1, 0), 0.9);
    if (h && h.normal.y > 0.75 && h.point.y - this.pos.y > 0.08 && !this.world.raycast(this.pos.clone().setY(this.pos.y + 1), new V(0, 1, 0), 1.4)) {
      const at = this.pos.clone(), high = h.point.y - at.y > 0.42; this.pos.y = h.point.y + 0.03; this.pos.addScaledVector(wish, 0.2);
      if (high) { const d = this.collide(); if (d && Math.hypot(d.x, d.z) > 0.06) this.pos.copy(at); } // gờ hẹp không đủ chỗ đứng thì thôi, đừng nhấc người lên rồi lại rơi xuống
    }
  }

  private foresee() {
    const v = this.vel, l = v.length(); this.eta = 9; if (this.mode === 'ground' || this.mode === 'wall' || this.mode === 'sword' || (this.mode === 'fly' && !this.sink) || v.y > -0.3) return;
    const h = this.world.raycast(this.a.copy(this.pos).setY(this.pos.y + 0.3), this.b.copy(v).divideScalar(l), l * 0.6 + 0.6); if (h && h.normal.y > 0.5) this.eta = Math.max(0, h.distance / l - 0.3 / -v.y);
    if (this.pos.y > this.sea) this.eta = Math.min(this.eta, (this.pos.y - this.sea) / -v.y); // mặt biển cũng đạp lên được
  }
  private updraft(dt: number) {
    this.inUpdraft = false;
    if (this.mode === 'ground') return;
    for (const u of UPDRAFTS) {
      const d = Math.hypot(this.pos.x - u.x, this.pos.z - u.z);
      if (d > u.r || this.pos.y > u.y1 || this.pos.y < u.y0 - 5) continue;
      this.inUpdraft = true; if (this.mode === 'sword' || this.aloft) { this.qi = Math.min(100, this.qi + TUNE.qi.updraft * dt); continue; }
      const top = clamp((u.y1 - this.pos.y) / 25, 0, 1);
      this.vel.y += (mix(3, 25, top) - this.vel.y) * damp(this.mode === 'dive' ? 0.6 : 3.2, dt);
      if (this.mode === 'glide') this.glidePitch = Math.max(this.glidePitch, 0.25);
      this.qi = Math.min(100, this.qi + TUNE.qi.updraft * dt); this.jumps = 0;
    }
  }

  private move(dt: number) {
    const was = this.mode === 'ground', vy = this.vel.y; if (!was) { this.lift = 0; this.groundN.set(0, 1, 0); } // vừa vượt nóc mái xong: quên độ dốc bên kia đi, kẻo chạm nóc lại bị hất lên
    const n = Math.min(12, Math.max(1, Math.ceil((this.speed * dt + Math.abs(vy) * dt) / 0.24)));
    let ground = false; this.ceil = this.bump = false;
    this.lastAir.copy(this.vel);
    for (let i = 0; i < n; i++) {
      this.pos.addScaledVector(this.vel, dt / n);
      const d = this.collide();
      if (d) {
        const l = d.length(); if (l < 1e-6) continue;
        d.divideScalar(l);
        if (was && this.foothill(d)) { this.pos.x -= d.x * l; this.pos.z -= d.z * l; this.pos.y += l / d.y - d.y * l; this.vel.y = Math.max(this.vel.y, -(this.vel.x * d.x + this.vel.z * d.z) / d.y); ground = true; continue; }
        if (was && this.curb(d)) { this.pos.x -= d.x * l; this.pos.z -= d.z * l; this.pos.y = this.curbY; ground = true; continue; }
        if (d.y > 0.52 && this.vel.y <= 0.5) ground = true;
        if (d.y < -0.45) this.ceil = true; if (Math.abs(d.y) < 0.45) this.bump = true;
        const into = this.vel.dot(d);
        if (into < 0) {
          this.vel.addScaledVector(d, -into);
          if (this.mode === 'glide' || this.mode === 'sword') this.gs = Math.max(this.mode === 'glide' ? 9 : -6, this.gs * (1 - (this.mode === 'glide' ? 0.5 : 0.8) * Math.min(1, -into / 20)));
          if (this.dash > 0 && into < -18) this.dash = 0;
        }
      }
    }
    if (this.mode === 'wall' || ((this.mode === 'sword' || this.mode === 'fly') && !this.sink)) return;
    if (this.noSnap <= 0 && (was || ground) && !this.onWater) {
      const at = this.pos.clone();
      const h = this.world.raycast(this.a.copy(this.pos).setY(this.pos.y + 0.75), this.b.set(0, -1, 0), 0.75 + (was ? 0.65 : 0.12));
      if (h && h.normal.y > 0.5 && this.vel.dot(h.normal) > (was ? 6 : 1.5)) ground = false; // đang bay rời khỏi sườn dốc (quệt nóc mái lúc lượn, chạy nhanh qua đỉnh dốc) thì bay tiếp, không hút người xuống
      else if (h && h.normal.y > 0.5) {
        ground = true; if (was) this.groundN.lerp(h.normal, 0.5).normalize(); else this.groundN.copy(h.normal); const lift = R * (1 / h.normal.y - 1) + 0.002;
        if (this.curbT <= 0 || h.point.y + lift >= this.curbY) { this.pos.y = mix(this.pos.y, h.point.y + lift, was ? 0.6 : 1); this.lift = mix(this.lift, lift, 0.3); }
      }
      else if (was && !ground) { this.pos.y -= 0.07; const d = this.collide(); ground = !!d && d.y > 0.52 * d.length(); this.pos.copy(at); } // chạy men mép bệ: tâm người đã ra ngoài mà chân còn tì trên gờ thì vẫn là đứng
    }
    if (!ground) { this.lift = 0; this.groundN.set(0, 1, 0); }
    if (ground && this.noSnap <= 0) {
      if (this.mode === 'sword') this.emit('unmount');
      if (!was) this.landed(-vy);
      this.mode = 'ground'; this.aloft = false; this.grounded = true; this.onWater = false; this.coyote = 0.12;
    } else if (was && !this.onWater) { this.mode = 'air'; this.grounded = false; this.airT = 0; this.coyote = 0.14; this.vel.y = clamp(this.vel.y, -1, 5); }
  }
  /** Đi bộ chậm từ chỗ phẳng tới chân dốc, chân thềm (`n`: hướng bị đẩy ra): nhấc thẳng lên theo mặt dốc chứ đừng đẩy lùi, kẻo người đứng khựng mãi ở đó. Phải dò thấy đúng mặt dốc ấy ở phía trước, để khỏi nhầm với góc tường. */
  private foothill(n: THREE.Vector3) {
    const f = Math.hypot(n.x, n.z); if (n.y < 0.55 || f < 0.17 || this.vel.x ** 2 + this.vel.z ** 2 > 16) return false;
    const h = this.world.raycast(this.b.set(this.pos.x - (n.x / f) * 0.34, this.pos.y + 0.7, this.pos.z - (n.z / f) * 0.34), new V(0, -1, 0), 1); return !!h && h.normal.dot(n) > 0.97;
  }
  /** Đang chạy mà vướng gờ thấp (bậc thềm, chân cột; `n`: hướng bị đẩy ra): nhấc người qua luôn, giữ nguyên đà chứ đừng khựng. */
  private curb(n: THREE.Vector3) {
    const f = Math.hypot(n.x, n.z), v = Math.hypot(this.vel.x, this.vel.z); if (v < 2.5 || f < 0.3 || n.y < -0.1 || this.onWater) return false;
    const x = n.x / f, z = n.z / f, { x: X, y: Y, z: Z } = this.pos, h = this.world.raycast(this.b.set(X - x * 0.46, Y + 0.62, Z - z * 0.46), new V(0, -1, 0), 0.62); if (!h || h.normal.y < 0.95) return false; // chỉ bậc có mặt phẳng; đá lởm chởm thì trườn qua như thường
    const s = h.point.y - Y; if (s < 0.02 || s > 0.42 || this.world.raycast(this.b.set(X, h.point.y + 0.45, Z), new V(-x, 0, -z), 0.8)) return false; // cao quá, hoặc ngay sau bậc là tường
    this.curbY = h.point.y + 0.01; this.curbT = 0.36 / v; return true;
  }
  private curbY = 0; private curbT = 0;
  private landed(v: number) {
    this.jumps = 0; this.landT = 0; this.dash = 0;
    const h = Math.hypot(this.lastAir.x, this.lastAir.z);
    if (h > TUNE.run) this.sprint = clamp((h - TUNE.run) / 9, 0, 1);
    if (v > 27) this.emit('hardland'); else if (this.airT > 0.1 || v > 3) this.emit('land'); // hẫng chân trong chớp mắt thì không tính là một cú đáp
  }

  private collide() {
    const s = this.seg, bx = this.box, before = this.t.copy(this.pos).clone(), B = this.world.body(this.pos), o = B.at; // tính trong toạ độ riêng của khối đất
    s.start.copy(this.pos).sub(o).y += R; s.end.copy(this.pos).sub(o).y += HGT - R;
    bx.makeEmpty().expandByPoint(s.start).expandByPoint(s.end).expandByScalar(R);
    const p = this.a, q = this.b; let hit = false;
    B.bvh.shapecast({
      intersectsBounds: (b: THREE.Box3) => b.intersectsBox(bx),
      intersectsTriangle: (tri: any) => {
        const d = tri.closestPointToSegment(s, p, q);
        if (d < R) { const dir = q.sub(p); if (dir.lengthSq() < 1e-10) return; dir.normalize().multiplyScalar(R - d); s.start.add(dir); s.end.add(dir); hit = true; }
      },
    });
    if (!hit) return null;
    this.pos.copy(s.start).add(o).y -= R;
    return this.pos.clone().sub(before);
  }

  /** Mặt biển dưới chân; trong lòng Hải Nhãn thì không có, xem `seaAt`. */
  private get sea() { return seaAt(this.pos.x, this.pos.z, this.pos.y); }
  private water(dt: number) {
    const w = this.sea; if (w < 0 && this.onWater) { this.onWater = false; this.mode = 'air'; this.aloft = false; } // chạy quá mép Hải Nhãn thì rơi theo thác
    if (this.mode === 'ground' && this.onWater) {
      this.pos.y = w; this.qi = Math.max(0, this.qi - TUNE.qi.water * this.thrift * this.gift.water * dt);
      if (this.qi <= 0 || Math.hypot(this.vel.x, this.vel.z) < 3.2) this.drown();
      return;
    }
    if (this.mode === 'sword' || this.aloft) { if (this.pos.y < w + 0.75 && !(this.sink && this.mode !== 'air')) { this.pos.y = mix(this.pos.y, w + 0.75, damp(18, dt)); this.vel.y = Math.max(this.vel.y, 0); this.lifting = Math.max(this.lifting, 0); } return; } // là là mặt biển
    if (this.pos.y > w + 0.02 || this.mode === 'ground' || this.mode === 'wall') { if (this.pos.y < w - 0.6) this.drown(); return; }
    if (this.vel.y > 0) return;
    if (this.qi > 5 && Math.hypot(this.vel.x, this.vel.z) > 4 && this.vel.y > -45) {
      this.landed(5); this.emit('splash'); this.mode = 'ground'; this.aloft = false; this.onWater = true; this.pos.y = w; this.vel.y = 0;
    } else this.drown();
  }
  private drown() {
    this.emit('drown'); this.pos.copy(this.safe).y += 0.5; this.yaw = this.safeYaw; this.vel.set(0, 0, 0);
    this.qi = 60; this.onWater = false; this.mode = 'air'; this.aloft = false; this.jumps = 0; this.dash = 0;
  }
  private recover(dt: number) {
    if (this.mode === 'ground' && !this.onWater) {
      this.qi = Math.min(100, this.qi + TUNE.qi.regen * dt);
      this.safeT += dt;
      if (this.safeT > 0.5 && this.pos.y > this.sea + 1.2) { this.safeT = 0; this.safe.copy(this.pos); this.safeYaw = this.yaw; }
    }
    if (this.pos.y < (this.sea < 0 ? -150 : -20)) this.drown();
  }
}
