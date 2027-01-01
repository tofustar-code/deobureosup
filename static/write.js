// 부서 글쓰기: 담당자가 우리 부서의 공지사항과 링크를 바로 올립니다. 누가 쓸 수 있는지는 서버가 다시 확인합니다.
import { api, dialog, el, toast } from './common.js?v=20270101f';
import { addDay, sayDay } from './days.js?v=20270101f';

export async function openWrite(changed) {
  let data = await api('/api/write');
  const box = el('div'), d = dialog(`${data.dept} 부서 글쓰기`, box, { wide: true });
  const button = (label, onclick, cls = '') => el('button', { type: 'button', class: `btn ${cls}`, onclick }, label);
  const field = (label, name, value = '', props = {}, hint) => el('label', { class: 'field' }, el('span', {}, label), el('input', { name, value, ...props }), hint && el('small', {}, hint));
  const pick = (label, name, now, options) => el('label', { class: 'field' }, el('span', {}, label), el('select', { name }, options.map(([v, t]) => el('option', { value: v, selected: v === now }, t))));
  const groupName = (id) => data.groups.find((g) => g.id === id)?.name || '지금은 볼 수 없는 묶음';

  const row = (p) => {
    const over = p.kind === 'notice' && p.end < data.today, soon = p.kind === 'notice' && p.start > data.today;
    const info = p.kind === 'link' ? groupName(p.group) : over ? `${sayDay(p.end)}에 끝남` : `${soon ? `${sayDay(p.start)}부터 ` : ''}${sayDay(p.end)}까지`;
    return el('div', { class: `write-row ${over || p.hidden ? 'off' : ''}` }, el('div', {}, p.title, el('small', {}, [info, p.kind === 'notice' && (p.who === 'dept' ? '우리 부서만' : '모든 선생님'), p.name, p.hidden && '관리자가 숨김'].filter(Boolean).join(' · '))),
      button('고치기', () => form(p.kind, p), 'small'),
      button('지우기', async (e) => { if (!confirm(`'${p.title}'을(를) 지울까요? 되돌릴 수 없습니다.`)) return; const b = e.currentTarget; b.disabled = true; try { data = await api('/api/write/remove', { id: p.id }); list(); changed(); toast('지웠습니다.'); } catch (x) { toast(x.message); b.disabled = false; } }, 'small danger'));
  };
  const part = (kind, name, add, none) => { const all = data.posts.filter((p) => p.kind === kind); return el('section', { class: 'write-part' }, el('div', { class: 'write-head' }, el('h3', {}, name), button(add, () => form(kind), 'small main')), all.length ? all.map(row) : el('p', { class: 'hint' }, none)); };
  function list() {
    box.replaceChildren(el('p', { class: 'hint' }, '올리면 첫 화면에 바로 나옵니다. 같은 부서 담당자끼리 서로의 글을 고칠 수 있습니다. 학생 이름이나 연락처는 적지 마세요.'),
      part('notice', '공지사항', '공지 올리기', '올린 공지가 없습니다.'), part('link', '링크', '링크 올리기', '올린 링크가 없습니다.'),
      el('div', { class: 'actions' }, button('닫기', () => d.close())));
  }
  function form(kind, p) {
    if (kind === 'link' && !data.groups.length) return toast('링크를 넣을 수 있는 묶음이 없습니다. 관리자에게 말해 주세요.');
    const error = el('p', { class: 'error', role: 'alert', hidden: true }), submit = el('button', { class: 'btn main' }, p ? '저장' : '올리기'), last = addDay(data.today, data.days);
    const f = el('form', { onsubmit: async (e) => {
      e.preventDefault();
      error.hidden = true; submit.disabled = true;
      try { data = await api('/api/write/save', { ...Object.fromEntries(new FormData(f)), kind, id: p?.id }); list(); changed(); toast(p ? '고쳤습니다.' : '올렸습니다.'); } catch (x) { error.textContent = x.message; error.hidden = false; submit.disabled = false; }
    } }, el('h3', {}, kind === 'link' ? (p ? '링크 고치기' : '링크 올리기') : p ? '공지 고치기' : '공지 올리기'),
    ...(kind === 'link' ? [field('링크 이름', 'title', p?.title, { required: true, maxlength: 50 }), field('주소', 'url', p?.url, { type: 'url', required: true, placeholder: 'https://' }), pick('어느 묶음에 넣을까요?', 'group', p?.group, data.groups.map((g) => [g.id, g.name]))]
      : [field('제목', 'title', p?.title, { required: true, maxlength: 100 }), field('눌렀을 때 열 주소', 'url', p?.url, { type: 'url', placeholder: 'https://' }, '없으면 비워 두세요.'),
        el('div', { class: 'write-two' }, field('언제부터', 'start', p?.start, { type: 'date' }, '비우면 바로 보입니다.'), field('언제까지', 'end', p ? p.end : addDay(data.today, 14), { type: 'date', required: true, min: data.today, max: last })), pick('누구에게 보일까요?', 'who', p?.who || 'all', [['all', '모든 선생님'], ['dept', `${data.dept} 부서만`]])]),
    error, el('div', { class: 'actions' }, button('목록으로', list), submit));
    box.replaceChildren(f);
    f.querySelector('input').focus();
  }
  list();
}
