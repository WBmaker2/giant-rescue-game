/** 웹캠 관절 좌표 → 거인의 동작(다리 받치기, 물 쏘기, 바위 막기, 시민 옮기기). 화면과 무관한 순수 로직입니다. */
export interface Pt { x: number; y: number; z: number; visibility?: number }
export type Side = 'R' | 'L';

/** 카메라 영상 속 한 사람의 위치. home 은 자기 칸의 가운데 */
export interface Spot { x: number; torso: number; home: number }
/** 둘이 할 때: 방금 찾은 몸이 사실은 옆 사람인지 */
export function sameBody(now: Spot, last: Spot | null, other: Spot): boolean {
  if (Math.abs(now.x - other.x) > now.torso * 0.5) return false;
  if (!last || Math.abs(now.x - last.x) > now.torso * 0.5) return true;
  return Math.abs(now.x - now.home) > Math.abs(other.x - other.home);
}

/** 기준값. 길이는 모두 몸통 길이(어깨~엉덩이)에 대한 비율이라 키나 거리와 상관없습니다. */
export const G = {
  /** 받치기: 손목이 어깨보다 이만큼 위 (들 때 / 유지할 때) */ up: 0.5, upKeep: 0.32,
  /** 손이 화면 위로 나갔을 때는 팔꿈치 높이로 봅니다 */ elbowUp: 0.1,
  /** 가리키기: 팔이 펴진 정도 (뻗을 때 / 유지할 때) */ straight: 0.84, straightKeep: 0.74,
  /** 팔이 아래로 처진 각도 한계 */ droop: -38, droopKeep: -48,
  /** 화면 쪽으로 내민 손(m) */ forward: 0.24,
  /** 인식을 켜고 끌 때 기다리는 시간(ms). 순간적인 떨림과 관절 놓침을 걸러 냅니다. */ onMs: 120, offMs: 380, lostMs: 500,
  /** 어깨~손목 길이 / 몸통 길이 */ arm: 1.1,
  /** 바위 막기: 두 손을 앞으로 내민 거리(팔 길이 비율)와 손 높이 범위 */ push: 0.5, pushKeep: 0.36, pushLow: -0.42, pushHigh: 0.62,
  /** 손 모으기: 두 손목 사이 거리 */ cup: 0.5, cupKeep: 0.8, cupLow: -0.85, cupHigh: 0.5,
  /** 모은 손을 좌우로 이만큼 옮기면 끝까지 간 것 */ cupReach: 0.55,
};
const I = { shL: 11, shR: 12, elL: 13, elR: 14, wrL: 15, wrR: 16, hipL: 23, hipR: 24 };
const vis = (p: Pt, min = 0.5) => (p.visibility ?? 1) > min;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const DEG = 180 / Math.PI;

export interface Arm {
  /** 어깨에서 손목 방향. 거울 기준: x + 는 본인 오른쪽(= 화면 오른쪽), y + 는 위 */ x: number; y: number;
  /** 정면에서 보이는 팔 길이(0~1). 화면 쪽으로 내밀면 짧아 보입니다. */ flat: number;
  /** 팔이 펴진 정도(0~1) */ straight: number;
  /** 손목 높이(몸통 비율, 어깨 = 0) */ rise: number; elbow: number;
  forward: boolean; wristSeen: boolean;
  /** 앞으로 내민 정도(팔 길이 비율) */ push: number;
}
export interface Aim { side: Side; x: number; y: number; flat: number }
export type Hint = 'bothUp' | 'higher' | 'oneArm' | 'straighten' | 'pushBoth' | 'joinHands' | null;

export function readTorso(lm: Pt[], aspect: number) {
  const X = (i: number) => lm[i].x * aspect, width = Math.abs(X(I.shL) - X(I.shR));
  const hips = vis(lm[I.hipL]) && vis(lm[I.hipR]) && (lm[I.hipL].y + lm[I.hipR].y) / 2 < 1.02;
  const len = hips ? Math.hypot((X(I.shL) + X(I.shR) - X(I.hipL) - X(I.hipR)) / 2, (lm[I.shL].y + lm[I.shR].y - lm[I.hipL].y - lm[I.hipR].y) / 2) : 0;
  return Math.max(0.05, len, width * 1.2); // 숙이거나 몸을 틀어도 지나치게 작아지지 않게
}

export function readArm(lm: Pt[], world: Pt[] | null, aspect: number, side: Side, torso = readTorso(lm, aspect)): Arm {
  const [s, e, w] = side === 'R' ? [I.shR, I.elR, I.wrR] : [I.shL, I.elL, I.wrL];
  const dx = -(lm[w].x - lm[s].x) * aspect, dy = -(lm[w].y - lm[s].y), len = Math.hypot(dx, dy);
  const d3 = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z), d2 = (a: number, b: number) => Math.hypot((lm[a].x - lm[b].x) * aspect, lm[a].y - lm[b].y);
  // 2D 로 곧게 보이거나 3D 로 곧으면 편 팔입니다. 깊이(z)는 흔들림이 커서 둘 중 나은 쪽을 믿습니다.
  const flat2 = d2(s, w) / Math.max(1e-3, d2(s, e) + d2(e, w));
  const s3 = world ? d3(world[s], world[w]) / Math.max(1e-3, d3(world[s], world[e]) + d3(world[e], world[w])) : 0;
  const flat = clamp(len / (torso * G.arm), 0, 1);
  return {
    x: len ? dx / len : 0, y: len ? dy / len : -1, flat, straight: Math.max(s3, flat > 0.55 ? flat2 : 0),
    rise: dy / torso, elbow: (lm[s].y - lm[e].y) / torso,
    forward: !!world && world[s].z - world[w].z > G.forward && world[w].y - world[s].y < 0.22, wristSeen: vis(lm[w], 0.35) && lm[w].y > -0.02,
    push: world ? (world[s].z - world[w].z) / Math.max(1e-3, d3(world[s], world[e]) + d3(world[e], world[w])) : 0,
  };
}

const isUp = (a: Arm, keep: boolean) => a.rise > (keep ? G.upKeep : G.up) || (!a.wristSeen && a.elbow > G.elbowUp && a.rise > 0);
function isPointing(a: Arm, keep: boolean) {
  if (a.straight < (keep ? G.straightKeep : G.straight)) return false;
  const elevation = Math.atan2(a.y, Math.abs(a.x)) * DEG;
  return a.forward || (a.flat > 0.5 && elevation > (keep ? G.droopKeep : G.droop));
}

/** 두 손을 앞으로(또는 둘 다 같은 쪽으로) 뻗어 미는 자세인지 */
function isPushing(r: Arm, l: Arm, keep: boolean) {
  const need = keep ? G.pushKeep : G.push, m = keep ? 0.12 : 0;
  const level = [r, l].every((a) => a.rise > G.pushLow - m && a.rise < G.pushHigh + m && a.straight > (keep ? 0.55 : 0.66));
  if (!level) return false;
  if (r.push > need && l.push > need) return true;
  const same = Math.sign(r.x * r.flat) === Math.sign(l.x * l.flat) || Math.min(Math.abs(r.x * r.flat), Math.abs(l.x * l.flat)) < 0.12;
  return same && Math.max(r.push, l.push) > need && r.push + l.push > need * 1.3;
}

/** 가리킨 방향이 목표 방향(라디안, 화면 기준)과 맞는지. 같은 쪽이면 높낮이는 넉넉하게 봐줍니다. 맞으면 0~1, 아니면 -1 */
export function aimMatch(aim: Aim, target: number): number {
  const loose = clamp((0.8 - aim.flat) / 0.5, 0, 1); // 화면 쪽으로 내밀수록 방향이 부정확하므로 더 넉넉하게
  const tx = Math.cos(target), side = aim.x * aim.flat;
  if (Math.abs(tx) > 0.15 && (Math.sign(side) !== Math.sign(tx) || Math.abs(side) < 0.1)) return -1;
  const up = (x: number, y: number) => Math.atan2(y, Math.abs(x)) * DEG;
  const d = up(aim.x, aim.y) - up(tx, Math.sin(target)), lim = (d > 0 ? 38 : 58) + loose * 25;
  return Math.abs(d) > lim ? -1 : 1 - Math.abs(d) / lim;
}

/** 켜질 때와 꺼질 때를 따로 기다리는 스위치 */
class Latch {
  on = false; private since = -1;
  set(want: boolean, t: number) {
    if (want === this.on) { this.since = -1; return this.on; }
    if (this.since < 0) this.since = t;
    if (t - this.since >= (want ? G.onMs : G.offMs)) { this.on = want; this.since = -1; }
    return this.on;
  }
  reset() { this.on = false; this.since = -1; }
}

export class GestureTracker {
  visible = false;
  /** 두 팔로 받치는 중 */ support = false;
  /** 한 팔로 가리키는 중 */ aim: Aim | null = null;
  /** 두 손을 내밀어 막는 중 */ block = false;
  /** 두 손을 모은 중. 손의 좌우 위치 -1(왼쪽) ~ 1(오른쪽), 없으면 null */ cup: number | null = null;
  arms: Record<Side, Arm> | null = null;
  /** 화면 가운데에서 벗어난 정도(+ 는 본인 오른쪽) */ offset = 0;
  private up = new Latch(); private point = new Latch(); private push = new Latch(); private join = new Latch(); private handX = 0; private gap = 9; private side: Side = 'R'; private seenAt = -1e9; private last = -1e9;
  private sm: Record<Side, Arm> | null = null;

  update(lm: Pt[] | null, world: Pt[] | null, aspect: number, t: number) {
    const ok = !!lm && vis(lm[I.shL]) && vis(lm[I.shR]);
    if (!ok || !lm) {
      if (t - this.seenAt > G.lostMs) { this.visible = this.support = false; this.block = false; this.cup = this.aim = this.arms = this.sm = null; for (const l of [this.up, this.point, this.push, this.join]) l.reset(); }
      return this;
    }
    this.visible = true; this.seenAt = t;
    const torso = readTorso(lm, aspect), raw = { R: readArm(lm, world, aspect, 'R', torso), L: readArm(lm, world, aspect, 'L', torso) };
    this.offset += (((0.5 - (lm[I.shL].x + lm[I.shR].x) / 2) * aspect) / torso - this.offset) * 0.25;
    const k = 1 - Math.exp(-clamp(t - this.last, 1, 200) / 45); this.last = t;
    if (!this.sm) this.sm = raw;
    else for (const s of ['R', 'L'] as const) {
      const a = this.sm[s], b = raw[s];
      for (const key of ['x', 'y', 'flat', 'straight', 'rise', 'elbow', 'push'] as const) a[key] += (b[key] - a[key]) * k;
      const n = Math.hypot(a.x, a.y) || 1; a.x /= n; a.y /= n; a.forward = b.forward; a.wristSeen = b.wristSeen;
    }
    const a = this.arms = this.sm;
    this.support = this.up.set(isUp(a.R, this.up.on) && isUp(a.L, this.up.on), t);
    this.block = this.push.set(!this.support && isPushing(a.R, a.L, this.push.on), t);
    // 모은 손: 두 손목이 가깝고 가슴~배 높이에 있을 때
    const W = (i: number) => (0.5 - lm[i].x) * aspect, mid = (W(I.shL) + W(I.shR)) / 2, gap = Math.hypot(W(I.wrL) - W(I.wrR), lm[I.wrL].y - lm[I.wrR].y) / torso;
    this.gap += (gap - this.gap) * k; this.handX += (((W(I.wrL) + W(I.wrR)) / 2 - mid) / torso - this.handX) * k;
    const h = (a.R.rise + a.L.rise) / 2, m = this.join.on ? 0.15 : 0, joined = this.gap < (this.join.on ? G.cupKeep : G.cup) && h > G.cupLow - m && h < G.cupHigh + m;
    this.cup = this.join.set(joined && !this.support, t) ? clamp(this.handX / G.cupReach, -1, 1) : null;
    const can = { R: isPointing(a.R, this.point.on && this.side === 'R'), L: isPointing(a.L, this.point.on && this.side === 'L') };
    const one = can.R !== can.L && !this.support && this.cup === null && !this.block;
    const wasOn = this.point.on, pick: Side = can.R ? 'R' : 'L';
    if (one && wasOn && pick !== this.side) { this.side = pick; } // 팔을 바꿔 가리키면 바로 따라갑니다.
    if (one && !wasOn) this.side = pick;
    this.point.set(one, t);
    const p = a[this.side];
    this.aim = this.point.on && !this.support ? { side: this.side, x: p.x, y: p.y, flat: p.flat } : null;
    return this;
  }

  /** 지금 필요한 동작이 안 될 때 무엇을 고치면 되는지 */
  hint(need: 'support' | 'aim' | 'block' | 'cup'): Hint {
    const a = this.arms; if (!a) return null;
    if (need === 'block') return this.block ? null : Math.max(a.R.rise, a.L.rise) > -0.45 ? 'pushBoth' : null;
    if (need === 'cup') return this.cup !== null ? null : Math.max(a.R.rise, a.L.rise) > -0.75 ? 'joinHands' : null;
    if (need === 'support') {
      if (this.support) return null;
      if (isUp(a.R, true) !== isUp(a.L, true)) return 'bothUp';
      return Math.max(a.R.rise, a.L.rise) > -0.2 ? 'higher' : null;
    }
    if (this.aim) return null;
    if (isPointing(a.R, true) && isPointing(a.L, true)) return 'oneArm';
    return Math.max(a.R.rise, a.L.rise) > -0.5 && !isPointing(a.R, true) && !isPointing(a.L, true) ? 'straighten' : null;
  }
}
