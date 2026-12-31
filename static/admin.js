import { COLORS, colorOf, $, admin, api, dialog, el, getPhoto, loadSmall, onReturn, shrinkSmall, toast } from './common.js?v=20270101a';
import { qrSvg } from './qr.js?v=20270101a';

const app = $('#app');
const newId = () => crypto.randomUUID().slice(0, 8);
const when = (ms) => (ms ? new Date(ms).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '-');
let state, tab = 'screen', dirty = false, saving = Promise.resolve();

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
const kitOf = (name) => ({ call, button, attempt, field, editor, open: () => tab === name && state, links: () => state.content.groups.flatMap((g) => g.links) });
// 탭의 코드는 그 탭을 열 때만 불러옵니다.
const lazy = (name, file, run) => async () => {
  const m = await file().catch(() => { throw new Error('화면 파일을 받지 못했습니다. 인터넷 연결을 확인하고 새로 고쳐 주세요.'); });
  if (tab === name && state) return m[run](kitOf(name));
};
const more = () => import('./admin-share.js?v=20270101a');
const TABS = {
  screen: ['메인 화면', screenTab], videos: ['영상', lazy('videos', () => import('./admin-videos.js?v=20270101a'), 'videosTab')], school: ['학교일정', lazy('school', more, 'schoolTab')], share: ['나눔 서랍', lazy('share', more, 'shareTab')],
  tools: ['업무 도구', lazy('tools', more, 'toolsTab')], memories: ['더불어 추억', memoriesTab], users: ['교직원', usersTab], records: ['진로활동', lazy('records', () => import('./admin-records.js?v=20270101a'), 'recordsTab')],
  logs: ['접속 기록', logsTab], backup: ['백업·되돌리기', backupTab], care: ['사이트 점검', lazy('care', () => import('./admin-care.js?v=20270101a'), 'careTab')],
};
// 저장하지 못한 채 로그아웃되면 이 창에 잠시 두었다가, 다시 로그인하면 이어서 저장합니다.
const LEFT = 'deobureosup-unsaved';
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
    el('main', { class: 'wrap' }, el('div', { class: 'tabs', role: 'tablist' }, Object.entries(TABS).map(([k, [name]]) => el('button', { type: 'button', role: 'tab', 'data-tab': k, onclick: () => openTab(k) }, name))), el('div', { id: 'view' })));
  openTab(tab);
}
function openTab(name) {
  tab = name;
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', b.dataset.tab === name);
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
  const box = el('div', { class: 'preview' }, el('iframe', { src: tab === 'memories' ? 'memories.html?preview=1' : 'index.html?preview=1', title: '미리보기' }));
  const d = dialog('미리보기', el('div', {}, box, el('div', { class: 'actions' },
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
// 링크가 모두 숨겨진 묶음은 화면에 나오지 않으므로, 자동 색의 순서를 셀 때도 뺍니다.
const shownColor = (g) => colorOf(g, Math.max(0, state.content.groups.filter((x) => x === g || x.links.some((l) => !l.hidden)).indexOf(g)));
function editGroup(group) {
  const now = group?.color || '', swatch = (value, label) => el('label', {}, el('input', { type: 'radio', name: 'color', value, checked: value === now }), el('span', { 'data-color': value || null }, label));
  editor(group ? '묶음 수정' : '묶음 추가', [field('묶음 이름', 'name', group?.name, { required: true, maxlength: 30 }),
    el('fieldset', { class: 'swatches' }, el('legend', {}, '묶음 색'), swatch('', '자동'), COLORS.map(([k, label]) => swatch(k, label)))], (f) => {
    const next = { name: f.name.trim(), color: f.color || '' };
    if (group) Object.assign(group, next); else state.content.groups.push({ id: newId(), ...next, links: [] });
    save();
  }, group && (() => { state.content.groups.splice(state.content.groups.indexOf(group), 1); save(); }));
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
// 화면 글자: 비워 두면 기본 글자가 나옵니다.
const SITE = [
  ['title', '첫 화면 제목', '천안서여자중학교 교무업무 플랫폼', 60], ['school', '로그인 화면 이름', '천안서여자중학교 교직원', 40], ['footer', '바닥글', '천안서여자중학교 더불어숲', 60],
  ['memories', '사진 메뉴 이름', '더불어 추억', 14], ['memoriesHint', '사진 화면 안내', '사진을 누르면 크게 볼 수 있습니다.', 100],
  ['slip', '접속 안내장 아래 문구', '받은 날부터 14일 안에 접속해 주세요. 접속한 뒤에는 이 안내장을 폐기해 주세요.', 200],
  ['home', '메뉴: 첫 화면', '첫 화면', 14], ['tools', '메뉴: 업무 도구', '업무 도구', 14], ['notices', '첫 화면 칸: 주요공지', '주요공지', 14], ['asks', '첫 화면 칸: 의견 묻기', '의견 묻기', 14], ['board', '첫 화면 칸: 공지사항', '공지사항', 14],
  ['toolsHint', '업무 도구 안내', '쓸 도구를 고르세요.', 80], ['toolsNote', '업무 도구의 파일 안내', '올린 파일은 서버로 보내지 않고 이 기기의 브라우저 안에서만 읽습니다. 함께 쓰는 컴퓨터에서는 내려받은 파일을 지워 주세요.', 200],
  ['outside', '외부 도구 제목', '외부 도구', 20], ['outsideHint', '외부 도구 안내', '학교 밖에서 운영하는 사이트입니다. 학생 이름 같은 개인정보는 넣지 마세요.', 100], ['shareHint', '나눔 서랍 안내', '함께 쓰면 좋은 것을 꺼내고 넣는 곳입니다.', 80]];
const siteText = (key) => state?.content.site[key] || SITE.find(([k]) => k === key)[2];
const editSite = () => editor('화면 글자 수정', SITE.map(([k, label, first, max]) => field(label, k, state.content.site[k] || '', { maxlength: max, placeholder: first })).concat(el('p', { class: 'hint' }, '비워 두면 흐리게 보이는 기본 글자가 나옵니다. 나눔 서랍의 메뉴 이름은 나눔 서랍 탭에서, 학교일정의 제목은 그 탭에서 바꿉니다.')), (f) => {
  const { season } = state.content.site;
  state.content.site = Object.fromEntries(SITE.map(([k]) => [k, f[k].trim()]).filter(([, v]) => v));
  if (season) state.content.site.season = season;
  save();
});
// 숲 배경의 계절: 자동이면 달에 맞춰 바뀝니다.
const SEASONS = [['', '자동'], ['spring', '봄'], ['summer', '여름'], ['autumn', '가을'], ['winter', '겨울']];
const seasonNow = () => SEASONS[1 + Math.floor(((new Date().getMonth() + 10) % 12) / 3)][1];
const pickSeason = (key) => { if (key) state.content.site.season = key; else delete state.content.site.season; save(); };
function screenTab() {
  const c = state.content;
  $('#view').replaceChildren(bar(),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '주요공지'), c.notices.some(isOver) && button('지난 공지 정리', () => { const n = c.notices.filter(isOver).length; if (!confirm(`기간이 지난 주요공지 ${n}개를 목록에서 지울까요?`)) return; c.notices = c.notices.filter((x) => !isOver(x)); save(); }, 'small'), button('주요공지 추가', () => editNotice(), 'small')),
      c.notices.length ? c.notices.map((n, i) => el('div', { class: 'row' }, el('button', { type: 'button', class: 'open', onclick: () => editNotice(n) }, n.title, el('small', {}, noticeState(n))), arrows(c.notices, i, n.title))) : el('p', { class: 'hint' }, '등록된 공지가 없습니다.'), el('p', { class: 'hint' }, '영상은 영상 탭에서 올리고 내립니다.')),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '상단 문구'), button('수정', () => editor('상단 문구 수정', [field('문구', 'greeting', c.greeting, { maxlength: 100 }, '비워 두면 표시하지 않습니다.')], (f) => { c.greeting = f.greeting.trim(); save(); }), 'small')), el('p', { class: 'hint' }, c.greeting || '표시하지 않음')),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '화면 글자'), button('수정', editSite, 'small')), el('dl', { class: 'site-list' }, SITE.slice(0, 5).flatMap(([k, label]) => [el('dt', {}, label), el('dd', {}, siteText(k))])), el('p', { class: 'hint' }, '메뉴 이름, 첫 화면 칸의 제목, 업무 도구와 나눔 서랍의 안내 글도 수정에서 바꿉니다.')),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '배경 계절')),
      el('div', { class: 'seasons', role: 'group', 'aria-label': '배경 계절' }, SEASONS.map(([k, name]) => el('button', { type: 'button', class: `btn season ${k || 'auto'}`, 'aria-pressed': String((c.site.season || '') === k), onclick: () => pickSeason(k) }, name))),
      el('p', { class: 'hint' }, c.site.season ? '고른 계절이 계속 나옵니다. 달에 맞춰 바뀌게 하려면 자동을 고르세요.' : `달에 맞춰 바뀝니다. 지금은 ${seasonNow()}입니다. (봄 3~5월, 여름 6~8월, 가을 9~11월, 겨울 12~2월)`)),
    el('div', { class: 'panel-head' }, el('h2', {}, '링크 묶음'), button('묶음 추가', () => editGroup(), 'small')),
    el('p', { class: 'hint' }, '이름을 누르면 수정하고, 끌어 놓으면 순서나 묶음이 바뀝니다. 업무 시스템 묶음에 나오는 진로활동 확인은 진로활동 탭에서 고칩니다.'),
    el('div', { class: 'edit-groups' }, c.groups.map((g, i) => dropZone(el('section', { class: 'panel tint', 'data-color': shownColor(g) },
      el('div', { class: 'panel-head' }, el('h3', {}, g.name), arrows(c.groups, i, g.name), button('이름·색', () => editGroup(g), 'small')),
      g.links.map((l, j) => linkRow(g, l, j)), button('링크 추가', () => editLink(g), 'small add')), (from, moving) => { from.links.splice(from.links.indexOf(moving), 1); g.links.push(moving); }))));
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
  $('#view').replaceChildren(bar(), el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '더불어 추억'), button('추억 추가', () => editMemory(), 'small')), smallNote,
    sorted.length ? sorted.map((m) => el('div', { class: `row ${m.hidden ? 'off' : ''}` }, el('button', { type: 'button', class: 'open', onclick: () => editMemory(m) }, m.title,
      el('small', {}, `${m.start}${m.end ? ` ~ ${m.end}` : ''} · 사진 ${m.posts.filter((p) => p.photo).length}장${m.hidden ? ' · 숨김' : ''}`)))) : el('p', { class: 'hint' }, '등록된 추억이 없습니다.')));
}

// ---------- 교직원 ----------
// 임시 PIN은 서버에 암호값으로만 남으므로, 방금 발급한 것만 이 창이 열려 있는 동안 기억합니다.
const fresh = new Map();
const siteUrl = new URL('.', location.href).href;
function slip(p) {
  return el('section', { class: 'slip' },
    el('img', { src: 'static/logo.webp', alt: '더불어숲', width: 190, height: 82 }),
    el('p', { class: 'slip-title' }, '더불어숲 접속 안내'),
    el('dl', {}, el('div', {}, el('dt', {}, '성명'), el('dd', {}, p.name)), el('div', {}, el('dt', {}, '임시 PIN'), el('dd', { class: 'pin-big' }, p.pin))),
    qrSvg(siteUrl), el('p', { class: 'slip-url' }, siteUrl),
    el('ol', {}, el('li', {}, '휴대전화 카메라로 QR코드를 찍거나 위 주소를 엽니다.'), el('li', {}, '성명과 임시 PIN을 입력합니다.'), el('li', {}, '앞으로 쓸 PIN 6자리를 새로 정합니다.')),
    el('p', { class: 'hint' }, siteText('slip')));
}
// A4 한 장에 8명씩 잘라 쓰는 작은 카드
const card = (p) => el('section', { class: 'card' }, el('div', { class: 'card-text' },
  el('strong', {}, '더불어숲 접속 안내'), el('small', {}, '성명'), el('b', {}, p.name), el('small', {}, '임시 PIN'), el('b', { class: 'pin-big' }, p.pin),
  el('p', {}, 'QR코드로 접속해 성명과 임시 PIN을 넣고, 새 PIN을 정하세요. 14일 안에 접속하고 이 카드는 폐기해 주세요.')),
el('div', { class: 'card-code' }, qrSvg(siteUrl), el('small', {}, siteUrl)));
function cardSheets(people) {
  const sheets = [];
  for (let i = 0; i < people.length; i += 8) sheets.push(el('div', { class: 'sheet' }, people.slice(i, i + 8).map(card)));
  return sheets;
}
async function printSlips(people, cards = false) {
  $('.print-area')?.remove();
  const area = el('div', { class: 'print-area' }, cards ? cardSheets(people) : people.map(slip));
  document.body.append(area);
  await Promise.all([...area.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
  document.body.classList.add('printing');
  window.addEventListener('afterprint', () => { area.remove(); document.body.classList.remove('printing'); }, { once: true });
  window.print();
}
function showSlip(p) {
  const d = dialog('접속 안내장', el('div', {}, slip(p),
    el('div', { class: 'actions' }, button('닫기', () => d.close()), button('인쇄', attempt(() => printSlips([p])), 'main'))));
}
const knownPin = (u) => (u.waiting && !u.expired && fresh.get(u.id)) || '';

// 여러 명을 골라 한 번에 출력합니다. 다시 볼 수 없는 임시 PIN은 출력할 때 새로 발급합니다.
async function printMany() {
  const users = (await call('/api/admin/users')).users.filter((u) => u.active).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  if (!users.length) throw new Error('출력할 교직원이 없습니다. 먼저 교직원을 등록해 주세요.');
  let busy = false;
  const boxes = users.map((u) => el('input', { type: 'checkbox', checked: u.waiting, onchange: () => update() }));
  const layout = el('select', {}, el('option', { value: 'cards' }, 'A4 한 장에 8명씩(잘라서 전달)'), el('option', { value: 'slips' }, '한 사람당 한 장씩'));
  const note = el('p', { class: 'hint', role: 'status' }), go = button('출력', attempt(run), 'main'), close = button('닫기', () => d.close());
  const pick = (test) => () => { users.forEach((u, i) => { boxes[i].checked = test(u); }); update(); };
  const tools = [button('첫 로그인 전만', pick((u) => u.waiting), 'small'), button('모두 선택', pick(() => true), 'small'), button('모두 해제', pick(() => false), 'small')];
  const chosen = () => users.filter((u, i) => boxes[i].checked);
  function update() {
    const all = chosen(), renew = all.filter((u) => !knownPin(u)), using = renew.filter((u) => !u.waiting);
    go.textContent = `${all.length}명 출력`;
    go.disabled = busy || !all.length;
    note.textContent = !renew.length ? (all.length ? '방금 발급한 임시 PIN으로 바로 출력합니다.' : '출력할 교직원을 선택해 주세요.')
      : `${renew.length}명은 임시 PIN을 새로 발급합니다. 전에 전달한 임시 PIN은 쓸 수 없습니다.${using.length ? ` 이미 사용 중인 ${using.length}명은 지금 PIN이 지워지고 로그아웃됩니다.` : ''}`;
  }
  async function run() {
    const all = chosen(), renew = all.filter((u) => !knownPin(u));
    if (renew.length && !confirm(`${note.textContent}\n계속할까요?`)) return;
    busy = true;
    let failed = '', updated;
    [...boxes, ...tools, layout, close, go].forEach((x) => { x.disabled = true; });
    try {
      if (renew.length) note.textContent = '임시 PIN을 발급하고 있습니다. 이 창을 닫지 마세요.';
      const many = renew.length > 1 && await call('/api/admin/users/reset', { ids: renew.map((u) => u.id) }).catch((e) => { if (e.status !== 404) throw e; }); // 404: 서버 코드가 예전 것
      if (many) {
        updated = many.users;
        for (const p of many.issued) fresh.set(p.id, p.pin);
        for (const u of renew) { u.waiting = true; u.expired = false; }
      } else for (const [i, u] of renew.entries()) {
        note.textContent = `임시 PIN을 발급하고 있습니다(${i + 1}/${renew.length}). 이 창을 닫지 마세요.`;
        fresh.set(u.id, (await call('/api/admin/users/action', { id: u.id, action: 'reset' })).issued[0].pin);
        u.waiting = true;
        u.expired = false;
      }
    } catch (e) {
      failed = `발급이 중간에 멈췄습니다. 출력을 다시 누르면 남은 사람부터 이어집니다. (${e.message})`;
    } finally {
      busy = false;
      [...boxes, ...tools, layout, close].forEach((x) => { x.disabled = false; });
      update();
      if (failed) note.textContent = failed;
      if (renew.length && state) attempt(usersTab)(updated);
    }
    if (failed) return;
    await printSlips(all.map((u) => ({ name: u.name, pin: knownPin(u) })), layout.value === 'cards');
  }
  const d = dialog('접속 안내장 한꺼번에 출력', el('div', {},
    el('div', { class: 'actions pick' }, tools),
    el('div', { class: 'people' }, users.map((u, i) => el('label', {}, boxes[i], el('span', {}, u.name), el('small', {}, u.waiting ? '첫 로그인 전' : '사용 중')))),
    el('label', { class: 'field' }, el('span', {}, '출력 모양'), layout), note,
    el('div', { class: 'actions' }, close, go)), { wide: true });
  d.addEventListener('cancel', (e) => { if (busy) e.preventDefault(); });
  update();
}
async function openSlip(u) {
  const known = knownPin(u);
  if (known) return showSlip({ name: u.name, pin: known });
  const why = u.waiting ? '전에 전달한 임시 PIN은 쓸 수 없게 됩니다.' : '지금 쓰는 PIN이 지워지고 모든 기기에서 로그아웃됩니다.';
  if (!confirm(`${u.name} 님의 임시 PIN을 새로 만들어 안내장을 출력할까요?\n${why}`)) return;
  const res = await call('/api/admin/users/action', { id: u.id, action: 'reset' }), { issued } = res;
  fresh.set(u.id, issued[0].pin);
  showSlip(issued[0]);
  await usersTab(res.users);
}

function showPins(issued) {
  const lines = issued.map((p) => `${p.name}\t${p.pin}`).join('\n');
  const d = dialog('임시 PIN', el('div', {},
    el('p', { class: 'hint' }, '이 창을 닫으면 다시 볼 수 없습니다. 본인에게 직접 전달해 주세요. 14일 안에 첫 로그인을 해야 합니다.'),
    el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, '성명'), el('th', {}, '임시 PIN'), el('th', {}, ''))), el('tbody', {}, issued.map((p) => el('tr', {}, el('td', {}, p.name), el('td', { class: 'pin-big' }, p.pin), el('td', {}, button('안내장', () => showSlip(p), 'small'))))))),
    el('div', { class: 'actions' }, button('복사', attempt(async () => { await navigator.clipboard.writeText(lines); toast('복사했습니다. 엑셀에 붙여 넣을 수 있습니다.'); })), button('목록 인쇄', () => window.print()), button('안내장 모두 인쇄', attempt(() => printSlips(issued, true))), button('닫기', () => { if (confirm('임시 PIN을 모두 옮겨 적었나요?')) d.close(); }, 'main'))), { wide: true });
  d.addEventListener('cancel', (e) => e.preventDefault());
}
function addUsers() {
  const area = el('textarea', { name: 'names', rows: 10, required: true, placeholder: '김하나\n이두리\n박세나(과학)' });
  editor('교직원 등록', [
    el('label', { class: 'field' }, el('span', {}, '성명(한 줄에 한 명)'), area, el('small', {}, '동명이인은 "김하나(과학)"처럼 구분해 주세요. 로그인할 때도 같은 이름을 씁니다.')),
  ], async (f) => {
    const people = f.names.split('\n').map((s) => s.trim()).filter(Boolean).map((name) => ({ name }));
    const res = await call('/api/admin/users/add', { people }), { issued } = res;
    showPins(issued);
    if (res.skipped?.length) toast(`이미 등록된 ${res.skipped.length}명은 건너뛰었습니다.`);
    const users = res.users || (await call('/api/admin/users')).users;
    for (const p of issued) { const u = users.find((x) => x.name === p.name); if (u) fresh.set(u.id, p.pin); }
    attempt(usersTab)(users);
  });
}
// 전근 등으로 여러 명을 한 번에 중지하거나 삭제합니다.
function manageMany(users) {
  const boxes = users.map(() => el('input', { type: 'checkbox', onchange: () => update() })), note = el('p', { class: 'hint', role: 'status' });
  const chosen = () => users.filter((u, i) => boxes[i].checked);
  const pick = (test) => () => { users.forEach((u, i) => { boxes[i].checked = test(u); }); update(); };
  const act = (action, label, question) => attempt(async () => {
    const ids = chosen().map((u) => u.id);
    if (!ids.length) throw new Error('교직원을 선택해 주세요.');
    if (question && !confirm(`${ids.length}명을 ${question}`)) return;
    let res;
    try { res = await call('/api/admin/users/many', { ids, action }); } catch (e) { throw e.status === 404 ? new Error('서버 코드를 새 버전으로 배포한 뒤에 쓸 수 있습니다.') : e; }
    d.close(); toast(`${res.count}명을 ${label}했습니다.`); await usersTab(res.users);
  });
  const update = () => { note.textContent = `${chosen().length}명 선택`; };
  const d = dialog('여러 명 관리', el('div', {},
    el('div', { class: 'actions pick' }, button('1년 넘게 접속하지 않은 사람', pick((u) => u.lastLogin && Date.now() - u.lastLogin > 365 * 864e5), 'small'), button('중지된 사람', pick((u) => !u.active), 'small'), button('모두 해제', pick(() => false), 'small')),
    el('div', { class: 'people' }, users.map((u, i) => el('label', {}, boxes[i], el('span', {}, u.name), el('small', {}, u.active ? (u.waiting ? '첫 로그인 전' : '사용 중') : '중지')))), note,
    el('div', { class: 'actions' }, button('삭제', act('delete', '삭제', '삭제할까요? 명단에서 사라지며 되돌릴 수 없습니다.'), 'danger left'), button('중지', act('suspend', '중지', '중지할까요? 모든 기기에서 로그아웃됩니다.')), button('재개', act('activate', '재개', '')), button('닫기', () => d.close(), 'main'))), { wide: true });
  update();
}
function manageUser(u) {
  const act = (action, question, done, extra) => attempt(async () => {
    if (question && !confirm(question)) return;
    const res = await call('/api/admin/users/action', { id: u.id, action, ...extra });
    d.close();
    if (res.issued) { fresh.set(u.id, res.issued[0].pin); showPins(res.issued); } else toast(done);
    await usersTab(res.users);
  });
  const d = dialog(u.name, el('div', {},
    el('p', { class: 'hint' }, `마지막 로그인 ${when(u.lastLogin)}`),
    el('div', { class: 'actions' },
      u.active && button('안내장 출력', attempt(async () => { d.close(); await openSlip(u); }), 'main'),
      u.locked && button('잠금 해제', act('unlock', '', '잠금을 풀었습니다.'), 'main'),
      button('PIN 초기화', act('reset', `${u.name} 님의 PIN을 초기화할까요? 모든 기기에서 로그아웃됩니다.`)),
      button('성명 수정', () => { d.close(); editor('교직원 정보 수정', [field('성명', 'name', u.name, { required: true, maxlength: 30 })], async (f) => { attempt(usersTab)((await call('/api/admin/users/action', { id: u.id, action: 'edit', ...f })).users); }); }),
      u.active ? button('계정 중지', act('suspend', `${u.name} 님의 접속을 막을까요?`, '계정을 중지했습니다.'), 'danger') : button('계정 재개', act('activate', '', '계정을 다시 열었습니다.'), 'main')),
    el('div', { class: 'panel-head' }, el('h3', {}, `접속 중인 기기 ${u.devices.length}대`), u.devices.length > 0 && button('모두 로그아웃', act('logout', '모든 기기에서 로그아웃할까요?', '모든 기기에서 로그아웃했습니다.'), 'small')),
    u.devices.map((s) => el('div', { class: 'row' }, el('span', { class: 'open' }, s.device, el('small', {}, `${s.persistent ? '자동 접속' : '일반 접속'} · ${when(s.lastSeen)}`)), button('로그아웃', act('logoutDevice', '', '로그아웃했습니다.', { device: s.id }), 'small'))),
    el('div', { class: 'actions' },
      button('계정 삭제', act('delete', `${u.name} 님의 계정을 삭제할까요?\n모든 기기에서 바로 로그아웃되고 명단에서 사라집니다. 되돌릴 수 없습니다.${u.active ? '\n잠시만 막으려면 취소하고 "계정 중지"를 눌러 주세요.' : ''}`, `${u.name} 님의 계정을 삭제했습니다.`), 'danger left'),
      button('닫기', () => d.close()))));
}
// 받아 둔 명단이 있으면 먼저 보여 주고 뒤에서 새로 받습니다. given: 방금 서버가 함께 보내 준 명단
let lastUsers = null, usersTurn = 0;
async function usersTab(given) {
  const turn = ++usersTurn;
  if (!given && lastUsers && tab === 'users') drawUsers(lastUsers);
  const users = given || (await call('/api/admin/users')).users;
  if (turn !== usersTurn) return; // 그 사이 더 새로운 명단을 받았으면 늦게 온 것은 버립니다
  lastUsers = users;
  drawUsers(users);
}
function drawUsers(users) {
  users.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  if (tab !== 'users') return;
  const status = (u) => (!u.active ? ['중지', 'bad'] : u.locked ? ['잠김', 'bad'] : u.expired ? ['임시 PIN 만료', 'warn'] : u.waiting ? ['첫 로그인 전', 'warn'] : ['사용 중', '']);
  $('#view').replaceChildren(el('section', { class: 'panel' },
    el('div', { class: 'panel-head' }, el('h2', {}, `교직원 ${users.length}명`), users.length > 0 && button('안내장 한꺼번에 출력', attempt(printMany)), users.length > 1 && button('여러 명 관리', () => manageMany(users)), button('교직원 등록', addUsers, 'main')),
    el('p', { class: 'hint' }, '성명을 누르면 접속 안내장(성명, 임시 PIN, QR코드)을 출력할 수 있습니다.'),
    users.length ? el('div', { class: 'scroll' }, el('table', {},
      el('thead', {}, el('tr', {}, ['성명', '상태', '마지막 로그인', '기기', ''].map((h) => el('th', {}, h)))),
      el('tbody', {}, users.map((u) => { const [label, cls] = status(u); return el('tr', {}, el('td', {}, el('button', { type: 'button', class: 'name', onclick: () => manageUser(u) }, u.name)), el('td', { class: `status ${cls}` }, label), el('td', {}, when(u.lastLogin)), el('td', {}, `${u.devices.length}대`), el('td', {}, button('관리', () => manageUser(u), 'small'))); })))) : el('p', { class: 'hint' }, '아직 등록된 교직원이 없습니다.')));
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
// 게시 내용과 따로 저장되는 설정: 학교일정, 나눔 서랍, 업무 도구. 나눔 서랍에 올라온 글은 담지 않습니다.
async function readSettings() {
  const [school, share, tools] = await Promise.all(['school', 'share', 'tools'].map((k) => call(`/api/admin/${k}`)));
  return { school: school.set, drawers: { name: share.menu.name, show: share.menu.show, items: share.menu.items, picks: share.picks }, tools };
}
async function putSettings(s) { // 하나가 막혀도 나머지는 되돌립니다
  const failed = [];
  for (const [name, path, body] of [['나눔 서랍', 'share/set', s.drawers], ['업무 도구', 'tools/save', s.tools], ['학교일정', 'school/save', s.school]]) if (body) try { await call(`/api/admin/${path}`, body); } catch (e) { if (e.status === 401) throw e; failed.push(name); }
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
    const too = settings && confirm('이 파일에는 학교일정, 나눔 서랍, 업무 도구의 설정도 들어 있습니다. 설정도 되돌릴까요? 설정은 게시를 누르지 않아도 바로 교직원 화면에 나갑니다.');
    await saving;
    await call('/api/admin/draft', { content: body, rev: state.rev });
    const failed = too ? await putSettings(settings) : [];
    tab = 'screen';
    await start();
    toast(failed.length ? `내용은 불러왔지만 ${failed.join(', ')} 설정은 되돌리지 못했습니다.` : '불러왔습니다. 확인한 뒤 게시를 눌러 주세요.');
  }) });
  $('#view').replaceChildren(
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '백업 파일'), button('내려받기', attempt(async () => {
      const settings = await readSettings();
      const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ ...state.content, settings }, null, 2)], { type: 'application/json' })), download: `더불어숲-백업-${state.today}.json` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    })), button('불러오기', () => file.click()), file), el('p', { class: 'hint' }, '주요공지, 링크, 화면 글자, 추억의 글과 주소, 학교일정과 나눔 서랍과 업무 도구의 설정이 담깁니다. 사진 파일, 영상, 나눔 서랍에 올라온 글, 교직원 명단은 들어가지 않습니다.')),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '이전에 게시한 내용')),
      state.versions.length ? state.versions.map((v, i) => el('div', { class: 'row' }, el('span', { class: 'open' }, when(v.at), el('small', {}, i === 0 ? `${v.note} · 현재 화면` : v.note)),
        i > 0 && button('이 상태로 되돌리기', attempt(async () => { if (!confirm('교직원 화면을 이 상태로 바로 되돌릴까요? 게시하지 않은 변경 내용은 사라집니다.')) return; await saving; await start((await call('/api/admin/revert', { id: v.id })).state); toast('되돌렸습니다.'); }), 'small'))) : el('p', { class: 'hint' }, '아직 게시한 내용이 없습니다.')));
}

// 오래 두었다가 돌아오면 다른 곳에서 바꾼 내용을 받습니다. 저장하는 중이거나 창을 열어 둔 때는 그대로 둡니다.
onReturn(async () => { if (!state) return; await saving; start().catch(() => {}); });

if (admin.token) {
  app.replaceChildren(el('p', { class: 'empty' }, '불러오는 중입니다…'));
  try { await start(); } catch (e) { if (e.status !== 401) showLogin(e.message); }
} else showLogin();
