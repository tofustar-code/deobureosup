// 엑셀(.xlsx) 읽기와 쓰기. 모두 브라우저 안에서 하며 밖으로 보내지 않습니다.
// open(file)  → { name, sheets: [{ name, rows, cols, text(열, 줄), top(열, 줄), locked(열, 줄) }], save(고친 칸, 기록) }
// make(이름, 줄들) → 새 엑셀 파일(Blob)
// 저장할 때 원본을 다시 만들지 않고 사본에서 고친 칸의 글만 바꿉니다. 서식과 다른 시트는 그대로 남습니다.

const enc = new TextEncoder(), dec = new TextDecoder();
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const colNo = (s) => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
export const colName = (n) => { let s = ''; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };
const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cellText = (s) => esc(String(s).replace(/_x([0-9a-f]{4})_/gi, '_x005F_x$1_'));
const plain = (s) => s.replace(/_x([0-9a-f]{4})_/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\r\n?/g, '\n');

// ---------- 압축 파일 ----------
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

function readZip(buf) {
  const v = new DataView(buf), out = new Map(), broken = () => new Error('파일이 손상되어 읽을 수 없습니다. 엑셀에서 열어 다시 저장한 뒤 올려 주세요.');
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw broken();
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n > 0; n--) {
    if (v.getUint32(p, true) !== 0x02014b50) throw broken();
    const nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), size = v.getUint32(p + 20, true);
    const name = dec.decode(new Uint8Array(buf, p + 46, nl)), from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    out.set(name, { how: v.getUint16(p + 10, true), crc: v.getUint32(p + 16, true), full: v.getUint32(p + 24, true), data: new Uint8Array(buf, from, size) });
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
async function textOf(part) { return dec.decode(part.how ? await through(part.data, new DecompressionStream('deflate-raw')) : part.data); }
async function pack(text) {
  const raw = enc.encode(text), small = 'CompressionStream' in window;
  return { how: small ? 8 : 0, crc: crc32(raw), full: raw.length, data: small ? await through(raw, new CompressionStream('deflate-raw')) : raw };
}
function writeZip(parts) {
  const out = [], dir = []; let at = 0, dirSize = 0;
  for (const [name, f] of parts) {
    const n = enc.encode(name), a = new DataView(new ArrayBuffer(30)), b = new DataView(new ArrayBuffer(46));
    a.setUint32(0, 0x04034b50, true); b.setUint32(0, 0x02014b50, true); b.setUint16(4, 20, true);
    for (const [d, o] of [[a, 4], [b, 6]]) {
      d.setUint16(o, 20, true); d.setUint16(o + 2, 0x800, true); d.setUint16(o + 4, f.how, true); d.setUint16(o + 8, 0x21, true);
      d.setUint32(o + 10, f.crc, true); d.setUint32(o + 14, f.data.length, true); d.setUint32(o + 18, f.full, true); d.setUint16(o + 22, n.length, true);
    }
    b.setUint32(42, at, true);
    out.push(a.buffer, n, f.data); dir.push(b.buffer, n);
    at += 30 + n.length + f.data.length; dirSize += 46 + n.length;
  }
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, parts.size, true); e.setUint16(10, parts.size, true); e.setUint32(12, dirSize, true); e.setUint32(16, at, true);
  return new Blob([...out, ...dir, e.buffer], { type: XLSX });
}

// ---------- 읽기 ----------
const xml = (s) => new DOMParser().parseFromString(s, 'text/xml');
const all = (n, t) => [...n.getElementsByTagNameNS('*', t)];
const kid = (n, t) => [...n.children].find((x) => x.localName === t);
const words = (n) => plain(all(n, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join(''));

function readSheet(name, path, source, strings) {
  const doc = xml(source), cells = new Map(), covered = new Map(), data = all(doc, 'sheetData')[0];
  let rows = 0, cols = 0, order = 0, r = 0;
  for (const row of data ? [...data.children] : []) {
    r = +row.getAttribute('r') || r + 1;
    let c = 0;
    for (const x of [...row.children]) {
      if (x.localName !== 'c') continue;
      const m = /^([A-Z]+)\d+$/.exec(x.getAttribute('r') || '');
      c = m ? colNo(m[1]) : c + 1;
      const t = x.getAttribute('t'), raw = kid(x, 'v')?.textContent ?? '';
      const text = t === 's' ? strings[+raw] ?? '' : t === 'inlineStr' ? (kid(x, 'is') ? words(kid(x, 'is')) : '') : t === 'e' ? '' : t === 'str' ? plain(raw) : raw;
      cells.set(`${c},${r}`, { text, order: order++, formula: !!kid(x, 'f') });
      if (text !== '') { rows = Math.max(rows, r); cols = Math.max(cols, c); }
    }
  }
  for (const g of all(doc, 'mergeCell')) {
    const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(g.getAttribute('ref') || '');
    if (!m) continue;
    const c1 = colNo(m[1]), c2 = Math.min(colNo(m[3]), cols), r2 = Math.min(+m[4], rows);
    for (let y = +m[2]; y <= r2; y++) for (let x = c1; x <= c2; x++) covered.set(`${x},${y}`, `${c1},${m[2]}`);
  }
  const text = (c, y) => cells.get(`${c},${y}`)?.text ?? '';
  return {
    name, path, rows, cols, text, cells,
    top: (c, y) => { const k = `${c},${y}`; return cells.get(covered.get(k) || k)?.text ?? ''; }, // 합친 칸은 맨 위 칸의 글
    locked: (c, y) => !!cells.get(`${c},${y}`)?.formula, // 수식이 든 칸은 고치지 않습니다
  };
}

export async function open(file) {
  if (!('DecompressionStream' in window)) throw new Error('이 브라우저에서는 엑셀 파일을 읽을 수 없습니다. 크롬이나 엣지를 새 버전으로 바꾼 뒤 다시 열어 주세요.');
  if (file.size > 30e6) throw new Error('파일이 너무 큽니다(30MB까지). 학급이나 학년별로 나누어 올려 주세요.');
  const buf = await file.arrayBuffer(), h = new Uint8Array(buf.slice(0, 4));
  if (h[0] === 0xd0 && h[1] === 0xcf) throw new Error('예전 엑셀(.xls) 파일이거나 암호가 걸린 파일입니다. 엑셀에서 열어 암호를 풀고, [다른 이름으로 저장]에서 파일 형식을 "Excel 통합 문서(.xlsx)"로 골라 저장한 뒤 올려 주세요.');
  if (h[0] !== 0x50 || h[1] !== 0x4b) throw new Error('엑셀(.xlsx) 파일이 아닙니다. 엑셀에서 열어 [다른 이름으로 저장]에서 "Excel 통합 문서(.xlsx)"로 저장한 뒤 올려 주세요.');
  const zip = readZip(buf), get = async (n) => (zip.has(n) ? textOf(zip.get(n)) : '');
  const book = await get('xl/workbook.xml');
  if (!book) throw new Error('엑셀(.xlsx) 파일이 아닙니다. 한셀 파일이면 .xlsx로 다시 저장해 주세요.');
  const sst = await get('xl/sharedStrings.xml'), strings = sst ? all(xml(sst), 'si').map(words) : [];
  const rel = new Map(all(xml(await get('xl/_rels/workbook.xml.rels')), 'Relationship').map((r) => { const t = r.getAttribute('Target'); return [r.getAttribute('Id'), t.startsWith('/') ? t.slice(1) : `xl/${t}`]; }));
  const sheets = [];
  for (const s of all(xml(book), 'sheet')) {
    const path = rel.get(s.getAttributeNS(REL, 'id'));
    if (!zip.has(path) || !/worksheets\//.test(path)) continue;
    const sheet = readSheet(s.getAttribute('name'), path, await get(path), strings);
    if (sheet.rows) sheets.push(sheet);
  }
  if (!sheets.length) throw new Error('내용이 있는 시트가 없습니다.');
  return { name: file.name, sheets, save: (edits, log) => save(zip, sheets, edits, log) };
}

// ---------- 쓰기 ----------
const inline = (s) => `<is><t xml:space="preserve">${cellText(s)}</t></is>`;
// edits: [{ sheet, col, row, text }], log: 줄들(없으면 기록 시트를 더하지 않음)
async function save(zip, sheets, edits, log) {
  const parts = new Map(zip);
  for (const sheet of sheets) {
    const mine = new Map(edits.filter((e) => e.sheet === sheet).map((e) => [sheet.cells.get(`${e.col},${e.row}`).order, e.text]));
    if (!mine.size) continue;
    const source = await textOf(zip.get(sheet.path)), from = source.search(/<(?:\w+:)?sheetData[\s>]/), to = source.search(/<\/(?:\w+:)?sheetData>/);
    let n = 0, done = 0;
    const body = source.slice(from, to).replace(/<((?:\w+:)?)c((?:\s[^>]*?)?)(?:\/>|>[\s\S]*?<\/\1c>)/g, (whole, px, attrs) => {
      const i = n++;
      if (!mine.has(i)) return whole;
      done++;
      const keep = attrs.replace(/\s(?:t|cm|vm)="[^"]*"/g, '');
      return `<${px}c${keep} t="inlineStr">${inline(mine.get(i)).replace(/<(\/?)(is|t)\b/g, `<$1${px}$2`)}</${px}c>`;
    });
    if (done !== mine.size) throw new Error('고친 내용을 파일에 넣지 못했습니다. 엑셀에서 다시 저장한 파일로 해 보세요.');
    parts.set(sheet.path, await pack(source.slice(0, from) + body + source.slice(to)));
  }
  if (log) await addSheet(parts, '점검 기록', log);
  return writeZip(parts);
}
const sheetXml = (rows, widths = []) => `${HEAD}<worksheet xmlns="${MAIN}">${widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''}<sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => (v === '' || v == null ? '' : typeof v === 'number' ? `<c r="${colName(x + 1)}${y + 1}"><v>${v}</v></c>` : `<c r="${colName(x + 1)}${y + 1}" t="inlineStr">${inline(v)}</c>`)).join('')}</row>`).join('')}</sheetData></worksheet>`;
async function addSheet(parts, title, rows) {
  const book = await textOf(parts.get('xl/workbook.xml')), rels = await textOf(parts.get('xl/_rels/workbook.xml.rels')), types = await textOf(parts.get('[Content_Types].xml'));
  const names = all(xml(book), 'sheet').map((s) => s.getAttribute('name')), ids = all(xml(book), 'sheet').map((s) => +s.getAttribute('sheetId'));
  let name = title, no = 1; while (names.includes(name)) name = `${title} ${++no}`;
  let file = 1; while (parts.has(`xl/worksheets/check${file}.xml`)) file++;
  const id = `rIdCheck${file}`, px = /<(\w+:)?sheets[\s>]/.exec(book)[1] || '', rp = /<(\w+:)?Relationships[\s>]/.exec(rels)[1] || '', tp = /<(\w+:)?Types[\s>]/.exec(types)[1] || '';
  parts.set('xl/workbook.xml', await pack(book.replace(/<\/(?:\w+:)?sheets>/, (end) => `<${px}sheet xmlns:r="${REL}" name="${esc(name)}" sheetId="${Math.max(0, ...ids) + 1}" r:id="${id}"/>${end}`)));
  parts.set('xl/_rels/workbook.xml.rels', await pack(rels.replace(/<\/(?:\w+:)?Relationships>/, (end) => `<${rp}Relationship Id="${id}" Type="${REL}/worksheet" Target="worksheets/check${file}.xml"/>${end}`)));
  parts.set('[Content_Types].xml', await pack(types.replace(/<\/(?:\w+:)?Types>/, (end) => `<${tp}Override PartName="/xl/worksheets/check${file}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>${end}`)));
  parts.set(`xl/worksheets/check${file}.xml`, await pack(sheetXml(rows, [10, 10, 16, 16, 40, 40, 60])));
}
export const make = (name, rows, widths) => makeBook([{ name, rows, widths }]);
// sheets: [{ name, rows, widths }]. 시트 이름은 엑셀 규칙(31자, 쓸 수 없는 글자, 겹침)에 맞게 다듬습니다
export async function makeBook(sheets) {
  const parts = new Map(), used = new Set(), names = sheets.map((s) => {
    const base = s.name.replace(/[[\]:*?/\\]/g, ' ').replace(/^'+|'+$/g, '').trim() || '시트'; let name = base.slice(0, 31);
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base.slice(0, 27)} ${i}`;
    used.add(name.toLowerCase()); return name;
  });
  const each = (f) => sheets.map((_, i) => f(i + 1)).join('');
  parts.set('[Content_Types].xml', await pack(`${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${each((n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)}</Types>`));
  parts.set('_rels/.rels', await pack(`${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`));
  parts.set('xl/workbook.xml', await pack(`${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${each((n) => `<sheet name="${esc(names[n - 1])}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`));
  parts.set('xl/_rels/workbook.xml.rels', await pack(`${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${each((n) => `<Relationship Id="rId${n}" Type="${REL}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}</Relationships>`));
  for (const [i, s] of sheets.entries()) parts.set(`xl/worksheets/sheet${i + 1}.xml`, await pack(sheetXml(s.rows, s.widths)));
  return writeZip(parts);
}
export function download(blob, name) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export { crc32, pack, writeZip }; // 한글 파일 만들기(hwpx.js)가 함께 씁니다
