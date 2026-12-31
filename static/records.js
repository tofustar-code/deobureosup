// 진로활동 확인: 권한이 있는 교직원이 맡은 학급의 초안을 보고 내려받습니다.
// 받은 내용은 이 창에만 있고 기기에 저장하지 않습니다. 무엇을 볼 수 있는지는 서버가 정합니다.
import { $, api, dressSite, el, onReturn, preview, session, shortNo, surveyTable, toast } from './common.js?v=20270101a';
const excel = () => import('./excel.js?v=20270101a'); // 파일을 만들 때만 불러옵니다

const view = $('#view'), enc = new TextEncoder(), LIMIT = 1500;
const bytes = (s) => enc.encode(s).length, day = (ms) => new Date(ms).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
let me = null, at = null, rows = [], find = '', tab = '', group = 'job', whole = false;
const off = new Set(); // 초안에 넣지 않기로 한 항목
// 큰 탭 세 개와 '그 밖의 기록'
const GROUPS = { job: ['희망 직업', ['희망직업']], test: ['진로검사', ['진로검사']], act: ['진로활동', ['진로활동']], etc: ['그 밖의 기록', ['종합', '수업활동', '동아리활동']] };
const inGroup = (g) => tabs().filter((t) => GROUPS[g][1].includes(t.kind)), openGroup = (g) => { group = g; const l = inGroup(g); if (!l.some((t) => t.key === tab)) tab = l[0]?.key || ''; };

if (!preview && !session.token) location.replace('login.html');
dressSite();
const title = (name) => { if (name) { document.title = `${name} | 더불어숲`; $('h1').textContent = name; } }; // 관리자가 정한 이름
title(!preview && session.lastHome?.me?.recordsName);
async function call(path, body = {}) {
  try { return await api(path, { ...body, ticket: me?.ticket || '' }); } catch (e) {
    if (e.status === 401) { if (!preview) { session.clear(); location.replace('login.html'); } }
    else if (e.status === 423) lock(e.message);
    throw e;
  }
}

// ---------- 들어가기 ----------
function lock(message = '') {
  me = at = null; rows = [];
  const error = el('p', { class: 'error', role: 'alert', hidden: !message }, message), submit = el('button', { class: 'btn main' }, '확인');
  const pin = el('input', { type: 'password', class: 'pin', inputmode: 'numeric', maxlength: 6, pattern: '\\d{6}', required: true, autocomplete: 'current-password' });
  view.replaceChildren(el('form', { class: 'record-gate', onsubmit: async (e) => { e.preventDefault(); submit.disabled = true; error.hidden = true; try { await enter(pin.value); } catch (x) { error.textContent = x.message; error.hidden = false; pin.value = ''; pin.focus(); } finally { submit.disabled = false; } } },
    el('p', {}, '학생 개인정보가 있어 PIN을 한 번 더 확인합니다.'), el('label', { class: 'field' }, el('span', {}, 'PIN 6자리'), pin), error, submit));
  pin.focus();
}
async function enter(pin) {
  me = await call('/api/records/open', { pin }); title(me.menu);
  if (!me.classes.length) { view.replaceChildren(surveys(), el('p', { class: 'empty' }, '지금 볼 수 있는 초안이 없습니다.')); return; }
  await pick(me.classes[0].grade, me.classes[0].cls);
}

// ---------- 만족도 결과(통계만) ----------
let opened = false;
function surveys() {
  const all = me.surveys || []; // 예전 서버에는 없습니다
  if (!all.length) return '';
  const box = el('details', { class: 'record-survey', open: opened }, el('summary', {}, `만족도 조사 결과 ${all.length}건`), all.map((s) => el('section', {}, el('h3', {}, s.title), el('p', { class: 'hint' }, [s.date.replaceAll('-', '. '), s.target, `응답 ${s.people}명`].filter(Boolean).join(' · ')), surveyTable(s))));
  box.addEventListener('toggle', () => { opened = box.open; });
  return box;
}

// ---------- 학급 고르기 ----------
let turn = 0;
async function pick(grade, cls) {
  const mine = ++turn;
  at = { grade, cls }; rows = []; draw(true);
  const got = await call('/api/records/list', at);
  if (mine !== turn) return; // 그 사이 다른 학급을 골랐으면 버립니다
  rows = got.rows.map((r) => ({ ...r, no: shortNo(r.no) })); if (!inGroup(group).length) group = Object.keys(GROUPS).find((g) => inGroup(g).length) || 'job'; openGroup(group); find = ''; whole = false; draw();
}
const quiet = (fn) => async (...a) => { try { await fn(...a); } catch (e) { if (e.status !== 423) toast(e.message); } };
const label = () => `${at.grade}학년 ${at.cls ? `${at.cls}반` : '전체'}`;
// 시트: 종합은 영역마다, 활동별 글은 활동마다 하나
const ORDER = ['종합', '희망직업', '진로검사', '진로활동', '수업활동', '동아리활동'], keyOf = (r) => `${r.kind}|${r.kind === '종합' ? r.area : r.title}`;
function tabs() {
  const all = new Map();
  for (const r of rows) { const key = keyOf(r); if (!all.has(key)) all.set(key, { key, kind: r.kind, title: r.kind === '종합' ? r.area : r.title, rows: [] }); all.get(key).rows.push(r); }
  return [...all.values()].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (b.title === '진로활동') - (a.title === '진로활동') || a.title.localeCompare(b.title, 'ko'));
}
const shown = () => rows.filter((r) => keyOf(r) === tab && (!find || `${r.no} ${r.name}`.includes(find)));

function draw(loading) {
  const grades = [...new Set(me.classes.map((c) => c.grade))], full = grades.filter((g) => me.scope === 'all' || me.scope === `g${g}`);
  const chip = (text, on, run) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onclick: quiet(run) }, text);
  const c = me.classes.filter((x) => x.grade === at.grade && (!at.cls || x.cls === at.cls)), until = Math.min(...c.map((x) => x.until));
  view.replaceChildren(
    el('section', { class: 'record-guide' }, el('h2', {}, '사용 순서'), el('ol', {}, ['학급을 고릅니다.', '희망 직업, 진로검사, 진로활동을 눌러 기록을 봅니다.', '맨 아래에서 초안에 넣을 것을 체크하고 엑셀로 내려받습니다.'].map((t) => el('li', {}, t)))),
    me.classes.length > 1 || full.length ? el('div', { class: 'chips record-classes', role: 'group', 'aria-label': '학급' }, grades.flatMap((g) => [full.includes(g) && chip(`${g}학년 전체`, at.grade === g && !at.cls, () => pick(g, 0)), ...me.classes.filter((x) => x.grade === g).map((x) => chip(`${g}-${x.cls}`, at.grade === g && at.cls === x.cls, () => pick(g, x.cls)))])) : '',
    el('div', { class: 'record-head' }, el('h2', {}, label())),
    el('p', { class: 'hint' }, `관찰과 평가를 확인해야 하는 초안입니다. ${day(until)}까지 볼 수 있습니다. 열람, 인쇄, 내려받기는 접속 기록에 남습니다.`),
    ...(loading ? [el('p', { class: 'empty' }, '불러오는 중입니다…')] : [
      el('div', { class: 'record-big', role: 'group', 'aria-label': '항목' }, ['job', 'test', 'act'].map((g) => el('button', { type: 'button', 'aria-pressed': String(group === g), onclick: () => { openGroup(g); draw(); } }, GROUPS[g][0], el('small', {}, inGroup(g).length ? `${new Set(inGroup(g).flatMap((t) => t.rows.map((r) => r.no + r.name))).size}명` : '없음')))),
      el('div', { id: 'panel' }), draft(),
      el('div', { class: 'record-more' }, inGroup('etc').length ? el('button', { type: 'button', class: 'btn', 'aria-pressed': String(group === 'etc'), onclick: () => { openGroup('etc'); draw(); $('#panel').scrollIntoView({ block: 'start' }); } }, '그 밖의 기록 보기(종합, 수업활동, 동아리활동)') : '', el('button', { type: 'button', class: 'btn', onclick: quiet(save) }, '모든 기록을 시트별 엑셀로 내려받기'))]),
    surveys());
  if (!loading) panel();
  $('#sign')?.remove();
  document.body.append(el('p', { id: 'sign' }, `${label()} 진로활동 초안 · ${me.name} · ${new Date().toLocaleString('ko-KR')} · 학생 개인정보이므로 쓴 뒤 파기`));
}
function panel() {
  const sheets = inGroup(group), now = sheets.find((t) => t.key === tab), kinds = [...new Set(sheets.map((t) => t.kind))];
  const print1 = el('button', { type: 'button', class: 'btn', onclick: quiet(print) }, '이 화면 인쇄');
  if (!now) return $('#panel').replaceChildren(el('p', { class: 'empty' }, `아직 올라온 ${GROUPS[group][0]} 기록이 없습니다.`));
  if (group === 'job') return $('#panel').replaceChildren(el('h3', { class: 'record-now' }, '희망 직업'), jobTable(), el('div', { class: 'record-act' }, print1));
  const chip = (s) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(s.key === tab), onclick: () => { tab = s.key; panel(); } }, `${s.title} ${s.rows.length}`);
  $('#panel').replaceChildren(el('div', { class: 'record-tools' },
    el('div', { class: 'record-tabs', role: 'group', 'aria-label': '시트' }, sheets.length > 1 ? kinds.map((k) => el('div', { class: 'record-tab' }, kinds.length > 1 && el('b', {}, k), el('div', { class: 'chips' }, sheets.filter((s) => s.kind === k).map(chip)))) : ''),
    el('h3', { class: 'record-now' }, `${now.kind} · ${now.title}`),
    now.kind !== '종합' && absent(now) ? el('p', { class: 'hint record-absent' }, `이 활동의 글이 없는 번호 ${absent(now)} (전출한 학생이나 빈 번호가 섞일 수 있습니다)`) : '',
    el('input', { type: 'search', placeholder: '학번이나 성명 찾기', 'aria-label': '학번이나 성명 찾기', value: find, oninput: (e) => { find = e.target.value.trim(); list(); } }), print1),
  el('div', { id: 'records' }));
  list();
}
function list() {
  const by = new Map();
  for (const r of shown()) { const k = `${r.no} ${r.name}`; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  $('#records').replaceChildren(...(by.size ? [...by].map(([who, rs]) => el('article', { class: 'record' }, el('h3', {}, who), rs.map(block))) : [el('p', { class: 'empty' }, '맞는 학생이 없습니다.')]));
}

// ---------- 희망 직업 ----------
const TERMS = ['1학기', '2학기'];
// 학생마다 한 사람: 희망 직업은 학기별로, 진로검사와 진로활동은 활동 이름 순서로 모읍니다
function people() {
  const all = new Map();
  for (const t of tabs()) for (const r of t.rows) {
    const k = `${r.no} ${r.name}`; if (!all.has(k)) all.set(k, { no: r.no, name: r.name, jobs: {}, list: [] });
    if (r.kind === '희망직업') all.get(k).jobs[r.title] = r; else if (r.kind === '진로검사' || r.kind === '진로활동') all.get(k).list.push({ ...r, key: t.key });
  }
  return [...all.values()].sort((x, y) => x.no.localeCompare(y.no, 'ko', { numeric: true }) || x.name.localeCompare(y.name, 'ko'));
}
function jobTable() {
  const cell = (r) => (r ? [r.text, !r.checked && el('span', { class: 'record-tag' }, '확인 전')] : '-');
  return el('div', {}, inGroup('job').map((t) => absent(t) && el('p', { class: 'hint record-absent' }, `${t.title}에 내지 않은 번호 ${absent(t)} (전출한 학생이나 빈 번호가 섞일 수 있습니다)`)),
    el('table', { class: 'record-jobs' }, el('thead', {}, el('tr', {}, ['학번', '성명', ...TERMS].map((h) => el('th', {}, h)))), el('tbody', {}, people().filter((p) => TERMS.some((t) => p.jobs[t])).map((p) => el('tr', {}, el('td', {}, p.no), el('td', {}, p.name), TERMS.map((t) => el('td', {}, cell(p.jobs[t]))))))));
}

// ---------- 생기부 초안: 체크한 것만 학생별로 이어 붙입니다. 이 창에서만 만들고 서버로 보내지 않습니다 ----------
function drafts() {
  return people().map((p) => {
    const term = !off.has('job') && ['2학기', '1학기'].find((t) => p.jobs[t]), job = term && p.jobs[term], used = p.list.filter((r) => !off.has(r.kind) && !off.has(r.key));
    return { no: p.no, name: p.name, job: job ? job.text : '', text: used.map((r) => r.text.trim()).join(' '), what: [job && `희망 직업(${term})`, ...used.map((r) => `${r.kind}: ${r.title}`)].filter(Boolean).join(', '), ok: [job, ...used].filter(Boolean).every((r) => r.checked) };
  }).filter((d) => d.job || d.text);
}
function draft() {
  const box = el('section', { class: 'record-draft' }), test = inGroup('test'), act = inGroup('act'), job = inGroup('job');
  if (!test.length && !act.length && !job.length) return '';
  const tick = (key, text, lock) => el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: !off.has(key), disabled: lock, onchange: (e) => { if (e.target.checked) off.delete(key); else off.add(key); const at = key; paint(); box.querySelector(`[data-key="${CSS.escape(at)}"]`)?.focus({ preventScroll: true }); }, 'data-key': key }), el('span', {}, text));
  const part = (kind, l) => l.length ? el('div', { class: 'record-pick' }, tick(kind, kind), l.length > 1 || l[0].title !== kind ? el('div', { class: 'record-sub' }, l.map((t) => tick(t.key, `${t.title} (${t.rows.length}명)`, off.has(kind)))) : '') : '';
  function paint() {
    const l = drafts(), over = l.filter((d) => bytes(d.text) > LIMIT).length, wait = l.filter((d) => !d.ok).length, bare = off.has('job') || !job.length ? 0 : l.filter((d) => !d.job).length;
    const one = (d) => { const n = bytes(d.text); return el('article', { class: 'record' }, el('h3', {}, `${d.no} ${d.name}`), el('div', { class: 'record-block' }, el('div', { class: 'record-top' }, d.job ? el('h4', {}, `희망분야: ${d.job}`) : bare > 0 && el('h4', { class: 'record-over' }, '희망분야: 비어 있음'), !d.ok && el('span', { class: 'record-tag' }, '교사 확인 전'), el('small', { class: n > LIMIT ? 'over' : '' }, `${n.toLocaleString()} / ${LIMIT.toLocaleString()}바이트`)), el('p', { class: 'record-text' }, d.text || '(진로활동 특기사항 없음)'))); };
    box.replaceChildren(...[el('h2', {}, '생기부 초안 만들기'), el('p', { class: 'hint' }, '넣을 항목을 체크합니다. 희망 직업은 가장 최근 학기 것을 희망분야 칸에, 진로검사와 진로활동은 이어서 특기사항 칸에 넣습니다.'),
      inGroup('etc').some((t) => t.kind === '종합' && t.title === '진로활동') && el('p', { class: 'hint' }, "진로부에서 직접 고쳐 쓴 글은 여기에 들어오지 않습니다. 아래 '그 밖의 기록'의 종합에서 견주어 보고 옮겨 주세요."),
      el('div', { class: 'record-picks' }, job.length ? el('div', { class: 'record-pick' }, tick('job', '희망 직업')) : '', part('진로검사', test), part('진로활동', act)),
      el('p', { role: 'status' }, el('b', {}, `${l.length}명`), wait ? ` · 교사 확인 전 ${wait}명` : '', over ? el('b', { class: 'record-over' }, ` · 글자 수를 넘은 학생 ${over}명(엑셀에서 줄여 주세요)`) : ''),
      bare ? el('p', { class: 'record-over' }, `희망분야가 빈 학생 ${bare}명. 정하지 못한 학생도 '진로탐색 중임.'처럼 입력해야 합니다.`) : '',
      el('button', { type: 'button', class: 'btn main record-get', disabled: !l.length, onclick: quiet(saveDraft) }, '체크한 항목을 엑셀로 내려받기'),
      l.length ? el('h3', {}, '미리 보기') : '', ...(whole ? l : l.slice(0, 3)).map(one), l.length > 3 ? el('button', { type: 'button', class: 'btn', onclick: () => { whole = !whole; paint(); } }, whole ? '세 명만 보기' : `나머지 ${l.length - 3}명도 보기`) : ''].filter(Boolean));
  }
  paint();
  return box;
}
async function saveDraft() {
  const l = drafts(), all = people(), mark = (r) => (r.checked ? '확인' : '확인 전');
  await call('/api/records/saved', { ...at, kind: 'file' });
  const jobs = off.has('job') ? [] : all.filter((p) => TERMS.some((t) => p.jobs[t])), used = all.flatMap((p) => p.list.filter((r) => !off.has(r.kind) && !off.has(r.key)));
  const { download, makeBook } = await excel();
  download(await makeBook([
    { name: '생기부 초안', widths: [10, 10, 22, 90, 9, 50, 11], rows: [['학번', '성명', '희망분야', '진로활동 특기사항', '바이트', '넣은 항목', '교사 확인'], ...l.map((d) => [d.no, d.name, d.job, d.text, bytes(d.text), d.what, d.ok ? '확인' : '확인 전'])] },
    ...(jobs.length ? [{ name: '희망 직업', widths: [10, 10, 24, 24], rows: [['학번', '성명', ...TERMS], ...jobs.map((p) => [p.no, p.name, ...TERMS.map((t) => p.jobs[t]?.text || '')])] }] : []),
    ...(used.length ? [{ name: '진로검사, 진로활동', widths: [10, 10, 12, 30, 90, 9, 11], rows: [['학번', '성명', '종류', '활동', '글', '바이트', '교사 확인'], ...used.map((r) => [r.no, r.name, r.kind, r.title, r.text, bytes(r.text), mark(r)])] }] : []),
  ]), `${label()} 생기부 초안.xlsx`);
}
// 활동별 시트에서 우리 반의 빠진 번호. 초안에 나온 가장 큰 번호까지만 셉니다
function absent(now) {
  const seats = (l) => l.map((r) => /^([1-3])([1-9]|1\d|20)(\d{2})$/.exec(shortNo(r.no))).filter(Boolean).map((m) => [`${m[1]}-${m[2]}`, +m[3]]), have = new Map(), top = new Map();
  for (const [c, n] of seats(now.rows)) { if (!have.has(c)) have.set(c, new Set()); have.get(c).add(n); }
  for (const [c, n] of seats(rows)) top.set(c, Math.max(top.get(c) || 0, n));
  return [...have.keys()].sort((x, y) => x.localeCompare(y, 'ko', { numeric: true })).map((c) => [c, Array.from({ length: top.get(c) }, (_, i) => i + 1).filter((i) => !have.get(c).has(i))]).filter(([, l]) => l.length).map(([c, l]) => `${c}: ${l.join(', ')}번`).join(' / ');
}
function block(r) {
  const n = bytes(r.text), whole = r.kind === '종합', box = el('div', { class: 'record-block' });
  const memo = () => el('p', { class: 'record-note' }, el('b', {}, `${r.noteBy}: `), r.note);
  const edit = () => {
    const input = el('textarea', { rows: 2, maxlength: 300, 'aria-label': `${r.name} 의견`, placeholder: '예: 진로체험 날 결석했습니다. 확인해 주세요.' }, r.note);
    const go = el('button', { type: 'button', class: 'btn main small', onclick: quiet(async () => { go.disabled = true; try { Object.assign(r, await call('/api/records/note', { id: r.id, note: input.value })); paint(); toast(r.note ? '관리자에게 의견을 남겼습니다.' : '의견을 지웠습니다.'); } finally { go.disabled = false; } }) }, '남기기');
    box.querySelector('.record-act').replaceChildren(input, go, el('button', { type: 'button', class: 'btn small', onclick: paint }, '닫기')); input.focus();
  };
  function paint() {
    box.replaceChildren(el('div', { class: 'record-top' }, el('h4', {}, (whole ? [r.area, r.subject] : [r.title, r.subject]).filter(Boolean).join(' · ')), !r.checked && el('span', { class: 'record-tag' }, '교사 확인 전'), el('small', { class: whole && n > LIMIT ? 'over' : '' }, whole ? `${n.toLocaleString()} / ${LIMIT.toLocaleString()}바이트` : `${n.toLocaleString()}바이트`)),
      el('p', { class: 'record-text' }, r.text), r.note ? memo() : '',
      el('div', { class: 'record-act' }, el('button', { type: 'button', class: 'btn small', onclick: async () => { try { await navigator.clipboard.writeText(r.text); toast('복사했습니다.'); } catch { toast('복사하지 못했습니다. 글을 끌어서 복사해 주세요.'); } } }, '복사'), el('button', { type: 'button', class: 'btn small', onclick: edit }, r.note ? '의견 고치기' : '고칠 점 알리기')));
  }
  paint();
  return box;
}

// ---------- 내보내기 ----------
async function save() {
  const all = tabs();
  if (!all.length) return toast('내려받을 내용이 없습니다.');
  await call('/api/records/saved', { ...at, kind: 'file' });
  const { download, makeBook } = await excel();
  download(await makeBook(all.map((t) => ({ name: `${t.kind === '종합' ? '종합' : t.kind.replace(/^진로(?=검사)|활동$/g, '')}_${t.title}`, widths: [10, 10, 14, 12, 90, 9, 11], rows: [['학번', '성명', '영역', '과목', '특기사항', '바이트', '교사 확인'], ...t.rows.map((r) => [r.no, r.name, r.area, r.subject, r.text, bytes(r.text), r.checked ? '확인' : '확인 전'])] }))), `${label()} 진로활동 초안.xlsx`);
}
async function print() { await call('/api/records/saved', { ...at, kind: 'print' }); window.print(); }

if (preview) enter('').catch((e) => view.replaceChildren(el('p', { class: 'error' }, e.message))); else if (session.token) lock();
onReturn(() => { if (me && !preview) lock('자리를 비운 사이 잠갔습니다. PIN을 다시 입력해 주세요.'); });
