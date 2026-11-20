import { useCallback, useState } from 'react'
import ConfirmDialog from './ConfirmDialog'

/*
 * 브라우저 기본 확인창(window.confirm) 대신 쓰는 확인 판
 * const [confirm, confirmDialog] = useConfirm()
 * if (!(await confirm({ title, desc, rows: [['운송비', '8만 원']], okLabel: '수락하기', danger }))) return
 * 화면 어딘가에 {confirmDialog} 를 한 번 넣어 둠
 * - <dialog>(showModal) 라서 뒤 화면은 못 누르고, Esc · 바깥 · [취소] = 아니오
 * - 휴대폰은 아래에서 올라오는 판(엄지로 누르기 쉽게), PC는 가운데 판. 버튼 높이 52px
 * - useConfirm({ tone: 'console' }): 기사 화면 모양 판 (ConfirmDialog tone). 없으면 기본 모양 그대로
 * - useConfirm({ skin: 'office' }): 화주 요청 상세 — 나타나는 움직임만 다름 (ConfirmDialog skin)
 */
export function useConfirm({ tone, skin } = {}) {
  const [req, setReq] = useState(null) // { opts, resolve }
  const confirm = useCallback((opts) => new Promise((resolve) => setReq({ opts, resolve })), [])
  const close = (ok) => {
    req?.resolve(ok)
    setReq(null)
  }
  return [confirm, req ? <ConfirmDialog key={req.opts.title} tone={tone} skin={skin} {...req.opts} onClose={close} /> : null]
}
