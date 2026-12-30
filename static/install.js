// 로그인 화면과 '내 계정' 창의 앱 설치 버튼. 바로 설치할 수 있는 브라우저에서는 설치 창을 열고, 아니면 기기에 맞는 방법을 알려 줍니다.
import { $, dialog, el } from './common.js?v=20261230f';

const ua = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
const iphone = /iPhone|iPod/.test(ua), ios = iphone || /iPad/.test(ua) || (/Macintosh/.test(ua) && touch); // 아이패드는 맥이라고 알리기도 합니다
const android = /Android/.test(ua) || (/X11; Linux/.test(ua) && touch); // 안드로이드 태블릿의 크롬은 PC라고 알리기도 합니다
const samsung = /SamsungBrowser/.test(ua), kakao = /KAKAOTALK/i.test(ua);
// 카카오톡처럼 다른 앱 안에서 연 화면에서는 설치할 수 없습니다
const inside = kakao || /Instagram|FBA[NV]|FB_IAB|NAVER\(inapp|\bLine\/|Padlet/i.test(ua) || (android && /; wv\)/.test(ua)) || (ios && !/Safari\//.test(ua));
const isApp = navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches);

const buttons = new Set();
let ready = null, done = false; // ready: 브라우저가 건네준 설치 창

function steps() {
  if (inside) return ['지금 화면은 다른 앱 안에서 열려 있어 설치할 수 없습니다. 인터넷 브라우저에서 다시 열어 주세요.', ['아래의 주소 복사를 누릅니다.', ios ? '사파리를 엽니다.' : '크롬이나 삼성 인터넷을 엽니다.', '주소 칸에 붙여 넣고 들어갑니다.', '이 화면에서 앱 설치를 다시 누릅니다.']];
  if (ios) return [`${iphone ? '아이폰' : '아이패드'}에서는 홈 화면에 직접 추가합니다.`, ['공유 버튼(네모에서 화살표가 위로 나온 모양)을 누릅니다. 보이지 않으면 점 세 개(…)를 먼저 누릅니다.', '목록을 위로 밀어 홈 화면에 추가를 누릅니다. 보이지 않으면 더 보기를 누릅니다.', '웹 앱으로 열기가 보이면 켜 둡니다.', '오른쪽 위의 추가를 누릅니다.', '홈 화면의 더불어숲 아이콘으로 들어와 로그인합니다.']];
  if (samsung) return ['삼성 인터넷의 메뉴에서 홈 화면에 추가합니다.', ['화면 아래나 위의 메뉴(줄 세 개)를 누릅니다.', '현재 페이지 추가를 누릅니다.', '홈 화면을 고르고 추가를 누릅니다.', '홈 화면의 더불어숲 아이콘으로 엽니다.']];
  if (android) return ['브라우저 메뉴에서 설치합니다. 이미 설치했다면 홈 화면의 더불어숲 아이콘으로 엽니다.', ['오른쪽 위의 메뉴(점 세 개)를 누릅니다.', '홈 화면에 추가나 앱 설치를 누릅니다.', '설치를 누릅니다.']];
  if (/Macintosh/.test(ua) && !/Chrome|Firefox/.test(ua)) return ['맥의 사파리에서는 Dock에 추가합니다.', ['위쪽 메뉴의 파일을 누릅니다.', 'Dock에 추가를 누릅니다.']];
  if (/Firefox/.test(ua)) return ['파이어폭스에서는 설치하지 못할 수 있습니다.', ['크롬이나 엣지로 이 주소를 엽니다.', '앱 설치를 다시 누릅니다.']];
  return ['컴퓨터에서는 브라우저 메뉴로 설치합니다. 이미 설치했다면 바탕 화면이나 시작 메뉴에서 엽니다.', ['주소 칸 오른쪽의 설치 아이콘을 누릅니다.', '보이지 않으면 메뉴(점 세 개)에서 이 페이지를 앱으로 설치를 찾아 누릅니다.']];
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 앱 안 브라우저는 막기도 합니다 */ }
  const box = el('textarea', { class: 'copy-box', readonly: true, value: text });
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(box); // 맨 위에 열린 창에 넣어야 복사됩니다
  box.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* 복사 못 함 */ }
  box.remove();
  return ok;
}

function guide() {
  const url = new URL('login.html', location.href).href, [intro, list] = steps();
  // 카카오톡은 기본 브라우저로 여는 주소가 따로 있고, 안드로이드의 다른 앱은 크롬을 바로 부릅니다
  const out = !inside ? '' : kakao ? `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}` : android ? `intent://${url.replace(/^https?:\/\//, '')}#Intent;scheme=${location.protocol.slice(0, -1)};package=com.android.chrome;end` : '';
  const address = el('p', { class: 'install-url', hidden: true }, url);
  const copy = el('button', { type: 'button', class: 'btn', onclick: async () => {
    const ok = await copyText(url);
    copy.textContent = ok ? '복사했습니다' : '주소를 길게 눌러 복사하세요';
    address.hidden = ok;
  } }, '주소 복사');
  const d = dialog('앱 설치 방법', el('div', {},
    el('p', { class: 'install-intro' }, intro),
    out && el('button', { type: 'button', class: 'btn main install-out', onclick: () => { location.href = out; } }, kakao ? '인터넷 브라우저로 열기' : '크롬으로 열기'),
    out && el('p', { class: 'hint' }, '열리지 않으면 아래 방법으로 합니다.'),
    el('ol', { class: 'install-steps' }, list.map((t) => el('li', {}, t))), address,
    el('div', { class: 'actions' }, inside && copy, el('button', { type: 'button', class: 'btn', onclick: () => d.close() }, '닫기'))));
  d.classList.add('install');
  d.setAttribute('aria-label', '앱 설치 방법');
}

function mark(button) {
  button.textContent = android ? '설치했습니다. 홈 화면에서 여세요' : '앱을 설치했습니다';
  button.disabled = true;
}
function use(button) {
  if (isApp || !button) return; // 이미 앱으로 열었으면 버튼을 보이지 않습니다
  buttons.add(button);
  button.hidden = false;
  if (done) mark(button);
  button.addEventListener('click', async () => {
    if (!ready) return guide();
    const e = ready;
    ready = null; // 설치 창은 한 번만 열 수 있습니다
    try { await e.prompt(); await e.userChoice; } catch { guide(); }
  });
}

if (!isApp) {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ready = e; });
  addEventListener('appinstalled', () => { ready = null; done = true; buttons.forEach(mark); });
  // 설치 조건으로 서비스 워커를 보는 브라우저가 있어 등록합니다. 아무것도 저장하지 않습니다(sw.js).
  if (!inside) navigator.serviceWorker?.register('sw.js').catch(() => {});
}
use($('#install'));
document.addEventListener('install-button', (e) => use(e.detail)); // common.js의 '내 계정' 창이 보냅니다
