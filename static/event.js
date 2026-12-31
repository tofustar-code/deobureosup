// 행사 점검표. 적은 내용은 이 기기의 브라우저에만 저장되고 밖으로 나가지 않습니다.
import { $, dressSite, el, session } from './common.js?v=20270101a';
import { KINDS, MORE, TIMES, build } from './event-base.js?v=20270101a';
const excel = () => import('./excel.js?v=20270101a'); // 파일을 만들 때만 불러옵니다

const home = session.lastHome, mine = home?.tools?.check; // 관리자가 바꾼 기본 항목. 첫 화면에서 받아 둔 것을 읽습니다
dressSite(home?.site);
const KEY = 'deobureosup-event', uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const F = ['name', 'date', 'end', 'time', 'place', 'target', 'count', 'owner'];
const blank = () => ({ id: uid(), kind: 'student', more: [], ...Object.fromEntries(F.map((k) => [k, ''])), items: [], touched: false });
let state = { cur: '', list: [] };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(s?.list)) state = s; } catch { /* 새로 시작합니다 */ }
if (!state.list.length) state.list.push(blank());
const cur = () => state.list.find((e) => e.id === state.cur) || state.list[0];
let kept = true;
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); kept = true; } catch { kept = false; } $('#kept').hidden = kept; };
const say = (text, bad) => { $('#saved').textContent = text; $('#saved').className = `note${bad ? ' bad' : ' ok'}`; };

// ---------- 날짜 ----------
const DAYS = '일월화수목금토', ok = (s) => /^\d{4}-\d\d-\d\d$/.test(s), week = (s) => new Date(s).getUTCDay();
const add = (s, n) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10);
const short = (s) => `${+s.slice(5, 7)}월 ${+s.slice(8)}일(${DAYS[week(s)]})`, full = (s) => `${s.slice(0, 4)}년 ${short(s)}`;
const period = (e) => (ok(e.date) ? full(e.date) + (ok(e.end) && e.end > e.date ? ` ~ ${short(e.end)}` : '') + (e.time ? ` ${e.time}` : '') : '');
// 준비하는 날과 마친 뒤의 날이 주말이면 앞의 금요일로 당깁니다.
function dayOf(e, [, , gap]) {
  if (!ok(e.date)) return '';
  if (!gap) return e.date;
  const d = add(gap > 0 && ok(e.end) && e.end > e.date ? e.end : e.date, gap), w = week(d);
  return w === 6 ? add(d, -1) : w === 0 ? add(d, -2) : d;
}
const dueText = (e, t) => { const d = dayOf(e, t); return d ? (t[2] ? `${short(d)}까지` : short(d)) : ''; };

// ---------- 화면 ----------
const make = () => { const e = cur(); e.items = build(e.kind, e.more, mine).map((i) => ({ id: uid(), ...i, who: '', done: false })); e.touched = false; };
function drawList() {
  $('#events').replaceChildren(...state.list.map((e) => el('button', { type: 'button', class: 'btn', 'aria-pressed': String(e === cur()), onclick: () => { state.cur = e.id; store(); draw(); } }, e.name || '이름 없는 행사', el('small', {}, ` ${e.items.filter((i) => i.done).length}/${e.items.length}`))));
}
const press = (box, list, on, click) => box.replaceChildren(...list.map(([k, name]) => el('button', { type: 'button', class: 'btn', 'aria-pressed': String(on(k)), onclick: () => click(k) }, name)));
// 고른 것이 바뀌면 목록을 다시 만듭니다. 직접 고친 목록은 묻고 나서 바꿉니다.
function choose(change) {
  const e = cur();
  if (e.items.length && (e.touched || e.items.some((i) => i.done || i.who)) && !confirm('고른 것에 맞춰 점검표를 새로 만듭니다. 직접 고친 항목과 체크가 지워집니다. 계속할까요?')) return;
  change(e); make(); store(); draw();
}
function draw() {
  const e = cur();
  state.cur = e.id;
  drawList();
  for (const k of F) $(`#${k}`).value = e[k];
  press($('#kind'), KINDS, (k) => e.kind === k, (k) => choose((x) => { x.kind = k; }));
  press($('#more'), MORE, (k) => e.more.includes(k), (k) => choose((x) => { x.more = x.more.includes(k) ? x.more.filter((m) => m !== k) : [...x.more, k]; }));
  $('#list').replaceChildren(...TIMES.map((t) => {
    const rows = e.items.filter((i) => i.t === t[0]), box = el('section', { class: 'when-box' }, el('h3', {}, `${t[3]} · ${t[1]}`, el('small', { 'data-due': t[0] })));
    rows.forEach((i, n) => {
      const swap = (step) => { const a = e.items.indexOf(i), b = e.items.indexOf(rows[n + step]); [e.items[a], e.items[b]] = [e.items[b], e.items[a]]; changed(true); };
      box.append(el('div', { class: `check-row${i.done ? ' done' : ''}` },
        el('input', { type: 'checkbox', checked: i.done, 'aria-label': `끝냄: ${i.text}`, onchange: (v) => { i.done = v.target.checked; v.target.parentNode.classList.toggle('done', i.done); store(); drawList(); } }),
        el('input', { class: 'what', value: i.text, maxlength: 100, 'aria-label': '할 일', oninput: (v) => { i.text = v.target.value; e.touched = true; store(); } }),
        el('input', { class: 'by', value: i.who, maxlength: 20, placeholder: '담당', 'aria-label': `담당: ${i.text}`, oninput: (v) => { i.who = v.target.value; store(); } }),
        el('button', { type: 'button', class: 'btn small', 'aria-label': `${i.text} 위로`, disabled: n === 0, onclick: () => swap(-1) }, '▲'), el('button', { type: 'button', class: 'btn small', 'aria-label': `${i.text} 아래로`, disabled: n === rows.length - 1, onclick: () => swap(1) }, '▼'),
        el('button', { type: 'button', class: 'btn small', onclick: () => { e.items.splice(e.items.indexOf(i), 1); changed(true); } }, '빼기')));
    });
    const more = el('input', { class: 'what', maxlength: 100, placeholder: '더할 일', 'aria-label': `${t[1]}에 더할 일` });
    box.append(el('form', { class: 'check-row', onsubmit: (v) => { v.preventDefault(); if (!more.value.trim()) return; e.items.push({ id: uid(), t: t[0], text: more.value.trim(), who: '', done: false }); changed(true); $(`[data-due=${t[0]}]`).closest('section').querySelector('form input').focus(); } }, more, el('button', { class: 'btn small' }, '+ 더하기')));
    return box;
  }));
  dates();
}
function dates() { const e = cur(); for (const t of TIMES) $(`[data-due=${t[0]}]`).textContent = dueText(e, t); }
function changed(touched) { if (touched) cur().touched = true; store(); draw(); }
for (const k of F) $(`#${k}`).oninput = (v) => { cur()[k] = v.target.value; store(); dates(); if (k === 'name') drawList(); };
$('#new').onclick = () => { const e = blank(); state.list.push(e); state.cur = e.id; make(); store(); draw(); $('#name').focus(); };
$('#copy').onclick = () => { const o = cur(), e = { ...structuredClone(o), id: uid(), name: `${o.name} 사본`.trim(), date: '', end: '' }; e.items.forEach((i) => { i.id = uid(); i.done = false; }); state.list.push(e); state.cur = e.id; store(); draw(); $('#name').focus(); };
$('#del').onclick = () => { const e = cur(); if (!confirm(`'${e.name || '이름 없는 행사'}' 점검표를 지울까요?`)) return; state.list.splice(state.list.indexOf(e), 1); if (!state.list.length) { state.list.push(blank()); state.cur = state.list[0].id; make(); } state.cur = state.list[0].id; store(); draw(); };

// ---------- 인쇄와 내려받기 ----------
const title = (e) => `${e.name.trim() || '행사'} 점검표`, fileName = (e) => title(e).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
const info = (e) => [['날짜', period(e)], ['장소', e.place], ['대상', [e.target, e.count && `${e.count}명`].filter(Boolean).join(' ')], ['담당', e.owner]];
const groups = (e) => TIMES.map((t) => [t, e.items.filter((i) => i.t === t[0] && i.text.trim())]).filter(([, l]) => l.length);
function paper() {
  const e = cur(), sheet = $('#sheet'), rows = [];
  for (const [t, list] of groups(e)) list.forEach((i, n) => rows.push(el('tr', {}, n === 0 && el('th', { rowspan: list.length }, t[1], el('small', {}, dueText(e, t))), el('td', {}, i.text), el('td', { class: 'c' }, i.who), el('td', { class: 'c' }, i.done ? '✓' : ''), el('td', {}))));
  sheet.className = `sheet-paper${rows.length > 38 ? ' tight tiny' : rows.length > 28 ? ' tight' : ''}`; // 항목이 많으면 줄 간격과 글자를 줄여 한 장에 맞춥니다
  sheet.replaceChildren(el('h1', {}, title(e)),
    el('table', { class: 'about' }, el('tbody', {}, [0, 2].map((k) => el('tr', {}, info(e).slice(k, k + 2).flatMap(([a, b]) => [el('th', {}, a), el('td', {}, b)]))))),
    el('table', { class: 'todo' }, el('colgroup', {}, ['w1', 'w2', 'w3', 'w4', 'w5'].map((c) => el('col', { class: c }))), el('thead', {}, el('tr', {}, ['때', '할 일', '담당', '확인', '메모'].map((h) => el('th', {}, h)))), el('tbody', {}, rows)));
}
$('#print').onclick = () => { paper(); print(); };
addEventListener('beforeprint', paper);
const give = (make, ext) => async () => { try { const { download } = await excel(); download(await make(), `${fileName(cur())}.${ext}`); say(`${fileName(cur())}.${ext} 파일을 받았습니다. 보통 다운로드 폴더에 있습니다.`); } catch (x) { console.error(x); say('파일을 만들지 못했습니다. 다시 눌러 주세요.', true); } };
const table = (e) => [['때', '언제', '할 일', '담당', '확인'], ...groups(e).flatMap(([t, list]) => list.map((i) => [t[1], dueText(e, t), i.text, i.who, i.done ? '✓' : '']))];
$('#xlsx').onclick = give(async () => { const e = cur(); return (await excel()).makeBook([{ name: '점검표', rows: [[title(e)], ...info(e), [], ...table(e).map((r) => [...r, r[0] === '때' ? '메모' : ''])], widths: [16, 22, 46, 14, 8, 30] }]); }, 'xlsx');
$('#hwpx').onclick = give(async () => { const e = cur(); return (await import('./hwpx.js?v=20270101a')).makeHwpx(title(e), [...info(e).filter(([, v]) => v).map(([k, v]) => ({ li: `${k}: ${v}` })), { table: table(e), widths: [15, 20, 43, 13, 9] }]); }, 'hwpx');

if (!cur().items.length) make();
draw();
$('#custom').hidden = !mine || !Object.keys(mine).length;
