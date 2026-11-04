import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { changeVehicleStatus, getMyVehicles, registerVehicle, verifyVehicle } from '../../api/vehicleApi'
import { changeDrivable, getMe } from '../../api/userApi'
import { getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, FOCUS, Field, Input, Loading, Plate, Segment, VehicleBadge, VerifyBadge } from '../../components/common/ui'
import { DriverTitle } from '../../components/layout/DriverLayout'
import { VerifyRequired } from '../../components/verification/VerifyParts'
import { VEHICLE_STATUS, VEHICLE_TYPES, dateTime, fullDate, num } from '../../utils/format'

// 기사: 운행 가능 토글 + 차량 등록/상태 변경/재검증 + 내 정보 (인증 상태 포함)
// 차량 등록은 기사 인증 승인 후만 (서버도 403). 명의: USER = 내 명의, COMPANY = 운송사 명의
const WORK_TYPE_LABEL = { DIRECT: '직영', JIIP: '지입', INDIVIDUAL: '개인', MIXED: '혼합' }
const EMPTY = { plateNumber: '', vehicleType: 'CARGO', tonnage: '1' }
const TONNAGES = ['1', '1.4', '2.5', '3.5', '5', '8', '11', '25']
const STATUS_OPTIONS = Object.entries(VEHICLE_STATUS).map(([value, s]) => ({ value, label: s.label }))

export default function VehiclesPage() {
  const [me, setMe] = useState(null)
  const [verification, setVerification] = useState(null)
  const [vehicles, setVehicles] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [verifyingId, setVerifyingId] = useState(null)
  // 차량 등록 결과는 등록 폼 안(버튼 바로 위)에 표시: { ok, plate, message }
  const [registerResult, setRegisterResult] = useState(null)
  const editForm = (patch) => { setForm((f) => ({ ...f, ...patch })); setRegisterResult(null) }

  // 내 정보 + 내 차량 불러오기
  const load = async () => {
    try {
      const [meRes, vehicleRes, verifyRes] = await Promise.all([getMe(), getMyVehicles(), getMyVerification()])
      setMe(meRes.data)
      setVehicles(vehicleRes.data)
      setVerification(verifyRes.data)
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
    setRegisterResult(null)
    setBusy(true)
    const plate = form.plateNumber.trim()
    try {
      const res = await registerVehicle({ ...form, plateNumber: plate })
      const v = res.data
      setForm(EMPTY)
      await load()
      setRegisterResult({ ok: true, plate, message: v?.ownerType === 'COMPANY' ? `${v.ownerCompanyName ?? '운송사'} 명의로 등록되고 나에게 배정됐어요.` : '내 명의 차량으로 등록됐어요.' })
    } catch (err) {
      setRegisterResult({ ok: false, plate, message: errorMessage(err) })
    } finally { setBusy(false) }
  }

  // 인증 기능 전에 등록한 미승인 차량 재검증 (실패 사유는 서버 문구 그대로)
  const onVerify = async (v) => {
    setError('')
    setVerifyingId(v.vehicleId)
    try {
      await verifyVehicle(v.vehicleId)
      await load()
      flash(`${v.plateNumber} 차량이 승인됐어요.`)
    } catch (err) { setError(errorMessage(err)) } finally { setVerifyingId(null) }
  }

  const onStatus = async (v, status) => {
    try { await changeVehicleStatus(v.vehicleId, status); await load() } catch (err) { setError(errorMessage(err)) }
  }

  if (!me) return error ? <Alert>{error}</Alert> : <Loading />
  const drv = me.driver
  const approved = me.verificationStatus === 'APPROVED'
  const ap = verification?.approved

  return (
    <>
      <DriverTitle title="차량 · 내 정보" />
      <div className="mb-4 space-y-2" aria-live="polite"><Alert>{error}</Alert><Alert type="success">{notice}</Alert></div>

      {/* 운행 가능: 이 화면에서 가장 자주 쓰는 스위치라 맨 위, 크게 */}
      <section className={`mb-5 flex items-center justify-between gap-4 rounded-2xl p-5 ring-1 sm:p-6 ${drv.drivable ? 'bg-indigo-700 text-white ring-indigo-700' : 'bg-white text-slate-900 ring-slate-200'}`}>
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
          <section className="rounded-2xl bg-white ring-1 ring-slate-200">
            <h2 className="flex items-baseline gap-2 px-5 pt-5 text-[17px] font-bold text-slate-900 sm:px-6">
              내 차량 <span className="text-[15px] font-semibold text-slate-500">{vehicles?.length ?? 0}대</span>
            </h2>
            {vehicles?.length === 0 && <p className="px-5 py-10 text-center text-[15px] text-slate-600 sm:px-6">등록된 차량이 없어요. {approved ? '차량 등록에서 등록해 주세요.' : '기사 인증을 마친 뒤 등록할 수 있어요.'}</p>}
            <ul className="mt-3 divide-y divide-slate-100">
              {vehicles?.map((v) => (
                <li key={v.vehicleId} className="px-5 py-4 sm:px-6">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {/* 번호판 모양 */}
                      <Plate number={v.plateNumber} />
                      <span className="text-[15px] text-slate-600">{v.vehicleTypeLabel} {num(v.tonnage, '톤')}</span>
                    </div>
                    <VehicleBadge status={v.status} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[14px] text-slate-600">
                    <span>{v.ownerType === 'COMPANY' ? `${v.ownerCompanyName ?? '운송사'} 명의` : '내 명의'}</span>
                    <VerifyBadge status={v.verificationStatus} />
                    {v.verificationStatus !== 'APPROVED' && (
                      approved ? (
                        <Button variant="outline" className="ml-auto h-9" onClick={() => onVerify(v)} disabled={verifyingId === v.vehicleId}>
                          {verifyingId === v.vehicleId ? '검증 중…' : '검증하기'}
                        </Button>
                      ) : <span className="text-[13px]">기사 인증 후 검증할 수 있어요</span>
                    )}
                  </div>
                  {v.verificationStatus !== 'APPROVED' && <p className="mt-1 text-[13px] text-slate-600">승인 전 차량으로는 요청을 수락할 수 없어요.</p>}
                  <Segment label="상태 바꾸기" value={v.status} onChange={(s) => s !== v.status && onStatus(v, s)} options={STATUS_OPTIONS} className="mt-3 [&>p]:text-[13px] [&>p]:font-medium [&>p]:text-slate-600" />
                </li>
              ))}
            </ul>
          </section>

          {/* 기사 정보 */}
          <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[17px] font-bold text-slate-900">기사 정보</h2>
              <Link to="/driver/verify" className={`rounded text-[14px] font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>{approved ? '인증 정보' : '인증하기'}</Link>
            </div>
            <dl className="mt-3 divide-y divide-slate-100 text-[15px]">
              <Row label="인증 상태"><VerifyBadge status={me.verificationStatus} /></Row>
              {approved && (
                <>
                  <Row label="일하는 방식">{WORK_TYPE_LABEL[ap?.workType]}</Row>
                  <Row label="소속 운송사">{ap?.carrierName}</Row>
                  <Row label="본인 사업체">{ap?.businessName}</Row>
                  <Row label="인증 시각">{dateTime(verification?.verifiedAt)}</Row>
                </>
              )}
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

        {/* 차량 등록 (기사 인증 후만) */}
        {!approved ? (
          <div className="lg:sticky lg:top-24 lg:self-start">
            <VerifyRequired title="기사 인증 후 차량을 등록할 수 있어요" desc="영업용(노란 번호판) 차량만 등록할 수 있어요." to="/driver/verify" />
          </div>
        ) : (
        <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 sm:p-6 lg:sticky lg:top-24 lg:self-start">
          <h2 className="text-[17px] font-bold text-slate-900">차량 등록</h2>
          <p className="mt-1 text-[13px] text-slate-600">영업용(노란 번호판)만 등록할 수 있어요. 차종 · 톤수가 등록 정보와 같아야 해요.</p>
          <form onSubmit={onRegister} className="mt-4 space-y-5">
            <Field label="차량 번호" required>
              <Input value={form.plateNumber} onChange={(e) => editForm({ plateNumber: e.target.value })} placeholder="경기12바3456" required />
            </Field>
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
            <div aria-live="polite">
              {registerResult && (
                <div className={`rounded-xl px-4 py-3 text-[14px] ring-1 ${registerResult.ok ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-rose-50 text-rose-800 ring-rose-200'}`}>
                  <p className="font-bold">{registerResult.ok ? '✅ 차량 등록 완료' : '❌ 차량 등록 실패'} · {registerResult.plate}</p>
                  <p className="mt-0.5">{registerResult.message}</p>
                </div>
              )}
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? '등록 중…' : '차량 등록하기'}</Button>
          </form>
        </section>
        )}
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
