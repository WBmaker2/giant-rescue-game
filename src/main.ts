import { Awake } from './alive';
import { offlineNote, startOffline } from './offline';
import { disk } from './disk';
import '@fontsource/jua';
import './style.css';
import * as THREE from 'three';
import * as audio from './audio';
import { aimMatch, GestureTracker, Measure, PLAIN, type Hint } from './gesture';
import { icon, type Icon } from './icons';
import { Kit } from './kit';
import { add, checkName, current, esc, parsePeople, PEOPLE, remove } from './people';
import { Camera, PoseEye } from './pose';
import { Quality } from './quality';
import { BridgeIncident, CarryIncident, citizensOf, DUO, FireIncident, make, practice, R, RockIncident, score, SOLO, STAGE_NAMES, stars, type Incident, type Kind, type Wave } from './rules';
import { Course, L, LESSONS, lessonWaves } from './lesson';
import { available, browserMouth, onFail, order, Speaker } from './voice';
import { DECK, SITES, World } from './world';

const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!;
const q = new URLSearchParams(location.search), testVideo = import.meta.env.DEV ? q.get('video') : null;
type Mode = 'boot' | 'title' | 'setup' | 'ready' | 'play' | 'rest' | 'result';
const SAY: Record<Exclude<Hint, null>, string> = { bothUp: '두 팔을 모두 들어요!', higher: '손을 머리 위까지!', oneArm: '한 팔만 뻗어요!', straighten: '팔을 쭉 펴요!', pushBoth: '두 손을 앞으로 쭉!', joinHands: '두 손을 모아요!' };
const WHO = ['왼쪽 거인', '오른쪽 거인'], KINDS: [Kind, string][] = [['bridge', '다리 받치기'], ['fire', '불 끄기'], ['rock', '바위 막기'], ['carry', '시민 옮기기']];

/** 카메라 앞의 한 사람. 혼자 하면 한 명, 둘이 하면 두 명입니다. */
interface Player { eye: PoseEye; track: GestureTracker; /** 준비 단계의 몸 재기 */ fit: Measure; /** 물줄기가 향하는 곳 */ water: THREE.Vector3 | null; hit: boolean; hintFor: number; hint: string }
const cam = new Camera(), kit = new Kit();
const everyone: Player[] = [0, 1].map(() => ({ eye: new PoseEye(cam), track: new GestureTracker(), fit: new Measure(), water: null, hit: false, hintFor: 0, hint: '' }));
let players = [everyone[0]], turn = 0;
let world: World, mode: Mode = 'boot', duo = disk.getItem('duo') === '1', stage = 0, drill: Kind | null = null, waves: Wave[] = SOLO[0], index = 0, live: Incident[] = [], ons: boolean[] = [];
/** 튜토리얼 중이면 배우는 과정 */
let course: Course | null = null;
let health = 100, citizens = 0, banked = 0, timer = 0, held = 0, lostFor = 0, paused = false, /** 단추로 멈춘 중 */ stopped = false, honk = 0, holder = -1, seen: number[] = [];

// ---------- 음성 안내 ----------
const voice = new Speaker(browserMouth, audio.duck); let voiceOn = disk.getItem('voice') !== '0', nagFor = 0, nags = 1, told = '', tellFor = 0; const moved = new WeakSet<Incident>();
onFail(() => toast('목소리가 나오지 않아요. 탭이 음소거인지 확인해 주세요'));
const voiceSync = () => { voice.on = voiceOn && !audio.muted && available(); if (!voice.on) voice.hush(); };
/** 사고마다 할 일을 말합니다. 이미 그 동작을 하고 있으면 말하지 않습니다. */
function call(i: Incident, when: 'soon' | 'idle' = 'soon') {
  const side = i instanceof FireIncident ? SITES[i.site].x : i instanceof CarryIncident ? i.side : 0;
  voice.say(order(i.kind, side, shared(i) ? '둘이 함께' : duo ? WHO[i.plan.owner ?? 0] : undefined), when, () => mode === 'play' && !paused && live.includes(i) && !i.outcome && !ons[live.indexOf(i)], 3000);
}

// ---------- 기록 ----------
interface Best { stars: number; score: number }
/** 한 사람의 기록 */
interface Log { best: Record<string, Best>; /** 혼자 하기 튜토리얼을 마침 */ learned?: true }
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const people = parsePeople<Log>(disk.getItem('giant-people'), (v) => { const l = isObj(v) ? v : {}, best = Object.entries(isObj(l.best) ? l.best : {}).filter((e): e is [string, Best] => isObj(e[1]) && typeof e[1].stars === 'number' && typeof e[1].score === 'number'); return { best: Object.fromEntries(best), ...(l.learned === true ? { learned: true as const } : {}) }; });
const savePeople = () => disk.setItem('giant-people', JSON.stringify(people));
/** 혼자 할 때 이름을 골랐으면 그 사람 */
const me = () => (duo ? undefined : current(people));
const book = (): Record<string, Best> => { const p = me(); if (p) return p.log.best; try { return JSON.parse(disk.getItem('best2') ?? '{}') ?? {}; } catch { return {}; } };
const keep = (b: Record<string, Best>) => { const p = me(); if (p) { p.log.best = b; savePeople(); } else disk.setItem('best2', JSON.stringify(b)); };
const keyOf = (i: number, two = duo) => `${two ? 'duo' : 'solo'}${i}`;

// ---------- 튜토리얼을 했는지 ----------
const learnKey = () => `learned-${duo ? 'duo' : 'solo'}`;
/** 이미 단계를 해 본 적이 있으면 배운 것으로 봅니다. */
const learned = () => (me() ? !!me()!.log.learned : disk.getItem(learnKey()) === '1') || STAGE_NAMES.some((_, i) => book()[keyOf(i)]);
const setLearned = () => { const p = me(); if (p) { p.log.learned = true; savePeople(); } else disk.setItem(learnKey(), '1'); };
/** 둘이 튜토리얼이나 동작 연습을 하는 중인지. 두 사람이 모두 동작을 해 보게 합니다. */
const pairUp = () => duo && !!(course || drill);
/** 둘이 함께 해야 풀리는 사고인지 */
const shared = (i: Incident) => pairUp() && i.plan.owner === undefined;

// ---------- 화면 글 ----------
function setHtml(el: HTMLElement, html: string) { if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } }
interface Card { icon: Icon; title: string; sub: string; color: string; bar: number; who?: number }
/** 지금 할 일 카드. 사고가 겹치면 나란히 보여 줍니다. */
function cards(list: Card[]) {
  const box = $('#cues'); box.dataset.n = String(list.length);
  while (box.children.length > list.length) box.lastElementChild!.remove();
  list.forEach((c, i) => {
    let el = box.children[i] as HTMLElement | undefined; if (!el) { el = document.createElement('div'); box.append(el); }
    setHtml(el, `${c.who !== undefined ? `<em class="who w${c.who}">${WHO[c.who]}</em>` : ''}<div class="pic">${icon(c.icon)}</div><div><strong>${c.title}</strong><p>${c.sub}</p><i class="bar"><b></b></i></div>`);
    el.className = `cue ${c.color}`; el.querySelector<HTMLElement>('.bar b')!.style.transform = `scaleX(${Math.min(1, Math.max(0, c.bar))})`;
  });
}
let toastT = 0;
function toast(text: string, kind = '') { const el = $('#toast'); el.textContent = text; el.className = ''; void el.offsetWidth; el.className = `on ${kind}`; clearTimeout(toastT); toastT = window.setTimeout(() => { el.className = ''; }, 1500); }
function hud() {
  const h = $('#health'); h.querySelector('b')!.style.transform = `scaleX(${health / 100})`; h.querySelector('em')!.textContent = String(Math.ceil(health)); h.className = health < 40 ? 'low' : '';
  $('#saved em').textContent = `${citizens}명`;
}
function screen(html: string, cls = '') { const el = $('#screen'); el.innerHTML = html; el.className = cls; el.hidden = !html; }
/** 멈출 수 있는 때인지 */
const canStop = () => mode === 'play' || (mode === 'rest' && index < waves.length);
function tools() {
  setHtml($('#tools'), `${course && ['setup', 'ready', 'play', 'rest'].includes(mode) ? '<button class="skip" data-act="skip">튜토리얼 건너뛰기</button>' : ''}${canStop() && !stopped ? '<button data-act="pause">잠깐 멈춤</button>' : ''}${['setup', 'ready', 'play', 'rest', 'result'].includes(mode) ? '<button data-act="title">처음으로</button>' : ''}${['setup', 'ready', 'play', 'rest'].includes(mode) ? '<button data-act="camera">카메라 바꾸기</button>' : ''}<button data-act="mute">${audio.muted ? '소리 켜기' : '소리 끄기'}</button>${audio.muted ? '' : `<button data-act="voice">음성 안내 ${voiceOn ? '끄기' : '켜기'}</button>`}`);
}
/** 튜토리얼 순서와 지금 배우는 동작 */
function steps() {
  const el = $('#steps'), now = course && course.kindAt(index), at = LESSONS.findIndex((l) => l.kind === now); el.hidden = !course || !(mode === 'play' || mode === 'rest'); if (el.hidden) return;
  setHtml(el, `<b>튜토리얼</b><ol>${LESSONS.map((l, i) => { const past = at < 0 || i < at; return `<li class="${past ? (course!.ok(l.kind) ? 'done' : 'past') : i === at ? 'now' : ''}"${i === at ? ' aria-current="step"' : ''}><i>${past && course!.ok(l.kind) ? CHECK : i + 1}</i>${l.name}</li>`; }).join('')}</ol>`);
}
const CHECK = '<svg viewBox="0 0 24 24" role="img" aria-label="해냈어요"><path d="M5 13l5 5L19 7" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const starRow = (n: number) => [0, 1, 2].map((i) => `<svg viewBox="0 0 24 24" class="${i < n ? 'on' : ''}" style="--i:${i}"><path d="M12 2l3 6.600 7 .8-5.200 4.800 1.500 7L12 17.600 5.700 21.200l1.500-7L2 9.400l7-.8z"/></svg>`).join('');

// ---------- 흐름 ----------
function go(m: Mode) { mode = m; document.body.dataset.mode = m; $('#hud').hidden = !!course || !(m === 'play' || m === 'rest'); steps(); $('#mirror').hidden = m === 'title' || m === 'boot'; paused = stopped = false; lostFor = 0; told = ''; tellFor = 0; voiceSync(); if (m === 'title' || m === 'setup') voice.hush(); if (m !== 'play') { audio.quiet(); audio.setTense(false); } tools(); }
function clearWave() { live = []; ons = []; world.endRocks(); world.endCarry(); }
function title() {
  course = null;
  go('title'); clearWave(); cards([]); world.setDuo(duo); world.shot = 'title'; world.fx.clear(); cam.stop(); const b = book();
  screen(`<section class="title"><h1>거인의<br>도시 구하기</h1><p class="lead">내가 움직이면 거인도 똑같이 움직여요.<br>다리, 불, 바위, 갇힌 시민까지 도시를 지켜 주세요.</p>
    <div class="pick" role="group" aria-label="인원"><button data-act="solo" aria-pressed="${!duo}">혼자 하기</button><button data-act="duo" aria-pressed="${duo}">둘이 협동하기</button>${duo ? '' : `<button class="namer" data-act="people">${people.now ? `하는 사람: ${esc(people.now)}` : '이름 넣기'}</button>`}</div>
    ${duo ? '<p class="lead small">웹캠 앞에 두 사람이 나란히 서요. 화면 왼쪽에 보이는 사람이 왼쪽 거인이에요.</p>' : ''}
    <ol class="stages">${STAGE_NAMES.map((n, i) => `<li><button data-act="stage" data-i="${i}"><b>${i + 1}</b><span>${n}</span><i aria-label="별 ${b[keyOf(i)]?.stars ?? 0}개">${starRow(b[keyOf(i)]?.stars ?? 0)}</i></button></li>`).join('')}</ol>
    <div class="row"><button class="learn" data-act="learn">${learned() ? '튜토리얼' : '처음이라면 튜토리얼'}</button><span>동작 연습</span>${KINDS.map(([k, n]) => `<button data-act="drill" data-k="${k}">${n}</button>`).join('')}</div>
    <p class="note">카메라 영상은 이 컴퓨터 안에서만 분석하고, 저장하거나 밖으로 보내지 않아요. ${offlineNote()} <a href="https://wbmaker2.github.io/3d-webcam-game-hub/">다른 웹캠 게임 보기</a></p></section>`, 'left');
}
/** 하는 사람 고르기. 혼자 할 때의 별과 점수를 이름마다 따로 쌓습니다. */
function persons(ask = '') {
  const now = people.now;
  screen(`<section class="panel people"><h2>누가 출동하나요?</h2><p>이름을 고르면 혼자 할 때의 별과 점수가 이름마다 따로 쌓여요. 이 컴퓨터에만 저장해요.</p>
    <div class="names">${['', ...people.list.map((p) => p.name)].map((n) => `<button data-act="name" data-name="${esc(n)}" aria-pressed="${n === now}">${esc(n) || '이름 없이'}</button>`).join('')}</div>
    <form><input aria-label="새 이름" maxlength="${PEOPLE.name * 2}" placeholder="새 이름" autocomplete="off"><button>넣기</button></form><p class="error" role="alert"></p>
    ${ask ? `<p>${esc(ask)}의 기록을 모두 지울까요?</p><div class="acts"><button data-act="forget">지우기</button><button data-act="people">그대로 두기</button></div>` : `<div class="acts"><button class="go" data-act="title">${now ? '이 이름으로 하기' : '이름 없이 하기'}</button>${now ? '<button class="go sub" data-act="ask">이 이름 지우기</button>' : ''}</div>`}</section>`, 'mid');
  $<HTMLFormElement>('#screen form').onsubmit = (e) => { e.preventDefault(); const { name, problem } = checkName(people, $<HTMLInputElement>('#screen input').value); if (problem) { $('#screen .error').textContent = problem; return; } add(people, name, { best: {} }); savePeople(); title(); };
}
const panel = (h: string, p: string, retry = true) => screen(`<section class="panel"><h2>${h}</h2><p>${p}</p>${retry ? '<button class="go" data-act="retry">다시 시도하기</button>' : ''}</section>`, 'mid');
function choose(i: number, kind: Kind | null) { stage = i; drill = kind; course = null; waves = kind ? practice(kind, duo) : (duo ? DUO : SOLO)[i]; }
function learn() { course = new Course(lessonWaves(duo)); drill = null; waves = course.waves; }
async function begin() {
  audio.unlock(); go('setup'); cards([]); held = 0; clearWave(); world.setDuo(duo); world.shot = 'play';
  players = duo ? everyone : [everyone[0]];
  everyone.forEach((p, i) => { p.eye.reset(duo ? (i ? 'right' : 'left') : 'full', duo ? everyone[1 - i].eye : null); p.track = new GestureTracker(); p.water = null; p.hit = false; });
  panel('카메라를 켜고 있어요', '화면 위쪽에 카메라 사용을 묻는 창이 뜨면 허용을 눌러 주세요.', false);
  try { await cam.open(disk.getItem('camera') ?? undefined, testVideo).catch((e) => { if (e?.name !== 'OverconstrainedError') throw e; disk.removeItem('camera'); return cam.open(); }); }
  catch (e) {
    const name = (e as Error)?.name, why = name === 'NotAllowedError' ? '카메라 사용이 막혀 있어요. 주소창 왼쪽의 카메라 표시를 눌러 허용으로 바꿔 주세요.' : name === 'NotFoundError' ? '연결된 카메라를 찾지 못했어요. 웹캠을 꽂고 다시 시도해 주세요.' : '다른 프로그램이 카메라를 쓰고 있을 수 있어요. 그 프로그램을 끄고 다시 시도해 주세요.';
    if (mode === 'setup') panel('카메라를 켤 수 없어요', why); return;
  }
  if (mode !== 'setup') { cam.stop(); return; }
  panel('동작 인식을 준비하고 있어요', '처음 한 번은 조금 걸려요.', false);
  try { for (const p of players) await p.eye.loadModel(); }
  catch (e) { console.error(e); if (mode === 'setup') panel('동작 인식을 준비하지 못했어요', '처음 한 번은 인터넷 연결이 필요해요. 연결을 확인하고 다시 시도해 주세요.'); return; }
  if (mode === 'setup') ready();
}
function ready() { go('ready'); for (const p of players) { p.fit = new Measure(); p.track.body = PLAIN; } held = 0; clearWave(); world.shot = 'play'; screen(''); audio.startMusic(); }
function start() { index = 0; health = 100; citizens = banked = 0; clearWave(); audio.setStage(drill || course ? 0 : stage); if (course) { rest(L.show); return; } rest(3.4); voice.say(`${drill ? `${KINDS.find(([k]) => k === drill)![1]} 연습이에요` : `${stage + 1}단계, ${STAGE_NAMES[stage]}`}. 팔을 내리고 준비해요.`, 'now'); audio.sfx.go(); }
function rest(sec: number) { go('rest'); timer = sec; shown = false; world.shot = 'play'; hud(); }
/** 시범 화면을 열었는지 */
let shown = false;
function spawn() {
  clearWave(); screen(''); go('play'); quality.pause(); const wave = waves[index]; live = wave.map((s) => make(s, duo ? 1 + (wave.length - 1) * 0.4 : wave.length)); if (course) for (const i of live) i.calm = true; ons = live.map(() => false); seen = live.map(() => 0); holder = -1;
  for (const i of live) { if (i instanceof RockIncident) world.startRocks(i); if (i instanceof CarryIncident) world.startCarry(i, world.giants[duo ? i.plan.owner ?? 0 : 0]); }
  for (const p of players) { p.hintFor = 0; p.hint = ''; }
  nagFor = 0; voice.hush(); 
  // 바위는 시간이 정해져 있어 먼저, 한 사람이 여러 일을 맡으면 옆 사람의 첫 일부터 말합니다.
  const nth = (i: Incident) => live.filter((o) => o.plan.owner === i.plan.owner).indexOf(i), rank = (i: Incident) => (duo ? nth(i) * 2 : 0) - Number(i.kind === 'rock');
  for (const i of [...live].sort((a, b) => rank(a) - rank(b))) call(i);
  if (course) audio.sfx.go(); else { world.shake = 1; audio.sfx.alarm(); audio.setTense(true); } hud();
}
const DONE: Record<Kind, string> = { bridge: '모두 건넜어요!', fire: '불을 껐어요!', rock: '바위를 막았어요!', carry: '시민을 구했어요!' };
function settle(i: Incident) {
  if (i.outcome === 'saved') {
    audio.sfx.saved(); toast(DONE[i.kind], 'good'); voice.say(DONE[i.kind], 'idle');
    world.fx.confetti(i instanceof FireIncident ? world.sitePos(i.site) : i instanceof CarryIncident ? new THREE.Vector3(-i.side * 1.9, 0.5, -3.5) : i instanceof RockIncident ? world.guard(0).setX(0) : new THREE.Vector3(0, DECK.y, DECK.z));
    if (i instanceof FireIncident) { world.cheer(i.site); audio.sfx.hiss(); }
  } else { audio.sfx.lost(); toast(course ? '괜찮아요, 다음 동작을 배워요!' : '구조대가 도와줬어요. 다음엔 할 수 있어요!'); }
}
function endWave() {
  if (course) { for (const i of live) course.mark(i.kind, i.outcome === 'saved'); index++; if (index >= waves.length) { go('rest'); timer = 2.2; } else rest(course.isNew(index) ? L.praise + L.show : L.again); return; }
  banked += live.reduce((n, i) => n + i.saved, 0); citizens = banked; index++; if (index >= waves.length || health <= 0) { index = waves.length; go('rest'); timer = 2.8; hud(); } else { rest(R.rest); const n = waves[index].length; voice.say('잘했어요. 팔을 내리고 쉬어요.'.slice(live.some((i) => i.outcome === 'saved') ? 0 : 6)); if (!duo && n > 1) voice.say('다음에는 사고가 두 가지 겹쳐요.', 'soon', () => mode === 'rest' && timer > 2); } }
const hasNext = () => !drill && stage < 4 && stars(citizens, citizensOf(waves), health) > 0;
/** 동작을 배우기 전에 그림과 말로 시범을 보여 줍니다. 보면서 미리 따라 해도 됩니다. */
function demo() {
  const n = LESSONS.findIndex((l) => l.kind === course!.kindAt(index)), l = LESSONS[n];
  if (!shown) { shown = true; cards([]); screen(`<section class="demo ${l.kind}"><div class="pic"></div><div><p class="tag">${n + 1} / ${LESSONS.length}</p><h2>${l.name}</h2><p>${l.how}</p><p class="tip">${l.tip}</p>${duo ? '<p class="tip">둘이 함께 해요</p>' : ''}</div></section>`, 'mid'); voice.say(l.say, 'soon', () => mode === 'rest' && shown); }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, k = Math.floor(Math.max(0, L.show - timer) / 0.8) % l.frames.length;
  setHtml($('#screen .pic'), icon(calm ? l.frames[1] : l.frames[k]));
}
function lessonFrame() {
  if (index >= waves.length) { cards([]); if (timer <= 0) graduate(); return; }
  if (!course!.isNew(index)) {
    if (timer > L.again - 1.4) cards([]); else cards([{ icon: 'aimR', title: '이번에는 오른쪽 불이에요', sub: '팔을 내렸다가 오른쪽으로 뻗어요', color: 'rest', bar: timer / L.again }]);
    if (timer <= 0) spawn(); return;
  }
  if (timer > L.show) cards([]); else demo();
  if (timer <= 0 && (voice.quiet || timer < -5)) spawn(); // 말이 끝난 뒤에 시작합니다.
}
/** 튜토리얼을 마친 화면 */
function graduate() {
  const c = course!; go('result'); clearWave(); cards([]); world.shot = 'result'; setLearned();
  const head = c.all ? '이제 출동할 수 있어요!' : '동작을 모두 배웠어요!';
  screen(`<section class="title"><p class="tag">튜토리얼${duo ? ', 둘이 협동' : ''}</p><h2 class="big">${head}</h2>
    <ul class="learned">${LESSONS.map((l) => `<li class="${c.ok(l.kind) ? 'done' : ''}"><div class="pic">${icon(l.frames[1])}</div><b>${l.name}</b><span>${c.ok(l.kind) ? '해냈어요' : '조금 더 연습해요'}</span></li>`).join('')}</ul>
    <div class="acts"><button class="go" data-act="launch">${stage + 1}단계 시작하기</button><button class="go sub" data-act="relearn">튜토리얼 다시 하기</button></div><p class="lead small">${duo ? '둘 다 ' : ''}두 팔을 들고 있으면 ${stage + 1}단계가 시작돼요.</p></section>`, 'left');
  voice.say(`${head} 두 팔을 들면 ${stage + 1}단계를 시작해요.`, 'now'); audio.sfx.fanfare(); held = -3;
}
function launch() { choose(stage, null); replay(false); }
function result() {
  go('result'); clearWave(); cards([]); world.shot = 'result'; const n = stars(citizens, citizensOf(waves), health), s = score(citizens, health), b = book(), old = b[keyOf(stage)], next = hasNext();
  if (!drill) { b[keyOf(stage)] = { stars: Math.max(n, old?.stars ?? 0), score: Math.max(s, old?.score ?? 0) }; keep(b); }
  const total = STAGE_NAMES.reduce((t, _, i) => t + (b[keyOf(i)]?.score ?? 0), 0), all = STAGE_NAMES.reduce((t, _, i) => t + (b[keyOf(i)]?.stars ?? 0), 0);
  const head = drill ? '연습을 마쳤어요!' : n === 3 ? (stage === 4 ? '도시의 영웅이에요!' : '도시를 완벽하게 지켰어요!') : n ? '도시를 구했어요!' : '다시 한번 구해 볼까요?';
  screen(`<section class="title"><p class="tag">${drill ? '동작 연습' : `${stage + 1}단계 ${STAGE_NAMES[stage]}`}${duo ? ', 둘이 협동' : ''}</p><h2 class="big">${head}</h2><div class="stars">${starRow(n)}</div>
    <dl><div><dt>구한 시민</dt><dd>${citizens}명</dd></div><div><dt>도시 체력</dt><dd>${Math.ceil(health)}</dd></div><div><dt>${duo ? '둘이 합친 점수' : '점수'}</dt><dd>${s.toLocaleString()}</dd></div></dl>
    ${drill ? '' : `<p class="lead small">${!old || s > old.score ? '새로운 최고 점수예요!' : `이 단계 최고 점수 ${old.score.toLocaleString()}`} 모은 별 ${all}개, 모든 단계 합계 ${total.toLocaleString()}점</p>`}
    <div class="acts">${next ? `<button class="go" data-act="next">${stage + 2}단계로 가기</button>` : ''}<button class="go ${next ? 'sub' : ''}" data-act="again">다시 하기</button></div><p class="lead small">${duo ? '둘 다 ' : ''}두 팔을 들고 있으면 ${next ? '다음 단계로 가요' : '다시 시작돼요'}.</p></section>`, 'left');
  voice.say(`${head} 시민 ${citizens}명을 구했어요.`, 'now'); audio.sfx.fanfare(); for (let i = 0; i < n; i++) setTimeout(() => audio.sfx.star(i), 700 + i * 320); held = -3;
}
/** 같은 사람이 이어서 하므로 몸을 다시 재지 않습니다. */
function replay(next: boolean) { if (next) choose(stage + 1, null); screen(''); audio.startMusic(); start(); }

// ---------- 매 프레임 ----------
const active = <T extends Incident>(c: new (...a: never[]) => T) => live.filter((i): i is T => i instanceof c && !i.outcome);
function playFrame(dt: number) {
  const fires = active(FireIncident), wet = new Set<Incident>(), all = (f: (t: GestureTracker) => boolean) => (pairUp() ? players.every((p) => f(p.track)) : players.some((p) => f(p.track))); holder = -1;
  players.forEach((p, n) => { // 물줄기: 가리킨 쪽에 가장 잘 맞는 불로
    p.water = null; p.hit = false; const a = p.track.aim; if (!a || !fires.length) return;
    const g = world.giants[n]; let best = -1, goal: FireIncident | null = null;
    for (const f of fires) { if (pairUp() && f.plan.owner !== n) continue; const m = aimMatch(a, world.angleTo(f.site, g)); if (m > best) { best = m; goal = f; } }
    if (goal && best >= 0) { p.hit = true; p.water = world.sitePos(goal.site).setY(SITES[goal.site].top + 0.35); wet.add(goal); } else p.water = world.missPoint(a.x * Math.max(0.4, a.flat), a.y, g);
  });
  const block = all((t) => t.block), list: Card[] = []; let rumble = 0, fireVol = 0;
  live.forEach((i, n) => {
    if (i.outcome) return;
    const who = duo ? i.plan.owner : undefined, slow = shared(i) ? players.findIndex((p) => !(i.kind === 'rock' ? p.track.block : p.track.support)) : -1, half = slow >= 0 && players.some((p) => (i.kind === 'rock' ? p.track.block : p.track.support)) ? `${WHO[slow]}도 함께 해요` : '', was = ons[n]; let on = false, c: Omit<Card, 'bar' | 'who'>, bar = -1;
    if (i instanceof BridgeIncident) {
      holder = all((t) => t.support) ? players.findIndex((p) => p.track.support) : -1; on = holder >= 0; if (on && !was) { audio.sfx.grip(); world.shake = 0.5; } if (!on && was) audio.sfx.slip(); rumble = on ? 0.1 : 0.5;
      if (!on && (honk -= dt) < 0) { honk = 2.2 + Math.random() * 2; audio.sfx.honk(); }
      c = on ? { icon: 'support', title: '그대로 버텨요!', sub: '자동차가 건너고 있어요', color: 'good' } : { icon: 'support', title: '두 팔로 다리를 받쳐요!', sub: half || '두 손을 머리 위로 번쩍 들어요', color: 'bridge' };
    } else if (i instanceof FireIncident) {
      on = wet.has(i); fireVol = Math.max(fireVol, 0.35 * i.heat); const left = SITES[i.site].x < 0;
      c = { icon: left ? 'aimL' : 'aimR', ...(on ? { title: '좋아요, 계속 쏴요!', sub: '불이 작아지고 있어요', color: 'good' } : { title: `${left ? '왼쪽' : '오른쪽'} 불을 가리켜요!`, sub: '한 팔만 쭉 뻗으면 손끝에서 물이 나가요', color: 'fire' }) };
    } else if (i instanceof RockIncident) {
      on = block; bar = i.fall(i.next); c = on ? { icon: 'block', title: '좋아요, 막고 있어요!', sub: `바위 ${i.next + 1} / ${i.rocks}`, color: 'good' } : { icon: 'block', title: '바위를 막아요!', sub: half || (i.waiting ? '바위가 기다려요. 두 손을 앞으로 쭉 뻗어요' : '빨간 고리가 작아질 때 두 손을 앞으로 쭉 뻗어요'), color: 'rock' };
    } else {
      const k = i as CarryIncident; k.hand = players[duo ? k.plan.owner ?? 0 : 0].track.cup; on = k.hand !== null; const s = k.phase === 'ride' ? -k.side : k.side, dir = s < 0 ? '왼쪽' : '오른쪽';
      c = { icon: s < 0 ? 'cupL' : 'cupR', ...(k.phase === 'ride' ? (k.rushing ? { title: '천천히, 천천히!', sub: '시민이 어지러워해요', color: 'rock' } : { title: `${dir}으로 천천히 옮겨요`, sub: '두 손을 모은 채 초록 자리까지 가요', color: 'good' }) : { title: `모은 두 손을 ${dir}으로!`, sub: '시민이 손에 탈 때까지 기다려요', color: 'carry' }) };
    }
    if (i instanceof CarryIncident && i.phase === 'ride' && !duo && !moved.has(i)) { moved.add(i); voice.say(`이제 ${i.side < 0 ? '오른쪽' : '왼쪽'}으로 천천히 옮겨요!`, 'now'); }
    if (i instanceof CarryIncident && i.rushing) voice.say(duo ? `${WHO[i.plan.owner ?? 0]}, 천천히!` : '천천히, 천천히!', 'idle', undefined, 4000);
    ons[n] = on; const before = i instanceof RockIncident ? i.next : 0; health = Math.max(0, health - i.step(dt, on));
    if (i instanceof RockIncident && i.result[before]) { if (i.result[before] === 'blocked') { audio.sfx.block(); if (!i.outcome) toast('막았다!', 'good'); } else { audio.sfx.crash(); if (!i.outcome) toast('아이쿠! 다음 바위를 막아요'); } }
    if (i.saved > seen[n] && i instanceof BridgeIncident) { audio.sfx.pop(i.saved / 2); world.fx.confetti(new THREE.Vector3(3.2, DECK.y + 0.4, DECK.z), 10); } seen[n] = i.saved;
    if (i.outcome) settle(i); else list.push({ ...c, bar: bar >= 0 ? bar : i instanceof RockIncident ? 0 : i.progress, who });
  });
  list.sort((a, b) => (a.who ?? 0) - (b.who ?? 0)); cards(list);
  audio.setLoop('rumble', rumble); audio.setLoop('fire', fireVol); audio.setLoop('water', players.some((p) => p.water) ? 0.3 : 0);
  // 동작이 잘 안 될 때만 무엇을 고치면 되는지 알려 줍니다. 혼자서 여러 사고를 만나면 순서를 고르는 중일 수 있어 알려 주지 않습니다.
  players.forEach((p, n) => {
    const mine = live.map((i, k) => ({ i, on: ons[k] })).filter(({ i }) => !i.outcome && (!duo || shared(i) || i.plan.owner === n)), m = mine.length === 1 && !mine[0].on ? mine[0].i : null;
    let text = ''; if (m && !(m instanceof RockIncident && m.fall(m.next) < 0.35)) { const h = p.track.hint(({ bridge: 'support', fire: 'aim', rock: 'block', carry: 'cup' } as const)[m.kind]); text = h ? SAY[h] : m instanceof FireIncident && p.water && !p.hit ? '불이 있는 쪽으로!' : ''; }
    p.hintFor = text && text === p.hint ? p.hintFor + dt : 0; p.hint = text; if (p.hintFor > 0.9) { const say = duo ? `${WHO[n]}, ${text}` : text; toast(say); voice.say(say, 'idle', undefined, 4000); p.hintFor = -1.6; }
  });
  // 아무 동작도 없이 시간이 지나면 할 일을 다시 말해 줍니다.
  const late = live.filter((i, n) => !i.outcome && !ons[n] && (i as CarryIncident).phase !== 'ride'); nagFor = !late.length || !voice.quiet ? 0 : nagFor + dt; if (nagFor > 4 && (duo || !ons.some(Boolean))) { nagFor = 0; call(late[nags++ % late.length], 'idle'); }
  citizens = banked + live.reduce((n, i) => n + i.saved, 0); hud();
  if (live.every((i) => i.outcome) || health <= 0) endWave();
}
/** 단추나 Esc 로 잠깐 멈춥니다. 화면과 시간이 그대로 서 있다가 이어집니다. */
function hold() {
  if (!canStop() || stopped) return; stopped = paused = true; held = -2; audio.quiet(); audio.stopMusic(); voice.hush(); cards([]); tools();
  screen(`<section class="panel"><h2>잠깐 쉬는 중</h2><p>${duo ? '둘 다 ' : ''}두 팔을 들고 있어도 이어서 시작해요.</p><div class="acts"><button class="go" data-act="resume">이어서 하기</button><button class="go sub" data-act="title">그만하기</button></div></section>`, 'mid');
}
function resume() { if (!stopped) return; stopped = paused = shown = false; lostFor = held = 0; told = ''; screen(''); tools(); audio.startMusic(); audio.sfx.go(); }
function restFrame(dt: number) {
  const before = Math.ceil(timer); timer -= dt; for (const p of players) { p.water = null; p.hit = false; }
  if (course) { lessonFrame(); return; }
  if (index >= waves.length) { cards([]); if (timer <= 0) result(); return; }
  if (Math.ceil(timer) < before && timer < 3 && timer > 0) audio.sfx.tick();
  const sec = Math.max(1, Math.ceil(timer)), first = index === 0;
  if (!first && timer > R.rest - 1.6) cards([]);
  else cards([{ icon: 'rest', title: first ? (drill ? '동작 연습' : `${stage + 1}단계 ${STAGE_NAMES[stage]}`) : '팔을 내리고 쉬어요', sub: first ? `팔을 내리고 준비해요, ${sec}초` : waves[index].length > 1 && !duo ? `${sec}초 뒤에 사고가 ${waves[index].length}가지 겹쳐요. 하나씩 해결해요` : `${sec}초 뒤에 다음 사고가 일어나요`, color: 'rest', bar: timer / (first ? 3.4 : R.rest) }]);
  if (timer <= 0) spawn();
}
/** 준비: 편하게 서기 → 두 팔 들기. 그동안 몸을 재서 인식 기준을 맞춥니다. */
const astray = (p: Player) => Math.abs(p.track.offset) > (duo ? 0.75 : 0.9);
function measure(p: Player, now: number) {
  const f = p.fit, was = f.step; if (!p.track.visible || astray(p)) return;
  f.update(p.eye.landmarks, p.eye.aspect, now); if (f.step !== was) { p.track.body = f.body; audio.sfx.tick(); }
}
function readyFrame(dt: number) {
  const list = players.map((p, n): Card => {
    const s = p.track, f = p.fit, base = { bar: f.step === 'done' ? 1 : f.step === 'lift' ? 0.5 + f.progress / 2 : f.progress / 2, who: duo ? n : undefined };
    if (!s.visible) return { icon: 'stand', title: duo ? `${n ? '오른쪽' : '왼쪽'} 칸에 서 주세요` : '화면 가운데에 서 주세요', sub: duo ? '둘이 나란히, 허리까지 보이게 서요' : '머리부터 허리까지 보이게 두 걸음쯤 물러나요', color: 'rest', ...base };
    if (f.step === 'done') return { icon: 'support', title: '내 몸에 맞췄어요!', sub: duo ? '팔을 내리고 기다려요' : course ? '이제 동작을 배워요' : '이제 도시를 지키러 가요', color: 'good', ...base };
    if (astray(p)) return { icon: 'stand', title: `${s.offset > 0 ? '왼쪽' : '오른쪽'}으로 조금 옮겨요`, sub: duo ? '내 칸 가운데에 서면 잘 보여요' : '화면 가운데에 서면 잘 보여요', color: 'rest', ...base };
    if (f.step === 'lift') return { icon: 'support', title: f.progress > 0.05 ? '좋아요, 그대로!' : '두 팔을 번쩍 들어요', sub: '팔 길이를 재고 있어요', color: f.progress > 0.05 ? 'good' : 'bridge', ...base };
    if (f.place === 'near') return { icon: 'stand', title: '조금 뒤로 가 주세요', sub: '허리와 든 손이 모두 보이면 좋아요', color: 'rest', ...base };
    if (f.place === 'far') return { icon: 'stand', title: '조금 앞으로 와 주세요', sub: '가까이 오면 더 잘 알아봐요', color: 'rest', ...base };
    return { icon: 'stand', title: '팔을 내리고 편하게 서요', sub: f.still ? '몸의 크기를 재고 있어요' : '잠깐만 가만히 있어요', color: 'rest', ...base };
  });
  cards(list);
  // 카드 글이 잠깐 멈춰 있을 때 읽습니다. 둘이 서로 다른 안내를 받으면 누구에게 하는 말인지 붙입니다.
  const todo = list.filter((c) => c.color !== 'good'), text = !todo.length ? '' : duo && !(list.length === todo.length && todo.every((c) => c.title === todo[0].title)) ? `${WHO[todo[0].who ?? 0]}, ${todo[0].title}` : todo[0].title;
  tellFor = text === told ? tellFor + dt : 0; told = text; const still = () => mode === 'ready' && told === text; if (text && tellFor > 0.35) voice.say(text, 'soon', still, 7000);
  if (players.every((p) => p.fit.step === 'done')) start();
}

const BONES = [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16]];
const doing = (s: GestureTracker) => (!s.visible ? '몸이 보이지 않아요' : s.support ? '두 팔 받치기' : s.cup !== null ? '두 손 모으기' : s.block ? '두 손 막기' : s.aim ? `${s.aim.side === 'R' ? '오른팔' : '왼팔'} 가리키기` : '나를 보고 있어요');
const busy = (s: GestureTracker) => s.visible && (s.support || s.block || s.cup !== null || !!s.aim);
function drawMirror() {
  const fig = $('#mirror'); if (fig.hidden) return;
  const c = fig.firstElementChild as HTMLCanvasElement, v = cam.video; if (!v.videoWidth) return;
  const w = 640, h = Math.round((w * v.videoHeight) / v.videoWidth), k = w / v.videoWidth; if (c.height !== h) c.height = h;
  const g = c.getContext('2d')!; g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(v, 0, 0, w, h); g.restore(); g.lineCap = 'round';
  if (duo) { g.strokeStyle = '#ffcb3d'; g.lineWidth = 4; g.setLineDash([14, 12]); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.setLineDash([]); }
  players.forEach((p, n) => {
    const lm = p.eye.landmarks, s = p.track, r = p.eye.region; if (!lm || !s.visible) return;
    const P = (i: number) => [w - (r.x + lm[i].x * r.w) * k, lm[i].y * h] as const, line = (bones: number[][], col: string, lw: number) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (const [a, b] of bones) { g.moveTo(...P(a)); g.lineTo(...P(b)); } g.stroke(); };
    line(BONES, '#2b3a67', 13); line(BONES, n ? '#ffb3d0' : '#9be8ff', 6);
    line(s.support || s.block || s.cup !== null ? BONES.slice(4) : s.aim ? (s.aim.side === 'R' ? BONES.slice(6) : BONES.slice(4, 6)) : [], '#ffcb3d', 9);
    for (const i of [15, 16]) { const [x, y] = P(i); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, duo ? 8 : 10, 0, 7); g.fill(); }
  });
  fig.className = `${duo ? 'two ' : ''}${players.every((p) => busy(p.track)) ? 'on' : ''}`;
  setHtml(fig.lastElementChild as HTMLElement, players.map((p) => `<span class="${duo && busy(p.track) ? 'on' : ''}">${doing(p.track)}</span>`).join(''));
}

/** 몸으로 노는 동안 컴퓨터 화면이 꺼지지 않게 합니다. */
const awake = new Awake();
startOffline(() => mode !== 'title'); // 인터넷 없이 하기와 새 버전 알림
let last = performance.now(), clock = 0, speed = 1;
function frame(now: number) {
  requestAnimationFrame(frame); const real = (now - last) / 1000;
  const dt = Math.min(0.05, real) * speed; last = now; clock += dt;
  const on = mode !== 'boot' && mode !== 'title' && mode !== 'setup';
  // 둘이 할 때는 한 프레임에 한 사람씩 번갈아 분석해 화면이 끊기지 않게 합니다.
  if (on) for (let k = 0; k < players.length; k++) { const p = players[(turn + k) % players.length]; if (!p.eye.detect(now)) continue; p.track.update(p.eye.landmarks, p.eye.world, p.eye.aspect, now); if (mode === 'ready') measure(p, now); turn = (turn + k + 1) % players.length; break; }
  const cut = on && cam.ended, ice = on && !cut && cam.stuck; if (cut || ice) { if (ice) cam.stop(); go('setup'); cards([]); panel(cut ? '카메라 연결이 끊어졌어요' : '카메라 화면이 멈췄어요', '웹캠을 확인하고 다시 시도해 주세요.'); }
  awake.set(on && !cut && !ice && !stopped);
  if (stopped) { held = players.every((p) => p.track.support) ? held + dt : Math.min(0, held + dt); if (held > 1.2) resume(); }
  else if (canStop()) { // 화면에서 벗어나면 시간을 멈추고 기다립니다.
    const gone = players.findIndex((p) => !p.track.visible); lostFor = gone < 0 ? 0 : lostFor + dt; paused = lostFor > 0.7;
    if (paused) { audio.quiet(); if (told !== 'pause') { told = 'pause'; voice.say(duo ? `${WHO[gone]}, 화면 안으로 돌아와요.` : '화면 안으로 돌아와요.', 'now'); } cards([{ icon: 'stand', title: '잠깐 멈췄어요', sub: duo ? `${WHO[gone]}이 화면 안으로 돌아오면 이어서 해요` : '화면 안으로 돌아오면 이어서 해요', color: 'rest', bar: 0 }]); }
  }
  if (!paused) {
    if (told === 'pause') told = '';
    if (mode === 'play') playFrame(dt); else if (mode === 'rest') restFrame(dt); else if (mode === 'ready') readyFrame(dt);
    else if (mode === 'result') { held = players.every((p) => p.track.support) ? held + dt : Math.min(0, held + dt); if (held > 1.2) { if (course) launch(); else replay(hasNext()); } }
  }
  drawWorld(dt, on); drawMirror();
  if (mode === 'play' && !paused && quality.tick(real)) { world.setLook(quality.level); disk.setItem('giant-look', String(quality.level)); }
}
/** 화면이 끊기면 그림 품질을 낮추고, 다음에도 그 품질로 시작합니다. */
const quality = new Quality(Number(disk.getItem('giant-look') || 0));
function drawWorld(dt: number, on: boolean) {
  const t = clock, step = paused ? 0 : dt, play = mode === 'play', bridge = live.find((i): i is BridgeIncident => i instanceof BridgeIncident) ?? null, rock = live.find((i): i is RockIncident => i instanceof RockIncident) ?? null;
  const carry = live.filter((i): i is CarryIncident => i instanceof CarryIncident), fires = active(FireIncident), held = !!bridge && !bridge.outcome && holder >= 0 && play && !paused;
  // 바위와 시민 구조 때는 다리 가운데를 들어 올려 거인의 손이 잘 보이게 합니다.
  world.bridge(bridge, held, !bridge && mode !== 'title' && mode !== 'result' && (!!rock || carry.length > 0), step, t);
  world.clearFires(); for (const f of fires) world.burn(f.site, f.heat, play && ons[live.indexOf(f)], step, t);
  const rocking = rock && !rock.outcome ? rock : null, face = mode === 'title' || mode === 'result';
  world.rocks(rock, play && players.some((p) => p.track.block), step, t, (e) => (e === 'fall' ? audio.sfx.whistle() : audio.sfx.splash()));
  world.giants.forEach((g, n) => {
    const p = players[n], s = p?.track, see = on && !!s?.visible, act = play && see && !paused, mine = carry.find((c) => !duo || c.plan.owner === n);
    const cup = act && mine && !mine.outcome && s.cup !== null ? world.cupAt(mine.phase === 'ride' ? mine.at : s.cup, g) : null;
    const block = act && !cup && rocking && s.block ? world.guard(rocking.sideOf(rocking.next)) : null;
    g.update({ dt, time: t + n * 1.3, world: see ? p.eye.world : null, offset: see && !face ? s.offset : 0, wave: face && !(mode === 'result' && see && busy(s)),
      grip: held && s?.support ? { y: world.gripY, z: DECK.z + 0.66 } : null, aim: act && s.aim ? { side: s.aim.side, to: p.hit ? p.water : null } : null, block, cup,
      look: act && mine && !mine.outcome ? null : fires.length ? world.sitePos((fires.find((f) => f.plan.owner === n) ?? fires[0]).site) : rocking ? world.guard(rocking.sideOf(rocking.next)) : null });
    if (act && s.aim && p.water) world.fx.water(g.tip(s.aim.side), p.water, p.hit, dt);
  });
  world.carry(step, t, (i) => audio.sfx.hop(i));
  world.update(dt, t, fires.map((f) => f.site)); world.render();
}

document.addEventListener('click', async (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'), act = el?.dataset.act; if (!el || !act) return; audio.unlock();
  if (act === 'solo' || act === 'duo') { duo = act === 'duo'; disk.setItem('duo', duo ? '1' : '0'); title(); }
  else if (act === 'stage') { choose(Number(el.dataset.i), null); if (!learned()) learn(); void begin(); } else if (act === 'learn') { choose(0, null); learn(); void begin(); }
  else if (act === 'launch') launch(); else if (act === 'relearn') { learn(); replay(false); }
  else if (act === 'skip') { setLearned(); if (mode === 'play' || mode === 'rest') launch(); else { choose(stage, null); tools(); } }
  else if (act === 'drill') { choose(0, el.dataset.k as Kind); void begin(); }
  else if (act === 'pause') hold(); else if (act === 'resume') resume();
  else if (act === 'people') persons(); else if (act === 'ask') persons(people.now); else if (act === 'forget') { remove(people, people.now); savePeople(); persons(); }
  else if (act === 'name') { people.now = el.dataset.name!; savePeople(); persons(); $('#screen [aria-pressed=true]').focus(); }
  else if (act === 'retry') void begin(); else if (act === 'again') replay(false); else if (act === 'next') replay(true);
  else if (act === 'title') { audio.stopMusic(); duo = disk.getItem('duo') === '1'; title(); } else if (act === 'mute') { audio.setMuted(!audio.muted); voiceSync(); tools(); }
  else if (act === 'voice') { voiceOn = !voiceOn; disk.setItem('voice', voiceOn ? '1' : '0'); voiceSync(); tools(); if (voiceOn) { if (available()) voice.say('이제 말로 알려 줄게요.', 'now'); else toast('이 컴퓨터에는 한국어 목소리가 없어요'); } }
  else if (act === 'camera') { const d = await cam.devices(); if (d.length < 2) { toast('연결된 카메라가 하나뿐이에요'); return; } const n = d[(d.findIndex((x) => x.deviceId === cam.current) + 1) % d.length]; disk.setItem('camera', n.deviceId); try { await cam.open(n.deviceId); toast(n.label.replace(/\s*\(.*\)$/, '') || '카메라를 바꿨어요'); } catch { void begin(); } }
});
addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.repeat) return; if (stopped) resume(); else hold(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { hold(); voice.hush(); audio.quiet(); audio.stopMusic(); } else if (!stopped && ['ready', 'play', 'rest', 'result'].includes(mode)) audio.startMusic(); });

async function boot() {
  panel('도시를 꺼내고 있어요', '', false);
  try {
    const r = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('#gl'), antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.toneMapping = THREE.NeutralToneMapping;
    await kit.load(); world = new World(r, kit);
  } catch (e) { console.error(e); panel('게임을 불러오지 못했어요', '화면을 새로 고쳐 주세요. 계속 안 되면 다른 브라우저로 열어 주세요.', false); return; }
  const fit = () => world.resize(innerWidth, innerHeight); addEventListener('resize', fit); world.setLook(quality.level); fit(); world.cut('title'); title(); requestAnimationFrame(frame);
}
if (import.meta.env.DEV) Object.assign(window, { __game: {
  get quality() { return quality; }, get s() { return { stopped, mode, duo, stage, index, health, citizens, paused, t: cam.video.currentTime, live: live.map((i, n) => ({ kind: i.kind, on: ons[n], out: i.outcome, p: i.progress, plan: i.plan, phase: (i as CarryIncident).phase, fall: i instanceof RockIncident ? i.fall(i.next) : undefined })), who: players.map((p) => ({ vis: p.track.visible, sup: p.track.support, aim: p.track.aim?.side ?? null, block: p.track.block, cup: p.track.cup, arms: p.track.arms, body: p.track.body, fit: [p.fit.step, p.fit.progress, p.fit.place], cost: p.eye.cost })) }; },
  set speed(v: number) { speed = v; }, cam, players: everyone, get world() { return world; }, voice, spawn: (w: Wave) => { waves = [w]; index = 0; health = 100; citizens = banked = 0; screen(''); spawn(); } } });
void boot();
