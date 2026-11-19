import { useEffect, useState } from 'react'
import { FOCUS } from '../../../components/common/ui'
import { elapsedText } from '../../../utils/format'

/*
 * 맨 아래 업데이트 한 줄 (15px 700, 점 없음) + [새로고침] 48px
 * stale: 마지막 새로고침이 실패함 → red-700 "연결이 끊겨 다시 시도 중이에요"
 * "n분 전" 글자만 10초마다 다시 그림 (페이지 전체가 다시 그려지지 않게)
 */
export default function UpdatedLine({ at, stale, disabled, onRefresh }) {
  return (
    <p className={`mt-4 flex flex-wrap items-center gap-x-3 text-[15px] leading-[22px] ${stale ? 'font-extrabold text-red-700' : 'font-bold text-neutral-600'}`}>
      <span>{stale ? '연결이 끊겨 다시 시도 중이에요' : <UpdatedAgo at={at} />}</span>
      <button type="button" onClick={onRefresh} disabled={disabled}
        className={`inline-flex h-12 items-center rounded-none text-[16px] font-extrabold text-neutral-900 underline underline-offset-4 hover:text-neutral-700 disabled:opacity-60 ${FOCUS}`}>
        새로고침
      </button>
    </p>
  )
}

function UpdatedAgo({ at }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 10000)
    const onShow = () => { if (!document.hidden) setNow(Date.now()) }
    document.addEventListener('visibilitychange', onShow)
    return () => {
      clearInterval(tick)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [])
  const ago = elapsedText(Math.max(0, now - at))
  return `${ago === '방금' ? '방금' : `${ago} 전`} 업데이트 · 30초마다 자동`
}
