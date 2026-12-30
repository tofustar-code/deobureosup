// 진로활동 확인: 권한이 있는 교직원이 맡은 학급의 초안을 보고 내려받습니다.
// 받은 내용은 이 창에만 있고 기기에 저장하지 않습니다. 무엇을 볼 수 있는지는 서버가 정합니다.
import { $, api, dressSite, el, onReturn, preview, session, shortNo, surveyTable, toast } from './common.js?v=20261230d';
import { download, makeBook } from './excel.js?v=20261230d';

const view = $('#view'), enc = new TextEncoder(), LIMIT = 1500;
const bytes = (s) => enc.encode(s).length, day = (ms) => new Date(ms).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
let me = null, at = null, rows = [], find = '', tab = '';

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
  rows = got.rows.map((r) => ({ ...r, no: shortNo(r.no) })); if (!tabs().some((t) => t.key === tab)) tab = tabs()[0]?.key || ''; find = ''; draw();
}
const quiet = (fn) => async (...a) => { try { await fn(...a); } catch (e) { if (e.status !== 423) toast(e.message); } };
const label = () => `${at.grade}학년 ${at.cls ? `${at.cls}반` : '전체'}`;
// 시트: 종합은 영역마다, 활동별 글은 활동마다 하나
const ORDER = ['종합', '진로검사', '진로활동', '수업활동', '동아리활동'], keyOf = (r) => `${r.kind}|${r.kind === '종합' ? r.area : r.title}`;
function tabs() {
  const all = new Map();
  for (const r of rows) { const key = keyOf(r); if (!all.has(key)) all.set(key, { key, kind: r.kind, title: r.kind === '종합' ? r.area : r.title, rows: [] }); all.get(key).rows.push(r); }
  return [...all.values()].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (b.title === '진로활동') - (a.title === '진로활동') || a.title.localeCompare(b.title, 'ko'));
}
const shown = () => rows.filter((r) => keyOf(r) === tab && (!find || `${r.no} ${r.name}`.includes(find)));

function draw(loading) {
  const grades = [...new Set(me.classes.map((c) => c.grade))], whole = grades.filter((g) => me.scope === 'all' || me.scope === `g${g}`);
  const chip = (text, on, run) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onclick: quiet(run) }, text);
  const c = me.classes.filter((x) => x.grade === at.grade && (!at.cls || x.cls === at.cls)), until = Math.min(...c.map((x) => x.until));
  const sheets = tabs(), now = sheets.find((t) => t.key === tab), kinds = [...new Set(sheets.map((t) => t.kind))];
  view.replaceChildren(surveys(),
    me.classes.length > 1 || whole.length ? el('div', { class: 'chips', role: 'group', 'aria-label': '학급' }, grades.flatMap((g) => [whole.includes(g) && chip(`${g}학년 전체`, at.grade === g && !at.cls, () => pick(g, 0)), ...me.classes.filter((x) => x.grade === g).map((x) => chip(`${g}-${x.cls}`, at.grade === g && at.cls === x.cls, () => pick(g, x.cls)))])) : '',
    el('div', { class: 'record-head' }, el('h2', {}, label()), loading ? '' : [
      el('button', { type: 'button', class: 'btn main', onclick: quiet(save) }, '모든 시트 엑셀로 내려받기'), el('button', { type: 'button', class: 'btn', onclick: quiet(print) }, '이 시트 인쇄')]),
    el('p', { class: 'hint' }, `관찰과 평가를 확인해야 하는 초안입니다. ${day(until)}까지 볼 수 있습니다. 열람, 인쇄, 내려받기는 접속 기록에 남습니다.`),
    loading ? el('p', { class: 'empty' }, '불러오는 중입니다…') : el('div', { class: 'record-tools' },
      el('div', { class: 'record-tabs', role: 'group', 'aria-label': '시트' }, kinds.map((k) => el('div', { class: 'record-tab' }, el('b', {}, k), el('div', { class: 'chips' }, sheets.filter((s) => s.kind === k).map((s) => chip(`${s.title} ${s.rows.length}`, s.key === tab, async () => { tab = s.key; draw(); })))))),
      now ? el('h3', { class: 'record-now' }, `${now.kind === '종합' ? '종합' : now.kind} · ${now.title}`) : '',
      now && now.kind !== '종합' && absent(now) ? el('p', { class: 'hint record-absent' }, `이 활동의 글이 없는 번호 ${absent(now)} (전출한 학생이나 빈 번호가 섞일 수 있습니다)`) : '',
      el('input', { type: 'search', placeholder: '학번이나 성명 찾기', 'aria-label': '학번이나 성명 찾기', value: find, oninput: (e) => { find = e.target.value.trim(); list(); } })),
    el('div', { id: 'records' }));
  if (!loading) list();
  $('#sign')?.remove();
  document.body.append(el('p', { id: 'sign' }, `${label()} 진로활동 초안 · ${me.name} · ${new Date().toLocaleString('ko-KR')} · 학생 개인정보이므로 쓴 뒤 파기`));
}
function list() {
  const people = new Map();
  for (const r of shown()) { const k = `${r.no} ${r.name}`; if (!people.has(k)) people.set(k, []); people.get(k).push(r); }
  $('#records').replaceChildren(...(people.size ? [...people].map(([who, rs]) => el('article', { class: 'record' }, el('h3', {}, who), rs.map(block))) : [el('p', { class: 'empty' }, '맞는 학생이 없습니다.')]));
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
  download(await makeBook(all.map((t) => ({ name: `${t.kind === '종합' ? '종합' : t.kind.replace(/^진로(?=검사)|활동$/g, '')}_${t.title}`, widths: [10, 10, 14, 12, 90, 9, 11], rows: [['학번', '성명', '영역', '과목', '특기사항', '바이트', '교사 확인'], ...t.rows.map((r) => [r.no, r.name, r.area, r.subject, r.text, bytes(r.text), r.checked ? '확인' : '확인 전'])] }))), `${label()} 진로활동 초안.xlsx`);
}
async function print() { await call('/api/records/saved', { ...at, kind: 'print' }); window.print(); }

if (preview) enter('').catch((e) => view.replaceChildren(el('p', { class: 'error' }, e.message))); else if (session.token) lock();
onReturn(() => { if (me && !preview) lock('자리를 비운 사이 잠갔습니다. PIN을 다시 입력해 주세요.'); });
