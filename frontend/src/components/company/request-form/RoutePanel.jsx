import { useId } from 'react'
import { Alert, Button, Field, Input, Segment } from '../../common/ui'
import { TRIP_TYPES } from '../../../utils/format'

/*
 * 등록 화면 ① 경로: 편도 · 왕복 → 지점 목록(상차지 · 경유지 · 최종 하차지) → 전체 거리
 * 모든 입력이 항상 보입니다(접는 곳 없음). 입력 name 은 서버 Body 키와 같아서 페이지의 onChange 를 그대로 씁니다.
 * places: [[prefix, 이름], …], segmentDistances[i]: places[i] → places[i + 1] 거리(km) 또는 null
 */
export default function RoutePanel({
  form, onChange, places, segmentDistances, autoDistance, roundTrip, onRoundTripChange,
  addressSearchLoading, addressSearchError, onSearchAddress, canAddStop, onAddStop, onRemoveStop,
  headerAction,
}) {
  const baseId = useId()
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Segment label="운송 구분" value={roundTrip ? 'ROUND_TRIP' : 'ONE_WAY'} options={TRIP_TYPES}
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
              <span aria-hidden="true" className="absolute left-[11px] top-0 h-8 border-l-2 border-slate-200" />
              <div className="border-t border-slate-200 py-4">
                <h3 className="text-[15px] font-bold text-slate-900">복귀지 (출발지)</h3>
                <div className="mt-3 space-y-1 rounded-lg bg-slate-100 p-4 text-sm">
                  <p className="break-words font-semibold text-slate-900">{form.pickupAddress || '상차지 주소를 선택해 주세요'}</p>
                  {form.pickupDetailAddress && <p className="break-words text-slate-600">{form.pickupDetailAddress}</p>}
                  <p className="text-slate-600">담당자 {form.pickupContactName || '미입력'} · {form.pickupContactPhone || '연락처 미입력'}</p>
                  <p className="pt-2 text-[13px] text-slate-600">처음 상차지와 자동 연동돼요. 회수 물품이 없어도 복귀할 수 있어요.</p>
                </div>
              </div>
            </li>
          )
          return (
            <li key={prefix} className="relative pl-10">
              {/* 왼쪽 세로 선: 이 지점의 점 ↔ 다음 지점의 점 */}
              <span aria-hidden="true" className={`absolute left-[11px] border-l-2 border-slate-200 ${first ? 'top-4 bottom-0' : last ? 'top-0 h-[33px]' : 'inset-y-0'}`} />
              <div className={first ? '' : 'border-t border-slate-200 pt-4'}>
                <div className="relative flex min-h-8 items-center justify-between gap-3">
                  {isStop ? (
                    <span aria-hidden="true" className="absolute -left-10 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full border border-slate-400 bg-white text-[13px] font-semibold tabular-nums text-slate-900">{index}</span>
                  ) : (
                    <span aria-hidden="true" className="absolute -left-[34px] top-1/2 size-3 -translate-y-1/2 rounded-full bg-slate-900" />
                  )}
                  <h3 id={headingId} className="text-[15px] font-bold text-slate-900">{label}</h3>
                  {isStop && (
                    <Button type="button" variant="outline" size="sm" aria-label={`${label} 삭제`} onClick={() => onRemoveStop(prefix)}>삭제</Button>
                  )}
                </div>

                <div role="group" aria-labelledby={headingId} className="mt-3 space-y-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                    <Field label={`${label} 기본 주소`} required>
                      <Input name={prefix + 'Address'} value={form[prefix + 'Address'] ?? ''} placeholder="주소 검색으로 선택해 주세요" readOnly />
                    </Field>
                    <Button type="button" variant="outline" className="mb-0.5" disabled={addressSearchLoading}
                      onClick={() => onSearchAddress(prefix)} aria-label={`${label} 주소 검색`}>주소 검색</Button>
                  </div>
                  <Field label={`${label} 상세 주소`}>
                    <Input name={prefix + 'DetailAddress'} value={form[prefix + 'DetailAddress'] ?? ''} onChange={onChange}
                      maxLength={255} placeholder="예) 3번 게이트, 지하 1층 하역장" />
                  </Field>
                  <div className={`grid gap-3 ${isStop ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                    <Field label="담당자 이름" required>
                      <Input name={prefix + 'ContactName'} value={form[prefix + 'ContactName'] ?? ''} onChange={onChange} placeholder="이름" />
                    </Field>
                    <Field label="담당자 연락처" required>
                      <Input name={prefix + 'ContactPhone'} value={form[prefix + 'ContactPhone'] ?? ''} onChange={onChange}
                        placeholder="010-0000-0000" inputMode="numeric" />
                    </Field>
                    {isStop && (
                      <Field label="경유 예정 시각" required>
                        <Input name={prefix + 'ScheduledAt'} type="datetime-local" value={form[prefix + 'ScheduledAt'] ?? ''} onChange={onChange} required />
                      </Field>
                    )}
                  </div>
                </div>
              </div>

              {/* 다음 지점까지: 구간 거리 + (최종 하차지 바로 앞이면) 경유지 추가 */}
              {!last && (
                <div className="flex min-h-4 flex-wrap items-center gap-x-4 gap-y-2 py-4">
                  {km !== null && (
                    <p className="text-[13px] text-slate-600 tabular-nums"><span className="sr-only">다음 지점까지 </span>약 {km.toFixed(1)} km</p>
                  )}
                  {addStopHere && (
                    <>
                      <Button type="button" variant="outline" disabled={!canAddStop} onClick={onAddStop}>
                        <span aria-hidden="true">+</span> 경유지 추가
                      </Button>
                      {!canAddStop && <p className="text-[13px] text-slate-600">경유지는 최대 1곳이에요.</p>}
                    </>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>

      <div className="border-t border-slate-200 pt-4">
        {autoDistance > 0 ? (
          <p className="text-[15px] font-semibold text-slate-900 tabular-nums">전체 약 {autoDistance.toFixed(1)} km</p>
        ) : (
          <div className="sm:max-w-xs">
            <Field label="전체 거리 (km)" hint="구간 거리를 계산할 수 없으면 직접 입력해 주세요.">
              <Input name="distanceKm" type="number" min="0.1" step="0.1" value={form.distanceKm} onChange={onChange} placeholder="예) 35" />
            </Field>
          </div>
        )}
      </div>
      {addressSearchError && <Alert>{addressSearchError}</Alert>}
    </>
  )
}
