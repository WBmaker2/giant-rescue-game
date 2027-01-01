import { describe, expect, it } from 'vitest';
import { order, pickVoice, Speaker, type Mouth } from '../src/voice';

function setup() {
  const log: string[] = [], busy: boolean[] = []; let end: (() => void) | null = null, t = 0;
  const mouth: Mouth = { speak: (x, done) => { log.push(x); end = done; }, stop: () => { log.push('(멈춤)'); } };
  return { s: new Speaker(mouth, (b) => busy.push(b), () => t), log, busy, finish: () => { const e = end; end = null; e?.(); }, late: () => end, at: (v: number) => { t = v; } };
}
describe('음성 안내 차례', () => {
  it('말이 겹치지 않고 차례대로 나온다', () => { const a = setup(); a.s.say('하나'); a.s.say('둘'); expect(a.log).toEqual(['하나']); a.finish(); expect(a.log).toEqual(['하나', '둘']); a.finish(); expect(a.busy).toEqual([true, false]); expect(a.s.quiet).toBe(true); });
  it('급한 말은 하던 말을 끊고, 끊긴 말의 끝 신호는 무시한다', () => { const a = setup(); a.s.say('하나'); a.s.say('둘'); const old = a.late()!; a.s.say('급해요', 'now'); expect(a.log).toEqual(['하나', '(멈춤)', '급해요']); a.s.say('셋'); old(); expect(a.log).toHaveLength(3); a.finish(); expect(a.log.at(-1)).toBe('셋'); });
  it('차례가 왔을 때 이미 필요 없는 말은 건너뛴다', () => { const a = setup(); let fire = true; a.s.say('다리'); a.s.say('불', 'soon', () => fire); a.s.say('바위'); fire = false; a.finish(); expect(a.log).toEqual(['다리', '바위']); });
  it('칭찬은 조용할 때만, 같은 말은 시간이 지난 뒤에만 다시 한다', () => { const a = setup(); a.s.say('다리'); a.s.say('잘했어요', 'idle'); a.finish(); expect(a.log).toEqual(['다리']); a.s.say('다리', 'idle', undefined, 5000); expect(a.log).toHaveLength(1); a.at(6000); a.s.say('다리', 'idle', undefined, 5000); expect(a.log).toHaveLength(2); });
  it('끄면 말하지 않는다', () => { const a = setup(); a.s.on = false; a.s.say('하나', 'now'); expect(a.log).toEqual([]); });
});
describe('안내하는 말', () => {
  it('해야 할 동작과 방향, 맡은 거인을 말한다', () => { expect(order('bridge', 0)).toBe('두 팔을 들어 다리를 받쳐요!'); expect(order('fire', -1)).toContain('왼쪽 불'); expect(order('carry', 1, '왼쪽 거인')).toBe('왼쪽 거인, 두 손을 모아 시민을 태워요!'); });
  it('컴퓨터 안에 있는 한국어 목소리만 고른다', () => {
    const v = (name: string, lang: string, localService = true) => ({ name, lang, localService });
    expect(pickVoice([v('Google 한국의', 'ko-KR', false), v('Samantha', 'en-US')])).toBeNull();
    expect(pickVoice([v('Grandpa', 'ko-KR'), v('유나', 'ko-KR')])!.name).toBe('유나'); expect(pickVoice([v('Microsoft Heami', 'ko-KR')])!.name).toContain('Heami');
  });
});
