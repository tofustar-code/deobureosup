// 월간일정의 '내 휴대폰 달력에 넣기'. 선생님마다 주소를 하나씩 만들고, 달력 앱이 그 주소에서 일정을 받아 갑니다.
// 고른 부서는 서버에 두므로, 나중에 바꿔도 달력을 다시 등록하지 않습니다.
import { SERVER } from './config.js?v=20270101f';
import { api, dialog, el, toast } from './common.js?v=20270101f';

const NO_PART = '-', external = { target: '_blank', rel: 'noopener noreferrer' };
const apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent), phone = /Android|iPhone|iPad|iPod|Mobile/.test(navigator.userAgent);

export async function openCalendar({ parts, loose, dept }) {
  let mine = await api('/api/schedule/calendar');
  const box = el('div'), first = mine.key ? mine.parts : parts.includes(dept) ? [dept] : [];
  const known = [...parts, ...first.filter((p) => p !== NO_PART && !parts.includes(p))];
  const ticks = [...known.map((p) => [p, p]), ...(loose ? [[NO_PART, '부서 표시가 없는 일정']] : [])].map(([v, t]) => [v, el('input', { type: 'checkbox', checked: first.includes(v), onchange: () => say() }), t]);
  const all = el('input', { type: 'checkbox', checked: !first.length, onchange: () => { if (all.checked) ticks.forEach(([, i]) => { i.checked = false; }); else all.checked = !ticks.some(([, i]) => i.checked); say(); } });
  const chosen = () => ticks.filter(([, i]) => i.checked).map(([v]) => v);
  const say = () => { all.checked = !chosen().length; };
  const d = dialog('내 휴대폰 달력에 넣기', box, { wide: true });
  const run = (fn) => async (e) => { const b = e.currentTarget; b.disabled = true; try { await fn(); } catch (x) { toast(x.message); } finally { b.disabled = false; } };
  const save = (extra = {}) => api('/api/schedule/calendar/save', { parts: chosen(), ...extra });

  function draw() {
    const url = `${SERVER}?cal=${mine.key}`, web = url.replace(/^https?:/, 'webcal:');
    const iphone = el('section', { class: 'cal-way' }, el('h3', {}, '아이폰·아이패드'), el('p', {}, '아이폰에서 아래 단추를 누르고 구독을 고릅니다.'), el('a', { class: `btn ${apple ? 'main' : ''}`, href: web }, '아이폰 달력에 넣기'));
    const google = el('section', { class: 'cal-way' }, el('h3', {}, '갤럭시·구글 캘린더'), el('p', {}, '컴퓨터에서 한 번 추가하면 같은 구글 계정을 쓰는 휴대폰에도 나옵니다. 휴대폰의 구글 캘린더 앱에는 추가하는 메뉴가 없습니다.'),
      el('a', { class: `btn ${apple ? '' : 'main'}`, href: `https://calendar.google.com/calendar/u/0/r?cid=${encodeURIComponent(web)}`, ...external }, '구글 캘린더에 넣기'),
      el('p', { class: 'hint' }, '휴대폰에 안 보이면 구글 캘린더 앱의 설정에서 이 달력의 동기화를 켭니다.'));
    box.replaceChildren(
      el('h3', {}, '1. 넣을 일정을 고르세요'),
      el('div', { class: 'cal-parts' }, el('label', {}, all, el('span', {}, '모든 일정')), ticks.map(([, i, t]) => el('label', {}, i, el('span', {}, t)))),
      el('div', { class: 'cal-go' }, el('button', { type: 'button', class: 'btn main', onclick: run(async () => { const had = !!mine.key; mine = await save(); draw(); toast(had ? '바꿨습니다. 달력에는 다음에 새로 받을 때 나옵니다.' : '내 달력 주소를 만들었습니다.'); }) }, mine.key ? '고른 일정으로 바꾸기' : '내 달력 주소 만들기')),
      ...(mine.key ? [
        el('h3', {}, '2. 내 휴대폰에 맞는 것을 누르세요'),
        el('div', { class: 'cal-ways' }, apple || !phone ? [iphone, google] : [google, iphone]),
        el('p', { class: 'hint' }, '일정 문서가 바뀌면 달력도 저절로 바뀝니다. 언제 새로 받을지는 달력 앱이 정하며 하루쯤 걸릴 수 있습니다. 급한 일정은 더불어숲에서 확인해 주세요.'),
        el('p', { class: 'hint' }, '이 주소를 아는 사람은 로그인하지 않아도 일정을 볼 수 있습니다. 다른 사람에게 보내지 마세요.')] : []),
      el('details', { class: 'cal-more' }, el('summary', {}, '다른 방법과 그만 쓰기'),
        mine.key && el('div', { class: 'cal-row' }, el('button', { type: 'button', class: 'btn', onclick: run(async () => { await navigator.clipboard.writeText(url).catch(() => { throw new Error('복사하지 못했습니다.'); }); toast('주소를 복사했습니다.'); }) }, '주소 복사'), el('span', {}, '다른 달력 앱의 "URL로 추가"에 붙여 넣습니다.')),
        el('div', { class: 'cal-row' }, el('button', { type: 'button', class: 'btn', onclick: run(async () => { const { text } = await api('/api/schedule/calendar/file', { parts: chosen() }); const { download } = await import('./excel.js?v=20270101f'); download(new Blob([text], { type: 'text/calendar;charset=utf-8' }), '더불어숲 일정.ics'); toast('달력 파일을 받았습니다.'); }) }, '파일로 받기'), el('span', {}, '지금 일정만 한 번 넣습니다. 나중에 문서가 바뀌어도 달력은 그대로입니다.')),
        mine.key && el('div', { class: 'cal-row' }, el('button', { type: 'button', class: 'btn', onclick: run(async () => { if (!confirm('주소를 새로 만들까요? 지금 달력에 넣은 일정은 사라지고, 새 주소로 다시 넣어야 합니다.')) return; mine = await save({ renew: true }); draw(); toast('새 주소를 만들었습니다. 달력에 다시 넣어 주세요.'); }) }, '주소 새로 만들기'), el('span', {}, '주소가 다른 사람에게 알려졌을 때 씁니다.')),
        mine.key && el('div', { class: 'cal-row' }, el('button', { type: 'button', class: 'btn danger', onclick: run(async () => { if (!confirm('이 주소를 그만 쓸까요? 달력에 넣은 일정이 사라집니다.')) return; mine = await save({ stop: true }); draw(); toast('그만 쓰기로 했습니다. 달력 앱에서도 이 달력을 지워 주세요.'); }) }, '그만 쓰기'), el('span', {}, '달력에 넣은 일정이 비워집니다.'))),
      el('div', { class: 'actions' }, el('button', { type: 'button', class: 'btn', onclick: () => d.close() }, '닫기')));
  }
  draw();
}
