import { useId } from 'react'
import { FOCUS_IN } from '../../common/ui'
import Collapse, { Chevron } from '../detail/Collapse'
import { CARD, EASE_COLOR, officeBtn } from '../office'
import { OfficeIcon } from '../OfficeParts'

/*
 * 운송 요청 등록의 단계 판 (한 페이지 안에서 차례로 채움)
 * status: locked(앞 단계 전) · todo(아직 안 채움) · done(채움) · check(채웠는데 지금 값이 틀림 → 다시 확인 필요)
 * 머리는 접고 펴는 버튼(aria-expanded). 열릴 때 페이지가 이 버튼으로 포커스를 옮김(data-step-heading)
 * 접힌 판은 버튼 안에 한 줄 요약. 잠긴 판은 "앞 단계를 채우면 열려요"
 */
export function StepBadge({ n, status, size = 'md' }) {
  const box = size === 'sm' ? 'size-6 text-[14px]' : 'size-7 text-[14px]'
  if (status === 'done') return <span aria-hidden="true" className={`grid ${box} shrink-0 place-items-center rounded-full bg-indigo-700 text-white`}><OfficeIcon name="check" size={size === 'sm' ? 14 : 16} /></span>
  if (status === 'check') return <span aria-hidden="true" className={`grid ${box} shrink-0 place-items-center rounded-full bg-amber-100 text-amber-800 ring-1 ring-amber-600`}><OfficeIcon name="warn" size={size === 'sm' ? 14 : 16} /></span>
  if (status === 'locked') return <span aria-hidden="true" className={`grid ${box} shrink-0 place-items-center rounded-full bg-gray-100 font-bold tabular-nums text-gray-600`}>{n}</span>
  return <span aria-hidden="true" className={`grid ${box} shrink-0 place-items-center rounded-full bg-gray-900 font-bold tabular-nums text-white`}>{n}</span>
}

// 낭독기용 상태 이름 (그림만으로 알리지 않게)
const STATUS_TEXT = { done: '완료', check: '다시 확인 필요', locked: '잠김', todo: '입력 전' }

export default function StepCard({ n, title, status, open, summary, onToggle, onNext, nextLabel = '다음', last = false, children, footer }) {
  const bodyId = useId()
  const locked = status === 'locked'
  return (
    <section aria-label={`${n}단계 ${title}`} className={`${CARD} scroll-mt-6`}>
      <h2 className="text-[17px] font-bold text-gray-900">
        <button type="button" data-step-heading={n} aria-expanded={locked ? undefined : open} aria-controls={locked ? undefined : bodyId}
          aria-disabled={locked || undefined} onClick={locked ? undefined : onToggle}
          className={`flex w-full items-start gap-3 rounded-xl px-5 py-4 text-left sm:px-6 ${locked ? 'cursor-default' : 'hover:bg-gray-50'} ${EASE_COLOR} ${FOCUS_IN}`}>
          <StepBadge n={n} status={status} />
          <span className="min-w-0 flex-1">
            <span className="flex min-h-7 items-center gap-2">
              <span className="sr-only">{n}단계, </span>{title}
              <span className="sr-only">, {STATUS_TEXT[status]}</span>
            </span>
            {!open && (
              locked ? <span className="mt-0.5 block text-[14px] font-medium leading-5 text-gray-600">앞 단계를 채우면 열려요</span>
                : (
                  <span className="mt-0.5 block text-[14px] font-medium leading-5 break-words">
                    {status === 'check' && <span className="font-semibold text-amber-800">다시 확인 필요 · </span>}
                    <span className="text-gray-700">{summary}</span>
                  </span>
                )
            )}
          </span>
          {!locked && (
            <span className="flex min-h-7 shrink-0 items-center gap-1 text-[14px] font-semibold text-gray-700">
              {open ? '접기' : '고치기'}<Chevron open={open} />
            </span>
          )}
        </button>
      </h2>
      <Collapse id={bodyId} open={open && !locked}>
        <div className="space-y-5 px-5 pb-5 sm:px-6 sm:pb-6">
          {children}
          {footer}
          {!last && (
            <div className="flex justify-end border-t border-gray-200 pt-4">
              <button type="button" onClick={onNext} className={`${officeBtn('primary', 'lg')} min-w-28`}>{nextLabel}</button>
            </div>
          )}
        </div>
      </Collapse>
    </section>
  )
}

/** 오른쪽 판 맨 위 단계 목록: 누르면 그 단계를 열고 그리로 이동. 잠긴 단계는 누를 수 없음 */
export function StepIndex({ steps, onGo }) {
  return (
    <nav aria-label="입력 단계">
      <ol className="space-y-0.5">
        {steps.map(({ n, title, status, open }) => {
          const locked = status === 'locked'
          return (
            <li key={n}>
              <button type="button" onClick={locked ? undefined : () => onGo(n)} aria-disabled={locked || undefined} aria-current={open ? 'step' : undefined}
                className={`flex h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left text-[14px] font-semibold ${open ? 'bg-indigo-50 text-indigo-800' : locked ? 'cursor-default text-gray-600' : 'text-gray-800 hover:bg-gray-50'} ${EASE_COLOR} ${FOCUS_IN}`}>
                <StepBadge n={n} status={status} size="sm" />
                <span className="min-w-0 flex-1 truncate">{title}</span>
                {status === 'check' && <span className="shrink-0 text-[14px] font-semibold text-amber-800">다시 확인</span>}
                <span className="sr-only">, {STATUS_TEXT[status]}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
