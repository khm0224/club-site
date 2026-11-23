import { useId } from 'react'
import { Field, Input, Segment } from '../../common/ui'
import { TRIP_TYPES } from '../../../utils/format'
import { officeBtn } from '../office'
import { Key, Notice, StepError } from './formParts'
import { NOTE, fieldError } from './formStyles'

/*
 * 등록 화면 1단계 경로: 편도 · 왕복 → 지점 목록(상차지 · 경유지 · 최종 하차지) → 전체 거리
 * 입력 name 은 서버 Body 키와 같아서 페이지의 onChange 를 그대로 씁니다. 경유 예정 시각은 3단계(언제)에 있음
 * places: [[prefix, 이름], …], segmentDistances[i]: places[i] → places[i + 1] 거리(km) 또는 null
 * errors: Map(data-field 키 → 문구) — 칸 아래 오류. onRetryDistance: 거리 조회 실패 때 [도로 거리 다시 조회]
 */
export default function RoutePanel({
  form, onChange, places, segmentDistances, autoDistance, roundTrip, onRoundTripChange,
  addressSearchLoading, addressSearchError, onSearchAddress, canAddStop, onAddStop, onRemoveStop,
  headerAction, distanceError, multipleVehicles, errors, onRetryDistance,
}) {
  const baseId = useId()
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Segment label="운송 구분" value={roundTrip ? 'ROUND_TRIP' : 'ONE_WAY'} options={TRIP_TYPES}
          labelClassName="text-[14px] font-medium text-gray-700"
          onChange={(value) => onRoundTripChange(value === 'ROUND_TRIP')} className="w-full sm:max-w-xs" />
        {headerAction}
      </div>

      <ol>
        {places.map(([prefix, label], index) => {
          const first = index === 0
          const last = index === places.length - 1
          const isStop = prefix.startsWith('stop')
          const headingId = `${baseId}-${prefix}`
          const km = segmentDistances[index]
          const addStopHere = places[index + 1]?.[0] === 'delivery'
          if (prefix === 'return') return (
            <li key={prefix} className="relative pl-10">
              <span aria-hidden="true" className="absolute left-[11px] top-0 h-8 border-l-2 border-gray-200" />
              <div className="border-t border-gray-200 py-4">
                <h3 className="text-[15px] font-bold text-gray-900">복귀지 (출발지)</h3>
                <div className="mt-3 space-y-1 rounded-lg bg-gray-100 p-4 text-[14px]">
                  <p className="break-words font-semibold text-gray-900">{form.pickupAddress || '상차지 주소를 선택해 주세요'}</p>
                  {form.pickupDetailAddress && <p className="break-words text-gray-700">{form.pickupDetailAddress}</p>}
                  <p className="text-gray-700">담당자 {form.pickupContactName || '미입력'} · {form.pickupContactPhone || '연락처 미입력'}</p>
                  <p className={`pt-2 ${NOTE}`}>처음 상차지와 자동 연동돼요. 회수 물품이 없어도 복귀할 수 있어요.</p>
                </div>
              </div>
            </li>
          )
          return (
            <li key={prefix} className="relative pl-10">
              {/* 왼쪽 세로 선: 이 지점의 점 ↔ 다음 지점의 점 */}
              <span aria-hidden="true" className={`absolute left-[11px] border-l-2 border-gray-200 ${first ? 'top-4 bottom-0' : last ? 'top-0 h-[37px]' : 'inset-y-0'}`} />
              <div className={first ? '' : 'border-t border-gray-200 pt-4'}>
                <div className="relative flex min-h-10 items-center justify-between gap-3">
                  {isStop ? (
                    <span aria-hidden="true" className="absolute -left-10 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full border border-gray-500 bg-white text-[14px] font-semibold tabular-nums text-gray-900">{index}</span>
                  ) : (
                    <span aria-hidden="true" className="absolute -left-[34px] top-1/2 size-3 -translate-y-1/2 rounded-full bg-gray-900" />
                  )}
                  <h3 id={headingId} className="text-[15px] font-bold text-gray-900">{label}</h3>
                  {isStop && (
                    <button type="button" className={officeBtn('outline')} aria-label={`${label} 삭제`} onClick={() => onRemoveStop(prefix)}>삭제</button>
                  )}
                </div>

                <div role="group" aria-labelledby={headingId} className="mt-3 space-y-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                    <Field skin="office" label={`${label} 기본 주소`} required {...fieldError(errors, prefix + 'Address')}>
                      <Input name={prefix + 'Address'} data-field={prefix + 'Address'} value={form[prefix + 'Address'] ?? ''} placeholder="주소 검색으로 선택해 주세요" readOnly />
                    </Field>
                    <button type="button" className={`${officeBtn('outline', 'lg')} mt-[27px]`} disabled={addressSearchLoading}
                      onClick={() => onSearchAddress(prefix)} aria-label={`${label} 주소 검색`}>주소 검색</button>
                  </div>
                  <Field skin="office" label={`${label} 상세 주소`} {...fieldError(errors, prefix + 'DetailAddress')}>
                    <Input name={prefix + 'DetailAddress'} data-field={prefix + 'DetailAddress'} value={form[prefix + 'DetailAddress'] ?? ''} onChange={onChange}
                      maxLength={255} placeholder="예) 3번 게이트, 지하 1층 하역장" />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field skin="office" label="담당자 이름" required {...fieldError(errors, prefix + 'ContactName')}>
                      <Input name={prefix + 'ContactName'} data-field={prefix + 'ContactName'} value={form[prefix + 'ContactName'] ?? ''} onChange={onChange} placeholder="이름" />
                    </Field>
                    <Field skin="office" label="담당자 연락처" required {...fieldError(errors, prefix + 'ContactPhone')}>
                      <Input name={prefix + 'ContactPhone'} data-field={prefix + 'ContactPhone'} value={form[prefix + 'ContactPhone'] ?? ''} onChange={onChange}
                        placeholder="010-0000-0000" inputMode="numeric" />
                    </Field>
                  </div>
                </div>
              </div>

              {/* 다음 지점까지: 구간 거리 + (최종 하차지 바로 앞이면) 경유지 추가 */}
              {!last && (
                <div className="flex min-h-4 flex-wrap items-center gap-x-4 gap-y-2 py-4">
                  {km !== null && (
                    <p className={NOTE}><span className="sr-only">다음 지점까지 </span><Key>약 {km.toFixed(1)} km</Key></p>
                  )}
                  {addStopHere && (
                    <>
                      <button type="button" className={officeBtn('outline')} disabled={!canAddStop} onClick={onAddStop}>
                        <span aria-hidden="true">+</span> 경유지 추가
                      </button>
                      {!canAddStop && <p className={NOTE}>경유지는 최대 1곳이에요.</p>}
                    </>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>

      <div className="border-t border-gray-200 pt-4">
        {autoDistance > 0 ? (
          <Notice icon="pin">{multipleVehicles ? '전체 경유지를 포함한 참고 경로' : '전체 도로 거리'} <Key>약 {autoDistance.toFixed(1)} km</Key></Notice>
        ) : distanceError ? (
          // 거리 조회 실패: 오류 판 + 같은 판 안의 [도로 거리 다시 조회]. 문구는 서버 · 원래 문구 그대로, 포커스 자리(data-field) 그대로
          <Notice tone="error" role="status" data-field="distance" tabIndex={-1}
            action={<button type="button" className={officeBtn('outline')} onClick={onRetryDistance}>도로 거리 다시 조회</button>}>
            {errors?.get('distance') || distanceError}
          </Notice>
        ) : (
          <>
            <Notice role="status">주소를 선택하면 도로 거리를 자동으로 조회해요.</Notice>
            <StepError field="distance" className="mt-2">{errors?.get('distance')}</StepError>
          </>
        )}
      </div>
      {addressSearchError && <Notice tone="error" role="alert">{addressSearchError}</Notice>}
    </>
  )
}
