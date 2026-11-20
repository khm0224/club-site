import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FOCUS } from '../common/ui'
import { OfficeIcon } from './OfficeParts'

/*
 * 오른쪽 아래 알림 (화주 홈 자동 확인). 예전 화면 안 알림 띠를 대신함 — 브라우저 알림은 따로 그대로
 * - 바깥 칸(role=status)은 늘 그려 두고 안의 알림만 넣고 뺌 (예전 Alert live 와 같은 방식)
 *   → 새 알림(id 가 바뀜)마다 한 번만 읽힘. 바뀐 게 없는 확인에서는 아무것도 안 바뀌어 다시 읽히지 않음
 * - 6초 뒤 저절로 닫힘 · 닫기 버튼 40px · 나갈 때 150ms (움직임 줄이기면 바로)
 * - toast: { id, text, to?, toLabel? } | null · onClose(hadFocus): 닫힌 뒤 (포커스가 알림 안에 있었는지)
 * - announce=false: 화면 표시만 (role 없음). 같은 바뀜을 다른 곳(요청 상세의 지금 제목 role=status)이 이미 읽을 때 두 번 읽히지 않게
 */
const SHOW_MS = 6000
const OUT_MS = 150

export default function OfficeToast({ toast, onClose, announce = true }) {
  const boxRef = useRef(null)
  const [leavingId, setLeavingId] = useState(null)
  const close = () => {
    if (!toast || leavingId === toast.id) return
    const hadFocus = !!boxRef.current?.contains(document.activeElement)
    setLeavingId(toast.id)
    setTimeout(() => onClose(hadFocus), OUT_MS)
  }
  const autoClose = useEffectEvent(close)

  const id = toast?.id
  useEffect(() => {
    if (id == null) return
    const t = setTimeout(() => autoClose(), SHOW_MS)
    return () => clearTimeout(t)
  }, [id])

  const leaving = toast && leavingId === toast.id
  return (
    <>
    {toast && <div aria-hidden="true" className="h-[84px]" />}
    <div role={announce ? 'status' : undefined} data-toast className="pointer-events-none fixed inset-x-4 bottom-4 z-40 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:max-w-[calc(100vw-48px)]">
      {toast && (
        <div
          key={toast.id}
          ref={boxRef}
          className={`pointer-events-auto flex min-h-[52px] items-center gap-3 rounded-[10px] bg-gray-900 py-2 pl-4 pr-2 text-[15px] font-semibold leading-[22px] text-white shadow-[0_8px_24px_rgba(16,24,40,0.18)] ${
            leaving ? 'motion-safe:animate-[co-toast-out_150ms_var(--co-eio)_both] motion-reduce:invisible' : 'motion-safe:animate-[co-toast-in_var(--co-d2)_var(--co-eo)_both]'
          }`}
        >
          <span className="min-w-0">{toast.text}</span>
          {toast.to && (
            <Link to={toast.to} className={`inline-flex min-h-10 shrink-0 items-center rounded-md px-2 text-indigo-200 underline underline-offset-4 hover:text-white ${FOCUS} focus-visible:ring-offset-gray-900`}>
              {toast.toLabel ?? '보기'}
            </Link>
          )}
          <button
            type="button"
            onClick={close}
            aria-label="알림 닫기"
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg text-gray-300 transition-colors duration-(--co-d1) ease-(--co-eio) hover:bg-white/10 hover:text-white motion-reduce:transition-none ${FOCUS} focus-visible:ring-offset-gray-900`}
          >
            <OfficeIcon name="x" />
          </button>
        </div>
      )}
    </div>
    </>
  )
}
