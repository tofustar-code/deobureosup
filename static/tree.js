// 고마워요 나무. 첫 화면의 숲(growHome)과 나눔 서랍(drawTree)이 함께 씁니다.
const SVG = 'http://www.w3.org/2000/svg';
export const make = (tag, props, ...kids) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(props)) if (v != null) n.setAttribute(k, v); n.append(...kids); return n; };
const TONES = 6, tone = (id) => [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) % TONES;

// ---------- 첫 화면 ----------
// 숲 그림과 같은 크기의 그림을 위에 겹칩니다. 나무만 누를 수 있고 나머지는 비칩니다.
const HOME_MAX = 60;
export function growHome(count, href, name) {
  const hero = document.querySelector('.hero');
  hero.querySelector('.thanks')?.remove();
  if (count == null) return;
  const x = 1000, y = 172, leaves = Array.from({ length: Math.min(count, HOME_MAX) }, (_, i) => {
    const a = i * 2.39996, r = Math.sqrt((i + 0.6) / HOME_MAX), px = x + Math.cos(a) * r * 92, py = y + Math.sin(a) * r * 62;
    return make('path', { class: `tl t${i % TONES}`, d: 'M0 0C5 -9 15 -10 22 0C15 10 5 9 0 0z', transform: `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${((a * 57) % 360).toFixed(0)}) scale(.82)` });
  });
  const label = `${name} ${count}`, w = 34 + [...label].reduce((n, c) => n + (/[가-힣]/.test(c) ? 18 : 10), 0);
  hero.append(make('svg', { class: 'thanks', viewBox: '0 0 1600 320', preserveAspectRatio: 'xMidYMax slice' },
    make('a', { href, 'aria-label': `${name} 나무, 잎 ${count}장. 눌러서 보기` },
      make('path', { class: 'tt', d: `M${x - 10} 304C${x - 4} 268 ${x - 6} 236 ${x - 34} 196l7 -5C${x - 10} 212 ${x - 6} 220 ${x - 2} 226V170h7V222C${x + 12} 212 ${x + 22} 204 ${x + 36} 188l7 6C${x + 14} 232 ${x + 8} 266 ${x + 14} 304z` }),
      make('ellipse', { class: 'tc', cx: x, cy: y, rx: 112, ry: 80 }), ...leaves,
      make('rect', { class: 'tb', x: x - w / 2, y: 276, width: w, height: 32, rx: 16 }), Object.assign(make('text', { class: 'tn', x, y: 298, 'text-anchor': 'middle' }), { textContent: label }))));
}

// ---------- 나눔 서랍 ----------
// 나무 한 그루에 잎 30장. 줄마다 놓는 잎의 수로 나무 모양을 만들고, 가운데부터 채웁니다.
export const PER_TREE = 30;
const SHAPES = { wide: { w: 900, h: 640, rows: [4, 6, 7, 7, 6], dx: 112, dy: 82, top: 84, size: 1 }, narrow: { w: 400, h: 620, rows: [3, 4, 5, 5, 5, 5, 3], dx: 75, dy: 66, top: 56, size: 0.74 } };
export function drawTree(leaves, open, narrow) {
  const s = SHAPES[narrow ? 'narrow' : 'wide'], cx = s.w / 2, spots = [];
  s.rows.forEach((n, r) => { for (let i = 0; i < n; i++) spots.push([cx + (i - (n - 1) / 2) * s.dx + (r % 2 ? 6 : -6), s.top + r * s.dy + ((i * 37 + r * 17) % 5 - 2) * 4]); });
  const mid = s.top + ((s.rows.length - 1) * s.dy) / 2, far = ([x, y]) => ((x - cx) / s.dx) ** 2 + ((y - mid) / s.dy) ** 2;
  spots.sort((a, b) => far(a) - far(b));
  const bottom = s.top + (s.rows.length - 1) * s.dy, wide = Math.max(...s.rows) * s.dx + (narrow ? 20 : 60), tall = s.rows.length * s.dy + 50;
  return make('svg', { class: 'tree', viewBox: `0 0 ${s.w} ${s.h}`, role: 'group', 'aria-label': `나뭇잎 ${leaves.length}장이 달린 나무` },
    make('ellipse', { class: 'tg', cx, cy: s.h - 22, rx: wide * 0.3, ry: 12 }),
    // 잎 뭉치: 겹친 둥근 모양을 한 덩어리로 옅게 칠합니다
    make('g', { class: 'tc' }, ...[[0, -0.2, 0.34, 0.33], [-0.25, -0.06, 0.26, 0.36], [0.25, -0.06, 0.26, 0.36], [-0.19, 0.22, 0.33, 0.3], [0.19, 0.22, 0.33, 0.3], [0, 0.1, 0.4, 0.38]].map(([x, y, rx, ry]) => make('ellipse', { cx: cx + x * wide, cy: mid + y * tall, rx: rx * wide, ry: ry * tall }))),
    make('g', { class: 'tw' }, ...[[-0.3, -0.12], [0.31, -0.16], [-0.14, -0.3], [0.13, -0.32], [-0.25, 0.14], [0.26, 0.12]].map(([x, y], i) => make('path', { 'stroke-width': i < 2 ? 13 : 9, d: `M${cx} ${bottom + 34 - (i > 3 ? 0 : 40)}Q${cx + x * wide * 0.25} ${mid + (y + 0.24) * tall} ${cx + x * wide} ${mid + y * tall}` }))),
    make('path', { class: 'tt', d: `M${cx - 34} ${s.h - 18}C${cx - 14} ${s.h - 50} ${cx - 14} ${bottom + 40} ${cx - 9} ${mid}Q${cx} ${mid - 14} ${cx + 9} ${mid}C${cx + 14} ${bottom + 40} ${cx + 14} ${s.h - 50} ${cx + 36} ${s.h - 18}Q${cx} ${s.h - 28} ${cx - 34} ${s.h - 18}z` }),
    ...leaves.map((l, i) => {
      const [x, y] = spots[i], short = (t) => ([...t].length > 5 ? `${[...t].slice(0, 4).join('')}…` : t);
      const g = make('g', { class: `leaf t${tone(l.id)}${l.fresh ? ' fresh' : ''}`, role: 'button', tabindex: 0, 'aria-label': `${l.to}께 전하는 나뭇잎 읽기`, transform: `translate(${x} ${y}) scale(${s.size})` },
        make('path', { class: 'tl', d: 'M-50 6C-34 -30 18 -38 52 -10C36 28 -18 36 -50 6z', transform: `rotate(${(tone(l.id + 'r') - 2.5) * 4})` }), Object.assign(make('text', { x: 1, y: 5, 'text-anchor': 'middle' }), { textContent: short(l.to) }));
      g.addEventListener('click', () => open(l));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(l); } });
      return g;
    }));
}
