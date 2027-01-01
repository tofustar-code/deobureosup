import { COLORS, colorOf, $, admin, api, dialog, el, getPhoto, loadSmall, onReturn, shrinkSmall, toast } from './common.js?v=20270101j';
import { EVENTS, eventOf, eventSpan, nowDay, sayDay } from './days.js?v=20270101j';
import { artOf } from './event-art.js?v=20270101j';

const app = $('#app');
const newId = () => crypto.randomUUID().slice(0, 8);
const when = (ms) => (ms ? new Date(ms).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '-');
let state, tab = 'home', dirty = false, saving = Promise.resolve();

// 30분이 지나 로그아웃되면 어디서든 로그인 화면으로 돌아갑니다.
async function call(path, body) {
  try { return await api(path, body); } catch (e) {
    if (e.status === 401 && path !== '/api/admin/login') { document.querySelectorAll('dialog').forEach((d) => d.close()); admin.token = ''; showLogin(state ? '시간이 지나 로그아웃되었습니다. 다시 로그인해 주세요.' : ''); state = null; }
    throw e;
  }
}
const attempt = (fn) => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };
// 처리하는 동안 버튼을 잠가 두 번 눌리지 않게 하고, 진행 중임을 보여 줍니다.
const button = (label, onclick, cls = '') => el('button', { type: 'button', class: `btn ${cls}`, onclick: async (e) => {
  const b = e.currentTarget, work = onclick(e);
  if (!work?.then) return;
  b.disabled = true; b.classList.add('busy');
  try { await work; } finally { b.disabled = false; b.classList.remove('busy'); }
} }, label);

// ---------- 로그인 ----------
function showLogin(message = '') {
  document.body.className = 'gate';
  const error = el('p', { class: 'error', role: 'alert', hidden: !message }, message);
  const input = el('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true });
  app.replaceChildren(el('main', { class: 'gate-box' },
    el('img', { src: 'static/logo.webp', alt: '더불어숲', width: 190, height: 82 }),
    el('p', { class: 'school' }, '관리자 화면'),
    el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        const submit = e.target.querySelector('button');
        submit.disabled = true; submit.textContent = '확인하는 중…';
        try { const res = await api('/api/admin/login', { password: input.value }); admin.token = res.admin; await start(res.state); } catch (err) { error.textContent = err.message; error.hidden = false; } finally { submit.disabled = false; submit.textContent = '들어가기'; }
      },
    }, el('label', { class: 'field' }, el('span', {}, '관리자 비밀번호'), input), error, el('button', { class: 'btn main' }, '들어가기'))));
  input.focus();
}

// ---------- 틀 ----------
const kitOf = (name) => ({ call, button, attempt, field, editor, siteText, changeState, open: () => tab === name && state, links: () => state.content.groups.flatMap((g) => g.links) });
// 탭의 코드는 그 탭을 열 때만 불러옵니다.
const lazy = (name, file, run) => async () => {
  const m = await file().catch(() => { throw new Error('화면 파일을 받지 못했습니다. 인터넷 연결을 확인하고 새로 고쳐 주세요.'); });
  if (tab === name && state) return m[run](kitOf(name));
};
const more = () => import('./admin-share.js?v=20270101j');
const TABS = {
  home: ['관리자 홈', homeTab],
  notices: ['공지·문구', noticesTab], links: ['링크 묶음', linksTab], look: ['배경·이벤트', lookTab], menu: ['메뉴·글자', menuTab], videos: ['영상', lazy('videos', () => import('./admin-videos.js?v=20270101j'), 'videosTab')],
  school: ['오늘일정·월간일정', lazy('school', more, 'schoolTab')], memories: ['더불어추억', memoriesTab], tools: ['업무도구', lazy('tools', more, 'toolsTab')], share: ['나눔서랍', lazy('share', more, 'shareTab')], records: ['진로활동', lazy('records', () => import('./admin-records.js?v=20270101j'), 'recordsTab')],
  guide: ['위급·길잡이', lazy('guide', () => import('./admin-guide.js?v=20270101j'), 'guideTab')], posts: ['담당자 글', lazy('posts', () => import('./admin-guide.js?v=20270101j'), 'postsTab')],
  users: ['교직원·부서', lazy('users', () => import('./admin-users.js?v=20270101j'), 'usersTab')], logs: ['접속 기록', logsTab],
  backup: ['백업·되돌리기', backupTab], care: ['사이트 점검', lazy('care', () => import('./admin-care.js?v=20270101j'), 'careTab')],
};
const PARTS = [['', ['home']], ['첫 화면 꾸미기', ['notices', 'links', 'look', 'menu', 'videos']], ['메뉴별 내용', ['school', 'memories', 'tools', 'share', 'guide', 'posts', 'records']], ['사람', ['users', 'logs']], ['관리', ['backup', 'care']]];
const fromHash = () => { const k = location.hash.slice(1); return TABS[k] ? k : ''; }; // 주소 끝의 #users로 보던 탭을 기억합니다
// 저장하지 못한 채 로그아웃되면 이 창에 잠시 두었다가, 다시 로그인하면 이어서 저장합니다.
const LEFT = 'deobureosup-unsaved';
// 서버가 작업본까지 함께 바꾸는 일(부서 이름)은 앞의 저장을 끝낸 뒤 하고, 새 작업본을 받습니다
async function changeState(run) { await saving; const res = await run(); if (res.state) { state = res.state; state.content.site ||= {}; dirty = state.changed; } return res; }
async function start(given) {
  state = given || await call('/api/admin/state');
  state.content.site ||= {};
  dirty = state.changed;
  let left = null;
  try { left = JSON.parse(sessionStorage.getItem(LEFT)); } catch { /* 없음 */ }
  sessionStorage.removeItem(LEFT);
  if (left && left.rev === state.rev) { state.content = left.content; setTimeout(() => { save(); toast('로그아웃되기 전에 바꾼 내용을 이어서 저장했습니다.'); }); }
  document.body.className = '';
  app.replaceChildren(
    el('header', { class: 'top' }, el('div', { class: 'top-in' },
      el('a', { class: 'logo', href: 'admin.html' }, el('img', { src: 'static/logo.webp', alt: '더불어숲', width: 97, height: 42 })), el('strong', {}, '관리자'),
      el('nav', {}, el('a', { href: 'index.html', target: '_blank' }, '교직원 화면'), el('button', { type: 'button', onclick: attempt(async () => { await saving; await api('/api/admin/logout', {}); admin.token = ''; state = null; showLogin(); }) }, '로그아웃')))),
    el('main', { class: 'wrap desk' },
      el('nav', { class: 'side', 'aria-label': '관리 메뉴' }, PARTS.map(([part, keys]) => el('div', {}, part && el('h2', {}, part), keys.map((k) => el('button', { type: 'button', 'data-tab': k, onclick: () => openTab(k) }, TABS[k][0]))))),
      el('label', { class: 'side-pick' }, el('span', {}, '관리 메뉴'), el('select', { onchange: (e) => openTab(e.target.value) }, PARTS.flatMap(([part, keys]) => { const all = keys.map((k) => el('option', { value: k }, TABS[k][0])); return part ? el('optgroup', { label: part }, all) : all; }))),
      el('div', { id: 'view' })));
  openTab(fromHash() || tab);
}
function openTab(name) {
  tab = name;
  for (const b of document.querySelectorAll('.side button')) { if (b.dataset.tab === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  $('.side-pick select').value = name;
  if (fromHash() !== name) history.replaceState(null, '', `#${name}`);
  $('#view').replaceChildren(el('p', { class: 'empty' }, '불러오는 중입니다…'));
  attempt(TABS[name][1])();
}
const redraw = () => TABS[tab][1]();

// ---------- 저장과 게시 ----------
// 바꾸면 바로 '작업본'에 저장되고, 게시를 눌러야 교직원 화면에 나갑니다.
function save() {
  dirty = true;
  const content = structuredClone(state.content);
  saving = saving.then(async () => {
    if (!state) { // 앞의 저장에서 로그아웃됐으면 더 나중 내용으로 바꿔 둡니다
      try { const left = JSON.parse(sessionStorage.getItem(LEFT)); if (left) sessionStorage.setItem(LEFT, JSON.stringify({ rev: left.rev, content })); } catch { /* 저장 공간 부족 */ }
      return;
    }
    const rev = state.rev;
    try { state.rev = (await call('/api/admin/draft', { content, rev })).rev; } catch (e) {
      if (e.status === 401) { try { sessionStorage.setItem(LEFT, JSON.stringify({ rev, content })); } catch { /* 저장 공간 부족 */ } return; }
      if (!e.status || e.status >= 500) try { // 연결이 끊겼으면 저장됐는지 확인하고, 안 됐으면 한 번 더 저장합니다
        const now = (await call('/api/admin/state')).rev;
        if (now === rev + 1) { state.rev = now; return; }
        if (now === rev) { state.rev = (await call('/api/admin/draft', { content, rev })).rev; return; }
      } catch { /* 아래에서 안내 */ }
      toast(e.message);
      await start().catch(() => toast('저장하지 못했습니다. 인터넷 연결을 확인하고 새로 고쳐 주세요.'));
    }
  });
  redraw();
  return saving;
}
function bar() {
  return el('div', { class: 'bar' },
    el('span', { class: `state ${dirty ? 'dirty' : ''}` }, dirty ? '아직 게시하지 않은 변경 내용이 있습니다' : '교직원 화면과 같은 상태입니다'),
    button('미리보기', openPreview),
    publishButton());
}
function publishButton() {
  const b = button('게시', attempt(async () => { await saving; await start((await call('/api/admin/publish', { rev: state.rev })).state); toast('교직원 화면에 게시했습니다.'); }), 'main');
  b.disabled = !dirty;
  return b;
}
const openPreview = attempt(async () => {
  await saving;
  const page = { memories: 'memories.html', school: 'schedule.html', tools: 'tools.html' }[tab] || 'index.html', frame = el('iframe', { src: `${page}?preview=1`, title: '미리보기' }), box = el('div', { class: 'preview' }, frame);
  const who = el('select', { class: 'kind-pick', 'aria-label': '누구의 화면으로 볼까요?', onchange: (e) => { frame.src = `${page}?preview=1${e.target.value && `&as=${encodeURIComponent(e.target.value)}`}`; } }, el('option', { value: '' }, '숨기지 않은 것 모두'), (state.depts || []).map((d) => el('option', { value: d }, `${d} 선생님 화면`)));
  const d = dialog('미리보기', el('div', {}, box, el('div', { class: 'actions' }, who,
    button('PC', () => box.classList.remove('phone')), button('휴대전화', () => box.classList.add('phone')), button('닫기', () => d.close(), 'main'))));
  d.style.width = 'min(1200px, calc(100vw - 32px))';
});

// ---------- 공통 입력 창 ----------
function field(label, name, value = '', props = {}, hint) {
  const { options, ...rest } = props;
  const input = options ? el('select', { name }, options.map(([v, t]) => el('option', { value: v, selected: v === value }, t))) : el('input', { name, value, ...rest });
  return el('label', { class: 'field' }, el('span', {}, label), input, hint && el('small', {}, hint));
}
const tick = (label, name, checked) => el('label', { class: 'check' }, el('input', { type: 'checkbox', name, checked }), el('span', {}, label));
function editor(title, fields, onsave, ondelete) {
  const error = el('p', { class: 'error', role: 'alert', hidden: true });
  const form = el('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      try { await onsave(Object.fromEntries(new FormData(form))); d.close(); } catch (err) { error.textContent = err.message; error.hidden = false; }
    },
  }, fields, error, el('div', { class: 'actions' },
    ondelete && button('삭제', () => { if (confirm('삭제할까요?')) { ondelete(); d.close(); } }, 'danger left'), button('취소', () => d.close()), el('button', { class: 'btn main' }, '확인')));
  const d = dialog(title, form);
  return d;
}
function checkUrl(v, required) {
  if (!v && !required) return '';
  try { const u = new URL(v); if (/^https?:$/.test(u.protocol)) return v; } catch { /* 아래에서 안내 */ }
  throw new Error('https://로 시작하는 주소를 입력해 주세요.');
}
const move = (arr, i, step) => { const j = i + step; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; save(); };
const arrows = (arr, i, name) => [
  el('button', { type: 'button', class: 'icon', 'aria-label': `${name} 위로`, onclick: () => move(arr, i, -1) }, '▲'),
  el('button', { type: 'button', class: 'icon', 'aria-label': `${name} 아래로`, onclick: () => move(arr, i, 1) }, '▼')];

// ---------- 메인 화면 ----------
let dragged = null;
function dropZone(node, ondrop) {
  node.addEventListener('dragover', (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); node.classList.add('over'); } });
  node.addEventListener('dragleave', () => node.classList.remove('over'));
  node.addEventListener('drop', (e) => {
    if (!dragged) return;
    e.preventDefault(); e.stopPropagation();
    const { from, link } = dragged;
    dragged = null;
    ondrop(from, link);
    save();
  });
  return node;
}
function linkRow(group, link, i) {
  const row = el('div', { class: `row ${link.hidden ? 'off' : ''}`, draggable: 'true' },
    el('button', { type: 'button', class: 'open', onclick: () => editLink(group, link) }, link.name, link.hidden && el('small', {}, '숨김')), arrows(group.links, i, link.name));
  row.addEventListener('dragstart', (e) => { dragged = { from: group, link }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', link.name); });
  row.addEventListener('dragend', () => { dragged = null; document.querySelectorAll('.over').forEach((n) => n.classList.remove('over')); });
  return dropZone(row, (from, moving) => {
    if (moving === link) return;
    from.links.splice(from.links.indexOf(moving), 1);
    group.links.splice(group.links.indexOf(link), 0, moving);
  });
}
function editLink(group, link) {
  const groups = state.content.groups;
  editor(link ? '링크 수정' : '링크 추가', [
    field('이름', 'name', link?.name, { required: true, maxlength: 50 }),
    field('주소', 'url', link?.url, { type: 'url', required: true, placeholder: 'https://' }),
    field('묶음', 'group', group.id, { options: groups.map((g) => [g.id, g.name]) }),
    tick('"new" 표시를 7일간 붙이기', 'mark', !link), tick('교직원 화면에서 숨기기', 'hidden', link?.hidden),
  ], (f) => {
    const url = checkUrl(f.url.trim(), true), target = groups.find((g) => g.id === f.group);
    const next = { id: link?.id || newId(), name: f.name.trim(), url, hidden: !!f.hidden, updated: f.mark ? state.today : link?.updated || '' };
    if (!next.name) throw new Error('이름을 입력해 주세요.');
    if (link && target === group) group.links[group.links.indexOf(link)] = next;
    else { if (link) group.links.splice(group.links.indexOf(link), 1); target.links.push(next); }
    save();
  }, link && (() => { group.links.splice(group.links.indexOf(link), 1); save(); }));
}
// 자동 색은 묶음이 놓인 순서대로 정해집니다. 서버(homeData)도 같은 순서로 셉니다.
const shownColor = (g) => colorOf(g, state.content.groups.indexOf(g));
function editGroup(group) {
  const now = group?.color || '', swatch = (value, label) => el('label', {}, el('input', { type: 'radio', name: 'color', value, checked: value === now }), el('span', { 'data-color': value || null }, label));
  const mode = group?.hidden ? 'none' : group?.who === 'dept' ? 'dept' : 'all', names = [...new Set([...(state.depts || []), ...(group?.depts || [])])];
  const parts = el('fieldset', { class: 'swatches', hidden: mode !== 'dept' }, el('legend', {}, '볼 수 있는 부서'), names.map((d) => el('label', {}, el('input', { type: 'checkbox', name: 'dept', value: d, checked: !!group?.depts?.includes(d) }), el('span', {}, d))));
  const seen = field('누구에게 보일까요?', 'seen', mode, { options: [['all', '모든 선생님'], ['dept', '고른 부서만'], ['none', '숨기기 (아무에게도 안 보임)']] });
  seen.addEventListener('change', () => { parts.hidden = $('select', seen).value !== 'dept'; });
  editor(group ? '묶음 설정' : '묶음 추가', [field('묶음 이름', 'name', group?.name, { required: true, maxlength: 30 }),
    seen, parts, group?.id === 'career' && el('p', { class: 'hint' }, '진로활동 보고서 확인이 저절로 들어가는 묶음이라 지울 수 없습니다. 쓰지 않으면 숨겨 주세요.'), group?.id !== 'career' && tick('부서 담당자가 링크를 올리지 못하게 하기', 'lock', group?.lock),
    el('fieldset', { class: 'swatches' }, el('legend', {}, '묶음 색'), swatch('', '자동'), COLORS.map(([k, label]) => swatch(k, label)))], (f) => {
    const depts = [...parts.querySelectorAll('input:checked')].map((i) => i.value);
    if (f.seen === 'dept' && !depts.length) throw new Error('볼 수 있는 부서를 하나 이상 골라 주세요.');
    const next = { name: f.name.trim(), color: f.color || '', hidden: f.seen === 'none', lock: !!f.lock, who: f.seen === 'dept' ? 'dept' : 'all', depts: f.seen === 'dept' ? depts : group?.depts || [] };
    if (group) Object.assign(group, next); else state.content.groups.push({ id: newId(), ...next, links: [] });
    save();
  }, group && group.id !== 'career' && (() => { state.content.groups.splice(state.content.groups.indexOf(group), 1); save(); }));
}
function editNotice(n) {
  const arr = state.content.notices;
  editor(n ? '주요공지 수정' : '주요공지 추가', [
    field('제목', 'title', n?.title, { required: true, maxlength: 100 }),
    field('주소(선택)', 'url', n?.url, { type: 'url', placeholder: 'https://' }),
    field('게시 시작일(선택)', 'start', n?.start, { type: 'date' }),
    field('게시 종료일(선택)', 'end', n?.end, { type: 'date' }, '종료일이 지나면 자동으로 내려갑니다.'),
  ], (f) => {
    if (f.start && f.end && f.start > f.end) throw new Error('종료일이 시작일보다 빠릅니다.');
    const next = { id: n?.id || newId(), title: f.title.trim(), url: checkUrl(f.url.trim()), start: f.start, end: f.end };
    if (n) arr[arr.indexOf(n)] = next; else arr.unshift(next);
    save();
  }, n && (() => { arr.splice(arr.indexOf(n), 1); save(); }));
}
const isOver = (n) => n.end && n.end < state.today;
function noticeState(n) {
  if (isOver(n)) return '게시 종료';
  if (n.start && n.start > state.today) return `${n.start} 게시 예정`;
  return n.end ? `${n.end}까지 게시` : '계속 게시';
}
// 화면 글자: 비워 두면 기본 글자가 나옵니다. [열쇠, 이름, 기본 글자, 글자 수, 갈래]
const SITE = [
  ['home', '첫 화면', '첫 화면', 14, 'menu'], ['schedule', '월간일정', '월간일정', 14, 'menu'], ['memories', '더불어추억', '더불어추억', 14, 'menu'], ['tools', '업무도구', '업무도구', 14, 'menu'],
  ['title', '첫 화면 제목', '천안서여자중학교 교무업무 플랫폼', 60, 'name'], ['school', '로그인 화면 이름', '천안서여자중학교 교직원', 40, 'name'], ['footer', '바닥글(일정 문서에도 나옴)', '천안서여자중학교 더불어숲', 60, 'name'],
  ['notices', '첫 화면 칸: 주요공지', '주요공지', 14, 'name'], ['asks', '첫 화면 칸: 의견 묻기', '의견 묻기', 14, 'name'], ['board', '첫 화면 칸: 공지사항', '공지사항', 14, 'name'],
  ['scheduleHint', '월간일정 안내', '선생님들이 함께 고치는 일정 문서를 달력으로 보여 드립니다.', 80, 'guide'], ['memoriesHint', '더불어추억 안내', '사진을 누르면 크게 볼 수 있습니다.', 100, 'guide'],
  ['toolsHint', '업무도구 안내', '쓸 도구를 고르세요.', 80, 'guide'], ['toolsNote', '업무도구의 파일 안내', '올린 파일은 서버로 보내지 않고 이 기기의 브라우저 안에서만 읽습니다. 함께 쓰는 컴퓨터에서는 내려받은 파일을 지워 주세요.', 200, 'guide'],
  ['outside', '외부 도구 제목', '외부 도구', 20, 'guide'], ['outsideHint', '외부 도구 안내', '학교 밖에서 운영하는 사이트입니다. 학생 이름 같은 개인정보는 넣지 마세요.', 100, 'guide'], ['shareHint', '나눔서랍 안내', '함께 쓰면 좋은 것을 꺼내고 넣는 곳입니다.', 80, 'guide'],
  ['slip', '접속 안내장 아래 문구', '받은 날부터 14일 안에 접속해 주세요. 접속한 뒤에는 이 안내장을 폐기해 주세요.', 200, 'guide']];
const siteText = (key) => state?.content.site[key] || SITE.find(([k]) => k === key)[2];
function setSite(next) { // 빈 값은 지워 기본값으로 돌립니다. 여기에 없는 설정은 그대로 둡니다
  const site = { ...state.content.site };
  for (const [k, v] of Object.entries(next)) { if (v) site[k] = v; else delete site[k]; }
  state.content.site = site;
  save();
}
const editSite = (part, title) => { const keys = SITE.filter((x) => x[4] === part); editor(title, [...keys.map(([k, label, first, max]) => field(label, k, state.content.site[k] || '', { maxlength: max, placeholder: first })), el('p', { class: 'hint' }, '비워 두면 흐리게 보이는 기본 글자가 나옵니다.')], (f) => setSite(Object.fromEntries(keys.map(([k]) => [k, f[k].trim()])))); };
const panel = (title, tools, ...kids) => el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, title), tools), ...kids);

function noticesTab() {
  const c = state.content;
  $('#view').replaceChildren(bar(),
    panel('주요공지', [c.notices.some(isOver) && button('지난 공지 정리', () => { const n = c.notices.filter(isOver).length; if (!confirm(`기간이 지난 주요공지 ${n}개를 목록에서 지울까요?`)) return; c.notices = c.notices.filter((x) => !isOver(x)); save(); }, 'small'), button('주요공지 추가', () => editNotice(), 'small main')],
      c.notices.length ? c.notices.map((n, i) => el('div', { class: 'row' }, el('button', { type: 'button', class: 'open', onclick: () => editNotice(n) }, n.title, el('small', {}, noticeState(n))), arrows(c.notices, i, n.title))) : el('p', { class: 'hint' }, '등록된 공지가 없습니다.'), el('p', { class: 'hint' }, '영상으로 만든 공지는 영상 탭에서 올리고 내립니다.')),
    panel('상단 문구', button('고치기', () => editor('상단 문구 수정', [field('문구', 'greeting', c.greeting, { maxlength: 100 }, '비워 두면 표시하지 않습니다.')], (f) => { c.greeting = f.greeting.trim(); save(); }), 'small'), el('p', { class: 'hint' }, c.greeting || '표시하지 않음')));
}
function linksTab() {
  const c = state.content, seen = (g) => (g.hidden ? '아무에게도 안 보임' : g.who === 'dept' ? `${g.depts.length ? g.depts.join(', ') : '고른 부서 없음'}만 봄` : '모든 선생님이 봄');
  $('#view').replaceChildren(bar(),
    el('div', { class: 'panel-head' }, el('h2', {}, '링크 묶음'), button('묶음 추가', () => editGroup(), 'small main')),
    el('p', { class: 'hint' }, '묶음마다 첫 화면에 보일지 정할 수 있습니다. 이름을 누르면 고치고, 끌어 놓으면 순서나 묶음이 바뀝니다. 바꾼 뒤 게시를 눌러야 나갑니다.'),
    el('div', { class: 'edit-groups' }, c.groups.map((g, i) => dropZone(el('section', { class: `panel tint ${g.hidden ? 'dim' : ''}`, 'data-color': shownColor(g) },
      el('div', { class: 'panel-head' }, el('h3', {}, g.name), arrows(c.groups, i, g.name), button('설정', () => editGroup(g), 'small')),
      el('label', { class: 'check seen' }, el('input', { type: 'checkbox', checked: !g.hidden, 'aria-label': `${g.name} 첫 화면에 보이기`, onchange: () => { g.hidden = !g.hidden; save(); } }), el('span', {}, '첫 화면에 보이기', el('small', {}, seen(g)))),
      g.links.map((l, j) => linkRow(g, l, j)),
      g.id === 'career' && el('div', { class: 'row' }, el('button', { type: 'button', class: 'open', onclick: () => openTab('records') }, '진로활동 보고서 확인', el('small', {}, '권한이 있는 사람에게만 저절로 나옴 · 진로활동 탭에서 고침'))),
      button('링크 추가', () => editLink(g), 'small add')), (from, moving) => { from.links.splice(from.links.indexOf(moving), 1); g.links.push(moving); }))));
}
// 숲 배경의 계절: 자동이면 달에 맞춰 바뀝니다.
const SEASONS = [['', '자동'], ['spring', '봄'], ['summer', '여름'], ['autumn', '가을'], ['winter', '겨울']];
const seasonNow = () => SEASONS[1 + Math.floor(((new Date().getMonth() + 10) % 12) / 3)][1];
const spanText = ([a, b]) => (a === b ? sayDay(a) : `${sayDay(a)} ~ ${sayDay(b)}`);
const nextSpan = (e) => { const d = nowDay(), y = +d.slice(0, 4); return [eventSpan(e, y), eventSpan(e, y + 1)].find((s) => s && s[1] >= d); };
function editEvent(key) {
  const site = state.content.site, e = EVENTS.find((x) => x.key === key);
  editor(`${e.name} 배경`, [el('div', { class: 'event-view' }, artOf(key)), field('언제까지 보일까요?', 'eventEnd', site.event === key ? site.eventEnd || '' : '', { type: 'date', min: nowDay() }, '이 날이 지나면 저절로 자동으로 돌아갑니다. 비워 두면 바꿀 때까지 계속 나옵니다.'),
    field('첫 화면에 보일 말', 'eventText', site.event === key ? site.eventText || '' : '', { maxlength: 60, placeholder: e.text })], (f) => setSite({ event: key, eventEnd: f.eventEnd, eventText: f.eventText.trim() }));
}
function lookTab() {
  const { site } = state.content, now = eventOf(site), mode = site.event || '', off = (site.eventOff || '').split(',').filter(Boolean), auto = EVENTS.filter((e) => e.first);
  const past = mode && mode !== 'none' && site.eventEnd && site.eventEnd < nowDay();
  $('#view').replaceChildren(bar(),
    panel('계절 배경', null, el('div', { class: 'seasons', role: 'group', 'aria-label': '배경 계절' }, SEASONS.map(([k, name]) => el('button', { type: 'button', class: `btn season ${k || 'auto'}`, 'aria-pressed': String((site.season || '') === k), onclick: () => setSite({ season: k }) }, name))),
      el('p', { class: 'hint' }, site.season ? '고른 계절이 계속 나옵니다. 달에 맞춰 바뀌게 하려면 자동을 고르세요.' : `달에 맞춰 바뀝니다. 지금은 ${seasonNow()}입니다. (봄 3~5월, 여름 6~8월, 가을 9~11월, 겨울 12~2월)`)),
    panel('이벤트 배경', null, el('div', { class: 'event-now' }, now ? el('div', { class: 'event-view' }, artOf(now.key)) : '', el('p', {}, el('b', {}, now ? `지금은 ${now.name} 배경입니다.` : '지금은 이벤트 배경이 없습니다.'), el('small', {}, now ? now.text : '', mode && mode !== 'none' && !past ? ` · 직접 고름${site.eventEnd ? `, ${sayDay(site.eventEnd)}까지` : ''}` : ''))),
      el('div', { class: 'seasons', role: 'group', 'aria-label': '이벤트 배경' }, button('날짜에 맞춰 자동', () => setSite({ event: '', eventEnd: '', eventText: '' }), !mode || past ? 'main' : ''), button('이벤트 배경 쓰지 않기', () => setSite({ event: 'none', eventEnd: '', eventText: '' }), mode === 'none' ? 'main' : '')),
      el('p', { class: 'hint' }, '자동으로 두면 아래 날짜에 저절로 나왔다가 사라집니다. 설날과 추석은 해마다 날짜를 계산합니다(2050년까지). 체크를 끄면 그 이벤트는 자동에서 빠지고, 그림을 누르면 날짜와 상관없이 바로 띄울 수 있습니다.'),
      el('div', { class: 'events' }, EVENTS.map((e) => { const span = e.first && nextSpan(e); return el('div', { class: `event-card ${mode === e.key && !past ? 'on' : ''}` }, el('button', { type: 'button', class: 'event-view', 'aria-label': `${e.name} 배경 띄우기`, onclick: () => editEvent(e.key) }, artOf(e.key)),
        auto.includes(e) ? el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: !off.includes(e.key), onchange: (x) => setSite({ eventOff: (x.target.checked ? off.filter((k) => k !== e.key) : [...off, e.key]).join(',') }) }), el('span', {}, e.name, el('small', {}, span ? spanText(span) : ''))) : el('p', { class: 'check' }, el('span', {}, e.name, el('small', {}, '직접 띄울 때만 나옴')))); }))));
}
const MENUS = [['schedule', '월간일정'], ['memories', '더불어추억'], ['tools', '업무도구']];
function menuTab() {
  const { site } = state.content, off = (site.menuHide || '').split(',').filter(Boolean);
  const list = (part) => el('dl', { class: 'site-list' }, SITE.filter((x) => x[4] === part).flatMap(([k, label]) => [el('dt', {}, label), el('dd', {}, siteText(k))]));
  $('#view').replaceChildren(bar(),
    panel('상단 메뉴', button('이름 고치기', () => editSite('menu', '메뉴 이름 고치기'), 'small'), el('p', { class: 'hint' }, '휴대폰에서 한 줄에 들어가도록 이름은 다섯 글자 안팎으로 정해 주세요. 첫 화면은 늘 보입니다.'),
      MENUS.map(([k, name]) => el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: !off.includes(k), onchange: (e) => setSite({ menuHide: (e.target.checked ? off.filter((x) => x !== k) : [...off, k]).join(',') }) }), el('span', {}, `${siteText(k)} 보이기`, siteText(k) !== name && el('small', {}, `처음 이름: ${name}`)))),
      el('p', { class: 'hint' }, '나눔서랍은 ', el('button', { type: 'button', class: 'name', onclick: () => openTab('share') }, '나눔서랍 탭'), '에서 이름과 보이기를 정합니다.')),
    panel('학교 이름과 첫 화면 칸', button('고치기', () => editSite('name', '학교 이름과 첫 화면 칸'), 'small'), list('name')),
    panel('안내 글', button('고치기', () => editSite('guide', '안내 글'), 'small'), list('guide')));
}

// ---------- 홈 ----------
// 할 일을 모아 보고, 하려는 일을 찾아 바로 갑니다
const JOBS = [['주요공지 올리기', 'notices', () => editNotice()], ['공지 영상 올리기', 'videos'], ['링크 더하기·고치기', 'links'], ['링크 묶음 숨기기·부서별로 보이기', 'links'], ['이벤트 배경 띄우기', 'look'], ['계절 배경 바꾸기', 'look'], ['메뉴 이름·숨기기', 'menu'], ['화면의 안내 글 고치기', 'menu'], ['상단 문구 바꾸기', 'notices'],
  ['일정 문서 주소 바꾸기', 'school'], ['추억 사진 올리기', 'memories'], ['업무도구 숨기기·점검표', 'tools'], ['위급할 때 할 일 고치기', 'guide'], ['학교 연락처 넣기', 'guide'], ['새로 오신 선생님 길잡이 고치기', 'guide'], ['부서 담당자 정하기', 'users'], ['담당자가 올린 글 보기', 'posts'], ['지난해 일정 불러오기', 'school'], ['나눔서랍 글 관리', 'share'], ['진로활동 초안 올리기', 'records'], ['진로활동 볼 사람 정하기', 'records'],
  ['선생님 등록하기', 'users'], ['부서 한꺼번에 지정하기', 'users'], ['부서 이름 바꾸기', 'users'], ['PIN 초기화·잠금 풀기', 'users'], ['접속 안내장 출력', 'users'], ['누가 접속했는지 보기', 'logs'], ['백업 받기·불러오기', 'backup'], ['이전 화면으로 되돌리기', 'backup'], ['열리지 않는 링크 찾기', 'care'], ['관리자 비밀번호 바꾸기', 'care']];
const YEAR = [['백업 파일 내려받기', 'backup'], ['전근 가신 선생님 중지하기', 'users'], ['부서 이름과 순서 정리하기', 'users'], ['새 명단(성명·부서) 붙여 넣기', 'users'], ['새 선생님께 접속 안내장 전하기', 'users'], ['새 학년도 일정 문서 주소 넣기', 'school'], ['진로활동 권한 다시 정하기(3월 1일에 끝남)', 'users'], ['부서 담당자 다시 정하기(3월 1일에 끝남)', 'users'], ['위급할 때 할 일과 연락처 확인하기', 'guide'], ['지난 공지와 링크 정리하기', 'links'], ['링크 검사하기', 'care']];
const WHERE = { '교직원': 'users', '첫 화면 내용': 'notices', '오늘일정': 'school', '나눔서랍': 'share' };
function homeTab() {
  const c = state.content, todo = el('div', {}, el('p', { class: 'hint' }, '살펴보고 있습니다…')), found = el('div', { class: 'jobs' }), now = eventOf(c.site), squeeze = (x) => x.replace(/\s/g, '').toLowerCase();
  const go = (name, tabName, run) => el('button', { type: 'button', class: 'job', onclick: () => { openTab(tabName); run?.(); } }, name, el('small', {}, TABS[tabName][0]));
  const find = (word) => {
    const w = squeeze(word), links = w ? c.groups.flatMap((g) => g.links.filter((l) => squeeze(l.name).includes(w)).map((l) => go(`링크: ${l.name}`, 'links', () => editLink(g, l)))) : [];
    const all = [...JOBS.filter(([n, t]) => !w || squeeze(n + TABS[t][0]).includes(w)).map((j) => go(...j)), ...links];
    found.replaceChildren(...(all.length ? all : [el('p', { class: 'hint' }, '맞는 것이 없습니다. 다른 말로 찾아보세요.')]));
  };
  find('');
  const hiddenGroups = c.groups.filter((g) => g.hidden).map((g) => g.name), partGroups = c.groups.filter((g) => !g.hidden && g.who === 'dept').map((g) => g.name), offMenus = (c.site.menuHide || '').split(',').filter(Boolean).map(siteText);
  const fact = (label, text, tabName) => el('div', { class: 'row' }, el('button', { type: 'button', class: 'open', onclick: () => openTab(tabName) }, label, el('small', {}, text)));
  $('#view').replaceChildren(bar(),
    panel('할 일', null, todo),
    panel('무엇을 하시겠어요?', null, el('input', { type: 'search', class: 'find', placeholder: '예: 부서, 배경, 링크 이름', 'aria-label': '할 일 찾기', oninput: (e) => find(e.target.value) }), found),
    panel('지금 화면', null, fact('배경', `${c.site.season ? SEASONS.find(([k]) => k === c.site.season)[1] : `${seasonNow()}(자동)`}${now ? `, ${now.name} 이벤트` : ', 이벤트 없음'}`, 'look'), fact('링크 묶음', `${c.groups.length}개${hiddenGroups.length ? ` · 숨김: ${hiddenGroups.join(', ')}` : ''}${partGroups.length ? ` · 일부 부서만: ${partGroups.join(', ')}` : ''}`, 'links'), offMenus.length > 0 && fact('숨긴 메뉴', offMenus.join(', '), 'menu')),
    el('details', { class: 'panel' }, el('summary', {}, '새 학년도 준비 순서'), el('ol', {}, YEAR.map(([n, t]) => el('li', {}, el('button', { type: 'button', class: 'name', onclick: () => openTab(t) }, n))))));
  attempt(async () => {
    const { checks } = await call('/api/admin/health').catch((e) => { if (e.status === 401) throw e; return { checks: [{ level: 'bad', name: '서버 코드', text: e.status === 404 ? '예전 서버 코드입니다. 새 코드를 배포해 주세요.' : e.message }] }; });
    if (tab !== 'home' || !state) return;
    const list = checks.filter((x) => x.level !== 'ok');
    todo.replaceChildren(...(list.length ? list.map((x) => el('div', { class: 'row care' }, el('span', { class: `status ${x.level}` }, x.level === 'bad' ? '고치기' : '살펴보기'), el('button', { type: 'button', class: 'open', onclick: () => openTab(WHERE[x.name] || 'care') }, x.name, el('small', {}, x.text)))) : [el('p', { class: 'hint' }, '모두 정상입니다. 지금 할 일이 없습니다.')]));
  })();
}

// ---------- 추억 ----------
async function shrink(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('이 사진은 열 수 없습니다. JPG 또는 PNG 파일을 선택해 주세요.'); }
  const scale = Math.min(1, 1000 / Math.max(bmp.width, bmp.height)), canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8); // 다시 그리면서 촬영 위치 정보도 지워집니다
}
function editMemory(m) {
  const arr = state.content.memories, posts = structuredClone(m?.posts || []), box = el('div');
  let uploading = 0; // 올리는 중인 사진 수. 다 올라가기 전에 확인을 누르면 사진이 빠지므로 막습니다
  const drawPosts = () => box.replaceChildren(...posts.map((p, i) => {
    const img = el('img', { class: 'thumb', alt: '' });
    if (p.photo) loadSmall(img, p.photo);
    const file = el('input', { type: 'file', accept: 'image/*', 'aria-label': '사진 선택', onchange: () => putPhotos([...file.files], p) });
    return el('div', { class: 'post' }, img, el('div', {}, el('input', { type: 'url', value: p.url, placeholder: '밴드 게시물 주소 https://', 'aria-label': '밴드 게시물 주소', oninput: (e) => { p.url = e.target.value.trim(); } }), file),
      el('button', { type: 'button', class: 'icon', 'aria-label': '사진 빼기', onclick: () => { posts.splice(i, 1); drawPosts(); } }, '✕'));
  }));
  const note = el('p', { class: 'hint', role: 'status', hidden: true });
  // 여러 장을 고르면 한 장씩 차례로 올립니다. 주소는 비워 두고 나중에 넣어도 됩니다.
  async function putPhotos(files, first) {
    const jobs = files.map((file, i) => { const p = i || !first ? { url: '', photo: '' } : first; if (p !== first) posts.push(p); return { file, p }; });
    uploading += jobs.length;
    let failed = 0;
    for (const { file, p } of jobs) {
      note.hidden = false; note.textContent = `사진을 올리고 있습니다. ${uploading}장 남았습니다.`;
      try { const data = await shrink(file); p.photo = (await call('/api/admin/photo', { data, small: await shrinkSmall(data) })).id; } catch (e) { failed++; const at = posts.indexOf(p); if (p !== first && at >= 0) posts.splice(at, 1); toast(e.message); }
      uploading--; drawPosts();
    }
    if (!uploading) { note.textContent = failed ? `${failed}장은 올리지 못했습니다. 다시 골라 주세요.` : ''; note.hidden = !failed; }
  }
  const many = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { const files = [...many.files].slice(0, 20 - posts.length); many.value = ''; if (!files.length) return toast('사진은 한 행사에 20장까지 넣을 수 있습니다.'); putPhotos(files); } });
  drawPosts();
  const d = editor(m ? '추억 수정' : '추억 추가', [
    field('행사 이름', 'title', m?.title, { required: true, maxlength: 60 }),
    field('시작일', 'start', m?.start, { type: 'date', required: true }), field('종료일(선택)', 'end', m?.end, { type: 'date' }),
    el('div', { class: 'field' }, el('span', {}, '사진과 밴드 주소'), box, note, many, el('div', { class: 'actions pick' }, button('사진 여러 장 넣기', () => many.click(), 'small'), button('주소만 추가', () => { if (posts.length >= 20) return toast('사진은 한 행사에 20장까지 넣을 수 있습니다.'); posts.push({ url: '', photo: '' }); drawPosts(); }, 'small'))),
    tick('교직원 화면에서 숨기기', 'hidden', m?.hidden),
  ], (f) => {
    if (uploading) throw new Error('사진을 올리는 중입니다. 다 올라간 뒤에 확인을 눌러 주세요.');
    if (f.end && f.end < f.start) throw new Error('종료일이 시작일보다 빠릅니다.');
    posts.forEach((p) => checkUrl(p.url));
    const next = { id: m?.id || newId(), title: f.title.trim(), start: f.start, end: f.end, hidden: !!f.hidden, posts: posts.filter((p) => p.url || p.photo) };
    if (m) arr[arr.indexOf(m)] = next; else arr.push(next);
    save();
  }, m && (() => { arr.splice(arr.indexOf(m), 1); save(); }));
  d.classList.add('wide');
}
// 예전에 올린 사진은 이 탭을 열 때 목록용 작은 사진을 자동으로 만들어 서버에 채워 넣습니다.
const smallNote = el('p', { class: 'hint', role: 'status', hidden: true });
let filling = false, filled = false;
async function fillSmalls() {
  if (filling || filled) return;
  filling = true;
  const say = (message) => { smallNote.textContent = message; smallNote.hidden = !message; };
  let failed = 0;
  try {
    const { ids } = await call('/api/admin/small/missing');
    for (const [i, id] of ids.entries()) {
      say(`예전 사진을 빨리 열리도록 준비하고 있습니다(${i + 1}/${ids.length}). 이 화면을 닫지 마세요.`);
      try { await call('/api/admin/small', { id, data: await shrinkSmall(await getPhoto(id)) }); } catch (e) { if (e.status === 401) throw e; failed++; }
    }
    filled = !failed; // 이미 다 준비했으면 탭을 열 때마다 다시 묻지 않습니다
    say(!ids.length ? '' : failed ? `${failed}장은 준비하지 못했습니다. 이 탭을 다시 열면 이어서 합니다.` : `예전 사진 ${ids.length}장이 빨리 열리도록 준비했습니다.`);
  } catch (e) {
    say('');
    if (e.status === 404) filled = true; // 서버 코드가 예전 것이면 건너뜁니다
  }
  filling = false;
}
function memoriesTab() {
  fillSmalls();
  const sorted = [...state.content.memories].sort((a, b) => b.start.localeCompare(a.start));
  $('#view').replaceChildren(bar(), el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '더불어추억'), button('추억 추가', () => editMemory(), 'small')), smallNote,
    sorted.length ? sorted.map((m) => el('div', { class: `row ${m.hidden ? 'off' : ''}` }, el('button', { type: 'button', class: 'open', onclick: () => editMemory(m) }, m.title,
      el('small', {}, `${m.start}${m.end ? ` ~ ${m.end}` : ''} · 사진 ${m.posts.filter((p) => p.photo).length}장${m.hidden ? ' · 숨김' : ''}`)))) : el('p', { class: 'hint' }, '등록된 추억이 없습니다.')));
}

// ---------- 기록 ----------
async function logsTab() {
  const { logs } = await call('/api/admin/logs');
  if (tab !== 'logs' || !state) return;
  $('#view').replaceChildren(el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '접속 기록')), el('p', { class: 'hint' }, '최근 300건을 보여 줍니다. 90일이 지난 기록은 자동으로 지워집니다.'),
    el('div', { class: 'scroll' }, el('table', { class: 'log' }, el('thead', {}, el('tr', {}, ['일시', '내용', '성명', '상세'].map((h) => el('th', {}, h)))),
      el('tbody', {}, logs.map((l) => el('tr', {}, el('td', {}, when(l.at)), el('td', { class: `status ${/실패/.test(l.kind) ? 'bad' : ''}` }, l.kind), el('td', {}, l.who), el('td', {}, l.detail))))))));
}

// ---------- 백업 ----------
// 게시 내용과 따로 저장되는 설정: 오늘일정, 나눔서랍, 업무도구, 위급·길잡이, 부서 목록. 나눔서랍에 올라온 글과 담당자 글은 담지 않습니다.
async function readSettings() {
  const [school, share, tools, guide] = await Promise.all(['school', 'share', 'tools', 'guide'].map((k) => call(`/api/admin/${k}`)));
  return { school: school.set, drawers: { name: share.menu.name, show: share.menu.show, items: share.menu.items, picks: share.picks }, tools, guide, depts: state.depts };
}
async function putSettings(s) { // 하나가 막혀도 나머지는 되돌립니다
  const failed = [], have = state.depts || [], depts = Array.isArray(s.depts) && [...s.depts, ...have.filter((d) => !s.depts.includes(d))].map((d) => ({ was: have.includes(d) ? d : '', name: d })); // 지금 쓰는 부서는 빼지 않습니다
  for (const [name, path, body] of [['나눔서랍', 'share/set', s.drawers], ['업무도구', 'tools/save', s.tools], ['위급·길잡이', 'guide/save', s.guide], ['오늘일정', 'school/save', s.school], ['부서 목록', 'depts/save', depts && { items: depts }]]) if (body) try { await call(`/api/admin/${path}`, body); } catch (e) { if (e.status === 401) throw e; failed.push(name); }
  return failed;
}
function backupTab() {
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: attempt(async () => {
    const f = file.files[0];
    if (!f) return;
    file.value = '';
    let content;
    try { content = JSON.parse(await f.text()); } catch { throw new Error('더불어숲 백업 파일이 아닙니다.'); }
    if (!Array.isArray(content?.groups)) throw new Error('더불어숲 백업 파일이 아닙니다.');
    if (!confirm('지금 작업 중인 내용을 이 파일의 내용으로 바꿀까요? 게시하기 전까지 교직원 화면은 그대로입니다.')) return;
    const { settings, ...body } = content;
    const too = settings && confirm('이 파일에는 오늘일정, 나눔서랍, 업무도구, 부서 목록의 설정도 들어 있습니다. 설정도 되돌릴까요? 설정은 게시를 누르지 않아도 바로 교직원 화면에 나갑니다.');
    await saving;
    await call('/api/admin/draft', { content: body, rev: state.rev });
    const failed = too ? await putSettings(settings) : [];
    openTab('home');
    await start();
    toast(failed.length ? `내용은 불러왔지만 ${failed.join(', ')} 설정은 되돌리지 못했습니다.` : '불러왔습니다. 확인한 뒤 게시를 눌러 주세요.');
  }) });
  $('#view').replaceChildren(
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '백업 파일'), button('내려받기', attempt(async () => {
      const settings = await readSettings();
      const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ ...state.content, settings }, null, 2)], { type: 'application/json' })), download: `더불어숲-백업-${state.today}.json` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    })), button('불러오기', () => file.click()), file), el('p', { class: 'hint' }, '주요공지, 링크, 화면 글자, 추억의 글과 주소, 오늘일정, 나눔서랍, 업무도구, 부서 목록의 설정이 담깁니다. 사진 파일, 영상, 나눔서랍에 올라온 글, 교직원 명단은 들어가지 않습니다. 같은 내용을 서버가 일주일에 한 번 학교 구글 드라이브에도 저장합니다.')),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '이전에 게시한 내용')),
      state.versions.length ? state.versions.map((v, i) => el('div', { class: 'row' }, el('span', { class: 'open' }, when(v.at), el('small', {}, i === 0 ? `${v.note} · 현재 화면` : v.note)),
        i > 0 && button('이 상태로 되돌리기', attempt(async () => { if (!confirm('교직원 화면을 이 상태로 바로 되돌릴까요? 게시하지 않은 변경 내용은 사라집니다.')) return; await saving; await start((await call('/api/admin/revert', { id: v.id })).state); toast('되돌렸습니다.'); }), 'small'))) : el('p', { class: 'hint' }, '아직 게시한 내용이 없습니다.')));
}

// 오래 두었다가 돌아오면 다른 곳에서 바꾼 내용을 받습니다. 저장하는 중이거나 창을 열어 둔 때는 그대로 둡니다.
onReturn(async () => { if (!state) return; await saving; start().catch(() => {}); });

addEventListener('hashchange', () => { const k = fromHash(); if (state && k && k !== tab) openTab(k); });

if (admin.token) {
  app.replaceChildren(el('p', { class: 'empty' }, '불러오는 중입니다…'));
  try { await start(); } catch (e) { if (e.status !== 401) showLogin(e.message); }
} else showLogin();
