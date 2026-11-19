import { useCallback, useState } from 'react'
import ReportDialog from './ReportDialog'

/*
 * 신고 양식을 여는 훅 (useReason 과 같은 방식)
 * const [ask, reportDialog] = useReport()
 * const report = await ask({ assignmentId, targetName, role })   // role: 'COMPANY' | 'DRIVER' (사유 순서에만 씀)
 * if (!report) return  // null = 닫음 (Esc · 바깥 · [취소]), 아니면 접수된 신고 1건
 * 화면 어딘가에 {reportDialog} 를 한 번 넣어 둠. 보통은 ReportButton 을 그대로 쓰면 됨
 */
export function useReport() {
  const [req, setReq] = useState(null) // { opts, resolve }
  const ask = useCallback((opts) => new Promise((resolve) => setReq({ opts, resolve })), [])
  const close = (res) => {
    req?.resolve(res)
    setReq(null)
  }
  return [ask, req ? <ReportDialog {...req.opts} onClose={close} /> : null]
}
