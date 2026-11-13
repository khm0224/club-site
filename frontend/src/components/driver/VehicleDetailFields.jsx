import { Field, Input } from '../common/ui'

/*
 * 차량의 리프트 · 적재함 크기 입력 칸 (P3-7). 등록 화면과 차량 목록의 [수정]이 같이 씀 (값 변환은 vehicleDetails.js)
 * 크기는 선택. 리프트는 "도착지에 지게차가 없는 요청"에 지원할 수 있는지 가르는 값이라 눈에 띄게 따로 둠
 */
// 서버 범위와 같게 (VehicleDetailsRequest). 틀리면 서버가 400 + 문구로 알려 줌
const SIZES = [
  { key: 'cargoLengthCm', label: '길이', max: 2000, ph: '예) 420' },
  { key: 'cargoWidthCm', label: '폭', max: 300, ph: '예) 210' },
  { key: 'cargoHeightCm', label: '높이', max: 400, ph: '예) 200' },
]

export default function VehicleDetailFields({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch })
  return (
    <div className="space-y-5">
      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 px-4 py-3 hover:bg-slate-50">
        <input type="checkbox" name="hasLift" checked={value.hasLift} onChange={(e) => set({ hasLift: e.target.checked })} className="mt-0.5 h-[18px] w-[18px] rounded border-slate-300 accent-indigo-700" />
        <span>
          <span className="block text-[15px] font-semibold text-slate-800">리프트(파워게이트)가 있어요</span>
          <span className="mt-0.5 block text-[13px] text-slate-500">도착지에 지게차가 없어 리프트가 필요한 요청은 리프트가 있는 차만 지원할 수 있어요.</span>
        </span>
      </label>

      <fieldset>
        <legend className="text-sm font-medium text-slate-700">적재함 크기 <span className="font-normal text-slate-500">(선택, cm)</span></legend>
        <div className="mt-2 grid grid-cols-3 gap-3">
          {SIZES.map((s) => (
            <Field key={s.key} label={s.label}>
              <Input name={s.key} type="number" inputMode="decimal" min="1" max={s.max} step="any" value={value[s.key]} onChange={(e) => set({ [s.key]: e.target.value })} placeholder={s.ph} className="tabular-nums" />
            </Field>
          ))}
        </div>
      </fieldset>
    </div>
  )
}
