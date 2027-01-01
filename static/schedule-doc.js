// 월간·주간·연간 일정을 PDF와 한글 문서로 만듭니다. 모두 브라우저 안에서 만들고 밖으로 보내지 않습니다.
// 받는 값(schedule.js의 paper): { title, school, sub, weeks: [[날 7개]] } 또는 { title, school, sub, groups: [{ name, days }] }
// 날: { d, n(0이면 다른 달), dow, tone, rest(공휴일 이름), events: [{ part, text, color }] }
import { border, char, esc, packHwpx, para, shapes } from './hwpx.js?v=20270101j';
import * as frame from './hwpx-frame.js?v=20270101j';

const INK = '#252b28', GREEN = '#294b45', RED = '#b3402f', BLUE = '#2f6291', EDGE = '#c3cec9', MUTED = '#5c6562', SOFT = '#edf3f0';
const shade = (t) => (t === 'red' ? RED : t === 'blue' ? BLUE : INK);
const FONT = getComputedStyle(document.body).fontFamily;
const c = document.createElement('canvas').getContext('2d');
const face = (size, bold) => `${bold ? 700 : 400} ${size}px ${FONT}`;
function deep(color) { // 부서 색의 진한 쪽을 style.css에서 가져옵니다
  if (!color) return GREEN;
  const n = document.body.appendChild(Object.assign(document.createElement('i'), { hidden: true })); n.dataset.color = color;
  const v = getComputedStyle(n).getPropertyValue('--deep').trim(); n.remove();
  return /^#[0-9a-f]{6}$/i.test(v) ? v : GREEN;
}
async function picture(src) { const i = new Image(); i.src = src; await i.decode(); return i; }

// 글을 너비에 맞춰 줄로 나눕니다. 줄 = [{ t, bold, color, x }]
function wrap(list, width, size) {
  const lines = [[]]; let x = 0;
  for (const { t, bold, color } of list) {
    c.font = face(size, bold);
    for (const word of t.split(/(?<=[ ,/])|(?=\()/)) { // 띄어 쓴 곳, 쉼표와 빗금 뒤, 괄호 앞에서 줄을 바꿉니다
      let rest = word;
      while (rest) {
        const w = c.measureText(rest.trimEnd()).width;
        if (x + w <= width) { lines.at(-1).push({ t: rest, bold, color, x }); x += c.measureText(rest).width; break; }
        const alone = lines.at(-1).length === 1 && lines.at(-1)[0].bold; // 부서 이름만 한 줄에 남지 않게 합니다
        if (x > 0 && !(alone && width - x > size * 2)) { lines.push([]); x = 0; continue; }
        let n = 1; while (n < rest.length && x + c.measureText(rest.slice(0, n + 1)).width <= width) n++;
        lines.at(-1).push({ t: rest.slice(0, n), bold, color, x }); rest = rest.slice(n); if (rest) { lines.push([]); x = 0; }
      }
    }
  }
  return lines;
}
const words = (e) => [...(e.part ? [{ t: `${e.part} `, bold: true, color: deep(e.color) }] : []), { t: e.text, color: INK }];

// 달력의 글자 크기와 줄 높이를 정합니다. 한 쪽에 들어가지 않으면 두 쪽으로 나눕니다
const lead = 1.34, MIN = 6.4;
function fit(weeks, cell, room, spare = 1, max = 10.5) {
  const all = part(weeks, cell, room, spare, max), least = Math.min(...all.map((a) => a.size)); // 두 쪽이면 글자 크기를 같게 합니다
  return all.map((a) => (a.size > least ? part(a.weeks, cell, room, spare, least)[0] : a));
}
function part(weeks, cell, room, spare, max) {
  const need = (week, s) => Math.max(...week.map((d) => s * 1.9 + d.events.reduce((a, e) => a + wrap(words(e), cell / spare, s).length * s * lead + s * .28, 0))) + 6;
  for (let s = max; s >= MIN; s -= .3) {
    const h = weeks.map((w) => Math.max(44, need(w, s))), sum = h.reduce((a, b) => a + b, 0);
    if (sum <= room) return [{ weeks, size: s, heights: h.map((x) => x + (room - sum) / h.length) }];
  }
  if (weeks.length === 1) { const s = MIN * Math.min(1, room / need(weeks[0], MIN)); return [{ weeks, size: s, heights: [room] }]; }
  const half = Math.ceil(weeks.length / 2);
  return [...part(weeks.slice(0, half), cell, room, spare, max), ...part(weeks.slice(half), cell, room, spare, max)];
}

// ---------- PDF ----------
const SCALE = 2.9; // 1포인트를 몇 점으로 그릴지. 209dpi 정도입니다
function sheet(w, h) { const g = Object.assign(document.createElement('canvas'), { width: Math.round(w * SCALE), height: Math.round(h * SCALE) }).getContext('2d'); g.scale(SCALE, SCALE); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); return g; }
const put = (g, t, x, y, size, { bold, color = INK, align = 'left' } = {}) => { g.font = face(size, bold); g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y); };
function write(g, lines, x, y, size) { for (const l of lines) { for (const r of l) put(g, r.t, x + r.x, y, size, r); y += size * lead; } return y; }
function shape(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function head(g, p, logo, W, M) { // 사이트의 숲을 옮긴 머리띠
  const css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim(), H = 74, top = 22, w = W - M * 2;
  g.save(); shape(g, M, top, w, H, [22, 7, 22, 7]); g.clip();
  const sky = g.createLinearGradient(0, top, 0, top + H); sky.addColorStop(0, v('--sky')); sky.addColorStop(1, v('--low')); g.fillStyle = sky; g.fillRect(M, top, w, H);
  g.fillStyle = v('--sun'); g.beginPath(); g.arc(M + w - 62, top + 24, 13, 0, 7); g.fill();
  const hill = (color, a, b) => { g.fillStyle = color; g.beginPath(); g.moveTo(M, top + H); g.lineTo(M, top + a); g.bezierCurveTo(M + w * .3, top + a - 16, M + w * .6, top + b + 12, M + w, top + b); g.lineTo(M + w, top + H); g.fill(); };
  hill(v('--h1'), 62, 40); hill(v('--h2'), 70, 52);
  for (let i = 0; i < (W > 700 ? 17 : 11); i++) { // 나무는 오른쪽에만
    const x = M + w - 12 - i * 15.5, tall = 20 + ((i * 37) % 17) - i * .5, y = top + H - 3;
    g.fillStyle = v(['--a', '--b', '--c'][i % 3]); g.beginPath();
    if (i % 4 === 2) g.ellipse(x, y - tall * .6, tall * .27, tall * .38, 0, 0, 7); else for (const [k, a] of [[.24, .6], [.19, .8], [.13, 1]]) { g.moveTo(x, y - tall * a); g.lineTo(x + tall * k, y - tall * (a - .42)); g.lineTo(x - tall * k, y - tall * (a - .42)); g.closePath(); }
    g.fill(); g.fillRect(x - .8, y - tall * .25, 1.6, tall * .25);
  }
  g.fillStyle = v('--soil'); g.fillRect(M, top + H - 4, w, 4); g.restore();
  g.drawImage(logo, M + 18, top + 17, 97 * .88, 42 * .88);
  let size = 22; c.font = face(size, true); size = Math.min(size, size * (w - 122 - (W > 700 ? 290 : 90)) / c.measureText(p.title).width); // 긴 제목은 해와 나무를 피해 줄입니다
  put(g, p.title, M + 122, top + 40, size, { bold: true, color: GREEN });
  put(g, p.sub, M + 123, top + 56, 9, { color: '#4f605b' });
  return top + H + 10;
}
const foot = (g, p, W, H, M, n, all) => { put(g, p.school, M, H - 16, 8, { color: MUTED }); put(g, all > 1 ? `${n} / ${all}` : '', W - M, H - 16, 8, { color: MUTED, align: 'right' }); };

function monthPages(p, logo) {
  const W = 842, H = 595, M = 26, cell = (W - M * 2) / 7, room = H - 28 - 106 - 21, all = fit(p.weeks, cell - 11, room);
  return all.map(({ weeks, size, heights }, n) => {
    const g = sheet(W, H); let y = head(g, p, logo, W, M);
    const tall = 21 + heights.reduce((a, b) => a + b, 0);
    g.save(); shape(g, M, y, W - M * 2, tall, [14, 5, 14, 5]); g.clip();
    g.fillStyle = GREEN; g.fillRect(M, y, W, 21);
    [...'일월화수목금토'].forEach((d, i) => put(g, d, M + cell * (i + .5), y + 14.5, 10.5, { bold: true, align: 'center', color: i ? (i === 6 ? '#c6dcf3' : '#fff') : '#ffc9bd' }));
    let at = y + 21;
    weeks.forEach((w, r) => {
      w.forEach((d, i) => {
        const x = M + cell * i;
        if (!d.n) { g.fillStyle = '#f6f7f4'; g.fillRect(x, at, cell, heights[r]); } else if (d.tone === 'red') { g.fillStyle = '#fdf6f3'; g.fillRect(x, at, cell, heights[r]); }
        if (!d.n) return;
        put(g, String(d.n), x + 5.5, at + size * 1.4 + 2, size * 1.2, { bold: true, color: shade(d.tone) });
        if (d.rest) put(g, d.rest, x + cell - 5, at + size * 1.4 + 1.5, size * .88, { color: RED, align: 'right' });
        let ty = at + size * 2.95 + 2;
        for (const e of d.events) ty = write(g, wrap(words(e), cell - 11, size), x + 5.5, ty, size) + size * .28;
      });
      at += heights[r];
      if (r < weeks.length - 1) { g.fillStyle = EDGE; g.fillRect(M, at - .3, W - M * 2, .6); }
    });
    g.fillStyle = EDGE; for (let i = 1; i < 7; i++) g.fillRect(M + cell * i - .3, y + 21, .6, tall);
    g.restore(); g.strokeStyle = EDGE; g.lineWidth = .8; shape(g, M, y, W - M * 2, tall, [14, 5, 14, 5]); g.stroke();
    foot(g, p, W, H, M, n + 1, all.length);
    return g;
  });
}
function listPages(p, logo) {
  const W = 595, H = 842, M = 30, year = !!p.groups[0]?.name, cols = year ? 2 : 1, gap = 16, cw = (W - M * 2 - gap * (cols - 1)) / cols, size = year ? 8.6 : 11.5, label = year ? 40 : 92, end = H - 34, pages = [];
  let g, y, col, top, now = '';
  const turn = () => { if (g && col < cols - 1) col++; else { g = sheet(W, H); pages.push(g); top = head(g, p, logo, W, M) + 2; col = 0; } y = top; };
  const X = () => M + col * (cw + gap);
  const name = (t) => { g.fillStyle = SOFT; shape(g, X(), y, cw, 21, [9, 3, 9, 3]); g.fill(); put(g, t, X() + 9, y + 14.6, 11, { bold: true, color: GREEN }); y += 27; };
  turn();
  for (const group of p.groups) {
    now = group.name;
    if (now) { if (y > end - 60) turn(); else if (y > top) y += 7; name(now); }
    for (const d of group.days) {
      const list = [...(d.rest ? [[{ t: d.rest, color: RED }]] : []), ...d.events.map(words)];
      if (!list.length) list.push([{ t: '등록된 일정이 없습니다.', color: MUTED }]);
      let first = true;
      for (const w of list) {
        const lines = wrap(w, cw - label - 8, size);
        if (y + lines.length * size * lead + 5 > end) { turn(); if (now) name(`${now} (이어서)`); first = true; }
        if (first) { if (!year) y += 5; put(g, year ? `${d.n}(${d.dow})` : `${+d.d.slice(5, 7)}월 ${d.n}일(${d.dow})`, X() + (year ? 6 : 8), y + size, size, { bold: true, color: shade(d.tone) }); first = false; }
        y = write(g, lines, X() + label, y + size, size) - size + (year ? 1.2 : 4);
      }
      y += year ? 1.5 : 8; g.fillStyle = EDGE; g.fillRect(X(), y - .2, cw, .4); y += year ? 2.6 : 4;
    }
  }
  pages.forEach((q, i) => foot(q, p, W, H, M, i + 1, pages.length));
  return pages;
}
export async function makePdf(p) {
  await document.fonts?.ready;
  const logo = await picture('static/logo.webp'), pages = p.weeks ? monthPages(p, logo) : listPages(p, logo), enc = new TextEncoder(), out = [], at = []; let size = 0;
  const add = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; out.push(b); size += b.length; };
  const obj = (body, data) => { at.push(size); add(`${at.length} 0 obj\n${body}\n`); if (data) { add('stream\n'); add(data); add('\nendstream\n'); } add('endobj\n'); };
  const hex = `<FEFF${[...Array(p.title.length)].map((_, i) => p.title.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`;
  add('%PDF-1.4\n%'); add(new Uint8Array([226, 227, 207, 211, 10]));
  obj('<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> /Lang (ko-KR) >>');
  obj(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`);
  obj(`<< /Title ${hex} >>`);
  for (const [i, g] of pages.entries()) {
    const k = g.canvas, n = 4 + i * 3, W = k.width > k.height ? 842 : 595, H = W === 842 ? 595 : 842, jpg = new Uint8Array(await (await new Promise((ok, no) => k.toBlob((b) => (b ? ok(b) : no(new Error('그림을 만들지 못했습니다.'))), 'image/jpeg', .93))).arrayBuffer()), draw = `q ${W} 0 0 ${H} 0 0 cm /Im Do Q`;
    obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    obj(`<< /Length ${draw.length} >>`, draw);
    obj(`<< /Type /XObject /Subtype /Image /Width ${k.width} /Height ${k.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
  }
  const from = size;
  add(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${at.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${from}\n%%EOF\n`);
  return new Blob(out, { type: 'application/pdf' });
}

// ---------- 한글 ----------
export async function makeDoc(p) {
  await document.fonts?.ready;
  const wide = !!p.weeks, W = wide ? 84186 : 59528, H = wide ? 59528 : 84186, M = wide ? 2834 : 4252, width = W - M * 2, { add, head: done } = shapes();
  // 글자, 문단, 테두리는 쓰는 것만 한 번씩 더합니다
  const keep = (tag, item, make) => { const seen = new Map(); return (...a) => { const k = JSON.stringify(a); if (!seen.has(k)) seen.set(k, add(tag, item, [make(...a)])[0]); return seen.get(k); }; };
  const C = keep('charProperties', 'charPr', (size, color = INK, bold = false) => char(Math.round(size * 10) * 10, color, bold));
  const P = keep('paraProperties', 'paraPr', (o) => para({ line: 130, ...o }));
  const B = keep('borderFills', 'borderFill', (fill, line) => (line === 'none' ? (id) => border(fill)(id).replace(/type="SOLID" width="0.12 mm"/g, 'type="NONE" width="0.12 mm"') : border(fill, line)));
  const run = (t, ...a) => `<hp:run charPrIDRef="${C(...a)}"><hp:t>${esc(t)}</hp:t></hp:run>`;
  const par = (runs, o = {}, page = 0) => `<hp:p id="0" paraPrIDRef="${P(o)}" styleIDRef="0" pageBreak="${page}" columnBreak="0" merged="0">${runs}</hp:p>`;
  let ids = 0;
  const cell = ({ body, fill = '', line = EDGE, v = 'CENTER', pad = [300, 200], span = 1 }, r, col, w, h, header) => `<hp:tc name="" header="${header ? 1 : 0}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${B(fill, line)}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="${v}" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${body}</hp:subList><hp:cellAddr colAddr="${col}" rowAddr="${r}"/><hp:cellSpan colSpan="${span}" rowSpan="1"/><hp:cellSz width="${w}" height="${h}"/><hp:cellMargin left="${pad[0]}" right="${pad[0]}" top="${pad[1]}" bottom="${pad[1]}"/></hp:tc>`;
  // rows: [{ h, cells }]. 첫 줄은 쪽이 바뀌면 되풀이합니다
  const table = (rows, widths, { repeat = true, page = 0, after = 0, line = EDGE } = {}) => { const sum = rows.reduce((a, r) => a + r.h, 0); ids++;
    return par(`<hp:run charPrIDRef="${C(2)}"><hp:tbl id="${1000 + ids}" zOrder="${ids}" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="${repeat ? 1 : 0}" rowCnt="${rows.length}" colCnt="${widths.length}" cellSpacing="0" borderFillIDRef="${B('', line)}" noAdjust="0"><hp:sz width="${width}" widthRelTo="ABSOLUTE" height="${sum}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="0" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="0" bottom="${after}"/><hp:inMargin left="300" right="300" top="200" bottom="200"/>${rows.map((r, i) => { let at = 0; return `<hp:tr>${r.cells.map((x) => { const from = at, w = widths.slice(at, at += x.span || 1).reduce((a, b) => a + b, 0); return cell(x, i, from, w, r.h, repeat && !i); }).join('')}</hp:tr>`; }).join('')}</hp:tbl><hp:t/></hp:run>`, { line: 100 }, page); };
  const split = (n, total = width) => Array.from({ length: n }, (_, i) => Math.floor(total / n) + (i < total % n ? 1 : 0));

  // 로고는 한글이 읽는 PNG로 바꿔 넣습니다
  const logo = await picture('static/logo.webp'), k = Object.assign(document.createElement('canvas'), { width: logo.naturalWidth, height: logo.naturalHeight }); k.getContext('2d').drawImage(logo, 0, 0);
  const png = new Uint8Array(await (await new Promise((ok) => k.toBlob(ok, 'image/png'))).arrayBuffer());
  const pic = () => { const ow = k.width * 75, oh = k.height * 75, w = 7600, h = Math.round(w * oh / ow), zero = 'left="0" right="0" top="0" bottom="0"', mat = (t, a, d) => `<hc:${t} e1="${a}" e2="0" e3="0" e4="0" e5="${d}" e6="0"/>`; ids++;
    return `<hp:run charPrIDRef="${C(10)}"><hp:pic id="${2000 + ids}" zOrder="${ids}" numberingType="PICTURE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="${3000 + ids}" reverse="0"><hp:offset x="0" y="0"/><hp:orgSz width="${ow}" height="${oh}"/><hp:curSz width="${w}" height="${h}"/><hp:flip horizontal="0" vertical="0"/><hp:rotationInfo angle="0" centerX="${w >> 1}" centerY="${h >> 1}" rotateimage="1"/><hp:renderingInfo>${mat('transMatrix', 1, 1)}${mat('scaMatrix', (w / ow).toFixed(6), (h / oh).toFixed(6))}${mat('rotMatrix', 1, 1)}</hp:renderingInfo><hp:imgRect><hc:pt0 x="0" y="0"/><hc:pt1 x="${ow}" y="0"/><hc:pt2 x="${ow}" y="${oh}"/><hc:pt3 x="0" y="${oh}"/></hp:imgRect><hp:imgClip left="0" right="${ow}" top="0" bottom="${oh}"/><hp:inMargin ${zero}/><hp:imgDim dimwidth="${ow}" dimheight="${oh}"/><hc:img binaryItemIDRef="image1" bright="0" contrast="0" effect="REAL_PIC" alpha="0"/><hp:effects/><hp:sz width="${w}" widthRelTo="ABSOLUTE" height="${h}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin ${zero}/><hp:shapeComment>더불어숲 로고</hp:shapeComment></hp:pic><hp:t/></hp:run>`; };
  const css = getComputedStyle(document.documentElement).getPropertyValue('--sky').trim(), band = /^#[0-9a-f]{6}$/i.test(css) ? css : SOFT;
  const top = (page) => { const w = [9600, width - 9600 - 12000, 12000]; return table([{ h: 4400, cells: [{ body: par(pic(), { align: 'CENTER', line: 100 }), fill: band, line: 'none' }, { body: par(run(p.title, !wide && p.title.length > 16 ? 15 : 20, GREEN, true)), fill: band, line: 'none' }, { body: par(run(p.school, 8.5, MUTED), { align: 'RIGHT' }) + par(run(p.sub, 8.5, MUTED), { align: 'RIGHT' }), fill: band, line: 'none' }] }], w, { repeat: false, page, after: 500, line: 'none' }); };
  const say = (e, s) => (e.part ? run(`${e.part} `, s, deep(e.color), true) : '') + run(e.text, s);

  const body = [];
  if (wide) {
    const w = split(7), room = (H - 2834 - 2000) / 100 - 44 - 5 - 20 - 22; // 머리, 요일 줄, 아래 여유를 뺀 높이(포인트)
    fit(p.weeks, w[0] / 100 - 7, room, 1.1, 10).forEach(({ weeks, size, heights }, n) => {
      const s = Math.floor(size * 10) / 10;
      body.push(top(n ? 1 : 0), table([{ h: 2000, cells: [...'일월화수목금토'].map((d, i) => ({ body: par(run(d, 10.5, i ? (i === 6 ? '#C6DCF3' : '#FFFFFF') : '#FFC9BD', true), { align: 'CENTER' }), fill: GREEN, pad: [200, 100] })) },
        ...weeks.map((week, r) => ({ h: Math.floor(heights[r] * 100), cells: week.map((d) => ({ v: 'TOP', fill: d.n ? (d.tone === 'red' ? '#FDF6F3' : '') : '#F6F7F4', body: d.n ? par(run(String(d.n), s * 1.2, shade(d.tone), true) + (d.rest ? run(`  ${d.rest}`, s * .9, RED) : ''), { line: 120, next: 60 }) + d.events.map((e) => par(say(e, s), { line: 125, next: 40 })).join('') : par(run('', s)) })) }))], w));
    });
  } else {
    const year = !!p.groups[0]?.name, s = year ? 9.5 : 11.5, w = [year ? 7200 : 12500]; w.push(width - w[0]);
    body.push(top(0));
    for (const g of p.groups) {
      const rows = g.days.map((d) => ({ h: year ? 1700 : 4200, cells: [{ body: par(run(year ? `${d.n}일(${d.dow})` : `${+d.d.slice(5, 7)}월 ${d.n}일(${d.dow})`, s, shade(d.tone), true), { align: 'CENTER' }), fill: d.tone === 'red' ? '#FDF6F3' : '#F7F9F8' },
        { pad: [700, year ? 200 : 400], body: [...(d.rest ? [par(run(d.rest, s, RED))] : []), ...d.events.map((e) => par(say(e, s), { next: year ? 40 : 200 }))].join('') || par(run('등록된 일정이 없습니다.', s, MUTED)) }] }));
      if (g.name) rows.unshift({ h: 2200, cells: [{ span: 2, body: par(run(g.name, 12, GREEN, true)), fill: SOFT, pad: [700, 200] }] });
      body.push(table(rows, w, { repeat: !!g.name, after: 800 }));
    }
  }
  const [open, sec] = frame.start.split('\n@@\n'), setup = sec.replace(/landscape="\w+"/, `landscape="${wide ? 'NARROWLY' : 'WIDELY'}"`).replace(/<hp:margin [^>]*\/>/, `<hp:margin header="0" footer="0" gutter="0" left="${M}" right="${M}" top="2834" bottom="2000"/>`);
  body[0] = body[0].replace('<hp:run', () => `<hp:run charPrIDRef="${C(2)}">${setup}</hp:run><hp:run`);
  return packHwpx(p.title, done(), `${open}${body.join('')}</hs:sec>`, [{ name: 'image1.png', type: 'image/png', data: png }]);
}
