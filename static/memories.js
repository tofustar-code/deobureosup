import { $, dressSite, el, keepOnly, loadPhoto, loadSmall, loadView, onReturn, preview, recent, session, setupAccount, toast } from './common.js?v=20270101j';

const external = { target: '_blank', rel: 'noopener noreferrer' };
const day = (d) => `${+d.slice(0, 4)}. ${+d.slice(5, 7)}. ${+d.slice(8)}.`;
const period = (m) => (m.end && m.end !== m.start ? `${day(m.start)} ~ ${day(m.end)}` : day(m.start));
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); loadSmall(e.target, e.target.dataset.photo); }
}, { rootMargin: '300px' });

// ---------- 크게 보기 ----------
let photos = []; // 화면에 놓인 순서대로 { event, post, img }
function openViewer(start) {
  const items = photos;
  let at = start;
  const stage = el('div', { class: 'stage' }), title = el('strong'), date = el('span'), count = el('span', { class: 'count' });
  const band = el('a', { class: 'btn main', ...external }, '밴드에서 보기');
  const go = (step) => { at = (at + step + items.length) % items.length; show(); };
  const arrow = (label, sign, step) => el('button', { type: 'button', class: `arrow ${step < 0 ? 'prev' : 'next'}`, 'aria-label': label, hidden: items.length < 2, onclick: () => go(step) }, sign);
  function show() {
    const { event, post, img } = items[at], big = el('img', { alt: `${event.title} 사진` });
    if (img.src) big.src = img.src; // 작은 사진을 먼저 보여 주고 원본이 오면 바꿉니다
    loadPhoto(big, post.photo);
    stage.replaceChildren(big);
    title.textContent = event.title;
    date.textContent = period(event);
    count.textContent = `${at + 1} / ${items.length}`;
    band.hidden = !post.url;
    if (post.url) band.href = post.url; else band.removeAttribute('href');
  }
  const d = el('dialog', { class: 'viewer', 'aria-label': '사진 크게 보기' }, stage, arrow('이전 사진', '‹', -1), arrow('다음 사진', '›', 1),
    el('div', { class: 'viewer-foot' }, el('div', { class: 'viewer-text' }, title, date), count, band, el('button', { type: 'button', class: 'btn', onclick: () => d.close() }, '닫기')));
  d.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); });
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { d.remove(); items[at].img.closest('button').focus(); });
  show();
  document.body.append(d);
  d.showModal();
}

// ---------- 갤러리 ----------
function tile(event, post) {
  const caption = el('span', { class: 'tile-text' }, el('strong', {}, event.title), el('small', {}, period(event)));
  if (post?.photo) {
    const img = el('img', { alt: '', decoding: 'async', 'data-photo': post.photo }), index = photos.push({ event, post, img }) - 1;
    seen.observe(img);
    return el('button', { type: 'button', class: 'tile', 'aria-label': `${event.title} 사진 크게 보기`, onclick: () => openViewer(index) }, img, caption);
  }
  if (post?.url) return el('a', { class: 'tile plain', href: post.url, ...external }, el('span', { class: 'tile-note' }, '밴드에서 보기'), caption);
  return el('div', { class: 'tile plain' }, caption);
}

function show(memories) {
  photos = [];
  seen.disconnect();
  const years = new Map();
  for (const m of memories) {
    const y = m.start.slice(0, 4);
    years.set(y, [...(years.get(y) || []), m]);
  }
  $('#list').replaceChildren(...[...years].map(([year, events]) => el('section', { class: 'year-block' },
    el('h2', { class: 'year' }, `${year}년`),
    el('div', { class: 'gallery' }, events.flatMap((m) => (m.posts.length ? m.posts.map((p) => tile(m, p)) : [tile(m)]))))));
  $('#empty').textContent = '아직 등록된 추억이 없습니다.';
  $('#empty').hidden = memories.length > 0;
}

// 지난번 내용을 먼저 보여 주고, 새 내용이 있으면 바꿉니다.
let last = preview ? null : session.lastHome;
dressSite(last?.site);
if (last?.memories) { setupAccount(last.me); show(last.memories); }
async function refresh() {
 try {
  let fresh = await loadView('/api/home');
  if (!fresh.memories) fresh = { ...fresh, ...(await loadView('/api/memories')) }; // 서버 코드가 예전 것일 때
  dressSite(fresh.site || {});
  if (!last?.memories || preview) setupAccount(fresh.me);
  if (JSON.stringify(fresh.memories) !== JSON.stringify(last?.memories)) show(fresh.memories);
  last = fresh;
  if (!preview) { session.lastHome = fresh; keepOnly(fresh.memories.flatMap((m) => m.posts.map((p) => p.photo).filter(Boolean))); }
 } catch (e) {
  if (!last?.memories) $('#empty').textContent = e.message; else toast('새 내용을 받지 못해 지난번 화면을 보여 드립니다.');
 }
}
if (!(last?.memories && recent())) refresh();
onReturn(refresh);
