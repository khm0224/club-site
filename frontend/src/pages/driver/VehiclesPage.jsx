import { useEffect, useRef, useState } from 'react'
import { changeVehicleStatus, getMyVehicles, registerVehicle } from '../../api/vehicleApi'
import { changeDrivable, getMe } from '../../api/userApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, FOCUS, Field, Input, Loading, Segment, VehicleBadge } from '../../components/common/ui'
import { DriverTitle } from '../../components/layout/DriverLayout'
import { VEHICLE_STATUS, VEHICLE_TYPES, fullDate, num } from '../../utils/format'

// 기사: 운행 가능 토글 + 차량 등록/상태 변경 + 내 정보
const EMPTY = { plateNumber: '', vehicleType: 'CARGO', tonnage: '1' }
const TONNAGES = ['1', '1.4', '2.5', '3.5', '5', '8', '11', '25']
const STATUS_OPTIONS = Object.entries(VEHICLE_STATUS).map(([value, s]) => ({ value, label: s.label }))

export default function VehiclesPage() {
  const [me, setMe] = useState(null)
  const [vehicles, setVehicles] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  // 내 정보 + 내 차량 불러오기
  const load = async () => {
    try {
      const meRes = await getMe()
      const vehicleRes = await getMyVehicles()
      setMe(meRes.data)
      setVehicles(vehicleRes.data)
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  useEffect(() => {
    let alive = true
    const first = async () => {
      try {
        const meRes = await getMe()
        const vehicleRes = await getMyVehicles()
        if (!alive) return
        setMe(meRes.data)
        setVehicles(vehicleRes.data)
      } catch (err) {
        if (alive) setError(errorMessage(err))
      }
    }
    first()
    return () => { alive = false }
  }, [])

  // 안내 문구 2.5초 뒤 지우기 (연달아 누르면 앞 타이머 취소, 화면을 떠나면 정리)
  const flashTimer = useRef(0)
  useEffect(() => () => clearTimeout(flashTimer.current), [])
  const flash = (msg) => {
    setNotice(msg)
    clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setNotice(''), 2500)
  }

  const onToggle = async () => {
    const next = !me.driver.drivable
    try { await changeDrivable(next); await load(); flash(next ? '운행 가능으로 바꿨어요.' : '운행 불가로 바꿨어요.') } catch (err) { setError(errorMessage(err)) }
  }

  const onRegister = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await registerVehicle({ ...form, plateNumber: form.plateNumber.trim() })
      setForm(EMPTY)
      await load()
      flash('차량을 등록했어요.')
    } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }

  const onStatus = async (v, status) => {
    try { await changeVehicleStatus(v.vehicleId, status); await load() } catch (err) { setError(errorMessage(err)) }
  }

  if (!me) return error ? <Alert>{error}</Alert> : <Loading />
  const drv = me.driver

  return (
    <>
      <DriverTitle title="차량 · 내 정보" />
      <div className="mb-4 space-y-2" aria-live="polite"><Alert>{error}</Alert><Alert type="success">{notice}</Alert></div>

      {/* 운행 가능: 이 화면에서 가장 자주 쓰는 스위치라 맨 위, 크게 */}
      <section className={`mb-5 flex items-center justify-between gap-4 rounded-xl border p-5 sm:p-6 ${drv.drivable ? 'border-indigo-700 bg-indigo-700 text-white' : 'border-slate-200 bg-white text-slate-900'}`}>
        <div>
          <p className={`text-[13px] font-semibold ${drv.drivable ? 'text-indigo-200' : 'text-slate-600'}`}>운행 상태</p>
          <p className="mt-0.5 text-[20px] font-bold">{drv.drivable ? '새 요청을 받고 있어요' : '쉬는 중이에요'}</p>
          <p className={`mt-1 text-[14px] ${drv.drivable ? 'text-indigo-100' : 'text-slate-600'}`}>
            {drv.drivable ? '끄면 새 요청을 수락할 수 없어요.' : '켜면 조건이 맞는 요청을 수락할 수 있어요.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          role="switch"
          aria-checked={drv.drivable}
          aria-label="운행 가능"
          className={`relative h-9 w-16 shrink-0 rounded-full transition-colors motion-reduce:transition-none ${FOCUS} ${drv.drivable ? 'bg-white/25 focus-visible:ring-white focus-visible:ring-offset-indigo-700' : 'bg-slate-300'}`}
        >
          <span className={`absolute top-1 h-7 w-7 rounded-full bg-white shadow transition-[left] motion-reduce:transition-none ${drv.drivable ? 'left-8' : 'left-1'}`} />
        </button>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          {/* 내 차량 */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <h2 className="flex items-baseline gap-2 px-5 pt-5 text-[17px] font-bold text-slate-900 sm:px-6">
              내 차량 <span className="text-[15px] font-semibold text-slate-500">{vehicles?.length ?? 0}대</span>
            </h2>
            {vehicles?.length === 0 && <p className="px-5 py-10 text-center text-[15px] text-slate-600 sm:px-6">등록된 차량이 없어요. 아래에서 등록해 주세요.</p>}
            <ul className="mt-3 divide-y divide-slate-100">
              {vehicles?.map((v) => (
                <li key={v.vehicleId} className="px-5 py-4 sm:px-6">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {/* 번호판 모양 */}
                      <span className="rounded-md border-2 border-slate-800 bg-white px-2.5 py-1 text-[17px] font-bold tracking-wide text-slate-900">{v.plateNumber}</span>
                      <span className="text-[15px] text-slate-600">{v.vehicleTypeLabel} {num(v.tonnage, '톤')}</span>
                    </div>
                    <VehicleBadge status={v.status} />
                  </div>
                  <Segment label="상태 바꾸기" value={v.status} onChange={(s) => s !== v.status && onStatus(v, s)} options={STATUS_OPTIONS} className="mt-3 [&>p]:text-[13px] [&>p]:font-medium [&>p]:text-slate-600" />
                </li>
              ))}
            </ul>
          </section>

          {/* 기사 정보 */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="text-[17px] font-bold text-slate-900">기사 정보</h2>
            <dl className="mt-3 divide-y divide-slate-100 text-[15px]">
              <Row label="이름">{me.name}</Row>
              <Row label="이메일">{me.email}</Row>
              <Row label="연락처">{me.phone}</Row>
              <Row label="면허 번호">{drv.licenseNumber}</Row>
              <Row label="면허 만료일">{fullDate(drv.licenseExpiryDate)}</Row>
              <Row label="주 활동 지역">{drv.mainLocation}</Row>
              <Row label="선호 시간">{drv.preferredStartTime ? `${drv.preferredStartTime.slice(0, 5)} ~ ${drv.preferredEndTime?.slice(0, 5) ?? ''}` : '-'}</Row>
            </dl>
          </section>
        </div>

        {/* 차량 등록 */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:sticky lg:top-24 lg:self-start">
          <h2 className="text-[17px] font-bold text-slate-900">차량 등록</h2>
          <form onSubmit={onRegister} className="mt-4 space-y-5">
            <Field label="차량 번호" required>
              <Input value={form.plateNumber} onChange={(e) => setForm({ ...form, plateNumber: e.target.value })} placeholder="12가3456" required />
            </Field>
            <Segment label="차종" value={form.vehicleType} onChange={(t) => setForm({ ...form, vehicleType: t })} options={VEHICLE_TYPES} className="[&>p]:text-sm [&>p]:font-medium" />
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
                      onClick={() => setForm({ ...form, tonnage: t })}
                      className={`h-11 rounded-lg text-[15px] font-semibold tabular-nums transition-colors motion-reduce:transition-none ${FOCUS} ${
                        on ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {t}톤
                    </button>
                  )
                })}
              </div>
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? '등록 중…' : '차량 등록하기'}</Button>
          </form>
        </section>
      </div>
    </>
  )
}

function Row({ label, children }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-slate-600">{label}</dt>
      <dd className="text-right font-medium text-slate-900">{children ?? '-'}</dd>
    </div>
  )
}
