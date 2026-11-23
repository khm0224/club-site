/*
 * 화주 회사 차량 화면(목록 · 상세 · 등록)이 같이 쓰는 이름 · 문구
 * 차량 상태는 운송 상태가 아니라서 색 없이 회색 칩 (OfficeParts NeutralChip). 미승인만 주황 글자 (화주가 할 일)
 */
export const VEHICLE_STATE = { AVAILABLE: '운행 가능', RESERVED: '운송 예약됨', BOOKED: '배차 예정', IN_USE: '운송 중', MAINTENANCE: '정비 중', INACTIVE: '운행 중지' }
// 등록 · 수정에서 고를 수 있는 상태 (나머지는 배차에 따라 서버가 정함)
export const EDITABLE_STATE = ['AVAILABLE', 'MAINTENANCE', 'INACTIVE']
export const approved = (v) => v.verificationStatus === 'APPROVED'
export const approvalLabel = (v) => (approved(v) ? '승인 완료' : '미승인')
// 차번 비교 · 형식 검사는 띄어쓰기를 빼고 (khm QA: 경기80바1234 · 80바1234)
export const plateKey = (value) => value.replace(/\s/g, '')
export const PLATE_RE = /^(?:[가-힣]{2})?\d{2,3}[가-힣]\d{4}$/
export const VEHICLE_PATH = '/company/vehicles'
