import { useCallback, useState } from 'react'
import ReasonModal from './ReasonModal'

/*
 * 사유를 받아 서버에 보내는 판 (지원 거절 · 기사 배차 거절 · 운송 취소 등)
 * const [ask, reasonDialog] = useReason()
 * const res = await ask({ title, desc, label, placeholder, okLabel, danger, onSubmit: (reason) => rejectApplication(id, reason) })
 * if (!res) return  // null = 닫음 (Esc · 바깥 · [취소])
 * 화면 어딘가에 {reasonDialog} 를 한 번 넣어 둠
 * - onSubmit 은 판 안에서 불림: 실패하면 서버 문구가 판 안에 뜨고 판은 열린 채, 성공하면 그 결과로 resolve
 * - 사유 필수 · 500자까지(앞뒤 공백 제외) · 글자 수 표시. 보내는 중에는 Esc · 바깥 · [취소] 막음
 * - useReason({ tone: 'console' }): 기사 화면 모양 판 (ReasonModal tone). 없으면 기본 모양 그대로
 * - useReason({ skin: 'office' }): 화주 요청 상세 판 (ReasonModal skin)
 */
export function useReason({ tone, skin } = {}) {
  const [req, setReq] = useState(null) // { opts, resolve }
  const ask = useCallback((opts) => new Promise((resolve) => setReq({ opts, resolve })), [])
  const close = (res) => {
    req?.resolve(res)
    setReq(null)
  }
  return [ask, req ? <ReasonModal key={req.opts.title} tone={tone} skin={skin} {...req.opts} onClose={close} /> : null]
}
