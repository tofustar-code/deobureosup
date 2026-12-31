// 가정통신문 초안. 정해 둔 문장에 입력한 내용을 넣어 만듭니다. 적지 않은 내용은 지어내지 않고 그 줄을 뺍니다.
// 한글 파일은 letter-hwpx.js가 본교 양식(letter-frame.js)에 맞춰 만듭니다.
import { $, dressSite, el, session, toast } from './common.js?v=20270101a';
import { FROM as FIRST, HELLO } from './tool-list.js?v=20270101a';
import { isLong, makeLetter } from './letter-hwpx.js?v=20270101a';

const home = session.lastHome, mine = home?.tools?.letter; // 관리자가 '업무 도구' 탭에서 바꾼 보내는 이와 인사. 첫 화면에서 받아 둔 것을 읽습니다
dressSite(home?.site);
const KEY = 'deobureosup-letter', FROM = mine?.from || FIRST;
const KINDS = { info: '행사 안내', apply: '참가 신청', meet: '설명회·연수' };
const PARTS = { title: '제목', hello: '인사말', body: '본문', close: '마무리' };
// 보내는 달에 맞춘 인사
const SEASON = HELLO.map((h, i) => mine?.hello?.[i] || h);

const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const blank = () => ({ kind: 'info', name: '', start: '', end: '', from: '', to: '', place: '', target: '', bring: '', bus: '', lunch: '', apply: '', due: '', ask: '', sent: today(), intro: '', year: '', no: '', plan: false, rows: [], note: '진행 상황에 따라 일정이 변경될 수 있습니다.', consent: false, mine: {} });
let state = blank();
try { const s = JSON.parse(sessionStorage.getItem(KEY)); if (s) state = { ...blank(), ...s }; } catch { /* 새로 시작합니다 */ }
const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 저장하지 못해도 쓸 수 있습니다 */ } };

// '학부모'는 '보호자'로 통일합니다. 모임 이름인 '학부모회'는 그대로 둡니다. 제목과 행사명의 「」는 뺍니다.
export const tidy = (s) => String(s).replace(/학부모(?!회)/g, '보호자').replace(/[「」]/g, '');
const t = (k) => tidy(state[k]).replace(/\s+/g, ' ').trim();
const ok = (d) => /^\d{4}-\d\d-\d\d$/.test(d);
const day = (s, year = true) => { const d = new Date(`${s}T00:00:00Z`); return `${year ? `${d.getUTCFullYear()}년 ` : ''}${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${'일월화수목금토'[d.getUTCDay()]})`; };
// 예시 문서의 날짜 쓰기: 2026. 10. 13.(화)
const dot = (s, year = true) => { const d = new Date(`${s}T00:00:00Z`); return `${year ? `${d.getUTCFullYear()}. ` : ''}${d.getUTCMonth() + 1}. ${d.getUTCDate()}.(${'일월화수목금토'[d.getUTCDay()]})`; };
// 학년도는 3월에 바뀝니다. 비워 두면 보내는 날짜로 정합니다
const schoolYear = () => { const d = ok(state.sent) ? state.sent : today(); return +d.slice(0, 4) - (+d.slice(5, 7) < 3 ? 1 : 0); };
const yearNow = () => t('year').replace(/\D/g, '') || String(schoolYear());
const number = () => { const n = t('no').replace(/\D/g, ''); return n ? n.padStart(3, '0') : '000'; };
const several = () => ok(state.start) && ok(state.end) && state.end > state.start;
// 시간표에 쓸 줄(내용이나 시간이 있는 것만)
const planRows = () => (state.plan ? state.rows : []).map((r) => {
  const date = several() && ok(r.date) ? r.date : state.start;
  return { date: ok(date) ? day(date, false) : '', time: r.from && r.to ? `${r.from} ~ ${r.to}` : r.from || (r.to ? `~ ${r.to}` : ''), text: tidy(r.text).trim() };
}).filter((r) => r.time || r.text);
// 마지막 글자의 받침에 맞는 조사
export function josa(word, a, b) {
  const c = (word.match(/[가-힣A-Za-z0-9]/g) || []).pop() || '';
  if (/[가-힣]/.test(c)) return (c.charCodeAt(0) - 0xac00) % 28 ? a : b;
  return /[013678LMNRlmnr]/.test(c) ? a : b;
}
const sentence = (s) => (s && !/[.!?]$/.test(s) ? `${s}.` : s);

function draft() {
  const name = t('name').replace(/\s*안내(문)?$/, ''), event = name || '행사명', target = t('target'), forParents = /보호자|부모/.test(target);
  const obj = josa(event, '을', '를'), who = target ? `${target}${josa(target, '을', '를')} 대상으로 ` : '';
  const month = ok(state.sent) ? +state.sent.slice(5, 7) - 1 : new Date().getMonth();
  const when = !ok(state.start) ? '' : dot(state.start) + (several() ? ` ~ ${dot(state.end, state.end.slice(0, 4) !== state.start.slice(0, 4))}` : '');
  const time = state.from && state.to ? `${state.from}~${state.to}` : state.from ? `${state.from}부터` : state.to ? `${state.to}까지` : '';
  const due = ok(state.due) ? `${dot(state.due)}까지` : '', mark = ok(state.due) ? `${day(state.due, false)}까지 신청` : '';

  const first = {
    info: `본교에서는 ${who}${event}${obj} 아래와 같이 운영합니다.`,
    apply: `본교에서는 ${who}${event}${obj} 아래와 같이 운영하고자 합니다.`,
    meet: `본교에서는 ${who}${event}${obj} 아래와 같이 마련하였습니다.`,
  }[state.kind];
  const ask = state.kind === 'apply' ? `내용을 살펴보시고 참가를 희망하시면 ${mark || '신청'}해 주시기 바랍니다.` : '';
  const list = [['일시', [when, time].filter(Boolean).join(' ')], ['장소', t('place')], ['대상', target], [planRows().length && '시정', ' '], ['교통편', t('bus')], ['점심식사', t('lunch')], ['준비물', t('bring')], [due && !t('apply') ? '신청 마감' : '신청 방법', [t('apply'), due && (t('apply') ? `(${due})` : due)].filter(Boolean).join(' ')], ['문의', t('ask')]].filter(([k, v]) => k && v);
  const last = {
    info: forParents ? '보호자님의 많은 관심과 참여를 부탁드립니다.' : '학생들이 안전하고 뜻깊은 시간을 보낼 수 있도록 가정에서도 많은 관심과 격려를 부탁드립니다.',
    apply: '많은 관심과 참여를 부탁드립니다.',
    meet: forParents || !target ? '바쁘시더라도 참석하시어 자녀 교육에 도움이 되는 시간을 보내시기 바랍니다.' : '뜻깊은 시간이 될 수 있도록 가정에서도 많은 관심과 격려를 부탁드립니다.',
  }[state.kind];

  return {
    title: `${event} ${{ info: '안내', apply: '참가 신청 안내', meet: '참석 안내' }[state.kind]}`,
    hello: `안녕하세요? ${SEASON[month]} 보호자님의 가정에 건강과 행복이 가득하길 기원합니다. 평소 본교 교육활동에 보내 주시는 관심과 성원에 깊이 감사드립니다.`,
    body: `${[first, sentence(t('intro')), ask].filter(Boolean).join(' ')}\n\n${list.map(([k, v]) => (v === ' ' ? `■ ${k}` : `■ ${k}: ${v}`)).join('\n')}`,
    close: `${last} 감사합니다.\n\n${ok(state.sent) ? dot(state.sent).replace(/\(.\)$/, '') : ''}\n${FROM}`,
    mark,
  };
}
const now = (k, d = draft()) => state.mine[k] ?? d[k];

function missing() { return [['name', '행사명'], ['start', '행사 날짜'], ['place', '장소'], ['target', '대상']].filter(([k]) => !t(k)); }
function wrong() {
  if (ok(state.end) && ok(state.start) && state.end < state.start) return '마지막 날이 행사 날짜보다 앞입니다.';
  if (state.from && state.to && state.to <= state.from && !(ok(state.end) && state.end > state.start)) return '끝 시각이 시작 시각보다 앞입니다.';
  if (state.plan && state.rows.some((r) => r.from && r.to && r.to <= r.from)) return '시간표에 끝 시각이 시작 시각보다 앞인 줄이 있습니다.';
  if (ok(state.due) && ok(state.start) && state.due > (ok(state.end) ? state.end : state.start)) return '신청 마감일이 행사 날짜보다 뒤입니다.';
  if (ok(state.due) && ok(state.sent) && state.due < state.sent) return '신청 마감일이 보내는 날짜보다 앞입니다.';
  if (ok(state.start) && ok(state.sent) && state.start < state.sent) return '행사 날짜가 보내는 날짜보다 앞입니다. 맞는지 확인해 주세요.';
  return '';
}

// ---------- 화면 ----------
const boxes = {}, resets = {};
for (const [k, label] of Object.entries(PARTS)) {
  boxes[k] = el('textarea', { rows: { title: 1, hello: 4, body: 10, close: 6 }[k], oninput: () => { state.mine[k] = boxes[k].value; keep(); refresh(); }, onchange: () => { if (k in state.mine) { state.mine[k] = tidy(state.mine[k]); keep(); refresh(); } } });
  resets[k] = el('button', { type: 'button', class: 'btn small', hidden: true, onclick: () => { delete state.mine[k]; keep(); refresh(); } }, '고치기 전으로');
  $('#parts').append(el('label', { class: 'field' }, el('span', {}, label), boxes[k]), resets[k]);
}
for (const [k, label] of Object.entries(KINDS)) $('#kinds').append(el('button', { type: 'button', class: 'btn', 'data-kind': k, onclick: () => { state.kind = k; keep(); refresh(); } }, label));

// ---------- 시간표와 동의서 ----------
function drawRows() {
  $('#rows').replaceChildren(...state.rows.map((row, i) => {
    const set = (k) => (e) => { row[k] = e.target.value; keep(); refresh(); };
    const box = (k, label, props) => el('label', { class: 'field' }, el('span', {}, label), el('input', { ...props, value: row[k] || '', oninput: set(k) }));
    return el('li', {}, several() ? box('date', '날짜', { type: 'date', min: state.start, max: state.end }) : null,
      box('from', '시작', { type: 'time' }), box('to', '끝(선택)', { type: 'time' }), box('text', '내용', { maxlength: 100, placeholder: '예: 안내 및 안전교육' }),
      el('button', { type: 'button', class: 'btn', 'aria-label': `시간표 ${i + 1}번째 줄 지우기`, onclick: () => { state.rows.splice(i, 1); keep(); drawRows(); refresh(); } }, '지우기'));
  }));
}
const addRow = () => { const p = state.rows.at(-1); state.rows.push({ date: p?.date || state.start, from: p?.to || '', to: '', text: '' }); keep(); drawRows(); refresh(); };
$('#add-row').onclick = () => { addRow(); $('#rows li:last-child input').focus(); };
$('#use-plan').onclick = () => { state.plan = !state.plan; if (state.plan && !state.rows.length) { addRow(); addRow(); addRow(); } keep(); drawRows(); refresh(); };
$('#use-consent').onclick = () => { state.consent = !state.consent; keep(); refresh(); };

// 화면에 보이는 글 그대로 한글 파일에 넣을 내용
function letter(d = draft()) {
  const part = (k) => tidy(now(k, d)).trim();
  return { year: yearNow(), no: number(), title: part('title').replace(/\s+/g, ' ') || '가정통신문', hello: part('hello'), body: part('body'), close: part('close'), marks: [d.mark], plan: planRows(), note: tidy(state.note).trim().replace(/^\*\s*/, ''), consent: state.consent ? `${t('name').replace(/\s*(참가\s*)?(신청\s*)?안내(문)?$/, '') || '행사'} 참가 동의서` : '' };
}
const fileName = (l) => `[제${l.year}-${l.no}호] ${l.title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)}.hwpx`;

function refresh() {
  const d = draft(), m = missing().map(([, l]) => l), w = wrong();
  for (const k of Object.keys(PARTS)) { const v = now(k, d); if (boxes[k].value !== v) boxes[k].value = v; resets[k].hidden = !(k in state.mine); }
  for (const b of document.querySelectorAll('[data-kind]')) b.setAttribute('aria-pressed', b.dataset.kind === state.kind);
  $('#warn').textContent = m.length ? `아직 비어 있는 칸: ${m.join(', ')}` : w;
  $('#warn').className = `note${w && !m.length ? ' bad' : ''}`;
  $('#copied').textContent = '';
  for (const [id, on] of [['use-plan', state.plan], ['use-consent', state.consent]]) { $(`#${id}`).setAttribute('aria-pressed', on); $(`#${id} b`).textContent = on ? '넣음' : '안 넣음'; }
  $('#plan').hidden = !state.plan;
  $('#year').placeholder = String(schoolYear());
  $('#long').textContent = isLong(letter(d)) ? '내용이 많아 한 쪽을 넘을 수 있습니다. 한글에서 쪽 나뉨을 확인해 주세요.' : '';
}
const fill = () => { for (const i of document.querySelectorAll('[data-f]')) i.value = state[i.dataset.f]; drawRows(); refresh(); };
for (const i of document.querySelectorAll('[data-f]')) i.addEventListener('input', () => { state[i.dataset.f] = i.value; keep(); if (/^(start|end)$/.test(i.dataset.f)) drawRows(); refresh(); });

let timer;
function tell(text, kind) { clearTimeout(timer); $('#copied').textContent = text; $('#copied').className = `note ${kind}`; }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 아래 방법으로 다시 해 봅니다 */ }
  const a = el('textarea', { class: 'copy-box', value: text });
  document.body.append(a); a.select();
  let done = false; try { done = document.execCommand('copy'); } catch { /* 복사 못 함 */ } a.remove();
  return done;
}
// 꼭 필요한 칸이 비었으면 알려 주고 그 칸으로 갑니다
function ready() {
  const m = missing();
  if (!m.length || 'body' in state.mine) return true;
  tell(`${m.map(([, l]) => l).join(', ')} 칸을 먼저 채워 주세요.`, 'bad'); $(`#${m[0][0]}`).focus();
  return false;
}
$('#hwpx').onclick = async () => {
  if (!ready()) return;
  try {
    const l = letter(), name = fileName(l);
    const { download } = await import('./excel.js?v=20270101a');
    download(await makeLetter(l), name);
    tell(`한글 파일을 내려받았어요! 파일 이름: ${name}`, 'ok');
  } catch (e) { console.error(e); tell('한글 파일을 만들지 못했습니다. 새로 고친 뒤 다시 눌러 주세요. 급하면 글만 복사하기를 쓰세요.', 'bad'); }
};
// 복사할 때는 시간표를 글로 풀어 넣습니다
function plain() {
  const l = letter(), rows = l.plan.map((r) => `  ${[several() && r.date, r.time, r.text].filter(Boolean).join('  ')}`).concat(l.plan.length && l.note ? `  *${l.note}` : []).join('\n');
  const body = !rows ? l.body : /^■\s*시정.*$/m.test(l.body) ? l.body.replace(/^■\s*시정.*$/m, (x) => `${x}\n${rows}`) : `${l.body}\n■ 시정\n${rows}`;
  return [l.title, l.hello, body, l.close].join('\n\n');
}
$('#copy').onclick = async () => {
  if (!ready()) return;
  if (await copy(plain())) { tell('복사됐어요! 한글 문서에 붙여넣으세요.', 'ok'); timer = setTimeout(() => { $('#copied').textContent = ''; }, 8000); }
  else tell('저절로 복사하지 못했습니다. 칸의 글을 직접 골라 복사해 주세요.', 'bad');
};
$('#fresh').onclick = () => {
  const old = state; state = blank(); keep(); fill(); scrollTo(0, 0);
  toast('칸을 모두 비웠습니다.');
  $('.toast').append(' ', el('button', { type: 'button', class: 'btn small', onclick: () => { state = old; keep(); fill(); $('.toast')?.remove(); } }, '되돌리기'));
};
fill();
