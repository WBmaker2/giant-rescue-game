/** 지금 할 동작을 보여 주는 그림. 거인의 노란 헬멧을 쓴 사람입니다. */
export type Icon = 'support' | 'aimL' | 'aimR' | 'rest' | 'stand' | 'block' | 'cupL' | 'cupR';
const ARMS: Record<string, string> = {
  support: 'M42 50L30 36L32 17M58 50L70 36L68 17', aimL: 'M42 50L26 42L10 33M58 50L66 64L63 78', aimR: 'M58 50L74 42L90 33M42 50L34 64L37 78',
  rest: 'M42 50L33 64L36 79M58 50L67 64L64 79', stand: 'M42 50L33 64L36 79M58 50L67 64L64 79',
};
ARMS.block = 'M42 50L30 52L24 40M58 50L70 52L76 40'; ARMS.cupL = ARMS.cupR = 'M42 50L33 62L46 68M58 50L67 62L54 68';
const EXTRA: Record<Icon, string> = {
  support: '<rect x="8" y="6" width="84" height="9" rx="3" fill="#ff5147"/><path d="M50 30V20M45 25l5-5 5 5" stroke="#ffcb3d" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  aimL: '<path d="M2 28q-1-9 5-15q0 6 4 8q3 5-1 9z" fill="#ff6b3d"/><path d="M19 27l-4-2M22 22l-3-4" stroke="#62c6ff" stroke-width="4" stroke-linecap="round"/>',
  aimR: '<path d="M98 28q1-9-5-15q0 6-4 8q-3 5 1 9z" fill="#ff6b3d"/><path d="M81 27l4-2M78 22l3-4" stroke="#62c6ff" stroke-width="4" stroke-linecap="round"/>',
  rest: '<path d="M20 60q-5 8 0 16M80 60q5 8 0 16" stroke="#1fb5a8" stroke-width="4" fill="none" stroke-linecap="round"/>', stand: '',
  block: '', cupL: '<path d="M28 96H6M14 87L5 96L14 105" stroke="#1fb5a8" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>', cupR: '<path d="M72 96H94M86 87L95 96L86 105" stroke="#1fb5a8" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
};
/** 몸 앞에 그리는 것: 내민 손바닥과 손에 탄 시민 */
const FRONT: Partial<Record<Icon, string>> = {
  block: '<g fill="#ffc79b" stroke="#c9824e" stroke-width="2"><path d="M14 36v-14a4 4 0 0 1 20 0v14a10 9 0 0 1-20 0zM66 36v-14a4 4 0 0 1 20 0v14a10 9 0 0 1-20 0z"/></g><circle cx="50" cy="9" r="9" fill="#a9927c"/><path d="M50 20v4" stroke="#a9927c" stroke-width="3" stroke-linecap="round"/>',
};
const RIDER = '<path d="M38 68q12 10 24 0z" fill="#ffc79b" stroke="#c9824e" stroke-width="2"/><rect x="46" y="58" width="8" height="10" rx="3" fill="#ff8a3d"/><circle cx="50" cy="54" r="5" fill="#ffc79b"/><path d="M45 53a5 5 0 0 1 10 0z" fill="#7a4630"/>';
FRONT.cupL = FRONT.cupR = RIDER;
export const icon = (k: Icon) => `<svg viewBox="0 0 100 112" aria-hidden="true">${EXTRA[k]}
  <path d="M44 76L41 103M56 76L59 103" stroke="#3b6fd4" stroke-width="12" stroke-linecap="round"/><rect x="38" y="44" width="24" height="38" rx="9" fill="#3b6fd4"/>
  <path d="${ARMS[k]}" stroke="#ffb27a" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="50" cy="33" r="11" fill="#ffc79b"/><path d="M37 31a13 13 0 0 1 26 0z" fill="#ffc62e"/><rect x="34" y="29.500" width="32" height="4.500" rx="2.200" fill="#ff6b3d"/>${FRONT[k] ?? ''}</svg>`;
