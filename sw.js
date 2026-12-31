// 앱 설치 조건을 맞추고, 화면 파일(static의 js와 css)을 기기에 보관해 다시 들어올 때 빨리 열리게 합니다.
// 주소에 ?v=가 붙은 파일만 보관합니다. HTML, 서버 응답, 사진과 교직원 정보는 보관하지 않고 평소처럼 인터넷에서 받습니다.
const BOX = 'deobureosup-files', DAY = 864e5;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function take(request, fresh) {
  const res = await fetch(request, fresh ? { cache: 'no-cache' } : undefined);
  if (res.ok && res.type === 'basic') try {
    const box = await caches.open(BOX), path = new URL(request.url).pathname;
    await box.put(request, res.clone());
    for (const k of await box.keys()) if (k.url !== request.url && new URL(k.url).pathname === path) await box.delete(k); // 예전 판은 지웁니다
  } catch { /* 저장 공간이 부족하면 건너뜁니다 */ }
  return res;
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.searchParams.has('v') || !/\/static\/[\w-]+\.(js|css)$/.test(url.pathname) || e.request.cache === 'reload' || e.request.cache === 'no-cache') return;
  e.respondWith((async () => {
    const saved = await caches.open(BOX).then((b) => b.match(e.request)).catch(() => null);
    if (!saved) return take(e.request);
    if (!(Date.now() - Date.parse(saved.headers.get('date')) < DAY)) e.waitUntil(take(e.request, true).catch(() => {})); // 하루가 지난 파일은 뒤에서 새로 받아 둡니다
    return saved;
  })());
});
