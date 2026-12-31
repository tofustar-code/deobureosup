// 고마워요 나무. 나눔 서랍의 '고마워요 나뭇잎'에서 그립니다.
const SVG = 'http://www.w3.org/2000/svg';
const make = (tag, props, ...kids) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(props)) if (v != null) n.setAttribute(k, v); n.append(...kids); return n; };
const TONES = 6, tone = (id) => [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) % TONES;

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
