import { NeutralChip } from '../company/OfficeParts'

// 신고 상태 칩 (관리자 목록 · 상세, 사무용): 회색 칩 하나 + 서버 statusLabel (접수 · 검토 중 · 처리함 · 기각)
// 관리자가 손대야 하는 "접수"(검토 전)만 주황 글자. 색만으로 알리지 않도록 이름은 늘 글자로
export default function ReportStatusChip({ status, label }) {
  return <NeutralChip attention={status === 'RECEIVED'}>{label ?? status}</NeutralChip>
}
