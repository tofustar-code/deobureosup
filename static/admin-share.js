// 관리자 화면의 '이번 주 학교', '나눔 서랍', '업무 도구' 탭. 여기서 저장한 것은 '게시'를 누르지 않아도 바로 교직원 화면에 나갑니다.
import { $, dialog, el, toast } from './common.js?v=20261231c';
import { GROUPS, TIMES, TOOLS, itemsOf } from './event-base.js?v=20261231c';
import { pollHwpx, pollXlsx } from './poll.js?v=20261231c';

const DAYS = '일월화수목금토', external = { target: '_blank', rel: 'noopener noreferrer' };
const when = (ms) => new Date(ms).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const sayDay = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일(${DAYS[new Date(d).getUTCDay()]})`;
const load = (kit, path) => kit.call(path).catch((e) => { throw e.status === 404 ? new Error('서버 코드가 예전 것입니다. 새 서버 코드를 먼저 배포해 주세요.') : e; });
const tick = (label, name, checked, props = {}) => el('label', { class: 'check' }, el('input', { type: 'checkbox', name, checked, ...props }), el('span', {}, label));
const panel = (title, tools, ...kids) => el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, title), tools), ...kids);
const icon = (label, sign, onclick, disabled) => el('button', { type: 'button', class: 'icon', 'aria-label': label, disabled, onclick }, sign);

// ---------- 이번 주 학교 ----------
export async function schoolTab(kit) {
  const data = await load(kit, '/api/admin/school');
  if (kit.open()) drawSchool(kit, data);
}
function drawSchool(kit, data) {
  const { set } = data, { button, attempt } = kit, year = +data.today.slice(0, 4), files = set.files.length ? set.files.map((f) => ({ ...f })) : [{ url: '', year: 0 }];
  const show = tick('첫 화면에 보이기', 'show', set.show), open = tick('일주일 일정을 처음부터 펼쳐 두기', 'open', set.open), title = kit.field('제목', 'title', set.title, { maxlength: 20 }), box = el('div');
  const rows = () => box.replaceChildren(...files.map((f, i) => el('div', { class: 'file-row' },
    el('input', { type: 'url', value: f.url, placeholder: 'https://docs.google.com/…', 'aria-label': `일정 파일 주소 ${i + 1}`, oninput: (e) => { f.url = e.target.value.trim(); } }),
    el('select', { 'aria-label': '학년도', onchange: (e) => { f.year = +e.target.value; } }, [[0, '학년도 저절로'], ...[year - 1, year, year + 1].map((y) => [y, `${y}학년도`])].map(([v, t]) => el('option', { value: v, selected: v === f.year }, t))),
    button('빼기', () => { files.splice(i, 1); if (!files.length) files.push({ url: '', year: 0 }); rows(); }))),
  files.length < 4 && button('+ 파일 더하기', () => { files.push({ url: '', year: 0 }); rows(); $('.file-row:last-of-type input', box)?.focus(); }));
  rows();
  // 메인 화면에 이미 등록한 일정 링크가 있으면 권합니다
  const near = set.files.length ? [] : kit.links().filter((l) => /학사\s*일정|학교\s*행사|행사\s*일정/.test(l.name) && /(docs|drive)\.google\.com/.test(l.url));
  const save = attempt(async () => {
    const next = await kit.call('/api/admin/school/save', { show: $('input', show).checked, open: $('input', open).checked, title: $('input', title).value, files: files.filter((f) => f.url) });
    if (!kit.open()) return;
    drawSchool(kit, next);
    toast(next.files.some((f) => f.error) ? '저장했습니다. 읽지 못한 파일이 있으니 아래를 확인해 주세요.' : '저장했습니다. 바로 교직원 화면에 나옵니다.');
  });
  $('#view').replaceChildren(
    panel('이번 주 학교', button('저장', save, 'main'), el('p', { class: 'hint' }, '첫 화면의 주요공지 아래에 오늘의 행사를 보여 줍니다. 구글 파일을 고치면 1시간 안에 저절로 바뀝니다. 새 학년도에는 주소만 바꿔 주세요.'), show, open, title,
      el('div', { class: 'field' }, el('span', {}, '학사일정 파일 주소(4개까지)'), box, el('small', {}, '구글 문서, 구글 시트, 드라이브에 올린 한글 파일(hwpx)을 읽습니다. 문서에 탭이 여러 개면 보여 줄 탭을 연 뒤 주소창의 주소를 넣어 주세요.')),
      near.map((l) => button(`'${l.name}' 링크 넣기`, () => { const f = files.find((x) => !x.url) || files[files.push({ url: '', year: 0 }) - 1]; f.url = l.url; rows(); }))),
    set.files.length > 0 && panel('읽은 결과', button('지금 다시 읽기', attempt(async () => { const next = await kit.call('/api/admin/school/read', {}); if (kit.open()) drawSchool(kit, next); toast('다시 읽었습니다.'); })),
      set.show && !data.auto && el('p', { class: 'error' }, '자동으로 새로 읽는 예약이 꺼져 있습니다. 저장을 한 번 눌러 주세요.'),
      data.files.map((f) => el('div', { class: 'row' }, el('div', { class: 'open' }, el('a', { href: f.url, ...external }, f.name || '일정 파일'),
        el('small', {}, f.count ? `행사 ${f.count}개 · ${f.first} ~ ${f.last} · ${when(f.at)} 읽음` : '읽은 행사가 없습니다.'), f.error && el('small', { class: 'status bad' }, `${f.error}${f.count ? ' 마지막으로 읽은 일정을 계속 보여 줍니다.' : ''}`)))),
      el('h3', { class: 'sub' }, '앞으로 2주'), data.soon.length ? el('ul', { class: 'soon' }, data.soon.map((e) => el('li', {}, el('b', {}, sayDay(e.d)), ` ${e.t}`, e.e && el('small', {}, ` ${sayDay(e.e)}까지`)))) : el('p', { class: 'hint' }, '앞으로 2주 동안 등록된 행사가 없습니다.')));
}

// ---------- 나눔 서랍 ----------
const NAME = (p) => p.title || `${p.to}께`, ALL = ['lesson', 'food', 'poll', 'leaf', 'goods', 'tip'];
let pick = '';
export async function shareTab(kit) {
  const data = await load(kit, '/api/admin/share');
  if (kit.open()) drawShare(kit, data);
}
function drawShare(kit, data) {
  const { button, attempt } = kit, items = data.menu.items.map((i) => ({ ...i })), list = el('div');
  const name = kit.field('메뉴 이름', 'name', data.menu.name, { maxlength: 12 }), show = tick('상단 메뉴에 보이기', 'show', data.menu.show !== false);
  const act = (body, done, ask) => attempt(async () => { if (ask && !confirm(ask)) return; const next = await kit.call('/api/admin/share/post', body); if (kit.open()) drawShare(kit, next); toast(done); });
  const rows = () => list.replaceChildren(...items.map((it, i) => {
    const first = data.first.find((f) => f.kind === it.kind), swap = (step) => () => { [items[i], items[i + step]] = [items[i + step], items[i]]; rows(); };
    return el('div', { class: 'file-row' }, el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: it.show, 'aria-label': `${it.name} 보이기`, onchange: (e) => { it.show = e.target.checked; } })),
      el('input', { value: it.name, maxlength: 12, placeholder: first.name, 'aria-label': '서랍 이름', oninput: (e) => { it.name = e.target.value; } }), el('input', { class: 'long', value: it.hint, maxlength: 80, placeholder: first.hint, 'aria-label': '서랍 설명', oninput: (e) => { it.hint = e.target.value; } }),
      icon(`${it.name} 위로`, '▲', swap(-1), i === 0), icon(`${it.name} 아래로`, '▼', swap(1), i === items.length - 1));
  }));
  rows();
  const save = attempt(async () => { const next = await kit.call('/api/admin/share/set', { name: $('input', name).value, show: $('input', show).checked, items }); if (kit.open()) drawShare(kit, next); toast('저장했습니다. 바로 교직원 화면에 나옵니다.'); });
  const nameOf = (k) => data.menu.items.find((i) => i.kind === k).name, posts = ALL.filter((k) => !pick || k === pick).flatMap((k) => data.posts[k].map((p) => ({ kind: k, ...p }))).sort((a, b) => b.at - a.at);
  const read = (p) => {
    const give = (make) => attempt(async () => { await make(p); toast('파일을 받았습니다.'); });
    const d = dialog(NAME(p), el('div', {}, el('p', { class: 'hint' }, `${nameOf(p.kind)} · ${p.name || '익명'} · ${when(p.at)}`), (p.memo || p.text) && el('p', { class: 'pre' }, p.memo || p.text), p.url && el('p', {}, el('a', { href: p.url, ...external }, p.url)),
      p.kind === 'poll' && el('div', {}, el('p', {}, `${p.target} · ${p.total}명 가운데 ${p.count}명 답함 · ${when(p.until)} ${p.closed ? '마감함' : '마감'}`), el('ul', {}, p.options.map((o, i) => el('li', {}, o, p.result && ` ${p.result[i]}명`))), !p.result && el('p', { class: 'hint' }, '이름을 모으지 않는 물음의 결과는 마감 뒤에 나옵니다.'),
        el('div', { class: 'actions' }, p.closed ? [button('엑셀로 받기', give(pollXlsx)), button('한글로 받기', give(pollHwpx))] : button('지금 마감', () => { d.close(); return act({ id: p.id, act: 'close' }, '마감했습니다.', '지금 마감할까요? 다시 열 수 없습니다.')(); }))),
      p.replies?.length > 0 && el('div', {}, el('h3', { class: 'sub' }, '한마디'), p.replies.map((r) => el('div', { class: 'row' }, el('div', { class: 'open' }, r.text, el('small', {}, `${r.name} · ${when(r.at)}`)), button('지우기', () => { d.close(); return act({ reply: r.id }, '한마디를 지웠습니다.', '이 한마디를 지울까요?')(); })))),
      el('div', { class: 'actions' }, button('닫기', () => d.close(), 'main'))));
  };
  $('#view').replaceChildren(
    panel('나눔 서랍', button('저장', save, 'main'), el('p', { class: 'hint' }, '체크를 끄면 그 서랍이 숨겨지고, 글은 그대로 남습니다. 순서는 화살표로 바꿉니다. 이름이나 설명을 비우면 처음 값으로 돌아갑니다.'), show, name, list),
    panel(`올라온 글 ${posts.length}개`, el('select', { class: 'kind-pick', 'aria-label': '서랍 고르기', onchange: (e) => { pick = e.target.value; drawShare(kit, data); } }, el('option', { value: '' }, '모든 서랍'), ALL.map((k) => el('option', { value: k, selected: k === pick }, `${nameOf(k)} ${data.posts[k].length}`))),
      el('p', { class: 'hint' }, '익명으로 쓴 나뭇잎과 이름을 모으지 않는 물음은 누가 썼는지 관리자에게도 나오지 않습니다.'),
      posts.length ? posts.map((p) => el('div', { class: `row ${p.hidden ? 'off' : ''}` }, el('button', { type: 'button', class: 'open', onclick: () => read(p) }, NAME(p), el('small', {}, [nameOf(p.kind), p.name || '익명', when(p.at), p.hidden && '숨김'].filter(Boolean).join(' · '))),
        button(p.hidden ? '보이기' : '숨기기', act({ id: p.id, act: p.hidden ? 'show' : 'hide' }, p.hidden ? '다시 보입니다.' : '숨겼습니다.')), button('삭제', act({ id: p.id, act: 'remove' }, '지웠습니다.', `'${NAME(p)}' 글을 지울까요? 달린 한마디와 의견도 함께 지워지고 되돌릴 수 없습니다.`), 'danger'))) : el('p', { class: 'hint' }, '아직 글이 없습니다.')));
}

// ---------- 업무 도구 ----------
export async function toolsTab(kit) {
  const data = await load(kit, '/api/admin/tools');
  if (kit.open()) drawTools(kit, data);
}
function drawTools(kit, data) {
  const { button, attempt } = kit;
  const save = async (next, done) => { const got = await kit.call('/api/admin/tools/save', { hide: data.hide, check: data.check, ...next }); if (kit.open()) drawTools(kit, got); toast(done); };
  const boxes = TOOLS.map(([k, name]) => tick(name, k, !data.hide.includes(k)));
  // 묶음 하나를 '때 | 할 일' 줄로 고칩니다
  const edit = (key, name) => {
    const text = el('textarea', { name: 'lines', rows: 14 }), times = TIMES.map((t) => t[1]);
    text.value = itemsOf(key, data.check).map(([t, w]) => `${TIMES.find((x) => x[0] === t)?.[1] || t} | ${w}`).join('\n');
    kit.editor(`기본 항목: ${name}`, [el('label', { class: 'field' }, el('span', {}, '한 줄에 하나씩, 때 | 할 일'), text, el('small', {}, `때는 ${times.join(', ')} 가운데 하나로 적습니다.`))], async () => {
      const items = text.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
        const at = l.indexOf('|'), t = TIMES.find((x) => x[1].replace(/\s/g, '') === l.slice(0, at).replace(/\s/g, '')), what = l.slice(at + 1).trim();
        if (at < 0 || !t || !what) throw new Error(`${i + 1}번째 줄을 확인해 주세요. '1주 전 | 자료 인쇄'처럼 적습니다.`);
        return [t[0], what];
      });
      if (items.length > 60) throw new Error('한 묶음에 60개까지 넣을 수 있습니다.');
      await save({ check: { ...data.check, [key]: items } }, '기본 항목을 저장했습니다.');
    });
  };
  $('#view').replaceChildren(
    panel('업무 도구 목록', button('저장', attempt(() => save({ hide: TOOLS.map(([k]) => k).filter((k, i) => !$('input', boxes[i]).checked) }, '저장했습니다. 바로 교직원 화면에 나옵니다.')), 'main'), el('p', { class: 'hint' }, '체크를 끄면 업무 도구 화면의 목록에서 숨겨집니다.'), el('div', { class: 'tool-ticks' }, boxes)),
    panel('행사 점검표의 기본 항목', null, el('p', { class: 'hint' }, '선생님이 고른 종류와 해당 사항에 따라 아래 묶음이 합쳐져 점검표가 됩니다. 우리 학교에 맞게 고쳐 두면 새로 만드는 점검표부터 쓰입니다.'),
      GROUPS.map(([k, name]) => el('div', { class: 'row' }, el('button', { type: 'button', class: 'open', onclick: () => edit(k, name) }, name, el('small', {}, `${itemsOf(k, data.check).length}개${data.check[k] ? ' · 고침' : ''}`)),
        button('고치기', () => edit(k, name)), data.check[k] && button('처음 값으로', attempt(async () => { if (!confirm(`'${name}' 묶음을 처음 값으로 되돌릴까요?`)) return; const check = { ...data.check }; delete check[k]; await save({ check }, '처음 값으로 되돌렸습니다.'); }))))));
}
