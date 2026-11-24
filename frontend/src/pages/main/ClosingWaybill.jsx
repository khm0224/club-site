import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { won } from '../../utils/format'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { BTN, FEE, readSigned } from './shared'
import Stage from './Stage'
import WaybillSignature from './WaybillSignature'

/*
 * 마무리 (#start): 운송장 모양 판 (본문 | 절취선 | 떼어 가는 쪽에 버튼) — 프린터에서 영수증처럼 뽑혀 나옴 (인쇄 연출은 그대로)
 * 본문 아래 "인수 서명" 칸을 누르면 서명 · 도장이 찍히고 머리 줄에 서명 시각이 찍힘 (WaybillSignature)
 * 한 화면에 맞게: 여백 · 제목이 화면 높이에 맞춰 줄고, 요금 줄과 서명 칸을 나란히 둠. 바코드는 떼어 가는 쪽 아래로.
 */
export default function ClosingWaybill() {
  const [signedAt, setSignedAt] = useState(readSigned)
  return (
    <Stage id="start" className="bg-white bg-[radial-gradient(45%_55%_at_50%_70%,var(--color-peach-100),transparent_70%),radial-gradient(35%_40%_at_90%_10%,var(--color-indigo-100),transparent_70%)]">
        <ReceiptPrint className="relative overflow-hidden bg-indigo-800 text-white lg:grid lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="p-7 pb-10 sm:p-10 sm:pb-12 lg:px-12 lg:pb-12 lg:pt-8">
            {/* 출력 정보 줄 (영수증 머리). 서명하면 서명 시각이 찍힘 */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-dashed border-indigo-400/50 pb-2.5 font-mono text-[14px] tracking-wide text-indigo-200">
              <span>NO. HWM-0001 · 견적 예시</span>
              <span>
                화물잇다 요금표 기준
                {signedAt && <span key={signedAt} className="text-white motion-safe:animate-[co-swap_280ms_var(--co-eo)_both]"> · 서명 {signedAt}</span>}
              </span>
            </div>
            <p className="text-[15px] font-semibold text-indigo-200">화물잇다 운송장 · 견적</p>
            <h2 className="mt-2 text-[32px] font-bold leading-[1.25] tracking-[-0.02em] lg:text-[38px]">
              첫 운송,
              <br />
              요금부터 확인해 보세요
            </h2>
            <p className="mt-3 max-w-[34rem] text-[17px] leading-relaxed text-indigo-100 lg:text-[18px]">가입하고 본인인증(회사는 사업자 확인까지)을 마치면, 몇 분 안에 첫 요청을 올릴 수 있어요. 요금을 보고 마음에 들 때 요청하면 돼요.</p>

            <div className="mt-7 grid items-end gap-x-10 gap-y-6 border-t border-dashed border-indigo-400/50 pt-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              {/* 요금 줄: 영수증처럼 항목 · 점선 · 금액 */}
              <dl className="space-y-1.5 text-[16px] text-indigo-100">
                {[
                  ['기본 요금', won(FEE.base)],
                  ['거리 1km당', won(FEE.perKm)],
                  ['톤수 1톤당', won(FEE.perTon)],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-baseline gap-3">
                    <dt className="shrink-0">{k}</dt>
                    <span className="mb-1 flex-1 border-b-2 border-dotted border-indigo-400/50" aria-hidden="true" />
                    <dd className="shrink-0 font-bold tabular-nums text-white">{v}</dd>
                  </div>
                ))}
                <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-indigo-400/50 pt-2">
                  <dt className="font-semibold text-white">숨은 요금</dt>
                  <dd className="font-bold text-white">없음</dd>
                </div>
              </dl>
              <WaybillSignature signedAt={signedAt} onSign={setSignedAt} />
            </div>
          </div>

          {/* 절취선 + 떼어 가는 쪽 */}
          <div className="relative flex flex-col justify-center gap-3 border-t-2 border-dashed border-indigo-400/50 bg-indigo-900/40 p-7 sm:p-10 lg:border-l-2 lg:border-t-0 lg:px-9 lg:py-8">
            {/* 절취선 양 끝 반원 홈 (섹션 바탕색) */}
            <span className="absolute -left-4 -top-4 h-8 w-8 rounded-full bg-white lg:hidden" aria-hidden="true" />
            <span className="absolute -right-4 -top-4 h-8 w-8 rounded-full bg-white lg:hidden" aria-hidden="true" />

            <p className="text-[14px] font-semibold text-indigo-200">지금 바로</p>
            <Link to="/signup?role=COMPANY" className={`${BTN} h-14 w-full bg-white text-lg text-indigo-800 hover:bg-indigo-50 active:bg-indigo-100 focus-visible:ring-white focus-visible:ring-offset-indigo-800`}>화주로 가입하기</Link>
            <a href="#top-search" className={`${BTN} h-14 w-full border border-indigo-300 text-lg text-white hover:bg-white/10 active:bg-white/20 focus-visible:ring-white focus-visible:ring-offset-indigo-800`}>요금 먼저 확인하기</a>
            <p className="mt-1 text-[14px] text-indigo-200">로그인하지 않아도 요금은 볼 수 있어요.</p>
            {/* 바코드 */}
            <div className="mt-6 flex items-end gap-3 text-white/90">
              <Barcode className="h-9 w-36" />
              <span className="pb-0.5 font-mono text-[14px] tracking-[0.18em] text-indigo-200">HWM 0001</span>
            </div>
          </div>
        </ReceiptPrint>
    </Stage>
  )
}

/** 운송장 출력: 위에 프린터 투입구, 판이 위에서부터 한 줄씩 끊기듯 인쇄되어 나옴 (인쇄 헤드 빛이 함께 내려감)
 * 화면에 들어올 때마다 다시 출력. 움직임 줄이기면 처음부터 다 보임. 출력 중엔 프린터 불이 깜빡
 * 안쪽 버튼 · 링크에 키보드 포커스가 들어오면 출력을 기다리지 않고 바로 다 보여 줌 (잘린 채로 포커스되지 않게) */
function ReceiptPrint({ className = '', children }) {
  const ref = useRef(null)
  const reduce = useReducedMotion()
  const [phase, setPhase] = useState(() => (reduce ? 'done' : 'wait')) // 'wait' | 'print' | 'done'

  useEffect(() => {
    const el = ref.current
    if (!el || reduce) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setPhase((p) => (p === 'wait' ? 'print' : p))
        else setPhase('wait') // 화면 밖으로 나가면 다시 감아 둠
      },
      { rootMargin: '-10% 0px -10% 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [reduce])

  const shown = reduce ? 'done' : phase
  return (
    <div ref={ref} className="relative" onFocus={() => setPhase('done')}>
      {/* 프린터 본체: 윗면 하이라이트 · 이름표 · 상태등 · 아래 배출구 */}
      <div className="relative z-20 -mx-2 rounded-2xl bg-gradient-to-b from-slate-700 via-slate-800 to-slate-900 px-5 pb-3 pt-2.5 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.7),inset_0_1px_0_rgba(255,255,255,0.18)] sm:-mx-4 sm:px-7" aria-hidden="true">
        <div className="flex items-center justify-between text-[11px] font-semibold tracking-[0.12em] text-slate-400">
          <span>HWAMUL·ITDA&nbsp;&nbsp;WAYBILL PRINTER</span>
          <span className="flex items-center gap-2">
            <span className={shown === 'print' ? 'text-emerald-300' : 'text-slate-400'}>{shown === 'print' ? 'PRINTING' : shown === 'done' ? 'READY' : 'STANDBY'}</span>
            <span className={`h-2 w-2 rounded-full ${shown === 'print' ? 'receipt-led bg-emerald-400 shadow-[0_0_8px_2px_rgba(52,211,153,0.7)]' : shown === 'done' ? 'bg-emerald-400' : 'bg-slate-600'}`} />
          </span>
        </div>
        {/* 배출구 */}
        <div className="mt-2 h-2.5 rounded-full bg-black shadow-[inset_0_2px_3px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.08)]" />
      </div>
      <div
        className={`receipt-paper relative -mt-2.5 ${shown === 'print' ? 'receipt-print' : shown === 'wait' ? 'receipt-wait' : ''}`}
        onAnimationEnd={(e) => e.target === e.currentTarget && setPhase('done')}
      >
        <div className={`receipt-edge ${className}`}>{children}</div>
        {/* 배출구 바로 아래 그늘 (종이가 기기 밑에서 나오는 느낌) */}
        <span className="pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-gradient-to-b from-black/35 to-transparent" aria-hidden="true" />
        {shown === 'print' && <span className="receipt-head" aria-hidden="true" />}
      </div>
    </div>
  )
}

/** 바코드 (모양만, 고정 무늬) */
const BARS = [3, 1, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 1, 1, 3, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 1, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 1, 1]
// 막대 시작 위치를 미리 계산 (렌더 중에 값을 바꾸지 않게)
const BAR_X = BARS.reduce((acc, w, i) => [...acc, i === 0 ? 0 : acc[i - 1] + BARS[i - 1]], [])
const BAR_W = BARS.reduce((a, w) => a + w, 0)
function Barcode({ className = '' }) {
  return (
    <svg viewBox={`0 0 ${BAR_W} 40`} preserveAspectRatio="none" className={className} fill="currentColor" aria-hidden="true">
      {BARS.map((w, i) => (i % 2 === 0 ? <rect key={i} x={BAR_X[i]} y="0" width={w} height="40" /> : null))}
    </svg>
  )
}
