import { Link } from 'react-router-dom'
import { FOCUS, FOCUS_IN, Plate } from '../../../components/common/ui'
import { driveTime, num, paymentLabel, perKm, won } from '../../../utils/format'
import { cargoKeys, cargoText, dayTime, fromOf, isSoon, toOf, vehicleText } from './requestText'

/*
 * PC(1280px 이상) 오른쪽 미리보기 420px — 목록 응답 값만 씀 (상세 API 를 더 부르지 않음)
 * 자세한 것(요청 사항 · 경유지 등)은 [상세 전체 보기]
 * 아래 칸: 내 차 판단 한 줄 + 56px 주 버튼 하나. 지원은 페이지의 onApply(확인 판 → applyRequest) 그대로
 *   applied → [내 지원 보기] (철회는 내 지원 화면에서) · gone → [마감] · verify → [인증 후 지원] · vehicle → 누를 수 없는 [지원하기]
 * 지원 · 마감 뒤 포커스: data-applied · data-gone 이 붙은 칸 (페이지 focusAfter 가 찾음)
 */
export default function RequestPreview({ r, fit, state, now, busy = false, disabled = false, onApply }) {
  const unit = perKm(r.estimatedFare, r.distanceKm)
  const soon = isSoon(r, now)
  const keys = cargoKeys(r)
  const drive = driveTime(r.distanceKm)
  const titleId = `pv-title-${r.shipmentId}`

  return (
    // 높이: 처음 화면(제목 · 거르기 줄 아래 약 168px)에서도 아래 [지원하기] 칸이 화면 안에 들도록 100vh − 12rem.
    // 내용이 넘치면 위 칸만 안에서 스크롤 (키보드로도 스크롤되게 tabIndex 0)
    <aside aria-labelledby={titleId} className="flex max-h-[calc(100vh-12rem)] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white xl:sticky xl:top-8">
      <div tabIndex={0} aria-labelledby={titleId} className={`min-h-0 flex-1 overflow-y-auto px-6 py-5 ${FOCUS_IN}`}>
        <p className="text-[14px] leading-5 tabular-nums text-slate-600">요청번호 {r.shipmentId} · {r.companyName ?? '화주'}</p>
        <h2 id={titleId} className="mt-1 text-[22px] font-bold leading-[30px] text-slate-900">
          {fromOf(r)}<span aria-hidden="true" className="mx-1 font-normal text-slate-600">→</span><span className="sr-only"> 에서 </span>{toOf(r)}
        </h2>

        <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50 p-4">
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-[16px] font-bold text-indigo-800">운송비</span>
            <b className="text-[28px] font-bold leading-[34px] tabular-nums text-indigo-700">{won(r.estimatedFare)}</b>
          </p>
          <p className="mt-1 text-right text-[14px] font-semibold leading-5 tabular-nums text-slate-700">
            {[unit && `km당 ${num(unit)}원`, r.distanceKm != null && num(r.distanceKm, 'km'), drive].filter(Boolean).join(' · ')}
          </p>
        </div>

        <dl className="mt-4 border-t border-slate-200">
          <div className="grid grid-cols-[44px_minmax(0,1fr)] gap-2 border-b border-slate-200 py-3">
            <dt className="text-[16px] font-bold leading-6 text-sky-700">상차</dt>
            <dd>
              <p className="font-bold tabular-nums text-slate-900">{dayTime(r.pickupAt) ?? '-'}{soon && <span className="text-amber-700"> · 상차 임박</span>}</p>
              <p className="text-slate-700">{r.pickupAddress ?? '-'}</p>
            </dd>
          </div>
          <div className="grid grid-cols-[44px_minmax(0,1fr)] gap-2 border-b border-slate-200 py-3">
            <dt className="text-[16px] font-bold leading-6 text-rose-700">하차</dt>
            <dd>
              <p className="font-bold tabular-nums text-slate-900">{r.deliveryDueAt ? `${dayTime(r.deliveryDueAt)}까지` : '기한 없음'}</p>
              <p className="text-slate-700">{r.deliveryAddress ?? '-'}</p>
            </dd>
          </div>
        </dl>

        <dl className="mt-1">
          <Info label="차량">{vehicleText(r)}{r.requiresLift && ' · 리프트 필요'}</Info>
          <Info label="화물">{cargoText(r)}{keys.length > 0 && <> · <b className="font-bold">{keys.join(' · ')}</b></>}</Info>
          <Info label="결제">{r.paymentMethod ? paymentLabel(r.paymentMethod) : '-'}</Info>
        </dl>

        <p className="mt-2 flex items-center gap-2 text-[14px] leading-5 text-slate-600">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="shrink-0"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
          연락처는 배차를 수락한 뒤에 보여요
        </p>
      </div>

      <div className="flex-none border-t border-slate-200 px-6 pb-5 pt-4">
        <Footer r={r} fit={fit} state={state} busy={busy} disabled={disabled} onApply={onApply} />
        <div className={`mt-1 grid gap-2 ${fit?.state === 'vehicle' && !state ? 'grid-cols-2' : ''}`}>
          {fit?.state === 'vehicle' && !state && <Link to="/driver/vehicles/new" className={`${MORE} ${FOCUS}`}>차량 등록 ›</Link>}
          <Link to={`/driver/open/${r.shipmentId}`} className={`${MORE} ${FOCUS}`}>상세 전체 보기 ›</Link>
        </div>
      </div>
    </aside>
  )
}

const MORE = 'flex h-12 items-center justify-center rounded-lg font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-900'
const CTA = 'mt-3 grid h-14 w-full place-items-center rounded-lg text-[18px] font-bold'
const CTA_MAIN = `${CTA} bg-indigo-700 text-white transition-colors hover:bg-indigo-800 active:bg-indigo-900 disabled:opacity-60 motion-reduce:transition-none ${FOCUS}`
// 운행이 꺼져 있을 때 [운행 켜고 지원하기]: 운행 스위치와 같은 초록 계열
const CTA_DRIVE = `${CTA} bg-emerald-700 text-white transition-colors hover:bg-emerald-800 active:bg-emerald-900 disabled:opacity-60 motion-reduce:transition-none ${FOCUS}`
const CTA_LINE = `${CTA} border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 ${FOCUS}`
const CTA_OFF = `${CTA} cursor-not-allowed bg-slate-200 text-slate-600`
const LINE = 'flex items-start gap-2 text-[16px] leading-6'

function Info({ label, children }) {
  return (
    <div className="grid grid-cols-[56px_minmax(0,1fr)] gap-2 py-2">
      <dt className="text-[14px] leading-6 text-slate-600">{label}</dt>
      <dd className="text-slate-900">{children}</dd>
    </div>
  )
}

// center: 키 큰 번호판과 한 줄에 둘 때 (위 여백 없이 가운데 맞춤)
function Check({ center = false }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`${center ? '' : 'mt-0.5 '}shrink-0`}><path d="M5 12l4 4 10-10" /></svg>
}

function Footer({ r, fit, state, busy, disabled, onApply }) {
  if (state === 'gone') {
    return (
      <>
        <p data-gone={r.shipmentId} tabIndex={-1} className={`${LINE} rounded font-semibold text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-indigo-600`}>이미 마감된 요청이에요</p>
        <span aria-disabled="true" className={CTA_OFF}>마감</span>
      </>
    )
  }
  if (state === 'applied') {
    return (
      <>
        <p className={`${LINE} font-bold text-emerald-700`}><Check />지원함 · 화주가 검토 중이에요</p>
        <Link to="/driver/applications?status=PENDING" data-applied={r.shipmentId} className={CTA_LINE}>내 지원 보기</Link>
      </>
    )
  }
  if (fit?.state === 'verify') {
    return (
      <>
        <p className={`${LINE} text-slate-800`}>{fit.reverify ? '본인인증을 다시 하면 지원할 수 있어요' : '기사 인증을 마치면 지원할 수 있어요'}</p>
        <Link to="/driver/verify" className={CTA_LINE}>인증 후 지원</Link>
      </>
    )
  }
  if (fit?.state === 'vehicle') {
    return (
      <>
        <p className={`${LINE} text-slate-800`}>{vehicleText(r)} 이상이 필요해요. 등록된 내 차로는 지원할 수 없어요</p>
        <button type="button" disabled className={CTA_OFF}>지원하기</button>
      </>
    )
  }
  const off = fit?.state === 'off'
  const line = !fit
    ? <p className={`${LINE} text-slate-600`}>내 차 확인 중…</p>
    : fit.state === 'unknown'
      ? <p className={`${LINE} text-slate-800`}>내 정보를 못 불러왔어요. 지원하면 서버가 확인해요</p>
      : fit.car
        ? (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[16px] font-bold leading-6 text-emerald-700">
            <Check center /><span>내 차</span><Plate number={fit.car.plateNumber} /><span>으로 지원할 수 있어요</span>
          </p>
        )
        : fit.carError
          ? <p className={`${LINE} text-slate-800`}>내 차 정보를 못 불러왔어요. 지원하면 서버가 확인해요</p>
          : <p className={`${LINE} text-slate-600`}>내 차 확인 중…</p>
  return (
    <>
      {line}
      {off && (
        <p className={`${LINE} mt-2 text-amber-800`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="mt-0.5 shrink-0"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.01" /></svg>
          운행이 꺼져 있어요. 지원하면 운행도 같이 켜져요
        </p>
      )}
      <button type="button" onClick={() => onApply?.(r, fit)} disabled={busy || disabled} className={off ? CTA_DRIVE : CTA_MAIN}>
        {busy ? '지원 중…' : off ? '운행 켜고 지원하기' : '지원하기'}
      </button>
    </>
  )
}
