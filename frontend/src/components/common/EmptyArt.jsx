/*
 * 빈 화면 그림 — 기본 빈 화면(정면 회색 트럭)과 같은 그림체로, 상태마다 다른 장면
 *   REQUESTED(배차 대기) : 트럭 + 주황 시계 배지(바늘이 돎) · 말줄임 점이 깜빡
 *   ASSIGNED(배차 완료)  : 트럭 + 남색 기사 확인 배지(체크가 그려짐)
 *   IN_TRANSIT · ACTIVE · PICKED_UP(운송 중) : 전조등 켜고 통통 달리는 트럭 · 발밑 도로 점선이 다가옴
 *   COMPLETED(완료) · DELIVERED(하차 완료) : 트럭 + 옆에 내려둔 상자 · 초록 체크 배지
 *   CANCELLED(취소)       : 흐린 트럭 + 라바콘 · 회색 X 배지
 * 움직임은 transform · opacity · stroke-dashoffset 만, 처음 나타날 때 한 번(2초 안)만 움직이고 멈춤 · 움직임 줄이기면 처음부터 정지 (index.css ea-*, design.md 2.6)
 * kind 에 맞는 장면이 없으면 fallback(기본 빈 트럭 그림)
 */
const BADGE = {
  REQUESTED: { fill: '#FFFBEB', ring: '#FDE68A', ink: '#D97706', icon: 'clock' },
  ASSIGNED: { fill: '#EEF2FF', ring: '#C7D2FE', ink: '#4F46E5', icon: 'driver' },
  COMPLETED: { fill: '#ECFDF5', ring: '#A7F3D0', ink: '#059669', icon: 'check' },
  CANCELLED: { fill: '#F1F5F9', ring: '#E2E8F0', ink: '#64748B', icon: 'x' },
}

// tone="console"(기사 화면): 같은 그림을 움직임 없이(ea-* 없음 = 마지막 장면 그대로) + 트럭 안 9px "화물잇다" 글자 없이. 기본은 그대로
export default function EmptyArt({ kind, fallback = null, tone }) {
  // 같은 장면을 쓰는 상태 코드 (요청 PICKED_UP = 운송 중, DELIVERED = 하차 완료)
  const k = { ACTIVE: 'IN_TRANSIT', PICKED_UP: 'IN_TRANSIT', DELIVERED: 'COMPLETED' }[kind] ?? kind
  if (!['REQUESTED', 'ASSIGNED', 'IN_TRANSIT', 'COMPLETED', 'CANCELLED'].includes(k)) return fallback
  const moving = k === 'IN_TRANSIT'
  const b = BADGE[k]
  const still = tone === 'console'
  const a = (cls) => (still ? undefined : cls) // 움직임 클래스 (console 이면 빼고)
  return (
    <svg viewBox="0 0 200 116" width="200" height="116" className="overflow-visible" aria-hidden="true">
      {/* 바닥 그림자: 바퀴 바로 밑 (뜨지 않게) */}
      <ellipse cx="100" cy="103" rx="62" ry="4" fill="#E2E8F0" />
      <ellipse cx="62" cy="102.5" rx="10" ry="2" fill="#CBD5E1" />
      <ellipse cx="138" cy="102.5" rx="10" ry="2" fill="#CBD5E1" />

      {/* 운송 중: 발밑 도로 점선이 앞으로 다가옴 */}
      {moving && (
        <g stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round">
          <line x1="100" y1="104" x2="100" y2="116" strokeDasharray="5 6" className={a('ea-road')} />
          <line x1="52" y1="104" x2="40" y2="116" opacity="0.6" />
          <line x1="148" y1="104" x2="160" y2="116" opacity="0.6" />
        </g>
      )}

      {/* 완료: 옆에 내려둔 상자 */}
      {k === 'COMPLETED' && (
        <g transform="translate(150 79)">
          <rect width="26" height="24" rx="2" fill="#E8C9A0" stroke="#C9A06B" strokeWidth="1.5" />
          <rect x="10" width="6" height="24" fill="#F3DFC1" />
          <rect x="3" y="15" width="8" height="5" rx="1" fill="#fff" opacity="0.9" />
        </g>
      )}

      {/* 취소: 라바콘 */}
      {k === 'CANCELLED' && (
        <g transform="translate(18 67)">
          <path d="M12 0l9 32H3z" fill="#FDBA74" />
          <path d="M8.6 11h6.8M6.4 20h11.2" stroke="#fff" strokeWidth="3.5" />
          <rect x="0" y="31" width="24" height="5" rx="1.5" fill="#FB923C" />
        </g>
      )}

      {/* 트럭 (정면) */}
      <g className={moving ? a('ea-bob-g') ?? '' : ''} opacity={k === 'CANCELLED' ? 0.6 : 1}>
        <g transform="translate(20 0)">
          <rect x="40" y="8" width="80" height="34" rx="4" fill="#E2E8F0" />
          <path d="M58 14v22M73 14v22M87 14v22M102 14v22" stroke="#CBD5E1" strokeWidth="5" strokeLinecap="round" />
          <path d="M26 48q0-6 6-6h96q6 0 6 6v42H26z" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="2" />
          <path d="M36 50h88l6 14H30z" fill="#E2E8F0" />
          {!still && <text x="80" y="79" textAnchor="middle" fontSize="9" fontWeight="700" fill="#94A3B8" fontFamily="inherit">화물잇다</text>}
          {/* 전조등 (운송 중이면 켜짐) */}
          <rect x="32" y="84" width="22" height="7" rx="3.5" fill={moving ? '#FDE68A' : '#94A3B8'} className={moving ? a('ea-lamp') ?? '' : ''} />
          <rect x="106" y="84" width="22" height="7" rx="3.5" fill={moving ? '#FDE68A' : '#94A3B8'} className={moving ? a('ea-lamp') ?? '' : ''} />
          <rect x="64" y="85" width="32" height="5" rx="2" fill="#CBD5E1" />
          <rect x="34" y="92" width="16" height="10" rx="2" fill="#94A3B8" />
          <rect x="110" y="92" width="16" height="10" rx="2" fill="#94A3B8" />
          {moving && (
            <g fill="#FEF3C7" opacity="0.45" style={{ mixBlendMode: 'multiply' }}>
              <path d="M33 91l-10 12h26l5-12z" className={a('ea-beam')} />
              <path d="M127 91l10 12h-26l-5-12z" className={a('ea-beam')} />
            </g>
          )}
        </g>
      </g>

      {/* 운송 중: 옆으로 지나가는 속도선 */}
      {moving && (
        <g stroke="#BAE6FD" strokeWidth="3" strokeLinecap="round">
          <line x1="168" y1="52" x2="186" y2="52" className={a('ea-speed-l')} />
          <line x1="172" y1="64" x2="194" y2="64" className={a('ea-speed-l [animation-delay:0.2s]')} />
          <line x1="14" y1="58" x2="32" y2="58" className={a('ea-speed-l [animation-delay:0.1s]')} />
        </g>
      )}

      {/* 상태 배지 (오른쪽 위) */}
      {b && (
        <g className={a('ea-float')}>
          <circle cx="166" cy="20" r="18" fill={b.fill} stroke={b.ring} strokeWidth="4" />
          <g transform="translate(154 8)" fill="none" stroke={b.ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            {b.icon === 'clock' && (
              <>
                <circle cx="12" cy="12" r="8.5" />
                <path d="M12 12V7" className={a('ea-hand')} style={{ transformOrigin: '12px 12px', transformBox: 'view-box' }} />
                <path d="M12 12l3.2 2" />
              </>
            )}
            {b.icon === 'driver' && (
              <>
                <circle cx="10" cy="8" r="3.5" />
                <path d="M3.5 19a6.5 6.5 0 0113 0" />
                <path d="M16 11.5l2 2 3.5-4" className={a('ea-draw')} pathLength="1" />
              </>
            )}
            {b.icon === 'check' && <path d="M6 12.5l4 4L18.5 8" strokeWidth="2.8" className={a('ea-draw')} pathLength="1" />}
            {b.icon === 'x' && <path d="M8 8l8 8M16 8l-8 8" />}
          </g>
        </g>
      )}

      {/* 배차 대기: 말줄임 점 */}
      {k === 'REQUESTED' && (
        <g fill="#F59E0B">
          {[0, 1, 2].map((i) => <circle key={i} cx={156 + i * 9} cy="48" r="2.4" className={a('ea-dot')} style={{ animationDelay: `${i * 0.2}s` }} />)}
        </g>
      )}
    </svg>
  )
}
