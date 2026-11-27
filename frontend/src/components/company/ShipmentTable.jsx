import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { FOCUS, FOCUS_IN } from '../common/ui'
import { cargoTypeLabel, num, toMs, won } from '../../utils/format'
import { DELIVERED_TEXT, EASE_COLOR, PENDING_TONE, STATUS_TONE, officeBtn, statusLabel } from './office'
import { OfficeIcon, ProvisionChip, StatusChip, UrgentChips } from './OfficeParts'
import { actionOf, arriveMs, bandsOf, cargoExtras, cargoText, dayWord, fullRoute, hhmm, mostUrgent, routeText, subLine, vehicleText } from './shipmentRow'

/*
 * 화주 "운송 한 줄" 표 (3차 시안 화주홈목록 2번, 사무용 겉모양). 화주 홈 "오늘 · 내일 운송"과 요청 목록이 같이 씀
 * 칸: 상태 | 이 건 | (차 · 화물) | 일정 | 기사 | 운송비 · 할 일
 * - 칸 폭은 본문 폭(container query)으로: 1080 미만은 기사가 상태 아래로, 1360 이상은 차 · 화물 칸이 생김 (720 미만은 세로로)
 * - 줄 전체가 상세로 가는 링크 (1줄 글자 링크를 줄 전체로 늘림). 할 일 버튼은 그 위에 따로 눌림
 * - 상차일 띠로 나눔: 띠 머리 = 달력 조각(월 · 일 · 요일, 오늘은 남색) + "11월 27일 금요일" + 오늘 · 내일 · 어제 알약 + 건수. 띠 안은 옅은 회색 바탕 위 카드
 * - 한 건 = 카드 하나 (모서리 12 · 옅은 선 · 아주 옅은 그림자, 왼쪽 4px 상태색 막대, 마우스를 올리면 선 · 그림자가 조금 진해짐). 묶음은 카드 안에서 펼침
 * - 띠 머리를 누르면 그 날 줄을 접음 (접으면 상태별 건수 요약 — 상태가 한 가지면 "n건"과 겹쳐 뺌, 그 안 줄이 바뀌면 머리가 반짝). 표마다 따로 기억
 * - defaultCollapsed (취소 내역): 띠가 모두 접힌 채 시작 (나중에 생긴 띠도) + 표 위 [모두 펼치기 / 모두 접기]
 * - 같은 groupId 는 한 줄로 접음 ("묶음 n대 · 요청 a~b"). [n대 펼치기] → 한 대씩 (접혀 있으면 inert)
 * - changed: 자동 확인으로 상태가 바뀐 요청 id → 2.4초 옅은 남색 바탕(indigo-50)이 옅어짐 + 상태 표시가 0.92 → 1 (움직임 줄이기면 같은 바탕이 3초 그대로)
 * props: rows · now · order('desc' | 'asc') · actions('list' | 'home', shipmentRow actionOf) · changed(Set) · busyId · onCancel(r) · onCopy(r) · defaultCollapsed
 */
const COLS = 'grid gap-y-3 @min-[720px]:gap-x-4 @min-[720px]:gap-y-0 @min-[720px]:grid-cols-[148px_minmax(0,1fr)_176px_160px] @min-[1080px]:grid-cols-[156px_minmax(0,1fr)_184px_168px_144px] @min-[1360px]:grid-cols-[156px_minmax(0,520px)_minmax(232px,1fr)_184px_176px_144px]'
// 카드: 안쪽 왼쪽 20px(상태 막대 4px 포함) · 오른쪽 16px. 표 머리 칸은 같은 자리에 맞춤 (띠 안 여백 12 + 테두리 1)
const CARD_ROW = 'relative overflow-hidden rounded-xl border border-gray-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-[border-color,box-shadow,background-color] duration-(--co-d1) ease-(--co-eio) hover:border-gray-300 hover:shadow-[0_6px_16px_-8px_rgba(16,24,40,0.18)] motion-reduce:transition-none'
const ROW_BASE = `relative items-start pl-5 pr-4 ${COLS}`
const ROW = `${ROW_BASE} py-3.5`
// 펼친 묶음 안 한 대: 카드 안 아래로, 옅은 회색 바탕 · 위 선 · 한 대씩 30ms 차이로 흐림 → 또렷 (4px)
const KID = `${ROW_BASE} border-t border-gray-100 bg-gray-50/70 py-2.5 transition-[opacity,translate,background-color] duration-(--co-d2) ease-(--co-eo) motion-reduce:transition-none`
/** 카드 왼쪽 상태색 막대 (STATUS_TONE 점 색, 수락 대기는 주황) */
const toneOf = (r) => (r.status === 'ASSIGNED' && r.assignmentPending ? PENDING_TONE : STATUS_TONE[r.status] ?? STATUS_TONE.CANCELLED)
const Bar = ({ r }) => <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${toneOf(r).dot}`} />
const FLASH = 'motion-safe:animate-[co-flash_2.4s_var(--co-eio)_both] motion-reduce:bg-indigo-50'
// 반짝일 때는 마우스 올림 회색을 빼서 옅은 남색이 보이게 (움직임 줄이기면 바탕이 3초 그대로라 올림 색과 겹침)
const flashOr = (hit) => (hit ? FLASH : '')
// 1줄 글자 링크를 줄 전체로 (after). 키보드 포커스 테두리도 줄 전체에
const ROW_LINK = 'rounded-sm text-gray-900 underline-offset-4 hover:underline after:absolute after:inset-0 after:content-[""] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-indigo-600'

const detailTo = (id) => `/company/requests/${id}`

export default function ShipmentTable({ rows, now, order = 'desc', actions = 'list', changed, busyId, onCancel, onCopy, defaultCollapsed = false }) {
  const uid = useId()
  const [open, setOpen] = useState(() => new Set()) // 펼친 묶음 (groupId)
  // 처음 모양(defaultCollapsed: 접힘, 아니면 펼침)과 다르게 바꾼 상차일 띠 (b.day). 자동 확인 · 같은 조건 다시 불러오기에도 그대로, 처음 보는 띠는 처음 모양으로
  const [flipped, setFlipped] = useState(() => new Set())
  const flip = (set) => (key) => set((s) => {
    const n = new Set(s)
    if (n.has(key)) n.delete(key)
    else n.add(key)
    return n
  })
  const toggle = flip(setOpen)
  const toggleBand = flip(setFlipped)
  const bands = bandsOf(rows, now, order)
  const isClosed = (day) => defaultCollapsed !== flipped.has(day)
  const bandId = (day) => `${uid}band${day}`
  const allOpen = bands.every((b) => !isClosed(b.day))
  // 모두 펼치기 · 접기: 지금 띠를 다 같은 쪽으로 (처음 모양과 같으면 flipped 에서 뺌)
  const setAll = (openAll) => setFlipped(new Set(openAll === defaultCollapsed ? bands.map((b) => b.day) : []))
  const ctx = { now, actions, changed: changed ?? new Set(), busyId, onCancel, onCopy }
  return (
    <div className="@container">
      {defaultCollapsed && (
        <div className="flex min-h-12 items-center justify-between gap-3 border-b border-gray-200 py-1 pl-4 pr-2">
          <p className="text-[14px] leading-5 tabular-nums text-gray-600">날짜 {num(bands.length)}개 중 {num(bands.length - bands.filter((b) => isClosed(b.day)).length)}개 펼침</p>
          <button type="button" onClick={() => setAll(!allOpen)} aria-expanded={allOpen} aria-controls={bands.map((b) => bandId(b.day)).join(' ')} className={ALL_BTN}>
            <OfficeIcon name="down" size={16} className={`transition-[rotate] duration-(--co-d2) ease-(--co-eo) motion-reduce:transition-none ${allOpen ? 'rotate-180' : ''}`} />
            {allOpen ? '모두 접기' : '모두 펼치기'}
          </button>
        </div>
      )}
      <div aria-hidden="true" className={`hidden h-10 items-center border-b border-gray-200 bg-white pl-[33px] pr-[29px] text-[14px] font-semibold text-gray-600 @min-[720px]:grid ${COLS}`}>
        <span>상태</span>
        <span>이 건</span>
        <span className="hidden @min-[1360px]:block">차 · 화물</span>
        <span>일정</span>
        <span className="hidden @min-[1080px]:block">기사</span>
        <span className="text-right">운송비 · 할 일</span>
      </div>
      <ul className="bg-[#F7F8FA] pb-1">
        {bands.map((b) => (
          <Band key={b.day} b={b} id={bandId(b.day)} ctx={ctx} closed={isClosed(b.day)} onToggle={() => toggleBand(b.day)}>
            {b.items.map((x) => (x.group
              ? <GroupRows key={x.key} g={x} ctx={ctx} open={open.has(x.key)} onToggle={() => toggle(x.key)} />
              : <Row key={x.shipmentId} r={x} ctx={ctx} />))}
          </Band>
        ))}
      </ul>
    </div>
  )
}

/* ───────────── 상차일 띠 (누르면 접힘) ───────────── */
// 띠 머리: 옅은 회색 바탕 그대로(카드 사이 여백과 한 덩어리), 달력 조각 + 날짜 · 알약 · 건수, 오른쪽 끝 접기 단추 모양
const BAND_BTN = `group/band relative flex min-h-[60px] w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-2 pt-4 text-left ${EASE_COLOR} ${FOCUS_IN}`
// 표 위 [모두 펼치기 / 모두 접기] (defaultCollapsed 일 때만): 글자 단추, 높이 40px
const ALL_BTN = `inline-flex min-h-10 items-center gap-1.5 rounded-md px-2 text-[14px] font-semibold text-indigo-700 hover:bg-indigo-50 hover:text-indigo-900 ${EASE_COLOR} ${FOCUS}`
// 접힘 요약 순서: 상태 칩 순서 (수락 대기는 배차 대기 다음)
const SUMMARY_ORDER = ['REQUESTED', 'PENDING', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'COMPLETED', 'CANCELLED']
const WEEK = ['일', '월', '화', '수', '목', '금', '토']

/** 달력 조각: 위 띠 = 월, 가운데 큰 숫자 = 일, 아래 = 요일. 오늘은 남색, 지난 날은 회색, 주말 요일은 색 */
function DayTile({ day, now }) {
  if (day === -Infinity) {
    return <span aria-hidden="true" className="grid h-12 w-11 shrink-0 place-items-center rounded-lg border border-dashed border-gray-300 bg-white text-[14px] font-bold text-gray-600">?</span>
  }
  const d = new Date(day)
  const word = dayWord(day, now)
  const today = word === '오늘'
  const past = day < new Date(now).setHours(0, 0, 0, 0)
  const wd = d.getDay()
  return (
    <span aria-hidden="true" className={`flex h-12 w-11 shrink-0 flex-col overflow-hidden rounded-lg text-center shadow-[0_1px_2px_rgba(16,24,40,0.08)] ring-1 ${today ? 'ring-indigo-700' : 'ring-gray-200'}`}>
      <span className={`h-4 text-[11px] font-bold leading-4 tracking-wide ${today ? 'bg-indigo-700 text-white' : past ? 'bg-gray-300 text-gray-700' : 'bg-gray-800 text-white'}`}>{d.getMonth() + 1}월</span>
      <span className={`flex flex-1 flex-col items-center justify-center bg-white leading-none ${past && !today ? 'text-gray-500' : 'text-gray-900'}`}>
        <b className="text-[18px] font-bold tabular-nums">{d.getDate()}</b>
        <span className={`mt-0.5 text-[11px] font-semibold ${wd === 0 ? 'text-red-600' : wd === 6 ? 'text-blue-600' : 'text-gray-500'}`}>{WEEK[wd]}</span>
      </span>
    </span>
  )
}

function Band({ b, id, ctx, closed, onToggle, children }) {
  const all = b.items.flatMap((x) => (x.group ? x.rows : [x]))
  // 접힌 띠 안 줄이 자동 확인으로 바뀌면 띠 머리를 줄과 같이 반짝 (안 보이는 변화를 놓치지 않게)
  const hit = closed && all.some((r) => ctx.changed.has(r.shipmentId))
  const none = b.day === -Infinity
  const word = none ? '' : dayWord(b.day, ctx.now)
  const rel = ['오늘', '내일', '어제'].includes(word) ? word : ''
  const d = none ? null : new Date(b.day)
  return (
    <li>
      <h3>
        <button type="button" onClick={onToggle} aria-expanded={!closed} aria-controls={id} className={`${BAND_BTN} ${hit ? FLASH : ''}`}>
          <DayTile day={b.day} now={ctx.now} />
          <span className="flex min-w-0 flex-col">
            <span className="flex flex-wrap items-center gap-2">
              <span className={`text-[17px] font-bold leading-6 ${rel === '오늘' ? 'text-indigo-800' : 'text-gray-900'}`}>
                {none ? '상차일 없음' : `${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEK[d.getDay()]}요일`}
              </span>
              {rel && <span className={`inline-flex h-6 items-center rounded-full px-2 text-[14px] font-semibold ${rel === '오늘' ? 'bg-indigo-700 text-white' : rel === '내일' ? 'bg-indigo-50 text-indigo-800' : 'bg-gray-200 text-gray-700'}`}>{rel}</span>}
            </span>
            <span className="text-[14px] font-medium leading-5 tabular-nums text-gray-600">{num(b.count)}건{closed ? ' · 접힘' : ''}</span>
          </span>
          {closed && <BandSummary rows={all} />}
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-gray-600 transition-colors group-hover/band:bg-white group-hover/band:text-gray-900 group-hover/band:shadow-[0_1px_2px_rgba(16,24,40,0.08)] motion-reduce:transition-none ${closed ? '' : 'ml-auto'} @max-[719px]:ml-auto`}>
            <OfficeIcon name="down" size={18} className={`transition-[rotate] duration-(--co-d2) ease-(--co-eo) motion-reduce:transition-none ${closed ? '-rotate-90' : ''}`} />
          </span>
        </button>
      </h3>
      <div id={id} inert={closed} className={`grid transition-[grid-template-rows] duration-(--co-d2) ease-(--co-eo) motion-reduce:transition-none ${closed ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'}`}>
        <div className="min-h-0 overflow-hidden">
          <ul className="space-y-2 px-3 pb-3 pt-1">{children}</ul>
        </div>
      </div>
    </li>
  )
}

/** 접힌 띠 오른쪽: 상태별 건수 "● 배차 대기 2 ● 운송 중 1" (점 = STATUS_TONE). 본문 720 미만은 아래 줄로. 상태가 한 가지면 "n건"과 같은 말이라 안 그림 */
function BandSummary({ rows }) {
  const n = {}
  for (const r of rows) {
    const k = r.status === 'ASSIGNED' && r.assignmentPending ? 'PENDING' : r.status
    n[k] = (n[k] ?? 0) + 1
  }
  const keys = [...SUMMARY_ORDER.filter((k) => n[k]), ...Object.keys(n).filter((k) => !SUMMARY_ORDER.includes(k))]
  if (keys.length < 2) return null
  return (
    <span className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] font-medium leading-5 text-gray-700 @max-[719px]:order-last @max-[719px]:ml-14 @max-[719px]:basis-full">
      {keys.map((k, i) => (
        <span key={k} className="inline-flex items-center gap-1.5 whitespace-nowrap">
          {i > 0 && <span className="sr-only">, </span>}
          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${(k === 'PENDING' ? PENDING_TONE : STATUS_TONE[k] ?? STATUS_TONE.CANCELLED).dot}`} />
          {k === 'PENDING' ? statusLabel('ASSIGNED', true) : statusLabel(k)}{' '}
          <b className="font-semibold tabular-nums text-gray-900">{num(n[k])}</b>
        </span>
      ))}
    </span>
  )
}

/* ───────────── 한 건 ───────────── */
function Row({ r, ctx }) {
  const hit = ctx.changed.has(r.shipmentId)
  return (
    <li className={`${CARD_ROW} ${ROW} ${flashOr(hit)}`}>
      <Bar r={r} />
      <StatusCell r={r} now={ctx.now} pop={hit} driver={<DriverText r={r} />} />
      <div className="min-w-0">
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0 text-[16px] font-semibold leading-6">
          <Link to={detailTo(r.shipmentId)} data-row-link={r.shipmentId} className={`min-w-0 truncate ${ROW_LINK}`}><NameText r={r} /></Link>
          <UrgentChips rows={[r]} now={ctx.now} />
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
    <li className={`${CARD_ROW} ${flashOr(hit)}`}>
      <Bar r={lead} />
      <div className={ROW}>
        <StatusCell r={lead} now={ctx.now} pop={hit} driver={driverLine} waitRows={rows} />
        <div className="min-w-0">
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0 text-[16px] font-semibold leading-6">
            <Link to={detailTo(first.shipmentId)} data-row-link={first.shipmentId} className={`min-w-0 truncate ${ROW_LINK}`}><NameText r={first} /></Link>
            <UrgentChips rows={rows} now={ctx.now} />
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
      </div>
      <div>
        <div id={panelId} inert={!open} className={`grid transition-[grid-template-rows] duration-(--co-d2) ease-(--co-eo) motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
          <div className="min-h-0 overflow-hidden">
            <ul aria-label={`묶음 ${n}대`} className="relative">
              {rows.map((r, k) => {
                const kidHit = ctx.changed.has(r.shipmentId)
                return (
                  <li
                    key={r.shipmentId}
                    style={{ transitionDelay: open ? `${k * 30}ms` : '0ms' }}
                    className={`${KID} ${open ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0'} ${flashOr(kidHit)}`}
                  >
                    <StatusCell r={r} now={ctx.now} pop={kidHit} driver={<DriverText r={r} />} />
                    <div className="min-w-0 pl-4">
                      <p className="text-[15px] font-semibold leading-[22px]">
                        <Link to={detailTo(r.shipmentId)} data-row-link={r.shipmentId} className={ROW_LINK}>{n}대 중 {k + 1}번째</Link>
                      </p>
                      <p className="mt-0.5 text-[14px] leading-5 text-gray-600">요청 {r.shipmentId}</p>
                      {hasPlanTags([r]) && <div className="mt-1.5"><PlanTags rows={[r]} /></div>}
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
      </div>
    </li>
  )
}

/* ───────────── 칸 ───────────── */
// 계획 칩: 기본값이 아닌 것만 (편도 · 경유 없음 · 기사 차량 이용은 거의 모든 줄이 같아 안 그림 — 칩이 없으면 기본값)
// 한 건: 회사 차량 제공(ProvisionChip) · 왕복 · 경유 n곳 / 묶음: 회사 제공 n대 · 왕복(섞이면 왕복 n대) · 경유 있음 n대
// 값이 없는 예전 요청(제공 미지정 · 경유 정보 미확인)은 고른 예외가 아니라서 안 그림. 편도 · 경유 · 제공은 상세(머리 · 경로 · 회사 제공 차량)에 그대로
// ProvisionChip 과 같은 22px · 14px. 1줄 제목 옆에 다 안 들어가면 칩 묶음째 제목 아래 줄로 (제목이 잘리지 않게). 칩이 없으면 아무것도 그리지 않음 (빈 칸 · 틈 없음)
const TAG = 'inline-flex h-[22px] shrink-0 items-center whitespace-nowrap rounded px-1.5 text-[14px] font-semibold leading-5'
function planOf(rows) {
  const company = rows.filter((r) => r.vehicleProvisionType === 'COMPANY_PROVIDED').length
  const round = rows.filter((r) => r.tripType === 'ROUND_TRIP').length
  const stops = rows.filter((r) => r.stopCount > 0)
  return { grouped: rows.length > 1, company, round, mixedTrip: round > 0 && round < rows.length, stops }
}
const hasPlanTags = (rows) => {
  const p = planOf(rows)
  return p.company > 0 || p.round > 0 || p.stops.length > 0
}
function PlanTags({ rows }) {
  if (!hasPlanTags(rows)) return null
  const { grouped, company, round, mixedTrip, stops } = planOf(rows)
  const chip = `${TAG} bg-gray-100 text-gray-600`
  return <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
    {grouped
      ? company > 0 && <span className={`${TAG} bg-indigo-50 text-indigo-700`}>회사 제공 {company}대</span>
      : company > 0 && <ProvisionChip type="COMPANY_PROVIDED" />}
    {round > 0 && <span className={chip}>{grouped && mixedTrip ? `왕복 ${round}대` : '왕복'}</span>}
    {stops.length > 0 && <span className={chip}>{grouped ? `경유 있음 ${stops.length}대` : `경유 ${stops[0].stopCount}곳`}</span>}
  </span>
}

/** 경로 글자: 동 · 읍 · 면까지 (넘치면 말줄임) + 전체 주소는 title · 낭독기 (예전 목록 Addr 과 같음) */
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

// waitRows: 묶음 대표 줄이면 묶음 줄 전부 (오래 기다림 안내 · 경과 시간은 그중 가장 오래 기다린 줄)
function StatusCell({ r, now, pop, driver, waitRows }) {
  const sub = subLine(r, now, waitRows)
  const tone = { bad: 'font-semibold text-red-700', wait: 'font-semibold text-amber-800', delivered: `font-semibold ${DELIVERED_TEXT}`, gray: 'font-medium text-gray-600' }
  return (
    <div className="min-w-0">
      <StatusChip status={r.status} pending={r.status === 'ASSIGNED' && !!r.assignmentPending} awaitPay={r.status === 'REQUESTED' && r.paymentMethod === 'PREPAID' && r.paymentStatus === 'WAITING'} pop={pop} />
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

