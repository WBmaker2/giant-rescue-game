/** 사고 진행, 단계 구성, 점수 규칙. 3D 화면과 무관한 순수 로직입니다. */
export type Kind = 'bridge' | 'fire' | 'rock' | 'carry';
/** side: 바위가 떨어지거나 시민이 갇힌 쪽. -1 = 왼쪽, 1 = 오른쪽. owner: 둘이 할 때 맡으면 좋은 거인(0 왼쪽, 1 오른쪽) */
export interface Step { kind: Kind; cars?: number; site?: number; rocks?: number; side?: -1 | 1; owner?: 0 | 1 }
/** 한꺼번에 일어나는 사고들 */
export type Wave = Step[];
export type Outcome = 'saved' | 'lost' | null;

export const R = {
  /** 다리 위를 달리는 속도와 차 간격 */ carSpeed: 2.3, carGap: 1.5, bridgeHalf: 3.3,
  /** 한 사고의 제한 시간(초) */ limit: 24, /** 이 시간까지는 도시 체력이 줄지 않습니다 */ grace: 7, /** 초당 줄어드는 체력 */ drain: 1.6, /** 실패하면 더 줄어드는 체력 */ fail: 8,
  /** 불을 끄는 데 걸리는 시간(초)과 다시 번지는 속도 */ douse: 3.4, regrow: 0.05,
  /** 바위: 첫 바위까지 시간, 바위 사이 시간, 떨어지는 시간, 늦게 내밀어도 봐주는 시간, 맞으면 줄어드는 체력 */ rockFirst: 4.2, rockGap: 3, rockFall: 2.6, rockLate: 0.25, rockHit: 10,
  /** 시민: 태우는 시간, 내려 주는 시간, 손 위치 기준, 시민이 따라오는 최고 속도(1초에), 손을 놓쳐도 봐주는 시간 */ board: 0.9, leave: 0.5, edge: 0.6, glide: 0.85, drop: 0.8,
  /** 튜토리얼: 아무것도 안 할 때와 아무리 해도 안 될 때 다음으로 넘어가는 시간, 바위가 부딪히기 전에 멈춰 기다리는 때 */ patience: 25, longest: 60, rockWait: 0.5,
  rest: 6, perCar: 2, perFire: 4, perRock: 3, perCarry: 6,
};

export abstract class Incident {
  time = 0; outcome: Outcome = null; saved = 0;
  /** 겹친 사고는 혼자서 차례로 해결할 수 있게 시간을 더 줍니다. */ extra = 0;
  /** 튜토리얼: 체력이 줄지 않고, 할 때까지 기다려 줍니다. */ calm = false; /** 동작을 기다리느라 멈춘 중 */ waiting = false; private idle = 0; private spent = 0;
  /** 0~1 */ abstract progress: number;
  constructor(readonly plan: Step) {}
  get kind() { return this.plan.kind; }
  /** on: 맞는 동작을 하는 중. 줄어든 도시 체력을 돌려줍니다. */
  step(dt: number, on: boolean): number {
    if (this.outcome) return 0;
    if (this.calm) return this.learn(dt, on);
    this.time += dt; const hurt = this.act(dt, on);
    if (this.progress >= 1) { this.outcome = this.saved > 0 ? 'saved' : 'lost'; return hurt; }
    if (this.time >= R.limit + this.extra) { this.outcome = 'lost'; return R.fail; }
    return hurt + (this.drains && this.time > R.grace + this.extra && !on ? R.drain * dt : 0);
  }
  private learn(dt: number, on: boolean): number {
    this.spent += dt; this.idle = on ? 0 : this.idle + dt; this.waiting = this.holds(on);
    if (!this.waiting) { this.time += dt; this.act(dt, on); }
    if (this.progress >= 1) this.outcome = 'saved'; else if (this.idle >= R.patience || this.spent >= R.longest) this.outcome = 'lost';
    return 0;
  }
  /** 튜토리얼에서 시간을 멈추고 기다릴 때인지 */
  protected holds(_on: boolean) { return false; }
  protected drains = true;
  protected abstract act(dt: number, on: boolean): number;
}
export class BridgeIncident extends Incident {
  /** 첫 차가 움직인 거리 */ run = 0; readonly cars = this.plan.cars ?? 3;
  get total() { return R.bridgeHalf * 2 + (this.cars - 1) * R.carGap + 0.8; }
  get progress() { return Math.min(1, this.run / this.total); }
  /** i 번째 차의 x 좌표 */
  carX(i: number) { return -R.bridgeHalf - 0.5 - i * R.carGap + this.run; }
  protected act(dt: number, on: boolean) {
    if (on) this.run += R.carSpeed * dt;
    this.saved = Array.from({ length: this.cars }, (_, i) => this.carX(i) > R.bridgeHalf - 0.3).filter(Boolean).length * R.perCar; return 0;
  }
}
export class FireIncident extends Incident {
  /** 남은 불 1 → 0 */ heat = 1; readonly site = this.plan.site ?? 0;
  get progress() { return 1 - this.heat; }
  protected act(dt: number, on: boolean) {
    this.heat = Math.min(1, Math.max(0, this.heat + (on ? -dt / R.douse : dt * R.regrow)));
    if (this.heat < 1e-6) { this.heat = 0; this.saved = R.perFire; } return 0;
  }
}
export class RockIncident extends Incident {
  readonly rocks = this.plan.rocks ?? 2; readonly side = this.plan.side ?? 1;
  /** 바위마다 결과 */ result: (null | 'blocked' | 'hit')[] = Array(this.rocks).fill(null);
  protected drains = false; private lastOn = -9;
  /** 바위마다 번갈아 가며 반대쪽에서도 옵니다. */
  sideOf(i: number) { return i % 2 ? -this.side : this.side; }
  landAt(i: number) { return R.rockFirst + i * R.rockGap; }
  /** i 번째 바위가 떨어진 정도 0~1 (아직이면 음수) */
  fall(i: number) { return (this.time - this.landAt(i) + R.rockFall) / R.rockFall; }
  get next() { return this.result.indexOf(null); }
  get progress() { return this.result.filter(Boolean).length / this.rocks; }
  protected holds(on: boolean) { const i = this.next; return !on && i >= 0 && this.time >= this.landAt(i) - R.rockWait; }
  protected act(_dt: number, on: boolean) {
    if (on) this.lastOn = this.time; const i = this.next; if (i < 0 || this.time < this.landAt(i)) return 0;
    if (this.time - this.lastOn <= R.rockLate) { this.result[i] = 'blocked'; this.saved += R.perRock; return 0; }
    if (this.time < this.landAt(i) + R.rockLate) return 0; // 조금 늦어도 막은 것으로
    this.result[i] = 'hit'; return R.rockHit;
  }
}
export class CarryIncident extends Incident {
  readonly side = this.plan.side ?? -1;
  /** wait: 섬에서 기다림, ride: 손 위에 탐, safe: 내림 */ phase: 'wait' | 'ride' | 'safe' = 'wait';
  /** 모은 손의 위치(-1~1). 매번 step 전에 넣습니다. */ hand: number | null = null;
  /** 시민이 탄 자리. 손보다 천천히 따라옵니다. */ at = this.side as number; hold = 0; /** 너무 빨리 움직이는 중 */ rushing = false; private off = 0;
  get progress() {
    if (this.phase === 'safe') return 1; if (this.phase === 'wait') return 0.3 * (this.hold / R.board);
    return 0.3 + 0.55 * Math.min(1, Math.max(0, (this.side - this.at) * this.side / (1 + R.edge))) + 0.149 * (this.hold / R.leave);
  }
  protected act(dt: number) {
    const h = this.hand; this.rushing = false;
    if (this.phase === 'wait') {
      this.hold = h !== null && h * this.side > R.edge * 0.8 ? this.hold + dt : Math.max(0, this.hold - dt * 2);
      if (this.hold >= R.board) { this.phase = 'ride'; this.hold = 0; this.at = this.side; this.off = 0; } return 0;
    }
    if (h === null) { this.off += dt; this.hold = 0; if (this.off > R.drop) { this.phase = 'wait'; } return 0; } // 손을 벌리면 시민이 섬으로 돌아갑니다.
    this.off = 0; const d = h - this.at; this.rushing = Math.abs(d) > 0.75;
    this.at += Math.sign(d) * Math.min(Math.abs(d), R.glide * dt);
    this.hold = -this.at * this.side > R.edge ? this.hold + dt : 0;
    if (this.hold >= R.leave) { this.phase = 'safe'; this.saved = R.perCarry; } return 0;
  }
}
export function make(s: Step, together = 1): Incident {
  const i = s.kind === 'bridge' ? new BridgeIncident(s) : s.kind === 'fire' ? new FireIncident(s) : s.kind === 'rock' ? new RockIncident(s) : new CarryIncident(s);
  i.extra = (together - 1) * 8; return i;
}

// ---------- 단계 ----------
const B = (cars: number, owner?: 0 | 1): Step => ({ kind: 'bridge', cars, owner }), F = (site: number, owner?: 0 | 1): Step => ({ kind: 'fire', site, owner });
const K = (rocks: number, side: -1 | 1, owner?: 0 | 1): Step => ({ kind: 'rock', rocks, side, owner }), C = (side: -1 | 1, owner?: 0 | 1): Step => ({ kind: 'carry', side, owner });
export const STAGE_NAMES = ['첫 출동', '바위 산의 아침', '강가의 시민들', '바쁜 도시', '도시 대소동'];
/** 불 자리: 0 왼쪽 앞, 1 오른쪽 앞, 2 오른쪽 뒤, 3 왼쪽 뒤 */
export const SOLO: Wave[][] = [
  [[B(3)], [F(0)], [F(1)], [B(4)]],
  [[K(2, 1)], [F(2)], [B(4)], [K(3, -1)]],
  [[C(-1)], [F(3)], [K(2, 1)], [C(1)], [B(4)]],
  [[F(0)], [B(3), F(1)], [C(-1)], [K(2, -1), F(2)], [B(4)]],
  [[F(1), F(3)], [K(2, 1), F(0)], [C(1), F(2)], [B(4), K(2, -1)], [B(3), F(3)]],
];
/** 둘이 협동: 늘 두 가지가 함께 일어나고, 맡는 역할을 번갈아 바꿉니다. */
export const DUO: Wave[][] = [
  [[B(4, 0), F(1, 1)], [F(0, 0), B(4, 1)], [F(3, 0), F(2, 1)]],
  [[F(0, 0), K(2, 1, 1)], [K(3, -1, 0), F(2, 1)], [B(5, 0), K(2, 1, 1)], [F(3, 0), B(4, 1)]],
  [[C(1, 0), F(1, 1)], [F(0, 0), C(-1, 1)], [K(3, -1, 0), C(-1, 1)], [B(5, 0), F(2, 1)]],
  [[B(5, 0), F(1, 1), F(2, 1)], [C(1, 0), K(3, 1, 1)], [F(0, 0), F(3, 0), B(5, 1)], [K(3, -1, 0), C(-1, 1)]],
  [[B(5, 0), K(3, 1, 1), F(2, 1)], [C(1, 0), C(-1, 1)], [F(0, 0), K(3, 1, 0), B(5, 1)], [C(1, 0), F(1, 1), F(2, 1)], [F(0, 0), F(3, 0), B(5, 1), F(2, 1)]],
];
/** 둘이 연습할 때 owner 가 없는 사고는 두 사람이 함께 해야 풀리고, 불과 시민은 한 명씩 맡습니다. 그래서 둘 다 모든 동작을 해 봅니다. */
export const practice = (kind: Kind, two = false): Wave[] => ({
  bridge: [[B(3)], [B(4)], [B(5)]], rock: [[K(3, 1)], [K(3, -1)]],
  fire: two ? [[F(0, 0), F(1, 1)], [F(3, 0), F(2, 1)], [F(0, 0), F(1, 1)]] : [[F(0)], [F(1)], [F(2)], [F(3)]],
  carry: two ? [[C(1, 0), C(-1, 1)], [C(1, 0), C(-1, 1)]] : [[C(-1)], [C(1)], [C(-1)]],
})[kind];

const worth = (s: Step) => (s.kind === 'bridge' ? s.cars! * R.perCar : s.kind === 'fire' ? R.perFire : s.kind === 'rock' ? s.rocks! * R.perRock : R.perCarry);
export const citizensOf = (waves: Wave[]) => waves.flat().reduce((n, s) => n + worth(s), 0);
export const score = (citizens: number, health: number) => citizens * 100 + Math.round(health) * 10;
/** 별: 구한 비율과 남은 체력 중 낮은 쪽으로 */
export function stars(citizens: number, all: number, health: number) { const v = Math.min(all ? citizens / all : 0, health / 100); return v >= 0.85 ? 3 : v >= 0.6 ? 2 : v > 0.25 ? 1 : 0; }
