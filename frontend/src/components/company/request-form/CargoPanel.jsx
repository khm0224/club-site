import { useId } from 'react'
import { Dropdown, FOCUS, Field, Input, Segment } from '../../common/ui'
import { CARGO_TEMPERATURES, CARGO_TYPES, PACKAGING_TYPES, num, packagingCountUnit } from '../../../utils/format'
import { maxOnboardKg, pointSummary, totalWeightKg, unloadPlan } from '../../../utils/cargoPlan'
import { EASE_COLOR, officeBtn } from '../office'
import { FieldError, Key, Notice, Required, StepError } from './formParts'
import { NOTE, SELECT, SELECT_BASE, fieldError } from './formStyles'

/*
 * 등록 화면 2단계 화물: 요청 전체 값(화물 종류 · 운송 온도) → 화물 줄(1건 = 1줄) → 지점별 싣고 내리는 것(읽기 전용)
 * 상태는 페이지가 가지고, 여기서는 그리기와 바꾸기 호출만 합니다.
 * places: [[id, 이름], …] (상차지 · 경유지 · 최종 하차지) · errors: Map(data-field 키 → 문구)
 */
const PACKAGING_OPTIONS = [{ value: '', label: '포장 형태 선택' }, ...PACKAGING_TYPES]
// 서버 ShipmentCreateRequest.MAX_CARGO_ITEMS 와 같은 값 (화물 줄 최대 개수)
const MAX_CARGO_ITEMS = 50
// 화물 줄 안의 좁은 칸 (본문 폭이 600px 안팎이라 "경유지 1"이 잘리지 않게 안쪽 여백을 줄임)
const ROW_SELECT = `w-full ${SELECT_BASE} px-2.5`
// 넓은 화면의 화물 줄 칸: 화물명 / 포장 / 수량 / 총 무게 / (싣는 곳) / 삭제
const ROW_COLS = 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1fr)_2.75rem]'
const ROW_COLS_STOPS = 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.1fr)_2.75rem]'

// 받침이 있으면 '은', 없으면 '는' (예: 묶음은 · 박스는)
const topic = (word) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? '은' : '는'
}

export default function CargoPanel({ form, onChange, onPick, cargoItems, stopIds, places, roundTrip = false, onChangeCargo, onAddCargo, onRemoveCargo, errors }) {
  const baseId = useId()
  const hasStops = stopIds.length > 0 || roundTrip
  const cargoFull = cargoItems.length >= MAX_CARGO_ITEMS
  const placeName = Object.fromEntries(places)
  const itemName = (item) => item.name.trim() || `화물 ${cargoItems.indexOf(item) + 1}`
  // Field 밖 칸: aria-invalid · aria-describedby · 오류 줄
  const cell = (key, id) => {
    const message = errors?.get(key)
    return {
      input: { 'data-field': key, 'aria-invalid': message !== undefined || undefined, 'aria-describedby': message ? `${id}-error` : undefined },
      error: <FieldError id={`${id}-error`}>{message}</FieldError>,
    }
  }
  const temperatureError = errors?.get('cargoTemperature')

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-3">
          <Field skin="office" label="화물 종류" required>
            <Dropdown value={form.cargoType} onChange={onPick('cargoType')} options={CARGO_TYPES} buttonClassName={SELECT} />
          </Field>
          {form.cargoType === 'OTHER' && (
            <Field skin="office" label="화물 설명" required {...fieldError(errors, 'cargoDescription')}>
              <Input name="cargoDescription" data-field="cargoDescription" value={form.cargoDescription} onChange={onChange} required maxLength={500} placeholder="예) 행사 전시 장비" />
            </Field>
          )}
        </div>
        <div data-field="cargoTemperature">
          <Segment label={<span className={temperatureError ? 'text-rose-700' : undefined}>운송 온도<Required /></span>} labelClassName="text-[14px] font-medium text-gray-700"
            value={form.cargoTemperature} onChange={onPick('cargoTemperature')} options={CARGO_TEMPERATURES}
            className={temperatureError ? '[&>[role=radiogroup]]:ring-rose-700 [&>[role=radiogroup]]:bg-rose-50' : ''} />
          <FieldError>{temperatureError}</FieldError>
        </div>
      </div>

      <div>
        {cargoItems.map((item, index) => {
          const id = `${baseId}-cargo-${item.id}`
          const key = `cargo.${item.id}`
          // 넓은 화면은 이름표 높이를 40px 로 맞춰 칸 윗줄을 가지런히 (오류 줄이 붙어도 칸이 밀리지 않게)
          const label = `mb-1.5 block text-[14px] font-medium leading-snug text-gray-700 ${index > 0 ? 'sm:sr-only' : 'sm:flex sm:min-h-10 sm:flex-wrap sm:content-end sm:items-end sm:gap-x-1'}`
          const unit = packagingCountUnit(item.packaging)
          const visits = unloadPlan(item, stopIds, { roundTrip })
          const stopVisits = visits.filter((visit) => visit.id !== 'delivery' && visit.id !== 'return')
          const rest = visits.at(-1).quantity
          const name = cell(key + '.name', `${id}-name`)
          const packaging = cell(key + '.packaging', `${id}-packaging`)
          const quantity = cell(key + '.quantity', `${id}-quantity`)
          const weight = cell(key + '.weight', `${id}-weight`)
          return (
            <div key={item.id} className={index > 0 ? 'mt-4 border-t border-gray-200 pt-4' : ''}>
              <div className={`grid gap-3 sm:items-start ${hasStops ? ROW_COLS_STOPS : ROW_COLS}`}>
                <div className="min-w-0">
                  <label htmlFor={`${id}-name`} className={label}>화물명<Required /></label>
                  <Input id={`${id}-name`} value={item.name} maxLength={150} placeholder="예) 모터 부품" required {...name.input}
                    onChange={(e) => onChangeCargo(item.id, 'name', e.target.value)} />
                  {name.error}
                </div>
                <div className="min-w-0">
                  <label htmlFor={`${id}-packaging`} className={label}>포장<Required /></label>
                  <select id={`${id}-packaging`} className={ROW_SELECT} value={item.packaging} required {...packaging.input}
                    onChange={(e) => onChangeCargo(item.id, 'packaging', e.target.value)}>
                    {PACKAGING_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                  {packaging.error}
                </div>
                <div className="min-w-0">
                  <label htmlFor={`${id}-quantity`} className={label}>수량 <span className="whitespace-nowrap">({unit})<Required /></span></label>
                  <Input id={`${id}-quantity`} type="number" min="1" step="1" value={item.quantity} required className="tabular-nums" {...quantity.input}
                    onChange={(e) => onChangeCargo(item.id, 'quantity', e.target.value)} />
                  {quantity.error}
                </div>
                <div className="min-w-0">
                  <label htmlFor={`${id}-weight`} className={label}>총 무게 <span className="whitespace-nowrap">(kg)<Required /></span></label>
                  <Input id={`${id}-weight`} type="number" min="0.01" max="99999999.99" step="0.01" value={item.weight} required className="tabular-nums" {...weight.input}
                    onChange={(e) => onChangeCargo(item.id, 'weight', e.target.value)} />
                  {weight.error}
                </div>
                {hasStops && (
                  <div className="min-w-0">
                    <label htmlFor={`${id}-from`} className={label}>싣는 곳</label>
                    <select id={`${id}-from`} className={ROW_SELECT} value={item.from} data-field={key + '.from'}
                      onChange={(e) => onChangeCargo(item.id, 'from', e.target.value)}>
                      {places.slice(0, -1).map(([value, placeLabel]) => <option key={value} value={value}>{placeLabel}</option>)}
                    </select>
                  </div>
                )}
                <div className={`flex justify-end ${index === 0 ? 'sm:pt-[46px]' : ''}`}>
                  {cargoItems.length > 1 && (
                    <button type="button" aria-label={`화물 ${index + 1} 삭제`} onClick={() => onRemoveCargo(item.id)}
                      className={`grid size-11 place-items-center rounded-lg bg-white text-lg leading-none text-gray-700 ring-1 ring-gray-300 hover:bg-gray-50 hover:text-rose-700 ${EASE_COLOR} ${FOCUS}`}>
                      ×
                    </button>
                  )}
                </div>
              </div>

              {roundTrip && item.from !== 'pickup' && (
                <label className="mt-3 flex min-h-11 items-center gap-2.5 text-[14px] font-medium text-gray-700">
                  <input type="checkbox" checked={!!item.returnsToOrigin} disabled={item.from === 'delivery'}
                    onChange={(event) => onChangeCargo(item.id, 'returnsToOrigin', event.target.checked)} className={`size-[18px] accent-indigo-700 ${FOCUS}`} />
                  복귀지에서 내릴 회수 품목
                </label>
              )}
              {roundTrip && item.returnsToOrigin && <p className={`mt-1 ${NOTE}`}>{placeName[item.from]}에서 싣고, 처음 상차지로 돌아와 전량 내려요.</p>}

              {/* 내릴 곳: 이 화물을 실은 지점 뒤에 경유지가 있을 때만 */}
              {stopVisits.length > 0 && (
                <div role="group" aria-label={`${itemName(item)} 내릴 곳`} className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-l-2 border-gray-200 pl-4">
                  {stopVisits.map((visit) => {
                    const unload = cell(`${key}.unload.${visit.id}`, `${id}-unload-${visit.id}`)
                    return (
                      <div key={visit.id}>
                        <div className="flex items-center gap-2 text-[14px] text-gray-700">
                          <label htmlFor={`${id}-unload-${visit.id}`}>{placeName[visit.id]}에서</label>
                          <div className="w-24">
                            <Input id={`${id}-unload-${visit.id}`} type="number" min="0" max={visit.available} step="1" placeholder="0"
                              value={visit.quantity || ''} className="tabular-nums" {...unload.input}
                              aria-describedby={[unload.input['aria-describedby'], `${id}-unit-${visit.id}`].filter(Boolean).join(' ')}
                              onChange={(event) => onChangeCargo(item.id, 'unloads', {
                                ...item.unloads,
                                [visit.id]: Math.min(visit.available, Math.max(0, Math.floor(Number(event.target.value) || 0))),
                              })} />
                          </div>
                          <span id={`${id}-unit-${visit.id}`}>{unit} 내림</span>
                        </div>
                        {unload.error}
                      </div>
                    )
                  })}
                  {Number(item.quantity) > 0 && (
                    <p className={NOTE}>나머지 <Key>{num(rest)}{unit}</Key>{topic(unit)} 최종 하차지에서 내려요.</p>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <StepError field="cargo">{errors?.get('cargo')}</StepError>
      {stopIds.map((stopId) => <StepError key={stopId} field={`stopWork.${stopId}`}>{errors?.get(`stopWork.${stopId}`)}</StepError>)}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={`${officeBtn('outline')} disabled:cursor-not-allowed disabled:opacity-50`} disabled={cargoFull} onClick={() => onAddCargo('pickup')}><span aria-hidden="true">+</span> 납품 화물 추가</button>
        {roundTrip && <button type="button" className={`${officeBtn('outline')} disabled:cursor-not-allowed disabled:opacity-50`} disabled={cargoFull} onClick={() => onAddCargo('delivery')}><span aria-hidden="true">+</span> 회수 품목 추가</button>}
        {cargoFull && <p className={NOTE}>화물은 최대 {MAX_CARGO_ITEMS}개까지 입력할 수 있어요.</p>}
      </div>

      <PointTable cargoItems={cargoItems} stopIds={stopIds} placeName={placeName} itemName={itemName} roundTrip={roundTrip} />
    </>
  )
}

/** 지점별로 내리는 화물 · 싣는 화물 · 떠날 때 실린 무게 (넓은 화면은 표, 좁은 화면은 지점마다 묶음) */
function PointTable({ cargoItems, stopIds, placeName, itemName, roundTrip }) {
  const titleId = useId()
  const summary = pointSummary(cargoItems, stopIds, { roundTrip })
  const empty = summary.every((point) => !point.loads.length)
  const byItem = Object.fromEntries(cargoItems.map((item) => [item.id, item]))
  const lines = (entries) => (entries.length ? (
    <ul>
      {entries.map((entry) => (
        <li key={entry.itemId}>
          {itemName(byItem[entry.itemId])}{' '}
          <span className="whitespace-nowrap">{num(entry.quantity)} {packagingCountUnit(entry.packaging)}</span>{' · '}
          <span className="whitespace-nowrap">{num(entry.weightKg)} kg</span>
        </li>
      ))}
    </ul>
  ) : '—')
  const onboard = (point) => (point.onboardKg === null ? '—' : `${num(point.onboardKg)} kg`)

  return (
    <section aria-labelledby={titleId} className="border-t border-gray-200 pt-4">
      <h3 id={titleId} className="text-[15px] font-bold text-gray-900">지점별 싣고 내리는 것</h3>
      {empty ? (
        <Notice className="mt-2">화물을 입력하면 지점별로 싣고 내리는 양이 여기에 보여요.</Notice>
      ) : (
        <>
          <table className="mt-3 hidden w-full text-[14px] sm:table">
            <caption className="sr-only">지점별로 내리는 화물, 싣는 화물, 떠날 때 실린 무게</caption>
            <thead>
              <tr className="border-b border-gray-300 text-left text-[14px] font-semibold text-gray-600">
                <th scope="col" className="py-2 pr-4 font-semibold">지점</th>
                <th scope="col" className="py-2 pr-4 font-semibold">내림</th>
                <th scope="col" className="py-2 pr-4 font-semibold">실음</th>
                <th scope="col" className="py-2 text-right font-semibold">떠날 때 실린 무게</th>
              </tr>
            </thead>
            <tbody className="tabular-nums text-gray-900">
              {summary.map((point) => (
                <tr key={point.id} className="border-b border-gray-200 align-top last:border-b-0">
                  <th scope="row" className="py-2.5 pr-4 text-left font-semibold whitespace-nowrap">{placeName[point.id]}</th>
                  <td className="py-2.5 pr-4">{lines(point.unloads)}</td>
                  <td className="py-2.5 pr-4">{lines(point.loads)}</td>
                  <td className="py-2.5 text-right whitespace-nowrap">{onboard(point)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 sm:hidden">
            {summary.map((point) => (
              <div key={point.id} className="border-b border-gray-200 py-2.5 first:pt-0">
                <p className="text-[14px] font-semibold text-gray-900">{placeName[point.id]}</p>
                <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[14px] tabular-nums">
                  <dt className="text-gray-600">내림</dt><dd className="text-gray-900">{lines(point.unloads)}</dd>
                  <dt className="text-gray-600">실음</dt><dd className="text-gray-900">{lines(point.loads)}</dd>
                  <dt className="text-gray-600">떠날 때 실린 무게</dt><dd className="text-gray-900">{onboard(point)}</dd>
                </dl>
              </div>
            ))}
          </div>
          <p className={`mt-3 ${NOTE}`}>
            최대 동시 적재 <Key>{num(maxOnboardKg(cargoItems, stopIds, { roundTrip }))} kg</Key> · 화물 합계 <Key>{num(totalWeightKg(cargoItems))} kg</Key>
          </p>
        </>
      )}
    </section>
  )
}
