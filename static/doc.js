// 휴대폰과 태블릿에서 구글 문서의 정해진 탭을 보여 줍니다. 주소는 home.js의 linkTo가 만듭니다.
// 구글 문서 번호와 탭 번호만 받으므로 다른 사이트는 이 화면에 띄울 수 없습니다.
const $ = (id) => document.getElementById(id);

if (new URLSearchParams(location.search).get('preview') === '1') $('back').href = 'index.html?preview=1';

// 폭이 넓은 달력은 좁은 화면에서 왼쪽 요일이 잘립니다. 그래서 '전체 폭'에서는 문서를 넓게 편 뒤 화면에 맞춰 줄입니다.
// 일정표는 처음부터 전체 폭으로, 다른 문서는 글자가 큰 쪽으로 엽니다. 넓은 태블릿은 늘 전체 폭입니다.
const FULL = 960;
let whole = false;
function fit() {
  const frame = document.querySelector('iframe');
  if (!frame) return;
  const box = frame.parentElement, wide = box.clientWidth, roomy = wide >= 700;
  const scale = whole || roomy ? Math.min(1, wide / FULL) : 1;
  frame.style.width = `${wide / scale}px`;
  frame.style.height = `${box.clientHeight / scale}px`;
  frame.style.transform = scale < 1 ? `scale(${scale})` : '';
  $('size').hidden = roomy;
  $('size').textContent = whole ? '글자 크게' : '전체 폭';
}
$('size').onclick = () => { whole = !whole; fit(); };
addEventListener('resize', fit);

function show() {
  const want = new URLSearchParams(location.hash.slice(1)), id = want.get('d') || '', tab = want.get('tab') || '';
  const old = document.querySelector('iframe');
  if (old) old.remove();
  if (!/^[\w-]{20,}$/.test(id) || !/^t\.[\w.-]+$/.test(tab)) {
    $('note').textContent = '문서 주소가 올바르지 않습니다. 첫 화면에서 다시 눌러 주세요.';
    $('open').hidden = $('size').hidden = true;
    return;
  }
  const name = want.get('name') || '문서 보기';
  document.title = name;
  $('name').textContent = name;
  // mobilebasic 주소를 처음부터 쓰면 구글이 탭 번호를 지우지 않습니다.
  const url = `https://docs.google.com/document/d/${id}/mobilebasic?tab=${encodeURIComponent(tab)}`;
  $('open').href = url;
  $('open').hidden = false;
  const frame = document.createElement('iframe');
  frame.title = name;
  frame.src = url;
  document.querySelector('.doc-body').append(frame);
  whole = /일정|달력|시간표/.test(name);
  fit();
}
show();
addEventListener('hashchange', show);
