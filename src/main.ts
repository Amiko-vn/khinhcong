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
let playing = false, elapsed = 0, finished = false, dim = 0, best = 0;
const most = Math.min(devicePixelRatio, 1.5), pace = new Pace(most, most, () => resize());
try { best = +(localStorage.getItem('dapvan.best') ?? 0); } catch { /* trình duyệt chặn lưu trữ */ }

function resize() {
  renderer.setPixelRatio(pace.pr); renderer.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); post?.resize(innerWidth, innerHeight, pace.pr);
}
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let toastT = 0;
function toast(s: string, t = 2.4) { const e = $('toast'); e.textContent = s; e.classList.add('on'); toastT = t; }

function restart() { player.spawn(START, START_YAW); follow.yaw = START_YAW; follow.pitch = -0.1; follow.snap(); hero.snap(); }
function play() {
  if (finished) { finished = false; orbs.reset(); elapsed = 0; restart(); }
  playing = input.active = true; $('menu').hidden = true; $('hud').hidden = false; canvas.focus(); input.lock(); sound.start();
}
function tune(on: boolean) {
  input.free = on; tuning.show(on); $('keys').hidden = on;
  if (on) { if (input.locked) document.exitPointerLock(); } else if (playing) input.lock();
}
function pause() { if (!playing) return; playing = input.active = false; $('menu').hidden = false; $('hud').hidden = true; $('go').textContent = finished ? 'Bay lại từ đầu' : 'Bay tiếp'; sound.suspend(); tune(false); if (input.locked) document.exitPointerLock(); }
input.onLockLost = pause;

const proj = new THREE.Vector3();
function hud(dt: number) {
  $('got').textContent = String(orbs.got.size); $('timer').textContent = fmt(elapsed);
  $('qi').style.strokeDasharray = `${player.qi.toFixed(1)} 200`;
  const q = document.querySelector('.qi')!; q.classList.toggle('low', player.qi < 25); q.classList.toggle('gust', player.inUpdraft);
  document.querySelectorAll('#pips circle').forEach((c, i) => c.classList.toggle('used', i < player.jumps));
  $('spd').textContent = String(Math.round(player.speed * (player.mode === 'ground' && player.speed < 3.5 ? 0 : 3.6))); $('alt').textContent = String(Math.max(0, Math.round(player.pos.y)));
  toastT -= dt; if (toastT < 0) $('toast').classList.remove('on');
  const n = orbs.nearest(player.pos), g = $('guide'); g.hidden = !n;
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
    elapsed += finished ? 0 : dt; follow.look(input, dt, player);
    if (input.hit('KeyR')) restart();
    if (input.hit('KeyT')) tune(!tuning.open);
    if (input.hit('KeyH')) $('keys').classList.toggle('off');
    if (input.hit('KeyZ')) toast(player.walk ? 'Chạy' : 'Đi bộ', 1.2);
    if (input.hit('KeyM')) toast(sound.toggle() ? 'Tắt tiếng' : 'Bật tiếng', 1.2);
    // chia nhỏ bước vật lý khi khung hình chậm; phím vừa nhấn chỉ tính ở bước đầu
    const n = Math.ceil(dt / 0.0175);
    for (let i = 0; i < n; i++) { player.update(dt / n, input, follow.yaw, follow.pitch); if (i === 0) input.endFrame(); }
    for (const e of player.events) {
      hero.onEvent(e); fx.onEvent(e, player); sound.event(e); if (e.startsWith('hit')) hits.push(e); if (e === 'palm3' || e === 'palm4' || e === 'palm5') toast(PALMS[+e[4] as PalmKind].name, 1.1);
      if (e === 'dash') follow.kick(0.5); if (e === 'leap') follow.kick(0.8); if (e === 'hardland') follow.kick(1);
      if (e === 'drown') { dim = 1; toast('Hết khí, rơi xuống biển', 1.6); follow.snap(); }
    }
    player.events.length = 0;
    const f = orbs.update(uTime.value, player.pos, cam.position);
    if (f >= 0) {
      sound.chime(orbs.got.size); player.qi = 100; player.jumps = 0; fx.ring(player.pos.clone().setY(player.pos.y + 1), 5);
      if (orbs.got.size === ORB_SITES.length) {
        finished = true; const rec = !best || elapsed < best;
        if (rec) { best = elapsed; try { localStorage.setItem('dapvan.best', String(best)); } catch { /* bỏ qua */ } }
        toast(`Đủ mười bốn Phong Linh trong ${fmt(elapsed)}${rec ? ', kỷ lục mới' : `, kỷ lục ${fmt(best)}`}`, 9);
      } else toast(ORB_SITES[f][0]);
    }
  }
  hero.update(dt, player);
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
  resize(); $('all').textContent = String(ORB_SITES.length);
  const body = loadBody(); body.catch(() => {}); // tải song song với lúc dựng cảnh
  await world.build((p, l) => { $('bar').style.width = `${p * 100}%`; $('go').textContent = `${l}…`; });
  world.bakeEnvironment(renderer); world.scene.add(orbs.group);
  player = new Player(world); hero = new Character(world.scene, await body); follow = new Follow(cam, world); fx = new Effects(world.scene); art = new QiArt(world.scene, world, fx); post = new Post(renderer, world.scene, cam);
  resize(); restart(); await pace.measure();
  for (let i = 0; i < 90; i++) { player.update(1 / 60, input, follow.yaw, follow.pitch); hero.update(1 / 60, player); } player.events.length = 0;
  // vẽ thử một khung có đủ mọi thứ, kể cả vật đang ẩn, ở xa hay khuất sau lưng, để dịch sẵn chương trình vẽ, lúc chơi khỏi khựng
  world.update(cam, hero.stand); hero.prepare(renderer, cam);
  const hid: THREE.Object3D[] = [], cut: THREE.Object3D[] = [];
  world.scene.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } if (o.frustumCulled) { cut.push(o); o.frustumCulled = false; } });
  post.render(0.016, player, 0); for (const o of hid) o.visible = false; for (const o of cut) o.frustumCulled = true;
  ready = true; $('bar').style.width = '100%'; $('bar').parentElement!.classList.add('done');
  const b = $<HTMLButtonElement>('go'); b.disabled = false; b.textContent = 'Xuất phát'; b.focus();
  b.onclick = () => { started = true; play(); };
  addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('keydown', e => { if (e.code === 'Escape' && playing) pause(); });
  renderer.setAnimationLoop(frame);
  if (import.meta.env.DEV) (await import('./debug')).installDebug({ world, player, hero, follow, input, orbs, renderer, cam, step, post, fx, THREE, draw: () => draw(0.016), loop: (on: boolean) => renderer.setAnimationLoop(on ? frame : null), pace });
}
boot().catch(e => { console.error(e); $('go').textContent = 'Trình duyệt không dựng được cảnh 3D (cần WebGL 2)'; });
