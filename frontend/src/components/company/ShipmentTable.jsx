import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FOCUS } from '../common/ui'
import { cargoTypeLabel, num, toMs, won } from '../../utils/format'
import { DELIVERED_TEXT, officeBtn } from './office'
import { OfficeIcon, ProvisionChip, StatusChip, UrgentChip } from './OfficeParts'
import { actionOf, arriveMs, bandsOf, cargoExtras, cargoText, dayWord, fullRoute, hhmm, mostUrgent, routeText, subLine, vehicleText } from './shipmentRow'

/*
 * 화주 "운송 한 줄" 표 (3차 시안 화주홈목록 2번, 사무용 겉모양). 화주 홈 "오늘 · 내일 운송"과 요청 목록이 같이 씀
 * 칸: 상태 | 이 건 | (차 · 화물) | 일정 | 기사 | 운송비 · 할 일
 * - 칸 폭은 본문 폭(container query)으로: 1080 미만은 기사가 상태 아래로, 1360 이상은 차 · 화물 칸이 생김 (720 미만은 세로로)
 * - 줄 전체가 상세로 가는 링크 (1줄 글자 링크를 줄 전체로 늘림). 할 일 버튼은 그 위에 따로 눌림
 * - 상차일 띠로 나누고, 같은 groupId 는 한 줄로 접음 ("묶음 n대 · 요청 a~b"). [n대 펼치기] → 한 대씩 (접혀 있으면 inert)
 * - changed: 자동 확인으로 상태가 바뀐 요청 id → 2.4초 옅은 남색 바탕(indigo-50)이 옅어짐 + 상태 표시가 0.92 → 1 (움직임 줄이기면 같은 바탕이 3초 그대로)
 * props: rows · now · order('desc' | 'asc') · actions('list' | 'home', shipmentRow actionOf) · changed(Set) · busyId · onCancel(r) · onCopy(r)
 */
const COLS = 'grid gap-y-3 @min-[720px]:gap-x-4 @min-[720px]:gap-y-0 @min-[720px]:grid-cols-[148px_minmax(0,1fr)_176px_160px] @min-[1080px]:grid-cols-[156px_minmax(0,1fr)_184px_168px_144px] @min-[1360px]:grid-cols-[156px_minmax(0,520px)_minmax(232px,1fr)_184px_176px_144px]'
const ROW_BASE = `relative items-start border-b border-gray-100 px-4 ${COLS} hover:bg-gray-50 motion-reduce:transition-none`
const ROW = `${ROW_BASE} py-3 transition-colors duration-(--co-d1) ease-(--co-eio)`
// 펼친 묶음 안 한 대: 왼쪽 회색 3px · 한 대씩 30ms 차이로 흐림 → 또렷 (4px)
const KID = `${ROW_BASE} bg-[#FCFCFD] py-2.5 shadow-[inset_3px_0_0_#E5E7EB] transition-[opacity,translate,background-color] duration-(--co-d2) ease-(--co-eo)`
const FLASH = 'motion-safe:animate-[co-flash_2.4s_var(--co-eio)_both] motion-reduce:bg-indigo-50'
// 1줄 글자 링크를 줄 전체로 (after). 키보드 포커스 테두리도 줄 전체에
const ROW_LINK = 'rounded-sm text-gray-900 underline-offset-4 hover:underline after:absolute after:inset-0 after:content-[""] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-indigo-600'

const detailTo = (id) => `/company/requests/${id}`

export default function ShipmentTable({ rows, now, order = 'desc', actions = 'list', changed, busyId, onCancel, onCopy }) {
  const [open, setOpen] = useState(() => new Set())
  const toggle = (key) => setOpen((s) => {
    const n = new Set(s)
    if (n.has(key)) n.delete(key)
    else n.add(key)
    return n
  })
  const bands = bandsOf(rows, now, order)
  const ctx = { now, actions, changed: changed ?? new Set(), busyId, onCancel, onCopy }
  return (
    <div className="@container">
      <div aria-hidden="true" className={`hidden h-10 items-center border-b border-gray-200 bg-gray-50 px-4 text-[14px] font-semibold text-gray-600 @min-[720px]:grid ${COLS}`}>
        <span>상태</span>
        <span>이 건</span>
        <span className="hidden @min-[1360px]:block">차 · 화물</span>
        <span>일정</span>
        <span className="hidden @min-[1080px]:block">기사</span>
        <span className="text-right">운송비 · 할 일</span>
      </div>
      <ul>
        {bands.map((b) => (
          <li key={b.day}>
            <h3 className="flex h-10 items-baseline gap-2 border-b border-gray-100 px-4 pt-[9px] text-[15px] font-bold leading-[22px] text-gray-900">
              {b.label}
              <span className="text-[14px] font-medium text-gray-600">{num(b.count)}건</span>
            </h3>
            <ul>
              {b.items.map((x) => (x.group
                ? <GroupRows key={x.key} g={x} ctx={ctx} open={open.has(x.key)} onToggle={() => toggle(x.key)} />
                : <Row key={x.shipmentId} r={x} ctx={ctx} />))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ───────────── 한 건 ───────────── */
function Row({ r, ctx }) {
  const hit = ctx.changed.has(r.shipmentId)
  return (
    <li className={`${ROW} ${hit ? FLASH : ''}`}>
      <StatusCell r={r} now={ctx.now} pop={hit} driver={<DriverText r={r} />} />
      <div className="min-w-0">
        <p className="flex min-w-0 items-center gap-2 text-[16px] font-semibold leading-6">
          <Link to={detailTo(r.shipmentId)} data-row-link={r.shipmentId} className={`min-w-0 truncate ${ROW_LINK}`}><NameText r={r} /></Link>
          {r.urgent && <UrgentChip />}
          <PlanTags rows={[r]} />
        </p>
        {r.title?.trim() && <p className="mt-0.5 truncate text-[15px] font-medium leading-[22px] text-gray-700"><RouteText r={r} /></p>}
        <p className="mt-0.5 text-[14px] leading-5 text-gray-600">
          <span className="@min-[1360px]:hidden">{[vehicleText(r), cargoText(r), ...cargoExtras(r)].join(' · ')} · </span>{r.distanceKm != null && `${num(r.distanceKm, 'km')} · `}
          {r.loneInGroup && <><b className="font-semibold text-gray-700">묶음 1대</b> · </>}
          요청 {r.shipmentId}
        </p>
      </div>
      <CargoCell r={r} />
      <When r={r} now={ctx.now} />
      <div className="min-w-0 @max-[719px]:empty:hidden @min-[720px]:hidden @min-[1080px]:block"><DriverText r={r} /></div>
      <Money fare={r.estimatedFare} off={r.status === 'CANCELLED'}><Action r={r} ctx={ctx} /></Money>
    </li>
  )
}

/* ───────────── 묶음 (같은 groupId, 이 쪽에 보이는 차만) ───────────── */
function GroupRows({ g, ctx, open, onToggle }) {
  const rows = [...g.rows].sort((a, b) => a.shipmentId - b.shipmentId)
  const n = rows.length
  const first = rows[0]
  const lead = mostUrgent(rows, ctx.now)
  const hit = rows.some((r) => ctx.changed.has(r.shipmentId))
  const assigned = rows.filter((r) => r.driverName).length
  const sum = rows.reduce((a, r) => a + Number(r.estimatedFare ?? 0), 0)
  const panelId = `grp-${g.key}`
  const driverLine = <p className="text-[15px] font-medium leading-[22px] text-gray-600">{assigned ? `${n}대 중 ${assigned}대 배차` : '배차된 차 없음'}</p>
  return (
    <>
      <li className={`${ROW} ${open ? 'border-gray-200' : ''} ${hit ? FLASH : ''}`}>
        <StatusCell r={lead} now={ctx.now} pop={hit} driver={driverLine} />
        <div className="min-w-0">
          <p className="flex min-w-0 items-center gap-2 text-[16px] font-semibold leading-6">
            <Link to={detailTo(first.shipmentId)} data-row-link={first.shipmentId} className={`min-w-0 truncate ${ROW_LINK}`}><NameText r={first} /></Link>
            {rows.some((r) => r.urgent) && <UrgentChip />}
            <PlanTags rows={rows} />
          </p>
          {first.title?.trim() && <p className="mt-0.5 truncate text-[15px] font-medium leading-[22px] text-gray-700"><RouteText r={first} /></p>}
          <p className="mt-0.5 text-[14px] leading-5 text-gray-600">
            <span className="@min-[1360px]:hidden">{[vehicleText(first), cargoText(first), ...cargoExtras(first)].join(' · ')} · </span>{first.distanceKm != null && `${num(first.distanceKm, 'km')} · `}
            <b className="font-semibold text-gray-700">묶음 {n}대</b> · 요청 {first.shipmentId}~{rows[n - 1].shipmentId}
          </p>
        </div>
        <CargoCell r={first} />
        <When r={first} now={ctx.now} />
        <div className="min-w-0 @max-[719px]:empty:hidden @min-[720px]:hidden @min-[1080px]:block">{driverLine}</div>
        <Money fare={sum}>
          <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={panelId} className={`relative z-[1] w-full ${officeBtn('outline')}`}>
            {n}대 {open ? '접기' : '펼치기'}
            <OfficeIcon name="down" size={16} className={`transition-[rotate] duration-(--co-d2) ease-(--co-eo) motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
          </button>
        </Money>
      </li>
      <li>
        <div id={panelId} inert={!open} className={`grid transition-[grid-template-rows] duration-(--co-d2) ease-(--co-eo) motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
          <div className="min-h-0 overflow-hidden">
            <ul aria-label={`묶음 ${n}대`}>
              {rows.map((r, k) => {
                const kidHit = ctx.changed.has(r.shipmentId)
                return (
                  <li
                    key={r.shipmentId}
                    style={{ transitionDelay: open ? `${k * 30}ms` : '0ms' }}
                    className={`${KID} ${open ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0'} ${kidHit ? FLASH : ''}`}
                  >
                    <StatusCell r={r} now={ctx.now} pop={kidHit} driver={<DriverText r={r} />} />
                    <div className="min-w-0 pl-4">
                      <p className="text-[15px] font-semibold leading-[22px]">
                        <Link to={detailTo(r.shipmentId)} data-row-link={r.shipmentId} className={ROW_LINK}>{n}대 중 {k + 1}번째</Link>
                      </p>
                      <p className="mt-0.5 text-[14px] leading-5 text-gray-600">요청 {r.shipmentId}</p>
                      <div className="mt-1.5"><PlanTags rows={[r]} /></div>
                    </div>
                    <div className="hidden @min-[1360px]:block" />
                    <div className="hidden @min-[720px]:block" />
                    <div className="min-w-0 @max-[719px]:empty:hidden @min-[720px]:hidden @min-[1080px]:block"><DriverText r={r} /></div>
                    <Money fare={r.estimatedFare} off={r.status === 'CANCELLED'}><Action r={r} ctx={ctx} /></Money>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      </li>
    </>
  )
}

/* ───────────── 칸 ───────────── */
/** 경로 글자: 동 · 읍 · 면까지 (넘치면 말줄임) + 전체 주소는 title · 낭독기 (예전 목록 Addr 과 같음) */
function PlanTags({ rows }) {
  const company = rows.filter(r => r.vehicleProvisionType === 'COMPANY_PROVIDED').length
  const driver = rows.filter(r => r.vehicleProvisionType === 'DRIVER_PROVIDED').length
  const round = rows.filter(r => r.tripType === 'ROUND_TRIP').length
  const oneWay = rows.filter(r => r.tripType === 'ONE_WAY').length
  const stops = rows.map(r => r.stopCount).filter(n => n != null)
  const grouped = rows.length > 1
  const chip = 'inline-flex rounded bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600'
  return <span className="inline-flex flex-wrap items-center gap-1.5">
    {grouped ? <>
      {company > 0 && <span className="inline-flex rounded bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">회사 제공 {company}대</span>}
      {driver > 0 && <span className={chip}>기사 차량 {driver}대</span>}
      {company + driver < rows.length && <span className={chip}>제공 미지정 {rows.length - company - driver}대</span>}
    </> : <ProvisionChip type={rows[0].vehicleProvisionType} />}
    {round > 0 && <span className={chip}>{grouped && oneWay > 0 ? `왕복 ${round}대` : '왕복'}</span>}
    {oneWay > 0 && <span className={chip}>{grouped && round > 0 ? `편도 ${oneWay}대` : '편도'}</span>}
    {stops.length > 0 && <span className={chip}>{grouped
      ? stops.some(n => n > 0) ? `경유 있음 ${stops.filter(n => n > 0).length}대` : stops.length === rows.length ? '경유 없음' : '경유 정보 미확인'
      : stops[0] > 0 ? `경유 ${stops[0]}곳` : '경유 없음'}</span>}
  </span>
}

function RouteText({ r }) {
  return (
    <span title={fullRoute(r)}>
      <span aria-hidden="true">{routeText(r, true)}</span>
      <span className="sr-only">상차지 {r.pickupAddress ?? '-'}, 하차지 {r.deliveryAddress ?? '-'}{r.stopCount > 0 ? `, 경유 ${r.stopCount}곳` : ''}</span>
    </span>
  )
}
/** 1줄: 이 건 이름, 없으면 경로 */
function NameText({ r }) {
  return r.title?.trim() ? r.title.trim() : <RouteText r={r} />
}

function StatusCell({ r, now, pop, driver }) {
  const sub = subLine(r, now)
  const tone = { bad: 'font-semibold text-red-700', wait: 'font-semibold text-amber-800', delivered: `font-semibold ${DELIVERED_TEXT}`, gray: 'font-medium text-gray-600' }
  return (
    <div className="min-w-0">
      <StatusChip status={r.status} pending={r.status === 'ASSIGNED' && !!r.assignmentPending} pop={pop} />
      {sub && (
        <p className={`mt-1.5 flex items-start gap-1 text-[14px] leading-5 ${tone[sub.tone]}`}>
          {sub.warn && <OfficeIcon name="warn" size={16} className="mt-0.5" />}
          {sub.text}
        </p>
      )}
      {/* 본문 720~1079: 기사를 상태 아래로 (720 미만은 세로로 쌓여 일정 다음 칸에) */}
      <div className="mt-2 hidden @min-[720px]:block @min-[1080px]:hidden">{driver}</div>
    </div>
  )
}

function DriverText({ r }) {
  // 배차 대기 · 기사 없음(취소 등)은 비움. 차 번호 · 지원자 수는 목록 응답에 없어 보여 주지 않음
  if (r.status === 'REQUESTED' || !r.driverName) return null
  return <p className="truncate text-[15px] font-semibold leading-[22px] text-gray-900">{r.driverName}</p>
}

function CargoCell({ r }) {
  return (
    <div className="hidden min-w-0 text-[15px] leading-[22px] @min-[1360px]:block">
      <p className="truncate text-gray-900">{vehicleText(r)}</p>
      <p className="mt-0.5 truncate text-[14px] leading-5 text-gray-600">{[cargoText(r), ...cargoExtras(r), cargoTypeLabel(r.cargoType)].join(' · ')}</p>
    </div>
  )
}

function When({ r, now }) {
  const p = toMs(r.pickupAt)
  const d = toMs(r.deliveryDueAt)
  const eta = r.status === 'CANCELLED' ? null : arriveMs(r)
  const line = (label, ms, tail = '') => (
    <div className="flex gap-2">
      <dt className="w-7 shrink-0 text-[14px] font-medium text-gray-600">{label}</dt>
      <dd className="text-gray-900">{ms == null ? '-' : <><b className="font-semibold">{dayWord(ms, now)}</b> {hhmm(ms)}{tail}</>}</dd>
    </div>
  )
  return (
    <div className="min-w-0 text-[15px] leading-[22px] tabular-nums">
      <dl>
        {line('상차', p)}
        {line('하차', d, '까지')}
      </dl>
      {eta != null && <p className={`mt-0.5 text-[14px] leading-5 ${r.status === 'PICKED_UP' ? 'font-semibold text-cyan-800' : 'text-gray-600'}`}>도착 약 {hhmm(eta)} (계산)</p>}
    </div>
  )
}

function Money({ fare, off = false, children }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-2 @min-[720px]:items-end @min-[720px]:text-right">
      <p className={`text-[16px] font-bold leading-6 tabular-nums ${off ? 'text-gray-600 line-through' : 'text-gray-900'}`}>{won(fare)}</p>
      {children}
    </div>
  )
}

function Action({ r, ctx }) {
  const kind = actionOf(r, ctx.now, ctx.actions)
  const busy = ctx.busyId === r.shipmentId
  const cls = 'relative z-[1] w-full'
  if (kind === 'cancel') {
    return (
      <button type="button" aria-busy={busy || undefined} onClick={busy ? undefined : () => ctx.onCancel?.(r)} className={`${cls} ${officeBtn('danger')}`}>
        {busy ? '취소 중…' : '요청 취소'}
      </button>
    )
  }
  const copy = ctx.onCopy && (() => ctx.onCopy(r))
  // 하차 완료: [완료 확인] + 그 아래 글자 버튼 "다시 요청" (40px). 목록에서만 (홈은 다시 요청 없음)
  if (kind === 'confirm') {
    return (
      <div className={`${cls} flex flex-col items-stretch`}>
        <Link to={detailTo(r.shipmentId)} className={officeBtn('primary')}>완료 확인</Link>
        {copy && (
          <button type="button" aria-busy={busy || undefined} onClick={busy ? undefined : copy} title="같은 경로 · 화물 · 차량으로 새 요청"
            className={`inline-flex min-h-10 items-center justify-center rounded text-[15px] font-semibold text-gray-700 underline-offset-4 transition-colors duration-(--co-d1) hover:text-gray-900 hover:underline motion-reduce:transition-none ${FOCUS}`}>
            {busy ? '불러오는 중…' : '다시 요청'}
          </button>
        )}
      </div>
    )
  }
  if (kind === 'copy' && copy) {
    return (
      <button type="button" aria-busy={busy || undefined} onClick={busy ? undefined : copy} title="같은 경로 · 화물 · 차량으로 새 요청" className={`${cls} ${officeBtn('outline')}`}>
        {busy ? '불러오는 중…' : '다시 요청'}
      </button>
    )
  }
  return null
}

