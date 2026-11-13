import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getRequest } from '../../api/requestApi'
import { createRecurring } from '../../api/recurringApi'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Button, Field, FOCUS, Input, Loading, Sheet } from '../../components/common/ui'
import { dateTime, num, shortAddr, vehicleLabel } from '../../utils/format'

/*
 * 화주: 정기 배송으로 설정 (P5-1, /company/requests/:id/recurring)
 * 요청 상세의 [정기 배송으로 설정]으로 들어옴. 이 요청을 "틀"로 정한 요일마다 자동 등록
 * 반복 요일(월~일 토글) · 상차 시각 · 대수 · 기간 · 우선 배정(이 요청의 기사가 있으면) · 취급 불가 화물 확인(필수)
 * 저장하면 정기 배송 목록(/company/recurring)으로. 서버 문구(400)는 폼 아래에 그대로
 * 데이터: getRequest(id) / createRecurring({ templateShipmentId, repeatDays, pickupTime, startDate, endDate, vehicleCount, preferredDriverId, excludedCargoConfirmed })
 */
const DAYS = [['MON', '월'], ['TUE', '화'], ['WED', '수'], ['THU', '목'], ['FRI', '금'], ['SAT', '토'], ['SUN', '일']]

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }

export default function RecurringCreatePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    getRequest(id)
      .then((res) => {
        if (!alive) return
        const d = res.data
        setData(d)
        const start = addDays(new Date(), 1)
        setForm({
          days: [],
          pickupTime: (d.pickupAt ?? '').slice(11, 16) || '09:00', // 원본 요청의 상차 시각을 기본값으로
          startDate: ymd(start),
          endDate: ymd(addDays(start, 89)),
          vehicleCount: '1',
          preferDriver: !!d.assignment?.driverId && d.status !== 'CANCELLED',
          confirmed: false,
        })
      })
      .catch((err) => alive && setLoadError(errorMessage(err)))
    return () => { alive = false }
  }, [id])

  const back = <Link to={`/company/requests/${id}`} className={`mb-3 inline-flex rounded text-[15px] font-semibold text-slate-600 hover:text-slate-900 ${FOCUS}`}>← 요청 상세</Link>
  if (loadError) return <>{back}<Alert>{loadError}</Alert></>
  if (!data || !form) return <Loading />

  const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setError('') }
  const toggleDay = (code) => set({ days: form.days.includes(code) ? form.days.filter((x) => x !== code) : [...form.days, code] })
  const driver = data.assignment

  const onSubmit = async (e) => {
    e.preventDefault()
    if (form.days.length === 0) { setError('반복 요일을 한 개 이상 골라 주세요.'); return }
    setBusy(true)
    try {
      const res = await createRecurring({
        templateShipmentId: Number(id),
        repeatDays: form.days,
        pickupTime: form.pickupTime,
        startDate: form.startDate,
        endDate: form.endDate,
        vehicleCount: form.vehicleCount === '' ? null : Number(form.vehicleCount),
        preferredDriverId: form.preferDriver ? driver.driverId : null,
        excludedCargoConfirmed: form.confirmed,
      })
      // 서버 문구: "정기 배송을 만들었습니다. 오늘부터 3일 안에 해당하는 N일 치 요청을 바로 만들었습니다." (이후 날짜는 새벽에 자동)
      navigate('/company/recurring', { state: { created: `${res?.message ?? '정기 배송을 만들었습니다.'} 그 뒤 날짜는 매일 새벽에 3일 앞까지 자동으로 만들어져요.` } })
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <div className="max-w-[720px]">
      <AppTitle back={back} title="정기 배송으로 설정" desc="같은 경로를 정해진 요일마다 자동으로 요청해요." />

      <Sheet title="원본 요청" className="mb-4" bodyClassName="px-5 py-4">
        <p className="text-[16px] font-semibold text-slate-900">{shortAddr(data.pickupAddress)} → {shortAddr(data.deliveryAddress)}</p>
        <p className="mt-1 text-[14px] text-slate-600">
          {vehicleLabel(data.requiredVehicleType)} {num(data.requiredTonnage, '톤')} · {num(data.distanceKm, 'km')} · 상차 {dateTime(data.pickupAt)}
        </p>
        <p className="mt-1 text-[13px] text-slate-500">이 요청의 조건(주소 · 화물 · 차량 · 운임)을 그대로 복사해 만들어요.</p>
      </Sheet>

      <form onSubmit={onSubmit} className="space-y-6 rounded-xl border border-slate-200 bg-white px-5 py-6">
        <fieldset>
          <legend className="text-sm font-medium text-slate-700">반복 요일 <span className="text-rose-500" aria-hidden="true">*</span></legend>
          <div className="mt-2 grid grid-cols-7 gap-2">
            {DAYS.map(([code, label]) => {
              const on = form.days.includes(code)
              return (
                <button key={code} type="button" aria-pressed={on} onClick={() => toggleDay(code)}
                  className={`h-12 rounded-lg text-[16px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50'}`}>
                  {label}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="상차 시각" required>
            <Input name="pickupTime" type="time" value={form.pickupTime} onChange={(e) => set({ pickupTime: e.target.value })} required />
          </Field>
          <Field label="차량 대수" hint="회차마다 만들 트럭 수 (1~10)">
            <Input name="vehicleCount" type="number" min="1" max="10" value={form.vehicleCount} onChange={(e) => set({ vehicleCount: e.target.value })} className="tabular-nums" />
          </Field>
          <Field label="시작일" required>
            <Input name="startDate" type="date" min={ymd(new Date())} value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} required />
          </Field>
          <Field label="종료일" required hint="기간은 최대 366일">
            <Input name="endDate" type="date" min={form.startDate} value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} required />
          </Field>
        </div>

        {driver?.driverId && data.status !== 'CANCELLED' && (
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 px-4 py-3 hover:bg-slate-50">
            <input type="checkbox" name="preferDriver" checked={form.preferDriver} onChange={(e) => set({ preferDriver: e.target.checked })} className="mt-0.5 h-[18px] w-[18px] rounded border-slate-300 accent-indigo-700" />
            <span>
              <span className="block text-[15px] font-semibold text-slate-800">이번 기사에게 우선 배정 ({driver.driverName})</span>
              <span className="mt-0.5 block text-[13px] text-slate-500">자동으로 만든 요청을 이 기사에게 먼저 제안해요. 거절하거나 기한이 지나면 다른 기사에게도 공개돼요.</span>
            </span>
          </label>
        )}

        <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-slate-50 px-4 py-3">
          <input type="checkbox" name="excludedCargoConfirmed" checked={form.confirmed} onChange={(e) => set({ confirmed: e.target.checked })} className="mt-0.5 h-[18px] w-[18px] rounded border-slate-300 accent-indigo-700" />
          <span className="text-[14px] leading-relaxed text-slate-700">위험물 · 유해화학물질, 무진동 차량이 필요한 정밀 장비, 해외 운송 화물이 아닙니다. <span className="text-rose-500" aria-hidden="true">*</span></span>
        </label>

        <div aria-live="polite"><Alert>{error}</Alert></div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
          <Link to={`/company/requests/${id}`} className={`inline-flex h-12 items-center justify-center rounded-lg px-5 text-[15px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 ${FOCUS}`}>취소</Link>
          <Button type="submit" size="lg" className="h-12 px-7 text-[16px]" busy={busy}>{busy ? '만드는 중…' : '정기 배송 만들기'}</Button>
        </div>
      </form>
    </div>
  )
}
