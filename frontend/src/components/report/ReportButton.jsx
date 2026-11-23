import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Alert, Button, FOCUS } from '../common/ui'
import { Icon } from '../common/consoleIcons'
import { useReport } from './useReport'

/*
 * "신고하기" 버튼 + 양식 + 접수 안내 (화주 요청 상세 · 기사 운송 내역 공용)
 * assignmentId: 신고할 운송의 배차 번호 (기사가 수락한 뒤부터 서버가 받음) / targetName: 신고할 상대 이름 (양식 제목에만)
 * 접수하면 버튼 자리에 안내가 나오고 "내 신고" 로 가는 링크가 붙음 (같은 운송은 한 번만 신고할 수 있어서 버튼을 치움)
 * look="text"(화주 요청 상세 맨 아래 줄): 빨간 버튼 대신 40px 글자 버튼 "문제 신고". 동작은 같음. 없으면 기본 그대로
 * look="console"(기사 운송 내역): 48px 빨강 테두리 버튼 · 신고 판도 기사 화면 모양(tone="console") · 접수 안내는 console 완료 줄 + 48px "내 신고 보기"
 */
export default function ReportButton({ assignmentId, targetName, className = '', look }) {
  const role = useSelector((s) => s.user?.userType)
  const [ask, reportDialog] = useReport()
  const [done, setDone] = useState(false)

  const onClick = async () => {
    const report = await ask({ assignmentId, targetName, role, tone: look === 'console' ? 'console' : undefined })
    if (report) setDone(true)
  }

  if (done) {
    const to = role === 'DRIVER' ? '/driver/reports' : '/company/reports'
    if (look === 'console') {
      return (
        <Alert type="success" live tone="console" className={className}>
          신고를 접수했어요. 관리자가 확인하면 알림으로 알려 드려요.{' '}
          <Link to={to} className={`inline-flex h-12 items-center rounded-none align-middle font-extrabold text-neutral-900 underline underline-offset-4 ${FOCUS}`}>내 신고 보기</Link>
        </Alert>
      )
    }
    return (
      <Alert type="success" live className={className}>
        신고를 접수했어요. 관리자가 확인하면 알림으로 알려 드려요.{' '}
        <Link to={to} className={`rounded font-semibold underline underline-offset-4 ${FOCUS}`}>내 신고 보기</Link>
      </Alert>
    )
  }
  if (look === 'console') {
    return (
      <>
        {reportDialog}
        <Button tone="console" variant="danger" onClick={onClick} className={className}>
          <Icon name="flag" size={16} />
          신고하기
        </Button>
      </>
    )
  }
  if (look === 'text') {
    return (
      <>
        {reportDialog}
        <button type="button" onClick={onClick} className={`inline-flex min-h-10 items-center rounded px-1 text-[15px] font-semibold text-gray-700 underline-offset-4 transition-colors duration-(--co-d1) hover:text-gray-900 hover:underline motion-reduce:transition-none ${FOCUS} ${className}`}>
          문제 신고
        </button>
      </>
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
