// 관리자 화면의 '위급·길잡이'와 '담당자 글' 탭. 저장하면 '게시' 없이 바로 나갑니다.
import { $, COLORS, el, toast } from './common.js?v=20270101j';
import { FAQ, START, URGENT } from './guide-base.js?v=20270101j';
import { sayDay } from './days.js?v=20270101j';

const load = (kit, path) => kit.call(path).catch((e) => { throw e.status === 404 ? new Error('서버 코드가 예전 것입니다. 새 서버 코드를 먼저 배포해 주세요.') : e; });
const panel = (title, tools, ...kids) => el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, title), tools), ...kids);
const lines = (n) => n.value.split('\n').map((l) => l.trim()).filter(Boolean);
const area = (label, value, hint, rows = 12) => { const n = el('textarea', { rows }); n.value = value; return [n, el('label', { class: 'field' }, el('span', {}, label), n, hint && el('small', {}, hint))]; };

// ---------- 위급할 때 한 장과 길잡이 ----------
export async function guideTab(kit) { const data = await load(kit, '/api/admin/guide'); if (kit.open()) drawGuide(kit, data); }
function drawGuide(kit, data) {
  const { button, attempt } = kit, urgent = data.urgent || URGENT, start = data.start || START, faq = data.faq || FAQ;
  const save = async (next, done = '저장했습니다. 바로 교직원 화면에 나옵니다.') => { const got = await kit.call('/api/admin/guide/save', next); if (kit.open()) drawGuide(kit, got); toast(done); };
  const show = (k, label, note) => el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: data.show[k], onchange: async (e) => { const box = e.target; box.disabled = true; try { await save({ show: { ...data.show, [k]: box.checked } }, box.checked ? '교직원 화면에 보입니다.' : '교직원 화면에서 숨겼습니다.'); } catch (x) { box.checked = !box.checked; box.disabled = false; toast(x.message); } } }), el('span', {}, label, el('small', {}, note)));
  const first = (key, what) => data[key] && button('처음 글로', attempt(async () => { if (confirm(`${what}을(를) 처음 글로 되돌릴까요? 고친 내용은 사라집니다.`)) await save({ [key]: null }, '처음 글로 되돌렸습니다.'); }));
  const editCase = (u) => {
    const [box, line] = area('할 일(한 줄에 하나씩, 먼저 할 일부터)', (u?.steps || []).join('\n'), '15줄까지 적을 수 있습니다. 119, 112 같은 번호는 눌러서 전화할 수 있게 나옵니다.');
    kit.editor(u ? '상황 고치기' : '상황 더하기', [kit.field('상황 이름', 'name', u?.name, { required: true, maxlength: 40 }), line, kit.field('색', 'color', u?.color || 'rose', { options: COLORS })], async (f) => {
      const next = { id: u?.id || crypto.randomUUID().slice(0, 8), name: f.name, color: f.color, steps: lines(box) };
      if (next.steps.length > 15) throw new Error('할 일은 15줄까지 적을 수 있습니다.');
      await save({ urgent: u ? urgent.map((x) => (x === u ? next : x)) : [...urgent, next] });
    }, u && urgent.length > 1 && (() => attempt(() => save({ urgent: urgent.filter((x) => x !== u) }, '지웠습니다.'))()));
  };
  const swap = (i, step) => attempt(() => { const next = [...urgent]; [next[i], next[i + step]] = [next[i + step], next[i]]; return save({ urgent: next }, '순서를 바꿨습니다.'); });
  const arrow = (label, sign, onclick, disabled) => el('button', { type: 'button', class: 'icon', 'aria-label': label, disabled, onclick }, sign);
  // '이름 | 내용' 줄로 고치는 것들
  const pairs = (title, key, list, [a, b], label, hint) => () => {
    const [box, line] = area(label, list.map((x) => `${x[a]} | ${x[b]}`).join('\n'), hint);
    kit.editor(title, [line], async () => save({ [key]: lines(box).map((l, i) => { const at = l.indexOf('|'), x = l.slice(0, at).trim(), y = l.slice(at + 1).trim(); if (at < 0 || !x || !y) throw new Error(`${i + 1}번째 줄을 확인해 주세요. 가운데에 | 를 넣어 나눕니다.`); return { [a]: x, [b]: y }; }) }));
  };
  const editStart = () => {
    const [box, line] = area('할 일', start.map((g) => [`[${g.name}]`, ...g.items].join('\n')).join('\n\n'), '[첫날]처럼 대괄호로 묶음을 시작하고, 아래에 할 일을 한 줄씩 적습니다.', 18);
    kit.editor('첫 주에 할 일', [line], async () => {
      const out = [];
      for (const l of lines(box)) { const m = l.match(/^\[(.+)\]$/); if (m) out.push({ name: m[1].trim(), items: [] }); else if (out.length) out.at(-1).items.push(l); else throw new Error('첫 줄에 [첫날]처럼 묶음 이름을 적어 주세요.'); }
      if (!out.some((g) => g.items.length)) throw new Error('할 일을 적어 주세요.');
      await save({ start: out });
    });
  };
  const brief = (list, none) => (list.length ? el('p', {}, list.join(', ')) : el('p', { class: 'hint' }, none));
  $('#view').replaceChildren(
    panel('교직원 화면에 보이기', [button('위급할 때 보기', () => open('guide.html?preview=1#urgent')), button('길잡이 보기', () => open('guide.html?preview=1#new'))],
      show('urgent', '위급할 때 한 장', '상단 메뉴 맨 오른쪽의 \'위급\'입니다. 처음에는 숨겨 둡니다. 보건교사, 학교폭력·안전 담당 선생님이 내용을 확인한 뒤 켜 주세요.'),
      el('label', { class: 'field' }, el('span', {}, '새로 오신 선생님 길잡이'), el('select', { onchange: async (e) => { const box = e.target; box.disabled = true; try { await save({ show: { ...data.show, start: box.value } }, '저장했습니다.'); } catch (x) { box.value = data.show.start; box.disabled = false; toast(x.message); } } }, [['auto', '2~3월과 8~9월에만 보이기'], ['on', '계속 보이기'], ['off', '숨기기']].map(([v, t]) => el('option', { value: v, selected: v === data.show.start }, t))), el('small', {}, '첫 화면 주요공지의 맨 아랫줄에 나옵니다. 기간은 해마다 저절로 적용됩니다.'))),
    panel('학교 연락처', button('고치기', pairs('학교 연락처', 'contacts', data.contacts, ['name', 'tel'], '한 줄에 하나씩, 이름 | 전화번호', '예: 보건실 | 041-000-0000. 로그인한 선생님에게만 보입니다. 개인 휴대전화 번호는 본인에게 물어본 뒤 넣어 주세요.'), 'main'), brief(data.contacts.map((c) => `${c.name} ${c.tel}`), '아직 없습니다. 보건실, 교무실, 행정실, 위클래스, 교육지원청, 가까운 병원 번호를 넣어 두면 눌러서 바로 전화할 수 있습니다.')),
    panel(`위급할 때 할 일 ${urgent.length}가지`, [first('urgent', '위급할 때 할 일'), button('상황 더하기', () => editCase(), 'main')],
      urgent.map((u, i) => el('div', { class: 'row' }, el('button', { type: 'button', class: 'open', onclick: () => editCase(u) }, u.name, el('small', {}, `${u.steps.length}단계 · ${u.steps[0]}`)), arrow(`${u.name} 위로`, '▲', swap(i, -1), i === 0), arrow(`${u.name} 아래로`, '▼', swap(i, 1), i === urgent.length - 1)))),
    panel('길잡이: 첫 주에 할 일', [first('start', '첫 주에 할 일'), button('고치기', editStart, 'main')], start.map((g) => el('p', {}, el('b', {}, g.name), ` ${g.items.length}가지`))),
    panel('길잡이: 어느 부서에 물어볼까요?', button('고치기', pairs('부서별로 하는 일', 'duties', data.duties, ['name', 'text'], '한 줄에 하나씩, 부서 | 하는 일', '예: 교무 | 시간표, 결보강, 나이스 권한'), 'main'), brief(data.duties.map((x) => x.name), '아직 없습니다. 부서별로 맡은 일을 적으면 새로 오신 선생님이 어디에 물어볼지 압니다.')),
    panel(`길잡이: 자주 묻는 것 ${faq.length}가지`, [first('faq', '자주 묻는 것'), button('고치기', pairs('자주 묻는 것', 'faq', faq, ['q', 'a'], '한 줄에 하나씩, 물음 | 답'), 'main')], faq.map((f) => el('p', { class: 'hint' }, f.q))));
}

// ---------- 담당자 글 ----------
export async function postsTab(kit) { const data = await load(kit, '/api/admin/posts'); if (kit.open()) drawPosts(kit, data); }
function drawPosts(kit, data) {
  const { button, attempt } = kit;
  const act = (p, what, done, ask) => attempt(async () => { if (ask && !confirm(ask)) return; const next = await kit.call('/api/admin/posts/act', { id: p.id, act: what }); if (kit.open()) drawPosts(kit, next); toast(done); });
  const info = (p) => [p.dept, p.name, p.kind === 'link' ? `링크 · ${p.groupName || '없어진 묶음이라 안 보임'}` : `공지 · ${p.end < data.today ? `${sayDay(p.end)}에 끝남` : `${sayDay(p.end)}까지`}${p.who === 'dept' ? ' · 그 부서만' : ''}`, p.hidden && '숨김'].filter(Boolean).join(' · ');
  $('#view').replaceChildren(
    panel(`부서 담당자 ${data.writers.length}명`, button('담당자 정하기', () => { location.hash = 'users'; }, 'main'), el('p', { class: 'hint' }, '담당자는 첫 화면의 "부서 글쓰기"에서 자기 부서의 공지사항과 링크를 바로 올립니다. 주요공지와 진로·동아리 묶음에는 올리지 못합니다. 교직원·부서 탭에서 이름을 고르고 "담당자로"를 누르면 됩니다. 권한은 학년도가 끝나는 3월 1일에 저절로 끝납니다.'),
      data.writers.length > 0 && el('p', {}, data.writers.map((w) => `${w.name}(${w.dept || '부서 없음'})`).join(', ')), data.writers.some((w) => !w.dept) && el('p', { class: 'error' }, '부서가 없는 담당자는 글을 올릴 수 없습니다. 부서를 정해 주세요.')),
    panel(`올라온 글 ${data.posts.length}개`, null, el('p', { class: 'hint' }, '끝난 공지는 30일 뒤에 저절로 지워집니다. 담당자가 올리지 못하게 할 묶음은 링크 묶음 탭의 설정에서 정합니다.'),
      data.posts.length ? data.posts.map((p) => el('div', { class: `row ${p.hidden ? 'off' : ''}` }, el('div', { class: 'open' }, p.url ? el('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer' }, p.title) : p.title, el('small', {}, info(p))),
        button(p.hidden ? '보이기' : '숨기기', act(p, p.hidden ? 'show' : 'hide', p.hidden ? '다시 보입니다.' : '숨겼습니다.')), button('삭제', act(p, 'remove', '지웠습니다.', `'${p.title}'을(를) 지울까요? 되돌릴 수 없습니다.`), 'danger'))) : el('p', { class: 'hint' }, '아직 올라온 글이 없습니다.')));
}
