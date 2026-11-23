import { useLayoutEffect, useRef, useState } from 'react'
import { lineTagsOf, tagsOf } from './requestText'

// 태그 = 검은 테두리 네모 칸. 뜻은 글자 색으로만: 긴급 red-700 · 냉장/냉동 blue-700 · 취급 주의 · 오래 기다리는 중 amber-800 · 나머지 검정
const TAG_TEXT = {
  company: 'text-indigo-700',
  hot: 'text-red-700',
  cold: 'text-blue-700',
  care: 'text-amber-800',
  wait: 'text-amber-800', // 오래 기다리는 중: 상차 임박과 같은 호박색 (빨강은 금액 · [하] · 안 되는 조건에만)
  veh: 'text-neutral-900',
  plain: 'text-neutral-900',
}
const BOX = 'inline-flex shrink-0 items-center rounded-none border border-neutral-800 px-2'
const SIZE = {
  sm: 'h-[26px] bg-white text-[14px] leading-5', // 휴대폰 한 줄
  md: 'h-7 bg-white text-[15px] leading-5', // 640px 이상 목록
  preview: 'h-7 bg-neutral-100 text-[16px] leading-6', // PC 미리보기
}
const GAP = 6 // gap-x-1.5

/** 태그 한 칸. size: sm(휴대폰 26px · 14px) · md(목록 28px · 15px) · preview(미리보기 옅은 회색 · 16px). strong: 900 굵기 (요청 상세 차량 · 작업) */
export function Tag({ tone = 'plain', size = 'md', strong = false, children }) {
  return <span className={`${BOX} ${strong ? 'font-black' : 'font-bold'} ${SIZE[size]} ${TAG_TEXT[tone]}`}>{children}</span>
}

const SOON = 'inline-flex shrink-0 items-center font-black text-amber-800'

/**
 * 태그 줄: 맨 앞 "상차 임박"(amber-800 900 — 빨강은 금액 · [하] · 안 되는 조건에만) + 태그들
 *   640px 이상: 넘치면 다음 줄로 (자르거나 숨기지 않음)
 *   640px 미만(휴대폰): 한 줄만. 넘치는 태그는 숨기고 끝에 "+n" 칸. 화면 낭독기는 숨김 글자로 전체 목록을 읽음
 * status: 휴대폰에서 줄 끝에 붙는 "지원함 · 검토 중" 같은 글자 (PC 는 오른쪽 운송비 칸 아래). 휴대폰에서는 숨기지 않음
 */
export default function TagLine({ r, soon, status }) {
  return (
    <>
      <OneLine items={lineTagsOf(r)} soon={soon} status={status} />
      <span className="mt-3 hidden flex-wrap items-center gap-x-1.5 gap-y-1.5 sm:flex">
        {soon && <span className={`${SOON} h-7 text-[15px] leading-5`}>상차 임박</span>}
        {tagsOf(r).map((t) => <Tag key={t.label} tone={t.tone}>{t.label}</Tag>)}
      </span>
    </>
  )
}

/*
 * 휴대폰 한 줄: 보이지 않는 측정 줄(전체 태그 + "+n" 칸)의 폭으로 몇 개가 들어가는지 셈
 * 그리기 전(useLayoutEffect)에 한 번 + 줄 폭이 바뀔 때(ResizeObserver) + 글꼴을 다 받은 뒤 다시 셈 → 처음 그린 뒤 줄이 튀지 않음
 */
function OneLine({ items, soon, status }) {
  const rowRef = useRef(null)
  const measureRef = useRef(null)
  const [shown, setShown] = useState(items.length)
  const key = items.map((t) => t.label).join('|')
  const hasStatus = !!status

  useLayoutEffect(() => {
    const row = rowRef.current
    const m = measureRef.current
    if (!row || !m) return undefined
    const count = () => {
      const avail = row.clientWidth
      if (!avail) return // 640px 이상: 이 줄은 display:none
      const w = (el) => (el ? el.getBoundingClientRect().width : 0)
      const tagWs = [...m.querySelectorAll('[data-tag]')].map(w)
      const fixed = [m.querySelector('[data-soon]'), m.querySelector('[data-status]')].filter(Boolean).reduce((s, el) => s + w(el) + GAP, 0)
      const plusW = w(m.querySelector('[data-plus]')) + GAP
      const all = tagWs.reduce((s, x) => s + x + GAP, 0)
      if (fixed + all <= avail + GAP + 0.5) { setShown(tagWs.length); return }
      let used = fixed + plusW
      let n = 0
      while (n < tagWs.length && used + tagWs[n] + GAP <= avail + GAP + 0.5) { used += tagWs[n] + GAP; n += 1 }
      setShown(n)
    }
    count()
    const ro = new ResizeObserver(count)
    ro.observe(row)
    document.fonts?.ready.then(count)
    return () => ro.disconnect()
  }, [key, soon, hasStatus])

  const hidden = items.length - shown
  return (
    <span className="relative mt-3 block sm:hidden">
      <span className="sr-only">{[soon && '상차 임박', ...items.map((t) => t.label)].filter(Boolean).join(', ')}</span>
      <span ref={rowRef} className="flex items-center gap-x-1.5 overflow-hidden whitespace-nowrap">
        <span aria-hidden="true" className="contents">
          {soon && <span className={`${SOON} h-[26px] text-[14px] leading-5`}>상차 임박</span>}
          {items.slice(0, shown).map((t) => <Tag key={t.label} tone={t.tone} size="sm">{t.label}</Tag>)}
          {hidden > 0 && <Tag size="sm">+{hidden}</Tag>}
        </span>
        {status}
      </span>
      {/* 측정 줄: 보이지 않고 자리도 차지하지 않음 */}
      <span ref={measureRef} aria-hidden="true" className="invisible absolute left-0 top-0 flex whitespace-nowrap">
        {soon && <span data-soon className={`${SOON} h-[26px] text-[14px] leading-5`}>상차 임박</span>}
        {items.map((t) => <span key={t.label} data-tag className="inline-flex"><Tag tone={t.tone} size="sm">{t.label}</Tag></span>)}
        <span data-plus className="inline-flex"><Tag size="sm">+{items.length}</Tag></span>
        {status && <span data-status className="inline-flex">{status}</span>}
      </span>
    </span>
  )
}
