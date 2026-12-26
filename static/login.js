import { $, api, dressSite, session } from './common.js?v=20261226b';

if (session.token) location.replace('index.html');

dressSite();
const form = $('form'), error = $('#error'), first = $('#first'), second = $('#second'), button = $('form button');
const show = (message) => { error.textContent = message; error.hidden = !message; };

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  show('');
  const body = { name: form.elements.name.value, pin: form.pin.value, remember: form.remember.checked };
  if (!second.hidden) {
    if (form.newPin.value !== form.again.value) return show('새 PIN이 서로 다릅니다.');
    body.newPin = form.newPin.value;
  }
  button.disabled = true;
  button.textContent = '확인하는 중…';
  try {
    const res = await api('/api/login', body);
    if (res.needNewPin) {
      first.hidden = true;
      second.hidden = false;
      form.newPin.required = form.again.required = true;
      form.newPin.focus();
    } else {
      session.save(res.token, form.remember.checked);
      if (res.home) session.lastHome = res.home;
      location.replace('index.html');
    }
  } catch (err) { show(err.message); } finally {
    button.disabled = false;
    button.textContent = second.hidden ? '들어가기' : '등록하고 시작하기';
  }
});
