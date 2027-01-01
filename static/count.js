// 글자 수 세기. 적은 글은 어디에도 저장하지 않고 창을 닫으면 사라집니다.
import { $, dressSite, el, session } from './common.js?v=20270101j';

dressSite(session.lastHome?.site);
const enc = new TextEncoder(), num = (n) => n.toLocaleString('ko-KR');
const LIMITS = [['1500', '생활기록부 1,500바이트(한글 500자)'], ['2100', '2,100바이트(한글 700자)'], ['my', '직접 정하기'], ['0', '한도 없이 세기']];
$('#limit').append(...LIMITS.map(([v, t]) => el('option', { value: v }, t)));
const text = $('#text');
const chars = (s) => ('Segmenter' in Intl ? [...new Intl.Segmenter('ko').segment(s)].length : [...s].length);
function count() {
  const s = text.value.replace(/\r\n?/g, '\n').normalize('NFC'), bytes = enc.encode(s).length, pick = $('#limit').value, limit = pick === 'my' ? Math.max(0, Math.floor(+$('#mine').value || 0)) : +pick;
  $('#mine-box').hidden = pick !== 'my';
  $('#b').textContent = num(bytes);
  $('#c').textContent = num(chars(s.replace(/\n/g, '')));
  $('#n').textContent = num(chars(s.replace(/\s/g, '')));
  $('#l').textContent = num(s ? s.split('\n').length : 0);
  const left = limit - bytes, state = $('#state');
  $('#gauge').hidden = state.hidden = !limit;
  if (!limit) return;
  $('#gauge').max = limit; $('#gauge').value = Math.min(bytes, limit);
  state.textContent = left >= 0 ? `${num(left)}바이트 남았습니다. 한글로 약 ${num(Math.floor(left / 3))}자입니다.` : `${num(-left)}바이트 넘었습니다. 한글로 약 ${num(Math.ceil(-left / 3))}자를 줄여 주세요.`;
  state.className = `note ${left >= 0 ? 'ok' : 'bad'}`;
}
text.oninput = $('#limit').onchange = $('#mine').oninput = count;
$('#tidy').onclick = () => { text.value = text.value.replace(/\r\n?/g, '\n').replace(/[ \t\u00a0\u3000]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim(); count(); text.focus(); };
$('#one').onclick = () => { text.value = text.value.replace(/\s+/g, ' ').trim(); count(); text.focus(); };
$('#clear').onclick = () => { text.value = ''; count(); text.focus(); };
count();
