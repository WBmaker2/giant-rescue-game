/** 한국어 음성 안내. 컴퓨터에 들어 있는 목소리로만 읽어서, 글도 밖으로 나가지 않습니다. */
import type { Kind } from './rules';

/** 소리 내는 부분. 시험할 때는 가짜로 바꿔 끼웁니다. */
export interface Mouth { speak(text: string, done: () => void): void; stop(): void }
/** now: 하던 말을 끊고 바로, soon: 하던 말이 끝나면, idle: 조용할 때만 */
export type When = 'now' | 'soon' | 'idle';
interface Line { text: string; /** 말할 차례가 왔을 때도 필요한 말인지 */ need: () => boolean }

/** 말이 겹치거나 밀리지 않게 차례를 정합니다. */
export class Speaker {
  on = true;
  private queue: Line[] = []; private talking = false; private turn = 0; private said = new Map<string, number>();
  constructor(private mouth: Mouth, private busy: (talking: boolean) => void = () => {}, private clock = () => performance.now()) {}
  /** again: 같은 말을 다시 하기까지 기다리는 시간(ms) */
  say(text: string, when: When = 'soon', need: () => boolean = () => true, again = 0) {
    if (!this.on || !text || this.clock() - (this.said.get(text) ?? -1e9) < again) return;
    if (when === 'idle' && (this.talking || this.queue.length)) return;
    if (when === 'now') this.hush();
    if (this.queue.some((l) => l.text === text)) return;
    this.queue.push({ text, need }); if (!this.talking) this.next();
  }
  /** 하던 말과 기다리던 말을 모두 멈춥니다. */
  hush() { this.queue = []; this.turn++; if (this.talking) { this.talking = false; this.mouth.stop(); this.busy(false); } }
  get quiet() { return !this.talking && !this.queue.length; }
  private next() {
    let l = this.queue.shift(); while (l && !l.need()) l = this.queue.shift();
    if (!l) { if (this.talking) { this.talking = false; this.busy(false); } return; }
    if (!this.talking) { this.talking = true; this.busy(true); }
    this.said.set(l.text, this.clock()); const me = ++this.turn;
    this.mouth.speak(l.text, () => { if (me === this.turn) this.next(); });
  }
}

/** 사고가 났을 때 하는 말. side 는 화면에서의 방향(-1 왼쪽, 1 오른쪽), who 는 둘이 할 때 맡은 거인 */
export function order(kind: Kind, side: number, who?: string): string {
  const dir = side < 0 ? '왼쪽' : '오른쪽';
  // 둘이 할 때는 두 사람 몫을 이어서 말하므로 짧게 합니다.
  if (who) return `${who}, ${{ bridge: '두 팔로 다리를 받쳐요!', fire: `한 팔로 ${dir} 불을 꺼요!`, rock: '두 손으로 바위를 막아요!', carry: '두 손을 모아 시민을 태워요!' }[kind]}`;
  const text = { bridge: '두 팔을 들어 다리를 받쳐요!', fire: `한 팔로 ${dir} 불을 가리켜요!`, rock: '두 손을 앞으로 뻗어 바위를 막아요!', carry: `두 손을 모아 ${dir} 시민을 태워요!` }[kind];
  return text;
}

// ---------- 브라우저의 목소리 ----------
const synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
/** 한국어이면서 이 컴퓨터 안에서 읽는 목소리만. 안내에 어울리는 차분한 목소리를 먼저 고릅니다. */
export function pickVoice<V extends { name: string; lang: string; localService: boolean }>(all: V[]): V | null {
  const ko = all.filter((v) => /^ko/i.test(v.lang) && v.localService), nice = ['유나', 'yuna', 'heami', 'sunhi', 'sandy'];
  const rank = (v: V) => { const i = nice.findIndex((n) => v.name.toLowerCase().includes(n)); return i < 0 ? 9 : i; };
  return [...ko].sort((a, b) => rank(a) - rank(b))[0] ?? null;
}
let voice: SpeechSynthesisVoice | null = null;
const refresh = () => { voice = pickVoice(synth?.getVoices() ?? []); };
if (synth) { refresh(); synth.addEventListener?.('voiceschanged', refresh); }
/** 한국어 목소리가 있는지 */
export const available = () => !!voice;
/** 목소리는 있는데 소리를 내지 못했을 때 한 번 알려 줍니다. (탭을 음소거했거나 브라우저가 막은 경우) */
let failed: () => void = () => {}, spoke = false;
export const onFail = (f: () => void) => { failed = f; };

let current: SpeechSynthesisUtterance | null = null, wait = 0, guard = 0;
export const browserMouth: Mouth = {
  speak(text, done) {
    clearTimeout(wait); clearTimeout(guard); if (!synth || !voice) { wait = window.setTimeout(done, 0); return; }
    const u = (current = new SpeechSynthesisUtterance(text)); u.voice = voice; u.lang = 'ko-KR'; u.rate = 1.12; u.pitch = 1.08; u.volume = 1;
    let over = false; const end = () => { if (over) return; over = true; clearTimeout(guard); if (current === u) current = null; done(); };
    let began = false; u.onstart = () => { began = spoke = true; }; u.onerror = end;
    u.onend = () => { if (!began && !over && !spoke) { failed(); failed = () => {}; } end(); };
    // 방금 멈춘 직후에 바로 말하면 말이 사라지는 브라우저가 있어 잠깐 띄우고, 끝났다는 신호가 안 오면 스스로 넘어갑니다.
    wait = window.setTimeout(() => { synth.speak(u); guard = window.setTimeout(end, 2500 + text.length * 220); }, 50);
  },
  stop() { clearTimeout(wait); clearTimeout(guard); current = null; synth?.cancel(); },
};
