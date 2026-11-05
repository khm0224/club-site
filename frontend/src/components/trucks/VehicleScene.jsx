import { useEffect, useRef, useState } from 'react'
import TruckPhoto from './TruckPhoto'

/*
 * 차량 상태 그림 (내 차량 목록 가운데) — 컨셉 보드 화물차 사진 + 상태마다 짧은 연출
 *   AVAILABLE  : 시동 걸린 채 대기 — 차체 미세 떨림 · 뒤쪽 배기 연기
 *   MAINTENANCE: 앞쪽이 살짝 들린 차 + 잭 · 렌치 · 경광등
 *   RETIRED    : 흑백으로 주차, 라바콘 — 움직임 없음
 *   승인 전 차량: 흐리게 + 점선 테두리 — 움직임 없음
 * 아래 한 줄 설명은 상태색 점 + 굵은 글씨로 강조 (그림과 같은 가운데 축)
 * 성능: 사진 1장(webp, 30KB 안팎) + CSS transform · opacity 애니메이션만
 *       화면 밖이면 IntersectionObserver 로 일시정지, 움직임 줄이기 설정이면 정지 그림
 * type: CARGO | WING | REFRIGERATED (vehicleType)
 */
const TEXT = {
  idle: { dot: 'bg-emerald-500', ping: true, title: '시동 대기 중', sub: '맞는 공고에 바로 지원할 수 있어요', tone: 'text-emerald-700' },
  fix: { dot: 'bg-amber-500', title: '정비 중', sub: '공고 매칭에서 잠시 빠져요', tone: 'text-amber-700' },
  off: { dot: 'bg-slate-400', title: '운행 중지', sub: '공고 매칭에서 빠져요', tone: 'text-slate-700' },
  pending: { dot: 'bg-slate-300', title: '승인 전', sub: '검증을 마치면 쓸 수 있어요', tone: 'text-slate-700' },
}

export default function VehicleScene({ status, type, approved = true, className = '' }) {
  const ref = useRef(null)
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '40px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const mode = !approved ? 'pending' : status === 'MAINTENANCE' ? 'fix' : status === 'RETIRED' ? 'off' : 'idle'
  const txt = TEXT[mode]
  const photo = {
    idle: 'vs-idle',
    fix: '[transform:translateY(-5%)_rotate(-2deg)] origin-bottom-right',
    off: 'grayscale opacity-60',
    pending: 'grayscale opacity-35',
  }[mode]

  return (
    <div ref={ref} data-paused={visible ? undefined : ''} className={`vs flex flex-col items-center ${className}`}>
      {/* 그림 칸: 높이 고정 + 바닥 맞춤 → 차종마다 사진 비율이 달라도 글 줄이 같은 자리 */}
      <div className={`flex h-[92px] w-[240px] items-end justify-center ${mode === 'pending' ? 'rounded-lg border-2 border-dashed border-slate-300' : ''}`} aria-hidden="true">
        {/* 연출 위치는 사진 기준 (사진 폭에 맞춘 상자 안) */}
        <div className="relative h-[86px] w-fit">
          <TruckPhoto type={type} className="h-full" imgClassName={`!h-full !w-auto ${photo}`} shadow={mode !== 'pending'} />

          {mode === 'idle' && (
            <span className="absolute bottom-[16%] right-[2%] h-3 w-3">
              <span className="vs-puff absolute inset-0 rounded-full bg-slate-300" />
              <span className="vs-puff vs-puff-2 absolute inset-0 rounded-full bg-slate-300" />
              <span className="vs-puff vs-puff-3 absolute inset-0 rounded-full bg-slate-300" />
            </span>
          )}

          {mode === 'fix' && (
            <>
              <svg viewBox="0 0 24 14" className="absolute bottom-[2%] left-[22%] w-[11%]"><rect x="1" y="9" width="22" height="5" rx="1.5" fill="#F59E0B" /><path d="M5 9l7-8 7 8" fill="none" stroke="#B45309" strokeWidth="2.4" strokeLinejoin="round" /></svg>
              <svg viewBox="0 0 30 30" className="vs-wrench absolute bottom-[6%] -left-[6%] w-[13%]" style={{ transformOrigin: '80% 80%' }}><path d="M24 24L9 9" stroke="#475569" strokeWidth="4" strokeLinecap="round" /><circle cx="7" cy="7" r="5" fill="none" stroke="#475569" strokeWidth="3" /></svg>
              <span className="vs-blink absolute left-[30%] top-[2%] h-2.5 w-5 rounded-sm bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.8)]" />
            </>
          )}

          {mode === 'off' && (
            <svg viewBox="0 0 20 28" className="absolute bottom-[2%] -left-[10%] w-[9%]"><path d="M10 0l7 25H3z" fill="#FB923C" /><path d="M7.2 9h5.6M5.4 16h9.2" stroke="#fff" strokeWidth="3" /><rect x="0" y="24" width="20" height="4" rx="1" fill="#EA580C" /></svg>
          )}
        </div>
      </div>

      {/* 상태 한 줄 (강조) */}
      <p className="mt-2 flex items-center gap-2 whitespace-nowrap text-[14px]">
        <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
          {txt.ping && <span className={`absolute inset-0 animate-ping rounded-full opacity-60 motion-reduce:hidden ${txt.dot}`} />}
          <span className={`relative h-2.5 w-2.5 rounded-full ${txt.dot}`} />
        </span>
        <b className={`font-bold ${txt.tone}`}>{txt.title}</b>
        <span className="font-medium text-slate-600">{txt.sub}</span>
      </p>
    </div>
  )
}
