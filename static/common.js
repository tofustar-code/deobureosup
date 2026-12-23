// 모든 화면이 함께 쓰는 기능
import { SERVER } from './config.js';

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
const KEY = 'deobureosup-token', HOME = 'deobureosup-home', ADMIN = 'deobureosup-admin';
export const session = {
  get token() { return sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || ''; },
  save(token, keep) { this.clear(); (keep ? localStorage : sessionStorage).setItem(KEY, token); },
  clear() { for (const s of [localStorage, sessionStorage]) { s.removeItem(KEY); s.removeItem(HOME); } },
  // 메인 화면을 바로 보여 주려고 마지막 내용을 자동 접속 기기에만 보관합니다.
  get lastHome() { try { return JSON.parse(localStorage.getItem(HOME)); } catch { return null; } },
  set lastHome(data) { if (localStorage.getItem(KEY)) localStorage.setItem(HOME, JSON.stringify(data)); },
};
export const admin = {
  get token() { return sessionStorage.getItem(ADMIN) || ''; },
  set token(v) { if (v) sessionStorage.setItem(ADMIN, v); else sessionStorage.removeItem(ADMIN); },
};
export const preview = new URLSearchParams(location.search).get('preview') === '1';
const onAdminPage = /\/admin(\.html)?$/.test(location.pathname);

function deviceName() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? '아이폰' : /iPad/.test(ua) ? '아이패드' : /Android/.test(ua) ? '안드로이드' : /Windows/.test(ua) ? 'Windows PC' : /Mac OS/.test(ua) ? 'Mac' : '기타 기기';
  const app = /KAKAOTALK/i.test(ua) ? '카카오톡' : /Edg\//.test(ua) ? 'Edge' : /Whale\//.test(ua) ? '웨일' : /SamsungBrowser/.test(ua) ? '삼성 인터넷' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : /Firefox/.test(ua) ? 'Firefox' : '브라우저';
  return `${os} · ${app}`;
}

// ---------- 서버 요청 ----------
const READS = new Set(['home', 'memories', 'photo', 'admin/state', 'admin/users', 'admin/logs']);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function api(path, body = {}) {
  if (!SERVER) throw Object.assign(new Error('아직 설정이 끝나지 않았습니다. config.js에 구글 웹 앱 주소를 넣어 주세요.'), { status: 503 });
  const action = path.replace('/api/', ''), useAdmin = preview || onAdminPage;
  const payload = JSON.stringify({ action, body: { ...body, ...(preview ? { preview: true } : {}), ...(/login$/.test(action) ? { device: deviceName() } : {}) }, ...(useAdmin ? { admin: admin.token } : { token: session.token }) });
  // 구글 서버가 잠깐 바쁠 때를 대비해, 내용을 바꾸지 않는 요청만 다시 시도합니다.
  for (let left = READS.has(action) ? 2 : 0; ; left--) {
    let data;
    try {
      const res = await fetch(SERVER, { method: 'POST', body: payload, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', referrerPolicy: 'no-referrer' });
      data = await res.json();
    } catch {
      if (left > 0) { await wait(600 + Math.random() * 1200); continue; }
      throw Object.assign(new Error(READS.has(action) ? '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.' : '처리 결과를 확인하지 못했습니다. 화면을 새로 고쳐 확인해 주세요.'), { status: 0 });
    }
    if (data.error) throw Object.assign(new Error(data.error), { status: data.status });
    return data;
  }
}

let loading = 0;
const queue = [];
export async function loadPhoto(img, id) { // 한 번에 3장씩만 불러옵니다
  if (loading >= 3) await new Promise((r) => queue.push(r));
  loading++;
  try { img.src = (await api('/api/photo', { id })).data; } catch { /* 사진 자리는 비워 둡니다 */ } finally { loading--; queue.shift()?.(); }
}

let toastTimer;
export function toast(message) {
  $('.toast')?.remove();
  document.body.append(el('div', { class: 'toast', role: 'status' }, message));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('.toast')?.remove(), 4000);
}

export function dialog(title, content, { wide, onclose } = {}) {
  const d = el('dialog', { class: wide ? 'wide' : null }, el('h2', {}, title), content);
  d.addEventListener('close', () => { d.remove(); onclose?.(); });
  document.body.append(d);
  d.showModal();
  return d;
}

// 메인과 추억 화면의 '내 계정'
export function setupAccount(me) {
  const button = $('#account');
  button.textContent = me.name;
  if (preview) { button.disabled = true; $('.admin-link').hidden = true; for (const a of document.querySelectorAll('a[data-page]')) a.href += '?preview=1'; return; }
  button.onclick = () => {
    const error = el('p', { class: 'error', role: 'alert', hidden: true }), submit = el('button', { class: 'btn main' }, 'PIN 바꾸기');
    const pin = (label, name, auto) => el('label', { class: 'field' }, el('span', {}, label), el('input', { name, class: 'pin', type: 'password', inputmode: 'numeric', maxlength: 6, pattern: '\\d{6}', required: true, autocomplete: auto }));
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
      el('button', { type: 'button', class: 'btn', onclick: () => d.close() }, '닫기'), submit));
    const d = dialog(`${me.name} 님`, form);
  };
}

export async function loadView(path) {
  const leave = () => { if (preview) admin.token = ''; else session.clear(); location.replace(preview ? 'admin.html' : 'login.html'); return new Promise(() => {}); };
  if (!(preview ? admin.token : session.token)) return leave();
  try { return await api(path); } catch (e) {
    if (e.status === 401) return leave();
    throw e;
  }
}
