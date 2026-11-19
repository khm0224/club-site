import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Alert, Button, FOCUS } from '../common/ui'
import { useReport } from './useReport'

/*
 * "신고하기" 버튼 + 양식 + 접수 안내 (화주 요청 상세 · 기사 운송 내역 공용)
 * assignmentId: 신고할 운송의 배차 번호 (기사가 수락한 뒤부터 서버가 받음) / targetName: 신고할 상대 이름 (양식 제목에만)
 * 접수하면 버튼 자리에 안내가 나오고 "내 신고" 로 가는 링크가 붙음 (같은 운송은 한 번만 신고할 수 있어서 버튼을 치움)
 */
export default function ReportButton({ assignmentId, targetName, className = '' }) {
  const role = useSelector((s) => s.user?.userType)
  const [ask, reportDialog] = useReport()
  const [done, setDone] = useState(false)

  const onClick = async () => {
    const report = await ask({ assignmentId, targetName, role })
    if (report) setDone(true)
  }

  if (done) {
    const to = role === 'DRIVER' ? '/driver/reports' : '/company/reports'
    return (
      <Alert type="success" live className={className}>
        신고를 접수했어요. 관리자가 확인하면 알림으로 알려 드려요.{' '}
        <Link to={to} className={`rounded font-semibold underline underline-offset-4 ${FOCUS}`}>내 신고 보기</Link>
      </Alert>
    )
  }
  return (
    <>
      {reportDialog}
      <Button variant="danger" onClick={onClick} className={className}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>
        신고하기
      </Button>
    </>
  )
}
