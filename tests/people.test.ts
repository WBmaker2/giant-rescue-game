import { describe, expect, it } from 'vitest';
import { add, checkName, current, esc, parsePeople, PEOPLE, remove } from '../src/people';

const fix = (v: unknown) => (typeof v === 'number' ? v : 0);
describe('이름별 기록', () => {
  it('저장했다가 다시 읽어도 지금 하는 사람과 기록이 그대로입니다', () => {
    const p = parsePeople(null, fix); add(p, '지민', 3); add(p, '하늘', 5); const r = parsePeople(JSON.stringify(p), fix);
    expect(r).toEqual(p); expect(current(r)?.log).toBe(5);
  });
  it('깨진 글, 빈 이름, 같은 이름은 버립니다', () => {
    expect(parsePeople('{oops', fix).list).toEqual([]); expect(parsePeople('[]', fix).list).toEqual([]);
    expect(parsePeople(JSON.stringify({ now: '없음', list: [{ name: '지민', log: 'x' }, { name: '지민', log: 2 }, { name: ' ' }, null] }), fix)).toEqual({ now: '', list: [{ name: '지민', log: 0 }] });
  });
  it('이름은 다듬고, 겹치거나 너무 많으면 까닭을 알려 줍니다', () => {
    const p = parsePeople(null, fix); expect(checkName(p, '  김   하늘 ').name).toBe('김 하늘'); expect([...checkName(p, '가'.repeat(40)).name]).toHaveLength(PEOPLE.name);
    expect(checkName(p, ' ').problem).toBeTruthy(); add(p, '지민', 0); expect(checkName(p, '지민').problem).toContain('이미');
    for (let i = 1; i < PEOPLE.max; i++) add(p, `${i}`, 0); expect(checkName(p, '새 이름').problem).toContain(`${PEOPLE.max}명`);
  });
  it('지금 하는 사람을 지우면 이름 없이 하는 상태가 됩니다', () => { const p = parsePeople(null, fix); add(p, '지민', 1); remove(p, '지민'); expect(p).toEqual({ now: '', list: [] }); });
  it('이름에 넣은 꺾쇠는 화면에서 글자로만 보입니다', () => { expect(esc('<b>"')).toBe('&#60;b&#62;&#34;'); });
});
