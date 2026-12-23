// 사이트 주소를 QR코드로 만듭니다. 외부 서비스에 주소를 보내지 않고 이 브라우저 안에서만 계산합니다.
// 버전 1~6, 오류 복원 M, 최대 106바이트
const SPECS = [null, [10, 1, 16], [16, 1, 28], [26, 1, 44], [18, 2, 32], [24, 2, 43], [16, 4, 27]]; // [복원 바이트, 블록 수, 블록당 자료]

const EXP = new Uint8Array(255), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11d : 0); }
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function correction(data, count) {
  let gen = [1];
  for (let i = 0; i < count; i++) {
    const next = new Array(gen.length + 1).fill(0);
    gen.forEach((g, j) => { next[j] ^= g; next[j + 1] ^= mul(g, EXP[i]); });
    gen = next;
  }
  const rest = [...data, ...new Array(count).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const factor = rest[i];
    gen.forEach((g, j) => { rest[i + j] ^= mul(g, factor); });
  }
  return rest.slice(data.length);
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function draw(version, codewords, mask) {
  const size = 17 + version * 4;
  const cells = Array.from({ length: size }, () => new Array(size).fill(false)), fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, on) => { if (x >= 0 && y >= 0 && x < size && y < size) { cells[y][x] = !!on; fixed[y][x] = true; } };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); }
  }
  if (version > 1) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(size - 7 + dx, size - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);

  let rem = mask;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
  const format = ((mask << 10) | rem) ^ 0x5412, bit = (i) => (format >> i) & 1;
  for (let i = 0; i < 6; i++) set(8, i, bit(i));
  set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
  set(8, size - 8, true);

  let n = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - v : v;
      if (fixed[y][x]) continue;
      cells[y][x] = !!((codewords[n >> 3] >> (7 - (n & 7))) & 1) !== MASKS[mask](x, y);
      n++;
    }
  }
  return cells;
}

// 같은 색이 길게 이어지거나 뭉치면 감점해, 가장 읽기 쉬운 무늬를 고릅니다.
function penalty(c) {
  let score = 0;
  const at = (a, b, flip) => (flip ? c[b][a] : c[a][b]);
  for (const flip of [false, true]) for (let a = 0; a < c.length; a++) for (let b = 1, run = 1; b <= c.length; b++) {
    if (b < c.length && at(a, b, flip) === at(a, b - 1, flip)) run++;
    else { if (run >= 5) score += run - 2; run = 1; }
  }
  for (let y = 1; y < c.length; y++) for (let x = 1; x < c.length; x++) if (c[y][x] === c[y - 1][x] && c[y][x] === c[y][x - 1] && c[y][x] === c[y - 1][x - 1]) score += 3;
  return score;
}

export function qrMatrix(text, onlyMask) {
  const bytes = new TextEncoder().encode(text);
  const version = SPECS.findIndex((s) => s && bytes.length <= s[1] * s[2] - 2);
  if (version < 0) throw new Error('사이트 주소가 너무 길어 QR코드를 만들 수 없습니다.');
  const [ecc, blocks, size] = SPECS[version], data = [0x40 | (bytes.length >> 4)];
  let carry = bytes.length & 15;
  for (const b of bytes) { data.push((carry << 4) | (b >> 4)); carry = b & 15; }
  data.push(carry << 4);
  for (let pad = 0xec; data.length < blocks * size; pad ^= 0xfd) data.push(pad);
  const parts = Array.from({ length: blocks }, (_, i) => data.slice(i * size, (i + 1) * size)), checks = parts.map((p) => correction(p, ecc));
  const codewords = [];
  for (let i = 0; i < size; i++) for (const p of parts) codewords.push(p[i]);
  for (let i = 0; i < ecc; i++) for (const p of checks) codewords.push(p[i]);
  if (onlyMask != null) return draw(version, codewords, onlyMask);
  return MASKS.map((_, m) => draw(version, codewords, m)).map((c) => [penalty(c), c]).sort((a, b) => a[0] - b[0])[0][1];
}

export function qrSvg(text) {
  const cells = qrMatrix(text), NS = 'http://www.w3.org/2000/svg', full = cells.length + 8; // 둘레 여백 4칸
  const svg = document.createElementNS(NS, 'svg'), back = document.createElementNS(NS, 'rect'), path = document.createElementNS(NS, 'path');
  for (const [k, v] of Object.entries({ viewBox: `0 0 ${full} ${full}`, 'shape-rendering': 'crispEdges', role: 'img', 'aria-label': '사이트 접속 QR코드', class: 'qr' })) svg.setAttribute(k, v);
  for (const [k, v] of Object.entries({ width: full, height: full, fill: '#fff' })) back.setAttribute(k, v);
  path.setAttribute('fill', '#000');
  path.setAttribute('d', cells.flatMap((row, y) => row.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join(''));
  svg.append(back, path);
  return svg;
}
