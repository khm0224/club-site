import { Link } from 'react-router-dom'
import { CargoTag, FOCUS, PendingAcceptBadge, ShipmentBadge, UrgentTag, VehicleIcon } from '../common/ui'
import { dayLabel, driveMinutes, driveTime, elapsedText, isColdVehicle, num, toMs, vehicleLabel, won } from '../../utils/format'

/*
 * 화주 운송 요청 목록 보기 2가지 — 표(ShipmentTable) · 카드(ShipmentCard). 같은 데이터 · 같은 판단
 * 화주가 궁금한 순서대로: ① 지금 어느 단계인가(진행 막대) ② 언제 싣고 언제 도착하나 ③ 누가 오나(기사)
 *   ④ 얼마인가 ⑤ 손 덜 가게(다시 요청 · 배차 전 취소를 목록에서 바로)
 * "확인이 필요해요": 배차 대기인데 상차가 3시간 안 / 이미 지남 → 줄에 빨간 안내
 * 도착 예상은 서버 값이 아니라 상차 시각 + 거리로 계산한 대략값 ("약")
 * props: rows · now(ms) · onCopy(r) · onCancel(r) · busyId
 */
// ver18 요청 상태: 요청 → 배차 → 운송(PICKED_UP) → 하차(DELIVERED, 화주 완료 확인 대기) → 완료
const STEPS = ['요청', '배차', '운송', '하차', '완료']
const STEP_OF = { REQUESTED: 0, ASSIGNED: 1, PICKED_UP: 2, DELIVERED: 3, COMPLETED: 4 }
// 머리와 본문이 같은 칸 폭을 사용합니다. 경로 폭을 늘려 가운데 정보를 오른쪽으로 옮깁니다.
// 1280~1535px에서는 기사 정보를 운송비 아래에 표시하고, 두 동작 버튼은 같은 폭으로 확보합니다.
const COLS = 'xl:grid xl:grid-cols-[96px_minmax(0,1.4fr)_minmax(0,1fr)_150px_120px_176px] xl:items-center xl:gap-4 2xl:grid-cols-[96px_minmax(0,1.5fr)_minmax(0,1fr)_150px_140px_120px_176px] 2xl:gap-5'

const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
const whenText = (ms) => {
  if (ms == null) return '-'
  const d = new Date(ms)
  const label = dayLabel(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${hhmm(d)}:00`).text
  return `${label} ${hhmm(d)}`
}
const arriveMs = (r) => {
  const t = toMs(r.pickupAt)
  const m = driveMinutes(r.distanceKm)
  return t == null || m == null ? null : t + m * 60000
}
/** 배차 대기인데 상차가 다가왔거나 지났는지 */
const attention = (r, now) => {
  if (r.status !== 'REQUESTED') return null
  const t = toMs(r.pickupAt)
  if (t == null) return null
  const left = t - now
  if (left <= 0) return '상차 시각이 지났는데 아직 배차 전이에요'
  if (left < 3 * 3600000) return `상차 ${elapsedText(left)} 전인데 아직 배차 전이에요`
  return null
}

/** 진행 막대: 요청 → 배차 → 운송 → 하차 → 완료 (취소면 회색 한 줄) */
function Progress({ status, compact = false }) {
  if (status === 'CANCELLED') return <p className="text-[13px] font-semibold text-slate-500">취소된 요청</p>
  const at = STEP_OF[status] ?? 0
  return (
    <ol className="flex items-center gap-1" aria-label={`진행 단계: ${STEPS[at]}`}>
      {STEPS.map((s, i) => {
        const done = i < at || status === 'COMPLETED'
        const now = i === at && status !== 'COMPLETED'
        return (
          <li key={s} className="flex items-center gap-1">
            <span className={`relative grid h-2.5 w-2.5 place-items-center rounded-full ${done ? 'bg-indigo-600' : now ? 'bg-indigo-600' : 'bg-slate-200'}`}>
              {now && <span className="absolute inset-0 animate-ping rounded-full bg-indigo-400 opacity-60 motion-reduce:hidden" />}
            </span>
            {!compact && <span className={`text-[12px] font-semibold ${done || now ? 'text-slate-800' : 'text-slate-500'}`}>{s}</span>}
            {i < STEPS.length - 1 && <span className={`h-[2px] ${compact ? 'w-4' : 'w-3'} rounded-full ${i < at ? 'bg-indigo-600' : 'bg-slate-200'}`} />}
          </li>
        )
      })}
    </ol>
  )
}

/** 주소: 시 · 구 진하게, 나머지 옅게 */
function Addr({ addr, mark, tone, label, stopCount, urgent = false }) {
  const w = (addr ?? '-').split(' ')
  return (
    <li className="flex min-w-0 items-center gap-2" title={addr}>
      <span className={`grid h-[20px] w-[20px] shrink-0 place-items-center rounded text-[12px] font-bold text-white ${tone}`} aria-hidden="true">{mark}</span>
      <span className="truncate text-[16px]">
        <span className="sr-only">{label} </span>
        <b className="font-bold text-slate-900">{w.slice(0, 2).join(' ')}</b>
        {w.length > 2 && <span className="text-slate-500"> {w.slice(2).join(' ')}</span>}
      </span>
      <StopCountTag count={stopCount} />
      {urgent && <UrgentTag />}
    </li>
  )
}

/** 목록·카드 공통: 상차지와 같은 줄에 경유 정보를 표시하고 긴 주소는 말줄임합니다. */
function StopCountTag({ count }) {
  if (!(count > 0)) return null
  return (
      <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-violet-50 px-2.5 py-1 text-[12px] font-semibold leading-none text-violet-700 ring-1 ring-inset ring-violet-100">
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="4" cy="15" r="2" /><circle cx="10" cy="5" r="2" /><circle cx="16" cy="12" r="2" />
          <path d="m5 13 4-6m2.5 0 3 3" />
        </svg>
        경유 {count}곳
      </span>
  )
}

/** 기사 칸: 배정 전이면 "찾는 중 · n분째" */
function Driver({ r, now }) {
  if (r.driverName) {
    return (
      <span className="inline-flex min-w-0 items-center gap-2">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-indigo-50 text-[13px] font-bold text-indigo-700" aria-hidden="true">{r.driverName.slice(0, 1)}</span>
        <b className="truncate font-semibold text-slate-900">{r.driverName}</b>
      </span>
    )
  }
  if (r.status === 'CANCELLED') return <span className="text-slate-500">-</span>
  const t = toMs(r.requestedAt)
  return (
    <span className="text-[14px] leading-tight text-slate-500">
      <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500 motion-reduce:animate-none" />찾는 중</span>
      {t && <span className="block text-[13px]">{elapsedText(Math.max(0, now - t))}째</span>}
    </span>
  )
}

function Actions({ r, onCopy, onCancel, busy, wide = false }) {
  const btn = `inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg px-3 text-[14px] font-semibold ${FOCUS}`
  return (
    // 상세 보기와 취소/다시 요청은 같은 너비·높이로 표시합니다.
    <div className={`grid gap-2 ${wide ? 'w-full grid-cols-2' : 'grid-cols-[84px_84px]'}`} onClick={(e) => e.stopPropagation()}>
      <Link to={`/company/requests/${r.shipmentId}`} className={`${btn} bg-white text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-50`}>상세 보기</Link>
      {r.status === 'REQUESTED' ? (
        <button type="button" disabled={busy} onClick={() => onCancel?.(r)} className={`${btn} bg-white text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50 disabled:opacity-60`}>{busy ? '취소 중…' : '취소'}</button>
      ) : (
        <button type="button" onClick={() => onCopy?.(r)} title="같은 경로 · 화물 · 차량으로 새 요청" className={`${btn} bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200 hover:bg-indigo-100`}>다시 요청</button>
      )}
    </div>
  )
}

/* ───────────── 표 ───────────── */
export function ShipmentTable({ rows, now, onCopy, onCancel, busyId, onOpen }) {
  return (
    <div>
      <div className={`hidden ${COLS} border-b border-slate-200 bg-slate-50 px-6 py-3 text-[14px] font-semibold text-slate-600 xl:grid`}>
        <span>상태</span><span>경로</span><span>화물 · 차량</span><span>상차 → 도착 예상</span>
        <span className="hidden 2xl:block">기사</span>
        <span className="text-right"><span className="2xl:hidden">운송비 · 기사</span><span className="hidden 2xl:inline">운송비</span></span>
        <span />
      </div>
      <ul className="divide-y divide-slate-100">
        {rows.map((r) => {
          const warn = attention(r, now)
          const arr = arriveMs(r)
          const off = r.status === 'CANCELLED'
          return (
            <li
              key={r.shipmentId}
              onClick={() => onOpen?.(r)}
              className={`cursor-pointer px-5 py-4 transition-colors hover:bg-slate-50 motion-reduce:transition-none xl:px-6 ${COLS} ${warn ? 'bg-rose-50/40' : ''}`}
            >
              {/* 상태 + 번호 */}
              <div className="flex items-center gap-3 xl:block">
                {r.status === 'ASSIGNED' && r.assignmentPending ? <PendingAcceptBadge /> : <ShipmentBadge status={r.status} />}
                <p className="mt-1.5 text-[13px] tabular-nums text-slate-500">#{r.shipmentId}</p>
              </div>

              {/* 경로 + 진행 막대 / 확인 필요 */}
              <div className="mt-3 min-w-0 xl:mt-0">
                <ol className="space-y-1">
                  <Addr addr={r.pickupAddress} mark="상" tone="bg-blue-600" label="상차지" stopCount={r.stopCount} urgent={r.urgent} />
                  <Addr addr={r.deliveryAddress} mark="하" tone="bg-rose-600" label="하차지" />
                </ol>
                {/* 진행 막대 · 취소 · 안내 어느 것이든 같은 높이 (줄마다 높이가 같게) */}
                <div className="mt-2 flex min-h-5 items-center">
                  {warn
                    ? <p className="inline-flex items-center gap-1.5 text-[13px] font-bold text-rose-700"><Warn />{warn}</p>
                    : <Progress status={r.status} />}
                </div>
              </div>

              {/* 화물 · 차량 */}
              <div className="mt-3 min-w-0 space-y-1.5 text-[15px] xl:mt-0">
                <p className="flex min-w-0 items-center gap-2"><CargoTag type={r.cargoType} temperature={r.cargoTemperature} fragile={r.fragile} size="sm" />{r.cargoWeightKg ? <span className="shrink-0 text-[13px] text-slate-500">{num(r.cargoWeightKg, 'kg')}</span> : null}</p>
                <p className="flex min-w-0 items-center gap-2 text-slate-700">
                  <VehicleTile type={r.requiredVehicleType} />
                  <span className="truncate">{vehicleLabel(r.requiredVehicleType)} <b className="font-semibold text-slate-900">{num(r.requiredTonnage, '톤')}</b></span>
                </p>
                <VehicleProvisionTag type={r.vehicleProvisionType} />
              </div>

              {/* 상차 → 도착 예상 */}
              <div className="mt-3 tabular-nums xl:mt-0">
                <p className="text-[15px] font-bold text-slate-900">{whenText(toMs(r.pickupAt))}</p>
                <p className="mt-0.5 text-[13px] text-slate-500">{off ? '-' : arr ? `도착 약 ${hhmm(new Date(arr))}` : '도착 -'}{r.distanceKm != null && !off && <span className="text-slate-500"> · {num(r.distanceKm, 'km')}</span>}</p>
              </div>

              {/* 기사 (1280~1535px은 운송비 아래로) */}
              <div className="mt-3 min-w-0 xl:mt-0 xl:hidden 2xl:block"><Driver r={r} now={now} /></div>

              {/* 운송비 (+ 1280~1535px은 기사: 배정 전 · 취소도 같은 높이 칸이라 줄마다 운송비 자리가 같음) */}
              <div className="mt-3 min-w-0 xl:mt-0">
                <p className={`text-[18px] font-bold tabular-nums tracking-tight xl:text-right ${off ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{won(r.estimatedFare)}</p>
                <div className="mt-1 hidden h-9 min-w-0 items-center justify-end text-right xl:flex 2xl:hidden"><Driver r={r} now={now} /></div>
              </div>

              {/* 바로 하기 */}
              <div className="mt-3 xl:mt-0 xl:flex xl:justify-end"><Actions r={r} onCopy={onCopy} onCancel={onCancel} busy={busyId === r.shipmentId} /></div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/* ───────────── 카드 ───────────── */
export function ShipmentCard({ r, now, onCopy, onCancel, busy }) {
  const warn = attention(r, now)
  const arr = arriveMs(r)
  const off = r.status === 'CANCELLED'
  return (
    <article className={`flex h-full flex-col overflow-hidden rounded-xl border bg-white transition-shadow hover:shadow-[0_6px_20px_-10px_rgba(15,23,42,0.25)] motion-reduce:transition-none ${warn ? 'border-rose-200' : 'border-slate-200'}`}>
      <div className="px-4 pb-3 pt-3.5">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">{r.status === 'ASSIGNED' && r.assignmentPending ? <PendingAcceptBadge /> : <ShipmentBadge status={r.status} />}<span className="text-[13px] tabular-nums text-slate-500">#{r.shipmentId}</span></span>
          <Progress status={r.status} compact />
        </div>
        <div className="mt-3 flex items-start justify-between gap-3">
          <ol className="min-w-0 space-y-1">
            <Addr addr={r.pickupAddress} mark="상" tone="bg-blue-600" label="상차지" stopCount={r.stopCount} urgent={r.urgent} />
            <Addr addr={r.deliveryAddress} mark="하" tone="bg-rose-600" label="하차지" />
          </ol>
          <p className={`shrink-0 text-[21px] font-extrabold leading-none tracking-tight tabular-nums ${off ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{won(r.estimatedFare)}</p>
        </div>
        <div className="mt-2.5"><VehicleProvisionTag type={r.vehicleProvisionType} /></div>
        {warn && <p className="mt-2.5 flex items-center gap-1.5 rounded-md bg-rose-50 px-2.5 py-1.5 text-[13px] font-bold text-rose-700"><Warn />{warn}</p>}
      </div>
      <dl className="grid grid-cols-2 gap-px border-y border-slate-200 bg-slate-200 sm:grid-cols-3">
        <Cell label="상차" value={whenText(toMs(r.pickupAt))} />
        <Cell label="도착 예상" value={off ? '-' : arr ? `약 ${hhmm(new Date(arr))}` : '-'} />
        <Cell label="거리" value={r.distanceKm != null ? <>{num(r.distanceKm, 'km')}{driveTime(r.distanceKm) && <span className="ml-1 text-[13px] font-medium text-slate-500">{driveTime(r.distanceKm).replace('약 ', '')}</span>}</> : '-'} />
        <Cell label="차량" value={<span className="inline-flex min-w-0 items-center gap-2"><VehicleTile type={r.requiredVehicleType} /><span className="truncate">{vehicleLabel(r.requiredVehicleType)} {num(r.requiredTonnage, '톤')}</span></span>} />
        <Cell label="화물" value={<span className="text-[15px]"><CargoTag type={r.cargoType} temperature={r.cargoTemperature} fragile={r.fragile} size="sm" /></span>} />
        <Cell label="기사" value={<Driver r={r} now={now} />} />
      </dl>
      <div className="mt-auto p-3"><Actions r={r} onCopy={onCopy} onCancel={onCancel} busy={busy} wide /></div>
    </article>
  )
}

function VehicleProvisionTag({ type }) {
  const company = type === 'COMPANY_PROVIDED'
  const label = company ? '회사 차량 제공' : type === 'DRIVER_PROVIDED' ? '기사 차량 이용' : '차량 제공 미지정'
  return <span className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ${company ? 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200' : 'bg-slate-100 text-slate-600'}`}>{label}</span>
}

function Cell({ label, value }) {
  return (
    <div className="min-w-0 bg-white px-3.5 py-2.5">
      <dt className="text-[12.5px] font-semibold text-slate-500">{label}</dt>
      <dd className="mt-0.5 flex min-h-7 min-w-0 items-center truncate text-[15px] font-bold tabular-nums text-slate-900">{value}</dd>
    </div>
  )
}

function Warn() {
  return <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className="shrink-0"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16.5h.01" /></svg>
}

/** 차종 아이콘을 화물 아이콘(CargoTag sm)과 같은 24px 칸에 → 화물 · 차량 두 줄 글자 시작이 맞음 */
function VehicleTile({ type }) {
  return (
    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md ${isColdVehicle(type) ? 'bg-sky-50 text-sky-600' : 'bg-slate-100 text-slate-600'}`} aria-hidden="true">
      <VehicleIcon type={type} className="h-4 w-4" />
    </span>
  )
}
