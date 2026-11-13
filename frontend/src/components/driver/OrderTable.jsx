import { Link } from 'react-router-dom'
import RouteAddress from './RouteAddress'
import { CargoTag, FOCUS, UrgentTag, VehicleIcon } from '../common/ui'
import { cargoTypeLabel, dayLabel, driveTime, elapsedText, isColdVehicle, num, perKm, toMs, vehicleLabel, won } from '../../utils/format'

/*
 * 기사 공고 목록(표) 보기 — 카드 보기(OrderCard)와 같은 데이터 · 같은 판단을 한 줄에
 * PC(1280px 이상): 칸 7개 표 / 그 아래: 칸이 세로로 쌓임
 * props: rows · fitOf(r) · stateOf(r) · now · busyId · disabled · onApply(r, fit)
 *   stateOf(r) (P3-3): 'applied' = 지원해서 검토 중 → [내 지원] + "지원함 · 검토 중" / 'gone' = 이미 마감(404) → 줄을 흐리게 + [마감] + "이미 마감된 요청이에요"
 * 버튼 이름은 "경로 + 버튼 글자" (줄마다 같은 "지원하기"가 겹쳐 읽히지 않게, 보이는 글자는 그대로)
 */
export default function OrderTable({ rows, fitOf, stateOf = () => null, now, busyId = null, disabled = false, onApply }) {
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className={`hidden ${COLS} border-b border-slate-200 bg-slate-50 px-6 py-3 text-[14px] font-semibold text-slate-600 xl:grid`}>
        <span>출발 → 도착</span><span>공고 제목 / 업체명</span><span>화물 · 차량</span><span className="text-center">운송비</span><span className="text-center">상차 일시</span><span>모집 현황</span><span />
      </div>
      <ul className="divide-y divide-slate-100">
        {rows.map((r) => {
          const unit = perKm(r.estimatedFare, r.distanceKm)
          const busy = busyId === r.shipmentId
          const drive = driveTime(r.distanceKm)
          const posted = toMs(r.requestedAt)
          const ago = posted ? elapsedText(Math.max(0, now - posted)) : null
          const fit = fitOf(r)
          const route = `${shortPlace(r.pickupAddress)} → ${shortPlace(r.deliveryAddress)}`
          const applyText = busy ? '지원 중…' : fit?.state === 'off' ? '켜고 지원' : '지원하기'
          const state = stateOf(r)
          // 마감된 줄: 회색 바탕 + 정보 칸은 색 빼기 (투명도는 글자 대비를 떨어뜨려서 안 씀)
          const dim = state === 'gone' ? 'grayscale' : ''
          return (
            <li key={r.shipmentId} className={`px-5 py-4 transition-colors motion-reduce:transition-none xl:px-6 ${COLS} xl:items-center ${state === 'gone' ? 'bg-slate-50' : 'hover:bg-slate-50/70'}`}>
              {/* 출발 → 도착 (시 · 구) + 거리 · 운행 시간 */}
              <div className={`min-w-0 ${dim}`}>
                <Places from={r.pickupAddress} to={r.deliveryAddress} stopCount={r.stopCount} urgent={r.urgent} />
                {r.distanceKm != null && <p className="mt-1.5 pl-6 text-[13px] tabular-nums text-slate-500">{num(r.distanceKm, 'km')}{drive ? ` · ${drive}` : ''}</p>}
              </div>

              {/* 공고 제목 / 단건 · 등록 / 업체명 */}
              <div className={`mt-3 min-w-0 xl:mt-0 ${dim}`}>
                <Link to={`/driver/open/${r.shipmentId}`} className={`block truncate rounded text-[16px] font-bold tracking-[-0.01em] text-slate-900 hover:text-indigo-700 ${FOCUS}`}>{titleOf(r)}</Link>
                <p className="mt-1 flex items-center gap-2">
                  {groupText(r)
                    ? <span className="text-[13px] tabular-nums text-slate-600">{groupText(r)}</span>
                    : <span className="inline-flex h-6 items-center rounded-md bg-slate-100 px-2 text-[13px] font-semibold text-slate-600">단건</span>}
                  {ago && <span className="text-[13px] text-slate-500">{ago}{ago === '방금' ? '' : ' 전'} 등록</span>}
                </p>
                <p className="mt-1 truncate text-[15px] font-semibold text-indigo-700">{r.companyName ?? '화주'}</p>
              </div>

              {/* 화물 · 차량 */}
              <div className={`mt-3 min-w-0 space-y-1.5 text-[13px] xl:mt-0 ${dim}`}>
                <p className="flex min-w-0 items-center"><CargoTag type={r.cargoType} temperature={r.cargoTemperature} fragile={r.fragile} size="sm" /></p>
                <p className="flex min-w-0 items-center gap-2 text-slate-700">
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md ${isColdVehicle(r.requiredVehicleType) ? 'bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-700'}`} aria-hidden="true">
                    <VehicleIcon type={r.requiredVehicleType} className="h-4 w-4" />
                  </span>
                  <span className="truncate"><b className="font-semibold text-slate-900">{vehicleLabel(r.requiredVehicleType)} {num(r.requiredTonnage, '톤')}</b>{r.cargoWeightKg ? ` · ${num(r.cargoWeightKg, 'kg')}` : ''}</span>
                </p>
              </div>

              {/* 운송비 + km당 */}
              <div className={`mt-3 xl:mt-0 xl:text-center ${dim}`}>
                <p className="text-[18px] font-extrabold leading-tight tracking-tight tabular-nums text-slate-900">{won(r.estimatedFare)}</p>
                <p className="mt-0.5 text-[13px] tabular-nums text-slate-500">{unit ? <>km당 <b className="font-semibold text-slate-700">{num(unit)}원</b></> : '1대 · 편도'}</p>
              </div>

              {/* 상차 일시 */}
              <When at={r.pickupAt} className={`mt-3 xl:mt-0 ${dim}`} />

              {/* 모집 현황: 묶음이면 전체 대수 / 확정 = 전체 - 남은, 단독이면 0 / 1 (예전과 같음) */}
              <Recruit need={r.groupTotal ?? 1} filled={r.groupTotal != null ? r.groupTotal - (r.groupRemaining ?? 0) : 0} className={`mt-3 xl:mt-0 ${dim}`} />

              {/* 지원 + 상세, 밑에 내 차 판단 */}
              <div className="mt-4 xl:mt-0">
                <div className="grid grid-cols-2 gap-2">
                  {state === 'gone' ? (
                    <span aria-disabled="true" className={`${BTN} cursor-not-allowed bg-slate-200 text-slate-600`}>마감</span>
                  ) : state === 'applied' ? (
                    <Link to="/driver/applications?status=PENDING" data-applied={r.shipmentId} aria-label={`${route} 내 지원 보기`} className={`${BTN} bg-white text-indigo-700 ring-1 ring-inset ring-indigo-300 hover:bg-indigo-50 ${FOCUS}`}>내 지원</Link>
                  ) : fit?.state === 'verify' ? (
                    <Link to="/driver/verify" title="기사 인증하러 가기" aria-label={`${route} 인증 후 지원`} className={`${BTN} bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-200 ${FOCUS}`}>인증 후 지원</Link>
                  ) : fit?.state === 'vehicle' ? (
                    <span aria-disabled="true" className={`${BTN} cursor-not-allowed bg-slate-200 text-slate-600`}>지원 불가</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onApply?.(r, fit)}
                      disabled={busy || disabled}
                      title={fit?.state === 'off' ? '운행을 켜고 바로 지원해요' : undefined}
                      aria-label={`${route} ${applyText}`}
                      className={`${BTN} transition-colors disabled:opacity-60 motion-reduce:transition-none ${FOCUS} ${fit?.state === 'off' ? 'bg-white text-indigo-700 ring-1 ring-inset ring-indigo-600 hover:bg-indigo-50' : 'bg-indigo-700 text-white hover:bg-indigo-800 active:bg-indigo-900'}`}
                    >
                      {applyText}
                    </button>
                  )}
                  <Link to={`/driver/open/${r.shipmentId}`} aria-label={`${route} 상세 보기`} className={`${BTN} bg-white text-indigo-700 ring-1 ring-inset ring-indigo-300 hover:bg-indigo-50 ${FOCUS}`}>상세 보기</Link>
                </div>
                {state === 'gone' ? (
                  <p data-gone={r.shipmentId} tabIndex={-1} className="mt-1.5 rounded text-center text-[13px] font-semibold text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">이미 마감된 요청이에요</p>
                ) : state === 'applied' ? (
                  <p className="mt-1.5 flex items-center justify-center gap-1 text-[13px] font-semibold text-slate-800">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-emerald-700"><path d="M5 12l4 4 10-10" /></svg>
                    지원함 · 검토 중
                  </p>
                ) : <FitLine fit={fit} />}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * 묶음(group_id) 공고 메타: "3대 모집 · 남은 1대" (P3-1, 서버 groupTotal · groupRemaining).
 * 단독(null) · 1대 묶음이면 null → 기존 "단건" 표시. 카드(OrderCard)에도 같은 한 줄이 있음 (컴포넌트 파일이라 공유 export 불가)
 */
const groupText = (r) => (r.groupTotal > 1 ? `${r.groupTotal}대 모집 · 남은 ${r.groupRemaining ?? 0}대` : null)

/** 공고 제목: 서버에 제목 칸이 없어서 화물 종류로 만듦 (예: "냉장 식품 운송 기사 모집") */
const titleOf = (r) => r.title ?? `${r.cargoType ? cargoTypeLabel(r.cargoType) : '화물'} 운송 기사 모집`

const BTN = 'inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg px-2 text-[13px] font-bold'

// 오른쪽 정보·버튼 칸을 좁혀 주소와 공고 제목에 공간을 배분합니다. 머리줄과 행은 같은 격자를 사용합니다.
const COLS = 'xl:grid xl:grid-cols-[minmax(220px,1.4fr)_minmax(180px,1.25fr)_minmax(150px,0.85fr)_108px_76px_120px_176px] xl:gap-4'

/** 출발 → 도착: "경기 이천" 처럼 시 · 구만 두 줄 (전체 주소는 마우스를 올리면). 점 = 출발(채움) · 도착(빈 원) */
const shortPlace = (a) => (a ?? '-').split(' ').slice(0, 2).map((w, i) => (i === 1 && w.length > 2 ? w.replace(/[시구군]$/, '') : w)).join(' ')

function PlaceRow({ full, label, hollow = false, stopCount, urgent = false }) {
  return (
    <li className="flex min-w-0 items-center gap-3" title={full}>
      <span className={`h-3 w-3 shrink-0 rounded-full ${hollow ? 'border-[2.5px] border-indigo-600 bg-white' : 'bg-indigo-600'}`} aria-hidden="true" />
      <span className="sr-only">{label} </span><RouteAddress address={full} stopCount={stopCount} tag={urgent && <UrgentTag />} />
    </li>
  )
}

function Places({ from, to, stopCount, urgent = false }) {
  return (
    <ol className="space-y-1.5" aria-label="출발 → 도착">
      <PlaceRow full={from} label="출발" stopCount={stopCount} urgent={urgent} />
      <PlaceRow full={to} label="도착" hollow />
    </ol>
  )
}

/** 상차 일시: 오늘(빨강) · 내일(남색)은 칩 + 시각, 그 밖은 날짜(MM.DD) + 시각 */
function When({ at, className = '' }) {
  const day = dayLabel(at)
  const t = toMs(at)
  const d = t == null ? null : new Date(t)
  const md = d ? `${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}` : '-'
  const time = d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '-'
  const chip = day.today || day.near
  return (
    <div className={`flex flex-col xl:items-center ${className}`}>
      {chip
        ? <span className={`inline-flex h-6 w-fit items-center rounded-md px-2 text-[13px] font-bold ${day.today ? 'bg-rose-50 text-rose-700' : 'bg-indigo-50 text-indigo-800'}`}>{day.text}</span>
        : <span className="text-[14px] font-semibold leading-6 tabular-nums text-slate-600">{md}</span>}
      <p className="mt-0.5 text-[17px] font-bold tabular-nums text-slate-900">{time}</p>
    </div>
  )
}

/** 모집 현황: "확정 / 필요 대수" + 막대 + 남은 대수 */
function Recruit({ need, filled, className = '' }) {
  const pct = need ? Math.round((filled / need) * 100) : 0
  return (
    <div className={className}>
      <p className="text-[14px] font-bold tabular-nums text-slate-900">{filled} / {need}대 확정</p>
      <span className="mt-1.5 block h-2 w-full max-w-[140px] overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
        <span className="block h-full rounded-full bg-indigo-600" style={{ width: `${pct}%` }} />
      </span>
      <p className="mt-1 text-[13px] tabular-nums text-slate-500">{need - filled}대 남음</p>
    </div>
  )
}

/** 버튼 밑 한 줄: ✓ 내 차 번호 / ! 맞는 차량 없음(차량 등록 링크) / 차량 목록을 못 불러옴 */
function FitLine({ fit }) {
  if (!fit || fit.state === 'verify' || fit.state === 'unknown') return null
  const line = 'mt-1.5 flex items-center justify-center gap-1 text-[13px]'
  if (fit.state === 'vehicle') {
    return (
      <Link to="/driver/vehicles/new" title="이 공고에 맞는 차량 등록하러 가기" className={`${line} rounded font-bold text-rose-700 hover:text-rose-800 ${FOCUS}`}>
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16.5h.01" /></svg>
        <span className="underline decoration-rose-300 underline-offset-4">맞는 차량 없음</span>
      </Link>
    )
  }
  if (!fit.car) return fit.carError ? <p className={`${line} text-slate-500`}>내 차 정보를 못 불러왔어요</p> : null
  return (
    <p className={`${line} font-semibold text-emerald-700`} title={`${fit.car.vehicleTypeLabel} ${num(fit.car.tonnage, '톤')}`}>
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l4 4 10-10" /></svg>
      내 차 <b className="font-semibold tabular-nums">{fit.car.plateNumber}</b>
    </p>
  )
}
