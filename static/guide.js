// 위급할 때 한 장과 새로 오신 선생님 길잡이. 주소 끝의 #urgent, #urgent/fire, #new로 바로 엽니다.
// 처음 글은 guide-base.js, 관리자가 고친 글과 학교 연락처는 서버에서 받습니다. 받은 글은 보관해 두었다가 바로 보여 주므로, 급할 때 서버를 기다리지 않습니다.
import { $, dressSite, el, loadView, onReturn, preview, session, setupAccount, toast } from './common.js?v=20270101f';
import { CALLS, FAQ, START, URGENT } from './guide-base.js?v=20270101f';

const DONE = 'deobureosup-firstweek';
let data = null, tab = 'urgent', pick = '';

const readHash = () => { const m = location.hash.match(/^#(urgent|new)(?:\/([\w-]{1,40}))?$/); if (m) { tab = m[1]; pick = m[2] || ''; } };
const keepHash = () => history.replaceState(null, '', `${location.pathname}${location.search}#${tab}${tab === 'urgent' && pick ? `/${pick}` : ''}`);
const tel = (n) => `tel:${n.replace(/[^\d]/g, '')}`;
// 글 속의 신고 번호를 누르면 바로 전화하게 합니다
const call = (text) => text.split(/(?<!\d)(119|112|117|109|1388|1395)(?!\d)/).map((t, i) => (i % 2 ? el('a', { class: 'tel', href: tel(t) }, t) : t));
const urgent = () => data.urgent || URGENT;

function drawUrgent() {
  const all = urgent(), now = all.find((u) => u.id === pick);
  return [
    el('div', { class: 'calls' }, CALLS.map(([n, name]) => el('a', { href: tel(n) }, el('b', {}, n), el('span', {}, name)))),
    data.contacts.length > 0 && el('section', { class: 'school-calls' }, el('h2', {}, '학교 연락처'), el('div', {}, data.contacts.map((c) => el('a', { href: tel(c.tel) }, el('span', {}, c.name), el('b', {}, c.tel))))),
    el('h2', { class: 'ask' }, '무슨 일인가요?'),
    el('div', { class: 'cases' }, all.map((u) => el('button', { type: 'button', 'data-color': u.color, 'aria-pressed': String(u === now), onclick: () => { pick = u === now ? '' : u.id; draw(); $('#steps')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, u.name))),
    now && el('section', { id: 'steps', class: 'steps', 'data-color': now.color }, el('div', { class: 'steps-head' }, el('h2', {}, now.name), el('button', { type: 'button', class: 'btn', onclick: () => print([now]) }, '이 상황만 인쇄')), el('ol', {}, now.steps.map((s) => el('li', {}, el('span', {}, call(s)))))),
    el('div', { class: 'guide-foot' }, el('p', { class: 'hint' }, '급할 때 먼저 할 일만 모았습니다. 보고 서식과 기한은 담당 부서와 교육청 지침을 따릅니다.'), el('button', { type: 'button', class: 'btn', onclick: () => print(all) }, '모든 상황 인쇄'))];
}

// 체크는 이 기기에만 남습니다
const done = () => { try { const v = JSON.parse(localStorage.getItem(DONE)); return Array.isArray(v) ? v : []; } catch { return []; } };
function drawStart() {
  const lists = data.start || START, faq = data.faq || FAQ, was = done(), count = el('p', { class: 'hint', role: 'status' }), every = lists.flatMap((g) => g.items);
  const say = () => { const n = every.filter((t) => done().includes(t)).length; count.textContent = n === every.length ? '모두 마쳤습니다. 우리 학교에 오신 것을 환영합니다.' : `${every.length}가지 가운데 ${n}가지를 했습니다. 체크는 이 기기에만 남습니다.`; };
  say();
  return [
    el('section', {}, el('h2', {}, '이것부터 하세요'), count, el('div', { class: 'todo' }, lists.map((g) => el('div', {}, el('h3', {}, g.name), g.items.map((t) => el('label', {}, el('input', { type: 'checkbox', checked: was.includes(t), onchange: (e) => { const left = done().filter((x) => x !== t); try { localStorage.setItem(DONE, JSON.stringify(e.target.checked ? [...left, t] : left)); } catch { toast('이 브라우저에는 체크를 남길 수 없습니다.'); } say(); } }), el('span', {}, t))))))),
    data.duties.length > 0 && el('section', {}, el('h2', {}, '어느 부서에 물어볼까요?'), el('dl', { class: 'duties' }, data.duties.map((d) => el('div', {}, el('dt', {}, d.name), el('dd', {}, d.text))))),
    faq.length > 0 && el('section', {}, el('h2', {}, '자주 묻는 것'), el('div', { class: 'faq' }, faq.map((f) => el('details', {}, el('summary', {}, f.q), el('p', {}, f.a)))))];
}

// A4 한 장. 모두 인쇄하면 두 단으로 놓습니다
function print(list) {
  $('#paper').replaceChildren(el('h1', {}, list.length > 1 ? '위급할 때 한 장' : list[0].name), el('p', { class: 'paper-calls' }, CALLS.map(([n, name]) => `${name} ${n}`).join('  |  ')),
    data.contacts.length > 0 && el('p', { class: 'paper-calls' }, data.contacts.map((c) => `${c.name} ${c.tel}`).join('  |  ')) || '',
    el('div', { class: list.length > 1 ? 'paper-all' : 'paper-one' }, list.map((u) => el('section', {}, list.length > 1 && el('h2', {}, u.name), el('ol', {}, u.steps.map((s) => el('li', {}, s)))))));
  window.print();
}

function draw() {
  const can = ['urgent', 'new'].filter((t) => data.show[t === 'new' ? 'start' : 'urgent'] || preview), box = $('#view');
  if (!can.length) { $('#tabs').hidden = true; return box.replaceChildren(el('p', { class: 'empty' }, '아직 준비하고 있습니다.')); }
  if (!can.includes(tab)) tab = can[0];
  keepHash();
  $('#tabs').hidden = can.length < 2;
  for (const b of document.querySelectorAll('#tabs button')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
  $('#title').textContent = tab === 'urgent' ? '위급할 때 한 장' : '새로 오신 선생님 길잡이';
  $('#about').textContent = tab === 'urgent' ? '상황을 고르면 할 일이 순서대로 나옵니다.' : '첫 주에 할 일과 자주 묻는 것을 모았습니다.';
  document.title = `${$('#title').textContent} | 더불어숲`;
  for (const a of document.querySelectorAll('[data-guide]')) { if ((a.dataset.guide === 'urgent') === (tab === 'urgent')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  const hidden = preview && !data.show[tab === 'new' ? 'start' : 'urgent'];
  box.replaceChildren(...[hidden && el('p', { class: 'guide-off' }, tab === 'urgent' ? '아직 교직원에게는 보이지 않습니다. 관리자 화면의 위급·길잡이에서 켜 주세요.' : '지금은 교직원에게 보이지 않습니다. 언제 보일지는 관리자 화면의 위급·길잡이에서 정합니다.'), ...(tab === 'urgent' ? drawUrgent() : drawStart())].filter(Boolean));
}

async function refresh() {
  try {
    const fresh = await loadView('/api/guide'), same = JSON.stringify(fresh) === JSON.stringify(data);
    data = fresh;
    if (!preview) session.lastGuide = fresh;
    if (!same) draw();
  } catch (e) {
    if (data) return toast('새 내용을 받지 못해 지난번 내용을 보여 드립니다.');
    // 연결이 안 되어도 급할 때 볼 번호는 남깁니다
    $('#view').replaceChildren(el('p', { class: 'empty' }, e.status === 404 ? '서버 코드를 새로 배포하면 나옵니다. 관리자에게 알려 주세요.' : e.message), el('div', { class: 'calls' }, CALLS.map(([n, name]) => el('a', { href: tel(n) }, el('b', {}, n), el('span', {}, name)))));
  }
}

for (const b of document.querySelectorAll('#tabs button')) b.onclick = () => { tab = b.dataset.tab; draw(); };
window.addEventListener('hashchange', () => { readHash(); if (data) draw(); });
readHash();
const last = preview ? null : session.lastHome;
dressSite(last?.site);
if (last) setupAccount(last.me);
data = preview ? null : session.lastGuide;
if (data) draw();
refresh();
onReturn(refresh);
if (!last) try { const fresh = await loadView('/api/home'); setupAccount(fresh.me); dressSite(fresh.site || {}); if (!preview) session.lastHome = fresh; } catch { /* 할 일은 그대로 보여 줍니다 */ }
