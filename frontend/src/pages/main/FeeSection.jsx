import { lazy, Suspense } from 'react'
import { won } from '../../utils/format'
import { H2, LEAD, EYEBROW, FEE } from './shared'
import Stage from './Stage'
import Reveal from './Reveal'
import FeeHelp from './FeeHelp'

/* 메인 ④ 요금 안내 (MainPage 에서 나눔) */

// 요금 계산기는 따로 받음 (첫 로딩을 가볍게)
const FeePlayground = lazy(() => import('./FeePlayground'))

/** 이용 방법과 같은 짜임 — 왼쪽 머리말 + 조건 칸, 오른쪽 떠 있는 결과 화면(원 + 영수증 + 공식 한 줄). 바탕은 흰색 */
export default function FeeSection() {
  return (
    <Stage id="fee" className="relative isolate overflow-x-clip bg-white">
        <Reveal>
          <Suspense fallback={<div className="min-h-[640px]" aria-hidden="true" />}>
            <FeePlayground
              head={(
                // relative z-20: 도움말 판이 아래 조건 칸 위로 뜨게
                <div className="relative z-20">
                  <p className={EYEBROW}>01 · 요금</p>
                  <h2 className={`${H2} mt-2`}>요금은 공식 하나로 정해져요</h2>
                  <p className={`${LEAD} mt-4`}>협의나 흥정 없이, 같은 조건이면 누가 요청해도 같은 금액이에요.</p>
                  <div className="mt-3"><FeeHelp /></div>
                </div>
              )}
              foot={<FeeFormula />}
            />
          </Suspense>
        </Reveal>
    </Stage>
  )
}

/** 계산기 아래 공식 한 줄: 각 항목 점 색 = 원 그래프 조각 색. 휴대폰에서는 줄바꿈 */
function FeeFormula() {
  const parts = [
    { dot: 'bg-indigo-700', name: '기본', v: won(FEE.base) },
    { dot: 'bg-indigo-400', name: '거리', v: `km × ${won(FEE.perKm)}` },
    { dot: 'bg-sky-400', name: '톤수', v: `톤 × ${won(FEE.perTon)}` },
    { dot: 'bg-violet-400', name: '차종 · 화물 · 긴급', v: '해당할 때만' },
  ]
  const op = (c) => <span className="text-slate-400" aria-hidden="true">{c}</span>
  // 결과 화면 아래 한 줄 (상자 없이 글자만, 점 색 = 원 조각 색)
  return (
    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[14px] text-slate-600">
      <b className="font-bold text-slate-900">요금 =</b>
      {parts.map((x, n) => (
        <span key={x.name} className="contents">
          {n > 0 && op('+')}
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className={`h-2 w-2 rounded-full ${x.dot}`} aria-hidden="true" />
            <b className="font-semibold text-slate-900">{x.name}</b>
            <span className="tabular-nums">{x.v}</span>
          </span>
        </span>
      ))}
      {op('→')}
      <span className="whitespace-nowrap font-semibold text-slate-900">100원 단위 올림</span>
    </p>
  )
}
