// 관리자 화면의 '사이트 점검' 탭: 상태 보기와 고치기, 링크 검사, 화면 파일 새로 받기, 관리자 비밀번호 바꾸기
import { $, el, toast } from './common.js?v=20270101g';
import { OUTSIDE } from './tool-list.js?v=20270101g';

const NEED = '20270101f'; // 이 화면에 맞는 서버 코드(Code.gs의 SERVER_VERSION)
const PAGE = new URL(import.meta.url).searchParams.get('v') || '';
const SIGN = { ok: ['정상', ''], warn: ['살펴보기', 'warn'], bad: ['고치기', 'bad'] }, FIX = { triggers: '예약 다시 만들기', clean: '지금 정리', backup: '지금 백업' };
const panel = (title, tools, ...kids) => el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, title), tools), ...kids);
const line = (level, name, text, more) => el('div', { class: 'row care' }, el('span', { class: `status ${SIGN[level][1]}` }, SIGN[level][0]), el('div', { class: 'open' }, name, el('small', {}, text)), more);

export async function careTab(kit) {
  const { button, attempt } = kit;
  let data;
  try { data = await kit.call('/api/admin/health'); } catch (e) {
    if (e.status !== 404) throw e;
    if (kit.open()) $('#view').replaceChildren(panel('사이트 점검', null, line('bad', '서버 코드', '예전 것입니다. 새 서버 코드를 Apps Script에 붙여 넣고 새 버전으로 배포해 주세요.')));
    return;
  }
  if (!kit.open()) return;
  const fix = (what, done) => attempt(async () => { await kit.call('/api/admin/health/fix', { what }); toast(done); if (kit.open()) await careTab(kit); });
  const old = data.version < NEED, rank = { bad: 0, warn: 1, ok: 2 }, all = [{ level: old ? 'bad' : 'ok', name: '서버 코드', text: old ? '화면보다 예전 것입니다. 새 서버 코드를 Apps Script에 붙여 넣고 새 버전으로 배포해 주세요.' : `화면과 맞습니다. 서버 ${data.version}, 화면 ${PAGE}` }, ...data.checks].sort((a, b) => rank[a.level] - rank[b.level]);
  const todo = all.filter((c) => c.level !== 'ok').length;
  // 링크 검사
  const links = el('div'), check = button('링크 검사', attempt(async () => {
    links.replaceChildren(el('p', { class: 'hint' }, '주소를 하나씩 열어 보고 있습니다. 길면 몇 분 걸립니다.'));
    let items;
    try { ({ items } = await kit.call('/api/admin/links', { outside: OUTSIDE.map(({ name, url }) => ({ name, url })) })); } catch (e) { links.replaceChildren(); throw e; }
    const bad = items.filter((i) => i.level !== 'ok').sort((a, b) => rank[a.level] - rank[b.level]);
    links.replaceChildren(el('p', {}, `${items.length}개 가운데 ${items.length - bad.length}개가 열립니다.`), ...bad.map((i) => line(i.level, `${i.where} · ${i.name}`, `${i.text}${i.hidden ? ' (숨긴 링크)' : ''}`, el('a', { class: 'btn small', href: i.url, target: '_blank', rel: 'noopener noreferrer' }, '열어 보기'))));
  }));
  // 비밀번호
  const input = (label, name, auto) => el('label', { class: 'field' }, el('span', {}, label), el('input', { type: 'password', name, required: true, maxlength: 100, autocomplete: auto })), error = el('p', { class: 'error', role: 'alert', hidden: true }), go = el('button', { class: 'btn main' }, '비밀번호 바꾸기');
  const form = el('form', { class: 'narrow', onsubmit: async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    error.hidden = true; go.disabled = true;
    try {
      if (f.next !== f.again) throw new Error('새 비밀번호가 서로 다릅니다.');
      if (f.next.length < 12) throw new Error('새 비밀번호는 12자 이상으로 정해 주세요.');
      await kit.call('/api/admin/password', { password: f.password, next: f.next });
      form.reset(); toast('비밀번호를 바꿨습니다. 다른 곳에서 열어 둔 관리자 화면은 로그아웃됩니다.');
    } catch (err) { error.textContent = err.message; error.hidden = false; } finally { go.disabled = false; }
  } }, input('지금 비밀번호', 'password', 'current-password'), input('새 비밀번호(12자 이상)', 'next', 'new-password'), input('새 비밀번호 다시 입력', 'again', 'new-password'), error, el('div', { class: 'actions' }, go));
  $('#view').replaceChildren(
    panel('사이트 점검', button('다시 점검', () => careTab(kit)), el('p', { class: 'hint' }, todo ? `살펴볼 것이 ${todo}가지 있습니다.` : '모두 정상입니다.'), all.map((c) => line(c.level, c.name, c.text, FIX[c.fix] && button(FIX[c.fix], fix(c.fix, '고쳤습니다.'), 'small main')))),
    panel('링크 검사', check, el('p', { class: 'hint' }, '첫 화면의 링크, 주요공지, 외부 도구의 주소가 열리는지 봅니다. 로그인이 필요한 사이트는 직접 열어 보아야 합니다.'), links),
    panel('화면이 이상할 때', null, el('p', { class: 'hint' }, '바꾼 내용이 교직원 화면에 나오지 않거나 화면이 어긋나면 차례로 눌러 보세요. 저장한 내용은 지워지지 않고 로그아웃되지도 않습니다.'),
      el('div', { class: 'actions pick' }, button('서버가 보관한 내용 새로 고침', fix('cache', '새로 고쳤습니다. 교직원 화면을 다시 열어 보세요.')), button('이 기기의 화면 파일 새로 받기', attempt(async () => { if ('caches' in window) await caches.delete('deobureosup-files'); location.reload(); })), button('오래된 기록과 사진 지금 정리', fix('clean', '정리했습니다.')), button('드라이브에 지금 백업', fix('backup', '학교 구글 드라이브에 저장했습니다.')))),
    panel('관리자 비밀번호', null, el('p', { class: 'hint' }, '잊었을 때는 Apps Script의 프로젝트 설정에서 스크립트 속성 ADMIN_PASSWORD를 봅니다.'), form));
}
