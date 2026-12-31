// 본교 가정통신문 양식의 한글 파일(.hwpx)을 만듭니다. 글자와 문단 모양 번호는 letter-frame.js의 예시 문서 것입니다.
import { crc32, pack, writeZip } from './excel.js?v=20270101a';

let frame = { title: '', consent: '' }; // 양식 틀은 215KB라 파일을 만들 때만 불러옵니다. 한 쪽을 넘는지 세는 데는 필요 없습니다

const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>';
const esc = (t) => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/\s*\n\s*/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fill = (xml, key, v) => xml.replace(`{{${key}}}`, () => esc(v));
const run = (t, c) => (t ? `<hp:run charPrIDRef="${c}"><hp:t>${esc(t)}</hp:t></hp:run>` : `<hp:run charPrIDRef="${c}"/>`);
const p = (runs, para) => `<hp:p id="0" paraPrIDRef="${para}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">${runs}</hp:p>`;
const TEXT = 39, BLUE = 52, ITEM = 53; // 본문, 파란색 밑줄, 파란색 항목
const ROOM = 66800; // 큰 칸의 높이(약 236mm)

// 글이 차지하는 줄 수(넉넉하게 셉니다)
const lineCount = (t, size, width) => Math.max(1, Math.ceil([...t].reduce((n, c) => n + (/[\u1100-\uffff]/.test(c) ? 1 : 0.55), 0) * size / width));

// 시간표: 같은 날짜가 이어지면 한 칸으로 합칩니다
function planTable(rows) {
  const W = [9712, 10278, 27630], H = 1948;
  const tall = rows.map((r) => H + 1760 * (lineCount(r.text, 1100, 26000) - 1)), all = H + tall.reduce((a, b) => a + b, 0);
  const cell = (t, r, c, { span = 1, high = H, bf = 3, para = 29 } = {}) => `<hp:tc name="" header="${r ? 0 : 1}" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="${bf}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${p(run(t, 40), para)}</hp:subList><hp:cellAddr colAddr="${c}" rowAddr="${r}"/><hp:cellSpan colSpan="1" rowSpan="${span}"/><hp:cellSz width="${W[c]}" height="${high}"/><hp:cellMargin left="510" right="510" top="141" bottom="141"/></hp:tc>`;
  const body = rows.map((r, i) => {
    let first = '';
    if (!i || rows[i - 1].date !== r.date) {
      let n = 1; while (rows[i + n]?.date === r.date) n++;
      first = cell(r.date, i + 1, 0, { span: n, high: tall.slice(i, i + n).reduce((a, b) => a + b, 0) });
    }
    return `<hp:tr>${first}${cell(r.time, i + 1, 1, { high: tall[i] })}${cell(r.text, i + 1, 2, { high: tall[i], para: 30 })}</hp:tr>`;
  });
  const xml = p(`<hp:run charPrIDRef="${ITEM}"><hp:tbl id="1539610825" zOrder="5" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rows.length + 1}" colCnt="3" cellSpacing="0" borderFillIDRef="3" noAdjust="0"><hp:sz width="47620" widthRelTo="ABSOLUTE" height="${all}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="141" right="141" top="141" bottom="141"/><hp:inMargin left="510" right="510" top="141" bottom="141"/><hp:tr>${['일자', '시간', '내용'].map((t, c) => cell(t, 0, c, { bf: 23 })).join('')}</hp:tr>${body.join('')}</hp:tbl><hp:t/></hp:run>`, 35);
  return { xml, high: all + 882 };
}

// 큰 칸에 들어갈 문단들. 한 쪽을 넘으면 빈 줄을 줄이고(1), 그래도 넘으면 빼서(2) 맞춰 봅니다
const build = (letter) => [0, 1, 2].reduce((made, tight) => (made && !made.long ? made : compose(letter, tight)), null);
function compose({ title, hello, body, close, marks = [], plan, note, consent }, tight) {
  const out = [], add = (xml, high) => out.push({ xml, high });
  const blank = () => { if (tight > 1) return; if (tight) add(p(run('', 27), 35), 1052); else add(p(run('', ITEM), 35), 1800); };
  const text = (t) => {
    let runs = '', rest = `  ${t}`;
    while (rest) {
      const hit = marks.map((m) => [m && rest.indexOf(m), m]).filter(([i, m]) => m && i >= 0).sort((a, b) => a[0] - b[0])[0];
      if (!hit) { runs += run(rest, TEXT); break; }
      runs += (hit[0] ? run(rest.slice(0, hit[0]), TEXT) : '') + run(hit[1], BLUE);
      rest = rest.slice(hit[0] + hit[1].length);
    }
    add(p(runs, 35), 1800 * lineCount(t, 1150, 47000));
  };
  const lines = (t) => t.trim().split('\n').map((l) => l.trim());
  let table = plan?.length ? () => {
    table = null; const made = planTable(plan); add(made.xml, made.high);
    if (note) add(p(run(`   *${note}`, 55), 36), 1650 * lineCount(note, 1100, 47000));
    if (!tight) blank();
  } : null;

  const more = 3400 * (lineCount(title, 1560, 35000) - 1); // 제목이 두 줄이면 상자도 그만큼 높입니다
  add(fill(frame.title, 'TITLE', title).replaceAll('height="4159"', `height="${4159 + more}"`), 5041 + more);
  add(p(run('', 27), 34), 1052);
  for (const l of lines(hello)) if (l) text(l);
  for (const l of lines(body)) {
    if (!l) blank();
    else if (!l.startsWith('■')) text(l);
    else { add(p(run(` ${l}`, ITEM), 35), 1800 * lineCount(l, 1150, 47000)); if (table && /^■\s*시정/.test(l)) table(); }
  }
  if (table) { add(p(run(' ■ 시정', ITEM), 35), 1800); table(); }

  // 맺음말: 글은 동의서 앞, 날짜와 학교장은 맨 아래
  const last = lines(close), isDate = (l) => /^\d{4}(\.|년)\s*\d{1,2}(\.|월)\s*\d{1,2}(\.|일)?$/.test(l), isHead = (l) => /^[가-힣\s]+교\s*장$/.test(l) && l.length < 30;
  const words = last.filter((l) => l && !isDate(l) && !isHead(l));
  if (words.length) { blank(); words.forEach(text); }
  if (consent) add(fill(tight ? frame.consent.replace(/^<hp:p .*?<\/hp:p>/s, '') : frame.consent, 'CONSENT', consent), (tight ? 10667 : 12167) + 1920 * (lineCount(consent, 1200, 29300) - 1));
  const sign = [];
  for (const l of last.filter((x) => isDate(x) || isHead(x))) {
    if (isDate(l)) sign.push({ xml: p(run(l, 38), 39), high: 2252 });
    else sign.push(...(tight ? [] : [{ xml: p(run('', 56), 40), high: 1200 }]), { xml: p(run([...l.replace(/\s/g, '')].join(' '), 37), 40), high: 3300 });
  }
  // 남는 높이는 날짜 앞의 빈 줄로 채워, 학교장 이름이 예시처럼 아래쪽에 옵니다
  const used = [...out, ...sign].reduce((n, x) => n + x.high, 0), long = used + (tight ? 0 : 1500) > ROOM, empty = long ? 0 : Math.max(tight ? 0 : 1, Math.floor((ROOM - used - (tight ? 300 : 3600)) / 1500));
  for (let i = 0; i < empty; i++) add(p(run('', 35), 39), 1500);
  out.push(...sign);
  return { xml: out.map((x) => x.xml).join(''), long };
}
export const isLong = (letter) => build(letter).long;

export async function makeLetter(letter) {
  frame = await import('./letter-frame.js?v=20270101a');
  const { xml, long } = build(letter);
  let head = fill(fill(frame.head, 'YEAR', letter.year), 'NO', letter.no);
  // 한 쪽을 넘으면 큰 칸이 다음 쪽으로 이어지게 합니다(글자처럼 두면 넘친 글이 잘립니다)
  if (long) head = head.replace('<hp:pos treatAsChar="1"', '<hp:pos treatAsChar="0"').replace('horzRelTo="PARA"', 'horzRelTo="COLUMN"').replace(/(.*)vertAlign="CENTER"/s, '$1vertAlign="TOP"');
  const now = new Date().toISOString().replace(/\.\d+/, ''), parts = new Map(), kind = new TextEncoder().encode('application/hwp+zip');
  const image = Uint8Array.from(atob(frame.logo), (c) => c.charCodeAt(0));
  parts.set('mimetype', { how: 0, crc: crc32(kind), full: kind.length, data: kind }); // 첫 파일은 압축하지 않습니다
  parts.set('BinData/image1.png', { how: 0, crc: crc32(image), full: image.length, data: image });
  for (const [name, text] of [
    ['version.xml', frame.version], ['Contents/header.xml', frame.header], ['Contents/section0.xml', head + xml + frame.tail], ['Preview/PrvText.txt', letter.title], ['settings.xml', frame.settings],
    ['META-INF/container.xml', `${X}<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/><ocf:rootfile full-path="Preview/PrvText.txt" media-type="text/plain"/></ocf:rootfiles></ocf:container>`],
    ['META-INF/manifest.xml', `${X}<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>`],
    ['Contents/content.hpf', `${X}<opf:package xmlns:opf="http://www.idpf.org/2007/opf/" version="" unique-identifier="" id=""><opf:metadata><opf:title>${esc(letter.title)}</opf:title><opf:language>ko</opf:language><opf:meta name="CreatedDate" content="text">${now}</opf:meta><opf:meta name="ModifiedDate" content="text">${now}</opf:meta></opf:metadata><opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="image1" href="BinData/image1.png" media-type="image/png" isEmbeded="1"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/><opf:item id="settings" href="settings.xml" media-type="application/xml"/></opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>`],
  ]) parts.set(name, await pack(text));
  return new Blob([writeZip(parts)], { type: 'application/hwp+zip' });
}
