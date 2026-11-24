import { useEffect, useRef, useState } from 'react'
import { toMs } from '../../utils/format'
import { CARD } from '../company/office'
import { PlateChip } from '../company/OfficeParts'
import { hhmm } from '../company/shipmentRow'

/*
 * 메인 "이용 방법" 노트북 화면(화주 요청 상세 예시) 오른쪽 칸: 단계에 맞춰 그린 운송 경로 그림 + 아래 배차 기사 한 줄.
 * 왼쪽 단계 줄(요청 등록 · 기사 수락 · 출발 · 상차 · 하차 · 완료 확인)과 맞물리게:
 *   - 길은 왼쪽 → 오른쪽 (머리 "경기 이천시 → 서울 강남구"와 같은 방향). 기사님 출발지 → 상차(이천) → 하차(강남)
 *   - 지도 위 이름표에 단계 줄과 같은 이름 · 시각: "출발 11:40" · "상차 13:05" · "하차 13:58" (지나간 단계만 시각)
 *   - 지나간 지점의 핀은 체크, 지금 가는 길이 남색으로 그려지고 트럭이 그 위에 있음
 *   - 아래 오른쪽 알약 = 지금 단계 (배차 대기 → 수락 대기 → 출발 전 → 상차지로 이동 → 하차지로 이동 → 하차 완료 → 운송 완료)
 * 실시간 위치가 아님 (앱에 위치 기능 없음, D-14) → 머리 오른쪽에 "단계에 맞춘 예시 그림"
 * 왼쪽 칸과 높이를 맞춤: 카드가 칸 높이만큼 늘고 지도가 남는 높이를 채움 (가운데 기준으로 잘려도 핵심은 가운데 띠에)
 * 움직임: requestAnimationFrame 으로 길 위 자리(u)를 부드럽게. 앞 장면으로 돌아가면(다시 보기) 바로 그 자리. 움직임 줄이기면 바로
 */

// 그림 좌표 (viewBox 320×200). 위아래가 잘려도 되게 핵심은 y 40~175 안에
const GARAGE = [34, 162]
const PICK = [88, 128]
const DROP = [270, 98]
const SEGS = [
  [GARAGE, [48, 150], [66, 132], PICK],
  [PICK, [112, 152], [150, 150], [180, 132]],
  [[180, 132], [210, 114], [240, 100], DROP],
]
// 장면별 트럭 자리 (u: 0 = 출발지, 1 = 상차지, 3 = 하차지). 도착하면 핀 바로 앞에 섬
const STOP = { PENDING: 0, ACCEPTED: 0, DEPARTED: 0.6, PICKED_UP: 1.9, DELIVERED: 2.86, COMPLETED: 2.86 }
const NOW_TEXT = {
  REQUESTED: '배차 대기 · 기사님 찾는 중',
  PENDING: '수락 대기',
  ACCEPTED: '출발 전',
  DEPARTED: '상차지로 이동 중',
  PICKED_UP: '하차지로 이동 중',
  DELIVERED: '하차 완료 · 확인 대기',
  COMPLETED: '운송 완료',
}
const ORDER = ['REQUESTED', 'PENDING', 'ACCEPTED', 'DEPARTED', 'PICKED_UP', 'DELIVERED', 'COMPLETED']

const bez = ([p0, p1, p2, p3], t) => {
  const s = 1 - t
  const a = s * s * s, b = 3 * s * s * t, c = 3 * s * t * t, d = t * t * t
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]
}
const at = (u) => {
  const i = Math.min(2, Math.max(0, Math.floor(u)))
  return bez(SEGS[i], Math.min(1, Math.max(0, u - i)))
}
const ROUTE = `M${SEGS[0][0]} ${SEGS.map((s) => `C${s[1]} ${s[2]} ${s[3]}`).join(' ')}`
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

// 이름표 글자 폭 어림 (한글 14 · 그 밖 8)
const textW = (t) => [...t].reduce((a, c) => a + (/[가-힣]/.test(c) ? 14 : 8), 0)

/** 지도 위 이름표: 흰 알약 + 이름(굵게) + 시각 */
function Tag({ x, y, name, time, anchor = 'middle', strong }) {
  const w = textW(name) + (time ? textW(time) + 5 : 0) + 14
  const left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x
  return (
    <g>
      <rect x={left} y={y - 11} width={w} height="22" rx="11" fill="#fff" stroke={strong ? '#c7d2fe' : '#e2e8f0'} />
      <text x={left + 7} y={y + 5} fontSize="14" fontWeight="700" fill="#0f172a" fontFamily="inherit">
        {name}
        {time && <tspan dx="5" fontWeight="600" fill="#4338ca">{time}</tspan>}
      </text>
    </g>
  )
}

/** 상차 · 하차 핀. done 이면 체크 */
function Pin({ at: [x, y], fill, done, letter }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="1" rx="5" ry="2" fill="#0f172a" fillOpacity=".15" />
      <path d="M0 0 C-3 -6 -11 -10 -11 -18 a11 11 0 0122 0 C11 -10 3 -6 0 0z" fill={fill} stroke="#fff" strokeWidth="2" className="transition-[fill] duration-500" />
      {done
        ? <path d="M-4.5 -18l3 3 6-6.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        : <text x="0" y="-13.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff" fontFamily="inherit">{letter}</text>}
    </g>
  )
}

export default function ProgressMap({ data, reduce, driver }) {
  const d = data.assignment
  const key = data.status === 'REQUESTED' ? 'REQUESTED' : d?.status
  const step = ORDER.indexOf(key)
  const u = useTravel(STOP[key] ?? null, reduce)
  const pos = u == null ? null : at(u)
  const departed = step >= ORDER.indexOf('DEPARTED')
  const picked = step >= ORDER.indexOf('PICKED_UP')
  const dropped = step >= ORDER.indexOf('DELIVERED')
  const done = key === 'COMPLETED'
  const moving = key === 'DEPARTED' || key === 'PICKED_UP'
  const t = (v) => (v ? hhmm(toMs(v)) : '')

  return (
    <div className={`flex h-full flex-col overflow-hidden ${CARD}`}>
      <div className="flex items-baseline justify-between gap-3 px-4 pb-2.5 pt-3">
        <p className="text-[16px] font-bold leading-6 text-gray-900">운송 경로</p>
        <span className="text-[14px] text-gray-600">단계에 맞춘 예시 그림</span>
      </div>

      {/* 지도 그림: 카드에 남는 높이를 채움 */}
      <div className="relative mx-3 min-h-[150px] flex-1 overflow-hidden rounded-lg ring-1 ring-slate-200 max-lg:aspect-[8/5] max-lg:flex-none">
        <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <rect width="320" height="200" fill="#f1f4f8" />
          {/* 구역 · 공원 · 강 · 길 */}
          <path d="M120 0 L200 0 L190 60 L110 70Z" fill="#e8edf3" />
          <rect x="228" y="130" width="92" height="70" rx="10" fill="#e8edf3" />
          <ellipse cx="150" cy="182" rx="30" ry="16" fill="#dcefe1" />
          <ellipse cx="300" cy="40" rx="24" ry="14" fill="#dcefe1" />
          <ellipse cx="20" cy="96" rx="20" ry="12" fill="#dcefe1" />
          <path d="M-10 26 C60 10 120 40 190 22 S290 4 330 14" fill="none" stroke="#cfe3f6" strokeWidth="13" strokeLinecap="round" />
          <path d="M-10 84 C80 92 180 62 330 70" fill="none" stroke="#fdf1c7" strokeWidth="6" />
          {['M60 0 L74 200', 'M150 0 L140 200', 'M220 40 L232 200', 'M0 190 L320 172', 'M0 52 L130 62', 'M250 0 L320 120'].map((p) => (
            <path key={p} d={p} stroke="#fff" strokeWidth="3.5" fill="none" />
          ))}

          {/* 길: 남은 길 회색 점선, 지나온 길 남색 */}
          <path d={ROUTE} fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          <path d={ROUTE} fill="none" stroke="#a5b4cf" strokeWidth="3" strokeDasharray="1 6" strokeLinecap="round" strokeLinejoin="round" />
          {u != null && <path d={trail(u)} fill="none" stroke="#4338ca" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}

          {/* 출발지 */}
          <circle cx={GARAGE[0]} cy={GARAGE[1]} r="4.5" fill={departed ? '#4338ca' : '#fff'} stroke={departed ? '#fff' : '#94a3b8'} strokeWidth="2" />

          {/* 배차 대기: 상차지에서 퍼지는 원 */}
          {key === 'REQUESTED' && !reduce && [0, 1].map((n) => (
            <circle key={n} cx={PICK[0]} cy={PICK[1]} r="24" fill="#f59e0b" fillOpacity=".18" stroke="#f59e0b" strokeOpacity=".5"
              className="origin-center [transform-box:fill-box] motion-safe:animate-[map-ping_2s_ease-out_infinite]" style={{ animationDelay: `${n}s` }} />
          ))}

          <Pin at={PICK} letter="상" fill={picked ? '#0e7490' : '#2563eb'} done={picked} />
          <Pin at={DROP} letter="하" fill={done ? '#15803d' : '#7c3aed'} done={dropped} />

          {/* 이름표: 단계 줄과 같은 이름 · 시각 */}
          {departed && <Tag x={GARAGE[0] + 12} y={GARAGE[1] + 12} anchor="start" name="출발" time={t(d.departedAt)} />}
          <Tag x={PICK[0]} y={PICK[1] - 50} name="이천시 상차" time={picked ? t(d.pickedUpAt) : ''} strong={picked} />
          <Tag x={DROP[0] + 34} y={DROP[1] - 50} anchor="end" name="강남구 하차" time={dropped ? t(d.deliveredAt) : ''} strong={dropped} />

          {/* 트럭 */}
          {pos && (
            <g transform={`translate(${pos[0].toFixed(1)} ${pos[1].toFixed(1)})`}>
              {moving && !reduce && <circle r="12" fill="#4338ca" fillOpacity=".25" className="origin-center [transform-box:fill-box] motion-safe:animate-[map-ping_1.6s_ease-out_infinite]" />}
              <circle r="12" fill="#0f172a" fillOpacity=".12" cy="1.5" />
              <circle r="11" fill={key === 'PENDING' ? '#94a3b8' : '#4338ca'} stroke="#fff" strokeWidth="2.5" />
              <g fill="#fff">
                <rect x="-6.5" y="-4" width="8" height="6.5" rx="1" />
                <path d="M2.5 -1.8h2.6l2 2.2V2.5h-4.6z" />
                <circle cx="-3.6" cy="3.6" r="1.5" />
                <circle cx="4.2" cy="3.6" r="1.5" />
              </g>
            </g>
          )}
        </svg>

        {/* 지금 단계 (단계 줄의 "지금" 칸과 같은 때 바뀜) */}
        <span key={key} className="absolute bottom-2 right-2 inline-flex h-8 items-center gap-2 rounded-full bg-white pl-2.5 pr-3 text-[14px] font-semibold text-slate-900 shadow-[0_4px_12px_rgba(15,23,42,0.14)] ring-1 ring-slate-200 motion-safe:animate-[co-up_320ms_var(--co-eo)_both]">
          <span className={`h-2 w-2 rounded-full ${done ? 'bg-green-600' : key === 'REQUESTED' || key === 'PENDING' ? 'bg-amber-500' : 'bg-indigo-600'}`} />
          {NOW_TEXT[key]}
        </span>
      </div>

      {/* 배차 기사 한 줄 */}
      <div className="mt-3 flex items-center gap-3 border-t border-gray-100 px-4 py-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gray-200 text-[16px] font-bold text-gray-700">{driver.driverName.slice(0, 1)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold leading-5 text-gray-900">{driver.driverName} 기사님{key === 'REQUESTED' && <span className="ml-1.5 text-[14px] font-medium text-gray-600">지원함</span>}</p>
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
