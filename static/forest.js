// 첫머리와 로그인 화면의 숲. 달에 따라 봄, 여름, 가을, 겨울 빛깔이 바뀝니다.
const SVG = 'http://www.w3.org/2000/svg', month = new Date().getMonth() + 1;
const season = month < 3 || month === 12 ? 'winter' : month < 6 ? 'spring' : month < 9 ? 'summer' : 'autumn';
document.documentElement.dataset.season = season;
const make = (tag, props, ...kids) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(props)) n.setAttribute(k, v); n.append(...kids); return n; };
let seed = 11;
const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };
// 뾰족한 나무와 둥근 나무
function fir(x, y, h, tone) {
  const w = h * .42, part = (top, wide, tall, cls) => make('path', { class: cls, d: `M${x} ${y - top}l${wide} ${tall}q${-wide} ${tall * .16} ${-wide * 2} 0z` });
  return make('g', { class: tone }, make('path', { class: 'trunk', d: `M${x - 3} ${y}v${-h * .2}h6v${h * .2}z` }), part(h * .62, w * .5, h * .5, 'leaf'), part(h * .82, w * .4, h * .42, 'leaf'), part(h, w * .29, h * .36, 'leaf'),
    season === 'winter' && part(h, w * .15, h * .17, 'snow') || '');
}
const round = (x, y, h, tone) => make('g', { class: tone }, make('path', { class: 'trunk', d: `M${x - 3} ${y}v${-h * .5}h6v${h * .5}z` }), make('ellipse', { class: 'leaf', cx: x, cy: y - h * .62, rx: h * .27, ry: h * .38 }), season === 'winter' ? make('path', { class: 'snow', d: `M${x - h * .2} ${y - h * .84}q${h * .2} ${-h * .3} ${h * .4} 0q${-h * .1} ${h * .07} ${-h * .2} 0t${-h * .2} 0z` }) : '');
for (const box of document.querySelectorAll('[data-forest]')) {
  const row = (n, y, lo, hi, tones, gap) => Array.from({ length: n }, (_, i) => { const x = (i + .5) * 1600 / n + rnd(-18, 18), h = rnd(lo, hi) * (gap && x > 330 && x < 860 ? .55 : 1); return (rnd(0, 1) > .36 ? fir : round)(+x.toFixed(1), y + rnd(-4, 6), h, tones[Math.floor(rnd(0, tones.length))]); });
  box.prepend(make('svg', { class: 'forest', viewBox: '0 0 1600 320', preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true' },
    make('circle', { class: 'sun', cx: 1230, cy: 92, r: 52 }), make('path', { class: 'hill h1', d: 'M0 214Q210 120 430 190T860 168T1260 176T1600 138V320H0z' }), make('path', { class: 'hill h2', d: 'M0 250Q260 186 520 236T1040 214T1600 208V320H0z' }),
    ...row(30, 274, 62, 104, ['far']), make('path', { class: 'hill h3', d: 'M0 276Q400 252 800 274T1600 262V320H0z' }), ...row(20, 306, 84, 158, ['a', 'b', 'c'], true), make('path', { class: 'ground', d: 'M0 304Q420 290 800 303T1600 296V320H0z' })));
}
