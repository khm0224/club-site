import { useId } from 'react'
import { Link } from 'react-router-dom'
import RouteAddress from './RouteAddress'
import { CargoTag, FOCUS, UrgentTag, VehicleIcon } from '../common/ui'
import { dayLabel, driveMinutes, driveTime, elapsedText, isColdVehicle, num, perKm, toMs, vehicleLabel, won } from '../../utils/format'

/*
 * 기사 공고 카드 한 장 — 화물 콜 앱(전국24시콜 · 화물맨 류)에서 기사님이 늘 보던 순서 · 표기로
 *   1) [상] 상차지 · [하] 하차지 — 앱처럼 "상(파랑) / 하(빨강)" 네모 표시, 시 · 구 · 동까지
 *      오른쪽에 운송비(크게) + km당
 *   2) 조건 한 줄: 당상/내상 · 당착/내착 코드 + 상차 시각 · 거리 · 운행 시간
 *   3) 차량 · 화물 한 줄: 차종 톤수 · 화물 종류 · 무게
 *   4) 단건(묶음이면 "3대 모집 · 남은 1대" 작은 글자) · 업체 · 등록 시간
 *   5) 내 차 판단 한 줄 + [지원하기] [상세 보기]
 * 화면 크기와 상관없이 카드 하나로 완결 → 나중에 모바일 웹 · 앱에서도 그대로 씀 (데이터 · 콜백만 넘기면 됨)
 * props: r(공개 목록 한 줄) · fit({ state: ok|off|vehicle|verify|unknown, car?, carError? } | null) · state · now(ms) · busy · disabled · onApply(r, fit)
 *   unknown = 내 정보를 못 불러옴(판단 없이 서버에 맡김) · carError = 차량 목록을 못 불러옴
 *   state (P3-3): 'applied' = 내가 지원해 검토 중 → 내 차 줄 자리에 "지원함 · 검토 중" + 버튼 자리에 [내 지원 보기]
 *                 'gone' = 지원했더니 이미 마감(404) → 위쪽은 흐리게(회색 바탕 · 색 빼기), "이미 마감된 요청이에요" + 누를 수 없는 [마감]
 *   지원해도 바로 배차되지 않음 (화주가 검토 → 선정)
 * 이름: 카드(article)는 상차지 · 하차지로, 버튼은 "경로 + 버튼 글자"로 읽힘 (카드가 여러 장이라 같은 이름이 겹치지 않게)
 * 도착(당착/내착 · 시각)은 서버 값이 아니라 상차 시각 + 거리로 계산한 대략값
 */
export default function OrderCard({ r, fit, state = null, now, busy = false, disabled = false, onApply }) {
  const unit = perKm(r.estimatedFare, r.distanceKm)
  const posted = toMs(r.requestedAt)
  const ago = posted ? elapsedText(Math.max(0, now - posted)) : null
  const detail = `/driver/open/${r.shipmentId}`
  const blocked = fit?.state === 'vehicle'
  const code = dayCodes(r.pickupAt, r.distanceKm)
  const t = toMs(r.pickupAt)
  const left = t == null ? null : t - now
  const soon = left != null && left > 0 && left < 3 * 3600000
  const uid = useId()
  const group = groupText(r)
  const route = `${placeText(r.pickupAddress)} → ${placeText(r.deliveryAddress)}`
  const applyText = busy ? '지원 중…' : fit?.state === 'off' ? '운행 켜고 지원' : '지원하기'

  return (
    <article aria-labelledby={`${uid}-from ${uid}-to`} className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white transition-shadow hover:shadow-[0_6px_20px_-10px_rgba(15,23,42,0.25)] motion-reduce:transition-none">
      {/* 마감된 줄: 흐리게 = 회색 바탕 + 색 빼기 (투명도를 낮추면 글자 대비가 기준 아래로 떨어짐) */}
      <div className={`px-4 pb-3 pt-3.5 ${state === 'gone' ? 'bg-slate-50 grayscale' : ''}`}>
        {/* 1) 상 · 하 + 운송비 */}
        <div className="flex items-start justify-between gap-3">
          <ol className="min-w-0 space-y-1" aria-label="상차지 → 하차지">
            <Place id={`${uid}-from`} mark="상" tone="bg-blue-600" full={r.pickupAddress} label="상차지" stopCount={r.stopCount} urgent={r.urgent} />
            <Place id={`${uid}-to`} mark="하" tone="bg-rose-600" full={r.deliveryAddress} label="하차지" />
          </ol>
          <div className="shrink-0 text-right">
            <p className="text-[22px] font-extrabold leading-none tracking-tight tabular-nums text-slate-900">{won(r.estimatedFare)}</p>
            <p className="mt-1.5 text-[13px] tabular-nums text-slate-500">{unit ? <>km당 <b className="font-bold text-slate-700">{num(unit)}원</b></> : '짧은 거리'}</p>
          </div>
        </div>

        {/* 2) 일정 코드 · 상차 시각 · 거리 */}
        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-[15px]">
          {code && (
            <span className="inline-flex h-7 items-center overflow-hidden rounded-md text-[14px] font-bold ring-1 ring-inset ring-slate-300" title="당상 = 오늘 상차 · 내상 = 내일 상차 / 당착 = 그날 도착 · 내착 = 다음 날 도착 (도착은 거리로 계산한 대략)">
              <span className={`flex h-full items-center px-2 ${code.up === '당상' ? 'bg-rose-50 text-rose-700' : code.up === '내상' ? 'bg-indigo-50 text-indigo-800' : 'bg-slate-50 text-slate-700'}`}>{code.up}</span>
              <span className="flex h-full items-center border-l border-slate-300 px-2 text-slate-700">{code.down === '도착 -' ? code.down : `${code.down} 예상`}</span>
            </span>
          )}
          <span className={`font-bold tabular-nums ${soon ? 'text-rose-700' : left != null && left <= 0 ? 'text-slate-500 line-through' : 'text-slate-900'}`} title={left == null ? undefined : left <= 0 ? '상차 시각이 지났어요' : `${leftText(left)} 뒤 상차`}>
            {pickupText(r.pickupAt)} 상차
          </span>
          <span className="text-slate-300" aria-hidden="true">|</span>
          <span className="tabular-nums text-slate-700"><b className="font-bold text-slate-900">{num(r.distanceKm, 'km')}</b>{driveTime(r.distanceKm) && ` · ${driveTime(r.distanceKm)}`}</span>
        </div>

        {/* 3) 차량 · 화물 */}
        <div className="mt-2 flex min-w-0 items-center gap-2 text-[15px] text-slate-700">
          <span className="inline-flex shrink-0 items-center gap-1.5 font-bold text-slate-900">
            <VehicleIcon type={r.requiredVehicleType} className={`h-[18px] w-[18px] ${isColdVehicle(r.requiredVehicleType) ? 'text-sky-600' : 'text-slate-500'}`} />
            {vehicleLabel(r.requiredVehicleType)} {num(r.requiredTonnage, '톤')}
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="min-w-0 truncate"><CargoTag type={r.cargoType} temperature={r.cargoTemperature} fragile={r.fragile} size="sm" /></span>
          {r.cargoWeightKg ? <span className="shrink-0 tabular-nums text-slate-500">{num(r.cargoWeightKg, 'kg')}</span> : null}
        </div>

        {/* 4) 단건 · 업체 · 등록 */}
        <div className="mt-2 flex min-w-0 items-center gap-2 text-[13px] text-slate-500">
          {group
            ? <span className="shrink-0 tabular-nums text-slate-600">{group}</span>
            : <span className="inline-flex h-5 shrink-0 items-center rounded bg-slate-100 px-1.5 font-semibold text-slate-600">단건</span>}
          <Link to={detail} className={`truncate rounded font-semibold text-indigo-700 hover:underline ${FOCUS}`}>{r.companyName ?? '화주'}</Link>
          {ago && <span className="ml-auto shrink-0">{ago}{ago === '방금' ? '' : ' 전'} 등록</span>}
        </div>
      </div>

      {/* 5) 내 차 판단 + 버튼 */}
      <div className="mt-auto border-t border-slate-100 bg-slate-50/60 px-3 pb-3 pt-2">
        {state === 'gone' ? (
          <p data-gone={r.shipmentId} tabIndex={-1} className="flex h-6 min-w-0 items-center gap-1.5 rounded text-[14px] font-semibold text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">
            <Mark bad />이미 마감된 요청이에요
          </p>
        ) : state === 'applied' ? (
          <p className="flex h-6 min-w-0 items-center gap-1.5 text-[14px] font-semibold text-slate-800">
            <span className="text-emerald-700"><Mark /></span>지원함 · 검토 중
          </p>
        ) : <MyCar fit={fit} />}
        <div className="mt-2 grid grid-cols-2 gap-2">
          {state === 'gone' ? (
            <span aria-disabled="true" className={`${BTN} cursor-not-allowed bg-slate-200 text-slate-600`}>마감</span>
          ) : state === 'applied' ? (
            <Link to="/driver/applications?status=PENDING" data-applied={r.shipmentId} aria-label={`${route} 내 지원 보기`} className={`${BTN} bg-white text-indigo-700 ring-1 ring-inset ring-indigo-300 hover:bg-indigo-50 ${FOCUS}`}>내 지원 보기</Link>
          ) : fit?.state === 'verify' ? (
            <Link to="/driver/verify" aria-label={`${route} 인증 후 지원`} className={`${BTN} bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-100 ${FOCUS}`}>인증 후 지원</Link>
          ) : blocked ? (
            <span aria-disabled="true" className={`${BTN} cursor-not-allowed bg-slate-200 text-slate-600`}>지원 불가</span>
          ) : (
            <button
              type="button"
              onClick={() => onApply?.(r, fit)}
              disabled={busy || disabled}
              aria-label={`${route} ${applyText}`}
              className={`${BTN} transition-colors disabled:opacity-60 motion-reduce:transition-none ${FOCUS} ${fit?.state === 'off' ? 'bg-white text-indigo-700 ring-1 ring-inset ring-indigo-600 hover:bg-indigo-50' : 'bg-indigo-700 text-white hover:bg-indigo-800 active:bg-indigo-900'}`}
            >
              {applyText}
            </button>
          )}
          <Link to={detail} aria-label={`${route} 상세 보기`} className={`${BTN} bg-white text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-100 ${FOCUS}`}>상세 보기</Link>
        </div>
      </div>
    </article>
  )
}

const BTN = 'inline-flex h-11 items-center justify-center whitespace-nowrap rounded-lg px-3 text-[16px] font-bold'

/** 주소를 시 · 구 · 동까지: "경기도 이천시 마장면 1" → "경기 이천시 마장면" */
const placeText = (a) => (a ?? '-').split(' ').filter((w) => !/^\d/.test(w)).slice(0, 3).join(' ').replace(/^(\S+)도 /, '$1 ')
const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
const leftText = (ms) => {
  const m = Math.max(1, Math.round(ms / 60000))
  return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`
}
/** "오늘 10:32" · "내일 10:32" · "11.08 (일) 13:00" */
const pickupText = (at) => {
  const t = toMs(at)
  if (t == null) return '-'
  return `${dayLabel(at).text} ${hhmm(new Date(t))}`
}
/** 앱 표기 코드: 상차 = 당상(오늘) · 내상(내일) · 날짜 / 도착 = 당착(상차 날 도착) · 내착(다음 날) */
const dayCodes = (at, km) => {
  const t = toMs(at)
  if (t == null) return null
  const d = dayLabel(at)
  const up = d.today ? '당상' : d.near ? '내상' : d.text.split(' ')[0]
  const min = driveMinutes(km)
  if (min == null) return { up, down: '도착 -' }
  const sameDay = new Date(t).toDateString() === new Date(t + min * 60000).toDateString()
  return { up, down: sameDay ? '당착' : '내착' }
}

function Place({ id, mark, tone, full, label, stopCount, urgent = false }) {
  return (
    <li className="flex min-w-0 items-center gap-2" title={full}>
      <span className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded text-[13px] font-bold text-white ${tone}`} aria-hidden="true">{mark}</span>
      <span id={id} className="flex min-w-0 flex-1"><span className="sr-only">{label} </span><RouteAddress address={full} stopCount={stopCount} tag={urgent && <UrgentTag />} /></span>
    </li>
  )
}

/** 내 차 한 줄: ✓ 맞는 내 차 / ! 맞는 차량 없음(차량 등록) / 인증 필요 / 못 불러옴 */
function MyCar({ fit }) {
  const line = 'flex h-6 min-w-0 items-center gap-1.5 text-[14px]'
  if (!fit) return <p className={`${line} text-slate-500`}>내 차 확인 중…</p>
  if (fit.state === 'unknown') return <p className={`${line} text-slate-500`}>-</p>
  if (fit.state === 'verify') return <p className={`${line} text-slate-600`}>{fit.reverify ? '본인인증을 다시 하면 지원할 수 있어요' : '기사 인증을 마치면 내 차로 갈 수 있는지 보여요'}</p>
  if (fit.state === 'vehicle') {
    return (
      <p className={`${line} font-bold text-rose-700`}>
        <Mark bad />맞는 차량 없음
        <Link to="/driver/vehicles/new" className={`ml-auto shrink-0 rounded font-semibold text-slate-600 underline underline-offset-4 hover:text-slate-900 ${FOCUS}`}>차량 등록</Link>
      </p>
    )
  }
  if (!fit.car) return <p className={`${line} text-slate-500`}>{fit.carError ? '내 차 정보를 못 불러왔어요' : '-'}</p>
  return (
    <p className={`${line} font-semibold text-emerald-800`} title={`${fit.car.vehicleTypeLabel} ${num(fit.car.tonnage, '톤')}`}>
      <Mark /><span className="truncate">내 차 <b className="font-bold tabular-nums">{fit.car.plateNumber}</b> 가능</span>
      {fit.state === 'off' && <span className="ml-auto shrink-0 font-medium text-slate-500">운행 꺼짐</span>}
    </p>
  )
}

function Mark({ bad = false }) {
  return bad ? (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className="shrink-0"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16.5h.01" /></svg>
  ) : (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0"><path d="M5 12l4 4 10-10" /></svg>
  )
}

/** 묶음(group_id) 공고 메타 "3대 모집 · 남은 1대" — OrderTable 의 groupText 와 같은 한 줄. 단독 · 1대면 null */
const groupText = (r) => (r.groupTotal > 1 ? `${r.groupTotal}대 모집 · 남은 ${r.groupRemaining ?? 0}대` : null)
