// 한글 파일(.hwpx) 만들기. '0. 공용 자료\한글 문서 만들기\한글 문서 만들기.mjs'를 브라우저용으로 줄인 것입니다.
// makeHwpx(제목, 줄들) → Blob. 줄: { h: 큰 항목 } { s: 작은 항목 } { p: 글 } { li: 목록 } { small: 작은 글씨 } { table: 줄들, widths: 비율, right: 오른쪽에 맞출 열 }
import { crc32, pack, writeZip } from './excel.js?v=20270101d';
import * as frame from './hwpx-frame.js?v=20270101d';

const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>', MAIN = '#234B43', WIDTH = 47624;
export const esc = (t) => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/\s*\n\s*/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// 글자, 문단, 테두리 모양을 틀에 더합니다
export function shapes() {
  let { header } = frame;
  return { head: () => header, add: (tag, item, made) => {
    const m = new RegExp(`<hh:${tag} itemCnt="(\\d+)">`).exec(header), n = +m[1] + (tag === 'borderFills' ? 1 : 0);
    header = header.replace(m[0], `<hh:${tag} itemCnt="${+m[1] + made.length}">`).replace(`</hh:${tag}>`, () => made.map((f, i) => f(n + i)).join('') + `</hh:${tag}>`);
    return made.map((_, i) => n + i);
  } };
}
const char0 = /<hh:charPr id="0".*?<\/hh:charPr>/s.exec(frame.header)[0], para0 = /<hh:paraPr id="0".*?<\/hh:paraPr>/s.exec(frame.header)[0];
export const char = (size, color, bold) => (id) => char0.replace('id="0"', `id="${id}"`).replace('height="1000"', `height="${size}"`).replace('textColor="#000000"', `textColor="${color}"`).replace(/<hh:fontRef[^>]*>/, (t) => t.replace(/"\d+"/g, '"0"')).replace('<hh:underline', `${bold ? '<hh:bold/>' : ''}<hh:underline`);
export const para = ({ align = 'LEFT', left = 0, indent = 0, prev = 0, next = 0, line = 160, keep = 0 }) => (id) => para0.replace('id="0"', `id="${id}"`).replace('breakNonLatinWord="KEEP_WORD"', 'breakNonLatinWord="BREAK_WORD"').replace('"JUSTIFY"', `"${align}"`).replace('keepWithNext="0"', `keepWithNext="${keep}"`)
    .replace(/<hc:intent value="0"/g, `<hc:intent value="${indent}"`).replace(/<hc:left value="0"/g, `<hc:left value="${left}"`).replace(/<hc:prev value="0"/g, `<hc:prev value="${prev}"`).replace(/<hc:next value="0"/g, `<hc:next value="${next}"`).replace(/type="PERCENT" value="160"/g, `type="PERCENT" value="${line}"`);
export const border = (fill, LINE = '#B9C4BF') => (id) => `<hh:borderFill id="${id}" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"><hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>${['left', 'right', 'top', 'bottom'].map((s) => `<hh:${s}Border type="SOLID" width="0.12 mm" color="${LINE}"/>`).join('')}<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/>${fill ? `<hc:fillBrush><hc:winBrush faceColor="${fill}" hatchColor="#999999" alpha="0"/></hc:fillBrush>` : ''}</hh:borderFill>`;
export async function makeHwpx(title, lines) {
  const { add, head } = shapes();
  const [C, CT, CH, CS, CB, CG] = add('charProperties', 'charPr', [char(1100, '#222222'), char(2000, MAIN, true), char(1500, MAIN, true), char(1200, '#222222', true), char(1100, '#222222', true), char(1000, '#5C6562')]);
  const [P, PT, PH, PS, PL, PC, PR, PM, PA] = add('paraProperties', 'paraPr', [para({ next: 500 }), para({ next: 900, line: 130 }), para({ prev: 1700, next: 500, keep: 1 }), para({ prev: 900, next: 300, keep: 1 }), para({ left: 1400, indent: -1200, next: 250 }), para({ line: 140 }), para({ line: 140, align: 'RIGHT' }), para({ line: 140, align: 'CENTER' }), para({ prev: 200, next: 700 })]);
  const [B, BH] = add('borderFills', 'borderFill', [border(''), border('#E4ECE8')]);

  const run = (text, c) => `<hp:run charPrIDRef="${c}"><hp:t>${esc(text)}</hp:t></hp:run>`;
  const p = (runs, pr) => `<hp:p id="0" paraPrIDRef="${pr}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">${runs}</hp:p>`;
  let tables = 0;
  const table = ({ table: rows, widths, right = [] }) => {
    const sum = widths.reduce((a, b) => a + b, 0), w = widths.map((x) => Math.round((WIDTH * x) / sum));
    w[w.length - 1] += WIDTH - w.reduce((a, b) => a + b, 0);
    const cell = (t, r, c) => `<hp:tc name="" header="${r ? 0 : 1}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${r ? B : BH}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${p(run(t ?? '', r ? C : CB), !r ? PM : right.includes(c) ? PR : PC)}</hp:subList><hp:cellAddr colAddr="${c}" rowAddr="${r}"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="${w[c]}" height="1900"/><hp:cellMargin left="600" right="600" top="300" bottom="300"/></hp:tc>`;
    return p(`<hp:run charPrIDRef="${C}"><hp:tbl id="${1000 + ++tables}" zOrder="${tables}" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rows.length}" colCnt="${w.length}" cellSpacing="0" borderFillIDRef="${B}" noAdjust="0"><hp:sz width="${WIDTH}" widthRelTo="ABSOLUTE" height="${1900 * rows.length}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="0" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="140" bottom="1300"/><hp:inMargin left="600" right="600" top="300" bottom="300"/>${rows.map((r, i) => `<hp:tr>${w.map((_, c) => cell(r[c], i, c)).join('')}</hp:tr>`).join('')}</hp:tbl><hp:t/></hp:run>`, PA);
  };
  const body = [p(run(title, CT), PT), ...lines.map((l) => (l.table ? table(l) : l.h ? p(run(l.h, CH), PH) : l.s ? p(run(l.s, CS), PS) : l.li ? p(run(`•  ${l.li}`, C), PL) : l.small ? p(run(l.small, CG), P) : p(run(l.p, C), P)))];
  const [open, sec] = frame.start.split('\n@@\n'), setup = sec.replace(/(<hp:margin [^>]*?)header="\d+" footer="\d+"([^>]*?)left="\d+" right="\d+" top="\d+"/, '$1header="2834" footer="2834"$2left="5952" right="5952" top="2834"');
  body[0] = body[0].replace('<hp:run', () => `<hp:run charPrIDRef="${C}">${setup}</hp:run><hp:run`);
  return packHwpx(title, head(), `${open}${body.join('')}</hs:sec>`);
}
// 만든 모양과 본문을 한글 파일로 묶습니다. images: [{ name, type, data }], 본문에서는 image1, image2…로 부릅니다
export async function packHwpx(title, header, section, images = []) {
  const now = new Date().toISOString().replace(/\.\d+/, ''), parts = new Map();
  const kind = new TextEncoder().encode('application/hwp+zip');
  parts.set('mimetype', { how: 0, crc: crc32(kind), full: kind.length, data: kind }); // 첫 파일은 압축하지 않습니다
  for (const m of images) parts.set(`BinData/${m.name}`, { how: 0, crc: crc32(m.data), full: m.data.length, data: m.data });
  for (const [name, text] of [
    ['version.xml', frame.version], ['Contents/header.xml', header], ['Contents/section0.xml', section], ['Preview/PrvText.txt', title], ['settings.xml', frame.settings.replace(/paraIDRef="\d+"/, 'paraIDRef="0"')],
    ['META-INF/container.xml', `${X}<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/><ocf:rootfile full-path="Preview/PrvText.txt" media-type="text/plain"/></ocf:rootfiles></ocf:container>`],
    ['META-INF/manifest.xml', `${X}<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>`],
    ['Contents/content.hpf', `${X}<opf:package xmlns:opf="http://www.idpf.org/2007/opf/" version="" unique-identifier="" id=""><opf:metadata><opf:title>${esc(title)}</opf:title><opf:language>ko</opf:language><opf:meta name="CreatedDate" content="text">${now}</opf:meta><opf:meta name="ModifiedDate" content="text">${now}</opf:meta></opf:metadata><opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/><opf:item id="settings" href="settings.xml" media-type="application/xml"/>${images.map((m, n) => `<opf:item id="image${n + 1}" href="BinData/${m.name}" media-type="${m.type}" isEmbeded="1"/>`).join('')}</opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>`],
  ]) parts.set(name, await pack(text));
  return new Blob([writeZip(parts)], { type: 'application/hwp+zip' });
}
