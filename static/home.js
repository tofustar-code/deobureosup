import { $, colorOf, dressSite, el, loadView, onReturn, previewQuery, toast, warmPhotos, preview, recent, session, setupAccount } from './common.js?v=20270101d';

// 진로활동 확인은 '진로활동' 묶음(번호 career)의 첫 링크로 나옵니다. 그 묶음을 볼 수 있는지는 서버가 정합니다. 예전 서버라 묶음이 없으면 맨 끝에 만들어 보여 줍니다.
// 이름과 보이기는 관리자 화면의 '진로활동' 탭에서 정합니다. 볼 수 있는 사람에게만 보이고, 실제 권한은 서버가 다시 확인합니다. 저장된 링크 목록은 건드리지 않습니다.
const RECORDS = 'records.html', CAREER = '진로활동';
function withRecords(groups, me) {
  const list = groups.map((g) => ({ ...g, links: g.links.filter((l) => new URL(RECORDS, location.href).href !== l.url.split(/[?#]/)[0]) })); // 손으로 넣은 같은 링크가 있으면 두 번 나오지 않게 합니다
  if (!me.records) return list;
  const link = { name: me.recordsName || '진로활동 확인', url: RECORDS }, home = list.find((g) => g.id === 'career') || list.find((g) => g.name.replace(/\s/g, '') === CAREER);
  if (home) home.links.unshift(link); else list.push({ id: 'career', name: CAREER, links: [link] });
  return list;
}

import { addDay, nowDay, sayDay, weekDay } from './days.js?v=20270101d';

const SVG = 'http://www.w3.org/2000/svg';
const PATHS = { doc: 'M6 3h8l4 4v14H6zM9 12h6M9 16h6', site: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', record: 'M5 4h14v17H5zM9 2v4M15 2v4M9 14l2 2 4-5' };
function icon(url) {
  const kind = url === RECORDS ? 'record' : new URL(url).hostname === 'docs.google.com' ? 'doc' : 'site';
  const svg = document.createElementNS(SVG, 'svg'), path = document.createElementNS(SVG, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, role: 'img', 'aria-label': { doc: '구글 문서', site: '외부 사이트', record: '더불어숲 화면' }[kind] })) svg.setAttribute(k, v);
  path.setAttribute('d', PATHS[kind]);
  svg.append(path);
  return svg;
}
const external = { target: '_blank', rel: 'noopener noreferrer' };
// 휴대폰과 태블릿에서 구글 문서를 열면 구글이 주소의 탭 번호(tab=)를 지워 늘 첫 탭이 나옵니다.
// 시트도 주소의 시트 번호(gid=)를 지웁니다. 그래서 탭이나 시트가 정해진 주소는 doc.html 안에서 그 탭을 보여 줍니다. 컴퓨터에서는 원래 주소로 엽니다.
const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
function linkTo(url, name) {
  if (url === RECORDS) return { href: url + previewQuery }; // 같은 사이트의 화면이라 이 창에서 엽니다
  if (mobile) try {
    const u = new URL(url), id = u.hostname === 'docs.google.com' && u.pathname.match(/\/(document|spreadsheets)\/(?:u\/\d+\/)?d\/([\w-]{20,})/);
    const get = (k) => u.searchParams.get(k) || new URLSearchParams(u.hash.slice(1)).get(k) || '', tab = get('tab'), gid = get('gid');
    const want = !id ? null : id[1] === 'document' ? /^t\.[\w.-]+$/.test(tab) && { d: id[2], tab, name } : /^\d+$/.test(gid) && { s: id[2], gid, name };
    if (want) return { href: `doc.html${preview ? '?preview=1' : ''}#${new URLSearchParams(want)}` };
  } catch { /* 원래 주소로 엽니다 */ }
  return { href: url, ...external };
}

let data = null;
const isNew = (d) => d && (Date.parse(data.today) - Date.parse(d)) / 864e5 < 7;
function draw() {
  const groups = withRecords(data.groups, data.me).map((g, i) => ({ ...g, color: colorOf(g, i) })).filter((g) => g.links.length);
  $('#groups').replaceChildren(...groups.map((g) => el('section', { class: 'group', 'data-color': g.color },
    el('h2', {}, g.name),
    el('div', { class: 'links' }, g.links.map((l) => el('a', { class: 'link', ...linkTo(l.url, l.name) }, icon(l.url), el('span', {}, l.name), isNew(l.updated) && el('span', { class: 'tag' }, 'new')))))));
  $('#empty').hidden = groups.length > 0;
  $('#empty').textContent = '아직 등록된 링크가 없습니다.';
}
// 영상은 기간이 끝나면 지난번 화면을 보여 줄 때도 나오지 않게 합니다.
const live = (list) => (list || []).filter((n) => !n.until || n.until > Date.now());
function notices(box, list) {
  box.hidden = !list.length;
  $('ul', box).replaceChildren(...list.map((n) => el('li', {},
    el(n.url || n.video ? 'a' : 'span', { class: 'notice', ...(n.video ? { href: `video.html${preview ? '?preview=1' : ''}#${n.video}` } : n.url ? linkTo(n.url, n.title) : {}) }, el('span', {}, n.dept && el('span', { class: 'part' }, n.dept), n.title, n.video && el('span', { class: 'play' }, '영상')),
      n.end && el('small', {}, `${+n.end.slice(5, 7)}월 ${+n.end.slice(8)}일까지`)))));
}
// 오늘일정: 오늘은 늘 보이고, 나머지 날은 단추를 눌러 폅니다. 날짜는 한국 시각으로 이 화면에서 셉니다. 지난번 화면을 먼저 보여 줄 때도 '오늘'이 맞습니다.
let weekOpen = null;
function school(s) {
  const box = $('#school');
  box.hidden = !s;
  if (!s) return;
  const now = nowDay(), w = weekDay(now), end = addDay(now, w === 6 ? 8 : (7 - w) % 7 || 7); // 주말에는 다음 주까지
  const plan = (e) => { const m = e.t.match(/^\[([^\]]{1,10})\]\s*(.+)$/); return el('span', {}, m && el('span', { class: 'part' }, m[1]), m ? m[2] : e.t, e.e && el('small', {}, `${+e.e.slice(5, 7)}월 ${+e.e.slice(8)}일까지`)); };
  const row = (label, list, cls) => el('li', { class: cls }, el('span', { class: 'when' }, label), el('div', { class: 'plans' }, list.length ? list.map(plan) : el('span', {}, '등록된 행사가 없습니다.')));
  const today = s.events.filter((e) => e.d <= now && (e.e || e.d) >= now), later = [];
  for (let d = addDay(now, 1); d <= end; d = addDay(d, 1)) { const list = s.events.filter((e) => e.d === d); if (list.length) later.push(row(sayDay(d), list)); }
  weekOpen ??= !!s.open;
  $('h2', box).textContent = ['이번 주 학교', '오늘 학교 일정', '학교' + '일정'].includes(s.title) ? '오늘일정' : s.title; // 예전 서버가 보내는 처음 제목
  $('ul', box).replaceChildren(row(`오늘 ${sayDay(now)}`, today, 'today'), ...(weekOpen ? later : []),
    el('li', { class: 'school-more' }, later.length > 0 && el('button', { type: 'button', class: 'week-more', 'aria-expanded': String(weekOpen), onclick: () => { weekOpen = !weekOpen; school(s); $('.week-more').focus(); } }, weekOpen ? '오늘만 보기' : `${w === 6 || w === 0 ? '다음 주' : '이번 주'} 일정 더 보기`), !(data?.site?.menuHide || '').split(',').includes('schedule') && el('a', { href: `schedule.html${previewQuery}` }, '월간일정 보기')));
}
function asks(n) {
  $('#asks').hidden = !n;
  if (n) $('#asks ul').replaceChildren(el('li', {}, el('a', { class: 'notice', href: `share.html${preview ? '?preview=1' : ''}#poll` }, el('span', {}, `답을 기다리는 물음이 ${n}개 있습니다.`))));
}
// 위급할 때, 길잡이, 부서 글쓰기. 무엇을 보일지는 서버가 정합니다(예전 서버면 아무것도 나오지 않습니다)
function quick(d) {
  const box = $('#quick'), to = (hash) => `guide.html${previewQuery}#${hash}`;
  box.replaceChildren(...[d.guide?.urgent && el('a', { class: 'urgent', href: to('urgent') }, '위급할 때'), d.guide?.start && el('a', { href: to('new') }, '새로 오신 선생님 길잡이'),
    d.me.writer && !preview && el('button', { type: 'button', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await (await import('./write.js?v=20270101d')).openWrite(refresh); } catch (x) { toast(x.message); } finally { b.disabled = false; } } }, '부서 글쓰기')].filter(Boolean));
  box.hidden = !box.children.length;
}
function show(next) {
  data = next;
  setupAccount(data.me);
  dressSite(data.site || {});
  $('#greeting').textContent = data.greeting;
  $('#greeting').hidden = !data.greeting;
  notices($('#notices'), live(data.notices));
  quick(data);
  school(data.school);
  asks(data.asks);
  notices($('#board'), live(data.board));
  draw();
}

// 자동 접속 기기에서는 지난번 화면을 먼저 보여 주고, 새 내용이 있으면 바꿉니다.
let last = preview ? null : session.lastHome;
if (last) show(last); else dressSite();
const warm = () => warmPhotos((last.memories || []).flatMap((m) => m.posts.map((p) => p.photo).filter(Boolean)).slice(0, 20));
async function refresh() {
 try {
  const fresh = await loadView('/api/home');
  if (JSON.stringify(fresh) !== JSON.stringify(last)) show(fresh);
  last = fresh;
  if (!preview) { session.lastHome = fresh; warm(); }
 } catch (e) {
  if (!last) { $('#empty').textContent = e.message; $('#empty').hidden = false; } else toast('새 내용을 받지 못해 지난번 화면을 보여 드립니다.');
 }
}
if (last && recent()) warm(); else refresh();
onReturn(refresh);
