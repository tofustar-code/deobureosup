// 날짜 셈, 공휴일, 이벤트 배경의 날. 설날과 추석도 해마다 저절로 셈하므로 해가 바뀌어도 고칠 것이 없습니다.
export const DAYS = '일월화수목금토';
export const nowDay = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); // 한국 날짜
export const addDay = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
export const weekDay = (d) => new Date(d).getUTCDay();
export const sayDay = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일(${DAYS[weekDay(d)]})`;
const two = (n) => String(n).padStart(2, '0');

// 음력 날짜를 양력으로 바꿉니다. 브라우저에 들어 있는 한국 음력(dangi)을 씁니다.
const moon = new Map();
function lunar(y) {
  if (moon.has(y)) return moon.get(y);
  const out = {};
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-dangi', { timeZone: 'UTC', month: 'numeric', day: 'numeric' });
    if (f.resolvedOptions().calendar === 'dangi') for (const [name, m, d, from, to] of [['seol', '1', '1', '01-19', '02-22'], ['buddha', '4', '8', '04-26', '06-01'], ['chuseok', '8', '15', '09-05', '10-10']]) {
      for (let day = `${y}-${from}`; day <= `${y}-${to}`; day = addDay(day, 1)) {
        const p = Object.fromEntries(f.formatToParts(new Date(day)).map((x) => [x.type, x.value]));
        if (p.month === m && p.day === d) { out[name] = day; break; }
      }
    }
  } catch { /* 음력을 모르는 오래된 브라우저에서는 설날과 추석을 건너뜁니다 */ }
  moon.set(y, out);
  return out;
}
// 그해의 공휴일 { 날짜: 이름 }. 대체공휴일은 2027년 월력요항의 규칙을 따릅니다. 임시공휴일과 선거일은 들어 있지 않습니다.
const kept = new Map();
export function holidays(y) {
  if (kept.has(y)) return kept.get(y);
  const out = {}, moved = [], l = lunar(y), put = (d, name) => { if (out[d]) moved.push(d); else out[d] = name; };
  const next = (d) => { do d = addDay(d, 1); while (out[d] || weekDay(d) % 6 === 0); return d; };
  const block = (d, name) => { if (d) for (const i of [-1, 0, 1]) out[addDay(d, i)] = i ? `${name} 연휴` : name; };
  block(l.seol, '설날'); block(l.chuseok, '추석');
  put(`${y}-01-01`, '새해 첫날'); put(`${y}-06-06`, '현충일');
  const swap = [['03-01', '삼일절'], ...(y > 2026 ? [['05-01', '노동절']] : []), ['05-05', '어린이날'], ...(y > 2025 ? [['07-17', '제헌절']] : []), ['08-15', '광복절'], ['10-03', '개천절'], ['10-09', '한글날'], ['12-25', '성탄절']].map(([d, n]) => [`${y}-${d}`, n]);
  if (l.buddha) swap.push([l.buddha, '부처님 오신 날']);
  for (const [d, n] of swap) put(d, n);
  for (const d of [l.seol, l.chuseok]) if (d && [-1, 0, 1].some((i) => weekDay(addDay(d, i)) === 0)) out[next(addDay(d, 1))] = '대체공휴일';
  for (const d of [...moved.filter((x) => x !== `${y}-01-01` && x !== `${y}-06-06`), ...swap.filter(([x]) => !moved.includes(x) && weekDay(x) % 6 === 0).map(([x]) => x)].sort()) out[next(d)] = '대체공휴일';
  kept.set(y, out);
  return out;
}
export const holidayOf = (d) => holidays(+d.slice(0, 4))[d] || '';

// ---------- 이벤트 배경 ----------
// [이름표, 이름, 첫날, 마지막 날, 첫 화면에 나올 글]. 날이 없는 것은 관리자가 고를 때만 나옵니다. 그림은 event-art.js에 있습니다.
const day = (m, d) => (y) => `${y}-${two(m)}-${two(d)}`, from = (key, n) => (y) => lunar(y)[key] && addDay(lunar(y)[key], n);
export const EVENTS = [
  ['newyear', '새해 첫날', day(1, 1), day(1, 5), '새해 복 많이 받으세요.'],
  ['seol', '설날', from('seol', -3), from('seol', 2), '넉넉하고 따뜻한 설날 보내세요.'],
  ['samil', '삼일절', day(3, 1), day(3, 1), '삼일절, 그날의 뜻을 기억합니다.'],
  ['newterm', '새 학년 시작', day(3, 2), day(3, 8), '새 학년의 첫걸음을 응원합니다.'],
  ['tree', '식목일', day(4, 5), day(4, 5), '오늘은 식목일입니다. 숲이 한 뼘 더 자랍니다.'],
  ['children', '어린이날', day(5, 4), day(5, 5), '모든 어린이가 행복한 날입니다.'],
  ['parents', '어버이날', day(5, 7), day(5, 8), '고마운 마음을 전하는 어버이날입니다.'],
  ['teacher', '스승의 날', day(5, 12), day(5, 15), '선생님, 고맙습니다.'],
  ['buddha', '부처님 오신 날', from('buddha', 0), from('buddha', 0), '부처님 오신 날, 평안한 하루 보내세요.'],
  ['memorial', '현충일', day(6, 6), day(6, 6), '현충일, 나라를 위한 희생을 기억합니다.'],
  ['law', '제헌절', day(7, 17), day(7, 17), '오늘은 제헌절입니다.'],
  ['liberation', '광복절', day(8, 15), day(8, 15), '광복의 기쁨을 함께 기억합니다.'],
  ['chuseok', '추석', from('chuseok', -3), from('chuseok', 2), '보름달처럼 넉넉한 추석 보내세요.'],
  ['foundation', '개천절', day(10, 3), day(10, 3), '오늘은 개천절입니다.'],
  ['hangul', '한글날', day(10, 8), day(10, 9), '한글날, 우리말을 아끼는 하루 보내세요.'],
  ['christmas', '크리스마스', day(12, 18), day(12, 25), '따뜻한 성탄절 보내세요.'],
  ['yearend', '한 해 마무리', day(12, 26), day(12, 31), '한 해 동안 애쓰셨습니다.'],
  ['graduation', '졸업·마침보람', null, null, '졸업을 축하합니다.'],
  ['festival', '체육대회·축제', null, null, '오늘은 모두가 주인공입니다.'],
].map(([key, name, first, last, text]) => ({ key, name, first, last, text }));
export const eventSpan = (e, y) => (e.first && e.first(y) ? [e.first(y), e.last(y)] : null);
// 지금 나올 이벤트. 관리자가 고른 것이 먼저이고, 끝나는 날이 지나면 저절로 자동으로 돌아갑니다. 추석과 개천절처럼 겹치면 여러 날 이어지는 쪽이 나옵니다.
export function eventOf(site, d = nowDay()) {
  const say = (e) => e && { ...e, text: site?.eventText || e.text }, pick = site?.event || '';
  if (pick === 'none') return null;
  if (pick && (!site.eventEnd || d <= site.eventEnd)) return say(EVENTS.find((e) => e.key === pick)) || null;
  const off = (site?.eventOff || '').split(','), now = EVENTS.filter((e) => { const s = eventSpan(e, +d.slice(0, 4)); return s && !off.includes(e.key) && s[0] <= d && d <= s[1]; });
  const long = (e) => { const [a, b] = eventSpan(e, +d.slice(0, 4)); return Date.parse(b) - Date.parse(a); };
  const auto = now.sort((a, b) => long(b) - long(a))[0];
  return auto ? { ...auto } : null; // 직접 적은 글은 직접 고른 이벤트에만 씁니다
}
