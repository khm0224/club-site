import { num, won } from '../../../utils/format'
import { providedVehicleSummary } from '../../../utils/providedVehicleSelection'
import { CARD, officeBtn } from '../office'
import { StepIndex } from './StepCard'
import { Key, Notice } from './formParts'
import { NOTE } from './formStyles'

/*
 * 운송 요청 등록의 견적 표시
 * - QuoteStatus: 견적 상태 한 줄(유효시간 · 만료 · 오류 · 조회 전) + [견적 다시 조회]. PC 는 오른쪽 판, 좁은 화면은 4단계 안
 * - VehiclePlanList: 차량별 경로 · 예상 운송비 (4단계). 1대여도 한 줄
 * - QuoteSide: PC 오른쪽 고정 판 (단계 목록 → 운송비 · 상태 → 등록 버튼 → 요금 항목)
 * - MobileFeeBar: 좁은 화면 아래 고정 바. 견적이 만료 · 오류 · 없음이면 금액 대신 짧은 상태 + [다시 조회]
 * quoteState: { tone: 'ok' | 'idle' | 'warn' | 'error', text, detail?(둘째 줄), short }
 */
const TONE_TEXT = { ok: 'text-gray-700', idle: 'text-gray-700', warn: 'font-semibold text-amber-800', error: 'font-semibold text-rose-700' }
// 견적 상태 → 안내 줄 모양: 유효 · 조회 전 = 판 없는 상태 안내, 만료 = 주의 판, 오류 = 오류 판
const NOTICE_TONE = { ok: 'plain', idle: 'plain', warn: 'warn', error: 'error' }

export function QuoteStatus({ quoteState, onReload, className = '' }) {
  return (
    <div className={`space-y-2 ${className}`}>
      <Notice role="status" tone={NOTICE_TONE[quoteState.tone]} icon={quoteState.tone === 'ok' ? 'clock' : undefined} detail={quoteState.detail}>{quoteState.text}</Notice>
      <button type="button" data-quote-reload className={officeBtn('outline')} onClick={onReload}>견적 다시 조회</button>
    </div>
  )
}

export function VehiclePlanList({ quote, roundTrip, providedRows }) {
  const vehicles = quote?.vehicles ?? []
  return (
    // 단계 판 안이라 테두리 판 대신 위 구분선 + 제목 + 줄 구분선 (판 안의 판 없음)
    <section aria-label="차량별 경로·예상 운송비" className="border-t border-gray-200 pt-4">
      <h3 className="text-[15px] font-bold text-gray-900">차량별 경로·예상 운송비</h3>
      {!vehicles.length ? (
        <Notice className="mt-1">주소와 화물·차량 조건을 입력하면 차량별 견적을 조회해요.</Notice>
      ) : (
        <>
          {/* 1대면 모든 경유지에 작업이 있어 이 안내가 뜻이 없음 */}
          {vehicles.length > 1 && (
            <Notice icon="truck" className="mt-1" detail="차량마다 작업이 없는 경유지는 빼고 계산해서, 거리와 운송비가 달라질 수 있어요.">
              운임이 적게 나오게 화물을 <Key>{vehicles.length}대</Key>에 나눴어요.
            </Notice>
          )}
          <ol className="mt-3 divide-y divide-gray-200">
            {vehicles.map((vehicle) => (
              <li key={vehicle.vehicleNumber} className="py-3 text-[14px] first:pt-0 last:pb-0">
                <div className="flex flex-wrap justify-between gap-2 font-semibold text-gray-900 tabular-nums">
                  <span>{vehicle.vehicleNumber}번 차량 · {vehicle.distanceKm} km</span>
                  <span>{won(vehicle.fee.total)}</span>
                </div>
                <p className="mt-1 break-words text-gray-700" title={vehicle.addresses.join(' → ')}>
                  {['상차지', ...vehicle.stopIndexes.map((i) => `경유지 ${i + 1}`), '최종 목적지', ...(roundTrip ? ['복귀지'] : [])].join(' → ')}
                </p>
                <p className="mt-1 text-gray-700 tabular-nums">배정 {num(vehicle.quantity)}개 · {num(vehicle.weightKg)} kg / 최대 동시 적재 {num(vehicle.maxOnboardKg)} kg</p>
                <p className="mt-1 font-semibold text-indigo-700">{providedVehicleSummary(providedRows, vehicle.vehicleNumber)}</p>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  )
}

function SubmitButton({ loading, children, className = '' }) {
  // 제출 중에도 색 · 포커스는 그대로 (aria-busy), 두 번 누름만 막음
  return (
    <button type="submit" data-submit aria-busy={loading || undefined} onClick={loading ? (e) => e.preventDefault() : undefined}
      className={`${officeBtn('primary', 'lg')} h-12 text-[16px] ${className}`}>
      {loading ? '등록 중…' : children}
    </button>
  )
}

export function QuoteSide({ steps, onGo, fee, feeRows, vehicleCount, optionLine, quoteState, onReload, loading }) {
  return (
    <aside aria-label="입력 단계와 예상 운송비" className="hidden xl:sticky xl:top-6 xl:block xl:self-start">
      <div className={`${CARD} p-4`}>
        <StepIndex steps={steps} onGo={onGo} />
        <div className="mt-3 border-t border-gray-200 px-1 pt-4">
          <p className="text-[14px] font-semibold text-gray-700">예상 운송비</p>
          <p className="mt-0.5 text-[28px] font-bold leading-tight tabular-nums text-gray-900">{fee ? won(fee.total) : '-'}</p>
          {/* 지금 쓰는 안: 추천안 · 1대 · 3.5톤 · 냉장탑차 */}
          {optionLine && <p className="mt-1 text-[14px] font-semibold text-gray-800">{optionLine}</p>}
          {vehicleCount > 1 && <p className={`mt-1 ${NOTE} tabular-nums`}>{vehicleCount}대 견적 합계 · 아래 요금 항목은 전체 차량 합계예요.</p>}
          <QuoteStatus quoteState={quoteState} onReload={onReload} className="mt-3" />
          <SubmitButton loading={loading} className="mt-4 w-full">이 내용으로 요청 등록</SubmitButton>
        </div>
        {feeRows && (
          <dl className="mx-1 mt-4 space-y-1.5 border-t border-gray-200 pt-4 text-[14px]">
            {feeRows.map(([k, v]) => (
              <div key={k} className="flex justify-between">
                <dt className="text-gray-600">{k}</dt>
                <dd className={`tabular-nums ${v ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>{won(v)}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className={`mx-1 mt-4 ${NOTE}`}>유효시간 안에는 서버가 보관한 견적의 거리·운임으로 등록해요. 조건이 바뀌거나 만료되면 새 견적을 확인해 주세요.</p>
      </div>
    </aside>
  )
}

export function MobileFeeBar({ fee, vehicleCount, quoteState, onReload, loading }) {
  const needsQuote = quoteState.tone !== 'ok'
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t border-gray-200 bg-white px-4 py-3 xl:hidden">
      <div className="mx-auto flex max-w-6xl items-center gap-3">
        <div className="min-w-0 shrink-0">
          <p className="text-[14px] text-gray-600">예상 운송비</p>
          {needsQuote ? (
            <p className={`text-[16px] font-bold leading-tight ${quoteState.tone === 'idle' ? 'text-gray-900' : TONE_TEXT[quoteState.tone]}`}>{quoteState.short}</p>
          ) : (
            <>
              <p className="text-[20px] font-bold leading-tight tabular-nums text-gray-900">{won(fee.total)}</p>
              {vehicleCount > 1 && <p className={`${NOTE} tabular-nums`}>{vehicleCount}대 차량별 견적 합계</p>}
            </>
          )}
        </div>
        {needsQuote && <button type="button" className={`${officeBtn('outline')} shrink-0`} onClick={onReload}>다시 조회</button>}
        <SubmitButton loading={loading} className="min-w-0 flex-1">요청 등록</SubmitButton>
      </div>
    </div>
  )
}
