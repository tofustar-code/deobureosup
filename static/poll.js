// 의견 묻기 결과를 엑셀과 한글 파일로 만듭니다. 나눔 서랍과 관리자 화면이 함께 씁니다. 파일은 브라우저 안에서 만듭니다.
import { download, makeBook } from './excel.js?v=20261231c';

const when = (ms) => new Date(ms).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' });
export const rate = (n, all) => (all ? `${((n / all) * 100).toFixed(1)}%` : '0.0%');
const about = (p) => [['물은 사람', p.name || '-'], ['대상', `${p.target} (${p.total}명)`], ['답한 사람', `${p.count}명 (${rate(p.count, p.total)})`], ['마감', when(p.until)], ['고르는 방법', p.multi ? '여러 개 고르기. 비율은 답한 사람 가운데 그 보기를 고른 사람의 비율이라 더하면 100%가 넘을 수 있음' : '하나만 고르기. 비율은 답한 사람 기준']];
const order = (p) => p.options.map((o, i) => [o, p.result[i], i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]);
const fileName = (p) => `의견 묻기 결과 - ${p.title}`.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

export async function pollXlsx(p) {
  const sheets = [{ name: '결과', rows: [[p.title], ...(p.memo ? [['설명', p.memo]] : []), ...about(p), [], ['보기', '고른 사람 수', '비율', ...(p.who ? ['고른 사람'] : [])], ...p.options.map((o, i) => [o, p.result[i], rate(p.result[i], p.count), ...(p.who ? [p.who[i].join(', ')] : [])])], widths: [36, 40, 12, 60] }];
  if (p.notes.length) sheets.push({ name: '한마디', rows: [p.who ? ['이름', '한마디'] : ['한마디'], ...p.notes.map((n) => (p.who ? [n.name, n.text] : [n.text]))], widths: p.who ? [14, 90] : [100] });
  if (p.rest?.length) sheets.push({ name: '답하지 않은 사람', rows: [['이름'], ...p.rest.map((n) => [n])], widths: [20] });
  download(await makeBook(sheets), `${fileName(p)}.xlsx`);
}
export async function pollHwpx(p) {
  const top = order(p), best = top.filter(([, n]) => n && n === top[0][1]), lines = [];
  if (p.memo) lines.push({ p: p.memo });
  lines.push({ h: '1. 조사 개요' }, ...about(p).map(([k, v]) => ({ li: `${k}: ${v}` })), { h: '2. 결과' });
  if (p.count) lines.push({ p: `가장 많이 고른 보기는 ${best.map(([o]) => `'${o}'`).join(', ')}(${top[0][1]}명, ${rate(top[0][1], p.count)})입니다.` });
  lines.push({ table: [['보기', '고른 사람 수', '비율'], ...top.map(([o, n]) => [o, `${n}명`, rate(n, p.count)])], widths: [6, 2, 2], right: [1, 2] });
  let no = 3;
  if (p.notes.length) lines.push({ h: `${no++}. 한마디` }, ...p.notes.map((n) => ({ li: n.text + (n.name ? ` (${n.name})` : '') })));
  if (p.who) lines.push({ h: `${no++}. 고른 사람` }, { table: [['보기', '고른 사람'], ...p.options.map((o, i) => [o, p.who[i].join(', ') || '-'])], widths: [3, 7] }, ...(p.rest.length ? [{ p: `답하지 않은 사람: ${p.rest.join(', ')}` }] : []));
  const { makeHwpx } = await import('./hwpx.js?v=20261231c');
  download(await makeHwpx(p.title, lines), `${fileName(p)}.hwpx`);
}
