import { useEffect, useState } from 'react'
import { changeVehicleStatus, getMyVehicles, registerVehicle } from '../../api/vehicleApi'
import { changeDrivable, getMe } from '../../api/userApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Card, Field, InfoRow, Input, Loading, PageTitle, Select, VehicleBadge } from '../../components/common/ui'
import { VEHICLE_STATUS, VEHICLE_TYPES, fullDate, num } from '../../utils/format'

// 기사: 운행 가능 토글 + 차량 등록/상태 변경 + 내 정보
const EMPTY = { plateNumber: '', vehicleType: 'CARGO', tonnage: '1' }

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
  useEffect(() => { load() }, [])

  const flash = (msg) => { setNotice(msg); setTimeout(() => setNotice(''), 2500) }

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
      <PageTitle title="차량 · 내 정보" />
      <div className="mb-4 space-y-2"><Alert>{error}</Alert><Alert type="success">{notice}</Alert></div>

      {/* 운행 가능 토글 */}
      <Card className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-bold">운행 가능 상태</p>
          <p className="text-sm text-slate-500">끄면 새 요청을 수락할 수 없어요. 쉬는 날엔 꺼 두세요.</p>
        </div>
        <button onClick={onToggle} role="switch" aria-checked={drv.drivable}
          className={`relative h-8 w-14 rounded-full transition-colors motion-reduce:transition-none ${drv.drivable ? 'bg-indigo-600' : 'bg-slate-300'}`}>
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${drv.drivable ? 'left-7' : 'left-1'}`} />
        </button>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card className="p-0">
            <h2 className="border-b border-slate-100 px-5 py-4 font-bold">내 차량 {vehicles && <span className="text-slate-500">{vehicles.length}</span>}</h2>
            {vehicles?.length === 0 && <p className="px-5 py-10 text-center text-sm text-slate-500">등록된 차량이 없어요. 오른쪽에서 등록해 주세요.</p>}
            <div className="divide-y divide-slate-100">
              {vehicles?.map((v) => (
                <div key={v.vehicleId} className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-indigo-50 text-indigo-700">
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M3 7h13v10H3zM16 10h4l1 3v4h-5" /></svg>
                  </div>
                  <div className="flex-1">
                    <p className="font-bold">{v.plateNumber}</p>
                    <p className="text-sm text-slate-500">{v.vehicleTypeLabel} · {num(v.tonnage, '톤')}</p>
                  </div>
                  <VehicleBadge status={v.status} />
                  <div className="w-32">
                    <Select value={v.status} onChange={(e) => onStatus(v, e.target.value)} aria-label="차량 상태">
                      {Object.entries(VEHICLE_STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
                    </Select>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="mb-2 font-bold">기사 정보</h2>
            <div className="divide-y divide-slate-100">
              <InfoRow label="이름">{me.name}</InfoRow>
              <InfoRow label="이메일">{me.email}</InfoRow>
              <InfoRow label="연락처">{me.phone}</InfoRow>
              <InfoRow label="면허 번호">{drv.licenseNumber}</InfoRow>
              <InfoRow label="면허 만료일">{fullDate(drv.licenseExpiryDate)}</InfoRow>
              <InfoRow label="주 활동 지역">{drv.mainLocation}</InfoRow>
              <InfoRow label="선호 시간">{drv.preferredStartTime ? `${drv.preferredStartTime.slice(0, 5)} ~ ${drv.preferredEndTime?.slice(0, 5) ?? ''}` : '-'}</InfoRow>
            </div>
          </Card>
        </div>

        <Card className="lg:self-start">
          <h2 className="mb-4 font-bold">차량 등록</h2>
          <form onSubmit={onRegister} className="space-y-4">
            <Field label="차량 번호" required><Input value={form.plateNumber} onChange={(e) => setForm({ ...form, plateNumber: e.target.value })} placeholder="12가3456" required /></Field>
            <Field label="차종" required>
              <Select value={form.vehicleType} onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}>
                {VEHICLE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Select>
            </Field>
            <Field label="적재 톤수" required>
              <Select value={form.tonnage} onChange={(e) => setForm({ ...form, tonnage: e.target.value })}>
                {['1', '1.4', '2.5', '3.5', '5', '8', '11', '25'].map((t) => <option key={t} value={t}>{t}톤</option>)}
              </Select>
            </Field>
            <Button type="submit" className="w-full" disabled={busy}>{busy ? '등록 중…' : '등록하기'}</Button>
          </form>
        </Card>
      </div>
    </>
  )
}
