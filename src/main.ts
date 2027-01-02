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
import { installFog, uTime, VIEW } from './core/shading';
import { World } from './world/world';
import { Input } from './core/input';
import { Player } from './player/controller';
import { Character } from './player/character';
import { loadBody, type Body } from './player/body';
import { begin, later, paint, settled } from './core/files';
import { LOST } from './core/unpack';
import { stage } from './core/larder';
import { twin } from './player/puppet';
import { Follow } from './player/camera';
import { Post, Effects } from './core/fx';
import { Pace } from './core/pace';
import { QiArt } from './core/qi';
import { kindOf, PALMS, RITES, SPELLS } from './player/palm';
import { Ghosts, setWheel, Titan } from './player/echo';
import { Ascent } from './play/ascent';
import { Aura } from './play/aura';
import { rankOf } from './player/regalia';
import { Hole, HOLE, VOID } from './play/hole';
import { Sound } from './core/audio';
import { Orbs, ORB_SITES } from './world/orbs';
import { titleOf } from './world/wild/isles';
import { Voyage } from './play/voyage';
import { Wonders } from './play/wonders';
import { Veins, VEINS } from './world/veins';
import { clamp, damp } from './core/noise';
import { Tuning } from './ui/tuning';
import { Setup } from './ui/setup';
import { save, store, truth, veil } from './play/save';
import { Hide } from './play/hide';
import { gapOf, kinMight, pierce, versus } from './play/rank';
import { TU } from './sect/lore';
import { read, TAG, Tags, tint, type Mark } from './ui/tags';
import { Lesson, YARD, YARD_YAW } from './play/lesson';
import { REALMS, BELL, Path } from './play/realm';
import { ALTAR, atAltar, Storm, TRIAL } from './play/storm';
import { Core } from './play/core';
import { Infant } from './play/infant';
import { FlySword } from './play/flysword';
import { Herbs, HERBS, type Spot } from './play/herbs';
import { Atlas } from './ui/map';
import { far, reachOf, way } from './ui/way';
import { region } from './world/lands';
import { Horde } from './ma/horde';
import { CLOUDS, REGION, REGIONS, wildAt, wildGround, wrap, mark } from './world/wild/regions';
import { Vital } from './play/vital';
import { Arts } from './play/arts';
import { Roster } from './ui/roster';
import { DHARMA } from './play/dharma';
import { Herds } from './beast/herd';
import { Spirits } from './beast/spirit';
import { afoot, huge } from './beast/far';
import { LATE, type Foe, type Tu } from './beast/foe';
import { FIEND, isTu } from './beast/tuhung';
import { Beasts, LAIRS, sealOf } from './beast/beasts';
import { Folk } from './folk/folk';
import { Life } from './life/life';
import { RIVALS } from './life/rivals';
import { Spar, type Host } from './life/spar';
import { Sect } from './sect/sect';
import { Court } from './court/court';
import type { Person } from './folk/people';

const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
installFog();
const canvas = $<HTMLCanvasElement>('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
{ // lưới đang có 0 bản hay 0 mặt: three vẫn đổi chất liệu, nối dữ liệu cho nó rồi mới thấy là không có gì để vẽ, mỗi khung tốn mấy chục lượt như vậy. Lần đầu với mỗi chất liệu thì vẫn cho qua, để chương trình và ảnh được đưa lên card từ trước
  const raw = renderer.renderBufferDirect, met = new WeakMap<object, WeakSet<object>>();
  renderer.renderBufferDirect = (cam, scene, g, mat, o, part) => {
    if ((o as THREE.InstancedMesh).count === 0 && (o as THREE.InstancedMesh).isInstancedMesh || g.drawRange.count === 0 || (g as THREE.InstancedBufferGeometry).instanceCount === 0) { const k = met.get(o) ?? met.set(o, new WeakSet()).get(o)!; if (k.has(mat)) return; k.add(mat); }
    raw(cam, scene, g, mat, o, part);
  };
}
const cam = new THREE.PerspectiveCamera(58, 1, 0.2, 11000);
const START = new THREE.Vector3(9, 72, 49), START_YAW = Math.PI + 0.12;

const world = new World(), input = new Input(canvas), sound = new Sound(), orbs = new Orbs(), tuning = new Tuning();
let player: Player, hero: Character, follow: Follow, post: Post, fx: Effects, art: QiArt;
let spar: Spar, hide: Hide, tags: Tags, roster: Roster;
const aura = new Aura(); let titan: Titan, ghosts: Ghosts, ascent: Ascent, /** Pháp tướng hiện ra mừng đột phá Hóa Thần: còn mấy giây. */ regal = 0; /** Nhật thực sau đầu pháp tướng lúc lên Luyện Hư. */ let nether: Hole | null = null;
const core = new Core(), infant = new Infant(), blade = new FlySword();
let horde: Horde, cardT = 0; let atlas: Atlas, herbs: Herbs, reach: { s: Spot; t: number } | null = null, /** Vùng đang đứng; biển khơi là chuỗi rỗng, vừa vào game thì chưa có. */ land: string | null = null, landT = 0, windT = 0, burnT = 0;
let veins: Veins, path: Path, storm: Storm, sat = 0, here = -1, glory = 0, savedT = 0;
let voyage: Voyage, wonders: Wonders, herds: Herds, spirits: Spirits, life: Life, sect: Sect, court: Court, folk: Folk, /** Khúc Thanh Tâm: còn mấy giây hút linh khí nhanh gấp rưỡi. */ calm = 0;
let beasts: Beasts, vital: Vital, arts: Arts, fell = false, /** Hình khựng lại lúc trúng đòn, và chậm lại lúc hạ được yêu thú. */ stop = 0, slow = 0, wound = 0, /** Vừa tự tay bỏ khoá thì một lúc không tự khoá lại; và bao lâu nữa thì lại báo bị phát hiện. */ freeT = 0, foeT = 0, hintT = 0, /** Đã chỉ cách đỡ đòn phe ác một lần chưa. */ taught = false;
let /** Số hiệu từng đòn của linh thú, đếm lùi để khỏi trùng chưởng của mình. */ kinHit = -1e6;
let lesson: Lesson, /** Đã nhắc cách ngự không mấy lần. */ soared = 0, playing = false, finished = false, dim = 0;
const most = Math.min(devicePixelRatio, 1.5), pace = new Pace(most, most, () => post?.scale(pace.pr / most));

function resize() {
  renderer.setPixelRatio(most); renderer.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); post?.resize(innerWidth, innerHeight, most); post?.scale(pace.pr / most);
}
/** Trong lời nhắc, [G] là phím G, [2] là phím số 2, hoặc nút tương ứng khi đang cầm tay cầm. */
const keyed = (s: string) => s.replace(/\[(Space|Shift|Tab|[A-Z0-9=~-])\]/g, (_, k) => (input.pad.on ? input.pad.label(k === 'Space' ? k : k === 'Shift' ? 'ShiftLeft' : k === 'Tab' ? 'PadBack' : ({ '-': 'Minus', '=': 'Equal', '~': 'Backquote' } as Record<string, string>)[k] ?? `${k < 'A' ? 'Digit' : 'Key'}${k}`) : k));
let toastT = 0;
function toast(s: string, t = 2.4) { const e = $('toast'); e.textContent = keyed(s); e.classList.toggle('under', cardT > 0 && !$('card').classList.contains('low')); /* thẻ tên lớn đang hiện thì nhường chỗ */ e.classList.add('on'); toastT = t; }

function place(at: THREE.Vector3, yaw: number) { sect?.quit(); court?.quit(); player.spawn(at, yaw); follow.yaw = yaw; follow.pitch = -0.1; follow.snap(); hero.snap(); }
/** Đòn trúng yêu thú: khựng một nhịp ngắn, rung máy; đòn kết liễu thì cả cảnh chậm lại. */
function struck(k: number, dead: boolean) { if (k > 0.8) stop = Math.max(stop, 0.018 + 0.026 * k); follow.kick(Math.min(1.2, 0.16 + 0.24 * k)); if (dead) { slow = 1.1; follow.kick(1); post.gold = Math.max(post.gold, 0.35); } }
function restart() { beasts.calm(); ascent.clear(); arts.clear(); if (storm.on) { storm.stop(); toast('Rời đài độ kiếp, thiên kiếp tan', 2.4); } if (lesson.on) place(YARD, YARD_YAW); else place(START, START_YAW); }
/** Chữ lớn bật lên giữa màn hình. */
function shout(s: string) { const e = $('feat'); e.textContent = s; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
function keep() { save.orbs = [...orbs.got]; save.veins = [...veins.left]; save.at = Date.now(); store(); }
const AGAIN = 'Tu luyện lại từ đầu';
const setup = new Setup({ sound, tuning, state: () => ({ title: path.title, power: path.ripe ? 'Viên mãn' : `Tu vi ${Math.floor(path.power)}/${path.realm.need}`, part: path.part }), use: gain => { // tu vi chỉ đầy tới mức viên mãn của cảnh giới đang có, phần thừa bỏ đi như mọi nguồn tu vi khác
  gain = Math.max(gain, truth() > 5 ? path.realm.need / 4 : 0); // từ Hợp Thể mỗi cảnh giới cần hàng vạn tu vi: mỗi lần nhập mã được một phần tư
  if (path.full) return [false, path.ripe ? `${path.realm.name} đã viên mãn. Lên đài độ kiếp trên đỉnh núi để đột phá, rồi hãy nhập tiếp` : 'Đã tới cảnh giới cao nhất của bản này'];
  const was = path.power; path.add(gain); keep(); const n = `Tu vi thêm ${Math.round(path.power - was)}`; return [true, path.ripe ? `${n}, ${path.realm.name} viên mãn. Lên đài độ kiếp trên đỉnh núi để đột phá` : n];
} });
function menu() { setup.show(false); $('m-set').hidden = false; $('go').textContent = started ? (lesson.on ? 'Tập tiếp' : 'Bay tiếp') : 'Xuất phát'; $('m-lesson').hidden = false; $('m-orbs').hidden = !finished; const w = $('m-again'); w.hidden = !save.power && !save.realm; w.textContent = AGAIN; $('go').focus({ preventScroll: true }); }
/** Bày lại màn hình chơi theo việc đang làm: bay tự do hay tập. */
function dress() { player.novice = lesson.on; input.pad.rank = save.realm; document.querySelectorAll<HTMLElement>('.high').forEach(e => { e.hidden = save.realm < 6; }); document.querySelectorAll<HTMLElement>('[data-fly]').forEach(e => { e.hidden = !player.gift.fly; }); orbs.group.visible = veins.group.visible = beasts.group.visible = horde.group.visible = folk.group.visible = life.group.visible = spirits.group.visible = herds.group.visible = sect.group.visible = !lesson.on; court.group.visible &&= !lesson.on; $('arts').hidden = $('rites').hidden = lesson.on; $('keys').hidden = lesson.on; $('path').hidden = lesson.on; }
function teach() { storm.stop(); arts.clear(); beasts.calm(); vital.full(); lesson.start(); place(YARD, YARD_YAW); started = true; play(); }
function play() { playing = input.active = true; $('menu').hidden = true; $('hud').hidden = false; dress(); canvas.focus(); if (!input.pad.on) input.lock(); sound.start(); }
function tune(on: boolean) {
  input.free = on; tuning.show(on); $('keys').hidden = on || lesson.on;
  if (on) { input.release(); } else if (playing) input.lock();
}
function pause() { if (!playing) return; playing = input.active = false; if (atlas.open) chart(false); if (roster.open) roster.shut(); if (hide.open) hide.shut(); input.endFrame(); $('menu').hidden = false; $('hud').hidden = true; sound.suspend(); tune(false); menu(); keep(); if (input.locked) document.exitPointerLock(); }
input.onLockLost = input.onPadLost = pause;
input.onDevice = () => { document.body.classList.toggle('pad', input.pad.on); document.querySelectorAll<HTMLElement>('[data-pad]').forEach(e => { e.textContent = input.pad.label(e.dataset.pad!); }); if (lesson?.on) lesson.label(); };
input.onPadOdd = () => { $('pad-note').textContent = 'Trình duyệt chưa nhận đúng sơ đồ nút của tay cầm này. Thử Chrome hoặc Edge, hoặc chuyển tay cầm sang chế độ Xbox (XInput).'; };
/** Bảng mở đầu bằng tay cầm: cần trái hay phím chữ thập để chọn, nút dưới cùng để bấm, Menu để vào chơi ngay. */
input.onMenu = c => {
  if (!ready) return; const all = [...document.querySelectorAll<HTMLButtonElement>('#menu button')].filter(b => b.getClientRects().length && !b.disabled), i = all.indexOf(document.activeElement as HTMLButtonElement);
  const by = c === 'NavDown' || c === 'KeyG' || c === 'Digit3' ? 1 : c === 'NavUp' || c === 'Digit1' || c === 'Digit2' ? -1 : 0;
  if (by) all[clamp(i + by, 0, all.length - 1)]?.focus(); else if (c === 'Space') (all[i] ?? all[0])?.click(); else if (c === 'PadStart') $('go').click(); else if (c === 'KeyQ' && setup.open) menu();
};

const proj = new THREE.Vector3(), WAY = new THREE.Vector3(), /** Các mốc đang đứng ở đâu trên màn hình, để mốc sau né mốc trước. */ spots = new Map<string, [number, number, number]>(), shift = new Map<string, number>(); let hudT = 0;
function hud(dt: number) {
  hudT = dt; proj.copy(player.pos).setY(player.pos.y + 2).project(cam); body.x = (proj.x * 0.5 + 0.5) * innerWidth; body.top = (-proj.y * 0.5 + 0.5) * innerHeight; proj.copy(player.pos).project(cam); body.low = (-proj.y * 0.5 + 0.5) * innerHeight;
  $('got').textContent = String(orbs.got.size);
  $('qi').style.strokeDasharray = `${player.qi.toFixed(1)} 200`;
  const q = document.querySelector('.qi')!; q.classList.toggle('low', player.qi < 25); q.classList.toggle('gust', player.inUpdraft);
  document.querySelectorAll('#pips circle').forEach((c, i) => c.classList.toggle('used', i < player.jumps));
  $('spd').textContent = String(Math.round(player.speed * (player.mode === 'ground' && player.speed < 3.5 ? 0 : 3.6))); { const y = Math.round(player.pos.y), low = y < -1; $('high').textContent = low ? 'sâu' : 'cao'; $('alt').textContent = String(low ? -y : Math.max(0, y)); }
  toastT -= dt; if (toastT < 0) $('toast').classList.remove('on');
  $('realm').textContent = path.face; $('power').style.width = `${path.part * 100}%`; $('path').classList.toggle('full', path.ripe); $('path').classList.toggle('hid', veil.on); $('tuvi').textContent = veil.on ? 'Đang giấu tu vi' : path.ripe ? 'Viên mãn' : `Tu vi ${Math.floor(path.power)}/${path.realm.need}`; { const e = $('veiled'), s = veil.on ? keyed(`${path.title}, ${path.ripe ? 'viên mãn' : `tu vi ${Math.floor(path.power)}/${path.realm.need}`}. Nhấn [L] để bộc phát`) : ''; e.hidden = !s; if (e.textContent !== s) e.textContent = s; }
  // dấu vàng: linh mạch gần nhất còn linh khí, hoặc đài độ kiếp khi đã viên mãn; dấu xanh: Phong Linh ở quanh đây
  const busy = lesson.on || storm.on || player.sitting, v = busy || path.full ? null : veins.nearest(player.pos, truth()), b = busy ? null : orbs.nearest(player.pos);
  point('guide', busy || (path.full && !path.ripe) ? null : path.ripe ? ALTAR : !v || v.i === here ? null : v.p, path.ripe ? 'Đài độ kiếp' : v ? VEINS[v.i][0] : ''); point('bell', b && b.d < 140 ? b.p : null, 'Phong Linh');
  // dấu đỏ: miền ngoài khơi đang nhờ chỉ đường; đang đánh nhau thì cất đi cho đỡ rối
  { const to = busy || beasts.lock || beasts.threat || (court.hosting && !save.aim) /* đang dở việc ở Thiên Cung thì khoan chỉ sang miền khác */ ? null : way.goal(player.pos), r = to && goal?.name === to.name ? null : to /* việc tông môn cũng đang chỉ tới đó thì một dấu là đủ */, d = r ? reachOf(r, player.pos) : 0; if (r) WAY.set(player.pos.x + wrap(r.x - player.pos.x), r.id === 'thien' ? CLOUDS + 60 : Math.max(70, player.pos.y * 0.5), player.pos.z + wrap(r.z - player.pos.z)); point('way', r && d > 0 ? WAY : null, r?.name ?? '', far(d)); }
  chat();
  const say = lesson.on || storm.on || folk.talk || sect.talk || court.talk || hide?.open ? '' : hint(); $('near').hidden = !say; if (say) { const g = say[0] === 'G'; $('near-key').hidden = !g; $('near-key').textContent = keyed('[G]'); $('near-say').textContent = g ? say.slice(2) : say; }
  fight(dt); $('storm').hidden = !storm.on || !!horde.demon; if (storm.on) { $('bolts').textContent = `${storm.fired}/${storm.total}`; document.querySelectorAll('#guard i').forEach((e, i) => e.classList.toggle('lost', i >= TRIAL.guard - storm.hits)); }
}
let goal: { p: THREE.Vector3; name: string; far?: boolean } | null = null;
/** Thước đo linh căn: năm vạch, mức linh khí đang dâng, và vòng đếm thời gian đã giữ được. */
function gauge() { const T = court.test, e = $('gauge'); e.hidden = !T; if (!T) return; e.style.setProperty('--y', `${clamp(T.level / 5, 0, 1) * 100}%`); e.style.setProperty('--k', String(clamp(T.held / 4, 0, 1))); e.classList.toggle('good', T.level > 1.5 && T.level < 2.5); e.classList.toggle('high', T.level > 3.4); }
/** Khung lời thoại, tên trên đầu người ở gần, và phúc duyên đang có. */
function chat() {
  const t = folk.talk, q = sect.talk, c = court.speaker, ask = t ? folk.choices : q ? sect.choices : c ? court.choices : null; $('talk').hidden = !t && !q && !c; if (t) { $('talk-name').textContent = t.p.name; $('talk-role').textContent = `${t.p.role}. ${read(t.p.tu)}`; $('talk-line').textContent = folk.text; $('talk-next').textContent = folk.last ? 'từ biệt' : 'nghe tiếp'; }
  else if (q) { $('talk-name').textContent = q.name; $('talk-role').textContent = q.id === 'kiem' ? q.role : `${q.role}. ${read(TU[q.id])}`; $('talk-line').textContent = sect.text; $('talk-next').textContent = sect.last ? (q.id === 'kiem' ? 'cầm lấy kiếm' : 'từ biệt') : 'nghe tiếp'; }
  else if (c) { $('talk-name').textContent = c.name; $('talk-role').textContent = `${c.role}. ${read(c.tu)}`; $('talk-line').textContent = court.text; $('talk-next').textContent = court.last ? 'từ biệt' : 'nghe tiếp'; }
  if (t || q || c) $('talk-key').textContent = keyed('[G]'); $('talk-key').parentElement!.hidden = !!ask; const l = $('talk-ask'); l.hidden = !ask; if (ask && l.dataset.of !== ask.join()) { l.dataset.of = ask.join(); l.replaceChildren(...ask.map((s, i) => { const p = document.createElement('li'), k = document.createElement('kbd'); k.textContent = keyed(`[${i + 1}]`); p.append(k, ` ${s}`); return p; })); }
  const u = lesson.on || storm.on || t || q || c ? null : spar.murmur ?? court.murmur ?? sect.murmur ?? (barkT > 0 ? bark : null), e = $('murmur'); e.hidden = !u; if (u) { e.firstElementChild!.textContent = u.name; e.lastElementChild!.textContent = u.text; }
  const n = lesson.on ? '' : court.note || sect.note; gauge(); $('duty').hidden = !n; $('duty').textContent = keyed(n); point('errand', lesson.on || storm.on || player.sitting ? null : (goal = spirits.goal() ?? court.goal() ?? sect.goal(i => ({ p: folk.all[i].at, name: folk.all[i].p.name })) ?? quest())?.p ?? null, goal?.name ?? '', (r => (r ? far(reachOf(r, player.pos)) : goal?.far ? far(goal.p.distanceTo(player.pos)) : ''))(REGIONS.find(r => r.name === goal?.name)));
  const m = (x: number) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`, imperial = Math.min(vital.edge, vital.swift, vital.ward, vital.bolt) /* đủ cả bốn là phúc duyên của Nữ Đế, gọi chung một tên */, b = (imperial > 0 ? [`Đế Uy ${m(imperial)}`, calm > 0 ? `Thanh Tâm ${m(calm)}` : ''] : [vital.edge > 0 ? `Kiếm ý ${m(vital.edge)}` : '', calm > 0 ? `Thanh Tâm ${m(calm)}` : '', vital.swift > 0 ? `Thiên Cơ ${m(vital.swift)}` : '', vital.ward > 0 ? `Lạc Thủy ${m(vital.ward)}` : '', vital.bolt > 0 ? `Lôi Ấn ${m(vital.bolt)}` : '']).filter(Boolean).join(' · '); $('boon').hidden = !b; $('boon').textContent = b;
}
/** Từ Hợp Thể trở lên, ngoài việc tông môn còn có người đợi gặp, gặp rồi thì có hung thú của cảnh giới ấy phải hạ. */
function quest(): { p: THREE.Vector3; name: string; far: true } | null {
  const s = folk.stranger; if (s) return { p: s.at, name: s.p.name, far: true }; if (beasts.lock || beasts.threat) return null;
  const i = LAIRS.findIndex(l => isTu(l.kind) && sealOf(l) === truth()); if (i < 0 || save.slain[i]) return null; const l = LAIRS[i], p = new THREE.Vector3(...l.at); return p.distanceTo(player.pos) < 90 ? null : { p, name: FIEND[l.kind as Tu].name, far: true };
}
/** Quà của từng đạo hữu, trao ở cuối cuộc trò chuyện. */
function gift(id: Person['id']) {
  const chest = player.pos.clone().setY(player.pos.y + 1), hue: number[] = { hac: [0.7, 1.1, 1.7], nhuoc: [0.5, 1.5, 0.8], lang: [1.8, 0.7, 0.35], huyen: [1.2, 0.8, 1.8], coco: [0.5, 1.4, 1.2], lacthan: [1.0, 1.3, 1.6], loitrach: [0.5, 1.4, 2.4], nude: [2.2, 1.4, 0.5], diep: [1.3, 0.9, 2.0], hoa: [2.0, 0.8, 1.1], lien: [0.8, 1.6, 1.3], phi: [2.0, 1.1, 0.7], tinh: [0.8, 1.0, 2.2], long: [0.4, 1.3, 1.9], phuong: [2.4, 0.9, 0.3], nguyet: [1.3, 1.5, 2.0] }[id]; let up = false;
  for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, r = 0.9 + Math.random() * 1.3, p = new THREE.Vector3(Math.cos(a) * r, Math.random() * 1.8 - 0.9, Math.sin(a) * r).add(chest); fx.mote(p, new THREE.Vector3().subVectors(chest, p).add(new THREE.Vector3(-Math.sin(a), 0.5, Math.cos(a)).multiplyScalar(1.2)), 0.06 + Math.random() * 0.07, 1, hue); }
  fx.ring(player.pos.clone().setY(player.pos.y + 0.15), 3); player.qi = 100;
  if (id === 'hac') { const n = path.full ? 0 : Math.ceil(path.realm.need * 0.04); up = path.add(n); toast(!n ? 'Vân Hạc truyền chân khí, khí đầy trở lại' : up ? `Vân Hạc truyền công, ${path.ripe ? 'tu vi viên mãn' : path.title}` : `Vân Hạc truyền công, tu vi thêm ${n}`, 3.2); }
  if (id === 'nhuoc') { const k = Math.min(HERBS.length - 1, truth() + Math.floor(Math.random() * 3)); save.seeds[k] += 2; vital.full(); toast(`Khí huyết hồi đầy, thêm 2 hạt ${HERBS[k].name}`, 3.2); }
  if (id === 'lang') { vital.edge = 240; toast('Kiếm ý nhập tâm: bốn phút tới, chưởng và pháp thuật mạnh thêm một phần tư', 4); }
  if (id === 'huyen') { calm = 300; toast('Thanh Tâm Khúc: năm phút tới, tĩnh toạ hút linh khí nhanh gấp rưỡi', 4); }
  if (id === 'coco') { vital.swift = 300; player.cool.fill(0); player.wane.fill(0); toast('Thiên Cơ Bàn xoay lại: năm phút tới, mọi pháp thuật hồi nhanh gấp rưỡi', 4); }
  if (id === 'lacthan') { vital.ward = 300; vital.full(); toast('Lạc Thủy hộ thân: năm phút tới, đòn trúng người nhẹ đi một phần ba, vết thương tự lành', 4); }
  if (id === 'loitrach') { vital.bolt = 300; toast('Lôi ấn đã đóng: năm phút tới, chưởng trúng đâu thì sét giáng xuống đó', 4); }
  if (id === 'nude') { vital.swift = vital.ward = vital.bolt = vital.edge = 240; vital.full(); toast('Đế uy gia thân: bốn phút tới, mọi phúc duyên cùng lúc', 4); }
  if (id === 'diep') { const k = Math.floor(Math.random() * 4); if (k === 0) vital.swift = 200; else if (k === 1) vital.ward = 200; else if (k === 2) vital.edge = 200; else calm = 240; toast(['Mộng thấy gió: hơn ba phút tới, mọi pháp thuật hồi nhanh gấp rưỡi', 'Mộng thấy kén tơ: hơn ba phút tới, đòn trúng người nhẹ đi một phần ba', 'Mộng thấy gươm sáng: hơn ba phút tới, chưởng và pháp thuật mạnh thêm một phần tư', 'Mộng thấy trăng: bốn phút tới, tĩnh toạ hút linh khí nhanh gấp rưỡi'][k], 4); }
  if (id === 'hoa') { const k = Math.min(HERBS.length - 1, truth() + Math.floor(Math.random() * 3)); save.seeds[k] += 3; toast(`Mẫu Uyển tặng 3 hạt ${HERBS[k].name}`, 3.2); }
  if (id === 'lien') { vital.ward = 240; vital.full(); toast('Sương sen hộ thân: bốn phút tới, đòn trúng người nhẹ đi một phần ba, vết thương tự lành', 4); }
  if (id === 'phi') { vital.swift = 200; toast('Thân nhẹ như lụa: hơn ba phút tới, mọi pháp thuật hồi nhanh gấp rưỡi', 4); }
  if (id === 'tinh') { vital.swift = 240; player.cool.fill(0); player.wane.fill(0); toast('Ánh sao soi đường: bốn phút tới, mọi pháp thuật hồi nhanh gấp rưỡi', 4); }
  if (id === 'long') { vital.bolt = 240; toast('Hơi long châu: bốn phút tới, chưởng trúng đâu thì sét giáng xuống đó', 4); }
  if (id === 'phuong') { vital.edge = 240; toast('Phượng hoả nhập thể: bốn phút tới, chưởng và pháp thuật mạnh thêm một phần tư', 4); }
  if (id === 'nguyet') { const n = path.full ? 0 : Math.ceil(path.realm.need * 0.04); up = path.add(n); calm = 240; toast(!n ? 'Nguyệt hoa nhập thể: bốn phút tới, tĩnh toạ hút linh khí nhanh gấp rưỡi' : up ? `Nguyệt hoa nhập thể, ${path.ripe ? 'tu vi viên mãn' : path.title}` : `Nguyệt hoa nhập thể, tu vi thêm ${n}`, 4); }
  sound.ascend(up); keep();
}
/** Trò chuyện: G khi đứng cạnh một đạo hữu. Gọi trước vườn thuốc, phím đã dùng ở đây thì không thành tĩnh toạ nữa. */
function meet() {
  if (lesson.on || storm.on || player.sitting || beasts.focus) { folk.leave(); sect.leave(); court.leave(); return; } if (!folk.near && !folk.talk && !sect.near && !sect.talk && !court.able) return;
  const n = (folk.choices ?? sect.choices ?? court.choices)?.length ?? 0; for (let i = 0; i < n; i++) if (input.take(`Digit${i + 1}`)) { if (folk.choices) folk.choose(i); else if (sect.choices) sect.choose(i); else court.choose(i); return; }
  if (folk.talk && folk.talk.p.id in RIVALS) spar.scout({ id: folk.talk.p.id as Host['id'], home: folk.talk.home }); else if (sect.talk?.id === 'chu') spar.scout({ id: 'chu', home: sect.gate.home });
  if (!input.take('KeyG')) return; const slain = save.slain.some(Boolean), who = (folk.talk ?? folk.near)?.p, wise = who?.rank !== undefined, r = wise ? truth() : save.realm, title = wise ? path.title : path.face, ripe = path.ripe && (wise || !veil.on); // giấu tu vi thì người ta chào theo mức mình tỏ ra; bốn cao nhân thì không lầm được
  if (!folk.talk && !folk.near && !sect.talk && !sect.near) { court.press(); return; }
  if (sect.talk || (!folk.talk && !folk.near)) { sect.press({ realm: save.realm, title: path.face, ripe: path.ripe && !veil.on, slain }); return; }
  const v = veins.nearest(player.pos, r, 60); folk.press({ realm: r, title, ripe, full: path.full && (wise || !veil.on), vein: v ? VEINS[v.i][0] : 'Sân chùa', herbs: save.beds.filter(b => b && b[1]).length, slain }, folk.talk ? '' : (wise && veil.on ? who!.veiled : '') || sect.letter(folk.all.indexOf(folk.near!)));
}
/** Lời buột miệng của kẻ địch: khinh thường, hay hoảng hốt. */
let barkT = 0; const bark = { name: '', text: '' }; const say = (name: string, text: string, t = 3.2) => { bark.name = name; bark.text = text; barkT = t; };
/** Ghi tu vi và mức chênh của một đối thủ vào hai chữ con của `e`. */
function tell(e: HTMLElement, f: Foe) {
  const r = f.rank, v = r === undefined ? { say: 'ngang bạn', tone: 'ngang' } : versus(r), a = r === undefined ? path.face : pierce(r) ? read(r) : '', b = r === undefined || pierce(r) ? v.say : read(r);
  if (e.dataset.of === a + b) return; e.dataset.of = a + b; tint(e, v.tone); e.children[0].textContent = a; e.children[1].textContent = b;
}
/** Người quen treo được bảng tên: đạo hữu, cao nhân, người Quy Nhạn. */
let peers: Mark[] = []; const over = (p: THREE.Vector3, h: number) => p.clone().setY(p.y + h);
const meetable = () => (peers = [
  ...folk.all.map((o): Mark => ({ name: o.p.name, role: o.p.role, rank: o.p.tu, get pos() { return o.b.m.pos; }, get top() { return over(o.b.m.pos, o.b.crown + 0.22); }, get away() { return !!o.b.a.hide || !life.ready(o.b) || folk.talk === o; } })),
  ...sect.souls.map(({ r, name, role, id, tu }): Mark => ({ name, role, rank: tu, get pos() { return r.b?.m.pos ?? r.f.p; }, get top() { return r.b ? over(r.b.m.pos, r.b.crown + 0.22) : over(r.f.p, 1.55 * r.scale); }, get away() { return !sect.group.visible || r.hide || (!!id && sect.talk?.id === id) || (r.b ? !life.ready(r.b) : !sect.troop.kinds[0].ready); } })),
  ...court.souls.map((s): Mark => ({ name: s.name, role: s.role, get rank() { return s.tu; }, get pos() { return s.b.m.pos; }, get top() { return over(s.b.m.pos, s.b.crown + 0.22); }, get away() { return !!s.b.a.hide || !life.ready(s.b) || court.speaker === s; } })),
]);
/** Ai được treo bảng lúc này: kẻ địch trước, rồi tới người quen, gần trước xa sau. Kẻ đang đánh đã có thanh khí huyết phía trên thì thôi. */
function marked(): Mark[] {
  if (lesson.on || storm.on || atlas.open || court.test || (cardT > 0 && !$('card').classList.contains('low'))) return []; const P = player.pos, near = (l: Mark[], r: number) => l.filter(m => !m.away && m.pos.distanceTo(P) < r).sort((a, b) => a.pos.distanceToSquared(P) - b.pos.distanceToSquared(P)), focus = beasts.focus;
  return [...near(beasts.near(TAG.foe).filter(f => f !== focus && f.rank !== undefined && !f.friendly), TAG.foe), ...(focus || spar.busy ? [] : near(peers.length ? peers : meetable(), TAG.folk))];
}
/** Khí huyết, yêu thú đang đánh, hướng sắp bị đánh và ba ô pháp thuật. */
let shown = 1;
function fight(dt: number) {
  barkT -= dt; tags.update(dt, cam, marked); const off = lesson.on || (storm.on && !horde.demon), f = off ? null : beasts.focus, t = off ? null : beasts.threat, b = $('blood'); b.style.strokeDasharray = `${(vital.part * 100).toFixed(1)} 200`; b.parentElement!.classList.toggle('hurt', vital.part < 0.995); b.classList.toggle('low', vital.part < 0.35);
  $('foe').hidden = !f; if (f) { const R = f.rite, W = R ? 1 - f.riteT / (R.wind + LATE) : 0; $('foe-art').classList.toggle('on', !!R); if (R) { $('foe-art').firstElementChild!.textContent = R.name; $('foe-wind').style.width = `${Math.max(0, W) * 100}%`; } $('foe-name').textContent = f.name; tell($('foe-rank'), f); $('foe').classList.toggle('boss', horde.boss === f || isTu(f.lair.kind)); $('foe').classList.toggle('jade', f.friendly); const k = f.hp / f.max; shown = k > shown ? k : Math.max(k, shown - dt * 0.5); $('foe-hp').style.width = `${k * 100}%`; $('foe-was').style.width = `${shown * 100}%`; $('foe').classList.toggle('lock', beasts.lock === f); const s = $('foe-poise'), z = s.parentElement!; z.hidden = f.strain < 0; if (f.strain >= 0) { s.style.width = `${f.strain * 100}%`; z.classList.toggle('full', f.state === 'choang'); } } else shown = 1;
  point('threat', t ? t.heart : null, t?.name ?? ''); wound = Math.max(0, wound - dt * 1.5); $('wound').style.opacity = String(Math.max(wound, vital.part < 0.35 ? 0.35 + 0.12 * Math.sin(uTime.value * 5) : 0));
  roster.draw(lesson.on || storm.on); document.querySelectorAll<HTMLElement>('#arts .art').forEach((e, i) => { const has = i < player.gift.arts, c = player.cool[i] / PALMS[SPELLS[i]].cool!; e.classList.toggle('sealed', !has); e.classList.toggle('dry', has && c === 0 && player.qi < PALMS[SPELLS[i]].qi); e.style.setProperty('--c', `${(c * 360).toFixed(0)}deg`); });
  document.querySelectorAll<HTMLElement>('#rites .art').forEach((e, i) => { const { k, rank } = RITES[i], has = player.gift.rank >= rank, on = k === 12 ? arts.rites.dharma.left : 0, c = on ? 1 - on / DHARMA.stay[player.gift.rank] : player.wane[i] / PALMS[k].cool!; e.classList.toggle('sealed', !has); e.hidden = rank > 5 && player.gift.rank < rank - 1; /* bốn chiêu cao nhất chỉ hiện khi sắp tới bậc của nó */ e.classList.toggle('dry', has && c === 0 && player.qi < PALMS[k].qi); e.classList.toggle('live', on > 0); e.style.setProperty('--c', `${(c * 360).toFixed(0)}deg`); if (k === 12) { const s = on > 0 ? `${Math.ceil(on)}` : ''; if (e.dataset.left !== s) e.dataset.left = s; } });
}
/** Đang đứng trên linh mạch còn hút được hay đài độ kiếp thì phím G là tĩnh toạ, linh thú đi cùng có đứng sát bên cũng không giành mất. */
const seat = () => spirits.near === spirits.pet && (path.ripe ? atAltar(player.pos) : here >= 0 && !path.full && veins.left[here] > 0.04 && veins.open(here, truth()));
/** Yêu thú đang đuổi tới sát bên; con còn gầm gừ tít xa thì vẫn kết duyên, vuốt ve linh thú được. */
const hunted = () => { const f = beasts.focus; return !!f && f.pos.distanceTo(player.pos) < 24; };
/** Dòng nhắc phía trên thanh khí; bắt đầu bằng "G " thì hiện kèm phím. */
function hint() {
  const altar = path.ripe && atAltar(player.pos);
  const chat = player.sitting || beasts.focus ? '' : folk.say() || sect.say() || court.say(); if (chat) return chat;
  const herb = player.sitting || beasts.focus || player.mode !== 'ground' ? '' : herbs.say(); if (herb) return herb; const kin = player.sitting || hunted() || seat() ? '' : spirits.say() || (player.pick > 0 ? '' : herds.say()); if (kin) return kin;
  if (!player.sitting) return beasts.focus || player.mode !== 'ground' || player.onWater || player.speed > 9 ? '' : altar ? 'G Tĩnh toạ để dẫn thiên kiếp' : here >= 0 && !path.full && veins.left[here] > 0.04 ? (veins.open(here, save.realm) ? 'G Tĩnh toạ hút linh khí' : `Linh khí ở đây quá đặc, ${REALMS[VEINS[here][5] ?? 0].name} mới hút nổi`) : '';
  if (altar) return 'Đang dẫn thiên kiếp…'; if (path.ripe) return 'Tu vi viên mãn, lên đài độ kiếp trên đỉnh núi'; if (path.full) return 'Đã tới cảnh giới cao nhất của bản này';
  if (here < 0) return 'Chỗ này không có linh khí'; if (!veins.open(here, save.realm)) return `Linh khí ở đây quá đặc, ${REALMS[VEINS[here][5] ?? 0].name} mới hút nổi`; return veins.left[here] > 0.01 ? `Linh khí còn ${Math.ceil(veins.left[here] * 100)}%` : 'Linh mạch đã cạn, vài phút nữa sẽ đầy lại';
}
/** Người đang đứng ở khoảng nào trên màn hình, để các mốc không đè lên. */
const body = { x: 0, top: 0, low: 0 };
/** Dấu chỉ hướng trên màn hình; điểm ở ngoài khung hay sau lưng thì dấu nằm sát mép. */
const away = (d: number) => (d < 1000 ? `${Math.round(d)} m` : far(d));
function point(id: string, p: THREE.Vector3 | null, name: string, dist = '') {
  const g = $(id); g.hidden = !p; if (!p) { spots.delete(id); shift.delete(id); return; }
  proj.copy(p).setY(p.y + 1.5).sub(cam.position).clampLength(0, 600).add(cam.position).project(cam); /* đích xa quá tầm nhìn của camera thì kéo về gần, vẫn đúng hướng */ let { x, y } = proj; if (proj.z > 1) { x = -x; y = -Math.abs(y) - 1; }
  const m = Math.max(Math.abs(x) / 0.88, Math.abs(y) / 0.76, 1); x /= m; y /= m;
  const X = (x * 0.5 + 0.5) * innerWidth, Y0 = (-y * 0.5 + 0.5) * innerHeight - 30; let Y = Y0; const text = `${name} ${dist || away(p.distanceTo(player.pos))}`, wide = text.length * 3.75; // nửa bề ngang của chữ, ước theo số chữ cho khỏi bắt trình duyệt đo lại mỗi khung
  const lid0 = X - wide < 276 ? 142 + ($('boon').hidden ? 0 : 23) + ($('veiled').hidden ? 0 : 40) + ($('duty').hidden ? 0 : $('duty').textContent!.length > 36 ? 40 : 23) : 0; if (Y < lid0) Y = lid0; // góc trái phía trên là cảnh giới và việc đang làm
  // né bảng phím ở góc trái, dãy chiêu ở góc phải, thân người, rồi tới các mốc đã đặt trước; dời êm chứ không nhảy
  if (X - wide < 372 && !$('keys').hidden && !$('keys').classList.contains('off')) Y = Math.min(Y, innerHeight - 440); if (X + wide > innerWidth - 490) Y = Math.min(Y, innerHeight - 226);
  { const c = Math.abs(X - innerWidth / 2), lid = !$('murmur').hidden && c < 390 ? 264 : !$('near').hidden && c < 250 ? 206 : 0; if (lid && Y > innerHeight - lid && Y - 40 < innerHeight - 170) Y = innerHeight - lid; } // lời mời bấm phím, lời môn sinh ở giữa phía dưới
  if ((id === 'way' || id === 'errand') && Math.abs(X - body.x) < Math.max(80, (body.low - body.top) * 0.45) && Y > body.top - 16 && Y - 40 < body.low) Y = Math.max(60, body.top - 16);
  for (const [k, [a, b, w]] of spots) if (k !== id && k < id && Math.abs(a - X) < wide + w + 10 && Math.abs(b - Y) < 42) Y = b < Math.max(110, lid0 + 42) ? b + 42 : b - 42;
  const s0 = shift.get(id), s = s0 === undefined ? Y - Y0 : s0 + (Y - Y0 - s0) * Math.min(1, hudT * 9); shift.set(id, s); Y = Y0 + s; spots.set(id, [X, Y, wide]);
  g.style.transform = `translate(${X.toFixed(1)}px, ${Y.toFixed(1)}px) translate(-50%, -100%)`;
  g.lastElementChild!.textContent = text;
}
/** Tên vùng vừa bay tới thì hiện lên một lần, và lời nhắc khi sắp hết khí trên kiếm. */
function roam(dt: number) {
  const w = wildAt(player.pos.x, player.pos.y, player.pos.z), o = w ? null : world.wild.isle, q = o && titleOf(o, player.pos.x, player.pos.z), r = w?.name ?? q?.name ?? region(player.pos.x, player.pos.y, player.pos.z); landT = r === land ? 0 : landT + dt; windT -= dt; if (w && !lesson.on) way.reach(w.id);
  if (landT > 0.6 && (!r || land === null || toastT < 0)) { const first = land === null; land = r; landT = 0; if (r && !first && !lesson.on && !storm.on) toast(w ? `${r}. ${wonders.hail(w.id) || w.say}` : q ? `${r}. ${q.say}` : r, w || q ? 4.5 : 2.8); }
  if (player.mode === 'sword' && player.qi < 18 && player.gift.sword[0] && windT < 0) { windT = 8; toast('Khí sắp cạn, tìm chỗ đáp kiếm', 2.2); }
}
/** Bản đồ lớn: đang mở thì cảnh đứng yên và chuột được thả ra để bấm chọn; nhấn R để về chùa. */
function chart(on: boolean) { atlas.show(on, player, land ?? '', truth(), path.ripe ? ALTAR : null); input.free = on || tuning.open; if (on) { $('toast').classList.remove('on'); input.release(); } else if (playing && !tuning.open && !input.pad.on) input.lock(); }
/** Tiên thảo: G để hái, gieo, thu hoạch; ở luống trống thì phím số hay chữ thập trái phải để đổi hạt. Gọi trước bước vật lý, phím đã dùng ở đây thì không thành tĩnh toạ nữa. */
function garden(dt: number) {
  herbs.update(dt, player.pos, !lesson.on && !storm.on && player.mode === 'ground' && !player.onWater && !player.sitting); const s = herbs.spot, sow = !!s && s.kind < 0;
  if (sow && herbs.seed >= 0) { /* bảng hạt đang mở: phím số chỉ để chọn hạt, ngoài ra thì để nguyên cho việc khác */ if (input.pad.on) { const by = +input.take('Digit3') - +input.take('Digit2'); if (by) herbs.turn(by); } else HERBS.forEach((_, i) => { if (input.take(`Digit${i + 1}`)) herbs.choose(i); }); }
  if (herbs.ready && !reach && input.take('KeyG')) { reach = { s: s!, t: 0.34 }; player.gather(s!.at); }
  // tay chạm tới gốc cây thì cây mới rời đất; bỏ đi giữa chừng thì vẫn tính là đã hái
  if (reach && ((reach.t -= dt) <= 0 || player.pick <= 0)) {
    const was = reach.s, r = herbs.act(was); reach = null; if (!r) return; const h = HERBS[r.kind], at = r.at.clone().setY(r.at.y + 0.35); sound.herb(r.gain > 0);
    for (let i = 0; i < (r.gain ? 34 : 14); i++) { const a = Math.random() * 6.283, d = Math.random() * (was.wild ? 0.5 : 2.2), p = new THREE.Vector3(Math.cos(a) * d, Math.random() * 0.5, Math.sin(a) * d).add(at); fx.mote(p, r.gain ? new THREE.Vector3().subVectors(player.pos, p).setY(1.1 + Math.random()).multiplyScalar(0.9) : new THREE.Vector3(0, 0.5 + Math.random() * 0.6, 0), 0.05 + Math.random() * 0.06, 0.9, h.glow); }
    if (r.gain) { player.qi = 100; sect.count('thao'); const up = path.add(r.gain); if (up) sound.ascend(false); toast(`${h.name}: ${path.full && !up ? '' : `tu vi thêm ${r.gain}, `}${r.seeds} hạt giống${up ? `. ${path.ripe ? 'Tu vi viên mãn' : path.title}` : ''}`, 2.8); } keep();
  }
  $('bag').hidden = !sow || herbs.seed < 0; if (sow) document.querySelectorAll('#bag > div').forEach((e, i) => { const n = save.seeds[i], b = e.lastElementChild!; e.classList.toggle('none', !n); e.classList.toggle('on', i === herbs.seed); if (b.textContent !== String(n)) b.textContent = String(n); });
}
const drinking = () => here >= 0 && !path.full && !storm.on && veins.open(here, truth());
/** Tĩnh toạ: hút linh khí ở linh mạch, hoặc dẫn thiên kiếp ở đài độ kiếp. */
function cultivate(dt: number, drowned: boolean) {
  here = lesson.on ? -1 : veins.here(player.pos); sat = player.sitting ? sat + dt : 0; const chest = player.pos.clone().setY(player.pos.y + 0.95);
  if (sat > 1 && drinking()) {
    const got = veins.drain(here, dt, path.realm.pull * (calm > 0 ? 1.5 : 1), truth()); if (got > 0) {
      if (path.add(got)) { sound.ascend(false); fx.ring(player.pos.clone().setY(player.pos.y + 0.2), 4); keep(); toast(path.ripe ? 'Tu vi viên mãn' : path.title, 2.6); }
      if (Math.random() < dt * 42) { const a = Math.random() * 6.283, r = 1.8 + Math.random() * 2.6, p = new THREE.Vector3(Math.cos(a) * r, Math.random() * 2.2 - 0.8, Math.sin(a) * r).add(chest); fx.mote(p, new THREE.Vector3().subVectors(chest, p).multiplyScalar(1.35).add(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(1.6)), 0.12 + Math.random() * 0.10, 0.8, Math.random() < 0.6 ? [1.5, 1.2, 0.65] : [0.9, 1.4, 1.35]); }
    }
  }
  if (sat > 1.8 && path.ripe && !storm.on && atAltar(player.pos)) { hide.burst(true); storm.start(save.realm); }
  storm.step(dt, cam.position, drowned);
  if ((savedT += dt) > 20) { savedT = 0; keep(); }
}
function judged(won: boolean) {
  if (!won) { toast('Độ kiếp bất thành. Tu vi vẫn còn, tĩnh toạ lại để thử tiếp', 5); return; }
  path.rise(); setWheel(save.realm); keep(); player.qi = 100; glory = 4; if (save.realm === 2 || save.realm === 3) core.begin(save.realm > 2); ascend(); if (player.skyborne && player.mode !== 'ground') player.aloft = true; dress(); post.gold = save.realm === 5 ? 0.6 : save.realm === 9 ? 1.3 : 1; post.gilt.set(...(({ 5: [0.26, 0.24, 0.48], 6: [0.14, 0.40, 0.20], 8: [0.14, 0.28, 0.48], 9: [0.48, 0.28, 0.26] } as Record<number, [number, number, number]>)[save.realm] ?? [0.42, 0.30, 0.12])); sound.ascend(true); for (const r of [4, 8, 13]) fx.ring(player.pos.clone().setY(player.pos.y + 0.9), r); follow.kick(0.8); const old = blade.name; blade.dress(save.realm, path.step); toast(`Đột phá ${path.realm.name}. ${path.realm.gain}${blade.name === old ? '' : `. Phi kiếm hoá thành ${blade.name}`}`, 7);
}

/** Chỗ treo nhật thực: thẳng sau đầu pháp tướng khi nhìn từ máy quay. */
const crownAt = (v: THREE.Vector3) => { const c = titan.crown; v.subVectors(c, cam.position).setLength(14).add(c); v.y -= HOLE.high; return v; };
/** Đột phá thì thay áo: ánh khí quét từ chân lên đầu, trang phục đổi theo. Lên Hóa Thần thì pháp tướng hiện ra giữa trời. */
function ascend() {
  const q = rankOf(save.realm).qi, m = Math.max(...q), c: typeof q = save.realm === 5 ? [0.20, 0.17, 0.80] : save.realm > 5 ? [(q[0] / m) * 0.75, (q[1] / m) * 0.75, (q[2] / m) * 0.75] /* trận đồ rộng phủ kín màn hình: màu gốc thì loá trắng */ : q, f = player.pos.clone().setY(player.pos.y + 0.12), up = new THREE.Vector3(0, 1, 0); void hero.robe.wear(save.realm, 2.6); void later(async () => { await arts.equip(save.realm + 1, renderer); await hero.robe.ready(save.realm + 1, renderer).catch(() => {}); }); fx.burst.rune(f, up, 6 + save.realm * 1.5, c, 3.4, 0.8, () => player.pos.clone().setY(player.pos.y + 0.12)); fx.burst.pillar(f, 70 + save.realm * 20, 9 + save.realm * 2, c, 2.4); fx.burst.petals(f.clone().setY(f.y + 1), 60 + save.realm * 15, c, 12, 0.26);
  if (save.realm > 5) { ascent.begin(save.realm, player.pos, follow.forward); regal = save.realm === 6 ? 6.4 : save.realm === 9 ? 11.5 : 8.6; sound.thunder(1, 0.1); sound.roar(0.6); return; }
  if (save.realm > 3) { regal = 6.5 + (save.realm - 4) * 2; const d = follow.forward.clone().setY(0).normalize(), g = player.pos.clone().addScaledVector(d, 30); if (save.realm === 4) titan.rise(g, player.pos, player.pos.y - 4, 34, 0.5); else { // Luyện Hư: pháp tướng bạc, sau đầu là một vầng nhật thực, lúc tan thì sụp vào trong
      titan.rise(g.addScaledVector(d, 18), player.pos, player.pos.y - 9, 32, 0.5, [0.80, 0.90, 1.70], true); nether ??= new Hole(fx); if (!nether.group.parent) world.scene.add(nether.group); nether.grow = 1.7; nether.behind = true; nether.open(crownAt(new THREE.Vector3())); }
    sound.thunder(1, 0.1); sound.roar(0.6); }
}

/** Phá đan thành anh: kim đan vỡ ra, nguyên anh hiện trong ánh vàng rồi nhập vào thân. */
function hatch(dt: number) {
  if (core.cracked) { const at = player.pos.clone().add(new THREE.Vector3(Math.sin(player.yaw) * 0.5, 2.5, Math.cos(player.yaw) * 0.5)); infant.begin(); post.gold = 0.9; post.gilt.set(0.42, 0.30, 0.12); glory = 3; follow.kick(0.9); sound.ascend(true); fx.burst.flash(at, 9, [2.4, 1.7, 0.7], 0.6); for (const r of [3, 7, 14]) fx.ring(at, r, undefined, true); for (let i = 0; i < 70; i++) { const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.4, Math.random() - 0.5).normalize(); fx.mote(at.clone().addScaledVector(d, 0.2), d.multiplyScalar(3 + Math.random() * 9).add(player.vel), 0.14, 1.3, [2, 1.4, 0.5]); } }
  infant.update(dt, player.sitting && save.realm > 2 && sat > 0.9, player.pos, player.yaw, player.vel, hero.crown.top, fx);
}

const AHEAD = new THREE.Vector3(), hits: string[] = [], /** Lên thật cao thì trời thẫm và trong hơn. */ HIGH = new THREE.Vector4(0.93, 0.98, 1.08, 0);
function step(dt: number) {
  uTime.value += dt;
  if (playing && atlas.open) { // đang xem bản đồ: chỉ nghe phím đóng và phím về chùa
    if (input.hit('PadStart')) { pause(); return; } const home = input.hit('KeyR') || input.hit('KeyJ'); if (home) restart();
    atlas.tick(); if (home || ['Tab', 'PadBack', 'KeyC', 'Escape'].some(k => input.hit(k))) chart(false); else if (input.hit('KeyQ') || input.hit('Space')) atlas.flip(); else if (input.pad.on) { const by = +input.hit('Digit3') - +input.hit('Digit2'); if (by) atlas.turn(by); } else REGIONS.forEach((r, i) => { if (input.hit(`Digit${i + 1}`)) atlas.choose(r.id); }); input.endFrame();
  } else if (playing) {
    follow.look(input, dt, player); let drowned = false; if (!lesson.on && (input.hit('Tab') || input.hit('PadBack'))) { chart(true); input.endFrame(); return; }
    if (input.hit('PadStart')) { pause(); return; }
    if (!lesson.on && !storm.on) { roster.keys(input); hide.keys(input); if (input.hit('KeyL')) { roster.shut(); hide.press(); } } else { if (hide.open) hide.shut(); if (roster.open) roster.shut(); } hide.step(dt);
    if (input.hit('KeyR')) restart();
    if (input.hit('KeyT')) tune(!tuning.open);
    if (lesson.on && (input.hit('Enter') || input.hit('PadBack'))) lesson.stop(true);
    if (input.hit('KeyH')) $('keys').classList.toggle('off');
    if (input.hit('KeyZ')) toast(player.walk ? 'Chạy' : 'Đi bộ', 1.2);
    if (!lesson.on && input.hit('KeyV')) { const was = beasts.lock, n = beasts.toggle(follow.forward); if (was) freeT = 8; if (!was) toast(n ? `Khoá ${n}` : 'Không có yêu thú ở gần', 1.1); }
    if (input.hit('KeyM')) toast(sound.toggle() ? 'Tắt tiếng' : 'Bật tiếng', 1.2);
    meet(); garden(dt); input.pad.pet = save.kin.length > 0; if (!lesson.on && !storm.on) { if ((spirits.near || herds.near) && !seat() && !player.sitting && !hunted() && !herbs.ready && !herbs.spot && input.take('KeyG')) { if (spirits.near) spirits.press(); else herds.press(); } if (input.hit('KeyN')) { if (!roster.open && hide.open) hide.shut(); roster.press(); } if (input.hit('KeyY') && !player.sitting) { const look = follow.forward, t = beasts.focus?.friendly ? null : beasts.prey(look); spirits.unleash(t, player.pos.clone().add(new THREE.Vector3(look.x, 0, look.z).normalize().multiplyScalar(15)).setY(player.pos.y + 1)); } }
    // chia nhỏ bước vật lý khi khung hình chậm; phím vừa nhấn chỉ tính ở bước đầu
    const n = Math.ceil(dt / 0.0175);
    if (player.flock) follow.yaw += player.flock.turn * dt; // bay trong hàng: máy quay rẽ cùng cả đội
    const facing = folk.talk && folk.age < 1.6 ? folk.talk.at : sect.talk && sect.talk.id !== 'yen' && sect.talk.age < 1.6 ? sect.talk.at() : court.facing;
    if (facing && player.speed < 1.5) { // quay mặt vào nhau, máy quay lùi sang bên cho thấy rõ người đối diện
      const o = facing, y = Math.atan2(o.x - player.pos.x, o.z - player.pos.z), turn = (from: number, to: number, r: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * damp(r, dt), side = Math.sin(y - follow.yaw) > 0 ? -1 : 1;
      player.yaw = turn(player.yaw, y, 6); follow.yaw = turn(follow.yaw, y + 0.5 * side, 2.6); follow.pitch += ((court.rock ? 0.24 : -0.06) - follow.pitch) * damp(2.6, dt);
    }
    freeT = Math.max(0, freeT - dt); follow.flank = folk.talk || sect.talk || court.talk || player.mode === 'glide' || player.mode === 'dive' || player.mode === 'sword' ? 0 : beasts.lock ? (beasts.lock.strain >= 0 ? 1 : 0) : player.duel && beasts.focus && beasts.focus.strain >= 0 ? 0.7 : spar.busy ? 0.9 : 0; follow.wide = folk.talk || (sect.talk && sect.talk.id !== 'yen') || court.talk ? -2.3 : beasts.lock ? (huge(beasts.lock.lair) ? 4 : beasts.lock === horde.boss ? 3.4 : 2.2) : sect.leading && player.mode !== 'ground' ? 5 : sect.file ? 2.6 : 0; { const f = lesson.on || storm.on ? null : beasts.focus; player.duel = (f ?? horde.demon) && (f ?? horde.demon)!.pos.distanceTo(player.pos) < 45 ? (f ?? horde.demon)!.pos : null; hintT = f && !foeT ? hintT + dt : 0; /* thẻ tên ma đầu đang hiện thì đợi nó tắt, kẻo hai dòng chữ đè nhau */ const tell = f && !foeT && hintT > 0.3 && cardT <= 0; if (f && tell && !(f.friendly && taught)) toast(f.strain >= 0 && !taught ? (taught = true, '[Shift] lướt né lúc binh khí loé sáng. Tung chưởng đúng lúc địch vung thì phá chiêu') : f.rank !== undefined && gapOf(f.rank) < -1 ? (pierce(f.rank) ? `${f.name} ${versus(f.rank).say}, nên tránh đi` : `Không nhìn thấu tu vi ${f.name}, nên tránh đi`) : `${f.name} phát hiện ra bạn. [V] khoá mục tiêu`, f.strain >= 0 ? 5 : 3); foeT = f ? (foeT || tell ? 6 : 0) : Math.max(0, foeT - dt); }
    const look = follow.forward; player.mark = art.mark = lesson.on ? null : beasts.aim(look);
    if (beasts.lock && player.mode !== 'glide' && player.mode !== 'dive' && player.mode !== 'sword') { const d = beasts.lock.heart.sub(player.pos), h = Math.hypot(d.x, d.z), foot = afoot(beasts.lock.lair), y = Math.atan2(d.x, d.z) + (foot ? clamp(2.6 / Math.max(h, 5), 0.1, 0.36) : beasts.lock.strain >= 0 ? clamp(1.5 / Math.max(h, 5), 0.05, 0.22) : 0) - follow.yaw, k = damp(4, dt); /* thú chạy dưới đất: máy quay lệch sang vai, nhìn hơi chúc, để lưng mình không che nó */ follow.yaw += Math.atan2(Math.sin(y), Math.cos(y)) * k * clamp(h / 4, 0, 1); follow.pitch += (clamp(Math.atan2(d.y - 1.4, h) * 0.6 - (foot ? 0.2 : 0.1), -0.8, (player.mode === 'ground' ? 0.26 : 0.5) - follow.tight * 0.15) - follow.pitch) * k; }
    for (let i = 0; i < n; i++) { player.update(dt / n, input, follow.yaw, follow.pitch); if (i === 0) input.endFrame(); }
    for (const e of player.events) {
      hero.onEvent(e); fx.onEvent(e, player); blade.event(e); sound.event(e); if (e.startsWith('hit')) hits.push(e); if (e === 'hit5' && storm.parry(cam.position)) follow.kick(1); arts.onEvent(e, look); if (e.startsWith('palm') && !freeT && !lesson.on && !storm.on) { const n = beasts.grab(look); if (n) toast(`Khoá ${n}. [V] bỏ khoá`, 1.6); } if (e === 'sealed') toast('Cảnh giới chưa đủ để dùng pháp thuật này', 1.4); if (e === 'cooling') toast('Pháp thuật chưa hồi', 0.9); { const k = kindOf(e); if (k > 2 && e[0] === 'p') toast(PALMS[k as 3].name, 1.1); } aura.onEvent(e, player); if (e === 'empty' && player.qi <= 0.5 && player.mode === 'air') sect.fall();
      if (e === 'dash') follow.kick(0.5); if (e === 'leap') follow.kick(0.8 * player.gift.leap); if (e === 'hardland') follow.kick(1); if (e === 'soar' && soared < 2 && !storm.on) { soared++; toast('Ngự không: thả ra vẫn đứng trên không. [Space] lên, [C] hạ xuống đất, giữ [Shift] bay nhanh', 5); }
      if (e === 'drown') { drowned = true; dim = 1; if (!storm.on) toast('Hết khí, rơi xuống biển', 1.6); follow.snap(); }
    }
    if ((burnT -= dt) < 0 && world.wild.here === 'huyet' && player.mode === 'ground') { const r = REGION.huyet; if (player.pos.y - wildGround('huyet', player.pos.x - r.x, player.pos.z - r.z, player.pos.y + 1) < 0.5 && mark > 0.55) { burnT = 0.7; beasts.hit(vital.max * 0.12, player.pos.clone().setY(player.pos.y - 1), 0); player.vel.y = 15; player.mode = 'air'; } } // giẫm phải dung nham: bỏng và bị hất lên
    { const d = world.wild.turn(player.pos); if (d) { horde.carry(d); sect.carry(d); player.carry(d); follow.carry(d); hero.snap(); } } // vòng quanh thế giới
    lesson.step(dt, player.events); player.events.length = 0;
    const peace = lesson.on || storm.on; beasts.step(dt, peace); follow.kick(horde.step(dt, peace)); spar.step(dt, peace); if (cardT > 0 && (cardT -= dt) <= 0) { $('card').classList.remove('on'); setTimeout(() => cardT > 0 || $('card').classList.remove('jade', 'gold'), 900); } vital.step(dt); follow.kick(arts.step(dt, cam.position)); storm.veil = Math.max(storm.veil, beasts.gloom); follow.awe = Math.max(arts.rites.awe, arts.swarm.awe, spirits.arts.awe, beasts.feats.awe);
    if (fell) { fell = false; dim = 1; storm.stop(); ascent.clear(); arts.clear(); beasts.calm(); place(START, START_YAW); vital.revive(); toast('Trọng thương. Tỉnh lại ở chùa, tu vi không mất', 4); }
    cultivate(dt, drowned); roam(dt);
    const f = lesson.on ? -1 : orbs.update(uTime.value, player.pos, cam.position);
    if (f >= 0) {
      sound.chime(orbs.got.size); player.qi = 100; player.jumps = 0; fx.ring(player.pos.clone().setY(player.pos.y + 1), 5);
      const up = path.add(BELL); keep(); finished = orbs.got.size === ORB_SITES.length; if (!storm.on) toast(finished ? 'Đủ mười bốn Phong Linh' : up ? `Ngộ đạo, ${path.ripe ? 'tu vi viên mãn' : path.title}` : path.full ? ORB_SITES[f][0] : `Ngộ đạo, tu vi thêm ${BELL}`, finished ? 6 : 2.4);
    }
  }
  world.wild.update(dt, player.pos, cam.position); voyage.update(dt, player.pos, cam.position, playing && !lesson.on && !storm.on); wonders.update(player.pos, cam.position, playing && !lesson.on && !storm.on); post.tone.copy(world.wild.motes.tone); if (world.wild.here !== 'thien' && player.pos.y > 700) post.tone.lerp(HIGH, clamp((player.pos.y - 700) / 500, 0, 1) * 0.6); storm.update(dt, cam.position); post.dark = storm.dark; post.flash = storm.flash; post.gold = Math.max(0, post.gold - dt * 0.45);
  if (glory > 0) { glory -= dt; for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283, r = 0.6 + Math.random() * 1.2; fx.mote(new THREE.Vector3(Math.cos(a) * r, Math.random() * 0.6, Math.sin(a) * r).add(player.pos), new THREE.Vector3(-Math.sin(a) * 3, 5 + Math.random() * 6, Math.cos(a) * 3), 0.16, 1.3, save.realm > 4 ? [1.1, 1.1, 2.1] : [1.7, 1.3, 0.6]); } }
  calm = Math.max(0, calm - (playing ? dt : 0)); folk.update(dt, cam.position, playing && !lesson.on && !storm.on); spirits.update(dt, cam.position, playing && !lesson.on && !storm.on, beasts.focus?.friendly ? null : beasts.lock ?? beasts.focus); herds.update(dt, cam.position, playing && !lesson.on && !storm.on); if (!lesson.on) { sect.update(dt, cam.position, playing && !storm.on); court.update(dt, cam.position, playing && !storm.on); spar.show(dt); life.update(dt, cam, playing && !storm.on); sect.paint(dt, cam.position, VIEW.h); court.paint(); }
  veins.update(dt, playing && sat > 1 && drinking() ? here : -1, cam.position, player.pos);
  beasts.urge = save.realm > 0 || path.ripe; beasts.update(dt, cam.position, cam.getWorldDirection(AHEAD)); beasts.shots.draw(); horde.update(dt, cam.position); hero.update(dt, player); horde.mirror(dt); blade.dress(save.realm, veil.on ? 1 : path.step); blade.update(dt, player, hero.base, cam.position, fx); arts.update(dt, cam.position, cam.getWorldDirection(AHEAD)); follow.kick(ascent.step(dt, player.pos, cam.position)); if (regal > 0 && (regal -= dt) <= 0) titan.fade(); if (nether?.busy) { if (regal < HOLE.suck + 0.4) nether.release(); const to = crownAt(new THREE.Vector3()), at = nether.at.lerp(to.clone().setY(to.y + HOLE.high), Math.min(1, dt * 9)).clone(); if (nether.step(dt, to) === 'boom') { fx.burst.flash(at, 60, VOID, 0.7); fx.burst.petals(at, 90, VOID, 40, 0.5); for (const r of [20, 38, 60]) fx.ring(at, r, undefined, VOID); follow.kick(1); sound.thunder(1, 0); titan.fade(); } nether.update(dt, cam.position, cam.getWorldDirection(AHEAD), at.y - 60); } titan.update(dt, player.pos, player.yaw); ghosts.update(dt, player.dash > 0 && player.gift.rank > 1, player.pos, rankOf(player.gift.rank).qi, 3 + player.gift.dash * 2); aura.update(dt, player, hero, cam.position, fx, glory > 0, playing && !lesson.on); core.update(dt, player.sitting && save.realm === 2, player.pos, player.yaw, player.vel, fx); hatch(dt);
  // hiệu ứng chưởng sinh ra sau khi tay đã vào vị trí của khung hình này
  for (const e of hits) { art.onEvent(e, player, hero); follow.kick(({ hit1: 0.22, hit2: 0.22, hit3: 0.45, hit4: 0.4, hit5: 0.9, hit6: 0.3, hit7: 0.5, hit8: 0.4, hit9: 0.5, hit10: 0.6, hit11: 0.7, hit12: 0.5, hit13: 0.4, hit14: 0.5, hit15: 0.4, hit16: 0.5, hit17: 0.5, hit18: 0.5, hit19: 0.6 } as Record<string, number>)[e]); } hits.length = 0;
  if (playing || !ready) follow.update(dt, player, hero.side);
  else if (!started) { // khung cảnh ở màn mở đầu
    const a = uTime.value * 0.03; follow.yaw = START_YAW + 0.5 + Math.sin(a) * 0.35; follow.pitch = -0.04; follow.update(dt, player);
  }
  fx.update(dt, player, hero, cam, VIEW.h); follow.kick(art.update(dt, player, hero, cam.position)); world.followSun(player.pos);
  dim *= 1 - damp(2.2, dt);
  if (playing) hud(dt);
  const fd = Math.hypot(player.pos.x + 165, player.pos.y - 45, player.pos.z - 25);
  sound.mood(playing ? clamp(sat - 0.5, 0, 1) : 0, storm.dark); sound.update(player.speed, player.pos.y, Math.max(clamp(1 - fd / 130, 0, 1) ** 2, world.wild.roar(player.pos)));
}
let ready = false, started = false, last = 0;
const draw = (dt: number) => { world.update(cam, hero.stand); hero.prepare(renderer, cam); life.cast.prepare(renderer, cam); post.render(dt, player, dim); };
function frame(now: number) {
  const dt = Math.min(pace.tick(Math.min(0.1, (now - last) / 1000 || 0.016)), 0.05); last = now;
  let k = 1; if (stop > 0) { stop -= dt; k = 0.05; } else if (slow > 0) { slow -= dt; k = 0.25 + 0.75 * clamp(1 - slow / 0.35, 0, 1); }
  input.poll(); step(playing ? dt * k : dt); draw(dt);
}

async function boot() {
  resize(); $('all').textContent = String(ORB_SITES.length); $('guard').append(...Array.from({ length: TRIAL.guard }, () => document.createElement('i')));
  let shade: Body; const body = loadBody(); body.catch(() => {}); // tải song song với lúc dựng cảnh; thú và linh thú thì vào chơi rồi mới tải dần
  const show = (p: number, l = '') => { $('bar').style.width = `${p * 100}%`; if (l) $('go').textContent = `${l}…`; return paint(); };
  await world.build((p, l) => { show(p * 0.45, l); });
  let nth = 0; await world.bakeEnvironment(renderer, () => show(0.40 + 0.015 * ++nth)); world.scene.add(orbs.group);
  player = new Player(world); shade = twin(await body); hero = new Character(world.scene, await body); follow = new Follow(cam, world); fx = new Effects(world.scene); art = new QiArt(world.scene, world, fx); post = new Post(renderer, world.scene, cam);
  veins = new Veins(world); world.scene.add(veins.group, core.group, infant.group, blade.group); atlas = new Atlas(world, veins); herbs = new Herbs(world, world.herbs, veins.at); world.scene.add(herbs.group);
  $('bag').append(...herbs.icons().map((c, i) => { const d = document.createElement('div'), k = document.createElement('kbd'), n = document.createElement('b'); k.className = 'for-keys'; k.textContent = String(i + 1); d.title = HERBS[i].name; d.append(c, k, n); return d; })); veins.restore(save.veins, save.at || Date.now()); path = new Path(player);
  vital = new Vital(player); storm = new Storm(world, player, fx, sound, judged, () => { dim = 0.35; follow.kick(1); }, s => toast(s, 5));
  lesson = new Lesson(player, sound, input.pad, skipped => { dress(); toast(`${skipped ? '' : 'Thành thạo rồi. '}Theo dấu vàng tới linh mạch, nhấn [G] để tĩnh toạ`, 6); });
  const card = (name: string, title: string, say: string, t = 5.5, low = false) => { $('card').classList.toggle('low', low); $('card-name').textContent = name; $('card-title').textContent = title; $('card-say').textContent = say; $('card').classList.remove('on', 'jade', 'gold'); void $('card').offsetWidth; $('card').classList.add('on'); cardT = t; };
  beasts = new Beasts(world, player, fx, sound, vital, {
    wake: (name, title, say) => { card(name, title, say, 5, true); follow.kick(0.6); },
    feat: (_f, name) => { if (name) return; shout('Phá chiêu!'); slow = Math.max(slow, 0.5); follow.kick(0.6); player.qi = Math.min(100, player.qi + 8); },
    hurt: down => { wound = 1; follow.kick(0.9); if (down) fell = true; }, struck,
    dodged: () => { player.qi = Math.min(100, player.qi + 6); },
    feast: (gain, name, great) => { const up = path.add(gain); sect.count('yeu'); keep(); sound.ascend(false); fx.burst.flash(player.pos.clone().setY(player.pos.y + 1), 5, [2, 1.25, 0.42], 0.4); fx.ring(player.pos.clone().setY(player.pos.y + 0.3), 4, undefined, true); if (great) { sound.ascend(true); card(`Trảm ${name}`, path.ripe ? 'Tu vi viên mãn' : up ? path.title : path.full ? '' : `Tu vi thêm ${gain}`, '', 5); return; } toast(path.full && !up ? `Hạ ${name}` : path.ripe ? 'Luyện hoá yêu đan, tu vi viên mãn' : up ? `Luyện hoá yêu đan, ${path.title}` : `Luyện hoá yêu đan, tu vi thêm ${gain}`, 3); },
  });
  horde = new Horde(world, player, fx, sound, vital, beasts, {
    card: (name, title, say) => { card(name, title, say, title ? 5.5 : 3); follow.kick(0.6); },
    felled: (gain, name, boss) => { const up = path.add(gain); sect.count('ma', boss ? 3 : 1); keep(); if (!boss) { toast(path.ripe ? `Hạ ${name}, tu vi viên mãn` : up ? `Hạ ${name}, ${path.title}` : `Hạ ${name}, tu vi thêm ${gain}`, 2.2); return; } sound.ascend(true); fx.ring(player.pos.clone().setY(player.pos.y + 0.3), 7, undefined, true); card(`Trảm ${name}`, path.ripe ? 'Tu vi viên mãn' : up ? path.title : `Tu vi thêm ${gain}`, '', 5); },
    warn: s => toast(s, 3.2),
    spot: m => { const r = m.lair.rank; if (r === undefined || barkT > -6) return; const me = REALMS[save.realm].name, L = veil.on && gapOf(r) <= 0 ? [`Một tên ${me} mà cũng dám tới đây?`, `${me}? Chưa đủ cho ta giãn gân cốt.`, 'Khí tức yếu thế kia, để lại túi trữ vật rồi cút.'] : gapOf(r) > 2 ? [`${me}? Mau báo tổng đàn!`, `Là ${me}... chạy, chạy mau!`, 'Uy áp này... không thể nào.'] : []; if (L.length) say(m.name, L[Math.floor(Math.random() * L.length)]); },
    feat: (kind, boss) => { // làm được đòn hay thì trời đất chậm lại một nhịp
      if (kind === 'do') { follow.kick(0.25); return; } shout(kind === 'pha' ? 'Phá chiêu!' : kind === 'ne' ? 'Né sát na!' : 'Vỡ thế!'); slow = Math.max(slow, kind === 'ne' ? 0.55 : boss ? 0.6 : 0.42); follow.kick(kind === 'vo' ? 0.9 : 0.55); player.qi = Math.min(100, player.qi + (kind === 'ne' ? 8 : 6)); if (kind === 'vo') post.gold = Math.max(post.gold, 0.25);
    },
  }); world.scene.add(horde.group); beasts.lend(horde.brush, horde.perils);
  world.scene.add(beasts.group); art.touch = (id, p, r, k, d) => beasts.touch(id, p, r, k, d); titan = new Titan(hero); ghosts = new Ghosts(hero); world.scene.add(titan.group, ghosts.group, aura.group); arts = new Arts(world.scene, world, player, fx, sound, storm, beasts, titan); arts.rites.mend = k => vital.heal(k); ascent = new Ascent(titan, arts.rites, storm, fx, sound); storm.demon = { call: () => horde.haunt(hero), get on() { return !!horde.demon; }, stop: () => horde.banish() }; beasts.loong = a => [storm.summon(a), arts.summon(a)];
  spirits = new Spirits(world, player, fx, sound, { toast, heal: k => vital.heal(k), ward: s => { vital.ward = Math.max(vital.ward, s); }, hp: () => vital.hp / vital.max, brush: () => horde.brush, strike: (p, r, k, n, d) => beasts.touch(kinHit--, p, r, k, d, n * 0.24 * kinMight()), dim: k => beasts.dim(k), kick: k => follow.kick(k), suck: (p, r, k, dt) => beasts.suck(p, r, k, dt) }); world.scene.add(spirits.group); vital.kin = { get aid() { return spirits.aid; }, rise: () => spirits.rebirth() }; herds = new Herds(world, player, fx, sound, { heal: k => vital.heal(k), toast }); world.scene.add(herds.group);
  life = new Life(world, player, sound, fx); world.scene.add(life.group); folk = new Folk(life, player, sound, gift); world.scene.add(folk.group);
  tags = new Tags($('foe'), world);
  const boon = (part: number) => { if (path.full) return ''; const n = Math.max(1, Math.ceil(path.realm.need * part)), up = path.add(n); if (up) sound.ascend(false); return path.ripe ? 'tu vi viên mãn' : up ? path.title : `tu vi thêm ${n}`; }, share = { toast: (s: string, t?: number) => { toast(s, t); player.qi = 100; keep(); }, gain: boon };
  voyage = new Voyage(world, fx, sound, share); wonders = new Wonders(world, fx, sound, { ...share, heal: () => vital.full() }); world.scene.add(voyage.group, wonders.group);
  sect = new Sect(world, player, sound, fx, beasts, life, folk, {
    toast, keep, kick: k => follow.kick(k), near: () => { let b: THREE.Vector3 | null = null, d = 1e9; for (const f of beasts.foes) if (f && !f.dead) { const q = f.pos.distanceTo(player.pos); if (q < d) { d = q; b = f.pos; } } return b; },
    gain: part => { if (path.full) return ''; const n = Math.max(1, Math.ceil(path.realm.need * part)), up = path.add(n); if (up) sound.ascend(false); return path.ripe ? 'tu vi viên mãn' : up ? path.title : `tu vi thêm ${n}`; },
  }); world.scene.add(sect.group); atlas.marks = () => sect.marks(goal);
  spar = new Spar(player, fx, sound, beasts, horde, life, vital, { // tỉ thí: chữ và thanh khí huyết màu ngọc, không phải màu máu như gặp ma đầu
    toast, keep, feat: kind => horde.cb.feat(kind, true), cheer: (s, t) => { shout(s); slow = Math.max(slow, t); follow.kick(0.6); }, card: (name, title, say) => { $('card-name').textContent = name; $('card-title').textContent = title; $('card-say').textContent = say; $('toast').classList.remove('on'); $('card').classList.remove('on'); void $('card').offsetWidth; $('card').classList.add('on', 'jade'); cardT = 4.2; },
    gain: part => { if (path.full) return ''; const n = Math.max(1, Math.ceil(path.realm.need * part)), up = path.add(n); return path.ripe ? 'tu vi viên mãn' : up ? path.title : `tu vi thêm ${n}`; },
  });
  folk.duel = o => spar.begin({ id: o.p.id as Host['id'], name: o.p.name, tu: o.p.tu, b: o.b, home: o.home, yes: RIVALS[o.p.id].yes, busy: on => { o.busy = on; } }); sect.duel = () => { const { b, home } = sect.gate; spar.begin({ id: 'chu', name: 'Tống Hành Chu', tu: TU.chu, b, home, busy: on => { sect.lent = on ? b : null; } }); };
  court = new Court(world, player, sound, fx, life, {
    toast, keep, kick: k => follow.kick(k), slow: t => { slow = Math.max(slow, t); }, duel: h => spar.begin(h), plant: l => { herbs.decor.push(...l); }, push: () => input.held('KeyG'),
    gain: part => { if (path.full) return ''; const n = Math.max(1, Math.ceil(path.realm.need * part)), up = path.add(n); return path.ripe ? 'tu vi viên mãn' : up ? path.title : `tu vi thêm ${n}`; },
    card: (name, title, say = '') => { card(name, title, say, 4.4); },
  }); world.scene.add(court.group);
  roster = new Roster(spirits, sound); hide = new Hide(player, hero, fx, sound, path, vital, beasts, {
    toast, busy: () => (spar.busy ? 'Đang tỉ thí, không giấu được tu vi' : beasts.focus ? 'Đang bị để mắt tới, không giấu được tu vi' : arts.rites.dharma.left > 0 ? 'Pháp Tướng còn đứng đó, không giấu được tu vi' : folk.talk || sect.talk || court.talk ? 'Đang trò chuyện, không giấu được tu vi' : court.test ? 'Đang đo linh căn, không giấu được tu vi' : ''),
    ready: r => Promise.all([arts.equip(r, renderer), hero.robe.ready(r, renderer)]).catch(() => {}),
    changed: () => { setWheel(save.realm); if (veil.on) { arts.clear(); glory = 0; if ($('card').classList.contains('gold')) { cardT = 0; $('card').classList.remove('on'); setTimeout(() => cardT > 0 || $('card').classList.remove('gold'), 900); } } /* vừa bộc phát xong đã giấu lại thì cất thẻ xưng danh */ dress(); keep(); },
    reveal: (name, forced) => { const f = beasts.focus ?? beasts.near(60).find(f => f.lair.kind === 'ma'), n = f && f.lair.rank !== undefined && f.lair.kind === 'ma' && gapOf(f.lair.rank) > 0 ? f.name : ''; toastT = 0; $('toast').classList.remove('on'); card(name, forced ? 'Chân thân hộ thể' : 'Tu vi bộc phát', '', 2.6); $('card').classList.add('gold'); glory = 2; post.gold = Math.max(post.gold, 0.6); storm.flash = Math.max(storm.flash, 0.35); slow = Math.max(slow, 0.9); follow.kick(1.2); court.unveil(); if (f?.friendly) spar.startle(); else if (n) say(n, `Ngươi... ngươi là ${path.realm.name}?!`, 4); },
  });
  setWheel(save.realm); await hero.robe.wear(save.realm); await hero.robe.ready(save.realm, renderer).catch(() => {});
  orbs.restore(save.orbs); finished = orbs.got.size === ORB_SITES.length;
  resize(); restart(); await Promise.all([blade.ready(save.realm, path.step), settled()]); await pace.measure();
  for (let i = 0; i < 90; i++) { player.update(1 / 60, input, follow.yaw, follow.pitch); hero.update(1 / 60, player); } player.events.length = 0;
  player.sitting = true; for (let i = 0; i < 110; i++) hero.update(1 / 60, player); infant.bake(hero); player.sitting = false; for (let i = 0; i < 70; i++) hero.update(1 / 60, player); arts.rites.dharma.embody(shade, hero); // ngồi xuống một lúc để lấy hình nguyên anh
  // vẽ thử một khung có đủ mọi thứ, kể cả vật đang ẩn, ở xa hay khuất sau lưng, để dịch sẵn chương trình vẽ, lúc chơi khỏi khựng
  await show(0.5, 'Thắp đèn'); world.update(cam, hero.stand); hero.prepare(renderer, cam); life.cast.prepare(renderer, cam);
  const hid: THREE.Object3D[] = [], cut: THREE.Object3D[] = [], into = <R>(f: () => R) => { renderer.setRenderTarget(post.rt); const x = f(); renderer.setRenderTarget(null); return x; };
  const bare: (() => void)[] = []; /* lưới nhân bản đang có 0 bản, hình đang có 0 mặt thì three bỏ qua không vẽ, tới lúc ra chiêu mới dịch và khựng: cho vẽ tạm một */
  world.scene.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } if (o.frustumCulled) { cut.push(o); o.frustumCulled = false; } const m = o as THREE.InstancedMesh, g = m.geometry as THREE.InstancedBufferGeometry | undefined; if (m.isInstancedMesh && !m.count) { m.count = 1; bare.push(() => { m.count = 0; }); } if (g?.isInstancedBufferGeometry && !g.instanceCount) { g.instanceCount = 1; bare.push(() => { g.instanceCount = 0; }); } if (g?.drawRange && !g.drawRange.count) { g.drawRange.count = 3; bare.push(() => { g.drawRange.count = 0; }); } });
  const t0 = performance.now(); await into(() => renderer.compileAsync(world.scene, cam)); // card dịch song song hơn trăm chương trình, nhanh hơn hẳn dịch lần lượt
  if (performance.now() - t0 > 500) { // máy mở game lần đầu: còn lâu nữa, nên vẽ thử từng nhóm chất liệu cho thanh chờ nhích dần, trang không đứng hình
    const all = new Map<THREE.Object3D, number>(), one = new Map<string, THREE.Object3D>(); world.scene.traverse(o => { const m = [(o as THREE.Mesh).material].flat()[0]; if (m) { all.set(o, o.layers.mask); one.set(m.uuid + ((o as THREE.InstancedMesh).isInstancedMesh ? 'i' : ''), o); o.layers.mask = 0; } });
    const list = [...one.values()]; for (let i = 0; i < list.length; i += 6) { const g = list.slice(i, i + 6); for (const o of g) o.layers.mask = all.get(o)!; into(() => renderer.render(world.scene, cam)); for (const o of g) o.layers.mask = 0; await show(0.6 + 0.35 * i / list.length); }
    for (const [o, m] of all) o.layers.mask = m;
  }
  post.render(0.016, player, 0); for (const p of renderer.info.programs!) { p.getUniforms(); p.getAttributes(); } for (const f of bare) f(); renderer.debug.checkShaderErrors = false; /* đã soát lỗi xong; từ đây khỏi hỏi card, vì mỗi lần hỏi là phải đợi nó vẽ hết việc đang dở */ for (const o of hid) o.visible = false; for (const o of cut) o.frustumCulled = true;
  { // vẽ thử vài khung liền để biết máy này kham nổi độ nét nào
    const gl = renderer.getContext(), px = new Uint8Array(4), wait = () => { renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; draw(0.016); wait(); const t = performance.now(); for (let i = 0; i < 6; i++) draw(0.016); wait(); pace.guess((performance.now() - t) / 6000);
  }
  ready = true; $('bar').style.width = '100%'; $('bar').parentElement!.classList.add('done');
  $<HTMLButtonElement>('go').disabled = false; menu();
  $('go').onclick = () => { if (!started && !save.lesson) teach(); else { if (!started && !save.realm && !save.power) toast('Theo dấu vàng tới linh mạch, nhấn [G] để tĩnh toạ', 6); else if (!started && !save.gone.length && !save.aim) { const r = way.goal(player.pos); if (r) toast(`Dấu đỏ chỉ tới ${r.name}. [Tab] mở bản đồ để chọn nơi khác`, 7); } started = true; play(); } };
  $('m-set').onclick = () => setup.show(true); $('s-back').onclick = () => { menu(); $('m-set').focus(); }; $('s-go').onclick = () => $('go').click();
  $('m-lesson').onclick = teach; $('m-orbs').onclick = () => { finished = false; orbs.reset(); keep(); restart(); play(); };
  $('m-again').onclick = () => { const b = $('m-again'); if (b.textContent === AGAIN) { b.textContent = 'Xoá hết tu vi? Nhấn lần nữa'; return; } storm.stop(); path.reset(); setWheel(0); void hero.robe.wear(0); herbs.reset(); vital.full(); save.slain = []; save.isles = []; folk.reset(); sect.reset(); court.reset(); spirits.reset(); vital.edge = vital.swift = vital.ward = vital.bolt = calm = 0; veins.left.fill(1); keep(); restart(); play(); };
  addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('keydown', e => { if (e.code !== 'Escape') return; if (playing) { if (atlas.open) chart(false); else if (roster.open) roster.shut(); else if (hide.open) hide.shut(); else pause(); } else if (setup.open) menu(); });
  for (const e of ['keydown', 'pointerdown']) addEventListener(e, () => { if (playing) sound.start(); }); // vào game bằng tay cầm thì có trình duyệt còn khoá tiếng tới khi chạm phím hay chuột
  renderer.setAnimationLoop(frame);
  stage.kit = { r: renderer, cam, scene: world.scene, rt: post.rt }; void later(async () => { await arts.equip(save.realm, renderer); await arts.equip(save.realm + 1, renderer); await hero.robe.ready(save.realm + 1, renderer).catch(() => {}); }); setTimeout(begin, 1200);
  beasts.start(renderer, cam, world.scene, post.rt); spirits.start(renderer, cam, world.scene, post.rt); herds.start(renderer, cam, world.scene, post.rt); folk.start(); sect.start(renderer, cam, world.scene, post.rt); court.start(renderer, cam, world.scene, post.rt); world.wild.start(renderer, cam, post.rt); horde.start(renderer, cam, post.rt); spar.start(renderer);
  if (import.meta.env.DEV) { const kit = { hide, spar, spirits, herds, titan, ghosts, aura, life, folk, sect, court, infant, beasts, horde, vital, arts, herbs, blade, chart, core, lesson, veins, path, storm, place, save, world, player, hero, follow, input, orbs, renderer, cam, step, post, fx, THREE, draw: () => draw(0.016), loop: (on: boolean) => renderer.setAnimationLoop(on ? frame : null), pace }; (await import('./debug')).installDebug(kit); }
}
boot().catch(e => { console.error(e); const b = $<HTMLButtonElement>('go'); if (!String(e).includes(LOST)) { b.textContent = 'Trình duyệt không dựng được cảnh 3D (cần WebGL 2)'; return; } b.textContent = 'Mạng chập chờn, nhấn để tải lại'; b.disabled = false; b.onclick = () => location.reload(); });
