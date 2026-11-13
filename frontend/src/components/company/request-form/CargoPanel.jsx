import { useId } from 'react'
import { Button, Dropdown, Field, FOCUS, Input, Segment } from '../../common/ui'
import { CARGO_TEMPERATURES, CARGO_TYPES, PACKAGING_TYPES, num, packagingCountUnit } from '../../../utils/format'
import { maxOnboardKg, pointSummary, totalWeightKg, unloadPlan } from '../../../utils/cargoPlan'

/*
 * 등록 화면 ② 화물: 요청 전체 값(화물 종류 · 운송 온도) → 화물 줄(1건 = 1줄) → 지점별 싣고 내리는 것(읽기 전용)
 * 상태는 페이지가 가지고, 여기서는 그리기와 바꾸기 호출만 합니다.
 * places: [[id, 이름], …] (상차지 · 경유지 · 최종 하차지)
 */
const PACKAGING_OPTIONS = [{ value: '', label: '포장 형태 선택' }, ...PACKAGING_TYPES]
const SELECT_BASE = 'h-11 rounded-lg border border-slate-500 bg-white text-sm text-slate-900 focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-600'
const SELECT = `${SELECT_BASE} px-3.5`
// 화물 줄 안의 좁은 칸 (본문 폭이 600px 안팎이라 "경유지 1"이 잘리지 않게 안쪽 여백을 줄임)
const ROW_SELECT = `w-full ${SELECT_BASE} px-2.5`
// 넓은 화면의 화물 줄 칸: 화물명 / 포장 / 수량 / 총 무게 / (싣는 곳) / 삭제
const ROW_COLS = 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1fr)_2.75rem]'
const ROW_COLS_STOPS = 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.1fr)_2.75rem]'
// 앞 글자와 붙여 두어 좁은 칸에서도 * 만 다음 줄로 떨어지지 않게
const REQUIRED = <span className="whitespace-nowrap text-rose-500" aria-hidden="true">{' '}*</span>

// 받침이 있으면 '은', 없으면 '는' (예: 묶음은 · 박스는)
const topic = (word) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? '은' : '는'
}

export default function CargoPanel({ form, onChange, onPick, cargoItems, stopIds, places, roundTrip = false, onChangeCargo, onAddCargo, onRemoveCargo }) {
  const baseId = useId()
  const hasStops = stopIds.length > 0 || roundTrip
  const placeName = Object.fromEntries(places)
  const itemName = (item) => item.name.trim() || `화물 ${cargoItems.indexOf(item) + 1}`

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-3">
          <Field label="화물 종류" required>
            <Dropdown value={form.cargoType} onChange={onPick('cargoType')} options={CARGO_TYPES} buttonClassName={SELECT} />
          </Field>
          {form.cargoType === 'OTHER' && (
            <Field label="화물 설명" required>
              <Input name="cargoDescription" value={form.cargoDescription} onChange={onChange} required placeholder="예) 행사 전시 장비" />
            </Field>
          )}
        </div>
        <Segment label={<>운송 온도{REQUIRED}</>} labelClassName="text-sm font-medium text-slate-700"
          value={form.cargoTemperature} onChange={onPick('cargoTemperature')} options={CARGO_TEMPERATURES} />
      </div>

      <div>
        {cargoItems.map((item, index) => {
          const id = `${baseId}-cargo-${item.id}`
          const label = `mb-1.5 block text-sm font-medium leading-snug text-slate-700 ${index > 0 ? 'sm:sr-only' : ''}`
          const unit = packagingCountUnit(item.packaging)
          const visits = unloadPlan(item, stopIds, { roundTrip })
          const stopVisits = visits.filter((visit) => visit.id !== 'delivery' && visit.id !== 'return')
          const rest = visits.at(-1).quantity
          return (
            <div key={item.id} className={index > 0 ? 'mt-4 border-t border-slate-200 pt-4' : ''}>
              <div className={`grid gap-3 sm:items-end ${hasStops ? ROW_COLS_STOPS : ROW_COLS}`}>
                <div className="min-w-0">
                  <label htmlFor={`${id}-name`} className={label}>화물명{REQUIRED}</label>
                  <Input id={`${id}-name`} value={item.name} maxLength={150} placeholder="예) 모터 부품" required
                    onChange={(e) => onChangeCargo(item.id, 'name', e.target.value)} />
                </div>
                <div className="min-w-0">
                  <label htmlFor={`${id}-packaging`} className={label}>포장{REQUIRED}</label>
                  <select id={`${id}-packaging`} className={ROW_SELECT} value={item.packaging} required
                    onChange={(e) => onChangeCargo(item.id, 'packaging', e.target.value)}>
                    {PACKAGING_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </div>
                <div className="min-w-0">
                  <label htmlFor={`${id}-quantity`} className={label}>수량 <span className="whitespace-nowrap">({unit}){REQUIRED}</span></label>
                  <Input id={`${id}-quantity`} type="number" min="1" step="1" value={item.quantity} required className="tabular-nums"
                    onChange={(e) => onChangeCargo(item.id, 'quantity', e.target.value)} />
                </div>
                <div className="min-w-0">
                  <label htmlFor={`${id}-weight`} className={label}>총 무게 <span className="whitespace-nowrap">(kg){REQUIRED}</span></label>
                  <Input id={`${id}-weight`} type="number" min="0.01" step="0.01" value={item.weight} required className="tabular-nums"
                    onChange={(e) => onChangeCargo(item.id, 'weight', e.target.value)} />
                </div>
                {hasStops && (
                  <div className="min-w-0">
                    <label htmlFor={`${id}-from`} className={label}>싣는 곳</label>
                    <select id={`${id}-from`} className={ROW_SELECT} value={item.from}
                      onChange={(e) => onChangeCargo(item.id, 'from', e.target.value)}>
                      {places.slice(0, -1).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                    </select>
                  </div>
                )}
                <div className="flex justify-end">
                  {cargoItems.length > 1 && (
                    <button type="button" aria-label={`화물 ${index + 1} 삭제`} onClick={() => onRemoveCargo(item.id)}
                      className={`grid size-11 place-items-center rounded-lg bg-white text-lg leading-none text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50 hover:text-rose-700 ${FOCUS}`}>
                      ×
                    </button>
                  )}
                </div>
              </div>

              {roundTrip && item.from !== 'pickup' && (
                <label className="mt-3 flex min-h-11 items-center gap-2 text-sm font-medium text-slate-700">
                  <input type="checkbox" checked={!!item.returnsToOrigin} disabled={item.from === 'delivery'}
                    onChange={(event) => onChangeCargo(item.id, 'returnsToOrigin', event.target.checked)} className={`size-4 accent-indigo-700 ${FOCUS}`} />
                  복귀지에서 내릴 회수 품목
                </label>
              )}
              {roundTrip && item.returnsToOrigin && <p className="mt-1 text-[13px] text-slate-600">{placeName[item.from]}에서 싣고, 처음 상차지로 돌아와 전량 내려요.</p>}

              {/* 내릴 곳: 이 화물을 실은 지점 뒤에 경유지가 있을 때만 */}
              {stopVisits.length > 0 && (
                <div role="group" aria-label={`${itemName(item)} 내릴 곳`} className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-l-2 border-slate-200 pl-4">
                  {stopVisits.map((visit) => (
                    <div key={visit.id} className="flex items-center gap-2 text-sm text-slate-700">
                      <label htmlFor={`${id}-unload-${visit.id}`}>{placeName[visit.id]}에서</label>
                      <div className="w-24">
                        <Input id={`${id}-unload-${visit.id}`} type="number" min="0" max={visit.available} step="1" placeholder="0"
                          value={visit.quantity || ''} className="tabular-nums" aria-describedby={`${id}-unit-${visit.id}`}
                          onChange={(event) => onChangeCargo(item.id, 'unloads', {
                            ...item.unloads,
                            [visit.id]: Math.min(visit.available, Math.max(0, Math.floor(Number(event.target.value) || 0))),
                          })} />
                      </div>
                      <span id={`${id}-unit-${visit.id}`}>{unit} 내림</span>
                    </div>
                  ))}
                  {Number(item.quantity) > 0 && (
                    <p className="text-[13px] text-slate-600 tabular-nums">나머지 {num(rest)}{unit}{topic(unit)} 최종 하차지에서 내려요.</p>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" onClick={() => onAddCargo('pickup')}><span aria-hidden="true">+</span> 납품 화물 추가</Button>
        {roundTrip && <Button type="button" variant="outline" onClick={() => onAddCargo('delivery')}><span aria-hidden="true">+</span> 회수 품목 추가</Button>}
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
    <section aria-labelledby={titleId} className="border-t border-slate-200 pt-4">
      <h3 id={titleId} className="text-[15px] font-bold text-slate-900">지점별 싣고 내리는 것</h3>
      {empty ? (
        <p className="mt-2 text-sm text-slate-600">화물을 입력하면 지점별로 싣고 내리는 양이 여기에 보여요.</p>
      ) : (
        <>
          <table className="mt-3 hidden w-full text-sm sm:table">
            <caption className="sr-only">지점별로 내리는 화물, 싣는 화물, 떠날 때 실린 무게</caption>
            <thead>
              <tr className="border-b border-slate-300 text-left text-[13px] font-semibold text-slate-600">
                <th scope="col" className="py-2 pr-4 font-semibold">지점</th>
                <th scope="col" className="py-2 pr-4 font-semibold">내림</th>
                <th scope="col" className="py-2 pr-4 font-semibold">실음</th>
                <th scope="col" className="py-2 text-right font-semibold">떠날 때 실린 무게</th>
              </tr>
            </thead>
            <tbody className="tabular-nums text-slate-900">
              {summary.map((point) => (
                <tr key={point.id} className="border-b border-slate-200 align-top last:border-b-0">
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
              <div key={point.id} className="border-b border-slate-200 py-2.5 first:pt-0">
                <p className="text-sm font-semibold text-slate-900">{placeName[point.id]}</p>
                <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm tabular-nums">
                  <dt className="text-slate-600">내림</dt><dd className="text-slate-900">{lines(point.unloads)}</dd>
                  <dt className="text-slate-600">실음</dt><dd className="text-slate-900">{lines(point.loads)}</dd>
                  <dt className="text-slate-600">떠날 때 실린 무게</dt><dd className="text-slate-900">{onboard(point)}</dd>
                </dl>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-900 tabular-nums">
            최대 동시 적재 {num(maxOnboardKg(cargoItems, stopIds, { roundTrip }))} kg · 화물 합계 {num(totalWeightKg(cargoItems))} kg
          </p>
        </>
      )}
    </section>
  )
}
