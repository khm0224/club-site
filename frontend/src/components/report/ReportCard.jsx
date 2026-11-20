import { Sheet } from '../common/ui'
import ReportButton from './ReportButton'

/*
 * 화주 요청 상세의 "문제가 있었나요?" 판 — 기사가 수락한 배차가 있을 때만 (서버가 수락 전 신고는 409)
 * 처리 전에는 기사님께 알려지지 않는다는 것을 미리 말해서, 망설이지 않고 신고할 수 있게
 * compact(화주 요청 상세 맨 아래 글자 버튼 줄): 판 없이 [문제 신고] 글자 버튼 + 아래 설명 한 줄(14px). 양식 · 접수 안내는 같음. 없으면 기본 판 그대로
 */
export default function ReportCard({ assignmentId, targetName, compact = false }) {
  if (compact) {
    return (
      <div>
        <ReportButton assignmentId={assignmentId} targetName={targetName} look="text" />
        <p className="text-[14px] leading-5 text-gray-600">관리자가 확인한 뒤 처리하고, 그 전에는 기사님께 알려지지 않아요.</p>
      </div>
    )
  }
  return (
    <Sheet title="문제가 있었나요?" bodyClassName="px-5 py-4">
      <p className="text-[14px] leading-relaxed text-slate-700">
        약속과 다르게 운송이 진행됐다면 관리자에게 알릴 수 있어요. 관리자가 확인한 뒤 처리하고, 그 전에는 기사님께 알려지지 않아요.
      </p>
      <ReportButton assignmentId={assignmentId} targetName={targetName} className="mt-3" />
    </Sheet>
  )
}
