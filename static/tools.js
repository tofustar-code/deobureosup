// 업무 도구 목록. 도구를 더할 때는 tools.html에 카드를 하나 더 넣고, 관리자 화면에서 숨길 수 있게 event-base.js의 TOOLS에도 이름을 적습니다.
import { dressSite, loadView, preview, session, setupAccount, toast } from './common.js?v=20261231c';

const last = preview ? null : session.lastHome;
// 관리자가 숨긴 도구는 목록에서 뺍니다.
function hide(tools) {
  for (const n of document.querySelectorAll('[data-tool]')) n.hidden = !!tools?.hide?.includes(n.dataset.tool);
  document.querySelector('.outside').hidden = !document.querySelector('.outside [data-tool]:not([hidden])');
}
dressSite(last?.site);
hide(last?.tools);
if (last) setupAccount(last.me);
// 로그인이 풀렸으면 로그인 화면으로 갑니다.
try {
  const fresh = await loadView('/api/home');
  setupAccount(fresh.me);
  dressSite(fresh.site || {});
  hide(fresh.tools);
  if (!preview) session.lastHome = fresh;
} catch (e) { if (!last) toast(e.message); }
