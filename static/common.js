// 모든 화면이 함께 쓰는 기능
import { SERVER } from './config.js?v=20270101i';

// 조금 오래된 브라우저(2022년 이전)에는 없는 기능을 채웁니다.
AbortSignal.timeout ??= (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };

export const $ = (sel, root = document) => root.querySelector(sel);

// 다른 사이트가 이 화면을 몰래 끼워 넣어 클릭을 유도하지 못하게 합니다.
if (window.top !== window) {
  let same = false;
  try { same = window.top.location.origin === location.origin; } catch { /* 다른 사이트 */ }
  if (!same) { document.documentElement.replaceChildren(); throw new Error('허용되지 않는 화면입니다.'); }
}

// 글자는 항상 텍스트로만 넣어, 등록한 내용이 코드로 실행되지 않게 합니다.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else if (k === 'value') node.value = v;
    else if (k === 'checked') node.checked = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat().filter((c) => c != null && c !== false));
  return node;
}

// ---------- 로그인 정보 ----------
// 자동 접속을 고르면 이 기기에, 아니면 창을 닫을 때까지만 보관합니다.
const KEY = 'deobureosup-token', HOME = 'deobureosup-home', ADMIN = 'deobureosup-admin', PHOTOS = 'deobureosup-photos', HOME_AT = 'deobureosup-home-at', CHANGED = 'deobureosup-changed', SMALL = 'deobureosup-small-', PLAN = 'deobureosup-plan', GUIDE = 'deobureosup-guide', SHARE = 'deobureosup-share';
const smallKeys = () => Object.keys(sessionStorage).filter((k) => k.startsWith(SMALL));
const dropPhotos = () => { try { caches.delete(PHOTOS).catch(() => {}); } catch { /* 지원하지 않는 브라우저 */ } };
export const session = {
  get token() { return sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || ''; },
  save(token, keep) { this.clear(); (keep ? localStorage : sessionStorage).setItem(KEY, token); },
  clear() { for (const s of [localStorage, sessionStorage]) { s.removeItem(KEY); s.removeItem(HOME); s.removeItem(HOME_AT); s.removeItem(PLAN); s.removeItem(GUIDE); s.removeItem(SHARE); } smallKeys().forEach((k) => sessionStorage.removeItem(k)); dropPhotos(); },
  // 화면을 바로 보여 주려고 마지막 내용을 보관합니다. 로그인 정보와 같은 곳에 두므로, 자동 접속이 아니면 창을 닫을 때 사라집니다.
  get store() { return sessionStorage.getItem(KEY) ? sessionStorage : localStorage; },
  get lastHome() { try { return JSON.parse(this.store.getItem(HOME)); } catch { return null; } },
  // 월간일정: 지난번에 받은 일정
  get lastPlan() { try { return JSON.parse(this.store.getItem(PLAN)); } catch { return null; } },
  set lastPlan(data) { try { if (this.token) this.store.setItem(PLAN, JSON.stringify(data)); } catch { /* 저장 공간이 부족하면 건너뜁니다 */ } },
  // 위급할 때 한 장과 길잡이: 서버를 기다리지 않고 바로 보여 주려고 둡니다
  get lastGuide() { try { return JSON.parse(this.store.getItem(GUIDE)); } catch { return null; } },
  set lastGuide(data) { try { if (this.token) this.store.setItem(GUIDE, JSON.stringify(data)); } catch { /* 저장 공간이 부족하면 건너뜁니다 */ } },
  // 나눔서랍: 메뉴를 옮겨 다닐 때만 씁니다. 글쓴이 이름이 있어 창을 닫으면 지워지는 곳에 둡니다
  get lastShare() { try { return JSON.parse(sessionStorage.getItem(SHARE)); } catch { return null; } },
  set lastShare(data) { try { if (this.token) sessionStorage.setItem(SHARE, JSON.stringify(data)); } catch { /* 저장 공간이 부족하면 건너뜁니다 */ } },
  set lastHome(data) { try { if (this.token) { this.store.setItem(HOME, JSON.stringify(data)); this.store.setItem(HOME_AT, Date.now()); } } catch { /* 저장 공간이 부족하면 건너뜁니다 */ } },
};
// 받은 지 1분이 안 됐고, 그 사이 이 기기에서 바꾼 것이 없으면 메뉴를 옮길 때마다 서버에 다시 묻지 않습니다. 새로 고침을 누르면 늘 새로 받습니다.
export function recent() {
  try {
    const at = +session.store.getItem(HOME_AT) || 0, age = Date.now() - at;
    return !preview && at > 0 && age >= 0 && age < 60000 && at >= (+localStorage.getItem(CHANGED) || 0) && performance.getEntriesByType('navigation')[0]?.type !== 'reload';
  } catch { return false; }
}
export const admin = {
  get token() { return sessionStorage.getItem(ADMIN) || ''; },
  set token(v) { if (v) sessionStorage.setItem(ADMIN, v); else sessionStorage.removeItem(ADMIN); },
};
export const preview = new URLSearchParams(location.search).get('preview') === '1';
const previewAs = new URLSearchParams(location.search).get('as') || ''; // 미리보기에서 고른 부서
export const previewQuery = preview ? `?preview=1${previewAs ? `&as=${encodeURIComponent(previewAs)}` : ''}` : '';
const onAdminPage = /\/admin(\.html)?$/.test(location.pathname);

function deviceName() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? '아이폰' : /iPad/.test(ua) ? '아이패드' : /Android/.test(ua) ? '안드로이드' : /Windows/.test(ua) ? 'Windows PC' : /Mac OS/.test(ua) ? 'Mac' : '기타 기기';
  const app = /KAKAOTALK/i.test(ua) ? '카카오톡' : /Edg\//.test(ua) ? 'Edge' : /Whale\//.test(ua) ? '웨일' : /SamsungBrowser/.test(ua) ? '삼성 인터넷' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : /Firefox/.test(ua) ? 'Firefox' : '브라우저';
  return `${os} · ${app}`;
}

// ---------- 서버 요청 ----------
const READS = new Set(['home', 'schedule', 'schedule/fresh', 'schedule/calendar', 'schedule/calendar/file', 'guide', 'write', 'admin/posts', 'admin/guide', 'share', 'admin/share', 'admin/school', 'admin/tools', 'admin/health', 'memories', 'photo', 'photos', 'smalls', 'video', 'admin/videos', 'admin/video/resume', 'admin/small/missing', 'admin/state', 'admin/users', 'admin/logs']);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function api(path, body = {}) {
  if (!SERVER) throw Object.assign(new Error('아직 설정이 끝나지 않았습니다. config.js에 구글 웹 앱 주소를 넣어 주세요.'), { status: 503 });
  const action = path.replace('/api/', ''), useAdmin = preview || onAdminPage;
  const payload = JSON.stringify({ action, body: { ...body, ...(preview ? { preview: true, as: previewAs } : {}), ...(/login$/.test(action) ? { device: deviceName() } : {}) }, ...(useAdmin ? { admin: admin.token } : { token: session.token }) });
  // 구글 서버가 잠깐 바쁠 때를 대비해, 내용을 바꾸지 않는 요청만 다시 시도합니다.
  for (let left = READS.has(action) ? 2 : 0; ; left--) {
    let data;
    try {
      const res = await fetch(SERVER, { method: 'POST', body: payload, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(READS.has(action) ? 60000 : 330000) });
      data = await res.json();
    } catch {
      if (left > 0) { await wait(600 + Math.random() * 1200); continue; }
      throw Object.assign(new Error(READS.has(action) ? '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.' : '처리 결과를 확인하지 못했습니다. 화면을 새로 고쳐 확인해 주세요.'), { status: 0 });
    }
    if (!READS.has(action)) try { localStorage.setItem(CHANGED, Date.now()); } catch { /* 저장하지 못하면 다음에 새로 받습니다 */ }
    if (data.error) throw Object.assign(new Error(data.error), { status: data.status });
    return data;
  }
}

// ---------- 사진 ----------
// 여러 장을 묶어 받고, 자동 접속 기기에는 한 번 받은 사진을 보관해 다시 받지 않습니다.
const photos = new Map();
let oneByOne = false, noSmalls = false;
const openBox = async () => (!preview && !onAdminPage && localStorage.getItem(KEY) && 'caches' in window ? caches.open(PHOTOS) : null);
const boxKey = (id) => new URL(`photo/${id}`, location.href).href, smallKey = (id) => new URL(`small/${id}`, location.href).href;
// 거의 동시에 들어온 요청을 size()장씩 묶어, 한 번에 세 묶음까지만 보냅니다.
function queue(size, get) {
  const waiting = [];
  let running = 0, timer = 0;
  const pump = () => {
    timer = 0;
    while (running < 3 && waiting.length) {
      const jobs = waiting.splice(0, size());
      running++;
      get(jobs.map((j) => j.id)).then((got) => jobs.forEach((j) => (got[j.id] ? j.done(got[j.id]) : j.fail(new Error('사진 없음')))), (e) => jobs.forEach((j) => j.fail(e)))
        .finally(() => { running--; pump(); });
    }
  };
  return (id) => new Promise((done, fail) => { waiting.push({ id, done, fail }); timer ||= setTimeout(pump, 30); });
}
const askPhoto = queue(() => (oneByOne ? 1 : 4), async (ids) => {
  if (!oneByOne) {
    try { return (await api('/api/photos', { ids })).photos; } catch (e) { if (e.status !== 404) throw e; oneByOne = true; } // 서버 코드가 예전 것이면 한 장씩
  }
  const got = {};
  for (const id of ids) try { got[id] = (await api('/api/photo', { id })).data; } catch { /* 빈 자리로 둡니다 */ }
  return got;
});
const askSmall = queue(() => 20, async (ids) => (await api('/api/smalls', { ids })).photos);
export async function getPhoto(id) {
  const box = await openBox().catch(() => null), saved = await box?.match(boxKey(id)).catch(() => null);
  if (saved) return saved.text();
  const data = await askPhoto(id);
  if (box && session.token) box.put(boxKey(id), new Response(data)).catch(() => {});
  return data;
}
export async function loadPhoto(img, id) {
  if (!photos.has(id)) photos.set(id, getPhoto(id));
  try { img.src = await photos.get(id); } catch { photos.delete(id); /* 사진 자리는 비워 둡니다 */ }
}

// 목록에는 작게 줄인 사진을 씁니다. 한 번 줄인 것은 로그인 정보와 같은 기간만 보관해, 다시 들어오면 서버를 거치지 않고 바로 보여 줍니다.
async function savedSmall(id) {
  if (preview) return '';
  const box = await openBox().catch(() => null);
  if (!box) return sessionStorage.getItem(SMALL + id) || '';
  return (await box.match(smallKey(id)).catch(() => null))?.text() || '';
}
async function keepSmall(id, small) {
  if (preview || onAdminPage || !session.token) return;
  const box = await openBox().catch(() => null);
  if (box) box.put(smallKey(id), new Response(small)).catch(() => {});
  else try { sessionStorage.setItem(SMALL + id, small); } catch { /* 저장 공간이 부족하면 건너뜁니다 */ }
}
// 서버에 작은 사진이 없거나 서버 코드가 예전 것이면 빈 값을 돌려줍니다.
async function serverSmall(id) {
  if (noSmalls) return '';
  try {
    const small = await askSmall(id);
    keepSmall(id, small);
    return small;
  } catch (e) {
    if (e.status === 404) noSmalls = true; else if (e.status !== undefined) throw e;
    return '';
  }
}
export async function shrinkSmall(full) {
  const img = new Image();
  img.src = full;
  await img.decode();
  const canvas = document.createElement('canvas');
  for (let side = 480, quality = 0.72; ; side *= 0.8, quality = 0.65) { // 서버가 받는 크기(9만 글자)에 들 때까지 줄입니다
    const scale = Math.min(1, side / Math.min(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const small = canvas.toDataURL('image/jpeg', quality);
    if (small.length <= 90000 || side < 100) return small;
  }
}
async function makeSmall(id) { // 원본을 받아 이 기기에서 줄입니다
  if (!photos.has(id)) photos.set(id, getPhoto(id));
  let full;
  try { full = await photos.get(id); } catch (e) { photos.delete(id); throw e; }
  try {
    const small = await shrinkSmall(full);
    keepSmall(id, small);
    return small;
  } catch { return full; }
}
export async function loadSmall(img, id) {
  try { img.src = (await savedSmall(id)) || (await serverSmall(id)) || (await makeSmall(id)); } catch { /* 사진 자리는 비워 둡니다 */ }
}
// 첫 화면이 한가할 때 추억의 앞쪽 작은 사진을 한 번에 받아 둡니다. 이미 받은 사진은 건너뜁니다.
export function warmPhotos(ids) {
  if (navigator.connection?.saveData) return;
  setTimeout(() => { for (const id of ids) savedSmall(id).then((s) => s || serverSmall(id)).catch(() => {}); }, 1500);
}
export async function keepOnly(ids) { // 숨기거나 지운 사진은 기기에서도 지웁니다
  const small = new Set(ids.map((id) => SMALL + id));
  for (const k of smallKeys()) if (!small.has(k)) sessionStorage.removeItem(k);
  try {
    const box = await openBox(), keep = new Set(ids.flatMap((id) => [boxKey(id), smallKey(id)]));
    for (const r of (await box?.keys()) || []) if (!keep.has(r.url)) box.delete(r);
  } catch { /* 다음에 다시 */ }
}

let toastTimer;
export function toast(message) {
  $('.toast')?.remove();
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(el('div', { class: 'toast', role: 'status' }, message)); // 열린 창이 있으면 그 위에 보이게 합니다
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('.toast')?.remove(), 4000);
}

export function dialog(title, content, { wide, onclose } = {}) {
  const d = el('dialog', { class: wide ? 'wide' : null }, el('h2', {}, title), content);
  d.addEventListener('close', () => { const t = d.querySelector('.toast'); if (t) document.body.append(t); d.remove(); onclose?.(); });
  document.body.append(d);
  d.showModal();
  return d;
}

// 링크 묶음의 색. 관리자가 고르지 않은 묶음은 놓인 순서대로 색이 정해집니다. 모양은 style.css의 [data-color]
export const COLORS = [['sage', '연두'], ['sky', '하늘'], ['butter', '노랑'], ['rose', '분홍'], ['lilac', '보라'], ['mint', '민트'], ['peach', '살구'], ['sand', '모래']];
export const colorOf = (g, i) => (COLORS.some(([k]) => k === g.color) ? g.color : COLORS[i % COLORS.length][0]);

// 화면을 오래 두었다가 돌아오면 새 내용을 받습니다.
export function onReturn(run, minutes = 10) {
  let left = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) left = Date.now();
    else if (left && Date.now() - left > minutes * 60000 && !$('dialog[open]')) { left = 0; run(); }
  });
}

// 관리자 화면에서 바꾼 화면 글자. 비어 있으면 화면 파일에 적힌 기본 글자를 그대로 둡니다.
const SITE = 'deobureosup-site', OLD = { memories: '더불어' + ' 추억', tools: '업무' + ' 도구', drawer: '나눔' + ' 서랍' }; // 띄어 쓰던 예전 이름이 저장되어 있으면 새 이름으로 보여 줍니다
// 길잡이는 관리자가 늘 보이게 하지 않으면 2·3·8·9월에만 나옵니다(한국 시각). 달은 서버의 startShown과 같아야 합니다
export const startOn = (site) => site?.guide?.start === 'on' || (site?.guide?.start === 'auto' && [2, 3, 8, 9].includes(new Date(Date.now() + 9 * 36e5).getUTCMonth() + 1));
export function dressSite(site) {
  if (site && !preview) try { localStorage.setItem(SITE, JSON.stringify(site)); } catch { /* 다음에 다시 */ }
  if (!site) try { site = JSON.parse(localStorage.getItem(SITE)); } catch { /* 기본 글자 */ }
  for (const n of document.querySelectorAll('[data-site]')) { n.dataset.first ??= n.textContent; const k = n.dataset.site, v = site?.[k]; n.textContent = v && v !== OLD[k] ? v : n.dataset.first; }
  const off = (site?.menuHide || '').split(',');
  for (const n of document.querySelectorAll('[data-menu]')) n.hidden = off.includes(n.dataset.menu); // 관리자가 숨긴 메뉴
  for (const n of document.querySelectorAll('[data-drawer]')) n.hidden = !!site?.drawerHide; // 관리자가 나눔서랍을 숨겼을 때
  // 위급: 관리자가 켠 뒤에 나옵니다
  for (const n of document.querySelectorAll('[data-guide]')) n.hidden = site?.guide?.urgent !== true;
  document.dispatchEvent(new CustomEvent('site-season', { detail: site || {} })); // forest.js가 받습니다
}

// 메인과 추억 화면의 '내 계정'
export function setupAccount(me) {
  const button = $('#account');
  button.textContent = me.name;
  if (preview) { button.disabled = true; $('.admin-link').hidden = true; for (const a of document.querySelectorAll('a[data-page]')) a.search = previewQuery; return; }
  button.onclick = () => {
    const error = el('p', { class: 'error', role: 'alert', hidden: true }), submit = el('button', { class: 'btn main' }, 'PIN 바꾸기');
    const pin = (label, name, auto) => el('label', { class: 'field' }, el('span', {}, label), el('input', { name, class: 'pin', type: 'password', inputmode: 'numeric', maxlength: 6, pattern: '\\d{6}', required: true, autocomplete: auto }));
    const install = el('button', { type: 'button', class: 'btn account-install', hidden: true }, '앱 설치');
    const form = el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        const f = new FormData(form);
        error.hidden = true;
        submit.disabled = true;
        try {
          if (f.get('newPin') !== f.get('again')) throw new Error('새 PIN이 서로 다릅니다.');
          await api('/api/pin', { pin: f.get('pin'), newPin: f.get('newPin') });
          d.close();
          toast('PIN을 바꿨습니다. 다른 기기에서는 다시 로그인해야 합니다.');
        } catch (err) { error.textContent = err.message; error.hidden = false; } finally { submit.disabled = false; }
      },
    },
    el('p', { class: 'hint' }, 'PIN을 바꾸면 다른 기기의 자동 접속이 모두 해제됩니다.'),
    pin('현재 PIN', 'pin', 'current-password'), pin('새 PIN', 'newPin', 'new-password'), pin('새 PIN 다시 입력', 'again', 'new-password'), error,
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'btn danger left', onclick: async () => { try { await api('/api/logout'); session.clear(); location.href = 'login.html'; } catch (err) { toast(err.message); } } }, '이 기기에서 로그아웃'),
      el('button', { type: 'button', class: 'btn', onclick: () => d.close() }, '닫기'), submit), install);
    const d = dialog(`${me.name} 님`, form);
    document.dispatchEvent(new CustomEvent('install-button', { detail: install })); // install.js가 받습니다
  };
}

export async function loadView(path, body) {
  const leave = () => { if (preview) admin.token = ''; else session.clear(); location.replace(preview ? 'admin.html' : 'login.html'); return new Promise(() => {}); };
  if (!(preview ? admin.token : session.token)) return leave();
  try { return await api(path, body); } catch (e) {
    if (e.status === 401) return leave();
    throw e;
  }
}

// ---------- 학번 ----------
// 화면과 엑셀에서는 네 자리(1829)로 쓰고, 서버에는 예전처럼 다섯 자리(10829)로 둡니다. 이미 올린 초안과 끊어지지 않게 하려는 것입니다
export const shortNo = (v) => String(v).replace(/^([1-3])0([1-9]\d{2})$/, '$1$2');
export const longNo = (v) => String(v).trim().replace(/^([1-3])([1-9](?:0[1-9]|[1-4]\d))$/, (_, g, rest) => `${g}0${rest}`);
// 만족도 결과 한 건을 표로 그립니다. 관리자 화면과 교직원 화면이 함께 씁니다
export function surveyTable(s) {
  const n = (x) => x.counts.reduce((a, b) => a + b, 0), mean = (x) => x.counts.reduce((a, c, i) => a + c * (5 - i), 0) / n(x), two = (v) => (Math.round(v * 100 + 1e-6) / 100).toFixed(2);
  return el('div', { class: 'scroll' }, el('table', { class: 'survey-table' }, el('thead', {}, el('tr', {}, ['구분', '문항', '5점', '4점', '3점', '2점', '1점', '평균'].map((h) => el('th', {}, h)))),
    el('tbody', {}, s.items.map((x) => el('tr', {}, el('td', {}, x.group), el('td', {}, x.q), x.counts.map((c) => el('td', {}, `${c}명 (${((c / n(x)) * 100).toFixed(1)}%)`)), el('td', {}, el('b', {}, two(mean(x)))))))));
}

// ---------- 화면 파일 보관 ----------
// 화면 파일을 기기에 받아 두어 다음에 들어올 때 바로 엽니다(sw.js). 첫 화면을 그리는 일을 늦추지 않게 다 열린 뒤에 시작합니다.
if (window.top === window && 'serviceWorker' in navigator) {
  const keep = () => navigator.serviceWorker.register(new URL('../sw.js', import.meta.url).href).catch(() => {});
  if (document.readyState === 'complete') keep(); else addEventListener('load', keep, { once: true });
  // 앱으로 설치한 기기에서는 저장 공간이 부족해도 먼저 지우지 않게 부탁합니다
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) navigator.storage?.persist?.().catch(() => {});
}
