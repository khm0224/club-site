import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { registerVehicle } from '../../api/vehicleApi'
import { errorMessage } from '../../api/axios'
import { Button, FOCUS, Field, Input, Loading, Plate, Segment } from '../../components/common/ui'
import GarageShowcase from '../../components/trucks/GarageShowcase'
import VehicleDetailFields from '../../components/driver/VehicleDetailFields'
import { EMPTY_DETAILS, detailsBody } from '../../components/driver/vehicleDetails'
import { VerifyRequired } from '../../components/verification/VerifyParts'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { TONNAGES, VEHICLE_TYPES, isCommercialPlate } from '../../utils/format'

/*
 * 기사: 차량 등록 (/driver/vehicles/new) — 차량 · 내 정보 화면에서 [+ 차량 등록]으로 들어옴
 * 번호(입력하는 대로 번호판 미리보기) → 차종 → 톤수 → 리프트 · 적재함 크기(선택, P3-7) → [차량 등록하기]
 * 성공하면 차량 목록으로 돌아가 그 차량에 "방금 등록" 표시, 실패하면 이 화면에 사유 (서버 문구 그대로)
 * 기사 인증 전이면 폼 대신 인증 안내 (서버도 403)
 * 오른쪽(휴대폰은 위): 고른 차종 · 톤수대로 바뀌는 차고 미리보기 (GarageShowcase, 꾸밈용 — 보내는 값과 무관)
 * 데이터: registerVehicle({ plateNumber, vehicleType, tonnage, hasLift, cargoLengthCm, cargoWidthCm, cargoHeightCm })
 */
const EMPTY = { plateNumber: '', vehicleType: 'CARGO', tonnage: '1', ...EMPTY_DETAILS }
// 번호판 모양이 다 갖춰졌는지 (경기12바3456 · 12바3456 · 123바4567). 다 입력하기 전엔 경고를 띄우지 않으려고
const PLATE_RE = /^(?:[가-힣]{2})?\d{2,3}[가-힣]\d{4}$/

export default function VehicleRegisterPage() {
  const { me } = useLayoutMe()
  const navigate = useNavigate()
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [fail, setFail] = useState(null) // { plate, message }
  const editForm = (patch) => { setForm((f) => ({ ...f, ...patch })); setFail(null) }

  const onSubmit = async (e) => {
    e.preventDefault()
    setFail(null)
    setBusy(true)
    const plate = form.plateNumber.trim()
    try {
      const res = await registerVehicle({ ...form, plateNumber: plate, ...detailsBody(form) })
      const v = res.data
      const message = v?.ownerType === 'COMPANY' ? `${v.ownerCompanyName ?? '운송사'} 명의로 등록되고 나에게 배정됐어요.` : '내 명의 차량으로 등록됐어요.'
      navigate('/driver/vehicles', { state: { added: { plate: v?.plateNumber ?? plate, message } } })
    } catch (err) {
      setFail({ plate, message: errorMessage(err) })
      setBusy(false)
    }
  }

  const back = (
    <Link to="/driver/vehicles" className={`mb-4 inline-flex items-center gap-1 rounded text-[15px] font-semibold text-slate-600 hover:text-slate-900 ${FOCUS}`}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      차량 · 내 정보
    </Link>
  )

  if (me === undefined) return <Loading />
  if (me && me.verificationStatus !== 'APPROVED') {
    return (
      <div className="max-w-[640px]">
        {back}
        <VerifyRequired title="기사 인증 후 차량을 등록할 수 있어요" desc="영업용(노란 번호판) 차량만 등록할 수 있어요." to="/driver/verify" />
      </div>
    )
  }

  const typeLabel = VEHICLE_TYPES.find((t) => t.value === form.vehicleType)?.label ?? '카고'
  const plate = form.plateNumber.replace(/\s/g, '')

  return (
    <div className="max-w-[1320px]">
      {back}
      <h1 className="text-[24px] font-bold tracking-[-0.02em] text-slate-900 sm:text-[26px]">차량 등록</h1>
      <p className="mt-1 text-[15px] text-slate-600">영업용(노란 번호판)만 등록할 수 있어요. 차종 · 톤수가 차량 등록 정보와 같아야 해요.</p>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,600px)_minmax(0,1fr)] lg:items-start">
      {/* 차고 미리보기: PC는 오른쪽에 고정, 휴대폰은 폼 위 */}
      <div className="lg:sticky lg:top-8 lg:order-2">
        <GarageShowcase type={form.vehicleType} label={typeLabel} tonnage={form.tonnage} plate={plate} />
      </div>
      <form onSubmit={onSubmit} className="space-y-7 rounded-lg border border-slate-200 bg-white px-5 py-6 sm:px-7 lg:order-1">
        <div>
          <Field label="차량 번호" required>
            <Input big className="tabular-nums" value={form.plateNumber} onChange={(e) => editForm({ plateNumber: e.target.value })} placeholder="경기12바3456" required autoFocus />
          </Field>
          <div className="mt-3"><PlatePreview value={form.plateNumber} /></div>
        </div>

        <Segment label="차종" value={form.vehicleType} onChange={(t) => editForm({ vehicleType: t })} options={VEHICLE_TYPES} className="[&>p]:text-sm [&>p]:font-medium" />

        <div>
          <p id="tonnage-label" className="text-sm font-medium text-slate-700">적재 톤수</p>
          <div role="radiogroup" aria-labelledby="tonnage-label" className="mt-2 grid grid-cols-4 gap-2">
            {TONNAGES.map((t) => {
              const on = form.tonnage === t
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => editForm({ tonnage: t })}
                  className={`h-12 rounded-lg text-[16px] font-semibold tabular-nums transition-colors motion-reduce:transition-none ${FOCUS} ${
                    on ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {t}톤
                </button>
              )
            })}
          </div>
        </div>

        {/* P3-7: 리프트 · 적재함 크기 (선택) */}
        <VehicleDetailFields value={form} onChange={(d) => editForm(d)} />

        <div aria-live="polite">
          {fail && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-[14px] text-rose-800">
              <p className="font-bold">등록하지 못했어요 · <span className="tabular-nums">{fail.plate}</span></p>
              <p className="mt-0.5">{fail.message}</p>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
          <Link to="/driver/vehicles" className={`inline-flex h-12 items-center justify-center rounded-lg px-5 text-[15px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 ${FOCUS}`}>취소</Link>
          <Button type="submit" size="lg" className="h-12 px-7 text-[16px]" disabled={busy}>{busy ? '등록 중…' : '차량 등록하기'}</Button>
        </div>
      </form>
      </div>
    </div>
  )
}

/** 입력 중인 번호판 미리보기: 영업용(바 · 사 · 아 · 자 · 배)이면 노란 번호판. 등록 가능 여부의 최종 판단은 서버 */
function PlatePreview({ value }) {
  const plate = value.replace(/\s/g, '')
  if (!plate) return null
  const complete = PLATE_RE.test(plate)
  const commercial = isCommercialPlate(plate)
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2" aria-live="polite">
      <Plate number={plate} />
      <p className={`text-[13px] ${complete && !commercial ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>
        {!complete ? '예) 경기12바3456 처럼 끝까지 넣어 주세요.' : commercial ? '영업용 번호판이에요.' : '자가용 번호판이에요. 영업용(바 · 사 · 아 · 자)만 등록돼요.'}
      </p>
    </div>
  )
}
