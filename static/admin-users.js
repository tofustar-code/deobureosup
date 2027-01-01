// 관리자 화면의 '교직원' 탭: 명단, 부서, 여러 명 한꺼번에 바꾸기, 접속 안내장
import { $, dialog, el, toast } from './common.js?v=20270101e';
import { qrSvg } from './qr.js?v=20270101e';

const when = (ms) => (ms ? new Date(ms).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '-');
let kit, call, button, attempt, field, editor;

// ---------- 접속 안내장 ----------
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
    el('p', { class: 'hint' }, kit.siteText('slip')));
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
async function printMany(picked) {
  const users = (await call('/api/admin/users')).users.filter((u) => u.active).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  if (!users.length) throw new Error('출력할 교직원이 없습니다. 먼저 교직원을 등록해 주세요.');
  let busy = false;
  const boxes = users.map((u) => el('input', { type: 'checkbox', checked: picked ? picked.includes(u.id) : u.waiting, onchange: () => update() }));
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
        updated = many;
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
      if (renew.length && kit.open()) attempt(show)(updated);
    }
    if (failed) return;
    await printSlips(all.map((u) => ({ name: u.name, pin: knownPin(u) })), layout.value === 'cards');
  }
  const d = dialog('접속 안내장 한꺼번에 출력', el('div', {},
    el('div', { class: 'actions pick' }, tools),
    el('div', { class: 'people' }, users.map((u, i) => el('label', {}, boxes[i], el('span', {}, u.name), el('small', {}, u.dept ? `${u.dept} · ` : '', u.waiting ? '첫 로그인 전' : '사용 중')))),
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
  await show(res);
}

function showPins(issued) {
  const lines = issued.map((p) => `${p.name}\t${p.pin}`).join('\n');
  const d = dialog('임시 PIN', el('div', {},
    el('p', { class: 'hint' }, '이 창을 닫으면 다시 볼 수 없습니다. 본인에게 직접 전달해 주세요. 14일 안에 첫 로그인을 해야 합니다.'),
    el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, '성명'), el('th', {}, '임시 PIN'), el('th', {}, ''))), el('tbody', {}, issued.map((p) => el('tr', {}, el('td', {}, p.name), el('td', { class: 'pin-big' }, p.pin), el('td', {}, button('안내장', () => showSlip(p), 'small'))))))),
    el('div', { class: 'actions' }, button('복사', attempt(async () => { await navigator.clipboard.writeText(lines); toast('복사했습니다. 엑셀에 붙여 넣을 수 있습니다.'); })), button('목록 인쇄', () => window.print()), button('안내장 모두 인쇄', attempt(() => printSlips(issued, true))), button('닫기', () => { if (confirm('임시 PIN을 모두 옮겨 적었나요?')) d.close(); }, 'main'))), { wide: true });
  d.addEventListener('cancel', (e) => e.preventDefault());
}
// 전입 선생님을 등록하거나, 이미 있는 선생님의 부서를 한꺼번에 정합니다
function readPeople(text) {
  const known = data.depts;
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const cells = l.split(/\t|,/).map((x) => x.trim()).filter(Boolean);
    if (cells.length > 1) return { name: cells[0], dept: cells[1] };
    const m = l.match(/^(.+?)\s+(\S+)$/); // '김하나 교무'처럼 띄어 썼으면 아는 부서일 때만 부서로 봅니다
    return m && known.includes(m[2]) ? { name: m[1], dept: m[2] } : { name: l, dept: '' };
  });
}
function addUsers() {
  const area = el('textarea', { name: 'names', rows: 10, required: true, placeholder: '김하나\t교무\n이두리\t1학년\n박세나(과학)\t연구' }), note = el('p', { class: 'hint', role: 'status' });
  area.oninput = () => {
    const all = readPeople(area.value), odd = [...new Set(all.map((p) => p.dept).filter((d) => d && !data.depts.includes(d)))];
    note.textContent = all.length ? `${all.length}명, 부서를 적은 사람 ${all.filter((p) => p.dept).length}명${odd.length ? ` · 목록에 없는 부서: ${odd.join(', ')} (저장하면 새로 생깁니다)` : ''}` : '';
  };
  editor('교직원 등록·부서 붙여넣기', [
    el('label', { class: 'field' }, el('span', {}, '성명과 부서(한 줄에 한 명)'), area, el('small', {}, '엑셀에서 성명과 부서 두 칸을 골라 그대로 붙여 넣으세요. 부서는 비워도 됩니다. 이미 등록된 사람은 부서만 바뀌고 PIN은 그대로입니다. 동명이인은 "김하나(과학)"처럼 구분해 주세요.')), note,
  ], async (f) => {
    const res = await call('/api/admin/users/add', { people: readPeople(f.names) }), { issued } = res;
    for (const p of issued) { const u = res.users.find((x) => x.name === p.name); if (u) fresh.set(u.id, p.pin); }
    await show(res);
    if (issued.length) showPins(issued);
    toast([issued.length && `${issued.length}명을 등록했습니다.`, res.moved && `${res.moved}명의 부서를 바꿨습니다.`, res.skipped?.length && `${res.skipped.length}명은 그대로입니다.`].filter(Boolean).join(' ') || '바뀐 것이 없습니다.');
  });
}

// ---------- 부서 ----------
const NONE = '-'; // 부서 없음을 고르는 값
const deptPick = (now, first, props = {}) => el('select', props, first !== null && el('option', { value: '' }, first), data.depts.map((d) => el('option', { value: d, selected: d === now }, d)), el('option', { value: NONE, selected: now === NONE }, '부서 없음'));
// 부서 이름, 순서, 넣고 빼기. 이름을 바꾸면 명단과 링크 묶음도 서버가 함께 바꿉니다
function editDepts() {
  const items = data.depts.map((d) => ({ was: d, name: d })), box = el('div'), count = (d) => data.users.filter((u) => u.dept === d).length;
  const draw = () => box.replaceChildren(...items.map((it, i) => { const swap = (step) => () => { [items[i], items[i + step]] = [items[i + step], items[i]]; draw(); };
    return el('div', { class: 'file-row' }, el('input', { value: it.name, maxlength: 20, 'aria-label': '부서 이름', oninput: (e) => { it.name = e.target.value.trim(); } }), el('small', { class: 'hint' }, it.was ? `${count(it.was)}명` : '새 부서'),
      el('button', { type: 'button', class: 'icon', 'aria-label': `${it.name} 위로`, disabled: !i, onclick: swap(-1) }, '▲'), el('button', { type: 'button', class: 'icon', 'aria-label': `${it.name} 아래로`, disabled: i === items.length - 1, onclick: swap(1) }, '▼'),
      el('button', { type: 'button', class: 'icon', 'aria-label': `${it.name} 빼기`, onclick: () => { if (it.was && count(it.was) && !confirm(`'${it.was}' 부서에 ${count(it.was)}명이 있습니다. 빼면 이 사람들은 '부서 없음'이 됩니다. 뺄까요?`)) return; items.splice(i, 1); draw(); } }, '✕')); }));
  draw();
  editor('부서 목록', [el('p', { class: 'hint' }, '이름을 바꾸면 그 부서 사람과 링크 묶음의 보이기 설정도 함께 바뀝니다.'), box, el('div', { class: 'actions pick' }, button('+ 부서 더하기', () => { items.push({ was: '', name: '' }); draw(); box.querySelector('.file-row:last-child input').focus(); }, 'small'))], async () => {
    const res = await kit.changeState(() => call('/api/admin/depts/save', { items })); await show(res); toast('부서 목록을 저장했습니다.');
  });
}
// 부서 하나를 열어 넣을 사람을 한꺼번에 고릅니다
function fillDept(dept) {
  const users = data.users, boxes = users.map((u) => el('input', { type: 'checkbox', checked: u.dept === dept, onchange: () => say() })), note = el('p', { class: 'hint', role: 'status' });
  const say = () => { const moved = users.filter((u, i) => boxes[i].checked && u.dept && u.dept !== dept); note.textContent = `${boxes.filter((b) => b.checked).length}명 선택${moved.length ? ` · 다른 부서에서 옮기는 사람 ${moved.length}명` : ''}`; };
  const d = editor(`${dept} 부서 사람 고르기`, [el('p', { class: 'hint' }, '체크한 사람이 이 부서가 됩니다. 체크를 끄면 부서 없음이 됩니다.'), el('div', { class: 'people' }, users.map((u, i) => el('label', {}, boxes[i], el('span', {}, u.name), el('small', {}, u.dept || '부서 없음')))), note], async () => {
    const add = users.filter((u, i) => boxes[i].checked && u.dept !== dept).map((u) => u.id), out = users.filter((u, i) => !boxes[i].checked && u.dept === dept).map((u) => u.id);
    let res;
    if (add.length) res = await call('/api/admin/users/many', { ids: add, action: 'dept', value: dept });
    if (out.length) res = await call('/api/admin/users/many', { ids: out, action: 'dept', value: '' });
    if (res) { await show(res); toast(`${dept}: ${[add.length && `${add.length}명 넣음`, out.length && `${out.length}명 뺌`].filter(Boolean).join(', ')}`); }
  });
  d.classList.add('wide'); say();
}

// ---------- 한 사람 ----------
const scopeName = (s) => (!s ? '' : s === 'all' ? '모든 학급' : s[0] === 'g' ? `${s[1]}학년 전체` : `${s.slice(1)}반`);
const scopePick = (now, first) => el('select', { name: 'scope', 'aria-label': '진로활동 권한' }, first && el('option', { value: 'keep' }, first), [['', '볼 수 없음'], ['all', '모든 학급 (교장, 교감)'], ...[1, 2, 3].map((g) => [`g${g}`, `${g}학년 모든 반 (학년 부장)`])].map(([v, t]) => el('option', { value: v, selected: !first && v === (now || '') }, t)),
  [1, 2, 3].map((g) => el('optgroup', { label: `${g}학년 담임` }, Array.from({ length: 12 }, (_, i) => `c${g}-${i + 1}`).map((v) => el('option', { value: v, selected: !first && v === now }, `${g}학년 ${v.split('-')[1]}반 담임`)))));
function editUser(u) {
  const dept = el('label', { class: 'field' }, el('span', {}, '부서'), deptPick(u.dept || NONE, null, { name: 'dept' })), scope = el('label', { class: 'field' }, el('span', {}, '진로활동 권한'), scopePick(u.scope), el('small', {}, `${data.year}학년도 권한입니다. 3월 1일에 저절로 끝납니다.`));
  const writer = el('label', { class: 'check' }, el('input', { type: 'checkbox', name: 'writer', checked: !!u.writer }), el('span', {}, '부서 담당자', el('small', {}, `부서 이름으로 공지와 링크를 올릴 수 있습니다. ${data.year}학년도가 끝나면 저절로 끝납니다.`)));
  editor('교직원 정보 수정', [field('성명', 'name', u.name, { required: true, maxlength: 30 }), dept, scope, writer], async (f) => {
    let res = await call('/api/admin/users/action', { id: u.id, action: 'edit', name: f.name, dept: f.dept === NONE ? '' : f.dept });
    if (f.scope !== (u.scope || '')) res = await call('/api/admin/users/many', { ids: [u.id], action: 'scope', value: f.scope });
    if (!!f.writer !== !!u.writer) res = await call('/api/admin/users/many', { ids: [u.id], action: 'writer', value: f.writer ? '1' : '' });
    await show(res); toast('고쳤습니다.');
  });
}
function manageUser(u) {
  const act = (action, question, done, extra) => attempt(async () => {
    if (question && !confirm(question)) return;
    const res = await call('/api/admin/users/action', { id: u.id, action, ...extra });
    d.close();
    if (res.issued) { fresh.set(u.id, res.issued[0].pin); showPins(res.issued); } else toast(done);
    await show(res);
  });
  const d = dialog(u.name, el('div', {},
    el('p', { class: 'hint' }, `${u.dept || '부서 없음'}${u.writer ? ' · 부서 담당자' : ''}${u.scope ? ` · 진로활동 ${scopeName(u.scope)}` : ''} · 마지막 로그인 ${when(u.lastLogin)}`),
    el('div', { class: 'actions' },
      u.active && button('안내장 출력', attempt(async () => { d.close(); await openSlip(u); }), 'main'),
      u.locked && button('잠금 해제', act('unlock', '', '잠금을 풀었습니다.'), 'main'),
      button('PIN 초기화', act('reset', `${u.name} 님의 PIN을 초기화할까요? 모든 기기에서 로그아웃됩니다.`)),
      button('성명·부서·권한', () => { d.close(); editUser(u); }),
      u.active ? button('계정 중지', act('suspend', `${u.name} 님의 접속을 막을까요?`, '계정을 중지했습니다.'), 'danger') : button('계정 재개', act('activate', '', '계정을 다시 열었습니다.'), 'main')),
    el('div', { class: 'panel-head' }, el('h3', {}, `접속 중인 기기 ${u.devices.length}대`), u.devices.length > 0 && button('모두 로그아웃', act('logout', '모든 기기에서 로그아웃할까요?', '모든 기기에서 로그아웃했습니다.'), 'small')),
    u.devices.map((s) => el('div', { class: 'row' }, el('span', { class: 'open' }, s.device, el('small', {}, `${s.persistent ? '자동 접속' : '일반 접속'} · ${when(s.lastSeen)}`)), button('로그아웃', act('logoutDevice', '', '로그아웃했습니다.', { device: s.id }), 'small'))),
    el('div', { class: 'actions' },
      button('계정 삭제', act('delete', `${u.name} 님의 계정을 삭제할까요?\n모든 기기에서 바로 로그아웃되고 명단에서 사라집니다. 되돌릴 수 없습니다.${u.active ? '\n잠시만 막으려면 취소하고 "계정 중지"를 눌러 주세요.' : ''}`, `${u.name} 님의 계정을 삭제했습니다.`), 'danger left'),
      button('닫기', () => d.close()))));
}

// ---------- 명단 ----------
const status = (u) => (!u.active ? ['중지', 'bad'] : u.locked ? ['잠김', 'bad'] : u.expired ? ['임시 PIN 만료', 'warn'] : u.waiting ? ['첫 로그인 전', 'warn'] : ['사용 중', '']);
const FILTERS = [['', '모든 상태'], ['wait', '첫 로그인 전'], ['locked', '잠김'], ['late', '임시 PIN 만료'], ['away', '1년 넘게 접속 안 함'], ['writer', '부서 담당자'], ['off', '중지']];
const TEST = { wait: (u) => u.active && u.waiting, locked: (u) => u.locked, late: (u) => u.active && u.expired, away: (u) => u.lastLogin && Date.now() - u.lastLogin > 365 * 864e5, writer: (u) => u.writer, off: (u) => !u.active };
const picked = new Set(), look = { word: '', dept: '', state: '' };
let data = null, turn = 0;
export async function usersTab(given) {
  kit = given; ({ call, button, attempt, field, editor } = kit);
  const mine = ++turn;
  if (kit.want) { Object.assign(look, { word: '', dept: '', state: '' }, kit.want); picked.clear(); }
  if (data) drawUsers();
  const res = await call('/api/admin/users');
  if (mine === turn) show(res); // 그 사이 더 새로운 명단을 받았으면 늦게 온 것은 버립니다
}
async function show(res) {
  turn++;
  data = { depts: [], year: '', ...(res || await call('/api/admin/users')) };
  data.users.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  for (const id of [...picked]) if (!data.users.some((u) => u.id === id)) picked.delete(id);
  drawUsers();
}
function drawUsers() {
  if (!kit.open()) return;
  const { users, depts } = data, rank = (u) => { const i = depts.indexOf(u.dept); return i < 0 ? 99 : i; };
  const list = el('div'), many = el('div', { class: 'bar many', hidden: true });
  const shown = () => users.filter((u) => (!look.word || (u.name + u.dept).toLowerCase().includes(look.word.toLowerCase())) && (!look.dept || (look.dept === NONE ? !u.dept : u.dept === look.dept)) && (!look.state || TEST[look.state](u))).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'ko'));
  const act = (action, done, question, value) => attempt(async () => {
    const ids = [...picked], v = value?.();
    if (v === undefined && value) throw new Error('무엇으로 바꿀지 골라 주세요.');
    if (question && !confirm(`${ids.length}명을 ${question}`)) return;
    const res = await call('/api/admin/users/many', { ids, action, value: v });
    picked.clear(); await show(res); toast(`${res.count}명${done}`);
  });
  const drawMany = () => {
    many.hidden = !picked.size;
    if (!picked.size) return;
    const dept = deptPick('', '부서 고르기', { 'aria-label': '지정할 부서' }), scope = scopePick('', '진로활동 권한 고르기'), of = (s, empty) => () => (s.value === empty ? undefined : s.value === NONE ? '' : s.value);
    many.replaceChildren(el('span', { class: 'state' }, `${picked.size}명 선택`), button('선택 풀기', () => { picked.clear(); drawList(); }, 'small'),
      el('div', { class: 'many-do' }, el('span', {}, dept, button('부서 지정', act('dept', '의 부서를 바꿨습니다.', '', of(dept, '')), 'small main')), el('span', {}, scope, button('권한 주기', act('scope', '의 권한을 바꿨습니다.', '', of(scope, 'keep')), 'small main')), el('span', {}, el('span', {}, '부서 담당자'), button('담당자로', act('writer', '을 부서 담당자로 정했습니다.', '', () => '1'), 'small main'), button('담당자 해제', act('writer', '의 담당자 권한을 거뒀습니다.', '', () => ''), 'small')),
        el('span', {}, button('안내장 출력', attempt(() => printMany([...picked])), 'small'), button('잠금 해제', act('unlock', '의 잠금을 풀었습니다.'), 'small'), button('중지', act('suspend', '을 중지했습니다.', '중지할까요? 모든 기기에서 로그아웃됩니다.'), 'small'), button('재개', act('activate', '을 다시 열었습니다.'), 'small'), button('삭제', act('delete', '을 삭제했습니다.', '삭제할까요? 명단에서 사라지며 되돌릴 수 없습니다.'), 'small danger'))));
  };
  const drawList = () => {
    const now = shown(), all = now.length > 0 && now.every((u) => picked.has(u.id));
    list.replaceChildren(now.length ? el('div', { class: 'scroll' }, el('table', { class: 'users' },
      el('thead', {}, el('tr', {}, el('th', {}, el('input', { type: 'checkbox', checked: all, 'aria-label': '보이는 사람 모두 고르기', onchange: (e) => { for (const u of now) { if (e.target.checked) picked.add(u.id); else picked.delete(u.id); } drawList(); } })), ['성명', '부서', '상태', '담당자', '진로활동', '마지막 로그인', ''].map((h) => el('th', {}, h)))),
      el('tbody', {}, now.map((u) => { const [label, cls] = status(u); return el('tr', {}, el('td', {}, el('input', { type: 'checkbox', checked: picked.has(u.id), 'aria-label': `${u.name} 고르기`, onchange: (e) => { if (e.target.checked) picked.add(u.id); else picked.delete(u.id); drawMany(); } })),
        el('td', {}, el('button', { type: 'button', class: 'name', onclick: () => manageUser(u) }, u.name)), el('td', {}, u.dept || '-'), el('td', { class: `status ${cls}` }, label), el('td', {}, u.writer ? '담당자' : '-'), el('td', {}, scopeName(u.scope) || '-'), el('td', {}, when(u.lastLogin)), el('td', {}, button('관리', () => manageUser(u), 'small'))); })))) : el('p', { class: 'empty' }, users.length ? '조건에 맞는 사람이 없습니다.' : '아직 등록된 교직원이 없습니다. 교직원 등록을 눌러 명단을 붙여 넣으세요.'));
    drawMany();
  };
  const pick = (d) => { look.dept = look.dept === d ? '' : d; drawUsers(); }, empty = users.filter((u) => !u.dept).length;
  const chip = (d, label, n) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(look.dept === d), onclick: () => pick(d) }, label, el('small', {}, String(n)));
  const filter = deptPick(look.dept, '모든 부서', { 'aria-label': '부서로 거르기', onchange: (e) => { look.dept = e.target.value; drawUsers(); } });
  $('#view').replaceChildren(
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '부서'), look.dept && look.dept !== NONE && button(`${look.dept}에 사람 넣고 빼기`, () => fillDept(look.dept), 'main'), button('부서 목록 고치기', editDepts)),
      el('p', { class: 'hint' }, '부서를 누르면 그 부서만 보이고, 넣을 사람을 한꺼번에 고를 수 있습니다.'), el('div', { class: 'chips' }, depts.map((d) => chip(d, d, users.filter((u) => u.dept === d).length)), empty > 0 && chip(NONE, '부서 없음', empty))),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, `교직원 ${users.length}명`), users.length > 0 && button('안내장 한꺼번에 출력', attempt(() => printMany())), button('교직원 등록·부서 붙여넣기', addUsers, 'main')),
      el('div', { class: 'file-row' }, el('input', { type: 'search', value: look.word, placeholder: '성명이나 부서 찾기', 'aria-label': '교직원 찾기', oninput: (e) => { look.word = e.target.value.trim(); drawList(); } }), filter, el('select', { 'aria-label': '상태로 거르기', onchange: (e) => { look.state = e.target.value; drawList(); } }, FILTERS.map(([v, t]) => el('option', { value: v, selected: v === look.state }, t)))),
      many, list));
  drawList();
}
