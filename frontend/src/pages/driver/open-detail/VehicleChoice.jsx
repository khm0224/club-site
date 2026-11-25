import { FOCUS, Plate } from '../../../components/common/ui'
import { num, vehicleLabel } from '../../../utils/format'
import { usageLabel, vehicleOptionsOf } from './vehicleSelection'

export default function VehicleChoice({ data, selected, onChange, disabled, readOnly }) {
  const optional = data.vehicleProvisionType === 'OPTIONAL'
  const options = vehicleOptionsOf(data)
  const rows = readOnly && selected ? [selected] : options
  if (!rows.length) return null
  return (
    <fieldset disabled={disabled} className="mb-3 min-w-0 border border-neutral-900 px-3.5 pb-3 pt-2">
      <legend className="px-1 text-[18px] font-black text-neutral-900">이용 차량</legend>
      <p className="mb-2 text-[15px] font-bold leading-6 text-neutral-600">
        {readOnly ? '지원할 때 선택한 차량이에요.' : optional ? '본인 차량 또는 회사 제공 차량을 선택해 주세요.'
          : data.vehicleProvisionType === 'COMPANY_PROVIDED' ? '회사에서 제공한 차량을 사용해야 해요.' : '본인 차량으로 지원하는 요청이에요.'}
      </p>
      <div className="space-y-2">
        {rows.map(option => {
          const company = option.vehicleUsageType === 'COMPANY_PROVIDED'
          const chosen = selected?.vehicleUsageType === option.vehicleUsageType
          const available = option.eligibility?.hasSuitableVehicle
          const vehicle = readOnly && data.myApplication?.plateNumber
            ? { ...option, plateNumber: data.myApplication.plateNumber }
            : option.plateNumber ? option : company ? { ...data.providedVehicle, plateNumber: data.providedVehicle?.plate } : option
          const details = [vehicle.vehicleType || vehicle.type ? vehicleLabel(vehicle.vehicleType ?? vehicle.type) : null,
            vehicle.tonnage != null ? num(vehicle.tonnage, '톤') : null].filter(Boolean).join(' · ')
          return (
            <label key={option.vehicleUsageType} className={`block border p-3 ${chosen ? 'border-indigo-700 bg-indigo-50' : 'border-neutral-300 bg-white'} ${optional && !readOnly ? 'cursor-pointer' : ''} ${FOCUS}`}>
              <span className="flex items-center gap-2 text-[17px] font-extrabold leading-6 text-neutral-900">
                {optional && !readOnly && <input type="radio" name="vehicle-usage" value={option.vehicleUsageType}
                  checked={chosen} onChange={() => onChange(option.vehicleUsageType)} className="h-5 w-5 shrink-0 accent-indigo-700" />}
                {usageLabel(option.vehicleUsageType)}
                {!optional && <span className="ml-auto text-[14px] text-indigo-700">필수</span>}
              </span>
              {vehicle.plateNumber && <span className="mt-2 flex flex-wrap items-center gap-2"><Plate tone="console" number={vehicle.plateNumber} />{details && <span className="text-[15px] font-bold text-neutral-700">{details}</span>}</span>}
              {!readOnly && <span className={`mt-1.5 block text-[15px] font-bold leading-6 ${available ? 'text-neutral-600' : 'text-red-700'}`}>
                {!available ? `조건과 일정에 맞는 ${usageLabel(option.vehicleUsageType)}이 없어요.`
                  : company ? data.providedVehicle ? '화주가 이 요청에 지정한 회사 차량이에요.' : '회사 제공 후보 차량이에요. 배차 시 확정돼요.'
                    : '이 차량으로 지원해요.'}
              </span>}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
