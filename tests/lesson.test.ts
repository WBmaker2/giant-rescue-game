import { describe, expect, it } from 'vitest';
import { Course, LESSONS, lessonWaves } from '../src/lesson';
import { CarryIncident, make, R, type Incident, type Step } from '../src/rules';

const learn = (s: Step) => { const i = make(s); i.calm = true; return i; };
function play(i: Incident, on: (t: number) => boolean, max = 200) { let hurt = 0, t = 0; while (!i.outcome && t < max) { hurt += i.step(1 / 60, on(t)); t += 1 / 60; } return { hurt, t }; }
describe('튜토리얼', () => {
  it('혼자서도 둘이서도 네 동작을 같은 순서로 모두 배운다', () => { for (const duo of [false, true]) { const c = new Course(lessonWaves(duo)), order = c.waves.map((_, i) => i).filter((i) => c.isNew(i)).map((i) => c.kindAt(i)); expect(order).toEqual(LESSONS.map((l) => l.kind)); } });
  it('둘이 할 때는 동작마다 두 사람 모두 할 일이 있다', () => { for (const w of lessonWaves(true)) expect(w.some((s) => s.owner === undefined) || new Set(w.map((s) => s.owner)).size === 2).toBe(true); });
  it('혼자 할 때 불은 왼쪽과 오른쪽을 한 번씩, 시범은 한 번만', () => { const c = new Course(lessonWaves(false)); expect(c.waves.flat().filter((s) => s.kind === 'fire').map((s) => s.site)).toEqual([0, 1]); expect(c.isNew(1)).toBe(true); expect(c.isNew(2)).toBe(false); });
  it('늦게 시작해도 도시 체력이 줄지 않고 해낼 수 있다', () => { for (const s of lessonWaves(false).flat().filter((x) => x.kind !== 'carry')) { const i = learn(s), r = play(i, (t) => t > 15); expect(i.outcome).toBe('saved'); expect(r.hurt).toBe(0); } });
  it('바위는 손을 내밀 때까지 공중에서 기다리고, 중간에 내려도 맞지 않는다', () => {
    const i = learn({ kind: 'rock', rocks: 2, side: 1 }) as Incident & { result: unknown[]; waiting: boolean; fall(n: number): number };
    for (let k = 0; k < 600; k++) i.step(1 / 60, false); expect(i.result).toEqual([null, null]); expect(i.waiting).toBe(true); expect(i.fall(0)).toBeLessThan(1);
    for (let k = 0; k < 15; k++) i.step(1 / 60, true); for (let k = 0; k < 120; k++) i.step(1 / 60, false); expect(i.result).toEqual([null, null]);
    play(i, () => true); expect(i.result).toEqual(['blocked', 'blocked']);
  });
  it('오래 못 하면 벌점 없이 다음으로 넘어간다', () => { const i = learn({ kind: 'bridge', cars: 2 }), r = play(i, () => false); expect(i.outcome).toBe('lost'); expect(r.hurt).toBe(0); expect(r.t).toBeCloseTo(R.patience, 0); });
  it('동작은 하지만 끝내지 못해도 언젠가는 넘어간다', () => { const i = learn({ kind: 'carry', side: -1 }) as CarryIncident; i.hand = 0; const r = play(i, () => true); expect(i.outcome).toBe('lost'); expect(r.t).toBeCloseTo(R.longest, 0); });
  it('한 번이라도 못 한 동작은 더 연습할 것으로 남는다', () => { const c = new Course(lessonWaves(false)); c.mark('bridge', true); c.mark('fire', true); c.mark('fire', false); expect(c.ok('bridge')).toBe(true); expect(c.ok('fire')).toBe(false); expect(c.ok('rock')).toBe(false); expect(c.all).toBe(false); });
});
