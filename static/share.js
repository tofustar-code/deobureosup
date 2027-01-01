// 나눔서랍: 수업 나눔, 맛집 나눔, 간단 의견 묻기, 고마워요 나뭇잎, 물품 나눔, 업무 꿀팁.
// 서랍의 이름과 순서, 보이기는 관리자 화면의 '나눔서랍' 탭에서 정합니다.
import { $, api, dialog, dressSite, el, loadView, onReturn, preview, session, setupAccount, toast } from './common.js?v=20270101i';
import { PER_TREE, drawTree } from './tree.js?v=20270101i';

const COLOR = { lesson: 'sage', food: 'peach', poll: 'sky', leaf: 'mint', goods: 'butter', tip: 'lilac' };
const external = { target: '_blank', rel: 'noopener noreferrer' };
const view = $('#view'), narrow = matchMedia('(max-width: 640px)');
let data = null, now = '', find = {}, tree = 0, asList = false, fresh = '';

const day = (ms) => new Date(ms).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' });
const time = (ms) => new Date(ms).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' });
const rate = (n, all) => (all ? `${((n / all) * 100).toFixed(1)}%` : '0.0%');
const sir = (name) => name || '익명';
const btn = (label, onclick, cls = '', props = {}) => el('button', { type: 'button', class: `btn ${cls}`, onclick, ...props }, label);

// 보내는 동안 단추를 잠가 두 번 눌리지 않게 합니다. 서버는 늘 바뀐 목록 전체를 돌려줍니다.
async function send(path, body, button) {
  if (preview) throw new Error('미리보기에서는 글을 쓸 수 없습니다.');
  if (button) button.disabled = true;
  const had = new Set(data.posts.leaf.map((l) => l.id));
  try {
    data = await api(`/api/${path}`, body);
    fresh = data.posts.leaf.find((l) => !had.has(l.id))?.id || '';
    if (fresh) tree = 0;
    draw();
  } finally { if (button) button.disabled = false; }
}
const act = (path, body, done, ask) => async (e) => {
  if (ask && !confirm(ask)) return;
  try { await send(path, body, e?.currentTarget); if (done) toast(done); } catch (err) { toast(err.message); }
};

// ---------- 글쓰기 창 ----------
const field = (label, node, hint) => el('label', { class: 'field' }, el('span', {}, label), node, hint && el('small', {}, hint));
const input = (name, value = '', props = {}) => el('input', { name, value, autocomplete: 'off', ...props });
const area = (name, value = '', props = {}) => { const n = el('textarea', { name, rows: 4, ...props }); n.value = value; return n; };
const select = (name, key, value) => el('select', { name }, (value && !data.picks[key].includes(value) ? [value, ...data.picks[key]] : data.picks[key]).map((o) => el('option', { value: o, selected: o === value }, o)));
const tick = (name, label, small, checked) => el('label', { class: 'check' }, el('input', { type: 'checkbox', name, checked }), el('span', {}, label, small && el('small', {}, small)));
function form(title, fields, read, path, label = '올리기') {
  const error = el('p', { class: 'error', role: 'alert', hidden: true }), submit = el('button', { class: 'btn main' }, label);
  const f = el('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      error.hidden = true;
      try { await send(path, read(Object.fromEntries(new FormData(f)), f), submit); d.close(); } catch (err) { error.textContent = err.message; error.hidden = false; }
    },
  }, fields, error, el('div', { class: 'actions' }, btn('취소', () => d.close()), submit));
  const d = dialog(title, f);
  return d;
}
const URL_HINT = '파일을 올리는 대신 자료가 있는 주소를 붙여 넣습니다. 받는 분이 볼 수 있는 링크인지 확인해 주세요.';
const WRITE = {
  lesson: (p) => form(p ? '수업 나눔 고치기' : '수업 나눔 쓰기', [
    field('수업 이름', input('title', p?.title, { required: true, maxlength: 60, placeholder: '예: 시로 쓰는 자기소개' })),
    el('div', { class: 'two' }, field('교과', select('subject', 'subject', p?.subject)), field('학년', select('grade', 'grade', p?.grade || '모든 학년'))),
    field('자료 링크', input('url', p?.url, { type: 'url', required: true, placeholder: 'https://' }), URL_HINT),
    field('소개(선택)', area('memo', p?.memo, { maxlength: 500, placeholder: '어떤 점이 좋았는지, 몇 차시인지 적어 주세요.' })),
  ], (f) => ({ kind: 'lesson', id: p?.id, ...f }), 'share/add', p ? '고치기' : '올리기'),
  food: (p) => form(p ? '맛집 나눔 고치기' : '맛집 나눔 쓰기', [
    field('가게 이름', input('title', p?.title, { required: true, maxlength: 60 })),
    el('div', { class: 'two' }, field('종류', select('menu', 'menu', p?.menu)), field('어울리는 자리', select('use', 'use', p?.use))),
    el('div', { class: 'two' }, field('동네(선택)', input('place', p?.place, { maxlength: 40, placeholder: '예: 신부동' })), field('한 사람 값(선택)', input('price', p?.price, { maxlength: 30, placeholder: '예: 1만 원대' }))),
    field('지도 링크(선택)', input('url', p?.url, { type: 'url', placeholder: 'https://' }), '네이버 지도나 카카오맵에서 공유를 눌러 주소를 복사합니다.'),
    field('추천하는 까닭(선택)', area('memo', p?.memo, { maxlength: 500, placeholder: '추천 메뉴, 방이 있는지, 주차, 예약' })),
  ], (f) => ({ kind: 'food', id: p?.id, ...f }), 'share/add', p ? '고치기' : '올리기'),
  goods: (p) => form(p ? '물품 나눔 고치기' : '물품 나눔 쓰기', [
    field('무엇을 하실 건가요?', select('way', 'way', p?.way)),
    field('물품 이름', input('title', p?.title, { required: true, maxlength: 60, placeholder: '예: 보드게임 5세트' })),
    field('자세한 내용(선택)', area('memo', p?.memo, { maxlength: 500, placeholder: '상태, 수량, 찾아갈 곳, 돌려받을 날' })),
  ], (f) => ({ kind: 'goods', id: p?.id, ...f }), 'share/add', p ? '고치기' : '올리기'),
  tip: (p) => form(p ? '업무 꿀팁 고치기' : '업무 꿀팁 쓰기', [
    field('제목', input('title', p?.title, { required: true, maxlength: 60, placeholder: '예: 나이스 출결 한 번에 입력하기' })),
    field('분야', select('area', 'area', p?.area)),
    field('방법', area('memo', p?.memo, { required: true, rows: 8, maxlength: 1500 }), '비밀번호나 학생 이름은 적지 마세요.'),
    field('참고 링크(선택)', input('url', p?.url, { type: 'url', placeholder: 'https://' })),
  ], (f) => ({ kind: 'tip', id: p?.id, ...f }), 'share/add', p ? '고치기' : '올리기'),
  leaf: () => form('고마운 한 줄 쓰기', [
    field('누구에게', input('to', '', { required: true, maxlength: 20, list: 'names', placeholder: '이름을 적거나 골라 주세요' }), '나뭇잎에 보이는 이름입니다. "3학년부"처럼 적어도 됩니다.'),
    el('datalist', { id: 'names' }, data.people.map((u) => el('option', { value: u.name }, u.dept))),
    field('고마운 마음', area('text', '', { required: true, maxlength: 300, placeholder: '예: 어제 보강을 바꿔 주셔서 큰 힘이 되었습니다.' })),
    tick('secret', '익명으로 남기기', '받는 분과 관리자 화면에 이름이 나오지 않고, 쓴 시각도 남지 않습니다.'),
  ], (f) => ({ kind: 'leaf', to: f.to, text: f.text, secret: !!f.secret }), 'share/add', '잎 달기'),
  poll: () => {
    const soon = new Date(Date.now() + 9 * 36e5 + 3 * 864e5).toISOString().slice(0, 10), box = el('div', { class: 'opts' });
    const add = (v = '', focus) => {
      if (box.children.length >= 10) return toast('보기는 10개까지 넣을 수 있습니다.');
      const n = el('input', { maxlength: 60, value: v, 'aria-label': '보기', placeholder: `보기 ${box.children.length + 1}` }), row = el('div', {}, n, btn('빼기', () => { if (box.children.length > 2) row.remove(); else n.value = ''; }, 'small'));
      n.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add('', true); } });
      box.append(row);
      if (focus) n.focus();
    };
    add(); add(); add();
    const depts = [...new Set(data.people.map((u) => u.dept).filter(Boolean))].sort(), boxes = (name, list) => el('div', { class: 'who' }, list.map(([v, t, s]) => el('label', {}, el('input', { type: 'checkbox', name, value: v }), el('span', {}, t), s && el('small', {}, s))));
    const byDept = boxes('dept', depts.map((d) => [d, d, `${data.people.filter((u) => u.dept === d).length}명`])), byName = boxes('who', data.people.map((u) => [u.id, u.name, u.dept]));
    byDept.hidden = byName.hidden = true;
    const radio = (v, t) => el('label', {}, el('input', { type: 'radio', name: 'type', value: v, checked: v === 'all', onchange: () => { byDept.hidden = v !== 'dept'; byName.hidden = v !== 'pick'; } }), el('span', {}, t));
    form('의견 묻기', [
      field('물을 내용', input('title', '', { required: true, maxlength: 100, placeholder: '예: 연수 날짜는 언제가 좋으세요?' })),
      field('설명(선택)', area('memo', '', { rows: 2, maxlength: 500 })),
      el('div', { class: 'field' }, el('span', {}, '보기'), box, btn('+ 보기 더하기', () => add('', true), 'small add')),
      el('fieldset', { class: 'field pick-to' }, el('legend', {}, '대상'), el('div', { class: 'radios' }, radio('all', `모든 교직원 ${data.people.length}명`), depts.length ? radio('dept', '부서로 고르기') : null, radio('pick', '직접 고르기')), byDept, byName),
      el('div', { class: 'two' }, field('마감 날짜', input('date', soon, { type: 'date', required: true })), field('마감 시각', input('time', '17:00', { type: 'time', required: true }))),
      tick('multi', '여러 개 고를 수 있게 하기'),
      tick('note', '한마디도 함께 받기'),
      tick('named', '누가 골랐는지 이름 모으기', '체크하지 않으면 이름을 저장하지 않고, 결과는 마감 뒤에만 나옵니다. 체크하면 만든 사람과 관리자가 이름을 볼 수 있다고 답하는 분께 알립니다.'),
    ], (f, node) => {
      const of = [...node.querySelectorAll(f.type === 'dept' ? '[name=dept]:checked' : '[name=who]:checked')].map((n) => n.value);
      return { kind: 'poll', title: f.title, memo: f.memo, options: [...box.querySelectorAll('input')].map((n) => n.value.trim()).filter(Boolean), multi: !!f.multi, note: !!f.note, named: !!f.named, target: { type: f.type, of: f.type === 'all' ? [] : of }, until: `${f.date}T${f.time}` };
    }, 'share/add', '묻기').classList.add('wide');
  },
};

// ---------- 글 카드 ----------
const SAY = { lesson: ['써 봤어요', '써 본 느낌이나 바꿔 본 점을 남겨 주세요.'], food: ['가 봤어요', '다녀온 느낌을 남겨 주세요.'], goods: ['연락하기', '필요한 수량이나 찾아갈 때를 남겨 주세요.'], tip: ['도움됐어요', '고마움이나 덧붙일 방법을 남겨 주세요.'] };
const tagsOf = { lesson: (p) => [p.subject, p.grade], food: (p) => [p.menu, p.use, p.place, p.price], goods: (p) => [p.way, p.done && '마침'], tip: (p) => [p.area] };
const LINK = { lesson: '자료 열기', food: '지도 보기', tip: '참고 링크' };
function says(id) {
  const box = el('div'), say = el('input', { maxlength: 200, 'aria-label': '한마디', required: true });
  const paint = () => {
    const p = data.posts[now].find((x) => x.id === id);
    if (!p) return d.close();
    say.placeholder = SAY[p.kind][1];
    box.replaceChildren(p.replies.length ? el('ul', { class: 'says' }, p.replies.map((r) => el('li', {}, el('p', {}, r.text), el('small', {}, `${r.name} · ${day(r.at)}`), r.mine && btn('지우기', async (e) => { try { await send('share/unsay', { id: r.id }, e.currentTarget); paint(); } catch (err) { toast(err.message); } }, 'small')))) : el('p', { class: 'hint' }, '아직 남긴 한마디가 없습니다.'));
  };
  const f = el('form', { class: 'say-form', onsubmit: async (e) => { e.preventDefault(); try { await send('share/say', { id, text: say.value }, $('button', f)); say.value = ''; paint(); } catch (err) { toast(err.message); } } }, say, el('button', { class: 'btn main' }, '남기기'));
  const d = dialog(data.posts[now].find((x) => x.id === id).title, el('div', {}, box, f, el('div', { class: 'actions' }, btn('닫기', () => d.close()))));
  paint();
}
function card(p) {
  const [label] = SAY[p.kind], last = p.replies.slice(-2);
  return el('article', { class: `post${p.done ? ' done' : ''}` },
    el('div', { class: 'tags' }, tagsOf[p.kind](p).filter(Boolean).map((t) => el('span', {}, t))),
    el('h3', {}, p.title), p.memo && el('p', { class: 'memo' }, p.memo),
    last.length > 0 && el('ul', { class: 'last' }, last.map((r) => el('li', {}, el('b', {}, r.name), ` ${r.text}`))),
    el('div', { class: 'post-foot' }, el('small', {}, `${sir(p.name)} · ${day(p.at)}`),
      p.url && el('a', { class: 'btn small', href: p.url, ...external }, LINK[p.kind]),
      btn(p.replies.length ? `${label} ${p.replies.length}` : label, () => says(p.id), 'small main'),
      p.mine && p.kind === 'goods' && btn(p.done ? '다시 열기' : '마침', act('share/done', { id: p.id, done: !p.done }), 'small'),
      p.mine && btn('고치기', () => WRITE[p.kind](p), 'small'),
      p.mine && btn('지우기', act('share/remove', { id: p.id }, '지웠습니다.', '이 글과 달린 한마디를 지울까요?'), 'small')));
}
const FILTER = { lesson: ['subject', 'grade'], food: ['menu', 'use'], goods: ['way'], tip: ['area'] }, NAMES = { subject: '교과', grade: '학년', menu: '종류', use: '자리', way: '구분', area: '분야' };
function cards(kind) {
  const all = data.posts[kind], f = (find[kind] ||= {}), box = el('div', { class: 'posts' });
  const paint = () => {
    const word = (f.word || '').replace(/\s/g, '').toLowerCase();
    const list = all.filter((p) => FILTER[kind].every((k) => !f[k] || p[k] === f[k] || (k === 'grade' && p[k] === '모든 학년')) && (!word || [p.title, p.memo, p.name, p.place].join(' ').replace(/\s/g, '').toLowerCase().includes(word)));
    if (kind === 'goods') list.sort((a, b) => a.done - b.done);
    box.replaceChildren(...(list.length ? list.map(card) : [el('p', { class: 'empty' }, all.length ? '찾는 글이 없습니다. 조건을 바꿔 보세요.' : '아직 나눈 글이 없습니다. 첫 글을 남겨 보세요.')]));
  };
  paint();
  return [all.length > 0 && el('div', { class: 'filter' }, FILTER[kind].map((k) => el('select', { 'aria-label': NAMES[k], onchange: (e) => { f[k] = e.target.value; paint(); } }, el('option', { value: '' }, `${NAMES[k]} 모두`), data.picks[k].map((o) => el('option', { value: o, selected: f[k] === o }, o)))),
    el('input', { type: 'search', placeholder: '낱말로 찾기', 'aria-label': '낱말로 찾기', value: f.word || '', oninput: (e) => { f.word = e.target.value; paint(); } })), box];
}

// ---------- 의견 묻기 ----------
const again = new Set(); // 다시 고르려고 연 물음
function poll(p) {
  const open = !p.closed, answer = open && p.asked && (!p.my || again.has(p.id)), body = [];
  if (answer) {
    const note = p.note && el('input', { class: 'note', maxlength: 200, placeholder: '한마디(선택)', 'aria-label': '한마디', value: p.my?.text || '' });
    const f = el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        const picks = [...f.querySelectorAll('[name=pick]:checked')].map((n) => +n.value);
        if (!picks.length) return toast(p.multi ? '하나 이상 골라 주세요.' : '하나를 골라 주세요.');
        try { again.delete(p.id); await send('share/vote', { id: p.id, picks, text: note ? note.value : '' }, $('button', f)); toast('의견을 보냈습니다. 마감 전에는 다시 고를 수 있습니다.'); } catch (err) { toast(err.message); }
      },
    }, el('div', { class: 'choices' }, p.options.map((o, i) => el('label', {}, el('input', { type: p.multi ? 'checkbox' : 'radio', name: 'pick', value: i, checked: !!p.my?.picks.includes(i) }), el('span', {}, o)))),
    note, el('p', { class: 'hint' }, `${p.multi ? '여러 개 고를 수 있습니다. ' : ''}${p.named ? '고른 사람의 이름이 만든 분과 관리자에게 보입니다.' : '이름은 저장하지 않습니다. 결과는 마감 뒤에 나옵니다.'}`), el('button', { class: 'btn main' }, '의견 보내기'));
    body.push(f);
  } else if (p.result) body.push(el('ul', { class: 'bars' }, p.options.map((o, i) => el('li', { class: p.my?.picks.includes(i) ? 'mine' : null }, el('span', {}, o), el('b', {}, `${p.result[i]}명 (${rate(p.result[i], p.count)})`), el('meter', { min: 0, max: Math.max(1, p.count), value: String(p.result[i]) }), p.who?.[i].length > 0 && el('small', {}, p.who[i].join(', '))))));
  else body.push(el('ul', { class: 'plain' }, p.options.map((o, i) => el('li', { class: p.my?.picks.includes(i) ? 'mine' : null }, o, p.my?.picks.includes(i) && el('small', {}, '내가 고름')))));
  if (p.result && p.notes.length) body.push(el('details', {}, el('summary', {}, `한마디 ${p.notes.length}개`), el('ul', { class: 'last' }, p.notes.map((n) => el('li', {}, n.name && el('b', {}, `${n.name} `), n.text)))));
  if (p.rest?.length) body.push(el('details', {}, el('summary', {}, `아직 답하지 않은 분 ${p.rest.length}명`), el('p', {}, p.rest.join(', '))));
  const give = (make) => async () => { try { await (await import('./poll.js?v=20270101i'))[make](p); // 받을 때만 불러옵니다
    toast('파일을 받았습니다. 보통 다운로드 폴더에 있습니다.'); } catch (e) { console.error(e); toast('파일을 만들지 못했습니다. 다시 눌러 주세요.'); } };
  return el('article', { class: `post poll${p.closed ? ' done' : ''}` },
    el('div', { class: 'tags' }, el('span', { class: answer ? 'hot' : null }, p.closed ? '마감' : answer ? '답을 기다려요' : p.my ? '답했어요' : '진행 중'), el('span', {}, p.target), el('span', {}, `${p.total}명 가운데 ${p.count}명 답함`)),
    el('h3', {}, p.title), p.memo && el('p', { class: 'memo' }, p.memo), body,
    el('div', { class: 'post-foot' }, el('small', {}, `${sir(p.name)} · ${time(p.until)} ${p.closed ? '마감함' : '마감'}`),
      open && p.my && !again.has(p.id) && btn('다시 고르기', () => { again.add(p.id); draw(); }, 'small'),
      p.closed && btn('엑셀로 받기', give('pollXlsx'), 'small main'), p.closed && btn('한글로 받기', give('pollHwpx'), 'small main'),
      open && p.mine && btn('지금 마감', act('share/close', { id: p.id }, '마감했습니다. 이제 결과를 받을 수 있습니다.', '지금 마감할까요? 마감하면 다시 열 수 없습니다.'), 'small'),
      open && p.mine && btn('마감 바꾸기', () => { const at = new Date(p.until + 9 * 36e5).toISOString(); form('마감 바꾸기', [el('div', { class: 'two' }, field('날짜', input('date', at.slice(0, 10), { type: 'date', required: true })), field('시각', input('time', at.slice(11, 16), { type: 'time', required: true })))], (f) => ({ id: p.id, until: `${f.date}T${f.time}` }), 'share/close', '바꾸기'); }, 'small'),
      p.mine && btn('지우기', act('share/remove', { id: p.id }, '지웠습니다.', '이 물음과 모인 의견을 모두 지울까요?'), 'small')));
}
function polls() {
  const list = data.posts.poll, wait = (p) => !p.closed && p.asked && !p.my, rank = (p) => (wait(p) ? 0 : p.closed ? 2 : 1);
  return el('div', { class: 'posts wide' }, list.length ? [...list].sort((a, b) => rank(a) - rank(b) || b.at - a.at).map(poll) : el('p', { class: 'empty' }, '진행 중인 물음이 없습니다. 누구나 의견을 물을 수 있습니다.'));
}

// ---------- 나뭇잎 ----------
function readLeaf(l) {
  const d = dialog(`${l.to}께`, el('div', { class: 'letter-leaf' }, el('p', {}, l.text), el('small', {}, `${l.name ? `${l.name} 드림` : '익명'} · ${day(l.at)}`),
    el('div', { class: 'actions' }, l.mine && btn('지우기', async (e) => { if (!confirm('이 나뭇잎을 지울까요?')) return; try { await send('share/remove', { id: l.id }, e.currentTarget); d.close(); } catch (err) { toast(err.message); } }, 'danger left'), btn('닫기', () => d.close(), 'main'))));
}
function leaves() {
  const list = [...data.posts.leaf].reverse(); // 먼저 쓴 잎부터
  if (!list.length) return [el('div', { class: 'tree-box' }, drawTree([], readLeaf, narrow.matches)), el('p', { class: 'hint center' }, '아직 잎이 없습니다. 첫 잎을 달아 주세요.')];
  const count = Math.ceil(list.length / PER_TREE);
  tree = Math.min(Math.max(tree, 0), count - 1);
  const at = count - 1 - tree, mine = list.slice(at * PER_TREE, (at + 1) * PER_TREE).map((l) => ({ ...l, fresh: l.id === fresh })); // tree 0이 가장 새 나무
  return [el('div', { class: 'tree-bar' }, el('p', {}, `모두 ${list.length}장`, count > 1 && ` · ${at + 1}번째 나무`),
    count > 1 && btn('이전 나무', () => { tree++; draw(); }, 'small', { disabled: at === 0 }), count > 1 && btn('다음 나무', () => { tree--; draw(); }, 'small', { disabled: tree === 0 }),
    btn(asList ? '나무로 보기' : '글로 보기', () => { asList = !asList; draw(); }, 'small')),
  asList ? el('ul', { class: 'leaf-list' }, [...mine].reverse().map((l) => el('li', {}, el('button', { type: 'button', onclick: () => readLeaf(l) }, el('b', {}, `${l.to}께`), el('span', {}, l.text), el('small', {}, `${sir(l.name)} · ${day(l.at)}`))))) : el('div', { class: 'tree-box' }, drawTree(mine, readLeaf, narrow.matches)),
  el('p', { class: 'hint center' }, asList ? '' : `잎을 누르면 글을 읽을 수 있습니다. ${PER_TREE}장이 차면 새 나무가 자랍니다.`)];
}

// ---------- 화면 ----------
const BUTTON = { lesson: '수업 나누기', food: '맛집 알리기', poll: '의견 묻기', leaf: '고마운 한 줄 쓰기', goods: '물품 올리기', tip: '꿀팁 쓰기' };
function draw() {
  const items = data.menu.items;
  if (!items.length) return view.replaceChildren(el('p', { class: 'empty' }, '지금은 열어 둔 서랍이 없습니다.'));
  if (!items.some((i) => i.kind === now)) now = items.find((i) => i.kind === location.hash.slice(1))?.kind || items[0].kind;
  const it = items.find((i) => i.kind === now), waits = data.posts.poll.filter((p) => !p.closed && p.asked && !p.my).length;
  view.replaceChildren(
    el('nav', { class: 'drawers', 'aria-label': '서랍' }, items.map((i) => el('a', { href: `#${i.kind}`, 'data-color': COLOR[i.kind], 'aria-current': i.kind === now ? 'true' : null }, i.name, i.kind === 'poll' && waits > 0 && el('b', { 'aria-label': `답을 기다리는 물음 ${waits}개` }, waits)))),
    el('section', { class: 'drawer', 'data-color': COLOR[now] }, el('div', { class: 'drawer-head' }, el('div', {}, el('h2', {}, it.name), el('p', {}, it.hint)), btn(BUTTON[now], () => WRITE[now](), 'main', { disabled: preview })),
      ...[now === 'poll' ? polls() : now === 'leaf' ? leaves() : cards(now)].flat().filter(Boolean)));
}
addEventListener('hashchange', () => { if (data && data.menu.items.some((i) => i.kind === location.hash.slice(1))) { now = location.hash.slice(1); draw(); } });
narrow.addEventListener('change', () => { if (data && now === 'leaf') draw(); });

const last = preview ? null : session.lastHome;
dressSite(last?.site);
if (last) setupAccount(last.me);
async function refresh() {
  try {
    const got = await loadView('/api/share');
    if (!last) setupAccount(got.me);
    const same = JSON.stringify(got) === JSON.stringify(data);
    data = got;
    if (!preview) session.lastShare = got;
    if (!same) draw();
  } catch (e) {
    const text = e.status === 404 ? '서버 코드가 예전 것입니다. 관리자에게 새 서버 코드를 배포해 달라고 알려 주세요.' : e.message;
    if (data) toast(text); else view.replaceChildren(el('p', { class: 'empty' }, text));
  }
}
data = preview ? null : session.lastShare;
if (data) draw();
refresh();
onReturn(refresh, 5);
