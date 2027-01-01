import { describe, expect, it } from 'vitest';
import { aimMatch, GestureTracker, type Pt } from '../src/gesture';

/** 손 위치로 가짜 관절을 만듭니다. 거울 기준(x + = 본인 오른쪽), 몸통 길이 = 1, 앞쪽 = z */
type V3 = [number, number, number];
function body(r: V3, l: V3, o: { bendR?: boolean; hideWrists?: boolean; size?: number; cx?: number } = {}) {
  const lm: Pt[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1 })), w = lm.map((p) => ({ ...p }));
  const size = o.size ?? 0.25, aspect = 16 / 9, put = (i: number, x: number, y: number, z: number, v = 1) => { lm[i] = { x: (o.cx ?? 0.5) - (x * size) / aspect, y: 0.45 - y * size, z: 0, visibility: v }; w[i] = { x: -x * 0.5, y: -y * 0.5, z: -z * 0.5, visibility: v }; };
  for (const [side, s, e, h, t] of [[1, 12, 14, 16, r], [-1, 11, 13, 15, l]] as const) {
    const sx = side * 0.37; put(s, sx, 0, 0); put(h, sx + side * t[0], t[1], t[2], o.hideWrists ? 0.1 : 1);
    const bend = o.bendR && side > 0 ? 0.5 : 0; put(e, sx + (side * t[0]) / 2 + side * bend * 0.6, t[1] / 2 - bend, t[2] / 2); put(side > 0 ? 24 : 23, side * 0.2, -1, 0);
  }
  return { lm, w, aspect };
}
const DOWN: V3 = [0.15, -1, 0.1], UP: V3 = [0.25, 1, 0];
function run(b: ReturnType<typeof body> | null, t = new GestureTracker(), from = 0, ms = 600) { for (let i = 0; i <= ms; i += 33) t.update(b?.lm ?? null, b?.w ?? null, 16 / 9, from + i); return t; }

describe('다리 받치기', () => {
  it('두 팔을 들면 인식한다', () => { expect(run(body(UP, UP)).support).toBe(true); });
  it('키와 거리가 달라도 인식한다', () => { for (const size of [0.12, 0.2, 0.32]) expect(run(body(UP, UP, { size })).support).toBe(true); });
  it('손이 화면 위로 나가도 인식한다', () => { expect(run(body(UP, UP, { hideWrists: true })).support).toBe(true); });
  it('한 팔만 들거나, 양팔을 옆으로 벌리거나, 내리면 아니다', () => { for (const [r, l] of [[UP, DOWN], [[1, 0, 0], [1, 0, 0]], [DOWN, DOWN]] as [V3, V3][]) expect(run(body(r, l)).support).toBe(false); });
  it('한 팔만 들면 두 팔을 들라고 알려 준다', () => { expect(run(body(UP, DOWN)).hint('support')).toBe('bothUp'); });
  it('관절을 잠깐 놓쳐도 이어지고, 오래 놓치면 풀린다', () => {
    const t = run(body(UP, UP)); run(null, t, 633, 300); expect(t.support).toBe(true); run(null, t, 966, 500); expect(t.support).toBe(false);
  });
});
describe('불 끄기', () => {
  const upR = 0.5, upL = Math.PI - 0.5;
  it('오른팔을 뻗으면 오른쪽 불에만 맞는다', () => { const a = run(body([1, 0.2, 0], DOWN)).aim!; expect(a.side).toBe('R'); expect(aimMatch(a, upR)).toBeGreaterThan(0); expect(aimMatch(a, upL)).toBe(-1); });
  it('왼팔을 뻗으면 왼쪽 불에만 맞는다', () => { const a = run(body(DOWN, [0.8, 0.5, 0])).aim!; expect(a.side).toBe('L'); expect(aimMatch(a, upL)).toBeGreaterThan(0); expect(aimMatch(a, upR)).toBe(-1); });
  it('화면 쪽으로 비스듬히 뻗어도 맞는다', () => { const a = run(body([0.45, 0.15, 0.9], DOWN)).aim!; expect(a).toBeTruthy(); expect(aimMatch(a, upR)).toBeGreaterThan(-1); });
  it('오른팔로 몸을 가로질러 왼쪽을 가리켜도 맞는다', () => { const a = run(body([-0.8, 0.2, 0.5], DOWN)).aim!; expect(aimMatch(a, upL)).toBeGreaterThan(0); });
  it('팔을 내리거나 양팔을 뻗으면 물이 나가지 않는다', () => { expect(run(body(DOWN, DOWN)).aim).toBeNull(); const t = run(body([1, 0, 0], [1, 0, 0])); expect(t.aim).toBeNull(); expect(t.hint('aim')).toBe('oneArm'); });
  it('팔을 굽히면 펴라고 알려 준다', () => { const t = run(body([0.5, 0.1, 0], DOWN, { bendR: true })); expect(t.aim).toBeNull(); expect(t.hint('aim')).toBe('straighten'); });
  it('두 팔을 들면 물이 나가지 않는다', () => { expect(run(body(UP, UP)).aim).toBeNull(); });
});

describe('바위 막기', () => {
  const fwd = (x = 0, y = 0.1): V3 => [x, y, 0.95];
  it('두 손을 앞으로 뻗으면 인식한다', () => { const t = run(body(fwd(), fwd())); expect(t.block).toBe(true); expect(t.support).toBe(false); expect(t.aim).toBeNull(); });
  it('두 손을 한쪽으로 비스듬히 뻗어도 인식한다', () => { expect(run(body([0.45, 0.3, 0.75], [-0.4, 0.3, 0.75])).block).toBe(true); });
  it('한 손만 뻗거나, 양팔을 옆으로 벌리거나, 머리 위로 들면 아니다', () => { for (const [r, l] of [[fwd(), DOWN], [[1, 0, 0], [1, 0, 0]], [UP, UP], [DOWN, DOWN]] as [V3, V3][]) expect(run(body(r, l)).block).toBe(false); });
});
describe('시민 옮기기', () => {
  const cup = (c: number): [V3, V3] => [[c + 0.12 - 0.37, -0.45, 0.5], [-(c - 0.12) - 0.37, -0.45, 0.5]];
  it('두 손을 모으면 인식하고, 손 위치를 따라간다', () => { const t = run(body(...cup(0))); expect(t.cup).toBeCloseTo(0, 1); expect(run(body(...cup(0.5))).cup).toBeGreaterThan(0.7); expect(run(body(...cup(-0.5))).cup).toBeLessThan(-0.7); });
  it('손을 모은 동안에는 물이 나가지 않는다', () => { expect(run(body(...cup(0.6))).aim).toBeNull(); });
  it('팔을 내리거나 벌리거나 들면 아니다', () => { for (const [r, l] of [[DOWN, DOWN], [[0.3, -0.4, 0.3], [0.3, -0.4, 0.3]], [UP, UP]] as [V3, V3][]) expect(run(body(r, l)).cup).toBeNull(); });
});
