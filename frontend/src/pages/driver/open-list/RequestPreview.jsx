import { Link } from 'react-router-dom'
import { FOCUS, FOCUS_IN, Plate } from '../../../components/common/ui'
import { Icon } from '../../../components/common/consoleIcons'
import { driveTime, num, perKm, vehicleLabel, won } from '../../../utils/format'
import { Tag } from './TagLine'
import { cargoText, dayTime, fromOf, isSoon, previewTagsOf, toOf, vehicleText } from './requestText'

/*
 * PC(1280px 이상) 오른쪽 미리보기 — 목록 응답 값만 씀 (상세 API 를 더 부르지 않음). 배차 콘솔 모양 (모서리 없음 · 900 굵기)
 * 위 칸(넘치면 이 칸만 스크롤): 제목 "운송 상세 정보" → 상차 칸 → 하차 칸 → 태그 줄 → 운행 거리 · 예상 시간 · 화물 → 연락처 잠금
 * 아래 칸(늘 보임): 운송비 칸 → 내 차 판단 한 줄 → 64px 주 버튼 → [상세 전체 보기]
 *   지원은 페이지의 onApply(확인 판 → applyRequest) 그대로
 *   applied → [내 지원 보기] (철회는 내 지원 화면에서) · gone → [마감] · verify → [인증 후 지원] · vehicle → 누를 수 없는 [지원하기]
 * 지원 · 마감 뒤 포커스: data-applied · data-gone 이 붙은 칸 (페이지 focusAfter 가 찾음)
 * 제목은 늘 같은 글자라, 화면 낭독기용으로 제목 안에 경로를 숨겨 둠 (aria-labelledby 이름이 공고마다 다르게)
 */
export default function RequestPreview({ r, fit, state, now, busy = false, disabled = false, onApply }) {
  const unit = perKm(r.estimatedFare, r.distanceKm)
  const soon = isSoon(r, now)
  const drive = driveTime(r.distanceKm)
  const titleId = `pv-title-${r.shipmentId}`

  return (
    // 높이: 처음 화면(제목 · 거르기 줄 아래)에서도 아래 [지원하기] 칸이 화면 안에 들도록 100vh − 12rem.
    // 내용이 넘치면 위 칸만 안에서 스크롤 (키보드로도 스크롤되게 tabIndex 0)
    <aside aria-labelledby={titleId} className="flex max-h-[calc(100vh-12rem)] flex-col overflow-hidden rounded-none border border-neutral-900 bg-white xl:sticky xl:top-8">
      <div tabIndex={0} aria-labelledby={titleId} className={`min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-5 ${FOCUS_IN}`}>
        <h2 id={titleId} className="border-b-4 border-neutral-900 pb-3 text-[24px] font-black leading-8 text-neutral-900">
          운송 상세 정보<span className="sr-only">: {fromOf(r)} 에서 {toOf(r)}</span>
        </h2>
        <p className="mt-2 text-[15px] font-bold leading-6 tabular-nums text-neutral-600">요청번호 {r.shipmentId} · {r.companyName ?? '화주'}</p>

        <dl className="mt-3 divide-y divide-neutral-300 border-y border-neutral-300">
          <Stop label="상차" tone="text-blue-700" place={fromOf(r)} address={r.pickupAddress}>
            {r.pickupAt ? `${dayTime(r.pickupAt)} 상차` : '상차 시각 없음'}{soon && <span className="font-black text-amber-800"> · 상차 임박</span>}
          </Stop>
          <Stop label="하차" tone="text-red-700" place={toOf(r)} address={r.deliveryAddress}>
            {r.deliveryDueAt ? `${dayTime(r.deliveryDueAt)}까지` : '기한 없음'}
          </Stop>
        </dl>

        <p className="mt-4 flex flex-wrap gap-1.5 border-b border-neutral-300 pb-4">
          {previewTagsOf(r).map((t) => <Tag key={t.label} tone={t.tone} size="preview">{t.label}</Tag>)}
        </p>

        {r.providedVehicle && (
          <div className="my-3 border border-indigo-300 bg-indigo-50 p-3">
            <p className="text-[17px] font-extrabold text-indigo-700">이 요청의 회사 제공 차량</p>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-[17px] font-bold text-neutral-900">
              <Plate tone="console" number={r.providedVehicle.plate} />
              <span>{vehicleLabel(r.providedVehicle.type)} · {num(r.providedVehicle.tonnage, '톤')}</span>
            </p>
          </div>
        )}

        <dl className="mt-2">
          <Fact label="운행 거리:">{r.distanceKm != null ? num(r.distanceKm, 'km') : '-'}</Fact>
          <Fact label="예상 시간:">{drive ?? '-'}</Fact>
          <Fact label="화물:" long>{cargoText(r)}</Fact>
        </dl>

        <p className="mt-2 flex items-center gap-2 text-[15px] font-bold leading-6 text-neutral-600">
          <Icon name="lock" size={16} />
          연락처는 배차를 수락한 뒤에 보여요
        </p>
      </div>

      <div className="flex-none border-t-2 border-neutral-900">
        <div className="bg-yellow-50 px-5 py-4">
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-[20px] font-black leading-7 text-neutral-900">받는 금액</span>
            <b className="text-[40px] font-black leading-none tabular-nums text-red-700">{won(r.estimatedFare)}</b>
          </p>
          {unit && <p className="mt-2 text-right text-[18px] font-bold leading-6 tabular-nums text-neutral-700">km당 {num(unit)}원</p>}
        </div>
        <div className="border-t-2 border-neutral-900 px-5 pb-3">
        <div className="mt-3">
          <Footer r={r} fit={fit} state={state} busy={busy} disabled={disabled} onApply={onApply} />
        </div>
        <div className={`mt-1 grid gap-2 ${fit?.state === 'vehicle' && !state ? 'grid-cols-2' : ''}`}>
          {fit?.state === 'vehicle' && !state && <Link to="/driver/vehicles/new" className={`${MORE} ${FOCUS}`}>차량 등록<Icon name="right" size={16} /></Link>}
          <Link to={`/driver/open/${r.shipmentId}`} className={`${MORE} ${FOCUS}`}>상세 전체 보기<Icon name="right" size={16} /></Link>
        </div>
        </div>
      </div>
    </aside>
  )
}

const MORE = 'flex h-12 items-center justify-center gap-1 rounded-none text-[16px] font-extrabold text-neutral-900 underline underline-offset-4 hover:text-neutral-700'
const CTA = 'mt-3 grid h-16 w-full place-items-center rounded-none text-[24px] font-black'
const CTA_MAIN = `${CTA} bg-neutral-900 text-white transition-colors hover:bg-neutral-700 active:bg-neutral-800 disabled:opacity-60 motion-reduce:transition-none ${FOCUS}`
// 운행이 꺼져 있을 때 [운행 켜고 지원하기]: 운행 스위치와 같은 초록 계열
const CTA_DRIVE = `${CTA} bg-emerald-700 text-white transition-colors hover:bg-emerald-800 active:bg-emerald-900 disabled:opacity-60 motion-reduce:transition-none ${FOCUS}`
const CTA_LINE = `${CTA} border-2 border-neutral-900 bg-white text-neutral-900 hover:bg-neutral-100 ${FOCUS}`
const CTA_OFF = `${CTA} cursor-not-allowed border-2 border-neutral-900 bg-neutral-200 text-neutral-600`
const LINE = 'flex items-start gap-2 text-[16px] font-bold leading-6'

// 상차 · 하차 칸: 왼쪽 60px 이름, 오른쪽 지역(20px 900) · 전체 주소 · 시각
function Stop({ label, tone, place, address, children }) {
  return (
    <div className="grid grid-cols-[60px_minmax(0,1fr)] items-center gap-2 py-3">
      <dt className={`text-center text-[18px] font-bold leading-6 ${tone}`}>{label}</dt>
      <dd className="min-w-0">
        <p className="text-[20px] font-black leading-7 text-neutral-900">{place}</p>
        <p className="text-[17px] font-bold leading-6 text-neutral-700">{address ?? '-'}</p>
        <p className="mt-0.5 text-[17px] font-bold leading-6 tabular-nums text-neutral-900">{children}</p>
      </dd>
    </div>
  )
}

// long: 긴 값(화물)은 18px 700
function Fact({ label, long = false, children }) {
  return (
    <div className="grid grid-cols-[100px_minmax(0,1fr)] items-baseline gap-2 py-1.5">
      <dt className="text-[18px] font-bold leading-7 text-neutral-900">{label}</dt>
      <dd className={`tabular-nums text-neutral-900 ${long ? 'text-[18px] font-bold leading-7' : 'text-[20px] font-black leading-7'}`}>{children}</dd>
    </div>
  )
}

// center: 키 큰 번호판과 한 줄에 둘 때 (위 여백 없이 가운데 맞춤)
function Check({ center = false }) {
  return <Icon name="check" className={center ? '' : 'mt-0.5'} />
}

function Footer({ r, fit, state, busy, disabled, onApply }) {
  if (state === 'gone') {
    return (
      <>
        <p data-gone={r.shipmentId} tabIndex={-1} className={`${LINE} text-neutral-800 ${FOCUS}`}>이미 마감된 요청이에요</p>
        <span aria-disabled="true" className={CTA_OFF}>마감</span>
      </>
    )
  }
  if (state === 'applied') {
    return (
      <>
        <p className="flex items-start gap-2 text-[18px] font-black leading-7 text-green-700"><Check />지원함 · 화주가 검토 중이에요</p>
        <Link to="/driver/applications?status=PENDING" data-applied={r.shipmentId} className={CTA_LINE}>내 지원 보기</Link>
      </>
    )
  }
  if (fit?.state === 'verify') {
    return (
      <>
        <p className={`${LINE} text-neutral-800`}>{fit.reverify ? '본인인증을 다시 하면 지원할 수 있어요' : '기사 인증을 마치면 지원할 수 있어요'}</p>
        <Link to="/driver/verify" className={CTA_LINE}>인증 후 지원</Link>
      </>
    )
  }
  if (fit?.state === 'vehicle') {
    return (
      <>
        <p className={`${LINE} text-neutral-800`}>{vehicleText(r)} 이상이 필요해요. 등록된 내 차로는 지원할 수 없어요</p>
        <button type="button" disabled className={CTA_OFF}>지원하기</button>
      </>
    )
  }
  const off = fit?.state === 'off'
  const line = !fit
    ? <p className={`${LINE} text-neutral-600`}>내 차 확인 중…</p>
    : fit.state === 'unknown'
      ? <p className={`${LINE} text-neutral-800`}>내 정보를 못 불러왔어요. 지원하면 서버가 확인해요</p>
      : r.vehicleProvisionType === 'OPTIONAL'
        ? <p className={`${LINE} text-indigo-700`}>내 차량 또는 회사 제공 차량을 선택하고 지원해요</p>
      : fit.companyProvided
        ? <p className={`${LINE} text-indigo-700`}>회사 차량 제공 · 본인 차량 없이 지원 가능하며 최종 조건은 지원 시 확인해요</p>
      : fit.car
        ? (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[18px] font-black leading-7 text-green-700">
            <Check center /><span>내 차</span><Plate tone="console" number={fit.car.plateNumber} /><span>지원 가능</span>
          </p>
        )
        : fit.carError
          ? <p className={`${LINE} text-neutral-800`}>내 차 정보를 못 불러왔어요. 지원하면 서버가 확인해요</p>
          : <p className={`${LINE} text-neutral-600`}>내 차 확인 중…</p>
  return (
    <>
      {line}
      {off && (
        <p className={`${LINE} mt-2 text-amber-800`}>
          <Icon name="info" className="mt-0.5" />
          운행이 꺼져 있어요. 지원하면 운행도 같이 켜져요
        </p>
      )}
      <button type="button" onClick={() => onApply?.(r, fit)} disabled={busy || disabled} className={off ? CTA_DRIVE : CTA_MAIN}>
        {busy ? '지원 중…' : r.vehicleProvisionType === 'OPTIONAL' ? '차량 선택하고 지원하기' : off ? '운행 켜고 지원하기' : '지원하기'}
      </button>
    </>
  )
}
