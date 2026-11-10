import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { changeVehicleStatus, getMyVehicles, verifyVehicle } from '../../api/vehicleApi'
import { getMe } from '../../api/userApi'
import { getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, FOCUS, InfoRow, LineIcon, Loading, PageHead, Plate, Segment, Tabs, VehicleBadge, VehicleTag, VerifyBadge } from '../../components/common/ui'
import { DRIVER_ICON } from '../../utils/driverIcons'
import VehicleScene from '../../components/trucks/VehicleScene'
import PasswordChangeSection from '../../components/account/PasswordChangeSection'
import ProfileEditSection from '../../components/account/ProfileEditSection'
import WithdrawSection from '../../components/account/WithdrawSection'
import { useVehicleRuns } from '../../components/driver/useVehicleRuns'
import VehicleDetailsRow from '../../components/driver/VehicleDetailsRow'
import { needsReverify, useLayoutMe } from '../../components/verification/useLayoutMe'
import { VEHICLE_STATUS, VEHICLE_TYPES, dateTime, fullDate, num, shortAddr, won } from '../../utils/format'

/*
 * 기사: 차량 · 내 정보 — 한 화면에 다 늘어놓지 않게
 * 운행 상태 스위치는 요청 찾기(/driver/open) 맨 위로 옮김 — 지원하는 곳에서 바로 켜고 끔
 * 탭 [내 차량 | 기사 정보] (주소 ?tab=info 로 기억 → 새로고침 · 뒤로가기에도 유지)
 * 차량 등록은 따로 화면(/driver/vehicles/new) — 머리 오른쪽 · 내 차량 탭의 [+ 차량 등록]
 * 등록하고 돌아오면 그 차량 줄에 "방금 등록" 표시 (location.state.added)
 * 차량마다 리프트 · 적재함 크기 한 줄 + [수정] (VehicleDetailsRow, P3-7)
 * 데이터: getMe() · getMyVehicles() · getMyVerification() / changeDrivable · verifyVehicle · changeVehicleStatus 그대로
 */
const WORK_TYPE_LABEL = { DIRECT: '직영', JIIP: '지입', INDIVIDUAL: '개인', MIXED: '혼합' }
const STATUS_OPTIONS = Object.entries(VEHICLE_STATUS).map(([value, s]) => ({ value, label: s.label }))
// vehicleTypeLabel(카고 · 윙바디 · 냉동탑차) → 아이콘용 코드
const TYPE_BY_LABEL = Object.fromEntries(VEHICLE_TYPES.map((t) => [t.label, t.value]))
/** 이 차 운행 기록: 지금 운행 중(있으면) · 이번 달 건수 · 운송비 · 마지막 운행 */
function VehicleRuns({ runs, plate }) {
  if (!runs) return <p className="text-right text-[13px] text-slate-400">운행 기록 불러오는 중…</p>
  if (runs.failed) return <p className="text-right text-[13px] text-slate-400">운행 기록을 불러오지 못했어요</p>
  const r = runs.byPlate[plate]
  const month = r?.month ?? { n: 0, fee: 0 }
  return (
    <div className="w-[260px] rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
      {r?.now && (
        <Link to="/driver/ongoing" className={`-mx-1 mb-2.5 flex items-center gap-2 rounded-md bg-indigo-700 px-2.5 py-1.5 text-[13px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>
          <span className="relative flex h-2 w-2"><span className="absolute inset-0 animate-ping rounded-full bg-white/70 motion-reduce:hidden" /><span className="relative h-2 w-2 rounded-full bg-white" /></span>
          <span className="truncate">지금 운행 중 · {shortAddr(r.now.pickupAddress)} → {shortAddr(r.now.deliveryAddress)}</span>
        </Link>
      )}
      <p className="text-[12.5px] font-semibold text-slate-500">{runs.m}월 이 차로 완료</p>
      <p className="mt-0.5 flex items-baseline justify-between gap-3">
        <b className="text-[20px] font-bold tabular-nums text-slate-900">{month.n}<span className="ml-0.5 text-[14px] font-semibold text-slate-500">건</span></b>
        <b className="text-[18px] font-bold tabular-nums tracking-tight text-slate-900">{won(month.fee)}</b>
      </p>
      <p className="mt-2 border-t border-slate-200 pt-2 text-[13px] text-slate-600">
        {r?.last ? (
          <>마지막 운행 <b className="font-semibold tabular-nums text-slate-800">{dateTime(r.last.deliveredAt).split(' ')[0]}</b> · {shortAddr(r.last.pickupAddress)} → {shortAddr(r.last.deliveryAddress)}</>
        ) : '아직 이 차로 완료한 운행이 없어요'}
      </p>
      {runs.capped && <p className="mt-1 text-[12px] text-slate-400">최근 완료 50건 기준</p>}
    </div>
  )
}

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
  const { reloadMe } = useLayoutMe()
  const runs = useVehicleRuns() // 차량별 이번 달 운행 · 마지막 운행 · 지금 운행 (오른쪽 칸)

  // 내 정보 + 내 차량 불러오기
  // 내 정보 + 내 차량 불러오기 (바꾼 뒤 다시)
  const load = async () => {
    try {
      const [meRes, vehicleRes, verifyRes] = await Promise.all([getMe(), getMyVehicles(), getMyVerification()])
      setMe(meRes.data)
      setVehicles(Array.isArray(vehicleRes.data) ? vehicleRes.data : [])
      setVerification(verifyRes.data)
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  // 처음 불러오기: 효과 안에서 직접 부르면 lint(set-state-in-effect)에 걸려서 같은 내용을 then 체인으로 (떠난 뒤 온 응답은 버림)
  useEffect(() => {
    let alive = true
    Promise.all([getMe(), getMyVehicles(), getMyVerification()])
      .then(([meRes, vehicleRes, verifyRes]) => {
        if (!alive) return
        setMe(meRes.data)
        setVehicles(Array.isArray(vehicleRes.data) ? vehicleRes.data : [])
        setVerification(verifyRes.data)
      })
      .catch((err) => alive && setError(errorMessage(err)))
    return () => { alive = false }
  }, [])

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
  const reverify = needsReverify(me) // 승인은 그대로, 본인인증만 풀림
  const ap = verification?.approved
  const registerBtn = approved && (
    <Link to="/driver/vehicles/new" className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>
      {PLUS} 차량 등록
    </Link>
  )

  return (
    <>
      <PageHead icon={<LineIcon d={DRIVER_ICON.me} />} group="내 정보" title="차량 · 내 정보" desc="승인된 운행 가능 차량이 있어야 공고에 지원할 수 있어요. 운행 상태는 요청 찾기에서 켜요." right={<span className="hidden sm:block">{registerBtn}</span>} />
      <div className="mb-4" aria-live="polite"><Alert>{error}</Alert></div>

      {/* 탭: 내 차량 | 기사 정보 (운행 상태 스위치는 요청 찾기 맨 위로 옮김) */}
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
                  <div className="md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center md:gap-6">
                  <div className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-3 md:justify-start">
                    <div className="flex items-center gap-3">
                      {/* 번호판 모양 */}
                      <Plate number={v.plateNumber} />
                      <VehicleTag type={TYPE_BY_LABEL[v.vehicleTypeLabel]} label={v.vehicleTypeLabel} ton={num(v.tonnage, '톤')} />
                    </div>
                    <span className="flex items-center gap-2 md:hidden">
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
                  </div>
                  {/* 가운데: 상태 그림 + 한 줄 설명 (태블릿 이상) */}
                  <div className="hidden flex-col items-center md:flex">
                    <VehicleScene status={v.status} type={v.vehicleType ?? TYPE_BY_LABEL[v.vehicleTypeLabel]} approved={v.verificationStatus === 'APPROVED'} />
                  </div>
                  {/* 오른쪽: 이 차 운행 기록 (상태 배지는 가운데 그림 설명과 겹쳐서 PC에서는 뺌, 휴대폰은 위 줄에 그대로) */}
                  <div className="hidden min-w-0 justify-self-end md:block">
                    {added?.plate === v.plateNumber && <p className="mb-2 text-right"><span className="inline-flex h-6 items-center rounded-md bg-slate-900 px-2 text-[12.5px] font-semibold leading-none text-white">방금 등록</span></p>}
                    <VehicleRuns runs={runs} plate={v.plateNumber} />
                  </div>
                  </div>
                  {v.verificationStatus !== 'APPROVED' && <p className="mt-1 text-[13px] text-slate-600">승인 전 차량으로는 요청을 수락할 수 없어요.</p>}
                  {/* 리프트 · 적재함 크기 (P3-7) — 승인 여부와 상관없이 고칠 수 있음 */}
                  <VehicleDetailsRow vehicle={v} onSaved={load} />

                  <Segment label="상태 바꾸기" manual value={v.status} onChange={(s) => s !== v.status && onStatus(v, s)} options={STATUS_OPTIONS} className="mt-3 [&>p]:text-[13px] [&>p]:font-medium [&>p]:text-slate-500" />
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div role="tabpanel" aria-label="기사 정보">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3 sm:px-6">
              <p className="text-[14px] text-slate-500">면허 · 소속 정보를 바꿔야 하면 고객센터로 문의해 주세요.</p>
              <Link to="/driver/verify" className={`inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-semibold ${approved && !reverify ? 'text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50' : 'bg-indigo-700 text-white hover:bg-indigo-800'} ${FOCUS}`}>
                {reverify ? '본인인증 다시 하기' : approved ? '인증 정보' : '인증하기'}
              </Link>
            </div>
            <dl>
              <InfoRow label="인증 상태"><VerifyBadge status={me.verificationStatus} /></InfoRow>
              <InfoRow label="본인인증">{me.phoneVerified ? '완료' : reverify ? '미완료 · 이름이나 연락처가 바뀌어서 다시 해야 해요' : '미완료'}</InfoRow>
              {approved && (
                <>
                  <InfoRow label="일하는 방식">{WORK_TYPE_LABEL[ap?.workType]}</InfoRow>
                  <InfoRow label="소속 운송사">{ap?.carrierName}</InfoRow>
                  <InfoRow label="본인 사업체">{ap?.businessName}</InfoRow>
                  <InfoRow label="인증 시각"><span className="tabular-nums">{dateTime(verification?.verifiedAt)}</span></InfoRow>
                </>
              )}
              <InfoRow label="이름">{me.name}</InfoRow>
              <InfoRow label="이메일">{me.email}</InfoRow>
              <InfoRow label="연락처"><span className="tabular-nums">{me.phone}</span></InfoRow>
              <InfoRow label="면허 번호"><span className="tabular-nums">{drv.licenseNumber}</span></InfoRow>
              <InfoRow label="면허 만료일"><span className="tabular-nums">{fullDate(drv.licenseExpiryDate)}</span></InfoRow>
              <InfoRow label="주 활동 지역">{drv.mainLocation}</InfoRow>
              <InfoRow label="선호 시간"><span className="tabular-nums">{drv.preferredStartTime ? `${drv.preferredStartTime.slice(0, 5)} ~ ${drv.preferredEndTime?.slice(0, 5) ?? ''}` : '-'}</span></InfoRow>
            </dl>
            {/* 저장 뒤 레이아웃의 내 정보도 다시 → 본인인증이 풀렸으면 맨 위 안내 띠가 바로 뜸 */}
            <ProfileEditSection me={me} onSaved={(next) => { setMe(next); reloadMe() }} nameLocked={drv.verificationStatus === 'APPROVED'} pad="px-5 sm:px-6" />
            <PasswordChangeSection pad="px-5 sm:px-6" />
            <WithdrawSection pad="px-5 sm:px-6" />
          </div>
        )}
      </section>
    </>
  )
}
