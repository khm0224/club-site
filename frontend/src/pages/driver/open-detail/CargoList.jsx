import { cargoTypeLabel, num, packagingLabel, temperatureLabel } from '../../../utils/format'
import { cargoFromKey, cargoQty, cargoToKey, quantityTotal } from './plan'

/*
 * ▾ 화물 안: 화물마다 한 줄 (이름 · 온도 / 수량 · 무게 / "상차 → 경유 1 (경기 화성시)") + 합계 두 줄
 * 합계: 한 번에 가장 많이 싣는 무게(maxOnboardWeightKg) · 총 운송량 (차량 1대 기준)
 */
export default function CargoList({ data, points }) {
  const items = data.cargoItems ?? []
  const byKey = new Map(points.map((p) => [String(p.key), p]))
  const at = (key) => byKey.get(String(key))
  const temp = temperatureLabel(data.cargoTemperature)
  return (
    <div className="tabular-nums">
      {items.length ? (
        <ul>
          {items.map((item) => {
            const from = at(cargoFromKey(item))
            const to = at(cargoToKey(item))
            return (
              <li key={item.cargoItemId} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 border-b border-neutral-300 py-3">
                <p className="text-[18px] font-black leading-[26px] text-neutral-900">{item.name}{temp && temp !== '-' ? ` · ${temp}` : ''}</p>
                <p className="text-right text-[18px] font-black leading-[26px] text-neutral-900">{cargoQty(item)} · {num(item.weightKg, 'kg')}</p>
                {item.description && <p className="col-span-2 text-[15px] font-bold leading-[22px] text-neutral-700">{item.description}</p>}
                <p className="col-span-2 text-[15px] font-bold leading-[22px] text-neutral-600">
                  {from?.label ?? '경유'} → {to?.label ?? '경유'}{to?.place ? ` (${to.place})` : ''}
                </p>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="py-3 text-[16px] font-bold leading-6 text-neutral-700">
          이 요청에는 화물별 내역이 없어요. 화물 요약: {cargoTypeLabel(data.cargoType)} · {packagingLabel(data.cargoPackagingType)}
        </p>
      )}
      <div className="mt-1 border-t-2 border-neutral-900 pt-2.5">
        <p className="flex justify-between gap-3 py-0.5 text-[17px] font-black leading-6 text-neutral-900">
          <span>한 번에 가장 많이 싣는 무게</span><span className="shrink-0">{data.maxOnboardWeightKg != null ? num(data.maxOnboardWeightKg, 'kg') : '—'}</span>
        </p>
        <p className="flex justify-between gap-3 py-0.5 text-[17px] font-black leading-6 text-neutral-900">
          <span>총 운송량 (차량 1대 기준)</span><span className="text-right">{[quantityTotal(data), num(data.cargoWeightKg, 'kg')].filter(Boolean).join(' · ')}</span>
        </p>
      </div>
    </div>
  )
}
