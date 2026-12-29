import '@fontsource/charm/vietnamese-400.css';
import '@fontsource/charm/latin-400.css';
import '@fontsource/charm/vietnamese-700.css';
import '@fontsource/charm/latin-700.css';
import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import './ui/style.css';
import * as THREE from 'three';
import { installFog, uTime } from './core/shading';
import { World } from './world/world';
import { Input } from './core/input';
import { Player } from './player/controller';
import { Character } from './player/character';
import { loadBody } from './player/body';
import { Follow } from './player/camera';
import { Post, Effects } from './core/fx';
import { Pace } from './core/pace';
import { QiArt } from './core/qi';
import { PALMS, type PalmKind } from './player/palm';
import { Sound } from './core/audio';
import { Orbs, ORB_SITES } from './world/orbs';
import { clamp, damp } from './core/noise';
import { Tuning } from './ui/tuning';
import { save, store } from './play/save';
import { COURSES } from './play/courses';
import { Trials, listCourses, showResult, type Result } from './play/trials';
import { Lesson, YARD, YARD_YAW } from './play/lesson';

const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
installFog();
const canvas = $<HTMLCanvasElement>('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const cam = new THREE.PerspectiveCamera(58, 1, 0.2, 7000);
const START = new THREE.Vector3(9, 72, 49), START_YAW = Math.PI + 0.12;

const world = new World(), input = new Input(canvas), sound = new Sound(), orbs = new Orbs(), tuning = new Tuning();
let player: Player, hero: Character, follow: Follow, post: Post, fx: Effects, art: QiArt;
let trials: Trials, lesson: Lesson, view: 'home' | 'trials' | 'result' = 'home', over = 0, result: Result | null = null, near: (typeof COURSES)[number] | null = null, savedAt = 0;
/** Đang chờ đếm ngược: người vẫn đứng thở nhưng không nhận phím. */
const IDLE = { axis: () => ({ f: 0, r: 0 }), hit: () => false, held: () => false } as unknown as Input;
let playing = false, elapsed = save.orbTime, finished = false, dim = 0, best = 0;
const most = Math.min(devicePixelRatio, 1.5), pace = new Pace(most, most, () => resize());
try { best = +(localStorage.getItem('dapvan.best') ?? 0); } catch { /* trình duyệt chặn lưu trữ */ }

function resize() {
  renderer.setPixelRatio(pace.pr); renderer.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); post?.resize(innerWidth, innerHeight, pace.pr);
}
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let toastT = 0;
function toast(s: string, t = 2.4) { const e = $('toast'); e.textContent = s; e.classList.add('on'); toastT = t; }

function place(at: THREE.Vector3, yaw: number) { player.spawn(at, yaw); follow.yaw = yaw; follow.pitch = -0.1; follow.snap(); hero.snap(); }
function restart() { if (lesson.on) place(YARD, YARD_YAW); else if (trials.on) trials.again(); else place(START, START_YAW); }
function keep() { save.orbs = [...orbs.got]; save.orbTime = elapsed; savedAt = elapsed; store(); }
/** Ba trang của màn hình chờ: mở đầu, bảng thử thách, kết quả. */
function show(v: typeof view) {
  view = v; for (const k of ['home', 'trials', 'result']) $(`v-${k}`).hidden = k !== v; if (v === 'trials') listCourses($('list'), c => fly(c)); if (v === 'result' && result) showResult(result);
  const run = trials.on && trials.phase !== 'done'; $('go').textContent = started ? (run ? 'Bay tiếp' : lesson.on ? 'Tập tiếp' : 'Bay tiếp') : 'Xuất phát'; $('m-quit').hidden = !run; $('m-trials').hidden = $('m-lesson').hidden = false; $('m-orbs').hidden = !finished;
  $<HTMLElement>(v === 'home' ? 'go' : v === 'result' ? 'r-again' : 't-back').focus({ preventScroll: true });
}
/** Bày lại màn hình chơi theo việc đang làm: bay tự do, tập hay thi. */
function dress() { const t = trials.on; orbs.group.visible = !t && !lesson.on; $('goal').hidden = !t; $('keys').hidden = t || lesson.on; document.querySelector<HTMLElement>('.count')!.hidden = $('timer').hidden = lesson.on; $('all').textContent = `${ORB_SITES.length} Phong Linh`; $('near').hidden = true; }
function fly(c: (typeof COURSES)[number]) { if (lesson.on) lesson.stop(true); over = 0; trials.start(c); toast(c.name, 1.6); started = true; play(); }
function free() { if (trials.on) trials.quit(); over = 0; }
function teach() { free(); lesson.start(); place(YARD, YARD_YAW); started = true; play(); }
function play() { playing = input.active = true; $('menu').hidden = true; $('hud').hidden = false; dress(); canvas.focus(); input.lock(); sound.start(); }
function tune(on: boolean) {
  input.free = on; tuning.show(on); $('keys').hidden = on || trials.on || lesson.on;
  if (on) { if (input.locked) document.exitPointerLock(); } else if (playing) input.lock();
}
function pause(v: typeof view = 'home') { if (!playing) return; playing = input.active = false; input.endFrame(); $('menu').hidden = false; $('hud').hidden = true; sound.suspend(); tune(false); show(v); keep(); if (input.locked) document.exitPointerLock(); }
input.onLockLost = () => pause();

const proj = new THREE.Vector3();
function hud(dt: number) {
  if (trials.on) trials.hud(); else { $('got').textContent = String(orbs.got.size); $('timer').textContent = fmt(elapsed); }
  $('qi').style.strokeDasharray = `${player.qi.toFixed(1)} 200`;
  const q = document.querySelector('.qi')!; q.classList.toggle('low', player.qi < 25); q.classList.toggle('gust', player.inUpdraft);
  document.querySelectorAll('#pips circle').forEach((c, i) => c.classList.toggle('used', i < player.jumps));
  $('spd').textContent = String(Math.round(player.speed * (player.mode === 'ground' && player.speed < 3.5 ? 0 : 3.6))); $('alt').textContent = String(Math.max(0, Math.round(player.pos.y)));
  toastT -= dt; if (toastT < 0) $('toast').classList.remove('on');
  const aim = trials.target ?? lesson.target, n = aim ? { p: aim, d: aim.distanceTo(player.pos) } : trials.on || lesson.on ? null : orbs.nearest(player.pos), g = $('guide'); g.hidden = !n; g.classList.toggle('gold', !!aim);
  near = trials.on || lesson.on || player.mode !== 'ground' ? null : COURSES.find(c => Math.hypot(player.pos.x - c.start[0], player.pos.y - c.start[1], player.pos.z - c.start[2]) < 6) ?? null; $('near').hidden = !near; if (near) $('near').lastElementChild!.textContent = `Bay thử thách ${near.name}`;
  if (n) {
    proj.copy(n.p).project(cam); let { x, y } = proj; if (proj.z > 1) { x = -x; y = -Math.abs(y) - 1; }
    const m = Math.max(Math.abs(x) / 0.88, Math.abs(y) / 0.76, 1); x /= m; y /= m;
    g.style.transform = `translate(${((x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((-y * 0.5 + 0.5) * innerHeight - 30).toFixed(1)}px) translate(-50%, -100%)`;
    g.lastElementChild!.textContent = `${Math.round(n.d)} m`;
  }
}

const hits: string[] = [];
function step(dt: number) {
  uTime.value += dt;
  if (playing) {
    if (!finished && !trials.on && !lesson.on) { elapsed += dt; if (elapsed - savedAt > 15) keep(); } follow.look(input, dt, player);
    if (input.hit('KeyR') && trials.phase !== 'done') restart();
    if (input.hit('KeyT')) { if (trials.on) toast('Đang thi, cảm giác bay giữ ở mức chuẩn', 1.6); else tune(!tuning.open); }
    if (input.hit('Tab')) { pause('trials'); return; }
    if (input.hit('KeyG') && near) fly(near);
    if (lesson.on && input.hit('Enter')) lesson.stop(true);
    if (input.hit('KeyH')) $('keys').classList.toggle('off');
    if (input.hit('KeyZ')) toast(player.walk ? 'Chạy' : 'Đi bộ', 1.2);
    if (input.hit('KeyM')) toast(sound.toggle() ? 'Tắt tiếng' : 'Bật tiếng', 1.2);
    // chia nhỏ bước vật lý khi khung hình chậm; phím vừa nhấn chỉ tính ở bước đầu
    const n = Math.ceil(dt / 0.0175);
    for (let i = 0; i < n; i++) { player.update(dt / n, trials.held ? IDLE : input, follow.yaw, follow.pitch); if (i === 0) input.endFrame(); }
    for (const e of player.events) {
      hero.onEvent(e); fx.onEvent(e, player); sound.event(e); if (e.startsWith('hit')) hits.push(e); if (e === 'palm3' || e === 'palm4' || e === 'palm5') toast(PALMS[+e[4] as PalmKind].name, 1.1);
      if (e === 'dash') follow.kick(0.5); if (e === 'leap') follow.kick(0.8); if (e === 'hardland') follow.kick(1);
      if (e === 'drown') { dim = 1; if (trials.fell()) toast('Rơi xuống biển, trở lại vòng vừa qua', 1.6); else toast('Hết khí, rơi xuống biển', 1.6); follow.snap(); }
    }
    lesson.step(dt, player.events); player.events.length = 0; trials.step(dt, cam.position); if (over > 0 && (over -= dt) <= 0) { pause('result'); return; }
    const f = trials.on || lesson.on ? -1 : orbs.update(uTime.value, player.pos, cam.position);
    if (f >= 0) {
      sound.chime(orbs.got.size); player.qi = 100; player.jumps = 0; fx.ring(player.pos.clone().setY(player.pos.y + 1), 5);
      if (orbs.got.size < ORB_SITES.length) keep(); else {
        finished = true; const rec = !best || elapsed < best;
        if (rec) { best = elapsed; try { localStorage.setItem('dapvan.best', String(best)); } catch { /* bỏ qua */ } }
        keep(); toast(`Đủ mười bốn Phong Linh trong ${fmt(elapsed)}${rec ? ', kỷ lục mới' : `, kỷ lục ${fmt(best)}`}`, 9);
      }
      if (!finished) toast(ORB_SITES[f][0]);
    }
  }
  hero.update(dt, player); if (playing) trials.record();
  // hiệu ứng chưởng sinh ra sau khi tay đã vào vị trí của khung hình này
  for (const e of hits) { art.onEvent(e, player, hero); follow.kick(({ hit1: 0.22, hit2: 0.22, hit3: 0.45, hit4: 0.4, hit5: 0.9 } as Record<string, number>)[e]); } hits.length = 0;
  if (playing || !ready) follow.update(dt, player, hero.side);
  else if (!started) { // khung cảnh ở màn mở đầu
    const a = uTime.value * 0.03; follow.yaw = START_YAW + 0.5 + Math.sin(a) * 0.35; follow.pitch = -0.04; follow.update(dt, player);
  }
  fx.update(dt, player, hero, cam, renderer.domElement.height); follow.kick(art.update(dt, player, hero, cam.position)); world.followSun(player.pos);
  dim *= 1 - damp(2.2, dt);
  if (playing) hud(dt);
  const fd = Math.hypot(player.pos.x + 165, player.pos.y - 45, player.pos.z - 25);
  sound.update(player.speed, player.pos.y, clamp(1 - fd / 130, 0, 1) ** 2);
}
let ready = false, started = false, last = 0;
const draw = (dt: number) => { world.update(cam, hero.stand); hero.prepare(renderer, cam); post.render(dt, player, dim); };
function frame(now: number) {
  const dt = Math.min(pace.tick(Math.min(0.1, (now - last) / 1000 || 0.016)), 0.05); last = now;
  step(dt); draw(dt);
}

async function boot() {
  resize();
  const body = loadBody(); body.catch(() => {}); // tải song song với lúc dựng cảnh
  await world.build((p, l) => { $('bar').style.width = `${p * 100}%`; $('go').textContent = `${l}…`; });
  world.bakeEnvironment(renderer); world.scene.add(orbs.group);
  player = new Player(world); hero = new Character(world.scene, await body); follow = new Follow(cam, world); fx = new Effects(world.scene); art = new QiArt(world.scene, world, fx); post = new Post(renderer, world.scene, cam);
  trials = new Trials(world.scene, hero, player, sound, fx, { place, finish: r => { result = r; over = 1.5; toast(r.medal < 0 ? 'Về đích' : `Hạng ${['Vàng', 'Bạc', 'Đồng'][r.medal]}`, 1.4); } });
  lesson = new Lesson(world.scene, player, sound, skipped => { dress(); toast(skipped ? 'Bay tự do' : 'Thành thạo rồi. Nhấn Tab để chọn thử thách', skipped ? 1.6 : 4.5); });
  orbs.restore(save.orbs); finished = orbs.got.size === ORB_SITES.length;
  resize(); restart(); await pace.measure();
  for (let i = 0; i < 90; i++) { player.update(1 / 60, input, follow.yaw, follow.pitch); hero.update(1 / 60, player); } player.events.length = 0;
  // vẽ thử một khung có đủ mọi thứ, kể cả vật đang ẩn, ở xa hay khuất sau lưng, để dịch sẵn chương trình vẽ, lúc chơi khỏi khựng
  world.update(cam, hero.stand); hero.prepare(renderer, cam);
  const hid: THREE.Object3D[] = [], cut: THREE.Object3D[] = [];
  world.scene.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } if (o.frustumCulled) { cut.push(o); o.frustumCulled = false; } });
  post.render(0.016, player, 0); for (const o of hid) o.visible = false; for (const o of cut) o.frustumCulled = true;
  ready = true; $('bar').style.width = '100%'; $('bar').parentElement!.classList.add('done');
  const press = (id: string, f: () => void) => { $(id).onclick = f; };
  $<HTMLButtonElement>('go').disabled = false; show('home');
  press('go', () => { if (!started && !save.lesson) teach(); else { if (trials.phase === 'done') free(); started = true; play(); } });
  press('m-trials', () => show('trials')); press('m-lesson', teach); press('m-quit', () => { free(); restart(); play(); });
  press('m-orbs', () => { finished = false; orbs.reset(); elapsed = 0; keep(); free(); restart(); play(); });
  press('t-back', () => show(trials.phase === 'done' ? 'result' : 'home')); press('r-again', () => { trials.again(); play(); }); press('r-list', () => show('trials')); press('r-free', () => { free(); play(); });
  addEventListener('keydown', e => { if (playing) return; if (view === 'result' && e.code === 'KeyR') $('r-again').click(); else if (e.code === 'Escape' && view !== 'home') show('home'); });
  addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('keydown', e => { if (e.code === 'Escape' && playing) pause(); });
  renderer.setAnimationLoop(frame);
  if (import.meta.env.DEV) { const kit = { trials, lesson, fly, free, place, save, world, player, hero, follow, input, orbs, renderer, cam, step, post, fx, THREE, draw: () => draw(0.016), loop: (on: boolean) => renderer.setAnimationLoop(on ? frame : null), pace }; (await import('./debug')).installDebug(kit); (await import('./play/pilot')).installPilot(kit); }
}
boot().catch(e => { console.error(e); $('go').textContent = 'Trình duyệt không dựng được cảnh 3D (cần WebGL 2)'; });
