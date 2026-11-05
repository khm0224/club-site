import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { changeVehicleStatus, getMyVehicles, verifyVehicle } from '../../api/vehicleApi'
import { changeDrivable, getMe } from '../../api/userApi'
import { getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, FOCUS, LineIcon, Loading, PageHead, Plate, Segment, Tabs, VehicleBadge, VehicleTag, VerifyBadge } from '../../components/common/ui'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { VEHICLE_STATUS, VEHICLE_TYPES, dateTime, fullDate, num } from '../../utils/format'

/*
 * 기사: 차량 · 내 정보 — 한 화면에 다 늘어놓지 않게
 * 맨 위: 운행 상태 스위치 (가장 자주 쓰는 것)
 * 그 아래: 탭 [내 차량 | 기사 정보] (주소 ?tab=info 로 기억 → 새로고침 · 뒤로가기에도 유지)
 * 차량 등록은 따로 화면(/driver/vehicles/new) — 머리 오른쪽 · 내 차량 탭의 [+ 차량 등록]
 * 등록하고 돌아오면 그 차량 줄에 "방금 등록" 표시 (location.state.added)
 * 데이터: getMe() · getMyVehicles() · getMyVerification() / changeDrivable · verifyVehicle · changeVehicleStatus 그대로
 */
const WORK_TYPE_LABEL = { DIRECT: '직영', JIIP: '지입', INDIVIDUAL: '개인', MIXED: '혼합' }
const STATUS_OPTIONS = Object.entries(VEHICLE_STATUS).map(([value, s]) => ({ value, label: s.label }))
// vehicleTypeLabel(카고 · 윙바디 · 냉동탑차) → 아이콘용 코드
const TYPE_BY_LABEL = Object.fromEntries(VEHICLE_TYPES.map((t) => [t.label, t.value]))
const PLUS = <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>

export default function VehiclesPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'info' ? 'info' : 'vehicles'
  const added = useLocation().state?.added ?? null // 등록 화면에서 돌아올 때 { plate, message }
  const [me, setMe] = useState(null)
  const [verification, setVerification] = useState(null)
  const [vehicles, setVehicles] = useState(null)
  const [error, setError] = useState('')
  const [verifyingId, setVerifyingId] = useState(null)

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
    const next = !me.driver?.drivable
    try { await changeDrivable(next); await load() } catch (err) { setError(errorMessage(err)) }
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
  const registerBtn = approved && (
    <Link to="/driver/vehicles/new" className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>
      {PLUS} 차량 등록
    </Link>
  )

  return (
    <>
      <PageHead icon={<LineIcon d={DRIVER_ICON.me} />} group="내 정보" title="차량 · 내 정보" desc="운행 상태를 켜고, 승인된 차량이 있어야 요청을 수락할 수 있어요." right={<span className="hidden sm:block">{registerBtn}</span>} />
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

      {/* 2. 탭: 내 차량 | 기사 정보 */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <Tabs
          inCard
          label="차량 · 내 정보"
          items={[{ value: 'vehicles', label: '내 차량', count: vehicles?.length ?? 0 }, { value: 'info', label: '기사 정보' }]}
          value={tab}
          onChange={(v) => setParams(v === 'info' ? { tab: 'info' } : {}, { replace: true })}
        />

        {tab === 'vehicles' ? (
          <div role="tabpanel" aria-label="내 차량">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3 sm:px-6">
              <p className="text-[14px] text-slate-500">승인된 운행 가능 차량만 요청 조건에 맞춰 봐요. 운행 가능 <b className="font-semibold text-slate-800">{usable}대</b></p>
              {vehicles?.length > 0 && <span className="sm:hidden">{registerBtn}</span>}
            </div>
            {vehicles?.length === 0 && (
              <div className="px-6 py-12 text-center">
                <p className="text-[16px] font-semibold text-slate-700">등록된 차량이 없어요</p>
                <p className="mt-1 text-[14px] text-slate-500">{approved ? '영업용(노란 번호판) 차량을 등록해 주세요.' : '기사 인증을 마친 뒤 등록할 수 있어요.'}</p>
                {approved && <Link to="/driver/vehicles/new" className={`mt-5 inline-flex h-11 items-center gap-1.5 rounded-lg bg-indigo-700 px-5 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>{PLUS} 차량 등록</Link>}
              </div>
            )}
            <ul className="divide-y divide-slate-100">
              {vehicles?.map((v) => (
                <li key={v.vehicleId} className={`px-5 py-4 sm:px-6 ${added?.plate === v.plateNumber ? 'bg-emerald-50/50' : ''}`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {/* 번호판 모양 */}
                      <Plate number={v.plateNumber} />
                      <VehicleTag type={TYPE_BY_LABEL[v.vehicleTypeLabel]} label={v.vehicleTypeLabel} ton={num(v.tonnage, '톤')} />
                    </div>
                    <span className="flex items-center gap-2">
                      {added?.plate === v.plateNumber && <span className="inline-flex h-6 items-center rounded-md bg-slate-900 px-2 text-[12.5px] font-semibold leading-none text-white">방금 등록</span>}
                      <VehicleBadge status={v.status} />
                    </span>
                  </div>
                  {/* 명의 · 승인 상태 (미승인 차는 수락에 못 씀) */}
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px] text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-slate-400" aria-hidden="true">
                        <path d={v.ownerType === 'COMPANY' ? 'M4 21V7l8-4 8 4v14M9 21v-5h6v5M8 10h.01M12 10h.01M16 10h.01' : 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0'} />
                      </svg>
                      <b className="font-semibold text-slate-900">{v.ownerType === 'COMPANY' ? v.ownerCompanyName ?? '운송사' : '내'}</b> 명의
                    </span>
                    <span className="h-3.5 w-px bg-slate-200" aria-hidden="true" />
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
          </div>
        ) : (
          <div role="tabpanel" aria-label="기사 정보">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3 sm:px-6">
              <p className="text-[14px] text-slate-500">바꿔야 하면 고객센터로 문의해 주세요.</p>
              <Link to="/driver/verify" className={`inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-semibold ${approved ? 'text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50' : 'bg-indigo-700 text-white hover:bg-indigo-800'} ${FOCUS}`}>
                {approved ? '인증 정보' : '인증하기'}
              </Link>
            </div>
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
          </div>
        )}
      </section>
    </>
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

