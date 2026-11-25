// 내 정보 수정(이름 · 이메일 · 연락처, 4-3) 폼 검사 — 화주 내 정보(MyInfoPage)와 기사 ProfileEditSection 이 같이 씀
// 검사 문구는 백엔드 MyInfoUpdateRequest 문구와 같게
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/ // 회원가입과 같은 식
const PHONE_RE = /^01\d-\d{3,4}-\d{4}$/

export const PROFILE_MSG = {
  nameEmpty: '이름을 입력해 주세요.',
  nameLong: '이름은 100자 이하로 입력해 주세요.',
  emailEmpty: '이메일을 입력해 주세요.',
  emailFormat: '이메일 형식이 올바르지 않습니다.',
  emailLong: '이메일은 255자 이하로 입력해 주세요.',
  phoneEmpty: '연락처를 입력해 주세요.',
  phoneFormat: '연락처는 010-1234-5678 형식으로 입력해 주세요.',
  saved: '내 정보가 수정되었습니다.',
  savedEmail: '내 정보가 수정되었습니다. 다음 로그인부터 바뀐 이메일로 로그인해 주세요.',
  // 번호나 이름이 바뀌면 서버가 본인인증을 초기화 (명의자 이름 = 회원 이름을 확인한 것이라)
  savedReverify: '내 정보가 수정되었습니다. 이름이나 연락처가 바뀌어서 본인인증을 다시 해야 해요.',
  reverifyHint: '바꾸면 본인인증을 다시 해야 해요.',
  // 이메일 · 이름 · 연락처 중 하나라도 바꾸면 현재 비밀번호 확인 (서버 UserServiceImpl.updateMe 와 같은 문구)
  passwordEmpty: '이메일을 바꾸려면 현재 비밀번호를 입력해 주세요.',
  passwordEmptyInfo: '이름이나 연락처를 바꾸려면 현재 비밀번호를 입력해 주세요.',
  passwordHint: '계정 정보가 바뀌므로 현재 비밀번호를 한 번 더 확인해요.',
}

// 저장하려는 값이 지금 내 정보와 다른지. changed 면 현재 비밀번호 칸이 필요함
export function profileChange(me, { name, email, phone }) {
  const emailChanged = email !== (me.email ?? '')
  const changed = emailChanged || name !== (me.name ?? '') || phone !== (me.phone ?? '')
  return { changed, emailChanged }
}

// 화면 순서대로 검사 (객체 순서 = 칸 순서 → 첫 오류 칸에 포커스)
// needPassword: 무엇이든 바꾸는 중이면 true → 맨 아래 현재 비밀번호 칸도 검사. emailChanged 면 이메일 문구로
export function validateProfile({ name, email, phone, currentPassword }, { needPassword = false, emailChanged = false } = {}) {
  const errs = {}
  if (!name) errs.name = PROFILE_MSG.nameEmpty
  else if (name.length > 100) errs.name = PROFILE_MSG.nameLong
  if (!email) errs.email = PROFILE_MSG.emailEmpty
  else if (email.length > 255) errs.email = PROFILE_MSG.emailLong
  else if (!EMAIL_RE.test(email)) errs.email = PROFILE_MSG.emailFormat
  if (!phone) errs.phone = PROFILE_MSG.phoneEmpty
  else if (!PHONE_RE.test(phone)) errs.phone = PROFILE_MSG.phoneFormat
  if (needPassword && !currentPassword) {
    errs.currentPassword = emailChanged ? PROFILE_MSG.passwordEmpty : PROFILE_MSG.passwordEmptyInfo
  }
  return errs
}

// 서버는 칸 이름 없이 문구만 보냄 → 문구 속 단어로 칸을 찾음 (못 찾으면 undefined → 위 Alert)
// 비밀번호를 먼저 봄: "이메일을 바꾸려면 현재 비밀번호를…" 은 비밀번호 칸 오류
const SERVER_FIELD = [
  ['currentPassword', '비밀번호'],
  ['email', '이메일'],
  ['phone', '연락처'],
  ['name', '이름'],
]
export const profileFieldOf = (message) => SERVER_FIELD.find(([, word]) => message.includes(word))?.[0]

// 저장 뒤 안내 문구: 본인인증이 풀렸으면 그 안내가 먼저
export function savedMessage(before, after) {
  if (before.phoneVerified && !after.phoneVerified) return PROFILE_MSG.savedReverify
  return after.email !== before.email ? PROFILE_MSG.savedEmail : PROFILE_MSG.saved
}
