import { ToneChip } from '../admin/AdminParts'

// 신고 상태 칩 (관리자 목록 · 상세): 점 + 글자 색 칩 — 접수 주황(손댈 것) · 검토 중 파랑 · 처리함 초록 · 기각 회색. 이름은 늘 글자로 (서버 statusLabel)
const TONE = { RECEIVED: 'amber', IN_REVIEW: 'blue', ACTION_TAKEN: 'green', DISMISSED: 'gray' }
export default function ReportStatusChip({ status, label }) {
  return <ToneChip tone={TONE[status] ?? 'gray'}>{label ?? status}</ToneChip>
}
