/** 튜토리얼: 네 동작을 하나씩, 시간 제한 없이 배웁니다. 화면과 무관한 순수 로직입니다. */
import type { Icon } from './icons';
import type { Kind, Wave } from './rules';

export interface Lesson { kind: Kind; name: string; /** 시범 그림. 차례로 번갈아 보여 줍니다 */ frames: Icon[]; how: string; tip: string; say: string }
export const LESSONS: Lesson[] = [
  { kind: 'bridge', name: '다리 받치기', frames: ['stand', 'support'], how: '두 손을 머리 위로 번쩍 들어요', tip: '자동차가 다 건널 때까지 들고 있어요', say: '첫 번째, 다리 받치기. 두 손을 머리 위로 번쩍 들고 버텨요.' },
  { kind: 'fire', name: '불 끄기', frames: ['stand', 'aimL', 'stand', 'aimR'], how: '불이 난 쪽으로 한 팔만 쭉 뻗어요', tip: '손끝에서 물이 나가요. 다른 팔은 내려요', say: '두 번째, 불 끄기. 불이 난 쪽으로 한 팔만 쭉 뻗어요.' },
  { kind: 'rock', name: '바위 막기', frames: ['stand', 'block'], how: '두 손을 앞으로 쭉 내밀어요', tip: '빨간 고리가 작아질 때 내밀면 막을 수 있어요', say: '세 번째, 바위 막기. 빨간 고리가 작아지면 두 손을 앞으로 쭉 내밀어요.' },
  { kind: 'carry', name: '시민 옮기기', frames: ['stand', 'cupL', 'cupR'], how: '두 손을 배 앞에 모아 시민을 태워요', tip: '손을 모은 채 초록 자리로 천천히 옮겨요', say: '네 번째, 시민 옮기기. 두 손을 배 앞에 모아 시민을 태우고, 천천히 옮겨요.' },
];
/** 둘이 할 때 owner 가 없는 사고는 두 사람이 함께 해야 풀립니다. 그래서 누구나 네 동작을 모두 해 봅니다. */
export const lessonWaves = (duo: boolean): Wave[] => duo
  ? [[{ kind: 'bridge', cars: 2 }], [{ kind: 'fire', site: 0, owner: 0 }, { kind: 'fire', site: 1, owner: 1 }], [{ kind: 'rock', rocks: 2, side: 1 }], [{ kind: 'carry', side: 1, owner: 0 }, { kind: 'carry', side: -1, owner: 1 }]]
  : [[{ kind: 'bridge', cars: 2 }], [{ kind: 'fire', site: 0 }], [{ kind: 'fire', site: 1 }], [{ kind: 'rock', rocks: 2, side: 1 }], [{ kind: 'carry', side: -1 }]];

/** 말과 그림이 나오는 시간, 칭찬하는 시간, 같은 동작을 한 번 더 할 때 쉬는 시간(초) */
export const L = { show: 5, praise: 1.6, again: 3.2 };

/** 어느 동작을 배우는 중이고, 무엇을 해냈는지 */
export class Course {
  private missed = new Set<Kind>(); private passed = new Set<Kind>();
  constructor(readonly waves: Wave[]) {}
  kindAt(i: number): Kind | null { return this.waves[i]?.[0].kind ?? null; }
  /** i 번째에서 새 동작이 시작되면 시범을 보여 줍니다. */
  isNew(i: number) { return this.kindAt(i) !== null && this.kindAt(i) !== this.kindAt(i - 1); }
  mark(kind: Kind, ok: boolean) { (ok ? this.passed : this.missed).add(kind); }
  ok(kind: Kind) { return this.passed.has(kind) && !this.missed.has(kind); }
  get all() { return LESSONS.every((l) => this.ok(l.kind)); }
}
