// 설문 결과 정리. 파일은 브라우저 안에서만 읽고 어디에도 저장하지 않습니다.
import { $, dressSite, el, session } from './common.js?v=20270101g';
import { download, makeBook, open } from './excel.js?v=20270101g';

dressSite(session.lastHome?.site);
const KIND = { one: '객관식(하나 고르기)', many: '객관식(여러 개 고르기)', text: '주관식', skip: '빼기' }, MASK = '○○○', FEW = 5;
const tidy = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const squeeze = (s) => tidy(s).replace(/\s/g, '');

// ---------- 개인정보 ----------
const MAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, PHONE = /(?<!\d)0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/g, NUMBER = /(?<!\d)(?:[1-3]\d{4}|[1-3][1-9](?:0[1-9]|[1-4]\d))(?!\d|\s*(?:년|원|명|점|개|시|분|번째))/g, SEAT = /[1-3]\s*학년\s*\d{1,2}\s*반\s*\d{1,2}\s*번|\d{1,2}\s*반\s*\d{1,2}\s*번/g;
const PRIVATE = /이름|성명|학번|이메일|메일주소|e-?mail|전화|연락처|휴대폰|핸드폰|생년월일|주소|아이디|사용자|닉네임|username|서명/i;
const WHEN = /타임스탬프|timestamp|(제출|응답|시작|완료)(한)?(시각|시간|일시)/i;
const matches = (re, s) => { re.lastIndex = 0; return re.test(s); };
// 개인정보 열이면 까닭을 돌려줍니다. fixed: 내용이 분명히 개인정보라 되돌릴 수 없습니다
function privacy(head, values) {
  const h = squeeze(head), most = (re) => values.length && values.filter((v) => matches(re, v)).length / values.length > 0.5;
  if (WHEN.test(h) && h.length <= 14) return { why: '응답한 시각', fixed: true };
  if (most(MAIL)) return { why: '이메일', fixed: true };
  if (most(PHONE)) return { why: '전화번호', fixed: true };
  if (most(/^\s*(?:[1-3]\d{4}|[1-3][1-9](?:0[1-9]|[1-4]\d))\s*$/) || (most(NUMBER) && new Set(values).size / values.length > 0.8)) return { why: '학번', fixed: true };
  if (/^(번호|출석번호|순번|연번|no\.?)$/i.test(h)) return { why: '번호' };
  if (PRIVATE.test(h) && (h.length <= 14 || /(본인|자신|학번|이름|성명).*(적|쓰|써|입력|작성|기재)/.test(h))) return { why: '이름이나 연락처' };
  return null;
}
let names = new Set(), words = [];
const plain = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function mask(s) {
  let out = tidy(s).replace(MAIL, MASK).replace(PHONE, MASK).replace(SEAT, MASK).replace(NUMBER, MASK);
  for (const w of [...words].sort((a, b) => b.length - a.length)) out = out.replace(new RegExp(plain(w), 'g'), MASK);
  for (const n of names) {
    out = out.replace(new RegExp(plain(n), 'g'), MASK);
    // 성을 뺀 이름은 흔한 낱말일 수 있어, 사람을 부르는 말이 이어질 때만 가립니다
    if (n.length === 3) out = out.replace(new RegExp(`(?<![가-힣])${plain(n.slice(1))}(?=이가|이랑|이는|이와|이도|이하고|이의|이한테|야(?![가-힣])| ?(?:언니|친구|학생|선배|쌤|선생님))`, 'g'), MASK);
  }
  return out;
}
// '홍 길동'처럼 띄어 쓴 이름은 붙인 꼴도 함께 찾습니다
const namesIn = (values) => values.flatMap((v) => (/^[가-힣]\s[가-힣]{1,3}$/.test(tidy(v)) ? [tidy(v), squeeze(v)] : []).concat(tidy(v).match(/(?<![가-힣])[가-힣]{2,4}(?![가-힣])/g) || [])).filter((n) => !/^(학년|이름|성명|번호|학번|익명|없음|비공개)$/.test(n));

// ---------- 문항 ----------
const SCALES = [
  ['매우만족', '만족', '보통', '불만족', '매우불만족'], ['매우그렇다', '그렇다', '보통이다', '그렇지않다', '매우그렇지않다'], ['매우좋음', '좋음', '보통', '나쁨', '매우나쁨'],
  ['매우좋다', '좋다', '보통이다', '나쁘다', '매우나쁘다'], ['매우도움됨', '도움됨', '보통', '도움안됨', '전혀도움안됨'], ['매우좋았다', '좋았다', '보통이다', '좋지않았다', '매우좋지않았다'],
];
const EXTRA = { 보통이다: 3, 보통: 3, 보통임: 3, 전혀그렇지않다: 1, 별로그렇지않다: 2, 아니다: 2, 전혀아니다: 1, 매우그렇지않음: 1, 매우그렇지않다: 1, 그렇지않음: 2, 매우불만: 1, 불만: 2, 만족함: 4, 매우만족함: 5, 만족한다: 4, 매우만족한다: 5, 만족하지않는다: 2, 전혀만족하지않는다: 1, 도움이되었다: 4, 매우도움이되었다: 5, 도움이되지않았다: 2, 전혀도움이되지않았다: 1 };
const POINT = new Map([...SCALES.flatMap((s) => s.map((w, i) => [w, 5 - i])), ...Object.entries(EXTRA)]);
const NUM = /^\d{1,2}(?:\.0+)?$/;
const point = (v) => { const s = squeeze(v).replace(/^[(①-⑤]?\d?[)점.:]*(?=[가-힣])/, ''); return POINT.get(s) ?? null; };
const pieces = (v) => tidy(v).split(/\s*[,;]\s+/).map((x) => x.trim()).filter(Boolean);
function guess(values) {
  const n = values.length, distinct = new Set(values).size, longest = Math.max(0, ...values.map((v) => v.length));
  if (!n) return 'skip';
  if (values.every((v) => NUM.test(v)) && distinct <= 12) return 'one';
  if (values.every((v) => point(v) !== null)) return 'one';
  const bits = values.map(pieces), flat = bits.flat(), kinds = new Set(flat).size;
  if (bits.some((b) => b.length > 1) && kinds <= 15 && flat.length / kinds >= 3 && Math.max(...flat.map((x) => x.length)) <= 40) return 'many';
  if (longest <= 40 && distinct <= 12 && n / distinct >= 3) return 'one';
  return 'text';
}

// 객관식 표: { rows: [[답, 수, 비율]], n, blank, mean }
function count(col) {
  const n = col.values.length, tally = new Map();
  for (const v of col.values) for (const x of col.kind === 'many' ? new Set(pieces(v)) : [NUM.test(v) ? String(+v) : v]) { const m = mask(x); tally.set(m, (tally.get(m) || 0) + 1); }
  const list = [...tally], digits = list.every(([k]) => NUM.test(k)), scale = !digits && list.every(([k]) => point(k) !== null);
  list.sort(digits ? (a, b) => b[0] - a[0] : scale ? (a, b) => point(b[0]) - point(a[0]) : list.every(([k]) => /^\d/.test(k)) ? (a, b) => a[0].localeCompare(b[0], 'ko', { numeric: true }) : (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
  let mean = '';
  if (n && col.kind === 'one') {
    const top = digits ? Math.max(...list.map(([k]) => +k)) : 5, low = digits ? Math.min(...list.map(([k]) => +k)) : 1;
    const fits = scale || (digits && low >= 1 && top <= 10 && !/학년|반$|몇|나이|명/.test(squeeze(col.head)));
    if (fits) mean = `평균 ${(list.reduce((s, [k, c]) => s + (digits ? +k : point(k)) * c, 0) / n).toFixed(2)}점 (${top > 5 ? 10 : 5}점 만점)`;
  }
  return { n, blank: col.blank, mean, rows: list.map(([k, c]) => [k, c, Math.round((c / n) * 1000) / 10]) };
}
const pct = (x) => `${x.toFixed(1)}%`;

// ---------- 주관식 묶기 ----------
// 위에서부터 먼저 맞는 묶음에 넣습니다. 아쉬운 점과 바라는 점을 칭찬보다 먼저 봅니다.
const THEMES = [
  ['특별한 의견 없음', /^(?:[-.xX~ㅡㅇ\s]*|(?:딱히|특별히|별로|아직)?\s*(?:없음|없어요?|없습니다|없다|없었음|없었습니다|없었어요|모름|모르겠\S*|무|네|넵|예)[.!~ ]*)$/],
  ['시간을 바꾸면 좋겠음', /시간.{0,12}(짧|부족|길|늘|줄|모자|아쉬|촉박|더)|(짧|부족|촉박).{0,8}시간|짧아서|짧았/],
  ['더 하고 싶고 다시 하고 싶음', /(또|다시|다음에도|한 ?번 더|앞으로도).{0,14}(하고|했으면|하면|싶|열|참여|좋겠)|자주.{0,8}(하|했|있)|더 (많|다양|하고)|늘려|늘었으면/],
  ['장소와 환경이 불편함', /(교실|강당|장소|자리|공간|의자|마이크|소리|화면).{0,14}(좁|덥|춥|더웠|추웠|불편|안 ?들|안 ?보|작)|시끄|소음|더웠|추웠/],
  ['지루하거나 아쉬웠음', /지루|졸렸|졸려|재미.{0,3}(없|않)|노잼|별로|아쉬|아쉽|실망|좋지 ?않|안 ?좋|불만/],
  ['어려웠음', /어려웠|어려워|어렵|힘들|복잡|이해.{0,5}(안|못|않)/],
  ['설명이 친절하고 알기 쉬웠음', /(설명|강사|선생님|강의|쌤).{0,16}(친절|쉽|자세|잘|재미|재밌|좋)|친절/],
  ['유익하고 도움이 되었음', /유익|도움|유용|배울|배웠|배운|알게|알 수|알았|깨달/],
  ['직접 해 보아 좋았음', /(직접|체험|실습|만들).{0,16}(좋|재미|재밌|즐|신기|수 있)/],
  ['재미있고 즐거웠음', /재미|재밌|잼|즐거|즐겁|신나|신났|흥미|신기/],
  ['고맙다는 인사', /감사|고맙|고마/],
  ['좋았고 만족함', /좋|최고|만족|굿|훌륭|완벽/],
];
const STOP = new Set('그리고 그래서 하지만 그런데 너무 정말 진짜 매우 아주 조금 많이 더욱 가장 제일 있는 있어 있다 있었 하는 하고 해서 했다 했습니다 합니다 되었 되는 같다 같습 같아 같은 이런 저런 그런 이번 오늘 우리 저는 나는 제가 내가 것이 것을 수가 것 수 때 좀 잘 또 더 및 등'.split(' '));
const stem = (w) => { const s = w.replace(/(에서는|에게서|으로는|이라는|에서|에게|으로|이랑|하고|까지|부터|처럼|보다|이나|라는|들이|들을|들은|이|가|을|를|은|는|의|에|도|로|와|과|랑|만|나)$/, ''); return s.length >= 2 ? s : w; };
const tokens = (s) => new Set((s.match(/[가-힣]{2,}|[A-Za-z]{2,}/g) || []).map(stem).filter((w) => w.length >= 2 && !STOP.has(w) && !/(니다|어요|아요|했다|었다|았다|네요|세요|해요|습니|있다|같음|하는|했던)$/.test(w)));
let nextId = 1;
function bundle(values) {
  const seen = new Map();
  for (const v of values) { const k = squeeze(v).replace(/[.!~?]+$/, '').toLowerCase(); if (seen.has(k)) seen.get(k).n++; else seen.set(k, { raw: v, n: 1, g: 0 }); }
  const answers = [...seen.values()], groups = [], put = (name, list) => { const g = { id: nextId++, name }; groups.push(g); for (const a of list) a.g = g.id; };
  for (const [name, re] of THEMES) { const hit = answers.filter((a) => !a.g && re.test(tidy(a.raw))); if (hit.length) put(name, hit); }
  // 남은 것은 두 번 이상 나온 낱말로 묶습니다
  for (;;) {
    const left = answers.filter((a) => !a.g), freq = new Map();
    for (const a of left) for (const w of tokens(tidy(a.raw))) freq.set(w, (freq.get(w) || 0) + a.n);
    const best = [...freq].filter(([w, c]) => c >= 2 && left.filter((a) => tokens(tidy(a.raw)).has(w)).length >= 2).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0];
    if (!best) break;
    put(`'${best[0]}'에 관한 의견`, left.filter((a) => tokens(tidy(a.raw)).has(best[0])));
  }
  const rest = answers.filter((a) => !a.g); if (rest.length) put('그 밖의 의견', rest);
  return { answers, groups };
}
const total = (col, id) => col.text.answers.filter((a) => a.g === id).reduce((s, a) => s + a.n, 0);
// 올린 순서가 드러나지 않게 많은 의견, 글자 순서로 놓습니다
const inGroup = (col, id) => col.text.answers.filter((a) => a.g === id).sort((a, b) => b.n - a.n || mask(a.raw).localeCompare(mask(b.raw), 'ko'));
const shown = (col) => col.text.groups.filter((g) => total(col, g.id)).sort((a, b) => /^(그 밖의|특별한 의견)/.test(a.name) - /^(그 밖의|특별한 의견)/.test(b.name) || total(col, b.id) - total(col, a.id));

// ---------- 파일 읽기 ----------
let book = null, cols = [], people = 0;
const say = (id, text, bad) => { $(id).textContent = text; $(id).className = `note${bad ? ' bad' : ''}`; };
function reset() { cols = []; names = new Set(); words = []; people = 0; $('#title').value = ''; for (const s of ['#s2', '#s3', '#s4']) $(s).hidden = true; unsure(); }
function unsure() { $('#sure').checked = false; $('#xlsx').disabled = $('#hwpx').disabled = true; $('#saved').textContent = ''; }
function load(sheet) {
  reset();
  // 제목 줄: 앞의 열 줄 가운데 글이 가장 많이 든 첫 줄
  let head = 1, best = 0;
  for (let y = 1; y <= Math.min(10, sheet.rows); y++) { const cells = Array.from({ length: sheet.cols }, (_, i) => tidy(sheet.text(i + 1, y))).filter(Boolean).length; if (cells > best) { best = cells; head = y; } }
  const rows = []; for (let y = head + 1; y <= sheet.rows; y++) if (Array.from({ length: sheet.cols }, (_, i) => tidy(sheet.top(i + 1, y))).some(Boolean)) rows.push(y);
  people = rows.length;
  if (!people) return say('#message', '제목 줄 아래에 응답이 없습니다. 시트를 확인해 주세요.', true);
  for (let c = 1; c <= sheet.cols; c++) {
    const title = tidy(sheet.top(c, head)), all = rows.map((y) => tidy(sheet.top(c, y))), values = all.filter(Boolean);
    if (!title && !values.length) continue;
    const secret = privacy(title, values);
    if (secret && PRIVATE.test(squeeze(title))) namesIn(values).forEach((n) => names.add(n));
    cols.push({ head: title || `${c}번째 열`, values, blank: people - values.length, secret, kind: secret ? 'skip' : guess(values), text: null });
  }
  say('#message', `응답 ${people}건, 열 ${cols.length}개를 읽었습니다.`);
  for (const s of ['#s2', '#s3', '#s4']) $(s).hidden = false;
  drawCols(); drawResults();
}
async function read(file) {
  if (!file) return;
  reset(); book = null; $('#sheetBox').hidden = true; say('#message', '읽는 중입니다…');
  try {
    book = await open(file);
    $('#sheet').replaceChildren(...book.sheets.map((s, i) => el('option', { value: i }, s.name)));
    $('#sheetBox').hidden = book.sheets.length < 2;
    load(book.sheets[0]);
  } catch (e) { console.error(e); say('#message', e.message || '파일을 읽지 못했습니다.', true); }
}
$('#file').onchange = (e) => { read(e.target.files[0]); e.target.value = ''; };
$('#sheet').onchange = (e) => load(book.sheets[+e.target.value]);
for (const n of ['dragover', 'dragleave', 'drop']) $('#drop').addEventListener(n, (e) => { e.preventDefault(); $('#drop').classList.toggle('over', n === 'dragover'); if (n === 'drop') read(e.dataTransfer.files[0]); });
for (const n of ['dragover', 'drop']) addEventListener(n, (e) => e.preventDefault());

// ---------- 화면 ----------
function drawCols() {
  $('#cols').replaceChildren(...cols.map((c, i) => {
    const pick = el('select', { 'aria-label': `${mask(c.head)} 종류`, onchange: (e) => { c.kind = e.target.value; unsure(); drawResults(); } }, Object.entries(KIND).map(([k, l]) => el('option', { value: k }, l)));
    pick.value = c.kind;
    const side = !c.secret ? pick : c.secret.fixed ? el('b', {}, '뺐습니다') : el('button', { type: 'button', class: 'btn small', onclick: () => { c.secret = null; c.kind = guess(c.values); unsure(); drawCols(); drawResults(); } }, '개인정보가 아님');
    return el('li', {}, el('div', {}, `${i + 1}. ${mask(c.head)}`, el('small', {}, c.secret ? `개인정보(${c.secret.why})라서 뺐습니다` : `응답 ${c.values.length}건${c.blank ? `, 빈칸 ${c.blank}건` : ''}`)), side);
  }));
}
const used = () => cols.filter((c) => !c.secret && c.kind !== 'skip');
function drawText(c, box) {
  if (!c.text) c.text = bundle(c.values);
  const groups = shown(c);
  const redraw = () => { unsure(); const next = el('div'); drawText(c, next); box.replaceWith(next); drawSuspects(); };
  box.append(...groups.map((g) => el('div', { class: 'bundle' },
    el('div', { class: 'bundle-head' }, el('input', { value: mask(g.name), maxlength: 60, 'aria-label': '묶음 이름', onchange: (e) => { g.name = tidy(e.target.value) || '이름 없는 묶음'; redraw(); } }), el('b', {}, `${total(c, g.id)}건`)),
    el('ul', { class: 'answers' }, inGroup(c, g.id).map((a) => {
      const move = el('select', { 'aria-label': '묶음 옮기기', onchange: (e) => {
        if (e.target.value === 'new') { const made = { id: nextId++, name: '새 묶음' }; c.text.groups.push(made); a.g = made.id; } else a.g = +e.target.value;
        redraw();
      } }, groups.map((x) => el('option', { value: x.id }, mask(x.name))), el('option', { value: 'new' }, '+ 새 묶음으로'), el('option', { value: -1 }, '이 의견 빼기'));
      move.value = a.g;
      return el('li', {}, el('span', {}, mask(a.raw), a.n > 1 && el('b', {}, ` (${a.n}건)`)), move);
    })))));
  const out = c.text.answers.filter((a) => a.g === -1);
  if (out.length) box.append(el('div', { class: 'bar' }, el('span', { class: 'hint' }, `의견 ${out.length}가지를 뺐습니다.`), el('button', { type: 'button', class: 'btn small', onclick: () => { let g = c.text.groups.find((x) => x.name === '그 밖의 의견'); if (!g) c.text.groups.push(g = { id: nextId++, name: '그 밖의 의견' }); out.forEach((a) => { a.g = g.id; }); redraw(); } }, '다시 넣기')));
}
function drawResults() {
  $('#few').textContent = people < FEW ? `응답이 ${people}건뿐이라 누구의 답인지 짐작될 수 있습니다. 결과를 나눌 때 조심하세요.` : ''; $('#few').className = 'note bad';
  $('#results').replaceChildren(...used().map((c, i) => {
    const box = el('section', { class: 'question' }, el('h3', {}, `${i + 1}. ${mask(c.head)}`));
    if (c.kind === 'text') { box.append(el('p', { class: 'hint' }, `의견 ${c.values.length}건. 묶음 이름을 고치거나 의견을 다른 묶음으로 옮길 수 있습니다.`)); const inner = el('div'); box.append(inner); drawText(c, inner); return box; }
    const r = count(c);
    box.append(el('p', { class: 'hint' }, [`응답 ${r.n}명`, r.blank && `무응답 ${r.blank}명`, r.mean, c.kind === 'many' && '여러 개를 고를 수 있어 비율의 합이 100%를 넘을 수 있습니다'].filter(Boolean).join(' · ')),
      el('table', { class: 'result' }, el('thead', {}, el('tr', {}, el('th', {}, '답'), el('th', { class: 'n' }, '응답 수'), el('th', { class: 'n' }, '비율'), el('th', { class: 'gauge', 'aria-hidden': 'true' }))),
        el('tbody', {}, r.rows.map(([k, n, p]) => el('tr', {}, el('td', {}, k), el('td', { class: 'n' }, String(n)), el('td', { class: 'n' }, pct(p)), el('td', { class: 'gauge', 'aria-hidden': 'true' }, el('meter', { min: 0, max: 100, value: p })))))));
    return box;
  }));
  if (!used().length) $('#results').replaceChildren(el('p', {}, '보여 줄 문항이 없습니다. 2단계에서 문항의 종류를 골라 주세요.'));
  drawSuspects();
}

// 이름일 수 있는 말: 성씨로 시작하는 세 글자 뒤에 사람을 부르는 말이 이어지는 것
const MAYBE = /(?<![가-힣])([김이박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용][가-힣]{2})(?= ?(?:선생님|쌤|강사|학생|언니|오빠|친구|님))/g;
function drawSuspects() {
  const found = new Set(used().filter((c) => c.kind === 'text').flatMap((c) => c.text.answers.filter((a) => a.g !== -1).flatMap((a) => [...mask(a.raw).matchAll(MAYBE)].map((m) => m[1]))));
  $('#suspects').replaceChildren(...(found.size ? [el('p', { class: 'hint' }, '이름일 수 있는 말입니다. 이름이면 눌러서 가리세요.'), el('div', { class: 'chips' }, [...found].map((w) => el('button', { type: 'button', class: 'btn small', onclick: () => hide(w) }, w)))] : []));
  $('#hidden').replaceChildren(...words.map((w, i) => el('button', { type: 'button', class: 'btn small', onclick: () => { words.splice(i, 1); unsure(); drawCols(); drawResults(); } }, `${w} 다시 보이기`)));
}
function hide(w) { w = tidy(w); if (w && !words.includes(w)) words.push(w); $('#word').value = ''; unsure(); drawCols(); drawResults(); }
$('#hide').onclick = () => hide($('#word').value);
$('#word').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); hide(e.target.value); } });
$('#sure').onchange = (e) => { $('#xlsx').disabled = $('#hwpx').disabled = !e.target.checked || !used().length; };

// ---------- 내려받기 ----------
const title = () => mask($('#title').value) || '설문 결과';
const fileName = () => title().replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
$('#title').oninput = unsure;
function sheets() {
  const one = [['번호', '문항', '답', '응답 수', '비율(%)', '비고']], text = [['번호', '문항', '묶음', '묶음 건수', '의견', '같은 의견 수']];
  used().forEach((c, i) => {
    const q = mask(c.head);
    if (c.kind === 'text') { for (const g of shown(c)) for (const a of inGroup(c, g.id)) text.push([i + 1, q, mask(g.name), total(c, g.id), mask(a.raw), a.n]); return; }
    const r = count(c), memo = [`응답 ${r.n}명`, r.blank && `무응답 ${r.blank}명`, r.mean, c.kind === 'many' && '여러 개 고르기'].filter(Boolean).join(', ');
    r.rows.forEach(([k, n, p], j) => one.push([i + 1, q, k, n, p, j ? '' : memo]));
  });
  const out = [{ name: '개요', rows: [[title()], ['전체 응답', people], ['정리한 문항', used().length], ['안내', '이름, 학번, 이메일 등 개인정보 열은 넣지 않았습니다.']], widths: [24, 60] }];
  if (one.length > 1) out.push({ name: '객관식', rows: one, widths: [7, 46, 28, 10, 10, 40] });
  if (text.length > 1) out.push({ name: '주관식', rows: text, widths: [7, 40, 30, 10, 70, 12] });
  return out;
}
function lines() {
  const out = [{ p: `전체 응답: ${people}명` }];
  used().forEach((c, i) => {
    out.push({ h: `${i + 1}. ${mask(c.head)}` });
    if (c.kind === 'text') { for (const g of shown(c)) { out.push({ s: `${mask(g.name)} (${total(c, g.id)}건)` }); for (const a of inGroup(c, g.id)) out.push({ li: `${mask(a.raw)}${a.n > 1 ? ` (${a.n}건)` : ''}` }); } return; }
    const r = count(c);
    out.push({ small: [`응답 ${r.n}명`, r.blank && `무응답 ${r.blank}명`, r.mean, c.kind === 'many' && '여러 개 고르기'].filter(Boolean).join(' · ') }, { table: [['답', '응답 수', '비율'], ...r.rows.map(([k, n, p]) => [k, `${n}명`, pct(p)])], widths: [6, 2, 2], right: [1, 2] });
  });
  return out;
}
async function give(make, ext) {
  try { download(await make(), `${fileName()}.${ext}`); say('#saved', `${fileName()}.${ext} 파일을 받았습니다. 보통 다운로드 폴더에 있습니다.`); } catch (e) { console.error(e); say('#saved', '파일을 만들지 못했습니다. 다시 눌러 주세요.', true); }
}
$('#xlsx').onclick = () => give(() => makeBook(sheets()), 'xlsx');
$('#hwpx').onclick = () => give(async () => (await import('./hwpx.js?v=20270101g')).makeHwpx(title(), lines()), 'hwpx');

// ---------- 연습용 자료(모두 지어낸 것) ----------
const SAMPLE = [
  ['타임스탬프', '학번', '이름', '학년', '이번 체험에 얼마나 만족하나요?', '설명은 알기 쉬웠나요?(1~5점)', '참여한 부스를 모두 고르세요', '좋았던 점을 적어 주세요', '바라는 점을 적어 주세요'],
  ['2026-12-01 10:01', '10101', '가나리', '1학년', '매우 만족', '5', '로봇, 요리', '로봇을 직접 만들 수 있어서 좋았어요', '시간이 더 길었으면 좋겠어요'],
  ['2026-12-01 10:02', '10102', '나다솜', '1학년', '만족', '4', '요리, 방송', '요리가 재미있었어요', '없음'],
  ['2026-12-01 10:02', '10103', '다라온', '1학년', '매우 만족', '5', '로봇', '가나리랑 같이 해서 재밌었다', '또 하고 싶어요'],
  ['2026-12-01 10:03', '20104', '라마루', '2학년', '보통', '3', '방송', '여러 직업을 알게 되어 유익했습니다', '교실이 좁아서 불편했어요'],
  ['2026-12-01 10:04', '20105', '마바다', '2학년', '만족', '4', '로봇, 방송', '강사님 설명이 친절했어요', '없습니다'],
  ['2026-12-01 10:05', '20106', '바사랑', '2학년', '매우 만족', '5', '요리', '진로를 정하는 데 도움이 되었다', '시간이 짧았어요'],
  ['2026-12-01 10:06', '30107', '사아름', '3학년', '불만족', '2', '방송', '없음', '마이크 소리가 안 들렸어요'],
  ['2026-12-01 10:07', '30108', '아자연', '3학년', '만족', '4', '로봇, 요리', '재미있었어요', '연락은 010-0000-0000으로 주세요'],
  ['2026-12-01 10:08', '30109', '자차분', '3학년', '만족', '', '요리, 방송', '카메라를 만져 본 것', ''],
  ['2026-12-01 10:09', '30110', '차카운', '3학년', '매우 만족', '5', '로봇', '카메라와 조명을 본 것', '또 하고 싶어요!'],
];
const sampleSheet = () => { const at = (c, y) => SAMPLE[y - 1]?.[c - 1] ?? ''; return { name: '설문지 응답 시트1', rows: SAMPLE.length, cols: SAMPLE[0].length, text: at, top: at }; };
$('#try').onclick = () => { book = null; $('#sheetBox').hidden = true; load(sampleSheet()); $('#title').value = '연습용 진로체험 만족도 조사 결과'; say('#message', `지어낸 연습용 자료입니다. 응답 ${people}건을 읽었습니다.`); };
$('#sample').onclick = async () => download(await makeBook([{ name: '설문지 응답 시트1', rows: SAMPLE, widths: SAMPLE[0].map(() => 24) }]), '연습용 설문 응답.xlsx');
