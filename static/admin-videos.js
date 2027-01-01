// 관리자 화면의 '영상' 탭: 영상 올리기, 게시 기간 바꾸기, 삭제. 원본은 구글 드라이브에 저장되고, 기간이 끝나면 서버가 원본까지 지웁니다.
// 다른 공지와 달리 '게시'를 누르지 않아도 바로 교직원 화면에 나갑니다.
import { $, dialog, el, toast } from './common.js?v=20270101e';

const DAY = 864e5, PLACES = [['main', '주요공지'], ['board', '공지사항']];
const size = (n) => (n >= 2 ** 30 ? `${(n / 2 ** 30).toFixed(1)}GB` : `${Math.max(0.1, n / 2 ** 20).toFixed(n < 2 ** 20 * 10 ? 1 : 0)}MB`);
const later = (date, days) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
let kit = null;

export async function videosTab(given) {
  kit = given;
  const data = await kit.call('/api/admin/videos').catch((e) => { throw e.status === 404 ? new Error('서버 코드가 예전 것입니다. 새 서버 코드를 먼저 배포해 주세요.') : e; });
  if (kit.open()) draw(data);
}
const redraw = (data) => { if (kit.open()) draw(data); };

function left(v, data) {
  const ms = v.until - data.now;
  if (v.failed) return ['삭제 다시 시도 예정', 'bad'];
  if (ms <= 0) return ['게시 종료, 삭제 대기', 'bad'];
  if (v.start > data.today) return [`${v.start}부터 게시`, ''];
  if (ms < DAY) return [ms < 36e5 ? `${Math.ceil(ms / 6e4)}분 남음` : `오늘까지(${Math.ceil(ms / 36e5)}시간 남음)`, 'warn'];
  const days = Math.ceil(ms / DAY);
  return [`${days}일 남음`, days <= 3 ? 'warn' : ''];
}

function draw(data) {
  const { button, attempt } = kit, { used, limit } = data.quota, free = limit - used;
  const erase = (v) => attempt(async () => {
    if (!confirm(`'${v.title}' 영상을 지울까요? 공지에서 바로 내려가고 구글 드라이브의 원본도 지워집니다. 되돌릴 수 없습니다.`)) return;
    const out = await kit.call('/api/admin/video/remove', { id: v.id });
    redraw(out);
    toast(out.kept ? '공지에서는 내렸지만 원본을 지우지 못했습니다. 내일 새벽에 다시 지웁니다.' : '공지와 원본을 지웠습니다.');
  });
  const row = (v) => {
    const [text, cls] = left(v, data), over = v.failed || v.until <= data.now;
    return el('div', { class: 'video-row' },
      el('div', { class: 'video-what' }, el('strong', {}, v.title), el('small', {}, `${PLACES.find(([k]) => k === v.place)[1]} · ${v.start} ~ ${v.end} · ${size(v.size)}`)),
      el('span', { class: `status ${cls}` }, text),
      el('div', { class: 'video-do' }, !over && el('a', { class: 'btn', href: `https://drive.google.com/file/d/${v.file}/view`, target: '_blank', rel: 'noopener noreferrer' }, '보기'), !over && button('기간·수정', () => edit(v, data)), button('삭제', erase(v), 'danger')));
  };
  $('#view').replaceChildren(
    ...(data.auto ? [] : [el('section', { class: 'panel' }, el('p', { class: 'error' }, '자동 삭제가 꺼져 있습니다. Apps Script에서 setup을 한 번 실행해 주세요.'))]),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, `영상 ${data.videos.length}개`), button('영상 올리기', () => add(data), 'main')),
      el('p', { class: 'hint' }, '올리면 게시를 누르지 않아도 고른 자리에 바로 나옵니다. 기간이 끝나면 공지에서 바로 내려가고, 다음 날 새벽에 원본까지 지워집니다. 원본은 PC에 따로 보관해 주세요.'),
      data.videos.length ? data.videos.map(row) : el('p', { class: 'hint' }, '등록된 영상이 없습니다.')),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '구글 드라이브 용량')),
      limit > 0 && el('progress', { class: 'video-bar', max: limit, value: used, 'aria-label': '사용한 용량' }),
      el('p', { class: 'hint' }, limit > 0 ? `${size(limit)} 가운데 ${size(used)}를 썼고 ${size(Math.max(0, free))} 남았습니다. Gmail과 구글 포토도 이 용량을 함께 씁니다.` : `${size(used)}를 썼습니다.`)));
}

// 올리기와 수정이 함께 쓰는 입력 칸
function fields(v, data) {
  return [
    kit.field('제목', 'title', v?.title, { required: true, maxlength: 100 }, '공지에 이 제목이 나옵니다.'),
    kit.field('게시할 자리', 'place', v?.place || 'main', { options: PLACES }),
    kit.field('게시 시작일', 'start', v?.start || data.today, { type: 'date', required: true }),
    kit.field('게시 종료일', 'end', v?.end || later(data.today, 14), { type: 'date', required: true, min: data.today }, '이날 밤 12시까지 보입니다.'),
  ];
}
function edit(v, data) {
  kit.editor('영상 공지 수정', fields(v, data), async (f) => { redraw(await kit.call('/api/admin/video/edit', { id: v.id, ...f })); toast('바꿨습니다.'); });
}

const base64 = (blob) => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => fail(new Error('파일을 읽지 못했습니다.')); r.readAsDataURL(blob); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// 조각을 차례로 보냅니다. 연결이 끊기면 서버에 어디까지 받았는지 묻고 이어서 보냅니다.
async function send(file, info, progress, stopped) {
  const { id, chunk } = await kit.call('/api/admin/video/start', { ...info, name: file.name, type: file.type, size: file.size });
  for (let at = 0, misses = 0, ask = false; ;) {
    if (stopped()) throw new Error('올리기를 멈췄습니다.');
    try {
      const res = ask ? await kit.call('/api/admin/video/resume', { id }) : await kit.call('/api/admin/video/chunk', { id, start: at, data: await base64(file.slice(at, at + chunk)) });
      if (res.done) return progress(file.size);
      if (res.next > at) misses = 0; else if (!ask && ++misses > 5) throw new Error('영상이 올라가지 않습니다. 잠시 뒤에 다시 해 주세요.');
      at = res.next; ask = false;
      progress(at);
    } catch (e) {
      if ((e.status > 0 && e.status < 500) || e.status === undefined || ++misses > 5) throw e;
      ask = true;
      await wait(1500 * misses);
    }
  }
}

function add(data) {
  let busy = false, stop = false;
  const file = el('input', { type: 'file', accept: 'video/*', required: true, onchange: () => { const f = file.files[0], t = form.elements.title; if (f && !t.value) t.value = f.name.replace(/\.[^.]+$/, '').slice(0, 100); } });
  const error = el('p', { class: 'error', role: 'alert', hidden: true }), bar = el('progress', { class: 'video-bar', max: 1, hidden: true, 'aria-label': '올린 정도' }), note = el('p', { class: 'hint', role: 'status', hidden: true });
  const submit = el('button', { class: 'btn main' }, '올리고 게시'), cancel = el('button', { type: 'button', class: 'btn', onclick: () => { if (!busy) return d.close(); stop = true; cancel.disabled = true; } }, '취소');
  const trial = el('input', { type: 'checkbox', name: 'trial', onchange: () => { for (const n of ['start', 'end']) form.elements[n].disabled = trial.checked; } });
  const box = el('fieldset', { class: 'video-form' }, el('label', { class: 'field' }, el('span', {}, '영상 파일'), file, el('small', {}, `MP4를 권합니다. 1GB까지 올릴 수 있습니다.`)), fields(null, data),
    el('label', { class: 'check' }, trial, el('span', {}, '시험용: 10분 뒤에 끝내기', el('small', {}, '자동 삭제를 확인할 때만 씁니다.'))));
  const form = el('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      const f = file.files[0], info = { ...Object.fromEntries(new FormData(form)), trial: trial.checked }, began = Date.now();
      error.hidden = true;
      if (!/^video\//.test(f.type)) { error.textContent = '영상 파일이 아닙니다. MP4 파일을 골라 주세요.'; error.hidden = false; return; }
      if (f.size > data.max) { error.textContent = `파일이 ${size(f.size)}입니다. 1GB까지 올릴 수 있으니 화질이나 길이를 줄여 주세요.`; error.hidden = false; return; }
      if (data.quota.limit && f.size > data.quota.limit - data.quota.used) { error.textContent = `파일이 ${size(f.size)}인데 드라이브에 ${size(Math.max(0, data.quota.limit - data.quota.used))} 남았습니다. 지난 영상을 지우거나 드라이브를 정리해 주세요.`; error.hidden = false; return; }
      busy = true; stop = false; box.disabled = submit.disabled = true;
      bar.hidden = note.hidden = false; bar.value = 0; note.textContent = '올릴 준비를 하고 있습니다…';
      const progress = (n) => {
        bar.value = n / f.size;
        const rest = n ? ((Date.now() - began) / n) * (f.size - n) : 0;
        note.textContent = `${Math.floor((n / f.size) * 100)}% 올렸습니다(${size(n)} / ${size(f.size)}).${rest > 5000 ? ` 약 ${rest < 9e4 ? `${Math.ceil(rest / 1000)}초` : `${Math.ceil(rest / 6e4)}분`} 남았습니다.` : ''} 이 창을 닫지 마세요.`;
      };
      try {
        await send(f, info, progress, () => stop);
        busy = false; d.close();
        toast('올리고 게시했습니다. 구글이 영상을 준비하는 동안 몇 분은 재생되지 않을 수 있습니다.');
        kit.attempt(() => videosTab(kit))();
      } catch (err) {
        busy = false; box.disabled = submit.disabled = cancel.disabled = false; bar.hidden = note.hidden = true;
        error.textContent = err.message; error.hidden = false;
      }
    },
  }, box, bar, note, error, el('p', { class: 'hint' }, '학생 얼굴이 나오면 촬영과 게시에 동의받은 범위인지 먼저 확인해 주세요. 영상 주소를 받은 사람은 로그인하지 않아도 볼 수 있습니다.'), el('div', { class: 'actions' }, cancel, submit));
  const guard = (e) => { if (busy) e.preventDefault(); };
  addEventListener('beforeunload', guard);
  const d = dialog('영상 올리기', form, { onclose: () => { stop = true; removeEventListener('beforeunload', guard); } });
  d.addEventListener('cancel', guard); // 올리는 중에 Esc를 눌러도 닫히지 않게 합니다
}
