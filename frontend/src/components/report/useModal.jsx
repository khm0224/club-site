import { useCallback, useState } from 'react'

/*
 * 판(Component)을 열고 결과를 기다리는 훅 (useReason · useReport 와 같은 방식)
 * const [ask, dialog] = useModal(SanctionDialog)
 * const result = await ask({ ...판에 넘길 값 })   // null = 닫음, 아니면 판이 onClose(결과) 로 준 값
 * 화면 어딘가에 {dialog} 를 한 번 넣어 둠
 */
export function useModal(Component) {
  const [req, setReq] = useState(null) // { props, resolve }
  const ask = useCallback((props) => new Promise((resolve) => setReq({ props, resolve })), [])
  const close = (res) => {
    req?.resolve(res)
    setReq(null)
  }
  return [ask, req ? <Component {...req.props} onClose={close} /> : null]
}
