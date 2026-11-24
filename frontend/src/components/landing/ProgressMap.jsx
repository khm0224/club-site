import { useEffect, useRef, useState } from 'react'
import { ASSIGNMENT_STATUS, toMs } from '../../utils/format'
import { CARD, STATUS_TONE } from '../company/office'
import { PlateChip } from '../company/OfficeParts'
import { hhmm } from '../company/shipmentRow'

/*
 * 메인 "진행 상황" 예시 창 오른쪽 칸: 단계에 맞춰 그린 운송 경로 그림 + 아래 배차 기사 한 줄.
 * 실시간 위치가 아님 (앱에 위치 기능 없음, D-14). 단계마다 미리 정한 자리로 트럭이 길을 따라 이동하는 "그림" — 머리 오른쪽에 "단계 예시 그림"이라고 적음
 *   배차 대기: 상차지에서 퍼지는 원(기사님 찾는 중) · 트럭 없음
 *   수락 대기 · 배차됨: 기사님 출발지(차고)에 트럭 (수락 대기는 회색)
 *   상차지로 가는 중: 차고 → 상차지 길 70% / 운송 중: 상차지 → 하차지 길 가운데쯤 / 하차 완료 · 완료: 하차지 (완료는 초록 체크)
 *   지나온 길은 진한 남색 선, 남은 길은 회색 점선. 앞 장면으로 돌아가면(다시 보기) 이동 없이 바로 그 자리
 * 길은 3차 베지어 3개(차고→상차, 상차→중간, 중간→하차). 위치는 매개변수 u(0~3)로 계산 — 호 길이가 아니어도 그림으로는 충분
 * 움직임: requestAnimationFrame 으로 u 를 1.6초 정도 부드럽게. 움직임 줄이기면 바로 그 자리
 */

// 그림 좌표 (viewBox 320×200). 아래 왼쪽은 단계 한 줄 알약 자리라 비워 둠
const GARAGE = [286, 152]
const PICK = [236, 104]
const DROP = [66, 72]
const SEGS = [
  [GARAGE, [282, 128], [258, 110], PICK],
  [PICK, [214, 126], [178, 122], [150, 106]],
  [[150, 106], [118, 90], [92, 74], DROP],
]
const STOP = { PENDING: 0, ACCEPTED: 0, DEPARTED: 0.72, PICKED_UP: 1.6, DELIVERED: 3, COMPLETED: 3 }

const bez = ([p0, p1, p2, p3], t) => {
  const s = 1 - t
  const a = s * s * s, b = 3 * s * s * t, c = 3 * s * t * t, d = t * t * t
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]
}
const at = (u) => {
  const i = Math.min(2, Math.max(0, Math.floor(u)))
  return bez(SEGS[i], Math.min(1, Math.max(0, u - i)))
}
const segPath = (s) => `M${s[0]} C${s[1]} ${s[2]} ${s[3]}`
const ROUTE = SEGS.map(segPath).join(' ').replace(/ M[\d.,]+/g, '')
const trail = (u) => {
  if (u <= 0) return ''
  const pts = []
  for (let n = 0; n <= Math.ceil(u * 24); n += 1) pts.push(at(Math.min(u, n / 24)))
  return `M${pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L')}`
}

/** 목표 자리(u)까지 부드럽게. 앞으로 갈 때만 움직이고, 뒤로 가면(다시 보기) 바로 그 자리 */
function useTravel(target, reduce) {
  const [u, setU] = useState(target ?? 0)
  const cur = useRef(target ?? 0)
  useEffect(() => {
    if (target == null) return undefined
    const from = cur.current
    const jump = reduce || target <= from
    const dur = jump ? 0 : Math.min(1800, 700 + (target - from) * 700)
    const t0 = performance.now()
    let raf = 0
    const tick = (now) => {
      const p = dur ? Math.min(1, (now - t0) / dur) : 1
      const e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2
      const v = from + (target - from) * e
      cur.current = v
      setU(v)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, reduce])
  return target == null ? null : u
}

const PHASE_TEXT = {
  REQUESTED: { text: '기사님을 찾는 중', dot: 'bg-amber-500' },
  PENDING: { text: '기사님 수락 기다리는 중', dot: 'bg-amber-500' },
  ACCEPTED: { text: '출발 전 · 13:00 상차 예정', dot: 'bg-blue-600' },
  DEPARTED: { text: '상차지로 가는 중', dot: 'bg-blue-600' },
  PICKED_UP: { text: '하차지로 가는 중', dot: 'bg-cyan-600' },
  DELIVERED: { text: '하차 완료 · 확인 기다리는 중', dot: 'bg-violet-600' },
  COMPLETED: { text: '운송 완료', dot: 'bg-green-600' },
}
const CHIP_TONE = { PENDING: STATUS_TONE.REQUESTED, ACCEPTED: STATUS_TONE.ASSIGNED, DEPARTED: STATUS_TONE.ASSIGNED, PICKED_UP: STATUS_TONE.PICKED_UP, DELIVERED: STATUS_TONE.DELIVERED, COMPLETED: STATUS_TONE.COMPLETED }

export default function ProgressMap({ data, reduce, driver }) {
  const d = data.assignment
  const key = data.status === 'REQUESTED' ? 'REQUESTED' : d?.status
  const u = useTravel(STOP[key] ?? null, reduce)
  const phase = PHASE_TEXT[key] ?? PHASE_TEXT.REQUESTED
  const tone = d ? CHIP_TONE[d.status] ?? STATUS_TONE.CANCELLED : STATUS_TONE.REQUESTED
  const pos = u == null ? null : at(u)
  const done = key === 'COMPLETED'
  const picked = u != null && u >= 1
  const moving = key === 'DEPARTED' || key === 'PICKED_UP'

  return (
    <div className={`overflow-hidden ${CARD}`}>
      <div className="flex items-center justify-between gap-3 px-4 pb-2.5 pt-3">
        <p className="text-[16px] font-bold leading-6 text-gray-900">운송 경로</p>
        <span key={key} className={`inline-flex h-[26px] items-center gap-1.5 rounded-md px-2 text-[14px] font-semibold motion-safe:animate-[co-pop_240ms_var(--co-eo)_both] ${tone.chip}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />{d ? ASSIGNMENT_STATUS[d.status]?.label : '배차 대기'}
        </span>
      </div>

      {/* 지도 그림 */}
      <div className="relative mx-3 h-[176px] overflow-hidden rounded-lg ring-1 ring-slate-200">
        <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
          <rect width="320" height="200" fill="#f1f4f8" />
          {/* 구역 · 공원 */}
          <path d="M0 70 L48 88 L30 140 L0 150Z" fill="#e8edf3" />
          <path d="M108 120 L170 132 L160 200 L90 200Z" fill="#e8edf3" />
          <rect x="262" y="40" width="58" height="56" rx="10" fill="#e8edf3" />
          <ellipse cx="128" cy="150" rx="26" ry="16" fill="#dcefe1" />
          <ellipse cx="290" cy="164" rx="22" ry="14" fill="#dcefe1" />
          <ellipse cx="34" cy="108" rx="18" ry="12" fill="#dcefe1" />
          {/* 강 */}
          <path d="M-10 30 C50 14 110 44 180 26 S290 6 330 18" fill="none" stroke="#cfe3f6" strokeWidth="13" strokeLinecap="round" />
          {/* 큰길 · 작은 길 */}
          <path d="M-10 92 C80 100 180 70 330 80" fill="none" stroke="#fdf1c7" strokeWidth="6" />
          <path d="M-10 92 C80 100 180 70 330 80" fill="none" stroke="#fae29a" strokeWidth="1" />
          {['M40 0 L60 200', 'M110 0 L100 200', 'M190 40 L210 200', 'M0 160 L320 140', 'M150 0 L300 200', 'M0 48 L120 64'].map((p) => (
            <path key={p} d={p} stroke="#fff" strokeWidth="3.5" fill="none" />
          ))}

          {/* 길: 남은 길 회색 점선, 지나온 길 남색 */}
          <path d={ROUTE} fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          <path d={ROUTE} fill="none" stroke="#a5b4cf" strokeWidth="3" strokeDasharray="1 6" strokeLinecap="round" strokeLinejoin="round" />
          {u != null && <path d={trail(u)} fill="none" stroke="#4338ca" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}

          {/* 기사님 출발지 */}
          <circle cx={GARAGE[0]} cy={GARAGE[1]} r="4" fill="#fff" stroke="#94a3b8" strokeWidth="2" />

          {/* 배차 대기: 상차지에서 퍼지는 원 */}
          {key === 'REQUESTED' && !reduce && [0, 1].map((n) => (
            <circle key={n} cx={PICK[0]} cy={PICK[1]} r="26" fill="#f59e0b" fillOpacity=".18" stroke="#f59e0b" strokeOpacity=".5"
              className="origin-center [transform-box:fill-box] motion-safe:animate-[map-ping_2s_ease-out_infinite]" style={{ animationDelay: `${n}s` }} />
          ))}

          <Pin at={PICK} label="상" fill={picked ? '#0891b2' : '#2563eb'} />
          <Pin at={DROP} label="하" fill={done ? '#16a34a' : '#7c3aed'} />

          {/* 트럭 */}
          {pos && (
            <g transform={`translate(${pos[0].toFixed(1)} ${pos[1].toFixed(1)})`}>
              {moving && !reduce && <circle r="12" fill="#4338ca" fillOpacity=".25" className="origin-center [transform-box:fill-box] motion-safe:animate-[map-ping_1.6s_ease-out_infinite]" />}
              <circle r="13" fill="#0f172a" fillOpacity=".12" cy="1.5" />
              <circle r="12" fill={key === 'PENDING' ? '#94a3b8' : done ? '#16a34a' : '#4338ca'} stroke="#fff" strokeWidth="2.5" />
              {done ? (
                <path d="M-5 0.5l3.5 3.5 6.5-7" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <g fill="#fff">
                  <rect x="-7" y="-4.5" width="8.5" height="7" rx="1" />
                  <path d="M2.5 -2h2.8l2.2 2.4V2.5h-5z" />
                  <circle cx="-4" cy="4" r="1.6" />
                  <circle cx="4.5" cy="4" r="1.6" />
                </g>
              )}
            </g>
          )}
        </svg>

        {/* 지명 (글자 14px · 흰 테) */}
        <span className="pointer-events-none absolute left-[3%] top-[48%] rounded bg-white/90 px-1.5 text-[14px] font-semibold leading-5 text-slate-700 ring-1 ring-slate-200">강남구 · 하차</span>
        <span className="pointer-events-none absolute right-[3%] top-[22%] rounded bg-white/90 px-1.5 text-[14px] font-semibold leading-5 text-slate-700 ring-1 ring-slate-200">이천시 · 상차</span>

        {/* 지금 단계 한 줄 */}
        <span key={key} className="absolute bottom-2 left-2 inline-flex h-8 items-center gap-2 rounded-full bg-white pl-2.5 pr-3 text-[14px] font-semibold text-slate-900 shadow-[0_4px_12px_rgba(15,23,42,0.14)] ring-1 ring-slate-200 motion-safe:animate-[co-up_320ms_var(--co-eo)_both]">
          <span className={`h-2 w-2 rounded-full ${phase.dot}`} />{phase.text}
        </span>
      </div>
      <p className="px-4 pt-1.5 text-right text-[14px] text-slate-600">단계에 맞춘 예시 그림이에요</p>

      {/* 배차 기사 한 줄 */}
      <div className="mt-2 flex items-center gap-3 border-t border-gray-100 px-4 py-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gray-200 text-[16px] font-bold text-gray-700">{driver.driverName.slice(0, 1)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold leading-5 text-gray-900">{driver.driverName} 기사님</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[14px] leading-5 text-gray-600"><PlateChip number={driver.plateNumber} /><span className="truncate">카고 1톤</span></p>
        </div>
        {key === 'REQUESTED' ? (
          <span className="flex h-10 shrink-0 items-center rounded-lg bg-indigo-700 px-3 text-[14px] font-semibold text-white">선정하기</span>
        ) : key === 'PENDING' ? (
          <span className="shrink-0 text-right text-[14px] font-semibold leading-5 text-amber-800">{hhmm(toMs(d.acceptDeadline))}까지<br />응답</span>
        ) : (
          <span key="call" className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-indigo-700 px-3 text-[14px] font-semibold text-white motion-safe:animate-[co-up_320ms_var(--co-eo)_both]">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" /></svg>
            전화
          </span>
        )}
      </div>
    </div>
  )
}

/** 상차 · 하차 핀 (물방울 모양 + 글자 한 자) */
function Pin({ at: [x, y], label, fill }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="1" rx="5" ry="2" fill="#0f172a" fillOpacity=".15" />
      <path d="M0 0 C-3 -6 -11 -10 -11 -18 a11 11 0 0122 0 C11 -10 3 -6 0 0z" fill={fill} stroke="#fff" strokeWidth="2" className="transition-[fill] duration-500" />
      <text x="0" y="-13.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff" fontFamily="inherit">{label}</text>
    </g>
  )
}
