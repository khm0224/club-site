import { useEffect, useRef, useState } from 'react'

/*
 * 차량 상태 그림 (내 차량 목록 가운데) — 상태마다 다른 짧은 연출
 *   AVAILABLE  : 시동 걸린 채 대기 — 차체 미세 떨림 · 배기 연기 · 전조등 깜빡
 *   MAINTENANCE: 잭으로 들어 올린 차 + 렌치가 바퀴를 조임 · 경광등
 *   RETIRED    : 회색으로 주차, 라바콘 — 움직임 없음
 *   승인 전 차량: 점선 윤곽 + "승인 전" (움직임 없음)
 * 성능: SVG 하나 + CSS transform · opacity 애니메이션만 (레이아웃 · 페인트 다시 안 함)
 *       화면 밖으로 나가면 IntersectionObserver 로 일시정지, 움직임 줄이기 설정이면 정지 그림
 * type: CARGO | WING | REFRIGERATED (vehicleType)
 */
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
  const body = mode === 'off' || mode === 'pending' ? '#CBD5E1' : type === 'REFRIGERATED' ? '#E0F2FE' : '#EEF2FF'
  const line = mode === 'off' || mode === 'pending' ? '#94A3B8' : '#334155'
  const cab = mode === 'off' || mode === 'pending' ? '#E2E8F0' : '#4F46E5'

  return (
    <div ref={ref} data-paused={visible ? undefined : ''} className={`vs ${className}`} aria-hidden="true">
      <svg viewBox="0 0 220 84" className="h-full w-full overflow-visible">
        {/* 바닥 */}
        <line x1="6" y1="72" x2="214" y2="72" stroke="#E2E8F0" strokeWidth="2" strokeLinecap="round" />

        {/* 정비: 잭 */}
        {mode === 'fix' && (
          <g>
            <rect x="128" y="64" width="22" height="8" rx="1.5" fill="#F59E0B" />
            <path d="M132 64l7-10 7 10" fill="none" stroke="#B45309" strokeWidth="2.5" strokeLinejoin="round" />
          </g>
        )}

        {/* 차 전체 (상태별 움직임) */}
        <g className={mode === 'idle' ? 'vs-idle' : ''} transform={mode === 'fix' ? 'translate(0 -6) rotate(-2 110 60)' : undefined}>
          {/* 짐칸 */}
          {type === 'CARGO' ? (
            <g fill={body} stroke={line} strokeWidth="2.2" strokeLinejoin="round" strokeDasharray={mode === 'pending' ? '5 4' : undefined}>
              <rect x="22" y="40" width="104" height="18" rx="2" />
              <path d="M40 40v18M58 40v18M76 40v18M94 40v18M112 40v18" />
            </g>
          ) : (
            <g strokeDasharray={mode === 'pending' ? '5 4' : undefined}>
              <rect x="22" y="16" width="104" height="42" rx="3" fill={body} stroke={line} strokeWidth="2.2" />
              {type === 'WING' && <path d="M22 26h104" stroke={line} strokeWidth="1.6" opacity="0.5" />}
              {type === 'REFRIGERATED' && (
                <g stroke={mode === 'off' || mode === 'pending' ? '#94A3B8' : '#0284C7'} strokeWidth="2" strokeLinecap="round" className={mode === 'idle' ? 'vs-frost' : ''}>
                  <path d="M74 27v20M65.3 32l17.4 10M82.7 32l-17.4 10" />
                </g>
              )}
            </g>
          )}
          {/* 운전석 */}
          <path d="M126 58V28h22l14 14v16z" fill={cab} stroke={line} strokeWidth="2.2" strokeLinejoin="round" strokeDasharray={mode === 'pending' ? '5 4' : undefined} />
          <path d="M131 33h15l9 9h-24z" fill="#fff" opacity={mode === 'off' || mode === 'pending' ? 0.7 : 0.9} />
          {/* 전조등 */}
          <rect x="158" y="48" width="5" height="4" rx="1" fill={mode === 'idle' ? '#FDE68A' : '#E2E8F0'} className={mode === 'idle' ? 'vs-light' : ''} />
          {/* 경광등 (정비) */}
          {mode === 'fix' && <rect x="134" y="22" width="9" height="6" rx="2" fill="#F59E0B" className="vs-blink" />}
          {/* 바퀴 */}
          {[48, 104, 146].map((x) => (
            <g key={x}>
              <circle cx={x} cy="62" r="9" fill="#1E293B" opacity={mode === 'off' || mode === 'pending' ? 0.45 : 1} />
              <circle cx={x} cy="62" r="3.5" fill="#E2E8F0" />
            </g>
          ))}
        </g>

        {/* 대기: 배기 연기 */}
        {mode === 'idle' && (
          <g fill="#CBD5E1">
            <circle cx="16" cy="60" r="4" className="vs-puff" />
            <circle cx="16" cy="60" r="4" className="vs-puff vs-puff-2" />
            <circle cx="16" cy="60" r="4" className="vs-puff vs-puff-3" />
          </g>
        )}

        {/* 정비: 렌치 */}
        {mode === 'fix' && (
          <g className="vs-wrench" style={{ transformOrigin: '146px 56px' }}>
            <path d="M146 56l22 -14" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
            <circle cx="170" cy="40.5" r="5" fill="none" stroke="#64748B" strokeWidth="3" />
          </g>
        )}

        {/* 운행 중지: 라바콘 */}
        {mode === 'off' && (
          <g transform="translate(184 46)">
            <path d="M6 0l7 26H-1z" fill="#FB923C" />
            <path d="M3.4 10h5.2M1.7 17h8.6" stroke="#fff" strokeWidth="3" />
            <rect x="-4" y="24" width="20" height="3" rx="1" fill="#EA580C" />
          </g>
        )}
      </svg>
    </div>
  )
}
