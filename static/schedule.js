// 월간일정: 학교 일정 문서(구글)를 월간, 주간, 연간으로 보여 주고 PDF와 한글 문서로 만듭니다.
// 열면 지난번 일정을 먼저 보여 주고, 서버가 문서를 새로 읽은 내용으로 바꿉니다. 열어 두는 동안에는 3분마다 다시 봅니다.
import { $, COLORS, dressSite, el, loadView, onReturn, preview, session, setupAccount, toast } from './common.js?v=20270101j';
import { DAYS, addDay, holidayOf, nowDay, sayDay, weekDay } from './days.js?v=20270101j';

const EVERY = 3 * 60000, two = (n) => String(n).padStart(2, '0');
let plan = null, view = 'month', ago = false, day = nowDay(), part = '', word = '', parts = [], colors = new Map(), byDay = new Map();
const open = new Set(); // 연간에서 모두 편 달

// 주소 끝의 #week/2027-03-02로 보던 자리를 기억합니다
function readHash() { const m = location.hash.match(/^#(month|week|year)\/(\d{4}-\d\d-\d\d)(\/ago)?$/); if (m && !isNaN(Date.parse(m[2]))) { view = m[1]; day = m[2]; ago = !!m[3] && view !== 'year'; } }
const keepHash = () => history.replaceState(null, '', `${location.pathname}${location.search}#${view}/${day}${ago ? '/ago' : ''}`);
const schoolYear = (d) => +d.slice(0, 4) - (+d.slice(5, 7) < 3 ? 1 : 0);
const squeeze = (s) => s.replace(/[\s()·]/g, '');

// ---------- 일정 다듬기 ----------
// [교무]처럼 앞에 붙은 부서를 떼어 냅니다. (교무)처럼 둥근 괄호면 다른 곳에서 쓰인 부서일 때만 부서로 봅니다.
function sort() {
  const all = plan?.events || [], square = /^\[([^\]]{1,10})\]\s*(.+)$/s, round = /^\(([^)]{1,10})\)\s*(.+)$/s, seen = new Map();
  for (const e of all) { const m = e.t.match(square); if (m) seen.set(m[1].trim(), (seen.get(m[1].trim()) || 0) + 1); }
  parts = [...seen].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  colors = new Map(parts.map((p, i) => [p, COLORS[[0, 1, 6, 4, 3, 2, 5, 7][i % 8]][0]]));
  byDay = new Map();
  for (const e of all) {
    const m = e.t.match(square) || (seen.has(e.t.match(round)?.[1]) && e.t.match(round)), item = { d: e.d, end: e.e || '', part: m ? m[1].trim() : '', text: (m ? m[2] : e.t).trim() };
    if (!item.part && isRest(item.text, e.d)) continue; // 공휴일 이름은 날짜 옆에 나오므로 두 번 쓰지 않습니다
    if (!byDay.has(e.d)) byDay.set(e.d, []);
    byDay.get(e.d).push(item);
  }
  const box = $('#part');
  if (part && !seen.has(part)) part = '';
  box.replaceChildren(el('option', { value: '' }, '모든 부서'), ...parts.map((p) => el('option', { value: p, selected: p === part }, p)));
}
const isRest = (t, d) => { const h = holidayOf(d); return !!h && [squeeze(h), '대체공휴일', '크리스마스', '신정', '석가탄신일', '근로자의날'].includes(squeeze(t)); };
const on = (d) => (byDay.get(d) || []).filter((e) => (!part || e.part === part) && (!word || squeeze(e.part + e.text).toLowerCase().includes(squeeze(word).toLowerCase())));
const tone = (d) => (holidayOf(d) || weekDay(d) === 0 ? 'red' : weekDay(d) === 6 ? 'blue' : '');
const until = (e) => (e.end ? `${e.end.slice(5, 7) === e.d.slice(5, 7) ? '' : `${+e.end.slice(5, 7)}월 `}${+e.end.slice(8)}일까지` : '');

// ---------- 기간 ----------
function weeks(d) { // 그 달의 주들. 앞뒤 달의 날도 채웁니다
  const first = `${d.slice(0, 7)}-01`, out = [];
  for (let s = addDay(first, -weekDay(first)); s.slice(0, 7) <= d.slice(0, 7); s = addDay(s, 7)) out.push(Array.from({ length: 7 }, (_, i) => addDay(s, i)));
  return out;
}
const sunday = (d) => addDay(d, -weekDay(d)), weekOf = (d) => Array.from({ length: 7 }, (_, i) => addDay(sunday(d), i));
const monthsOf = (d) => Array.from({ length: 12 }, (_, i) => `${schoolYear(d) + (i > 9 ? 1 : 0)}-${two((i + 2) % 12 + 1)}`);
const daysOf = (m) => Array.from({ length: new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate() }, (_, i) => `${m}-${two(i + 1)}`);
const title = () => (view === 'month' ? `${+day.slice(0, 4)}년 ${+day.slice(5, 7)}월` : view === 'year' ? `${schoolYear(day)}학년도` : `${sayDay(sunday(day)).replace(/\(.*/, '')} ~ ${sayDay(addDay(sunday(day), 6)).replace(/\(.*/, '')}`);
function shift(step) {
  if (view === 'week') day = addDay(day, step * 7);
  else { const [y, m] = day.split('-').map(Number), n = new Date(Date.UTC(y, m - 1 + step * (view === 'year' ? 12 : 1), 1)).toISOString().slice(0, 10), now = nowDay(); day = n.slice(0, 7) === now.slice(0, 7) ? now : n; }
  draw();
}

// ---------- 그리기 ----------
function lit(text) { // 찾은 글을 표시합니다
  const i = word ? text.toLowerCase().indexOf(word.toLowerCase()) : -1;
  return i < 0 ? [text] : [text.slice(0, i), el('mark', {}, text.slice(i, i + word.length)), text.slice(i + word.length)];
}
const line = (e) => el('span', { class: 'ev', 'data-color': colors.get(e.part) || null }, e.part && el('b', {}, e.part), lit(e.text), e.end && el('small', {}, ` ${until(e)}`));
const number = (d, text) => el('div', { class: `num ${tone(d)}` }, el('b', {}, text), holidayOf(d) && el('small', {}, holidayOf(d)));
const row = (d, attrs = {}) => { const list = on(d); return el('div', { class: `week-row ${d === nowDay() ? 'today' : ''}`, 'data-day': d, ...attrs }, number(d, sayDay(d)), el('div', {}, list.length ? list.map(line) : el('span', { class: 'none' }, holidayOf(d) ? '쉬는 날입니다.' : '등록된 일정이 없습니다.'))); };
function month() {
  const m = day.slice(0, 7), filled = daysOf(m).filter((d) => on(d).length || holidayOf(d));
  return [el('div', { class: 'month' }, [...DAYS].map((d) => el('div', { class: 'dow' }, d)), weeks(day).flat().map((d) => {
    const list = on(d), other = d.slice(0, 7) !== m;
    return el('div', { class: `day ${other ? 'other' : ''} ${d === nowDay() ? 'today' : ''}`, onclick: () => !other && $(`.agenda [data-day="${d}"]`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) },
      number(d, other ? `${+d.slice(5, 7)}/${+d.slice(8)}` : String(+d.slice(8))), list.map(line), el('div', { class: 'dots' }, list.slice(0, 6).map((e) => el('i', { 'data-color': colors.get(e.part) || null }))));
  })), el('div', { class: 'agenda' }, filled.length ? filled.map((d) => row(d)) : null)];
}
function year() {
  return [el('div', { class: 'year-grid' }, monthsOf(day).map((m, i) => {
    const list = daysOf(m).flatMap((d) => [...(holidayOf(d) ? [{ d, rest: holidayOf(d) }] : []), ...on(d)]), all = open.has(m) || list.length <= 8, n = list.filter((e) => !e.rest).length;
    return el('section', { class: 'year-card', 'data-color': COLORS[i % COLORS.length][0] }, el('h3', {}, el('button', { type: 'button', 'aria-label': `${+m.slice(5)}월 달력 보기`, onclick: () => { view = 'month'; day = m === nowDay().slice(0, 7) ? nowDay() : `${m}-01`; draw(); scrollTo(0, 0); } }, `${+m.slice(5)}월`), el('small', {}, n ? `일정 ${n}개` : '')),
      list.length ? el('ul', {}, (all ? list : list.slice(0, 7)).map((e) => el('li', {}, el('b', { class: tone(e.d) }, `${+e.d.slice(8)}(${DAYS[weekDay(e.d)]})`), el('div', {}, e.rest ? el('span', { class: 'red' }, e.rest) : line(e))))) : el('ul', {}, el('li', {}, '문서에 이 달의 일정이 없습니다.')),
      list.length > 8 && el('button', { type: 'button', class: 'more', 'aria-expanded': String(all), onclick: () => { if (open.has(m)) open.delete(m); else open.add(m); draw(); } }, all ? '접기' : `${list.length - 7}개 더 보기`));
  }))];
}
// 지난해 이맘때: 월간은 그 달의 몇째 주인지로, 주간은 같은 요일이 되는 364일 전과 나란히 놓습니다
const ORDER = ['첫째 주', '둘째 주', '셋째 주', '넷째 주', '다섯째 주', '여섯째 주'];
const yearAgo = (d) => `${+d.slice(0, 4) - 1}${d.slice(4, 7)}-01`, inMonth = (d) => weeks(d).map((w) => w.filter((x) => x.slice(0, 7) === d.slice(0, 7)));
const agoDays = () => (view === 'week' ? weekOf(addDay(day, -364)) : daysOf(yearAgo(day).slice(0, 7)));
function compare() {
  const now = view === 'week' ? [weekOf(day)] : inMonth(day), old = view === 'week' ? [weekOf(addDay(day, -364))] : inMonth(yearAgo(day));
  const side = (label, days) => el('div', { class: 'ago-side' }, el('h4', {}, label, days && el('small', {}, `${+days[0].slice(5, 7)}월 ${+days[0].slice(8)}일 ~ ${days.at(-1).slice(5, 7) === days[0].slice(5, 7) ? '' : `${+days.at(-1).slice(5, 7)}월 `}${+days.at(-1).slice(8)}일`)),
    (days || []).filter((d) => on(d).length || holidayOf(d)).map((d) => el('div', { class: 'ago-day' }, number(d, `${+d.slice(8)}일(${DAYS[weekDay(d)]})`), el('div', {}, on(d).map(line)))), !(days || []).some((d) => on(d).length || holidayOf(d)) && el('p', { class: 'hint' }, '일정이 없습니다.'));
  return Array.from({ length: Math.max(now.length, old.length) }, (_, i) => el('section', { class: 'ago-row' }, view === 'month' && el('h3', {}, ORDER[i]), el('div', { class: 'ago-pair' }, side(`${(now[i] || now[0])[0].slice(0, 4)}년`, now[i]), side(`${(old[i] || old[0])[0].slice(0, 4)}년`, old[i]))));
}
function draw() {
  if (view === 'year') ago = false;
  keepHash();
  $('#ago').hidden = view === 'year';
  $('#ago').setAttribute('aria-pressed', String(ago));
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === view));
  $('#when').textContent = title();
  $('#what').textContent = `지금 보는 ${title()} ${NAMES[view]}을 ${ago ? '담습니다. 지난해 일정은 들어가지 않습니다.' : '그대로 담습니다.'}${part || word ? ` (${[part, word && `'${word}'`].filter(Boolean).join(', ')}만)` : ''}`;
  if (!plan) return;
  const span = view === 'month' ? daysOf(day.slice(0, 7)) : view === 'week' ? weekOf(day) : monthsOf(day).flatMap(daysOf), any = span.some((d) => on(d).length);
  const note = !plan.files.length ? '아직 등록한 일정 문서가 없습니다. 관리자에게 알려 주세요.' : any ? '' : part || word ? '이 기간에는 맞는 일정이 없습니다.' : view === 'month' ? '문서에 이 달의 일정이 아직 없습니다.' : '';
  if (ago) {
    const have = agoDays().some((d) => on(d).length);
    return $('#view').replaceChildren(...(have ? [] : [el('p', { class: 'ago-none' }, part || word ? '지난해 이맘때에는 맞는 일정이 없습니다.' : '지난해 이맘때의 일정이 아직 없습니다. 올해 일정은 내년에 저절로 보입니다. 지난해 일정 문서가 있으면 관리자가 한 번 불러올 수 있습니다.')]), ...compare());
  }
  $('#view').replaceChildren(...(note ? [el('p', { class: 'hint' }, note)] : []), ...(view === 'month' ? month() : view === 'week' ? weekOf(day).map((d) => row(d)) : year()));
}
const NAMES = { month: '월간일정', week: '주간일정', year: '연간일정' };
function state() {
  const bad = plan.files.filter((f) => f.error), at = Math.min(...plan.files.map((f) => f.at || Infinity), Infinity), when = (ms) => new Date(ms).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  $('#state').textContent = bad.length ? `문서를 읽지 못해 ${Number.isFinite(at) && at ? when(at) : '지난번'} 내용을 보여 드립니다.` : Number.isFinite(at) ? `${when(at)}에 문서에서 읽은 내용입니다. 문서를 고치면 저절로 바뀝니다.` : '';
  $('#source').replaceChildren(...plan.files.map((f, i) => el('a', { href: /^https:\/\//.test(f.url) ? f.url : '#', target: '_blank', rel: 'noopener noreferrer' }, plan.files.length > 1 ? `원본 문서 ${i + 1}` : '원본 문서에서 고치기')));
}

// ---------- 새로 받기 ----------
function take(next, tell) {
  const changed = JSON.stringify(next.events) !== JSON.stringify(plan?.events) || next.files.length !== plan?.files.length;
  const had = !!plan;
  plan = next;
  if (!preview) session.lastPlan = next;
  if (changed || !had) { sort(); draw(); if (had && tell) toast('문서가 바뀌어 새 일정을 불러왔습니다.'); }
  state();
}
let busy = false;
async function refresh(loud) {
  if (busy) return;
  busy = true; $('#again').disabled = true;
  try {
    if (!plan) take(await loadView('/api/schedule'));
    $('#state').textContent = '문서를 다시 확인하고 있습니다…';
    take(await loadView('/api/schedule/fresh'), true);
    if (loud) toast('지금 문서와 같은지 확인했습니다.');
  } catch (e) {
    const text = e.status === 404 ? '서버 코드를 새로 배포하면 일정이 나옵니다. 관리자에게 알려 주세요.' : e.message;
    if (plan) { state(); if (loud) toast(text); } else $('#view').replaceChildren(el('p', { class: 'empty' }, text));
  } finally { busy = false; $('#again').disabled = false; }
}

// ---------- 문서로 받기 ----------
function paper() {
  const now = nowDay(), one = (d) => ({ d, n: +d.slice(8), dow: DAYS[weekDay(d)], tone: tone(d), rest: holidayOf(d), events: on(d).map((e) => ({ part: e.part, text: e.text + (e.end ? ` (${until(e)})` : ''), color: colors.get(e.part) || '' })) });
  const base = { title: `${view === 'week' ? `${sunday(day).slice(0, 4)}년 ` : ''}${title()} ${NAMES[view]}`, school: $('.foot [data-site="footer"]').textContent, sub: `${[part, word && `'${word}'`].filter(Boolean).join(', ')}${part || word ? '만 모음 · ' : ''}${+now.slice(0, 4)}. ${+now.slice(5, 7)}. ${+now.slice(8)}. 기준` };
  if (view === 'month') return { ...base, weeks: weeks(day).map((w) => w.map((d) => (d.slice(0, 7) === day.slice(0, 7) ? one(d) : { d, n: 0, events: [] }))) };
  if (view === 'week') return { ...base, groups: [{ name: '', days: weekOf(day).map(one) }] };
  return { ...base, groups: monthsOf(day).map((m) => ({ name: `${+m.slice(0, 4)}년 ${+m.slice(5)}월`, days: daysOf(m).map(one).filter((x) => x.events.length || x.rest) })).filter((g) => g.days.length) };
}
const give = (kind, ext) => async (e) => {
  const b = e.currentTarget;
  if (!plan) return toast('일정을 불러온 뒤에 눌러 주세요.');
  b.disabled = true;
  try {
    const p = paper(), [doc, { download }] = await Promise.all([import('./schedule-doc.js?v=20270101j'), import('./excel.js?v=20270101j')]);
    download(await doc[kind](p), `더불어숲 ${p.title}.${ext}`);
    toast(`${ext === 'pdf' ? 'PDF' : '한글'} 문서를 받았습니다.`);
  } catch (x) { console.error(x); toast('문서를 만들지 못했습니다. 다시 눌러 주세요.'); } finally { b.disabled = false; }
};
$('#pdf').onclick = give('makePdf', 'pdf');
$('#hwpx').onclick = give('makeDoc', 'hwpx');

for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => { view = b.dataset.view; draw(); };
$('#prev').onclick = () => shift(-1);
$('#next').onclick = () => shift(1);
$('#now').onclick = () => { day = nowDay(); draw(); $('.week-row.today')?.scrollIntoView({ block: 'nearest' }); };
$('#ago').onclick = () => { ago = !ago; draw(); };
$('#calendar').onclick = async (e) => {
  const b = e.currentTarget;
  if (preview) return toast('미리보기에서는 쓸 수 없습니다. 교직원 화면에서 열어 주세요.');
  b.disabled = true;
  try { await (await import('./calendar.js?v=20270101j')).openCalendar({ parts, loose: [...byDay.values()].flat().some((x) => !x.part), dept: session.lastHome?.me?.dept || '' }); } catch (x) { toast(x.status === 404 ? '서버 코드를 새로 배포하면 쓸 수 있습니다. 관리자에게 알려 주세요.' : x.message); } finally { b.disabled = false; }
};
$('#part').onchange = (e) => { part = e.target.value; draw(); };
$('#find').oninput = (e) => { word = e.target.value.trim(); draw(); };
$('#again').onclick = () => refresh(true);
addEventListener('hashchange', () => { readHash(); draw(); });

readHash();
const last = preview ? null : session.lastHome;
dressSite(last?.site);
if (last) setupAccount(last.me);
if (!preview && session.lastPlan) { plan = session.lastPlan; sort(); state(); }
draw();
refresh();
onReturn(() => refresh(), 1);
setInterval(() => { if (!document.hidden && !$('dialog[open]')) refresh(); }, EVERY);
if (!last) try { const fresh = await loadView('/api/home'); setupAccount(fresh.me); dressSite(fresh.site || {}); if (!preview) session.lastHome = fresh; } catch { /* 일정은 그대로 보여 줍니다 */ }
