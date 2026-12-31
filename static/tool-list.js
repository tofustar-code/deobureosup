// 업무 도구의 처음 값. 업무 도구 화면(tools.js), 가정통신문(letter.js), 관리자 화면(admin-share.js)이 함께 씁니다.
// 이름, 설명, 보이기, 외부 도구, 가정통신문 인사는 관리자 화면의 '업무 도구' 탭에서 바꿉니다. 이 파일을 고칠 일은 새 도구를 만들었을 때뿐입니다.
export const BUILT = [
  { id: 'record', name: '학교생활기록부 점검', hint: '나이스 엑셀이나 PDF를 올리면 고칠 곳을 찾아 줍니다.', url: 'https://tofustar-code.github.io/record-check/', color: 'sage' },
  { id: 'letter', name: '가정통신문 초안', hint: '행사명, 날짜, 장소를 적으면 본교 양식의 한글 파일로 만듭니다.', url: 'tools/letter.html', color: 'butter' },
  { id: 'survey', name: '설문 결과 정리', hint: '만족도 설문 엑셀을 올리면 문항별 표와 의견 묶음으로 정리합니다.', url: 'tools/survey.html', color: 'sky' },
  { id: 'event', name: '행사 점검표', hint: '행사 이름과 날짜를 적으면 준비부터 정리까지 할 일을 만들어 줍니다.', url: 'tools/event.html', color: 'mint' },
  { id: 'count', name: '글자 수 세기', hint: '생활기록부에 넣을 글의 글자 수와 바이트를 셉니다.', url: 'tools/count.html', color: 'lilac' },
];
export const OUTSIDE = [
  { id: 'factory', name: '생기부 공장', hint: '관찰한 내용을 적으면 생활기록부용 AI 명령문을 만들어 줍니다.', url: 'https://hirame-ki.netlify.app/student-record/', color: 'rose' },
  { id: 'lesson', name: '수업 공장 Ver.5', hint: '수업 내용을 적으면 수업 자료용 AI 명령문을 만들어 줍니다.', url: 'https://hirame-ki.netlify.app/', color: 'lilac' },
  { id: 'card', name: '카드뉴스 & 인포그래픽 스튜디오', hint: '주제와 디자인을 고르면 AI에게 보낼 제작 요청문을 만들어 줍니다.', url: 'https://kimju.kr/card/', color: 'mint' },
  { id: 'quiz', name: '왓퀴즈', hint: '생기부, 수업 자료, 채점을 돕는 교사용 AI 도구입니다.', url: 'https://whatquiz.co.kr/home', color: 'peach' },
  { id: 'forms', name: '양식 그대로', hint: '한글, PDF, 엑셀 양식을 모양 그대로 작성하고 서명합니다.', url: 'https://school.sciencessaem.com/forms/', color: 'sand' },
];
// 가정통신문: 보내는 이와 보내는 달에 맞춘 인사(1월부터)
export const FROM = '천안서여자중학교장';
export const HELLO = ['희망찬 새해를 맞아', '새봄을 기다리는 2월,', '새 학년이 시작되는 3월,', '꽃이 피어나는 4월,', '푸르름이 더해 가는 5월,', '초록이 짙어지는 6월,', '무더위가 시작되는 7월,', '늦더위가 이어지는 8월,', '선선한 바람이 부는 9월,', '단풍이 물드는 10월,', '가을이 깊어 가는 11월,', '한 해를 마무리하는 12월,'];
