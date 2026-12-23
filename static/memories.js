import { $, el, loadPhoto, loadView, setupAccount } from './common.js';

let loaded;
try { loaded = await loadView('/api/memories'); } catch (e) { $('#empty').textContent = e.message; throw e; }
const { me, memories } = loaded;
setupAccount(me);


const day = (d) => `${+d.slice(0, 4)}. ${+d.slice(5, 7)}. ${+d.slice(8)}.`;
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); loadPhoto(e.target, e.target.dataset.photo); }
}, { rootMargin: '300px' });

function shot(event, post) {
  const inside = post.photo ? el('img', { alt: `${event.title} 사진`, 'data-photo': post.photo }) : el('span', {}, '밴드에서 보기');
  if (post.photo) seen.observe(inside);
  return post.url ? el('a', { class: 'shot', href: post.url, target: '_blank', rel: 'noopener noreferrer' }, inside) : el('div', { class: 'shot' }, inside);
}

const years = new Map();
for (const m of memories) {
  const y = m.start.slice(0, 4);
  years.set(y, [...(years.get(y) || []), m]);
}
$('#list').replaceChildren(...[...years].map(([year, events]) => el('section', {},
  el('h2', { class: 'year' }, `${year}년`),
  el('div', { class: 'events' }, events.map((m) => el('article', { class: 'event' },
    el('h3', {}, m.title),
    el('p', {}, m.end && m.end !== m.start ? `${day(m.start)} ~ ${day(m.end)}` : day(m.start)),
    m.posts.length ? el('div', { class: 'shots' }, m.posts.map((p) => shot(m, p))) : null))))));
$('#empty').textContent = '아직 등록된 추억이 없습니다.';$('#empty').hidden = memories.length > 0;
