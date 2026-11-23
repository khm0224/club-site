import { useEffect, useRef, useState } from 'react'
import TruckPhoto from './TruckPhoto'
import { dateTime } from '../../utils/format'

/*
 * 차량 상태 그림 (내 차량 목록 가운데) — 컨셉 보드 화물차 사진 + 상태마다 짧은 연출
 *   연출은 처음 그릴 때 · 상태가 바뀔 때 한 번만(2초 안), 그 뒤엔 끝 모양으로 멈춤 (design.md 2.6, 앱 화면 끝없는 반복 없음)
 *   AVAILABLE  : 시동 걸린 채 대기 — 차체 미세 떨림 · 뒤쪽 배기 연기
 *   MAINTENANCE: 정비소 2주식 리프트 — 기둥 두 개 사이에서 차가 올라가 멈춤 · 기둥 위 경광등 두 번 깜빡
 *   INACTIVE   : 흑백으로 주차, 라바콘 — 움직임 없음
 *   승인 전 차량: 흐리게 + 점선 테두리 — 움직임 없음
 * 아래 한 줄 설명은 상태색 점 + 굵은 글씨로 강조 (그림과 같은 가운데 축)
 * 성능: 사진 1장(webp, 30KB 안팎) + CSS transform · opacity 애니메이션만
 *       화면 밖이면 IntersectionObserver 로 일시정지, 움직임 줄이기 설정이면 정지 그림
 * type: CARGO | BOX | WING_BODY | REFRIGERATED | FREEZER (vehicleType)
 */
const TEXT = {
  idle: { dot: 'bg-emerald-500', title: '시동 대기 중', sub: '맞는 공고에 바로 지원할 수 있어요', tone: 'text-emerald-700' },
  fix: { dot: 'bg-amber-500', title: '정비 중', sub: '공고 매칭에서 잠시 빠져요', tone: 'text-amber-700' },
  off: { dot: 'bg-slate-400', title: '운행 중지', sub: '공고 매칭에서 빠져요', tone: 'text-slate-700' },
  pending: { dot: 'bg-slate-300', title: '승인 전', sub: '검증을 마치면 쓸 수 있어요', tone: 'text-slate-700' },
}

// suspendedUntil: 기사가 일시 정지 중이면 끝나는 시각. 대기 중인 차의 설명을 "바로 지원할 수 있어요" 대신 지원 불가로 바꿈 (그림은 그대로)
// tone="console"(기사 차량 목록, 작은모양_통일 규칙 3 · 4 · 12): 움직임 없음(끝 모양) · 승인 전 점선 칸 네모 · 아래 줄은 점 없이 글자만(상태는 줄의 StatusBox 가 보여 줌). 기본은 그대로
export default function VehicleScene({ status, type, approved = true, suspendedUntil = null, className = '', tone }) {
  const con = tone === 'console'
  const ref = useRef(null)
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '40px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const mode = !approved ? 'pending' : status === 'MAINTENANCE' ? 'fix' : status === 'INACTIVE' ? 'off' : 'idle'
  const txt = mode === 'idle' && suspendedUntil
    ? { ...TEXT.idle, sub: `일시 정지 중이라 지원할 수 없어요 (${dateTime(suspendedUntil)}까지)` }
    : TEXT[mode]
  const photo = {
    idle: 'vs-idle',
    fix: '',
    off: 'grayscale opacity-60',
    pending: 'grayscale opacity-35',
  }[mode]

  return (
    <div ref={ref} data-paused={visible ? undefined : ''} className={`vs ${con ? 'vs-still' : ''} flex flex-col items-center ${className}`}>
      {/* 그림 칸: 높이 고정 + 바닥 맞춤 → 차종마다 사진 비율이 달라도 글 줄이 같은 자리 */}
      {/* key=mode: 상태(승인 포함)가 바뀌면 그림 칸을 새로 그려 연출을 한 번 다시 재생 */}
      <div key={mode} className={`flex h-[92px] w-[240px] items-end justify-center ${mode === 'pending' && !con ? 'rounded-lg border-2 border-dashed border-slate-300' : ''}`} aria-hidden="true">
        {/* 연출 위치는 사진 기준 (사진 폭에 맞춘 상자 안) */}
        <div className="relative h-[86px] w-fit">
          {mode === 'fix' ? (
            <>
              {/* 바닥 그림자는 바닥에 그대로, 차 + 리프트 팔만 올라감 */}
              <span className="absolute inset-x-[8%] bottom-[1%] h-[9%] rounded-[50%] bg-slate-900/20 blur-[6px]" />
              <div className="vs-lift relative h-full">
                <TruckPhoto type={type} className="h-full" imgClassName="!h-full !w-auto" shadow={false} />
                {/* 리프트 팔: 차 밑을 받치는 회색 막대 (앞 · 뒤) */}
                <span className="absolute bottom-[10%] -left-[7%] h-[4%] w-[30%] rounded-sm bg-gradient-to-b from-slate-400 to-slate-600" />
                <span className="absolute bottom-[10%] -right-[7%] h-[4%] w-[30%] rounded-sm bg-gradient-to-b from-slate-400 to-slate-600" />
              </div>
            </>
          ) : (
            <TruckPhoto type={type} className="h-full" imgClassName={`!h-full !w-auto ${photo}`} shadow={mode !== 'pending'} />
          )}

          {mode === 'idle' && (
            <span className="absolute bottom-[16%] right-[2%] h-3 w-3">
              <span className="vs-puff absolute inset-0 rounded-full bg-slate-300" />
              <span className="vs-puff vs-puff-2 absolute inset-0 rounded-full bg-slate-300" />
              <span className="vs-puff vs-puff-3 absolute inset-0 rounded-full bg-slate-300" />
            </span>
          )}

          {mode === 'fix' && (
            <>
              {/* 2주식 리프트 기둥 (앞 · 뒤) + 바닥 판 + 기둥 위 경광등 */}
              {['-left-[11%]', '-right-[11%]'].map((pos) => (
                <span key={pos} className={`absolute bottom-0 ${pos} flex h-[118%] w-[7%] flex-col items-center`}>
                  <span className={`vs-blink h-[7%] w-[70%] rounded-sm bg-amber-400 ${con ? '' : 'shadow-[0_0_8px_rgba(245,158,11,0.8)]'}`} />
                  <span className="mt-[2px] w-full flex-1 rounded-t-sm bg-[linear-gradient(90deg,#1E40AF,#3B82F6_45%,#1D4ED8)] shadow-[inset_-1px_0_0_rgba(255,255,255,0.25)]" />
                  <span className={`h-[6%] w-[180%] rounded-sm ${con ? 'bg-amber-500' : 'bg-[repeating-linear-gradient(135deg,#F59E0B_0_4px,#1F2937_4px_8px)]'}`} />
                </span>
              ))}
            </>
          )}

          {mode === 'off' && (
            <svg viewBox="0 0 20 28" className="absolute bottom-[2%] -left-[10%] w-[9%]"><path d="M10 0l7 25H3z" fill="#FB923C" /><path d="M7.2 9h5.6M5.4 16h9.2" stroke="#fff" strokeWidth="3" /><rect x="0" y="24" width="20" height="4" rx="1" fill="#EA580C" /></svg>
          )}
        </div>
      </div>

      {/* 상태 한 줄 (강조) */}
      {con ? (
        <p className="mt-2 whitespace-nowrap text-[15px] leading-[22px]">
          <b className="font-extrabold text-neutral-900">{txt.title}</b> <span className="font-semibold text-neutral-600">{txt.sub}</span>
        </p>
      ) : (
        <p className="mt-2 flex items-center gap-2 whitespace-nowrap text-[14px]">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${txt.dot}`} aria-hidden="true" />
          <b className={`font-bold ${txt.tone}`}>{txt.title}</b>
          <span className="font-medium text-slate-600">{txt.sub}</span>
        </p>
      )}
    </div>
  )
}
