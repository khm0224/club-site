import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FOCUS_IN } from '../../../components/common/ui'
import { won } from '../../../utils/format'
import RouteLabel from '../open-list/RouteLabel'
import StatusBox from './StatusBox'

/*
 * 운송 줄 하나 (네 화면 같은 순서): ① 경로 ② 시각 줄 ③ 상태 + 부가 정보 (+ 사유 줄) ④ 금액 + 보조 한 줄 ⑤ 버튼
 * 격자: 1024px 이상 [내용 | 금액 220px | 버튼 236px] (버튼이 없는 줄은 [내용 | 금액 220px]) · 640~1023px [내용 | 금액] + 버튼 줄 오른쪽 정렬
 *       640px 미만: 두 줄 경로 + 오른쪽 금액, 그 아래 시각 줄 · 상태 · 버튼(폭 전체)
 * route: { from, to } (시도 시군구) — 없으면 title 글자를 같은 자리(20px 900)에
 * whenTail: 시각 줄 끝 조각 (예: "윙바디 5톤"). 휴대폰에서 줄이 넘칠 때만 눈으로는 숨김 (화면 낭독기는 읽음)
 * meta: 상태 뒤 조각들 (" · " 로 이음, 빈 값은 뺌) / reason: 사유 한 줄 (neutral-800)
 * dim: 취소 · 거절 · 철회 — 경로 · 금액 neutral-500, 금액 줄 긋기
 * onRowClick: 줄 어디를 눌러도 하는 일 (지난 운송 펼치기, 마우스용. 키보드는 버튼으로)
 * children: 줄 아래 펼친 칸 (격자 폭 전체)
 * 640px 미만(휴대폰)만 — 640px 이상은 모양 그대로:
 *   rowLink { to, label }: 보러 가기 링크뿐인 줄. 버튼 줄을 숨기고 줄 전체를 덮는 링크 하나 (label = 어디로 가는지 읽히는 이름)
 *     할 일 버튼(철회 · 수락 · 거절)이 있는 줄에는 넘기지 않음
 *   actionsInMeta: 버튼 칸을 상태 줄 오른쪽에 (지난 운송 [자세히]). 버튼은 하나 그대로, 배치만 바꿈:
 *     휴대폰 격자를 [내용 | auto | 버튼 6rem] 3칸으로: 금액은 2~3칸, 가운데 칸을 display:contents 로 풀어
 *     시각 줄(2행 전체) · 상태 줄(3행 1~2칸) · 버튼(3행 3칸, 96px) · 사유(4행 전체)를 줄 격자에 바로 놓음
 */
export default function TripRow({ route, title, when, whenTail, status, meta = [], reason, amount, amountSub, dim = false, actions, rowLink, actionsInMeta = false, striped = false, onRowClick, className = '', children }) {
  const bg = striped ? 'bg-neutral-100' : 'bg-white'
  const parts = meta.filter(Boolean)
  const inMeta = actionsInMeta && !!actions
  return (
    <div
      onClick={onRowClick}
      className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-4 py-3 sm:gap-x-6 sm:px-5 sm:py-4 ${actions ? 'xl:grid-cols-[minmax(0,1fr)_220px_236px]' : 'xl:grid-cols-[minmax(0,1fr)_220px]'} ${bg} ${onRowClick ? 'cursor-pointer' : ''} ${rowLink ? 'relative' : ''} ${inMeta ? 'max-sm:grid-cols-[minmax(0,1fr)_auto_6rem]' : ''} ${className}`}
    >
      {/* ① 경로 (휴대폰 두 줄 · 그 밖 한 줄) 또는 제목 */}
      <div className={`min-w-0 ${dim ? '[&_.text-neutral-900]:text-neutral-500' : ''}`}>
        {route ? (
          <>
            <span className="block sm:hidden"><RouteLabel from={route.from} to={route.to} stacked /></span>
            <span className="hidden sm:block"><RouteLabel from={route.from} to={route.to} /></span>
          </>
        ) : (
          <p className={`break-words text-[19px] font-black leading-[26px] sm:text-[20px] sm:leading-7 ${dim ? 'text-neutral-500' : 'text-neutral-900'}`}>{title}</p>
        )}
      </div>

      {/* ④ 금액 + 보조 한 줄 */}
      <div className={`whitespace-nowrap text-right tabular-nums sm:row-span-2 ${inMeta ? 'max-sm:col-span-2' : ''}`}>
        <p className={`text-[24px] font-black leading-7 sm:text-[28px] sm:leading-[30px] ${dim ? 'text-neutral-500 line-through' : 'text-red-700'}`}>{won(amount)}</p>
        {amountSub && <p className={`mt-1 text-[16px] font-bold leading-[22px] sm:mt-2 ${dim ? 'text-neutral-600' : 'text-neutral-800'}`}>{amountSub}</p>}
      </div>

      {/* ② 시각 줄 · ③ 상태 + 부가 정보 · 사유 */}
      <div className={`col-span-2 min-w-0 sm:col-span-1 sm:col-start-1 ${inMeta ? 'max-sm:contents' : ''}`}>
        {when && <WhenLine tail={whenTail} className={inMeta ? 'max-sm:col-span-3 max-sm:row-start-2' : ''}>{when}</WhenLine>}
        <div className={`mt-2 flex flex-wrap items-center ${inMeta ? 'max-sm:col-span-2 max-sm:col-start-1 max-sm:row-start-3 max-sm:self-center' : ''} gap-x-2.5 gap-y-1.5 text-[15px] font-bold leading-[22px] tabular-nums text-neutral-600`}>
          {status && <StatusBox tone={status.tone}>{status.label}</StatusBox>}
          {/* 줄이 넘칠 때 " · " 가 줄 끝에 홀로 남지 않게 점은 뒤 조각에 붙임 */}
          {parts.map((m, i) => (
            <span key={i} className="inline-flex min-w-0 max-w-full items-center gap-x-2.5">
              {i > 0 && <span aria-hidden="true">·</span>}
              <span className="min-w-0">{m}</span>
            </span>
          ))}
        </div>
        {reason && <p className={`mt-1.5 break-words text-[16px] font-bold leading-6 text-neutral-800 ${inMeta ? 'max-sm:col-span-3 max-sm:row-start-4' : ''}`}>{reason}</p>}
      </div>

      {/* ⑤ 버튼 (할 일이 있는 줄에만). 모양은 아래 ACTIONS */}
      {actions && (
        <div onClick={(e) => e.stopPropagation()} className={`col-span-2 mt-3 ${ACTIONS} xl:col-span-1 xl:col-start-3 xl:row-span-2 xl:row-start-1 xl:mt-0 ${inMeta ? 'max-sm:col-span-1 max-sm:col-start-3 max-sm:row-start-3 max-sm:mt-2 max-sm:grid-cols-1 max-sm:self-center' : ''} ${rowLink ? 'max-sm:hidden' : ''}`}>
          {actions}
        </div>
      )}

      {children && <div className="col-span-full">{children}</div>}

      {/* 휴대폰: 보러 가기뿐인 줄은 줄 전체가 링크 (글자는 그대로 읽히고, 링크 이름은 어디로 가는지) */}
      {rowLink && <Link to={rowLink.to} aria-label={rowLink.label} className={`absolute inset-0 rounded-none active:bg-neutral-900/5 sm:hidden ${FOCUS_IN}`} />}
    </div>
  )
}

/*
 * 버튼 칸 (네 화면 같은 규칙). 순서는 부르는 쪽: 할 일(수락/거절 한 쌍) 먼저, 보러 가기 링크(BTN_GO) 나중
 *   예외: 되돌리기(지원 철회)는 보러 가기 아래 맨 끝
 * - 640px 이상: 236px 칸에 48px 버튼을 폭 전체로 한 줄에 하나씩, 8px 간격 (640~1279px 는 오른쪽 정렬 236px 칸, 1280px 이상은 버튼 열 236px 그대로 — 열 기준은 xl, khm QA)
 * - 640px 미만: 같은 폭 두 칸 격자. 혼자 남는 버튼(하나뿐 · 홀수 개의 마지막)은 한 줄 전체
 * - 한 쌍(data-trip-pair: TripPair · AssignmentDecision layout="stack")은 늘 한 줄 전체를 차지하고 안에서 반반 [거절 | 수락]
 *   한 쌍은 맨 앞에만 옴 → 그 뒤 버튼은 짝수 번째가 마지막일 때 혼자 남음
 */
const ACTIONS = [
  'grid grid-cols-2 gap-2 [&>*]:w-full',
  '[&>[data-trip-pair]]:col-span-2',
  '[&>*:last-child:nth-child(odd):not([data-trip-pair]~*)]:col-span-2',
  '[&>[data-trip-pair]~*:last-child:nth-child(even)]:col-span-2',
  'sm:flex sm:w-[236px] sm:flex-col sm:justify-self-end',
].join(' ')

/** 할 일 두 개 한 쌍 (받은 제안 [거절][수락하기]): 버튼 칸 폭 전체를 반반. AssignmentDecision layout="stack" 과 같은 모양 */
export function TripPair({ children }) {
  return <div data-trip-pair className="grid min-w-0 grid-cols-2 gap-2 [&>*]:w-full">{children}</div>
}

/*
 * 시각 줄 (17px 700 · 왼쪽 2px 선, 휴대폰 16px). tail 은 640px 미만에서 한 줄을 넘길 때만 눈으로 숨김
 * 보이지 않는 측정 줄(한 줄로 늘어놓은 전체 글자) 폭과 줄 폭을 비교 — 그리기 전 + 폭이 바뀔 때 + 글꼴을 받은 뒤
 */
function WhenLine({ tail, className = '', children }) {
  const lineRef = useRef(null)
  const measureRef = useRef(null)
  const [hideTail, setHideTail] = useState(false)
  useLayoutEffect(() => {
    const line = lineRef.current
    const m = measureRef.current
    if (!tail || !line || !m) return undefined
    const check = () => {
      const mobile = window.matchMedia?.('(max-width: 639.98px)').matches
      const avail = line.clientWidth - 8 // pl-2
      setHideTail(!!mobile && m.getBoundingClientRect().width > avail + 0.5)
    }
    check()
    const ro = new ResizeObserver(check)
    ro.observe(line)
    document.fonts?.ready.then(check)
    return () => ro.disconnect()
  }, [tail, children])
  const cls = 'text-[16px] font-bold leading-6 tabular-nums sm:text-[17px]'
  return (
    <p ref={lineRef} className={`relative mt-1.5 border-l-2 border-neutral-400 pl-2 text-neutral-700 ${cls} ${className}`}>
      {children}
      {tail && <span className={hideTail ? 'sr-only' : undefined}> · {tail}</span>}
      {tail && (
        <span ref={measureRef} aria-hidden="true" className={`invisible absolute left-0 top-0 whitespace-nowrap ${cls}`}>
          {children} · {tail}
        </span>
      )}
    </p>
  )
}
