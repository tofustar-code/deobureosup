// 첫머리와 로그인 화면의 숲. 3~5월은 봄, 6~8월은 여름, 9~11월은 가을, 12~2월은 겨울입니다.
// 관리자 화면에서 계절을 고르면 그 계절이 달보다 먼저입니다. 설날이나 스승의 날에는 이벤트 그림을 하늘에 더합니다(days.js, event-art.js).
import { eventOf } from './days.js?v=20270101d';
import { artOf } from './event-art.js?v=20270101d';

const SVG = 'http://www.w3.org/2000/svg', SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const byMonth = () => SEASONS[Math.floor(((new Date().getMonth() + 10) % 12) / 3)];
let season = '', site = {}, shown = null;
try { site = JSON.parse(localStorage.getItem('deobureosup-site')) || {}; } catch { /* 달에 맞춥니다 */ }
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
// 하늘: 봄 새잎, 여름 구름, 가을 낙엽, 겨울 눈
function air() {
  if (season === 'summer') return [[1010, 62, .8], [1340, 58, 1], [1500, 120, .7]].map(([x, y, k]) => make('path', { class: 'cloud', d: `M${x} ${y}h${120 * k}a${20 * k} ${20 * k} 0 0 0 ${-8 * k} ${-38 * k}a${32 * k} ${32 * k} 0 0 0 ${-58 * k} ${-10 * k}a${25 * k} ${25 * k} 0 0 0 ${-54 * k} ${48 * k}z` }));
  return Array.from({ length: season === 'winter' ? 60 : 34 }, () => { const x = Math.round(rnd(10, 1590)), y = Math.round(x < 1000 ? rnd(165, 250) : rnd(20, 240)); // 왼쪽 위는 제목 자리
    return season === 'winter' ? make('circle', { class: 'flake', cx: x, cy: y, r: rnd(1.6, 3.6).toFixed(1) }) : make('path', { class: 'petal', d: 'M-6 0Q0 -6 6 0Q0 6 -6 0z', transform: `translate(${x} ${y}) rotate(${rnd(0, 180).toFixed(0)}) scale(${rnd(.7, 1.2).toFixed(2)})` }); });
}
function decorate() {
 const e = eventOf(site), key = e ? e.key + e.text : '';
 if (key === shown) return;
 shown = key;
 document.documentElement.dataset.event = e?.key || '';
 for (const n of document.querySelectorAll('.event-art, .event-text')) n.remove();
 if (e) for (const box of document.querySelectorAll('[data-forest]')) {
  const note = Object.assign(document.createElement('p'), { className: 'event-text', textContent: e.text }), title = box.querySelector('.site-name');
  box.prepend(artOf(e.key)); // 언덕과 나무의 뒤에 놓여 자연스럽게 가려집니다
  title?.after(note); // 글은 첫 화면에만 넣습니다
 }
}
function paint() {
 const next = SEASONS.includes(site.season) ? site.season : byMonth();
 decorate();
 if (next === season) return;
 season = next;
 document.documentElement.dataset.season = season;
 for (const box of document.querySelectorAll('[data-forest]')) {
  seed = 11;
  box.querySelector('.forest')?.remove();
  const row = (n, y, lo, hi, tones, gap) => Array.from({ length: n }, (_, i) => { const x = (i + .5) * 1600 / n + rnd(-18, 18), h = rnd(lo, hi) * (gap && x > 330 && x < 860 ? .55 : 1); return (rnd(0, 1) > .36 ? fir : round)(+x.toFixed(1), y + rnd(-4, 6), h, tones[Math.floor(rnd(0, tones.length))]); });
  const art = box.querySelector('.event-art'), put = (svg) => (art ? art.after(svg) : box.prepend(svg));
  put(make('svg', { class: 'forest', viewBox: '0 0 1600 320', preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true' },
    make('circle', { class: 'sun', cx: 1230, cy: 92, r: 52 }), make('path', { class: 'hill h1', d: 'M0 214Q210 120 430 190T860 168T1260 176T1600 138V320H0z' }), make('path', { class: 'hill h2', d: 'M0 250Q260 186 520 236T1040 214T1600 208V320H0z' }),
    ...row(30, 274, 62, 104, ['far']), make('path', { class: 'hill h3', d: 'M0 276Q400 252 800 274T1600 262V320H0z' }), ...row(20, 306, 84, 158, ['a', 'b', 'c'], true), make('path', { class: 'ground', d: 'M0 304Q420 290 800 303T1600 296V320H0z' }), ...air()));
 }
}
paint();
document.addEventListener('site-season', (e) => { site = e.detail || {}; paint(); });
// 화면을 켜 둔 채 달이 바뀌어도 돌아오면 새 계절로 바꿉니다.
document.addEventListener('visibilitychange', () => { if (!document.hidden) paint(); });
