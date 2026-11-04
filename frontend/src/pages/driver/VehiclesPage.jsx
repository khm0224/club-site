import { useEffect, useState } from 'react'
import { changeVehicleStatus, getMyVehicles, registerVehicle } from '../../api/vehicleApi'
import { changeDrivable, getMe } from '../../api/userApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, FOCUS, Field, Input, LineIcon, Loading, PageHead, Segment, VehicleBadge, VehicleTag } from '../../components/common/ui'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { VEHICLE_STATUS, VEHICLE_TYPES, fullDate, num } from '../../utils/format'

/*
 * 기사: 차량 · 내 정보 (화주 "내 정보"와 같은 설정 화면 모양)
 * 1. 운행 상태 스위치 (가장 자주 쓰는 것, 맨 위 크게)
 * 2. 내 차량 (번호판 모양 + 차종 아이콘 + 상태 바꾸기) / 오른쪽: 차량 등록
 * 3. 기사 정보 (라벨 · 값 왼쪽 정렬)
 * 데이터: getMe() · getMyVehicles() / changeDrivable · registerVehicle · changeVehicleStatus 그대로
 */
const EMPTY = { plateNumber: '', vehicleType: 'CARGO', tonnage: '1' }
const TONNAGES = ['1', '1.4', '2.5', '3.5', '5', '8', '11', '25']
const STATUS_OPTIONS = Object.entries(VEHICLE_STATUS).map(([value, s]) => ({ value, label: s.label }))
// vehicleTypeLabel(카고 · 윙바디 · 냉동탑차) → 아이콘용 코드
const TYPE_BY_LABEL = Object.fromEntries(VEHICLE_TYPES.map((t) => [t.label, t.value]))

export default function VehiclesPage() {
  const [me, setMe] = useState(null)
  const [vehicles, setVehicles] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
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

  // 성공 안내 띠는 띄우지 않음: 스위치 · 차량 목록이 바로 바뀌는 것으로 충분 (실패만 빨간 안내)
  const onToggle = async () => {
    const next = !me.driver.drivable
    try { await changeDrivable(next); await load() } catch (err) { setError(errorMessage(err)) }
  }

  const onRegister = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await registerVehicle({ ...form, plateNumber: form.plateNumber.trim() })
      setForm(EMPTY)
      await load()
    } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }

  const onStatus = async (v, status) => {
    try { await changeVehicleStatus(v.vehicleId, status); await load() } catch (err) { setError(errorMessage(err)) }
  }

  if (!me) return error ? <Alert>{error}</Alert> : <Loading />
  const drv = me.driver ?? {} // 기사 정보가 비어 와도 화면이 깨지지 않게
  const usable = vehicles?.filter((v) => v.status === 'AVAILABLE').length ?? 0

  return (
    <>
      <PageHead icon={<LineIcon d={DRIVER_ICON.me} />} group="내 정보" title="차량 · 내 정보" desc="운행 상태와 차량을 관리해요. 둘 다 켜져 있어야 요청을 수락할 수 있어요." />
      <div className="mb-4" aria-live="polite"><Alert>{error}</Alert></div>

      {/* 1. 운행 상태: 이 화면에서 가장 자주 쓰는 스위치 */}
      <section className={`mb-5 flex items-center justify-between gap-4 rounded-lg p-5 sm:p-6 ${drv.drivable ? 'bg-indigo-700 text-white' : 'border border-slate-200 bg-white text-slate-900'}`}>
        <div className="flex min-w-0 items-center gap-4">
          <span className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-full ${drv.drivable ? 'bg-white/15' : 'bg-slate-100 text-slate-500'}`} aria-hidden="true">
            {drv.drivable && <span className="absolute inset-0 animate-ping rounded-full bg-white/20 motion-reduce:hidden" />}
            <LineIcon d={DRIVER_ICON.ongoing} className="relative h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className={`text-[13px] font-semibold ${drv.drivable ? 'text-indigo-200' : 'text-slate-500'}`}>운행 상태</p>
            <p className="mt-0.5 text-[20px] font-bold">{drv.drivable ? '새 요청을 받고 있어요' : '쉬는 중이에요'}</p>
            <p className={`mt-0.5 text-[14px] ${drv.drivable ? 'text-indigo-100' : 'text-slate-600'}`}>
              {drv.drivable ? `운행 가능 차량 ${usable}대 · 끄면 새 요청을 수락할 수 없어요.` : '켜면 조건이 맞는 요청을 수락할 수 있어요.'}
            </p>
          </div>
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

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          {/* 2. 내 차량 */}
          <Section title="내 차량" count={`${vehicles?.length ?? 0}대`} desc="운행 가능 차량만 요청 조건에 맞춰 봐요.">
            {vehicles?.length === 0 && <p className="px-6 py-10 text-center text-[15px] text-slate-600">등록된 차량이 없어요. 차량 등록에서 추가해 주세요.</p>}
            <ul className="divide-y divide-slate-100">
              {vehicles?.map((v) => (
                <li key={v.vehicleId} className="px-5 py-4 sm:px-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {/* 번호판 모양 */}
                      <span className="rounded-md border-2 border-slate-800 bg-white px-2.5 py-1 text-[17px] font-bold tracking-wide text-slate-900">{v.plateNumber}</span>
                      <VehicleTag type={TYPE_BY_LABEL[v.vehicleTypeLabel]} label={v.vehicleTypeLabel} ton={num(v.tonnage, '톤')} />
                    </div>
                    <VehicleBadge status={v.status} />
                  </div>
                  <Segment label="상태 바꾸기" value={v.status} onChange={(s) => s !== v.status && onStatus(v, s)} options={STATUS_OPTIONS} className="mt-3 [&>p]:text-[13px] [&>p]:font-medium [&>p]:text-slate-500" />
                </li>
              ))}
            </ul>
          </Section>

          {/* 3. 기사 정보 */}
          <Section title="기사 정보" desc="바꿔야 하면 고객센터로 문의해 주세요.">
            <dl>
              <Row label="이름">{me.name}</Row>
              <Row label="이메일">{me.email}</Row>
              <Row label="연락처"><span className="tabular-nums">{me.phone}</span></Row>
              <Row label="면허 번호"><span className="tabular-nums">{drv.licenseNumber}</span></Row>
              <Row label="면허 만료일"><span className="tabular-nums">{fullDate(drv.licenseExpiryDate)}</span></Row>
              <Row label="주 활동 지역">{drv.mainLocation}</Row>
              <Row label="선호 시간"><span className="tabular-nums">{drv.preferredStartTime ? `${drv.preferredStartTime.slice(0, 5)} ~ ${drv.preferredEndTime?.slice(0, 5) ?? ''}` : '-'}</span></Row>
            </dl>
          </Section>
        </div>

        {/* 차량 등록 */}
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:sticky lg:top-8 lg:self-start">
          <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
            <h2 className="text-[17px] font-bold text-slate-900">차량 등록</h2>
            <p className="mt-0.5 text-[14px] text-slate-500">번호 · 차종 · 톤수만 넣으면 돼요.</p>
          </div>
          <form onSubmit={onRegister} className="space-y-5 px-5 py-5 sm:px-6">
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

/** 설정 섹션: 제목(+개수) · 설명 줄 + 내용 */
function Section({ title, count, desc, children }) {
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
        <h2 className="flex items-baseline gap-2 text-[17px] font-bold text-slate-900">{title}{count && <span className="text-[15px] font-semibold text-slate-500">{count}</span>}</h2>
        {desc && <p className="mt-0.5 text-[14px] text-slate-500">{desc}</p>}
      </div>
      {children}
    </section>
  )
}

/** 항목 한 줄: 라벨 고정 폭 + 값 왼쪽 정렬 */
function Row({ label, children }) {
  return (
    <div className="grid gap-1 border-b border-slate-100 px-5 py-3.5 last:border-b-0 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center sm:gap-4 sm:px-6">
      <dt className="text-[15px] text-slate-500">{label}</dt>
      <dd className="break-words text-[16px] font-medium text-slate-900">{children ?? '-'}</dd>
    </div>
  )
}
