// 관리자 화면의 '오늘일정', '나눔서랍', '업무도구' 탭. 여기서 저장한 것은 '게시'를 누르지 않아도 바로 교직원 화면에 나갑니다.
import { $, COLORS, dialog, el, toast } from './common.js?v=20270101h';
import { GROUPS, TIMES, itemsOf } from './event-base.js?v=20270101h';
import { BUILT, FROM, HELLO, OUTSIDE } from './tool-list.js?v=20270101h';

const DAYS = '일월화수목금토', external = { target: '_blank', rel: 'noopener noreferrer' };
const when = (ms) => new Date(ms).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const sayDay = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일(${DAYS[new Date(d).getUTCDay()]})`;
const load = (kit, path) => kit.call(path).catch((e) => { throw e.status === 404 ? new Error('서버 코드가 예전 것입니다. 새 서버 코드를 먼저 배포해 주세요.') : e; });
const tick = (label, name, checked, props = {}) => el('label', { class: 'check' }, el('input', { type: 'checkbox', name, checked, ...props }), el('span', {}, label));
const lineBox = (label, lines, hint, rows = 14) => { const n = el('textarea', { name: 'lines', rows }); n.value = lines.join('\n'); return [n, el('label', { class: 'field' }, el('span', {}, label), n, hint && el('small', {}, hint))]; };
const splitLines = (n) => n.value.split('\n').map((l) => l.trim()).filter(Boolean);
const panel = (title, tools, ...kids) => el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, title), tools), ...kids);
const icon = (label, sign, onclick, disabled) => el('button', { type: 'button', class: 'icon', 'aria-label': label, disabled, onclick }, sign);

// ---------- 오늘일정 ----------
export async function schoolTab(kit) {
  const data = await load(kit, '/api/admin/school');
  if (kit.open()) drawSchool(kit, data);
}
function drawSchool(kit, data) {
  const { set } = data, { button, attempt } = kit, year = +data.today.slice(0, 4), schoolYear = year - (+data.today.slice(5, 7) < 3 ? 1 : 0), files = set.files.length ? set.files.map((f) => ({ ...f })) : [{ url: '', year: 0 }];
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
    panel('오늘일정·월간일정', button('저장', save, 'main'), el('p', { class: 'hint' }, '첫 화면의 오늘일정과 월간일정 메뉴가 함께 쓰는 일정 문서입니다. 선생님이 문서를 고치면 10분 안에, 월간일정을 열면 바로 바뀝니다. 새 학년도에는 주소만 바꿔 주세요.'), show, open, title,
      el('div', { class: 'field' }, el('span', {}, '학사일정 파일 주소(4개까지)'), box, el('small', {}, '구글 문서, 구글 시트, 드라이브에 올린 한글 파일(hwpx)을 읽습니다. 문서에 탭이 여러 개면 보여 줄 탭을 연 뒤 주소창의 주소를 넣어 주세요.')),
      near.map((l) => button(`'${l.name}' 링크 넣기`, () => { const f = files.find((x) => !x.url) || files[files.push({ url: '', year: 0 }) - 1]; f.url = l.url; rows(); }))),
    set.files.length > 0 && panel('읽은 결과', button('지금 다시 읽기', attempt(async () => { const next = await kit.call('/api/admin/school/read', {}); if (kit.open()) drawSchool(kit, next); toast('다시 읽었습니다.'); })),
      set.show && !data.auto && el('p', { class: 'error' }, '자동으로 새로 읽는 예약이 꺼져 있습니다. 저장을 한 번 눌러 주세요.'),
      data.files.map((f) => el('div', { class: 'row' }, el('div', { class: 'open' }, el('a', { href: f.url, ...external }, f.name || '일정 파일'),
        el('small', {}, f.count ? `행사 ${f.count}개 · ${f.first} ~ ${f.last} · ${when(f.at)} 읽음` : '읽은 행사가 없습니다.'), f.error && el('small', { class: 'status bad' }, `${f.error}${f.count ? ' 마지막으로 읽은 일정을 계속 보여 줍니다.' : ''}`)))),
      data.past?.length > 0 && el('div', { class: 'row' }, el('div', { class: 'open' }, '따로 간직한 지난 달', el('small', {}, `${data.past.map((m) => `${m.slice(0, 4)}년 ${+m.slice(5)}월`).join(', ')} · 문서에서 지워도 월간일정에는 남습니다.`)), button('비우기', attempt(async () => { if (!confirm('간직한 지난 달 일정을 모두 지울까요? 문서에 남아 있는 달은 그대로 나옵니다.')) return; const next = await kit.call('/api/admin/school/read', { forget: true }); if (kit.open()) drawSchool(kit, next); toast('비웠습니다.'); }))),
      el('div', { class: 'row' }, el('div', { class: 'open' }, '지난해 일정 불러오기', el('small', {}, '지난해 문서를 한 번 읽어 월간일정의 "지난해 이맘때"에 넣습니다. 문서를 계속 읽지는 않습니다.')), button('불러오기', () => kit.editor('지난해 일정 불러오기', [
        kit.field('지난해 일정 문서 주소', 'url', '', { type: 'url', required: true, placeholder: 'https://docs.google.com/…' }, '구글 문서, 구글 시트, 드라이브의 한글 파일(hwpx)을 읽습니다. 탭이 여러 개면 일정 탭을 연 뒤 주소를 넣어 주세요.'),
        kit.field('학년도', 'year', String(schoolYear - 1), { options: [schoolYear - 1, schoolYear].map((y) => [String(y), `${y}학년도`]) })], async (f) => { const next = await kit.call('/api/admin/school/past', f); if (kit.open()) drawSchool(kit, next); toast(`지난 일정 ${next.count}개를 넣었습니다.`); }))),
      el('h3', { class: 'sub' }, '앞으로 2주'), data.soon.length ? el('ul', { class: 'soon' }, data.soon.map((e) => el('li', {}, el('b', {}, sayDay(e.d)), ` ${e.t}`, e.e && el('small', {}, ` ${sayDay(e.e)}까지`)))) : el('p', { class: 'hint' }, '앞으로 2주 동안 등록된 행사가 없습니다.')));
}

// ---------- 나눔서랍 ----------
const NAME = (p) => p.title || `${p.to}께`, ALL = ['lesson', 'food', 'poll', 'leaf', 'goods', 'tip'];
const PICKS = [['subject', '수업 나눔의 교과'], ['grade', '수업 나눔의 학년'], ['menu', '맛집 나눔의 종류'], ['use', '맛집 나눔의 어울리는 자리'], ['way', '물품 나눔의 방식'], ['area', '업무 꿀팁의 분야']];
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
  const send = async (extra) => { const next = await kit.call('/api/admin/share/set', { name: $('input', name).value, show: $('input', show).checked, items, ...extra }); if (kit.open()) drawShare(kit, next); toast('저장했습니다. 바로 교직원 화면에 나옵니다.'); }, save = attempt(() => send());
  const editPick = (key, label) => {
    const [box, line] = lineBox('한 줄에 하나씩', data.picks[key], '30개까지 넣을 수 있습니다. 모두 지우고 저장하면 처음 값으로 돌아갑니다. 이미 올라온 글의 보기는 바뀌지 않습니다.');
    kit.editor(`고르는 보기: ${label}`, [line], async () => { const all = splitLines(box); if (all.length > 30) throw new Error('30개까지 넣을 수 있습니다.'); if (all.some((v) => v.length > 20)) throw new Error('보기 하나는 20자까지 적을 수 있습니다.'); await send({ picks: { ...data.picks, [key]: all } }); });
  };
  const nameOf = (k) => data.menu.items.find((i) => i.kind === k).name, posts = ALL.filter((k) => !pick || k === pick).flatMap((k) => data.posts[k].map((p) => ({ kind: k, ...p }))).sort((a, b) => b.at - a.at);
  const read = (p) => {
    const give = (make) => attempt(async () => { await (await import('./poll.js?v=20270101h'))[make](p); toast('파일을 받았습니다.'); });
    const d = dialog(NAME(p), el('div', {}, el('p', { class: 'hint' }, `${nameOf(p.kind)} · ${p.name || '익명'} · ${when(p.at)}`), (p.memo || p.text) && el('p', { class: 'pre' }, p.memo || p.text), p.url && el('p', {}, el('a', { href: p.url, ...external }, p.url)),
      p.kind === 'poll' && el('div', {}, el('p', {}, `${p.target} · ${p.total}명 가운데 ${p.count}명 답함 · ${when(p.until)} ${p.closed ? '마감함' : '마감'}`), el('ul', {}, p.options.map((o, i) => el('li', {}, o, p.result && ` ${p.result[i]}명`))), !p.result && el('p', { class: 'hint' }, '이름을 모으지 않는 물음의 결과는 마감 뒤에 나옵니다.'),
        el('div', { class: 'actions' }, p.closed ? [button('엑셀로 받기', give('pollXlsx')), button('한글로 받기', give('pollHwpx'))] : button('지금 마감', () => { d.close(); return act({ id: p.id, act: 'close' }, '마감했습니다.', '지금 마감할까요? 다시 열 수 없습니다.')(); }))),
      p.replies?.length > 0 && el('div', {}, el('h3', { class: 'sub' }, '한마디'), p.replies.map((r) => el('div', { class: 'row' }, el('div', { class: 'open' }, r.text, el('small', {}, `${r.name} · ${when(r.at)}`)), button('지우기', () => { d.close(); return act({ reply: r.id }, '한마디를 지웠습니다.', '이 한마디를 지울까요?')(); })))),
      el('div', { class: 'actions' }, button('닫기', () => d.close(), 'main'))));
  };
  $('#view').replaceChildren(...[
    panel('나눔서랍', button('저장', save, 'main'), el('p', { class: 'hint' }, '체크를 끄면 그 서랍이 숨겨지고, 글은 그대로 남습니다. 순서는 화살표로 바꿉니다. 이름이나 설명을 비우면 처음 값으로 돌아갑니다.'), show, name, list),
    data.picks && panel('글을 쓸 때 고르는 보기', null, el('p', { class: 'hint' }, '선생님이 글을 올릴 때 고르는 항목입니다. 우리 학교에 맞게 바꿉니다.'), PICKS.map(([k, label]) => el('div', { class: 'row' }, el('button', { type: 'button', class: 'open', onclick: () => editPick(k, label) }, label, el('small', {}, data.picks[k].join(', '))), button('고치기', () => editPick(k, label))))),
    panel(`올라온 글 ${posts.length}개`, el('select', { class: 'kind-pick', 'aria-label': '서랍 고르기', onchange: (e) => { pick = e.target.value; drawShare(kit, data); } }, el('option', { value: '' }, '모든 서랍'), ALL.map((k) => el('option', { value: k, selected: k === pick }, `${nameOf(k)} ${data.posts[k].length}`))),
      el('p', { class: 'hint' }, '익명으로 쓴 나뭇잎과 이름을 모으지 않는 물음은 누가 썼는지 관리자에게도 나오지 않습니다.'),
      posts.length ? posts.map((p) => el('div', { class: `row ${p.hidden ? 'off' : ''}` }, el('button', { type: 'button', class: 'open', onclick: () => read(p) }, NAME(p), el('small', {}, [nameOf(p.kind), p.name || '익명', when(p.at), p.hidden && '숨김'].filter(Boolean).join(' · '))),
        button(p.hidden ? '보이기' : '숨기기', act({ id: p.id, act: p.hidden ? 'show' : 'hide' }, p.hidden ? '다시 보입니다.' : '숨겼습니다.')), button('삭제', act({ id: p.id, act: 'remove' }, '지웠습니다.', `'${NAME(p)}' 글을 지울까요? 달린 한마디와 의견도 함께 지워지고 되돌릴 수 없습니다.`), 'danger'))) : el('p', { class: 'hint' }, '아직 글이 없습니다.'))].filter(Boolean));
}

// ---------- 업무도구 ----------
export async function toolsTab(kit) {
  const data = await load(kit, '/api/admin/tools');
  if (!data.names) throw new Error('서버 코드가 예전 것입니다. 새 서버 코드를 먼저 배포해 주세요.');
  if (kit.open()) drawTools(kit, data);
}
function drawTools(kit, data) {
  const { button, attempt } = kit, saved = '저장했습니다. 바로 교직원 화면에 나옵니다.';
  const save = async (next, done = saved) => { const got = await kit.call('/api/admin/tools/save', { ...data, ...next }); if (kit.open()) drawTools(kit, got); toast(done); };
  // 우리 학교 도구: 숨기기, 이름, 설명
  const rows = BUILT.map((t) => ({ t, on: el('input', { type: 'checkbox', checked: !data.hide.includes(t.id), 'aria-label': `${t.name} 보이기` }), name: el('input', { value: data.names[t.id]?.name || '', maxlength: 40, placeholder: t.name, 'aria-label': `${t.name} 이름` }), hint: el('input', { class: 'long', value: data.names[t.id]?.hint || '', maxlength: 120, placeholder: t.hint, 'aria-label': `${t.name} 설명` }) }));
  const saveBuilt = attempt(() => save({ hide: [...data.hide.filter((k) => !BUILT.some((t) => t.id === k)), ...rows.filter((r) => !r.on.checked).map((r) => r.t.id)], names: Object.fromEntries(rows.map((r) => [r.t.id, { name: r.name.value, hint: r.hint.value }])) }));
  // 외부 도구: 처음 고칠 때 처음 값을 옮겨 적고, 그 뒤로는 저장한 목록만 씁니다
  const outer = (data.outside || OUTSIDE).map((t) => ({ ...t, hidden: !!t.hidden || data.hide.includes(t.id) })), putOuter = (list, done) => save({ outside: list, hide: data.hide.filter((k) => BUILT.some((t) => t.id === k)) }, done);
  const editOuter = (t) => kit.editor(t ? '외부 도구 고치기' : '외부 도구 더하기', [
    kit.field('이름', 'name', t?.name, { required: true, maxlength: 40 }), kit.field('설명', 'hint', t?.hint, { maxlength: 120 }), kit.field('주소', 'url', t?.url, { type: 'url', required: true, placeholder: 'https://' }),
    kit.field('색', 'color', t?.color || 'sage', { options: COLORS }), tick('교직원 화면에서 숨기기', 'hidden', t?.hidden)], async (f) => {
    const next = { id: t?.id || crypto.randomUUID().slice(0, 8), name: f.name.trim(), hint: f.hint.trim(), url: f.url.trim(), color: f.color, hidden: !!f.hidden };
    if (!next.name) throw new Error('이름을 입력해 주세요.');
    if (!/^https?:\/\//.test(next.url)) throw new Error('https://로 시작하는 주소를 입력해 주세요.');
    await putOuter(t ? outer.map((x) => (x === t ? next : x)) : [...outer, next]);
  }, t && (() => attempt(() => putOuter(outer.filter((x) => x !== t), '지웠습니다.'))()));
  const swap = (i, step) => attempt(() => { const next = [...outer]; [next[i], next[i + step]] = [next[i + step], next[i]]; return putOuter(next); });
  // 가정통신문: 보내는 이와 달마다의 인사
  const editLetter = () => {
    const [box, line] = lineBox('달마다의 인사(1월부터 12줄)', HELLO.map((h, i) => data.letter.hello[i] || h), '"안녕하세요?" 다음에 들어갑니다. 한 줄에 한 달씩, 12줄로 적습니다.', 12);
    kit.editor('가정통신문 문구', [kit.field('보내는 이', 'from', data.letter.from, { maxlength: 40, placeholder: FROM }, "'학교장'으로 끝나게 적어야 한글 파일의 맨 아래 큰 글씨 자리에 들어갑니다."), line], async (f) => {
      const all = splitLines(box);
      if (all.length !== 12) throw new Error(`열두 달을 한 줄씩 적어 주세요. 지금 ${all.length}줄입니다.`);
      if (all.some((h) => h.length > 40)) throw new Error('인사 한 줄은 40자까지 적을 수 있습니다.');
      await save({ letter: { from: f.from, hello: all.map((h, i) => (h === HELLO[i] ? '' : h)) } });
    });
  };
  // 점검표 묶음 하나를 '때 | 할 일' 줄로 고칩니다
  const edit = (key, name) => {
    const [box, line] = lineBox('한 줄에 하나씩, 때 | 할 일', itemsOf(key, data.check).map(([t, w]) => `${TIMES.find((x) => x[0] === t)?.[1] || t} | ${w}`), `때는 ${TIMES.map((t) => t[1]).join(', ')} 가운데 하나로 적습니다.`);
    kit.editor(`기본 항목: ${name}`, [line], async () => {
      const items = splitLines(box).map((l, i) => {
        const at = l.indexOf('|'), t = TIMES.find((x) => x[1].replace(/\s/g, '') === l.slice(0, at).replace(/\s/g, '')), what = l.slice(at + 1).trim();
        if (at < 0 || !t || !what) throw new Error(`${i + 1}번째 줄을 확인해 주세요. '1주 전 | 자료 인쇄'처럼 적습니다.`);
        return [t[0], what];
      });
      if (items.length > 60) throw new Error('한 묶음에 60개까지 넣을 수 있습니다.');
      await save({ check: { ...data.check, [key]: items } }, '기본 항목을 저장했습니다.');
    });
  };
  $('#view').replaceChildren(
    panel('우리 학교 도구', button('저장', saveBuilt, 'main'), el('p', { class: 'hint' }, '체크를 끄면 업무도구 화면에서 숨겨집니다. 이름과 설명을 비우면 흐리게 보이는 처음 값이 나옵니다.'), rows.map((r) => el('div', { class: 'file-row' }, el('label', { class: 'check' }, r.on), r.name, r.hint))),
    panel('외부 도구', [data.outside && button('처음 값으로', attempt(async () => { if (confirm('외부 도구를 처음 목록으로 되돌릴까요? 더하거나 고친 내용은 사라집니다.')) await save({ outside: null, hide: data.hide.filter((k) => BUILT.some((t) => t.id === k)) }, '처음 값으로 되돌렸습니다.'); })), button('외부 도구 더하기', () => editOuter(), 'main')],
      el('p', { class: 'hint' }, '이름을 누르면 주소와 설명을 고치거나 지웁니다. 순서는 화살표로 바꿉니다.'),
      outer.length ? outer.map((t, i) => el('div', { class: `row ${t.hidden ? 'off' : ''}` }, el('button', { type: 'button', class: 'open', onclick: () => editOuter(t) }, t.name, el('small', {}, `${t.hidden ? '숨김 · ' : ''}${t.url}`)), icon(`${t.name} 위로`, '▲', swap(i, -1), i === 0), icon(`${t.name} 아래로`, '▼', swap(i, 1), i === outer.length - 1))) : el('p', { class: 'hint' }, '등록한 외부 도구가 없습니다.')),
    panel('가정통신문 초안의 문구', button('고치기', editLetter), el('p', { class: 'hint' }, `보내는 이: ${data.letter.from || FROM}`)),
    panel('행사 점검표의 기본 항목', null, el('p', { class: 'hint' }, '선생님이 고른 종류와 해당 사항에 따라 아래 묶음이 합쳐져 점검표가 됩니다. 우리 학교에 맞게 고쳐 두면 새로 만드는 점검표부터 쓰입니다.'),
      GROUPS.map(([k, name]) => el('div', { class: 'row' }, el('button', { type: 'button', class: 'open', onclick: () => edit(k, name) }, name, el('small', {}, `${itemsOf(k, data.check).length}개${data.check[k] ? ' · 고침' : ''}`)),
        button('고치기', () => edit(k, name)), data.check[k] && button('처음 값으로', attempt(async () => { if (!confirm(`'${name}' 묶음을 처음 값으로 되돌릴까요?`)) return; const check = { ...data.check }; delete check[k]; await save({ check }, '처음 값으로 되돌렸습니다.'); }))))));
}
