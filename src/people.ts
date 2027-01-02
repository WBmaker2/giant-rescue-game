/** 이름별 기록. 한 컴퓨터를 여럿이 쓸 때 혼자 하기의 기록을 이름마다 따로 쌓습니다. 이 브라우저(localStorage)에만 저장합니다. 화면과 무관한 순수 로직입니다. */
export interface Person<T> { name: string; log: T }
/** now 는 지금 하는 사람. 빈 글자면 이름 없이 하는 중이고, 그 기록은 예전처럼 따로 저장됩니다. */
export interface People<T> { now: string; list: Person<T>[] }
export const PEOPLE = { max: 30, name: 10 };
const cut = (s: string) => [...s.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, PEOPLE.name).join('').trim();

/** 저장된 글을 읽습니다. 깨진 것은 버리고 읽을 수 있는 사람만 살립니다. fix 는 기록 하나를 알맞은 모양으로 고칩니다. */
export function parsePeople<T>(text: string | null, fix: (v: unknown) => T): People<T> {
  let v: { now?: unknown; list?: unknown } | null = null; const out: People<T> = { now: '', list: [] };
  try { v = JSON.parse(text || 'null'); } catch { /* 처음부터 */ }
  if (!v || !Array.isArray(v.list)) return out;
  for (const p of v.list as Partial<Person<unknown>>[]) { const name = typeof p?.name === 'string' ? cut(p.name) : ''; if (name && !find(out, name) && out.list.length < PEOPLE.max) out.list.push({ name, log: fix(p.log) }); }
  if (typeof v.now === 'string' && find(out, v.now)) out.now = v.now;
  return out;
}
export const find = <T>(p: People<T>, name: string) => p.list.find((v) => v.name === name);
export const current = <T>(p: People<T>) => find(p, p.now);
/** 이름이 괜찮은지 봅니다. */
export function checkName<T>(p: People<T>, text: string): { name: string; problem: string | null } {
  const name = cut(text);
  return { name, problem: !name ? '이름을 적어 주세요.' : find(p, name) ? '이미 있는 이름이에요. 성이나 번호를 붙여 구분해 주세요.' : p.list.length >= PEOPLE.max ? `이름은 ${PEOPLE.max}명까지 넣을 수 있어요.` : null };
}
/** 새 사람을 넣고 지금 하는 사람으로 고릅니다. */
export function add<T>(p: People<T>, name: string, log: T) { p.list.push({ name, log }); p.now = name; }
export function remove<T>(p: People<T>, name: string) { p.list = p.list.filter((v) => v.name !== name); if (p.now === name) p.now = ''; }
/** 이름은 사람이 넣은 글이라, 화면에 넣을 때 꼭 바꿔 씁니다. */
export const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
