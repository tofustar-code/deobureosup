// 공지에서 고른 영상을 보여 줍니다. 로그인한 교직원에게만 서버가 영상 번호를 알려 주고, 게시 기간이 끝나면 알려 주지 않습니다.
import { $, el, loadView, preview } from './common.js?v=20270101g';

if (preview) $('#back').href = 'index.html?preview=1';
async function show() {
  const id = location.hash.slice(1);
  document.querySelector('iframe')?.remove();
  $('#open').hidden = true;
  $('#note').textContent = '영상을 불러오는 중입니다…';
  try {
    const v = await loadView('/api/video', { id });
    if (!/^[\w-]{10,}$/.test(v.file)) throw new Error('영상 주소가 올바르지 않습니다.');
    document.title = v.title;
    $('#name').textContent = v.title;
    $('#open').href = `https://drive.google.com/file/d/${v.file}/view`;
    $('#open').hidden = false;
    $('#note').textContent = `${+v.end.slice(5, 7)}월 ${+v.end.slice(8)}일까지 볼 수 있습니다. 재생되지 않으면 몇 분 뒤에 다시 열거나 '새 창'을 눌러 주세요.`;
    $('.video-body').prepend(el('iframe', { src: `https://drive.google.com/file/d/${v.file}/preview`, title: v.title, allow: 'autoplay; fullscreen', allowfullscreen: true }));
  } catch (e) { $('#name').textContent = '영상 보기'; $('#note').textContent = e.message; }
}
show();
addEventListener('hashchange', show);
