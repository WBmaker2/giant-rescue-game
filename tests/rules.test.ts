import { describe, expect, it } from 'vitest';
import { BridgeIncident, CarryIncident, citizensOf, DUO, FireIncident, make, practice, R, RockIncident, SOLO, stars, type Incident } from '../src/rules';
function play(i: Incident, on: (t: number) => boolean, each?: (t: number) => void) { let hurt = 0, t = 0; while (!i.outcome && t < 60) { each?.(t); hurt += i.step(1 / 60, on(t)); t += 1 / 60; } return { hurt, t }; }
describe('사고 규칙', () => {
  it('다리: 버티는 시간이 짧다(8초 이하)', () => { for (const cars of [3, 4, 5]) { const i = make({ kind: 'bridge', cars }), r = play(i, () => true); expect(i.outcome).toBe('saved'); expect(r.t).toBeLessThan(8); expect(i.saved).toBe(cars * R.perCar); expect(r.hurt).toBe(0); } });
  it('다리: 팔을 내리면 차가 멈추고, 다시 들면 이어진다', () => { const i = new BridgeIncident({ kind: 'bridge', cars: 3 }); i.step(1, true); const x = i.run; i.step(1, false); expect(i.run).toBe(x); i.step(1, true); expect(i.run).toBeGreaterThan(x); });
  it('불: 3.4초 안팎이면 꺼진다', () => { const i = new FireIncident({ kind: 'fire', site: 0 }), r = play(i, () => true); expect(i.outcome).toBe('saved'); expect(r.t).toBeLessThan(3.6); });
  it('아무것도 안 하면 체력이 줄고, 제한 시간에 끝난다', () => { const i = make({ kind: 'fire', site: 0 }), r = play(i, () => false); expect(i.outcome).toBe('lost'); expect(r.hurt).toBeGreaterThan(20); expect(r.t).toBeCloseTo(R.limit, 0); });
  it('바위: 떨어질 때 손을 내밀면 막고, 조금 늦어도 봐준다', () => {
    const i = new RockIncident({ kind: 'rock', rocks: 3, side: 1 }), r = play(i, (t) => [0, 1].some((k) => t > i.landAt(k) + (k ? 0.15 : -0.5) && t < i.landAt(k) + 0.5));
    expect(i.result).toEqual(['blocked', 'blocked', 'hit']); expect(i.saved).toBe(2 * R.perRock); expect(r.hurt).toBe(R.rockHit); expect(i.outcome).toBe('saved');
  });
  it('바위: 미리 내밀었다가 내리면 막지 못한다', () => { const i = make({ kind: 'rock', rocks: 1, side: 1 }); play(i, (t) => t < 3); expect(i.outcome).toBe('lost'); });
  it('시민: 섬에서 태워 반대쪽으로 옮기면 구한다', () => { const i = new CarryIncident({ kind: 'carry', side: -1 }), r = play(i, () => true, (t) => { i.hand = t < 1.2 ? -0.8 : Math.min(0.9, -0.8 + (t - 1.2) * 0.8); }); expect(i.outcome).toBe('saved'); expect(r.t).toBeLessThan(6); });
  it('시민: 손을 벌리면 섬으로 돌아가고, 엉뚱한 쪽에서는 타지 않는다', () => {
    const i = new CarryIncident({ kind: 'carry', side: 1 }); i.hand = -0.9; for (let k = 0; k < 120; k++) i.step(1 / 60, true); expect(i.phase).toBe('wait');
    i.hand = 0.9; for (let k = 0; k < 60; k++) i.step(1 / 60, true); expect(i.phase).toBe('ride'); i.hand = null; for (let k = 0; k < 60; k++) i.step(1 / 60, false); expect(i.phase).toBe('wait');
  });
  it('별', () => { expect(stars(30, 30, 100)).toBe(3); expect(stars(21, 30, 100)).toBe(2); expect(stars(0, 30, 100)).toBe(0); });
});
describe('단계 구성', () => {
  const overlaps = (s: typeof SOLO) => s.map((w) => w.filter((x) => x.length > 1).length / w.length);
  it('다섯 단계이고, 혼자 할 때는 4단계부터만 겹친다', () => { expect(SOLO).toHaveLength(5); expect(DUO).toHaveLength(5); const o = overlaps(SOLO); expect(o.slice(0, 3)).toEqual([0, 0, 0]); expect(o[3]).toBeGreaterThan(0); expect(o[4]).toBeGreaterThan(o[3]); });
  it('둘이 할 때는 늘 두 사람 모두 할 일이 있다', () => { for (const w of DUO.flat()) expect(new Set(w.map((s) => s.owner)).size).toBe(2); });
  it('둘이 하는 동작 연습에서는 한 명씩 맡거나(owner) 둘이 함께(owner 없음) 해서, 둘 다 그 동작을 해 본다', () => {
    for (const k of ['bridge', 'fire', 'rock', 'carry'] as const) for (const w of practice(k, true)) { expect(w.every((s) => s.kind === k)).toBe(true); expect(w.length === 1 ? w[0].owner : w.map((s) => s.owner)).toEqual(w.length === 1 ? undefined : [0, 1]); }
    for (const k of ['bridge', 'fire', 'rock', 'carry'] as const) expect(practice(k).every((w) => w.length === 1)).toBe(true);
  });
  it('다리와 시민 옮기기는 겹치지 않는다(다리가 열려야 하므로)', () => { for (const w of [...SOLO, ...DUO].flat()) { const k = w.map((s) => s.kind); expect(k.includes('bridge') && k.includes('carry')).toBe(false); expect(k.filter((x) => x === 'bridge').length).toBeLessThan(2); expect(k.filter((x) => x === 'rock').length).toBeLessThan(2); } });
  it('뒤로 갈수록 구할 시민이 많다', () => { for (const s of [SOLO, DUO]) { const n = s.map(citizensOf); expect(n[4]).toBeGreaterThan(n[0]); } });
});
