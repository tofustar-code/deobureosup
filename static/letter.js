// 가정통신문 초안. 정해 둔 문장에 입력한 내용을 넣어 만듭니다. 적지 않은 내용은 지어내지 않고 그 줄을 뺍니다.
import { $, dressSite, el, toast } from './common.js?v=20261230f';

dressSite();
const KEY = 'deobureosup-letter', FROM = '천안서여자중학교장';
const KINDS = { info: '행사 안내', apply: '참가 신청', meet: '설명회·연수' };
const PARTS = { title: '제목', hello: '인사말', body: '본문', close: '마무리' };
// 보내는 달에 맞춘 인사
const SEASON = ['희망찬 새해를 맞아', '새봄을 기다리는 2월,', '새 학년이 시작되는 3월,', '꽃이 피어나는 4월,', '푸르름이 더해 가는 5월,', '초록이 짙어지는 6월,', '무더위가 시작되는 7월,', '늦더위가 이어지는 8월,', '선선한 바람이 부는 9월,', '단풍이 물드는 10월,', '가을이 깊어 가는 11월,', '한 해를 마무리하는 12월,'];

const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const blank = () => ({ kind: 'info', name: '', start: '', end: '', from: '', to: '', place: '', target: '', bring: '', apply: '', due: '', ask: '', sent: today(), intro: '', mine: {} });
let state = blank();
try { const s = JSON.parse(sessionStorage.getItem(KEY)); if (s) state = { ...blank(), ...s }; } catch { /* 새로 시작합니다 */ }
const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 저장하지 못해도 쓸 수 있습니다 */ } };

const t = (k) => String(state[k]).replace(/\s+/g, ' ').trim();
const ok = (d) => /^\d{4}-\d\d-\d\d$/.test(d);
const day = (s, year = true) => { const d = new Date(`${s}T00:00:00Z`); return `${year ? `${d.getUTCFullYear()}년 ` : ''}${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${'일월화수목금토'[d.getUTCDay()]})`; };
// 마지막 글자의 받침에 맞는 조사
export function josa(word, a, b) {
  const c = (word.match(/[가-힣A-Za-z0-9]/g) || []).pop() || '';
  if (/[가-힣]/.test(c)) return (c.charCodeAt(0) - 0xac00) % 28 ? a : b;
  return /[013678LMNRlmnr]/.test(c) ? a : b;
}
const sentence = (s) => (s && !/[.!?]$/.test(s) ? `${s}.` : s);

function draft() {
  const name = t('name').replace(/\s*안내(문)?$/, ''), quoted = `「${name || '행사명'}」`, target = t('target'), forParents = /학부모|보호자|부모/.test(target);
  const obj = josa(name || '행사명', '을', '를'), who = target ? `${target}${josa(target, '을', '를')} 대상으로 ` : '';
  const month = ok(state.sent) ? +state.sent.slice(5, 7) - 1 : new Date().getMonth();
  const several = ok(state.start) && ok(state.end) && state.end > state.start;
  const when = !ok(state.start) ? '' : day(state.start) + (several ? ` ~ ${day(state.end, state.end.slice(0, 4) !== state.start.slice(0, 4))}` : '');
  const time = state.from && state.to ? `${state.from}~${state.to}` : state.from ? `${state.from}부터` : state.to ? `${state.to}까지` : '';
  const due = ok(state.due) ? `${day(state.due)}까지` : '';

  const first = {
    info: `본교에서는 ${who}${quoted}${obj} 아래와 같이 운영합니다.`,
    apply: `본교에서는 ${who}${quoted}${obj} 아래와 같이 운영하고자 합니다.`,
    meet: `본교에서는 ${who}${quoted}${obj} 아래와 같이 마련하였습니다.`,
  }[state.kind];
  const ask = state.kind === 'apply' ? '내용을 살펴보시고 참가를 희망하시면 신청해 주시기 바랍니다.' : '';
  const list = [['행사명', name], ['일시', [when, time].filter(Boolean).join(' ')], ['장소', t('place')], ['대상', target], ['준비물', t('bring')], [due && !t('apply') ? '신청 마감' : '신청 방법', [t('apply'), due && (t('apply') ? `(${due})` : due)].filter(Boolean).join(' ')], ['문의', t('ask')]].filter(([, v]) => v);
  const last = {
    info: forParents ? '학부모님의 많은 관심과 참여를 부탁드립니다.' : '학생들이 안전하고 뜻깊은 시간을 보낼 수 있도록 가정에서도 많은 관심과 격려를 부탁드립니다.',
    apply: `${due ? '기한 안에 신청해 주시기 바라며, ' : ''}많은 관심과 참여를 부탁드립니다.`,
    meet: forParents || !target ? '바쁘시더라도 참석하시어 자녀 교육에 도움이 되는 시간을 보내시기 바랍니다.' : '뜻깊은 시간이 될 수 있도록 가정에서도 많은 관심과 격려를 부탁드립니다.',
  }[state.kind];

  return {
    title: `${quoted} ${{ info: '안내', apply: '참가 신청 안내', meet: '참석 안내' }[state.kind]}`,
    hello: `학부모님, 안녕하십니까?\n${SEASON[month]} 학부모님의 가정에 건강과 행복이 가득하시기를 바랍니다. 평소 본교 교육활동에 보내 주시는 관심과 성원에 깊이 감사드립니다.`,
    body: `${[first, sentence(t('intro')), ask].filter(Boolean).join(' ')}\n\n${list.map(([k, v], i) => `${i + 1}. ${k}: ${v}`).join('\n')}`,
    close: `${last} 감사합니다.\n\n${ok(state.sent) ? day(state.sent).replace(/\(.\)$/, '') : ''}\n${FROM}`,
  };
}
const now = (k, d = draft()) => state.mine[k] ?? d[k];

function missing() { return [['name', '행사명'], ['start', '행사 날짜'], ['place', '장소'], ['target', '대상']].filter(([k]) => !t(k)); }
function wrong() {
  if (ok(state.end) && ok(state.start) && state.end < state.start) return '마지막 날이 행사 날짜보다 앞입니다.';
  if (state.from && state.to && state.to <= state.from && !(ok(state.end) && state.end > state.start)) return '끝 시각이 시작 시각보다 앞입니다.';
  if (ok(state.due) && ok(state.start) && state.due > (ok(state.end) ? state.end : state.start)) return '신청 마감일이 행사 날짜보다 뒤입니다.';
  if (ok(state.due) && ok(state.sent) && state.due < state.sent) return '신청 마감일이 보내는 날짜보다 앞입니다.';
  if (ok(state.start) && ok(state.sent) && state.start < state.sent) return '행사 날짜가 보내는 날짜보다 앞입니다. 맞는지 확인해 주세요.';
  return '';
}

// ---------- 화면 ----------
const boxes = {}, resets = {};
for (const [k, label] of Object.entries(PARTS)) {
  boxes[k] = el('textarea', { rows: { title: 1, hello: 4, body: 10, close: 6 }[k], oninput: () => { state.mine[k] = boxes[k].value; keep(); refresh(); } });
  resets[k] = el('button', { type: 'button', class: 'btn small', hidden: true, onclick: () => { delete state.mine[k]; keep(); refresh(); } }, '고치기 전으로');
  $('#parts').append(el('label', { class: 'field' }, el('span', {}, label), boxes[k]), resets[k]);
}
for (const [k, label] of Object.entries(KINDS)) $('#kinds').append(el('button', { type: 'button', class: 'btn', 'data-kind': k, onclick: () => { state.kind = k; keep(); refresh(); } }, label));

function refresh() {
  const d = draft(), m = missing().map(([, l]) => l), w = wrong();
  for (const k of Object.keys(PARTS)) { const v = now(k, d); if (boxes[k].value !== v) boxes[k].value = v; resets[k].hidden = !(k in state.mine); }
  for (const b of document.querySelectorAll('[data-kind]')) b.setAttribute('aria-pressed', b.dataset.kind === state.kind);
  $('#warn').textContent = m.length ? `아직 비어 있는 칸: ${m.join(', ')}` : w;
  $('#warn').className = `note${w && !m.length ? ' bad' : ''}`;
  $('#copied').textContent = '';
}
const fill = () => { for (const i of document.querySelectorAll('[data-f]')) i.value = state[i.dataset.f]; refresh(); };
for (const i of document.querySelectorAll('[data-f]')) i.addEventListener('input', () => { state[i.dataset.f] = i.value; keep(); refresh(); });

let timer;
function tell(text, kind) { clearTimeout(timer); $('#copied').textContent = text; $('#copied').className = `note ${kind}`; }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 아래 방법으로 다시 해 봅니다 */ }
  const a = el('textarea', { class: 'copy-box', value: text });
  document.body.append(a); a.select();
  let done = false; try { done = document.execCommand('copy'); } catch { /* 복사 못 함 */ } a.remove();
  return done;
}
$('#copy').onclick = async () => {
  const m = missing();
  if (m.length && !('body' in state.mine)) { tell(`${m.map(([, l]) => l).join(', ')} 칸을 채운 뒤 복사해 주세요.`, 'bad'); $(`#${m[0][0]}`).focus(); return; }
  if (await copy(Object.keys(PARTS).map((k) => now(k).trim()).join('\n\n'))) { tell('복사됐어요! 한글 문서에 붙여넣으세요.', 'ok'); timer = setTimeout(() => { $('#copied').textContent = ''; }, 8000); }
  else tell('저절로 복사하지 못했습니다. 칸의 글을 직접 골라 복사해 주세요.', 'bad');
};
$('#fresh').onclick = () => {
  const old = state; state = blank(); keep(); fill(); scrollTo(0, 0);
  toast('칸을 모두 비웠습니다.');
  $('.toast').append(' ', el('button', { type: 'button', class: 'btn small', onclick: () => { state = old; keep(); fill(); $('.toast')?.remove(); } }, '되돌리기'));
};
fill();
