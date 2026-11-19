// 신고 사유 (서버 reasonCode). 문구는 docs/테스트/신고_제재_API.md 값 목록과 같음
const LABEL = {
  NO_SHOW: '약속한 곳에 오지 않음 · 연락 안 됨',
  LATE: '많이 늦음',
  CARGO_DAMAGE: '화물이 부서짐 · 없어짐',
  WRONG_INFO: '요청 내용과 실제가 다름 (화물 · 무게 · 작업)',
  PAYMENT: '운임 · 정산 문제',
  ABUSE: '욕설 · 부적절한 행동',
  OTHER: '기타',
}

// 보여 주는 순서: 그 역할에서 자주 있는 사유를 위로 (서버는 어느 쪽이 보내도 받음)
const ORDER = {
  COMPANY: ['NO_SHOW', 'LATE', 'CARGO_DAMAGE', 'ABUSE', 'WRONG_INFO', 'PAYMENT', 'OTHER'],
  DRIVER: ['NO_SHOW', 'WRONG_INFO', 'PAYMENT', 'ABUSE', 'LATE', 'CARGO_DAMAGE', 'OTHER'],
}

export const reasonOptions = (role) => (ORDER[role] ?? ORDER.COMPANY).map((value) => ({ value, label: LABEL[value] }))

export const DESC_MIN = 10
export const DESC_MAX = 1000 // 서버와 같은 한도 (앞뒤 공백을 뺀 글자 수)
