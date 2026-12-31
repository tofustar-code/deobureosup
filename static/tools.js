// 업무 도구 목록. 처음 값은 tool-list.js에 있고, 관리자 화면의 '업무 도구' 탭에서 바꾼 것이 먼저입니다.
import { $, COLORS, dressSite, el, loadView, preview, recent, session, setupAccount, toast } from './common.js?v=20270101a';
import { BUILT, OUTSIDE } from './tool-list.js?v=20270101a';

const safe = (url) => (/^https?:\/\//.test(url) ? url : '#');
function draw(set) {
  const card = (t, tag, out) => el('a', { class: 'tool-card', 'data-color': COLORS.some(([k]) => k === t.color) ? t.color : 'sage', ...(out ? { href: safe(t.url), target: '_blank', rel: 'noopener noreferrer' } : { href: t.url }) },
    el(tag, {}, t.name, out && '\u00a0', out && el('b', { role: 'img', 'aria-label': '새 탭에서 열림' }, '↗\ufe0e')), t.hint && el('p', {}, t.hint), el('span', {}, '열기'));
  const mine = (t) => ({ ...t, name: set?.names?.[t.id]?.name || t.name, hint: set?.names?.[t.id]?.hint || t.hint }), outer = (set?.outside || OUTSIDE).filter((t) => !t.hidden && !set?.hide?.includes(t.id));
  $('#built').replaceChildren(...BUILT.filter((t) => !set?.hide?.includes(t.id)).map((t) => card(mine(t), 'h2')));
  $('#outer').replaceChildren(...outer.map((t) => card(t, 'h3', true)));
  $('.outside').hidden = !outer.length;
}
const last = preview ? null : session.lastHome;
dressSite(last?.site);
if (last) { draw(last.tools); setupAccount(last.me); }
// 로그인이 풀렸으면 로그인 화면으로 갑니다.
if (!(last && recent())) try {
  const fresh = await loadView('/api/home');
  setupAccount(fresh.me);
  dressSite(fresh.site || {});
  if (JSON.stringify(fresh.tools) !== JSON.stringify(last?.tools) || !last) draw(fresh.tools);
  if (!preview) session.lastHome = fresh;
} catch (e) { if (!last) draw(); toast(e.message); }
