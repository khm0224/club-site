import { useId } from 'react'

/*
 * 메인 "차량 안내" 카드의 화물차 그림 (직접 그린 SVG) + 호버 애니메이션
 * 한 바퀴 흐름(t: 0→1): ① 짐 싣기 ② 출발(살짝 주저앉았다 가속, 배기가스·속도선, 바퀴 회전)
 *                      ③ 빈 차가 오른쪽에서 들어와 브레이크 걸며 제자리 → 끝 장면 = 처음 장면
 * - CargoTruck: 문짝이 튕기듯 열리고 박스가 하나씩 실릴 때마다 차가 살짝 눌림, 문 닫고 결박끈
 * - WingTruck: 윙이 열리고 지게차가 팔레트를 실은 뒤 빠지고, 윙이 천천히 닫힘
 * - ColdTruck: 성에가 번지고 12°C → -18°C, 출발할 때 찬 공기가 꼬리처럼 따라감
 * time: 재생 중 흐르는 초 (팬·눈)
 */

const clamp = (v) => Math.min(1, Math.max(0, v))
const seg = (t, a, b) => clamp((t - a) / (b - a))
const lerp = (a, b, x) => a + (b - a) * x
const easeOut = (x) => 1 - (1 - x) ** 3
const easeIn = (x) => x * x * x
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const easeOutBack = (x, s = 1.4) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2
const pulse = (t, a, b) => (t > a && t < b ? Math.sin(Math.PI * seg(t, a, b)) : 0)

/* 출발 · 도착 구간 */
const DEP = [0.58, 0.77]
const ARR = [0.79, 1]
const OFF = 470

/** 차 전체 위치·기울기. gone: 화면 밖, fresh: 새로 들어온 빈 차 */
function drive(t) {
  if (t < DEP[0]) {
    const pre = pulse(t, DEP[0] - 0.04, DEP[0]) // 출발 직전 살짝 주저앉음
    return { x: 0, tilt: 0, squat: pre * 1.8, speed: 0, fresh: false }
  }
  if (t <= DEP[1]) {
    const k = seg(t, DEP[0], DEP[1])
    return { x: -OFF * easeIn(k), tilt: Math.sin(Math.min(1, k * 2.2) * Math.PI) * 1.4, squat: 0, speed: k, fresh: false, leaving: k }
  }
  if (t < ARR[0]) return { x: -OFF, tilt: 0, squat: 0, speed: 0, fresh: true, gone: true }
  const k = seg(t, ARR[0], ARR[1])
  const brake = pulse(t, ARR[0] + (ARR[1] - ARR[0]) * 0.55, ARR[1])
  return { x: OFF * (1 - easeOutBack(k, 0.6)), tilt: -brake * 1.2, squat: brake * 1.2, speed: 1 - k, fresh: true, arriving: k }
}

/** 차가 움직일 때의 그룹 · 그림자 · 배기가스 · 속도선 */
function Moving({ d, children, tailX = 342 }) {
  const rot = 0
  return (
    <>
      <Shadow x={178 + d.x} o={d.gone ? 0 : 1} />
      {/* 속도선 */}
      {d.speed > 0.08 && !d.gone && (
        <g stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" opacity={Math.min(1, d.speed * 1.5) * 0.7}>
          {[GROUND - 70, GROUND - 46, GROUND - 22].map((y, i) => (
            <line key={y} x1={tailX + 8 + d.x + i * 6} y1={y} x2={tailX + 8 + d.x + i * 6 + 30 * d.speed + 10} y2={y} />
          ))}
        </g>
      )}
      {/* 배기가스 (출발할 때) */}
      {d.leaving !== undefined &&
        [0, 1, 2].map((i) => {
          const ph = clamp(d.leaving * 3 - i * 0.35)
          return <circle key={i} cx={tailX - 8 + d.x + ph * 34} cy={GROUND - 30 - ph * 14} r={3 + ph * 9} fill="#CBD5E1" opacity={(1 - ph) * 0.8 * (ph > 0 ? 1 : 0)} />
        })}
      <g transform={`translate(${d.x} ${d.squat}) rotate(${d.tilt + rot} 180 ${GROUND})`}>{children}</g>
    </>
  )
}

const wheelRot = (d, r = 20) => (d.x / r) * (180 / Math.PI)

/* ───────────── 공통 부품 ───────────── */

function Defs({ u }) {
  return (
    <defs>
      <linearGradient id={`${u}-cab`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="0.55" stopColor="#F1F5F9" />
        <stop offset="1" stopColor="#CBD5E1" />
      </linearGradient>
      <linearGradient id={`${u}-glass`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#E0F2FE" />
        <stop offset="0.5" stopColor="#7DD3FC" />
        <stop offset="1" stopColor="#1E3A8A" />
      </linearGradient>
      <radialGradient id={`${u}-rim`} cx="0.4" cy="0.35" r="0.8">
        <stop offset="0" stopColor="#F8FAFC" />
        <stop offset="0.6" stopColor="#CBD5E1" />
        <stop offset="1" stopColor="#64748B" />
      </radialGradient>
      <linearGradient id={`${u}-metal`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#F8FAFC" />
        <stop offset="0.5" stopColor="#CBD5E1" />
        <stop offset="1" stopColor="#94A3B8" />
      </linearGradient>
      <linearGradient id={`${u}-box`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="1" stopColor="#E2E8F0" />
      </linearGradient>
      <linearGradient id={`${u}-inside`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#1E293B" />
        <stop offset="1" stopColor="#334155" />
      </linearGradient>
      <linearGradient id={`${u}-kraft`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#E3B07A" />
        <stop offset="1" stopColor="#B87A3D" />
      </linearGradient>
      <linearGradient id={`${u}-yellow`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FDE047" />
        <stop offset="1" stopColor="#EAB308" />
      </linearGradient>
      <linearGradient id={`${u}-frost`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.95" />
        <stop offset="0.5" stopColor="#E0F2FE" stopOpacity="0.75" />
        <stop offset="1" stopColor="#BAE6FD" stopOpacity="0.9" />
      </linearGradient>
    </defs>
  )
}

const GROUND = 190

function Shadow({ x = 178, w = 168, o = 1 }) {
  return <ellipse cx={x} cy={GROUND + 2} rx={w} ry="6" fill="#0F172A" opacity={0.13 * o} />
}

function Wheel({ u, cx, r = 20, rot = 0 }) {
  const cy = GROUND - r
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#111827" />
      <circle cx={cx} cy={cy} r={r - 2.5} fill="none" stroke="#1F2937" strokeWidth="2.5" strokeDasharray="2.5 2.5" />
      <circle cx={cx} cy={cy} r={r * 0.56} fill={`url(#${u}-rim)`} />
      <g transform={`rotate(${rot} ${cx} ${cy})`}>
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <circle key={a} cx={cx + Math.cos((a * Math.PI) / 180) * r * 0.33} cy={cy + Math.sin((a * Math.PI) / 180) * r * 0.33} r="1.5" fill="#475569" />
        ))}
        <rect x={cx - 0.8} y={cy - r * 0.5} width="1.6" height={r * 0.22} fill="#64748B" />
      </g>
      <circle cx={cx} cy={cy} r="3.2" fill="#94A3B8" />
    </g>
  )
}

/** 캡오버 운전석 (포터·마이티 계열 측면). x: 운전석 뒤쪽 끝, top: 지붕 높이 */
function Cab({ u, x = 104, top = 72 }) {
  const f = x - 84 // 앞쪽 끝
  return (
    <g>
      {/* 사이드미러 */}
      <path d={`M${f + 4} ${top + 34} h-7 v20`} stroke="#334155" strokeWidth="2.2" fill="none" />
      <rect x={f - 9} y={top + 30} width="6" height="24" rx="2" fill="#1E293B" />
      {/* 차체 */}
      <path d={`M${f + 2} ${GROUND - 26} V${top + 26} Q${f + 2} ${top} ${f + 26} ${top - 2} H${x} V${GROUND - 26} Z`} fill={`url(#${u}-cab)`} stroke="#94A3B8" strokeWidth="1" />
      {/* 창문 + 반사 */}
      <path d={`M${f + 10} ${top + 40} Q${f + 11} ${top + 10} ${f + 28} ${top + 8} H${x - 10} V${top + 42} H${f + 10} Z`} fill={`url(#${u}-glass)`} />
      <path d={`M${f + 32} ${top + 8} L${f + 44} ${top + 8} L${f + 20} ${top + 42} L${f + 10} ${top + 42} Z`} fill="#FFFFFF" opacity="0.4" />
      {/* 문 · 손잡이 */}
      <path d={`M${f + 44} ${top + 44} V${GROUND - 32} M${f + 44} ${top + 44} H${x - 2}`} stroke="#CBD5E1" strokeWidth="1.4" fill="none" />
      <rect x={x - 18} y={top + 52} width="11" height="3" rx="1.5" fill="#64748B" />
      {/* 브랜드 줄 */}
      <rect x={f + 2} y={GROUND - 54} width={x - f - 2} height="5" fill="#4338CA" />
      {/* 전조등 · 범퍼 · 발판 */}
      <rect x={f} y={GROUND - 64} width="7" height="12" rx="2" fill="#FDE68A" stroke="#F59E0B" strokeWidth="0.8" />
      <rect x={f - 4} y={GROUND - 40} width="40" height="13" rx="3" fill="#334155" />
      <rect x={f + 48} y={GROUND - 34} width="22" height="4" rx="1.5" fill="#475569" />
      {/* 앞바퀴 휀더 */}
      <path d={`M${f + 16} ${GROUND - 26} a26 26 0 0 1 52 0`} fill="#1E293B" />
    </g>
  )
}

function Chassis({ from = 20, to = 342 }) {
  return <rect x={from} y={GROUND - 36} width={to - from} height="9" rx="2" fill="#1E293B" />
}

function Box({ u, x, y, w = 44, h = 34, squash = 0 }) {
  return (
    <g transform={`translate(${x} ${y + h * squash}) scale(1 ${1 - squash})`}>
      <rect width={w} height={h} rx="2" fill={`url(#${u}-kraft)`} stroke="#9A6430" strokeWidth="0.8" />
      <rect x={w / 2 - 4} width="8" height={h} fill="#F5D7A8" opacity="0.8" />
      <rect x="5" y={h - 11} width="12" height="7" rx="1" fill="#FFFFFF" opacity="0.85" />
    </g>
  )
}

/* ───────────── 카고 ───────────── */

export function CargoTruck({ t = 0 }) {
  const u = useId().replace(/:/g, '')
  const d = drive(t)
  const floor = GROUND - 44
  const open = easeOut(seg(t, 0, 0.1))
  const close = easeOutBack(seg(t, 0.42, 0.5), 2)
  const gate = d.fresh ? 0 : open * (1 - close) // 1 = 완전히 열림 (닫힐 때 살짝 튕김)
  const sy = lerp(1, -0.9, gate)
  const boxes = [
    { x: 116, w: 58, h: 40 },
    { x: 180, w: 50, h: 32 },
    { x: 236, w: 62, h: 44 },
  ]
  const ends = boxes.map((_, i) => 0.22 + i * 0.09)
  const land = boxes.reduce((m, _, i) => Math.max(m, pulse(t, ends[i], ends[i] + 0.035)), 0)
  const strap = easeOut(seg(t, 0.5, 0.56))
  const rot = wheelRot(d)
  return (
    <svg viewBox="0 0 400 200" className="h-auto w-full overflow-hidden" aria-hidden="true">
      <Defs u={u} />
      <Moving d={{ ...d, squat: d.squat + land * 1.6 }}>
        <Chassis />
        <rect x="104" y={floor} width="236" height="8" fill="#475569" />
        <rect x="104" y={floor - 46} width="7" height="46" fill={`url(#${u}-metal)`} stroke="#94A3B8" strokeWidth="0.6" />
        <rect x="104" y={floor - 48} width="18" height="4" rx="1" fill="#94A3B8" />
        {/* 박스: 오른쪽에서 통통 튀어 들어와 착지 */}
        {!d.fresh &&
          boxes.map((b, i) => {
            const p = seg(t, ends[i] - 0.12, ends[i])
            if (p <= 0) return null
            const x = lerp(430, b.x, easeOut(p))
            const hop = Math.sin(Math.PI * p) * 26
            const sq = pulse(t, ends[i], ends[i] + 0.035) * 0.1
            return <Box key={i} u={u} x={x} y={floor - b.h - hop} w={b.w} h={b.h} squash={sq} />
          })}
        {/* 결박끈 */}
        {!d.fresh && strap > 0 && (
          <path d={`M112 ${floor - 2} L132 ${floor - 46} L300 ${floor - 46} L334 ${floor - 2}`} fill="none" stroke="#F97316" strokeWidth="2.2" strokeLinejoin="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - strap} />
        )}
        {/* 옆 문짝 */}
        <g transform={`translate(0 ${floor}) scale(1 ${sy}) translate(0 ${-floor})`}>
          <rect x="111" y={floor - 26} width="229" height="26" fill={sy > 0 ? `url(#${u}-metal)` : '#94A3B8'} stroke="#64748B" strokeWidth="0.8" />
          {Array.from({ length: 8 }, (_, i) => (
            <rect key={i} x={124 + i * 28} y={floor - 24} width="2" height="22" fill="#94A3B8" opacity="0.8" />
          ))}
          <rect x="111" y={floor - 26} width="229" height="3" fill="#FFFFFF" opacity="0.6" />
        </g>
        {/* 뒷문 */}
        <g transform={`rotate(${lerp(0, 92, gate)} 342 ${floor})`}>
          <rect x="336" y={floor - 26} width="6" height="26" fill={`url(#${u}-metal)`} stroke="#64748B" strokeWidth="0.6" />
        </g>
        <Cab u={u} x={104} top={74} />
        <Wheel u={u} cx={62} rot={rot} />
        <path d={`M240 ${GROUND - 26} a30 30 0 0 1 60 0`} fill="#1E293B" />
        <Wheel u={u} cx={270} rot={rot} />
      </Moving>
    </svg>
  )
}

/* ───────────── 윙바디 ───────────── */

function Forklift({ u, x, forkY, carrying, bob = 0, rot = 0 }) {
  const fy = GROUND - forkY
  return (
    <g transform={`translate(${x} ${bob})`}>
      {carrying && (
        <g>
          <rect x="-48" y={fy - 6} width="44" height="6" fill="#92400E" />
          <Box u={u} x={-47} y={fy - 34} w={42} h={28} />
          <Box u={u} x={-42} y={fy - 56} w={32} h={22} />
        </g>
      )}
      <rect x="-50" y={fy} width="48" height="3" fill="#334155" />
      <rect x="-4" y={fy - 22} width="5" height="25" fill="#475569" />
      <rect x="0" y={GROUND - 86} width="5" height="76" fill="#64748B" />
      <rect x="6" y={GROUND - 86} width="3" height="76" fill="#475569" />
      <path d={`M8 ${GROUND - 12} V${GROUND - 40} H44 L50 ${GROUND - 48} H66 V${GROUND - 12} Z`} fill={`url(#${u}-yellow)`} stroke="#CA8A04" strokeWidth="0.8" />
      <rect x="54" y={GROUND - 50} width="14" height="38" rx="4" fill="#CA8A04" />
      <path d={`M14 ${GROUND - 40} V${GROUND - 82} M46 ${GROUND - 46} V${GROUND - 82} M10 ${GROUND - 84} H50`} stroke="#1F2937" strokeWidth="3" strokeLinecap="round" fill="none" />
      <rect x="32" y={GROUND - 58} width="12" height="16" rx="3" fill="#111827" />
      <path d={`M20 ${GROUND - 50} L28 ${GROUND - 58}`} stroke="#111827" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="30" cy={GROUND - 88} r="3" fill="#F97316" />
      {[[18, 9], [56, 8]].map(([cx, r]) => (
        <g key={cx}>
          <circle cx={cx} cy={GROUND - r} r={r} fill="#111827" />
          <g transform={`rotate(${rot} ${cx} ${GROUND - r})`}>
            <circle cx={cx} cy={GROUND - r} r={r * 0.45} fill="#94A3B8" />
            <rect x={cx - 0.7} y={GROUND - r - r * 0.45} width="1.4" height={r * 0.45} fill="#475569" />
          </g>
        </g>
      ))}
    </g>
  )
}

export function WingTruck({ t = 0 }) {
  const u = useId().replace(/:/g, '')
  const d = drive(t)
  const top = 48
  const floor = GROUND - 44
  const open = d.fresh ? 0 : easeOut(seg(t, 0, 0.1)) * (1 - easeInOut(seg(t, 0.45, 0.55)))
  const sy = lerp(1, -0.5, open)
  const enter = easeOut(seg(t, 0.05, 0.18))
  const lift = easeInOut(seg(t, 0.18, 0.24))
  const push = easeInOut(seg(t, 0.24, 0.32))
  const drop = easeOut(seg(t, 0.32, 0.35))
  const leave = easeIn(seg(t, 0.35, 0.47))
  const fx = lerp(lerp(480, 372, enter), 340, push) + lerp(0, 150, leave)
  const forkH = lerp(lerp(8, GROUND - floor + 3, lift), GROUND - floor, drop)
  const placed = drop > 0 && !d.fresh
  const fMoving = (enter > 0 && enter < 1) || (push > 0 && push < 1) || (leave > 0 && leave < 1)
  const fBob = fMoving ? Math.sin(t * 260) * 0.8 : 0
  const loadSquat = pulse(t, 0.32, 0.37) * 1.6
  const palletX = 292
  const rot = wheelRot(d)
  return (
    <svg viewBox="0 0 400 200" className="h-auto w-full overflow-hidden" aria-hidden="true">
      <Defs u={u} />
      <Moving d={{ ...d, squat: d.squat + loadSquat }}>
        <Chassis />
        <rect x="108" y={top + 4} width="232" height={floor - top - 4} fill={`url(#${u}-inside)`} />
        <rect x="108" y={floor - 4} width="232" height="4" fill="#475569" />
        {placed && (
          <g>
            <rect x={palletX} y={floor - 6} width="44" height="6" fill="#92400E" />
            <Box u={u} x={palletX + 1} y={floor - 34} w={42} h={28} />
            <Box u={u} x={palletX + 6} y={floor - 56} w={32} h={22} />
          </g>
        )}
        <rect x="106" y={floor} width="236" height="8" fill={`url(#${u}-metal)`} stroke="#94A3B8" strokeWidth="0.6" />
        <rect x="104" y={top - 4} width="240" height="6" rx="2" fill="#CBD5E1" />
        <g transform={`translate(0 ${top}) scale(1 ${sy}) translate(0 ${-top})`}>
          <rect x="106" y={top} width="236" height={floor - top} fill={sy > 0 ? `url(#${u}-box)` : '#CBD5E1'} stroke="#94A3B8" strokeWidth="0.8" />
          {Array.from({ length: 4 }, (_, i) => (
            <rect key={i} x="110" y={top + 18 + i * 20} width="228" height="1.5" fill="#CBD5E1" />
          ))}
          {sy > 0 && (
            <>
              <rect x="106" y={floor - 22} width="236" height="5" fill="#4338CA" />
              <text x="224" y={top + 46} textAnchor="middle" fontSize="18" fontWeight="700" fill="#4338CA" opacity="0.9">화물잇다</text>
            </>
          )}
        </g>
        {open > 0.05 && (
          <>
            <line x1="140" y1={floor} x2={lerp(140, 150, open)} y2={lerp(floor, top - 30, open)} stroke="#64748B" strokeWidth="3" />
            <line x1="310" y1={floor} x2={lerp(310, 300, open)} y2={lerp(floor, top - 30, open)} stroke="#64748B" strokeWidth="3" />
          </>
        )}
        <Cab u={u} x={106} top={70} />
        <path d={`M224 ${GROUND - 24} q0 -24 24 -24 h56 q24 0 24 24 Z`} fill="#1E293B" />
        <Wheel u={u} cx={62} rot={rot} />
        <Wheel u={u} cx={250} rot={rot} />
        <Wheel u={u} cx={302} rot={rot} />
      </Moving>
      {t < DEP[0] && <Forklift u={u} x={fx} forkY={forkH} carrying={!placed} bob={fBob} rot={(fx / 9) * (180 / Math.PI)} />}
    </svg>
  )
}

/* ───────────── 냉동탑차 ───────────── */

const FLAKES = Array.from({ length: 16 }, (_, i) => ({ x: 110 + ((i * 53) % 230), s: 0.6 + ((i * 7) % 5) / 6, o: (i * 37) % 100 }))
const CRYSTALS = [
  [140, 74], [196, 92], [262, 70], [312, 108], [168, 124], [236, 130], [290, 86], [126, 104],
]

function Crystal({ x, y, r, o }) {
  return (
    <g transform={`translate(${x} ${y})`} opacity={o} stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round">
      {[0, 60, 120].map((a) => (
        <line key={a} x1={-r} y1="0" x2={r} y2="0" transform={`rotate(${a})`} />
      ))}
    </g>
  )
}

export function ColdTruck({ t = 0, time = 0 }) {
  const u = useId().replace(/:/g, '')
  const d = drive(t)
  const top = 56
  const floor = GROUND - 40
  const frost = d.fresh ? 0 : easeInOut(seg(t, 0.02, 0.45))
  const temp = d.fresh ? 12 : Math.round(lerp(12, -18, easeOut(seg(t, 0, 0.42))))
  const fan = time * 900
  const snowO = frost * (d.leaving !== undefined ? 1 - d.leaving : 1)
  const rot = wheelRot(d)
  return (
    <svg viewBox="0 0 400 200" className="h-auto w-full overflow-hidden" aria-hidden="true">
      <Defs u={u} />
      {/* 떠나는 차 뒤로 남는 찬 공기 */}
      {d.leaving !== undefined &&
        [0, 1, 2, 3].map((i) => {
          const ph = clamp(d.leaving * 1.6 - i * 0.18)
          return <ellipse key={i} cx={340 + d.x * (1 - i * 0.12) + 20} cy={GROUND - 60 + i * 8} rx={14 + ph * 26} ry={6 + ph * 8} fill="#E0F2FE" opacity={ph > 0 ? (1 - ph) * 0.8 : 0} />
        })}
      <Moving d={d}>
        <Chassis />
        <rect x="108" y={top} width="234" height={floor - top} rx="6" fill={`url(#${u}-box)`} stroke="#94A3B8" strokeWidth="0.8" />
        <rect x="108" y={floor - 24} width="234" height="5" fill="#4338CA" />
        <text x="214" y={top + 44} textAnchor="middle" fontSize="16" fontWeight="700" fill="#4338CA" opacity="0.9">화물잇다 냉동</text>
        <rect x="108" y={top} width="234" height={floor - top} rx="6" fill={`url(#${u}-frost)`} opacity={frost * 0.75} />
        {CRYSTALS.map(([x, y], i) => (
          <Crystal key={i} x={x} y={y} r={4 + (i % 3)} o={clamp(frost * 2 - i * 0.18)} />
        ))}
        <rect x="292" y={top + 10} width="42" height="18" rx="3" fill="#0F172A" />
        <text x="313" y={top + 23} textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="ui-monospace, monospace" fill={temp <= 0 ? '#67E8F9' : '#FCA5A5'}>
          {temp}°C
        </text>
        <g transform={`translate(0 ${floor}) scale(1 ${frost}) translate(0 ${-floor})`}>
          {Array.from({ length: 11 }, (_, i) => (
            <path key={i} d={`M${116 + i * 21} ${floor} l4 ${6 + (i % 3) * 4} l4 ${-6 - (i % 3) * 4} z`} fill="#E0F2FE" stroke="#BAE6FD" strokeWidth="0.6" />
          ))}
        </g>
        <rect x="88" y={top - 2} width="26" height="34" rx="4" fill={`url(#${u}-metal)`} stroke="#64748B" strokeWidth="0.8" />
        <circle cx="101" cy={top + 15} r="10" fill="#334155" />
        <g transform={`rotate(${fan} 101 ${top + 15})`}>
          {[0, 90, 180, 270].map((a) => (
            <path key={a} d={`M101 ${top + 15} q4 -8 0 -9 q-3 3 0 9`} fill="#CBD5E1" transform={`rotate(${a} 101 ${top + 15})`} />
          ))}
        </g>
        <circle cx="101" cy={top + 15} r="2" fill="#94A3B8" />
        {[0, 1, 2].map((i) => {
          const ph = (time * 0.6 + i / 3) % 1
          return <ellipse key={i} cx={88 - ph * 26} cy={top + 10 - ph * 18} rx={6 + ph * 10} ry={3 + ph * 5} fill="#E0F2FE" opacity={(1 - ph) * 0.7 * frost} />
        })}
        {FLAKES.map((f, i) => {
          const y = ((time * 26 * f.s + f.o) % 150) + 20
          const x = f.x + Math.sin(time * 1.4 + i) * 5
          return <circle key={i} cx={x} cy={y} r={1.6 * f.s + 0.6} fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="0.5" opacity={snowO * 0.95} />
        })}
        <Cab u={u} x={108} top={72} />
        <path d={`M240 ${GROUND - 26} a30 30 0 0 1 60 0`} fill="#1E293B" />
        <Wheel u={u} cx={62} rot={rot} />
        <Wheel u={u} cx={270} rot={rot} />
      </Moving>
    </svg>
  )
}
