import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { changeVehicleStatus, getMyVehicles, registerVehicle, verifyVehicle } from '../../api/vehicleApi'
import { changeDrivable, getMe } from '../../api/userApi'
import { getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, FOCUS, Field, Input, LineIcon, Loading, PageHead, Plate, Segment, VehicleBadge, VehicleTag, VerifyBadge } from '../../components/common/ui'
import { VerifyRequired } from '../../components/verification/VerifyParts'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { VEHICLE_STATUS, VEHICLE_TYPES, dateTime, fullDate, isCommercialPlate, num } from '../../utils/format'

/*
 * 기사: 차량 · 내 정보 (화주 "내 정보"와 같은 설정 화면 모양)
 * 1. 운행 상태 스위치 (가장 자주 쓰는 것, 맨 위 크게)
 * 2. 내 차량 (번호판 + 차종 아이콘 + 명의 · 승인 상태 + 상태 바꾸기, 미승인 차는 [검증하기]) / 오른쪽: 차량 등록
 * 3. 기사 정보 (인증 상태 · 일하는 방식 · 소속 + 면허 등)
 * 차량 등록은 기사 인증 승인 후만 (서버도 403). 명의: USER = 내 명의, COMPANY = 운송사 명의
 * 데이터: getMe() · getMyVehicles() · getMyVerification() / changeDrivable · registerVehicle · verifyVehicle · changeVehicleStatus 그대로
 */
const WORK_TYPE_LABEL = { DIRECT: '직영', JIIP: '지입', INDIVIDUAL: '개인', MIXED: '혼합' }
const EMPTY = { plateNumber: '', vehicleType: 'CARGO', tonnage: '1' }
const TONNAGES = ['1', '1.4', '2.5', '3.5', '5', '8', '11', '25']
const STATUS_OPTIONS = Object.entries(VEHICLE_STATUS).map(([value, s]) => ({ value, label: s.label }))
// vehicleTypeLabel(카고 · 윙바디 · 냉동탑차) → 아이콘용 코드
const TYPE_BY_LABEL = Object.fromEntries(VEHICLE_TYPES.map((t) => [t.label, t.value]))
// 번호판 모양이 다 갖춰졌는지 (경기12바3456 · 12바3456 · 123바4567). 다 입력하기 전엔 경고를 띄우지 않으려고
const PLATE_RE = /^(?:[가-힣]{2})?\d{2,3}[가-힣]\d{4}$/

export default function VehiclesPage() {
  const [me, setMe] = useState(null)
  const [verification, setVerification] = useState(null)
  const [vehicles, setVehicles] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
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
  useEffect(() => {
    let alive = true
    const first = async () => {
      try {
        const [meRes, vehicleRes, verifyRes] = await Promise.all([getMe(), getMyVehicles(), getMyVerification()])
        if (!alive) return
        setMe(meRes.data)
        setVehicles(vehicleRes.data)
        setVerification(verifyRes.data)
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

  // 인증 기능 전에 등록한 미승인 차량 재검증 (실패 사유는 서버 문구 그대로). 성공은 배지가 "승인"으로 바뀌는 것으로 충분
  const onVerify = async (v) => {
    setError('')
    setVerifyingId(v.vehicleId)
    try {
      await verifyVehicle(v.vehicleId)
      await load()
    } catch (err) { setError(errorMessage(err)) } finally { setVerifyingId(null) }
  }

  const onStatus = async (v, status) => {
    try { await changeVehicleStatus(v.vehicleId, status); await load() } catch (err) { setError(errorMessage(err)) }
  }

  if (!me) return error ? <Alert>{error}</Alert> : <Loading />
  const drv = me.driver ?? {} // 기사 정보가 비어 와도 화면이 깨지지 않게
  const usable = vehicles?.filter((v) => v.status === 'AVAILABLE' && v.verificationStatus === 'APPROVED').length ?? 0
  const approved = me.verificationStatus === 'APPROVED'
  const ap = verification?.approved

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
          <Section title="내 차량" count={`${vehicles?.length ?? 0}대`} desc="승인된 운행 가능 차량만 요청 조건에 맞춰 봐요.">
            {vehicles?.length === 0 && (
              <p className="px-6 py-10 text-center text-[15px] text-slate-600">
                등록된 차량이 없어요. {approved ? '차량 등록에서 추가해 주세요.' : '기사 인증을 마친 뒤 등록할 수 있어요.'}
              </p>
            )}
            <ul className="divide-y divide-slate-100">
              {vehicles?.map((v) => (
                <li key={v.vehicleId} className="px-5 py-4 sm:px-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {/* 번호판 모양 */}
                      <Plate number={v.plateNumber} />
                      <VehicleTag type={TYPE_BY_LABEL[v.vehicleTypeLabel]} label={v.vehicleTypeLabel} ton={num(v.tonnage, '톤')} />
                    </div>
                    <VehicleBadge status={v.status} />
                  </div>
                  {/* 명의 · 승인 상태 (미승인 차는 수락에 못 씀) */}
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
                  <Segment label="상태 바꾸기" value={v.status} onChange={(s) => s !== v.status && onStatus(v, s)} options={STATUS_OPTIONS} className="mt-3 [&>p]:text-[13px] [&>p]:font-medium [&>p]:text-slate-500" />
                </li>
              ))}
            </ul>
          </Section>

          {/* 3. 기사 정보 */}
          <Section
            title="기사 정보"
            desc="바꿔야 하면 고객센터로 문의해 주세요."
            action={
              <Link to="/driver/verify" className={`inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-semibold ${approved ? 'text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50' : 'bg-indigo-700 text-white hover:bg-indigo-800'} ${FOCUS}`}>
                {approved ? '인증 정보' : '인증하기'}
              </Link>
            }
          >
            <dl>
              <Row label="인증 상태"><VerifyBadge status={me.verificationStatus} /></Row>
              {approved && (
                <>
                  <Row label="일하는 방식">{WORK_TYPE_LABEL[ap?.workType]}</Row>
                  <Row label="소속 운송사">{ap?.carrierName}</Row>
                  <Row label="본인 사업체">{ap?.businessName}</Row>
                  <Row label="인증 시각"><span className="tabular-nums">{dateTime(verification?.verifiedAt)}</span></Row>
                </>
              )}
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

        {/* 차량 등록 (기사 인증 후만) */}
        {!approved ? (
          <div className="lg:sticky lg:top-8 lg:self-start">
            <VerifyRequired title="기사 인증 후 차량을 등록할 수 있어요" desc="영업용(노란 번호판) 차량만 등록할 수 있어요." to="/driver/verify" />
          </div>
        ) : (
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:sticky lg:top-8 lg:self-start">
          <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
            <h2 className="text-[17px] font-bold text-slate-900">차량 등록</h2>
            <p className="mt-0.5 text-[14px] text-slate-500">영업용(노란 번호판)만 등록할 수 있어요. 차종 · 톤수가 등록 정보와 같아야 해요.</p>
          </div>
          <form onSubmit={onRegister} className="space-y-5 px-5 py-5 sm:px-6">
            <Field label="차량 번호" required>
              <Input value={form.plateNumber} onChange={(e) => editForm({ plateNumber: e.target.value })} placeholder="경기12바3456" required />
            </Field>
            <PlatePreview value={form.plateNumber} />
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
                <div className={`rounded-lg border px-4 py-3 text-[14px] ${registerResult.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
                  <p className="font-bold">{registerResult.ok ? '등록 완료' : '등록 실패'} · <span className="tabular-nums">{registerResult.plate}</span></p>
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

/** 설정 섹션: 제목(+개수) · 설명 줄 + 내용 */
function Section({ title, count, desc, action, children }) {
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div>
          <h2 className="flex items-baseline gap-2 text-[17px] font-bold text-slate-900">{title}{count && <span className="text-[15px] font-semibold text-slate-500">{count}</span>}</h2>
          {desc && <p className="mt-0.5 text-[14px] text-slate-500">{desc}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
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

/** 입력 중인 번호판 미리보기: 영업용(바 · 사 · 아 · 자 · 배)이면 노란 번호판. 등록 가능 여부의 최종 판단은 서버 */
function PlatePreview({ value }) {
  const plate = value.replace(/\s/g, '')
  if (!plate) return null
  const complete = PLATE_RE.test(plate)
  const commercial = isCommercialPlate(plate)
  return (
    <div className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-2" aria-live="polite">
      <Plate number={plate} />
      <p className={`text-[13px] ${complete && !commercial ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>
        {!complete ? '예) 경기12바3456 처럼 끝까지 넣어 주세요.' : commercial ? '영업용 번호판이에요.' : '자가용 번호판이에요. 영업용(바 · 사 · 아 · 자)만 등록돼요.'}
      </p>
    </div>
  )
}
