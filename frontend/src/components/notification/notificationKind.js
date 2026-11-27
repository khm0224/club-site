/*
 * 알림 한 줄을 "무슨 알림인지 · 어디로 가는지"로 바꿔 줌 (알림 벨 목록이 씀)
 * 서버 알림 종류(type)만으로는 신고 · 제재 소식이 "공지", 배차 수락 · 취소 · 완료가 모두 "운송 상태 변경"으로 뭉쳐서
 * 종류 + 제목 글자로 나눔. 서버 문구를 바꾸면 아래 정규식도 같이 확인해 주세요.
 *
 * 반환 { cat: 분류 이름(칩), tone: 색(go 진행 · done 끝남 · bad 문제 · warn 확인 필요 · info 제안 · plain), to: 이동 주소 | null, toLabel: "○○에서 보기" }
 */
const REPORT = /신고|제재|경고를|정지됐|이의 제기/
const DONE = /완료/
const BAD = /취소|거절|수락하지 않|마감/

export function notificationKind(role, n) {
  const title = n.title ?? ''
  if (n.type === 'NOTICE' && REPORT.test(title)) {
    const bad = /경고를|정지됐/.test(title)
    return { cat: '신고 · 제재', tone: bad ? 'bad' : 'plain', to: role === 'DRIVER' ? '/driver/reports' : '/company/reports', toLabel: '신고 · 제재' }
  }
  return role === 'DRIVER' ? driverKind(n, title) : companyKind(n, title)
}

function driverKind(n, title) {
  switch (n.type) {
    case 'APPLICATION_SELECTED':
      return { cat: '지원 · 선정', tone: 'go', to: '/driver/applications?status=SELECTED', toLabel: '내 지원' }
    case 'APPLICATION_REJECTED':
      return { cat: '지원 · 거절', tone: 'bad', to: '/driver/applications?status=REJECTED', toLabel: '내 지원' }
    case 'ASSIGNMENT_CANCELLED':
      return { cat: '배차 · 취소', tone: 'bad', to: '/driver/history?filter=CANCELLED', toLabel: '취소 내역' }
    case 'SHIPMENT_STATUS_CHANGED':
      if (DONE.test(title)) return { cat: '운송 · 완료', tone: 'done', to: '/driver/history?filter=COMPLETED', toLabel: '완료 내역' }
      if (BAD.test(title)) return { cat: '배차 · 취소', tone: 'bad', to: '/driver/history?filter=CANCELLED', toLabel: '취소 내역' }
      return { cat: '배차 요청', tone: 'go', to: '/driver/ongoing', toLabel: '진행 중' }
    case 'RECURRING_OFFER':
      return { cat: '정기 제안', tone: 'info', to: '/driver/offers', toLabel: '정기 제안' }
    case 'SETTLEMENT_PAID':
      return { cat: '정산 · 지급', tone: 'done', to: '/driver/settlements', toLabel: '정산 내역' }
    case 'VERIFICATION_RESULT':
      return { cat: '인증', tone: 'warn', to: '/driver/verify', toLabel: '기사 인증' }
    case 'LICENSE_EXPIRING':
      return { cat: '인증 · 면허', tone: 'warn', to: '/driver/verify', toLabel: '기사 인증' }
    default:
      return { cat: '알림', tone: 'plain', to: n.shipmentId ? `/driver/open/${n.shipmentId}` : null, toLabel: '공고' }
  }
}

function companyKind(n, title) {
  const detail = n.shipmentId ? `/company/requests/${n.shipmentId}` : null
  // fee 브랜치: 관리자 입금 확인 알림 (서버 type 은 운송 상태 변경)
  if (/입금이 확인/.test(title)) return { cat: '결제 · 입금 확인', tone: 'done', to: detail, toLabel: '요청 상세' }
  switch (n.type) {
    case 'APPLICATION_RECEIVED':
      return { cat: '지원 도착', tone: 'go', to: detail, toLabel: '요청 상세' }
    case 'ASSIGNMENT_CANCELLED':
      return { cat: '배차 · 취소', tone: 'bad', to: detail, toLabel: '요청 상세' }
    case 'SHIPMENT_STATUS_CHANGED':
      if (DONE.test(title)) return { cat: '운송 · 완료', tone: 'done', to: detail, toLabel: '요청 상세' }
      if (BAD.test(title)) return { cat: /요청이 자동 취소/.test(title) ? '요청 · 취소' : '배차 · 취소', tone: 'bad', to: detail, toLabel: '요청 상세' }
      if (/수락/.test(title)) return { cat: '배차 · 확정', tone: 'go', to: detail, toLabel: '요청 상세' }
      return { cat: '운송 진행', tone: 'go', to: detail, toLabel: '요청 상세' }
    case 'VERIFICATION_RESULT':
      return { cat: '인증', tone: 'warn', to: '/company/verify', toLabel: '인증' }
    case 'NOTICE':
      if (/기다리는 요청/.test(title)) return { cat: '모집 · 확인 필요', tone: 'warn', to: detail, toLabel: '요청 상세' }
      return { cat: '공지', tone: 'plain', to: detail, toLabel: '요청 상세' }
    default:
      return { cat: '알림', tone: 'plain', to: detail, toLabel: '요청 상세' }
  }
}
