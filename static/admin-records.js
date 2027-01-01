// 관리자 화면의 '진로활동' 탭: 메뉴 이름과 보이기, 초안 올리기, 볼 수 있는 사람 정하기, 담임 의견 보기, 지우기
import { $, dialog, el, longNo, shortNo, surveyTable, toast } from './common.js?v=20270101j';
const openBook = async (file) => (await import('./excel.js?v=20270101j')).open(file); // 엑셀을 올릴 때만 불러옵니다

const AREAS = ['진로활동', '동아리활동', '자율·자치활동', '과목별 세특'], CLASSES = 12;
const day = (ms) => new Date(ms).toLocaleDateString('ko-KR', { dateStyle: 'medium' }), tidy = (s) => String(s).replace(/\s/g, '');
let kit = null;

export async function recordsTab(given) {
  kit = given;
  const data = await kit.call('/api/admin/records').catch((e) => { throw e.status === 404 ? new Error('서버 코드가 예전 것입니다. 새 서버 코드를 먼저 배포해 주세요.') : e; });
  if (kit.open()) draw(data);
}
const redraw = (data) => { if (kit.open()) draw(data); };

function draw(data) {
  const { button, attempt } = kit, file = el('input', { type: 'file', accept: '.xlsx,.xlsm', hidden: true, onchange: attempt(async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) await check(f, data); }) });
  const rate = el('input', { type: 'file', accept: '.xlsx,.xlsm', hidden: true, onchange: attempt(async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) await checkSurvey(f); }) });
  const table = (heads, rows) => el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, heads.map((h) => el('th', {}, h)))), el('tbody', {}, rows.map((r) => el('tr', {}, r.map((c) => el('td', {}, c)))))));
  const remove = (body, what) => attempt(async () => { if (confirm(`${what}의 진로활동 초안을 지울까요? 담임 의견도 함께 지워지며 되돌릴 수 없습니다.`)) { redraw(await kit.call('/api/admin/records/remove', body)); toast('지웠습니다.'); } });
  const people = data.users.filter((u) => u.scope), what = (x) => (x.kind === '종합' ? ['종합', x.area, x.subject] : [x.kind, x.title]).filter(Boolean).join(' · ');
  const shows = data.kinds.map((k) => el('input', { type: 'checkbox', value: k, checked: data.show.includes(k), onchange: attempt(async () => { const show = shows.filter((b) => b.checked).map((b) => b.value); try { redraw(await kit.call('/api/admin/records/show', { show })); toast('보여 줄 항목을 바꿨습니다.'); } catch (e) { redraw(data); throw e; } }) }));
  const menu = data.menu, label = el('input', { value: menu?.name || '', maxlength: 20, placeholder: '진로활동 보고서 확인' }), seen = el('input', { type: 'checkbox', checked: menu?.show });
  $('#view').replaceChildren(
    menu ? el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '첫 화면 메뉴'), button('저장', attempt(async () => { redraw(await kit.call('/api/admin/records/menu', { name: label.value, show: seen.checked })); toast('첫 화면 메뉴를 바꿨습니다.'); }), 'main')),
      el('label', { class: 'field' }, el('span', {}, '메뉴 이름'), label), el('label', { class: 'check' }, seen, el('span', {}, '첫 화면에 보이기')),
      el('p', { class: 'hint' }, menu.show ? '지금 권한이 있는 사람의 첫 화면 진로·동아리 묶음에 보입니다. 저장하면 게시를 누르지 않아도 바로 바뀝니다.' : '지금 숨겨져 있어 권한이 있는 사람도 열 수 없습니다. 올린 초안과 권한은 그대로 있습니다.')) : el('p', { class: 'hint' }, '메뉴 이름과 숨기기는 새 서버 코드를 배포하면 나옵니다.'),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '올라간 초안'), data.classes.length > 0 && button('담임 화면으로 보기', look), data.classes.length > 0 && button('모두 지우기', remove({ all: true }, '모든 학급'), 'danger'), button('엑셀 올리기', () => file.click(), 'main'), file),
      el('p', { class: 'hint' }, '진로 플랫폼의 생기부 자동출력에서 내려받은 엑셀을 올립니다. 희망 직업도 같은 엑셀에 들어 있습니다. 올린 내용은 학교 구글 시트에 저장되고, 아래에서 권한을 준 사람만 봅니다.'),
      el('h3', {}, '담임에게 보여 줄 항목'), el('div', { class: 'record-show', role: 'group', 'aria-label': '보여 줄 항목' }, shows.map((b) => el('label', { class: 'check' }, b, el('span', {}, { 종합: '종합(영역별로 모은 글)', 희망직업: '희망직업(학기별)' }[b.value] || b.value)))), el('p', { class: 'hint' }, '체크를 풀면 교장, 교감, 학년 부장, 담임 모두에게 바로 보이지 않습니다. 올린 내용은 지워지지 않습니다.'),
      data.classes.length > 0 && el('h3', {}, '학급별'),
      data.classes.length ? table(['학급', '학생', '종합', '활동별 시트', '교사 확인 전', '올린 날', '볼 수 있는 날', ''], data.classes.map((c) => [`${c.grade}학년 ${c.cls}반`, `${c.people}명`, c.areas.join(', ') || '없음', `${c.tabs}장`, c.unchecked ? `${c.unchecked}칸` : '없음', day(c.at), `${day(c.until)}까지`, button('지우기', remove({ grade: c.grade, cls: c.cls }, `${c.grade}학년 ${c.cls}반`), 'small')])) : el('p', { class: 'hint' }, '아직 올린 초안이 없습니다.'),
      data.tabs.length ? [el('h3', {}, '활동별 시트'), table(['종류', '활동', '학급', '학생', '올린 날', '담임 화면', ''], data.tabs.map((t) => [t.kind, t.title, t.classes.join(', '), `${t.people}명`, day(t.at), data.show.includes(t.kind) ? '보임' : '숨김', button('지우기', remove({ kind: t.kind, title: t.title }, `${t.kind} '${t.title}'`), 'small')]))] : ''),
    data.surveys ? el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, `만족도 결과 ${data.surveys.length}건`), button('만족도 엑셀 올리기', () => rate.click(), 'main'), rate),
      el('p', { class: 'hint' }, `생기부 자동출력에서 내려받은 '만족도 조사 결과' 엑셀을 올립니다. 문항별 응답 수만 저장하고 학생 의견은 올리지 않습니다. ${data.show.includes('만족도') ? '지금 권한이 있는 사람에게 보입니다.' : "지금 숨겨져 있습니다. 위의 '담임에게 보여 줄 항목'에서 만족도를 고르면 보입니다."}`),
      data.surveys.length ? table(['활동', '활동일', '대상', '응답', '볼 수 있는 날', ''], data.surveys.map((s) => [s.title, s.date || '-', s.target, `${s.people}명`, `${day(s.until)}까지`, button('지우기', attempt(async () => { if (confirm(`'${s.title}' 만족도 결과를 지울까요? 되돌릴 수 없습니다.`)) { redraw(await kit.call('/api/admin/records/survey/remove', { id: s.id })); toast('지웠습니다.'); } }), 'small')])) : '') : el('p', { class: 'hint' }, '만족도 결과 올리기는 새 서버 코드를 배포하면 나옵니다.'),
    data.notes.length ? el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, `담임 의견 ${data.notes.length}건`)), el('p', { class: 'hint' }, '고친 초안을 다시 올리면 그 글에 남긴 의견은 지워집니다.'), table(['학생', '글', '의견', '남긴 사람'], data.notes.map((n) => [`${shortNo(n.no)} ${n.name}`, what(n), n.note, n.by]))) : '',
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, `볼 수 있는 사람 ${people.length}명`), button('권한 정하기', () => scopes(data), 'main')),
      el('p', { class: 'hint' }, `${data.year}학년도 권한입니다. 3월 1일이 되면 저절로 끝나므로 새 학년에 다시 정합니다. 이 관리자 화면에서는 모든 학급을 볼 수 있습니다.`),
      people.length ? table(['성명', '볼 수 있는 학급'], people.map((u) => [u.name, name(u.scope)])) : el('p', { class: 'hint' }, '아직 권한을 준 사람이 없습니다.')));
}
const name = (s) => (s === 'all' ? '모든 학급 (교장, 교감)' : s[0] === 'g' ? `${s[1]}학년 모든 반 (학년 부장)` : `${s.slice(1).replace('-', '학년 ')}반 (담임)`);
function look() {
  const d = dialog('담임 화면으로 보기', el('div', {}, el('div', { class: 'preview' }, el('iframe', { src: 'records.html?preview=1', title: '담임 화면' })), el('div', { class: 'actions' }, kit.button('닫기', () => d.close(), 'main'))));
  d.style.width = 'min(1200px, calc(100vw - 32px))';
}

// ---------- 권한 ----------
function scopes(data) {
  const options = (now) => [el('option', { value: '', selected: !now }, '볼 수 없음'), ...['all', 'g1', 'g2', 'g3'].map((s) => el('option', { value: s, selected: s === now }, name(s))),
    ...[1, 2, 3].map((g) => el('optgroup', { label: `${g}학년 담임` }, Array.from({ length: CLASSES }, (_, i) => `c${g}-${i + 1}`).map((s) => el('option', { value: s, selected: s === now }, `${g}학년 ${s.split('-')[1]}반 담임`))))];
  const lines = data.users.map((u) => ({ u, pick: el('select', { 'aria-label': `${u.name} 권한` }, options(u.scope)) }));
  const save = kit.button('저장', kit.attempt(async () => {
    const changes = lines.filter((l) => l.pick.value !== l.u.scope).map((l) => ({ id: l.u.id, scope: l.pick.value }));
    if (changes.length) { const next = await kit.call('/api/admin/records/scope', { changes }); d.close(); redraw(next); toast(`${changes.length}명의 권한을 바꿨습니다.`); } else d.close();
  }), 'main');
  const d = dialog('진로활동 권한 정하기', el('div', {}, el('p', { class: 'hint' }, '한 사람에게 하나씩 정합니다. 담임을 겸하는 학년 부장은 학년 부장으로 정하면 됩니다.'),
    el('div', { class: 'scroll' }, el('table', {}, el('tbody', {}, lines.map((l) => el('tr', {}, el('td', {}, l.u.name), el('td', {}, l.pick)))))), el('div', { class: 'actions' }, kit.button('취소', () => d.close()), save)));
}

// ---------- 올리기 ----------
// 종합 시트에는 '활동' 열이 없고, 활동별 시트에는 있습니다. 엑셀 안의 시트를 모두 읽습니다
function read(book) {
  const rows = [];
  for (const sheet of book.sheets) for (let r = 1; r <= Math.min(10, sheet.rows); r++) {
    const at = {};
    for (let c = 1; c <= sheet.cols; c++) at[tidy(sheet.top(c, r))] ??= c;
    if (!at.학번 || !at.성명 || !at.영역 || !at.특기사항) continue;
    const get = (k, n) => (at[k] ? sheet.text(at[k], n).trim() : '');
    for (let n = r + 1; n <= sheet.rows; n++) { const x = { no: longNo(get('학번', n)), name: get('성명', n), area: get('영역', n), subject: get('과목', n), kind: get('활동종류', n) || '종합', title: get('활동', n), text: get('특기사항', n), checked: !at.교사확인 || get('교사확인', n) === '확인' }; if (x.no || x.name || x.text) rows.push(x); }
    break;
  }
  if (!rows.length) throw new Error('학번, 성명, 영역, 특기사항 열을 찾지 못했습니다. 생기부 자동출력에서 내려받은 엑셀을 올려 주세요.');
  return rows;
}
// 만족도 엑셀에서 '만족도 개요'와 '문항별 결과' 시트만 읽습니다. 의견 시트는 읽지도 보내지도 않습니다
async function checkSurvey(file) {
  const book = await openBook(file), about = book.sheets.find((s) => s.name === '만족도 개요'), sheet = book.sheets.find((s) => s.name === '문항별 결과');
  if (!about || !sheet) throw new Error("'만족도 개요'와 '문항별 결과' 시트를 찾지 못했습니다. 생기부 자동출력에서 받은 만족도 엑셀을 올려 주세요.");
  const info = {}; for (let r = 1; r <= about.rows; r++) info[tidy(about.text(1, r))] = about.text(2, r).trim();
  const at = {}; for (let c = 1; c <= sheet.cols; c++) at[tidy(sheet.text(c, 1))] ??= c;
  if (['구분', '문항', '5점', '4점', '3점', '2점', '1점'].some((k) => !at[k])) throw new Error('문항별 결과의 제목 줄이 다릅니다. 내려받은 엑셀을 고치지 않고 올려 주세요.');
  const items = []; for (let r = 2; r <= sheet.rows; r++) if (sheet.text(at.문항, r).trim()) items.push({ group: sheet.text(at.구분, r).trim(), q: sheet.text(at.문항, r).trim(), counts: [5, 4, 3, 2, 1].map((k) => +sheet.text(at[`${k}점`], r) || 0) });
  const s = { title: info.활동 || '', date: info.활동일 || '', target: info.대상 || '전체', people: +info.응답수 || 0, items }, iso = (ms) => new Date(ms + 324e5).toISOString().slice(0, 10);
  const until = el('input', { type: 'date', value: iso(Date.now() + 60 * 864e5), min: iso(Date.now()), max: iso(Date.now() + 365 * 864e5), required: true });
  const go = kit.button('올리기', kit.attempt(async () => { const next = await kit.call('/api/admin/records/survey', { ...s, until: until.value }); d.close(); redraw(next); toast('만족도 결과를 올렸습니다.'); }), 'main');
  const d = dialog('만족도 결과 올리기', el('div', {}, el('p', {}, el('b', {}, s.title), ` · ${s.target} · 응답 ${s.people}명`), surveyTable(s), el('p', { class: 'hint' }, '이 표만 올라갑니다. 같은 활동, 같은 날, 같은 대상의 결과가 있으면 새 것으로 바뀝니다.'),
    el('label', { class: 'field' }, el('span', {}, '볼 수 있는 마지막 날'), until), el('div', { class: 'actions' }, kit.button('취소', () => d.close()), go)), { wide: true });
}
async function check(file, data) {
  // 고르는 단위: 종합은 영역마다, 활동별 시트는 종류마다
  const all = read(await openBook(file)), unit = (r) => (r.kind === '종합' ? `종합: ${r.area}` : r.kind === '희망직업' ? '희망직업(학기별)' : `활동별 시트: ${r.kind}`), good = all.filter((r) => AREAS.includes(r.area) && data.kinds.includes(r.kind) && (r.kind === '종합' || r.title)), odd = all.length - good.length, units = [...new Set(good.map(unit))];
  if (!units.length) throw new Error(all.some((r) => r.kind === '희망직업') && !data.kinds.includes('희망직업') ? '희망직업을 올리려면 새 서버 코드를 먼저 배포해 주세요.' : '올릴 수 있는 내용이 없습니다.');
  const boxes = units.map((u) => el('input', { type: 'checkbox', value: u, checked: true, onchange: () => count() }));
  const early = el('input', { type: 'checkbox', onchange: () => count() }), left = good.filter((r) => !r.checked).length;
  const iso = (ms) => new Date(ms + 324e5).toISOString().slice(0, 10), until = el('input', { type: 'date', value: iso(Date.now() + 60 * 864e5), min: iso(Date.now()), max: iso(Date.now() + 365 * 864e5), required: true });
  const chosen = () => good.filter((r) => boxes.some((b) => b.checked && b.value === unit(r)) && r.text && (r.checked || early.checked)), note = el('p', {});
  const go = kit.button('올리기', kit.attempt(async () => {
    // 많으면 학급 단위로 나누어 올립니다(서버는 한 번에 3,000칸까지)
    const packs = [[]], byClass = new Map(); let next;
    for (const r of chosen()) { const k = r.no.slice(0, 3); if (!byClass.has(k)) byClass.set(k, []); byClass.get(k).push(r); }
    for (const rs of byClass.values()) { if (packs.at(-1).length && packs.at(-1).length + rs.length > 2500) packs.push([]); packs.at(-1).push(...rs); }
    for (const [i, rows] of packs.entries()) { if (packs.length > 1) go.textContent = `올리는 중 ${i + 1}/${packs.length}`; next = await kit.call('/api/admin/records/put', { rows, until: until.value }); }
    d.close(); redraw(next); toast('올렸습니다. 권한이 있는 사람이 바로 볼 수 있습니다.');
  }), 'main');
  function count() {
    const rows = chosen(), classes = [...new Set(rows.map((r) => `${r.no[0]}-${+r.no.slice(1, 3)}`))], old = data.classes.filter((c) => classes.includes(`${c.grade}-${c.cls}`) && rows.some((r) => `${r.no[0]}-${+r.no.slice(1, 3)}` === `${c.grade}-${c.cls}` && (r.kind === '종합' ? c.areas.includes(r.area) : data.tabs.some((t) => t.kind === r.kind && t.title === r.title && t.classes.includes(`${c.grade}-${c.cls}`)))));
    note.textContent = rows.length ? `${classes.join(', ')}반 ${rows.length}칸을 올립니다.${old.length ? ` ${old.map((c) => `${c.grade}-${c.cls}`).join(', ')}반에 있던 같은 영역의 종합 글, 같은 활동의 글과 의견은 새 것으로 바뀝니다.` : ''}` : '올릴 칸이 없습니다. 자동출력에서 교사 관찰을 더하거나 아래 항목을 골라 주세요.';
    go.disabled = !rows.length;
  }
  const tick = (box, text, hint) => el('label', { class: 'check' }, box, el('span', {}, text, hint && el('small', {}, hint)));
  const d = dialog('진로활동 초안 올리기', el('div', {}, note, odd ? el('p', { class: 'hint' }, `영역이나 활동 이름이 맞지 않는 ${odd}칸은 뺐습니다.`) : '', boxes.map((b) => tick(b, b.value)), units.some((u) => u.startsWith('종합')) ? el('p', { class: 'hint' }, '종합은 그 학급의 영역 전체가 새 것으로 바뀝니다. 한두 활동의 응답만으로 만든 파일이면 종합의 체크를 풀어 주세요.') : '',
    left ? tick(early, `교사 확인 전인 ${left}칸도 올리기`, '담임 화면에 확인 전이라고 나옵니다.') : '',
    el('label', { class: 'field' }, el('span', {}, '볼 수 있는 마지막 날'), until, el('small', {}, '이 날이 지나면 아무도 볼 수 없고 자동으로 지워집니다.')),
    el('div', { class: 'actions' }, kit.button('취소', () => d.close()), go)));
  count();
}
