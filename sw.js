// 화면 파일을 기기에 받아 두어, 다시 들어올 때 인터넷을 기다리지 않고 바로 엽니다.
// 보관하는 것: HTML 틀, js, css, 로고. 서버의 답, 사진, 교직원 정보, 학생 기록은 여기에 넣지 않습니다.
// 화면 파일을 고치면 HTML과 static의 ?v=를 바꿀 때 아래 VERSION도 같은 값으로 바꿉니다. 파일을 더하거나 빼면 PAGES와 PARTS도 고칩니다.
// 새 판은 파일을 모두 받은 뒤에만 바뀌므로, 예전 파일과 새 파일이 섞이지 않습니다.
const VERSION = 'v=20270101h', NAME = 'deobureosup-files', BOX = `${NAME}-${VERSION}`;
const PAGES = ['index.html', 'login.html', 'schedule.html', 'memories.html', 'tools.html', 'share.html', 'guide.html', 'records.html', 'doc.html', 'video.html', 'tools/count.html', 'tools/event.html', 'tools/letter.html', 'tools/survey.html'];
const PARTS = ['static/config.js', 'static/doc.js', 'static/event-base.js', 'static/excel.js', 'static/qr.js', 'static/tool-list.js', 'static/tree.js', 'static/records.css', 'static/share.css', 'static/tools.css', 'static/days.js', 'static/event-art.js', 'static/guide-base.js', 'static/guide.css', 'static/schedule.css', 'static/style.css', 'static/common.js', 'static/count.js', 'static/event.js', 'static/forest.js', 'static/home.js', 'static/hwpx.js', 'static/install.js', 'static/letter-hwpx.js', 'static/letter.js', 'static/login.js', 'static/memories.js', 'static/poll.js', 'static/records.js', 'static/share.js', 'static/survey.js', 'static/tools.js', 'static/video.js', 'static/schedule-doc.js', 'static/schedule.js', 'static/calendar.js', 'static/guide.js', 'static/write.js'];
const PLAIN = ['static/logo.webp', 'static/icon-192.png', 'static/manifest.webmanifest']; // 주소에 ?v=가 없는 파일
const at = (path) => new URL(path, self.registration.scope).href;

async function page(path, cache) { // 배포 직후 예전 HTML이 오기도 하므로 판을 확인합니다
  const res = await fetch(at(`${path}?${VERSION}`), { cache }), text = res.ok ? await res.text() : '';
  return text.includes(VERSION) ? new Response(text, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }) : null;
}
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const box = await caches.open(BOX);
  try {
    await Promise.all([
      ...PAGES.map(async (p) => { const res = await page(p, 'reload'); if (!res) throw new Error(p); await box.put(at(p), res); }),
      ...PARTS.map(async (p) => { const url = at(`${p}?${VERSION}`), res = await fetch(url); if (!res.ok) throw new Error(p); await box.put(url, res); }),
      ...PLAIN.map(async (p) => { const res = await fetch(at(p), { cache: 'no-cache' }); if (!res.ok) throw new Error(p); await box.put(at(p), res); })]);
  } catch (x) { await caches.delete(BOX); throw x; } // 하나라도 못 받으면 쓰던 판을 그대로 두고 다음에 다시 합니다
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((k) => k.startsWith(NAME) && k !== BOX);
  await Promise.all(old.filter((k, i) => k === NAME || i < old.length - 1).map((k) => caches.delete(k))); // 열려 있는 화면을 위해 바로 앞 판은 남깁니다
  await self.clients.claim();
})()));

// 보관한 화면을 먼저 보여 주고, 뒤에서 새 판이 나왔는지 봅니다
async function look(path) {
  const now = await page(path, 'no-cache');
  if (!now) return self.registration.update();
  const box = await caches.open(BOX), was = await box.match(at(path));
  if (was && (await was.text()) !== (await now.clone().text())) await box.put(at(path), now);
}
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url), again = req.cache === 'reload' || req.cache === 'no-cache';
  if (req.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  const path = url.pathname.slice(new URL(self.registration.scope).pathname.length) || 'index.html';
  if (req.mode === 'navigate') {
    if (!PAGES.includes(path)) return;
    e.respondWith((async () => {
      const saved = await caches.open(BOX).then((b) => b.match(at(path))).catch(() => null);
      if (!saved) return fetch(req);
      if (again) return fetch(req).catch(() => saved); // 새로 고침을 누르면 인터넷에서 먼저 받습니다
      e.waitUntil(look(path).catch(() => {}));
      return saved;
    })());
  } else if (PLAIN.includes(path) && !again) e.respondWith(caches.match(at(path)).catch(() => null).then((r) => r || fetch(req)));
  else if (url.searchParams.has('v') && /^static\/[\w-]+\.(js|css)$/.test(path) && !again) e.respondWith((async () => {
    const saved = await caches.match(req.url).catch(() => null);
    if (saved) return saved;
    const res = await fetch(req);
    if (res.ok && res.type === 'basic' && url.search === `?${VERSION}`) { const copy = res.clone(); e.waitUntil(caches.open(BOX).then((b) => b.put(req.url, copy)).catch(() => {})); } // 가끔 쓰는 파일은 처음 쓸 때 보관합니다
    return res;
  })());
});
