// 업무 도구 목록. 도구를 더할 때는 tools.html에 카드를 하나 더 넣습니다.
import { dressSite, loadView, preview, session, setupAccount, toast } from './common.js?v=20261230g';

const last = preview ? null : session.lastHome;
dressSite(last?.site);
if (last) setupAccount(last.me);
// 로그인이 풀렸으면 로그인 화면으로 갑니다.
try {
  const fresh = await loadView('/api/home');
  setupAccount(fresh.me);
  dressSite(fresh.site || {});
  if (!preview) session.lastHome = fresh;
} catch (e) { if (!last) toast(e.message); }
