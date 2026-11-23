import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { changeVehicleStatus, getMyVehicles, verifyVehicle } from '../../api/vehicleApi'
import { getMe } from '../../api/userApi'
import { getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Empty, InfoRow, Loading, Plate, VehicleIcon } from '../../components/common/ui'
import { Icon } from '../../components/common/consoleIcons'
import { useConfirm } from '../../components/common/useConfirm'
import { useSuspension } from '../../components/report/useSuspension'
import VehicleScene from '../../components/trucks/VehicleScene'
import PasswordChangeSection from '../../components/account/PasswordChangeSection'
import ProfileEditSection from '../../components/account/ProfileEditSection'
import WithdrawSection from '../../components/account/WithdrawSection'
import { useVehicleRuns } from '../../components/driver/useVehicleRuns'
import VehicleDetailsRow from '../../components/driver/VehicleDetailsRow'
import { needsReverify, useLayoutMe } from '../../components/verification/useLayoutMe'
import { VEHICLE_STATUS, VEHICLE_TYPES, VERIFY_STATUS, dateTime, fullDate, num, shortAddr, won } from '../../utils/format'
import ProfileImageSection from '../../components/driver/ProfileImageSection'
import FilterBar from './trip-row/FilterBar'
import StatusBox from './trip-row/StatusBox'
import TripButton from './trip-row/TripButton'
import TripHead from './trip-row/TripHead'
import { BTN_GO, BTN_PRIMARY } from './trip-row/tripStyle'

/*
 * 기사: 차량 · 내 정보 — 한 화면에 다 늘어놓지 않게
 * 운행 상태 스위치는 요청 찾기(/driver/open) 맨 위로 옮김 — 지원하는 곳에서 바로 켜고 끔
 * 탭 [내 차량 | 기사 정보] (주소 ?tab=info 로 기억 → 새로고침 · 뒤로가기에도 유지)
 * 차량 등록은 따로 화면(/driver/vehicles/new) — 머리 오른쪽 · 내 차량 탭의 [+ 차량 등록]
 * 등록하고 돌아오면 그 차량 줄에 "방금 등록" 표시 (location.state.added → 이번 방문에만, 새로고침하면 사라짐)
 * 데이터: getMe() · getMyVehicles() · getMyVerification() / verifyVehicle · changeVehicleStatus
 *   처음: 내 정보 + 차량은 꼭 필요, 인증 정보는 실패해도 화면은 그림(해당 줄 "-")
 *   처음 실패 → 오류 + 다시 불러오기. 검증 · 상태 바꾼 뒤엔 차량만 다시 (실패해도 조용히)
 *   검증 · 상태 바꾸기 실패는 그 차량 줄 안에, 맨 위 오류는 불러오기 실패만
 * 차량마다 리프트 · 적재함 크기 한 줄 + [수정] (VehicleDetailsRow, P3-7)
 * 모양 (D-08, 작은모양_통일 규칙): 운송 화면과 같은 머리(TripHead) · 탭 = FilterBar · 목록 = 1px 검정 판 + neutral 괘선
 *   상태 = StatusBox 5색 (운행 가능 go · 정비 중 wait · 운행 중지 off / 인증 완료 done · 인증 전 · 미승인 wait · 거절 · 정지 bad)
 *   버튼 48px 네모, 차량 상태 바꾸기 = FilterBar(고르는 즉시 저장이라 manual), 움직임 없음 (VehicleScene tone="console")
 */
const WORK_TYPE_LABEL = { DIRECT: '직영', JIIP: '지입', INDIVIDUAL: '개인', MIXED: '혼합' }
const STATUS_OPTIONS = Object.entries(VEHICLE_STATUS).map(([value, s]) => ({ value, label: s.label }))
// vehicleTypeLabel(카고 · 윙바디 · 냉동탑차) → 아이콘용 코드
const TYPE_BY_LABEL = Object.fromEntries(VEHICLE_TYPES.map((t) => [t.label, t.value]))
const toList = (data) => (Array.isArray(data) ? data : [])
const VEHICLE_TONE = { AVAILABLE: 'go', MAINTENANCE: 'wait', INACTIVE: 'off' }
const VERIFY_TONE = { APPROVED: 'done', NOT_SUBMITTED: 'wait', NOT_APPROVED: 'wait', REJECTED: 'bad', SUSPENDED: 'bad' }
const VehicleStatus = ({ status }) => <StatusBox tone={VEHICLE_TONE[status] ?? 'off'}>{VEHICLE_STATUS[status]?.label ?? status ?? '-'}</StatusBox>
const VerifyStatus = ({ status }) => <StatusBox tone={VERIFY_TONE[status] ?? 'off'}>{VERIFY_STATUS[status]?.label ?? status ?? '-'}</StatusBox>
// 판: 휴대폰은 화면 끝까지 위아래 선만, 640px 이상은 1px 검정 테두리 (TripPanel 과 같음)
const PANEL = '-mx-4 rounded-none border-y border-neutral-900 bg-white sm:mx-0 sm:border'

/** 이 차 운행 기록: 지금 운행 중(있으면) · 이번 달 건수 · 운송비 · 마지막 운행 (움직임 없음) */
function VehicleRuns({ runs, plate }) {
  if (!runs) return <p className="text-right text-[15px] font-bold text-neutral-600">운행 기록 불러오는 중…</p>
  if (runs.failed) return <p className="text-right text-[15px] font-bold text-neutral-600">운행 기록을 불러오지 못했어요</p>
  const r = runs.byPlate[plate]
  const month = r?.month ?? { n: 0, fee: 0 }
  return (
    <div className="w-[260px] border-l border-neutral-300 py-1 pl-5">
      {r?.now && (
        <Link to="/driver/ongoing" className={`${BTN_GO} mb-3 w-full justify-between px-3 text-[15px]`}>
          <span className="truncate"><b className="font-extrabold text-blue-700">지금 운행 중</b> · {shortAddr(r.now.pickupAddress)} → {shortAddr(r.now.deliveryAddress)}</span>
          <Icon name="right" size={16} />
        </Link>
      )}
      <p className="text-[15px] font-bold leading-[22px] text-neutral-600">{runs.m}월 이 차로 완료</p>
      <p className="mt-0.5 flex items-baseline justify-between gap-3">
        <b className="text-[22px] font-black tabular-nums text-neutral-900">{month.n}<span className="ml-0.5 text-[16px] font-extrabold text-neutral-600">건</span></b>
        <b className="text-[20px] font-black tabular-nums text-neutral-900">{won(month.fee)}</b>
      </p>
      <p className="mt-2 border-t border-neutral-300 pt-2 text-[15px] font-semibold leading-[22px] text-neutral-700">
        {r?.last ? (
          <>마지막 운행 <b className="font-extrabold tabular-nums text-neutral-900">{dateTime(r.last.deliveredAt).split(' ')[0]}</b> · {shortAddr(r.last.pickupAddress)} → {shortAddr(r.last.deliveryAddress)}</>
        ) : '아직 이 차로 완료한 운행이 없어요'}
      </p>
      {runs.capped && <p className="mt-1 text-[14px] font-semibold text-neutral-600">최근 완료 50건 기준</p>}
    </div>
  )
}

export default function VehiclesPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'info' ? 'info' : 'vehicles'
  const location = useLocation()
  const navigate = useNavigate()
  // 등록 화면에서 돌아올 때 { plate, message } — 이번 방문 동안만 기억 (주소의 state 는 아래에서 지움)
  const [added] = useState(() => location.state?.added ?? null)
  const announceAdded = useRef(added?.message ?? '') // 처음 불러온 뒤 한 번 읽어 줌
  const [me, setMe] = useState(null)
  const [verification, setVerification] = useState(null)
  const [vehicles, setVehicles] = useState(null)
  const [loadError, setLoadError] = useState('') // 처음 불러오기 실패만 (맨 위)
  const [retrying, setRetrying] = useState(false)
  const [rowError, setRowError] = useState(null) // { id, msg } 검증 · 상태 바꾸기 실패 → 그 차량 줄 안에
  const [statusMsg, setStatusMsg] = useState('') // 화면 낭독기 상태 줄
  const [verifyingId, setVerifyingId] = useState(null)
  const [savingId, setSavingId] = useState(null)
  const [focusHead, setFocusHead] = useState(0)
  const [confirm, confirmDialog] = useConfirm({ tone: 'console' }) // 기사 화면 확인 판 (규칙 11)
  const seqRef = useRef(0) // 요청 번호: 가장 마지막 요청의 응답만 화면에 씀
  const aliveRef = useRef(true)
  const savingRef = useRef(null) // 상태 저장이 겹치지 않게 (확인 판을 기다리는 동안 포함)
  const headRef = useRef(null)
  const runs = useVehicleRuns(tab === 'vehicles') // 차량별 이번 달 운행 · 마지막 운행 · 지금 운행 (오른쪽 칸)
  const { reloadMe } = useLayoutMe()
  const suspension = useSuspension() // 일시 정지 중이면 차량 카드 설명을 "지원 불가"로 (M5)
  // 내 정보 저장 뒤: 이 화면 값 바꾸고 레이아웃의 내 정보도 다시 → 본인인증이 풀렸으면 맨 위 안내 띠가 바로 뜸
  const onProfileSaved = (next) => { setMe(next); reloadMe() }

  // 처음 · 다시 불러오기: 내 정보 + 차량(필수) + 인증 정보(실패해도 됨). 반환: 성공 여부
  const fetchAll = useCallback(async () => {
    const seq = ++seqRef.current
    const [meRes, vehicleRes, verifyRes] = await Promise.allSettled([getMe(), getMyVehicles(), getMyVerification()])
    if (!aliveRef.current || seq !== seqRef.current) return false
    const failed = [meRes, vehicleRes].find((r) => r.status === 'rejected')
    if (failed) {
      setLoadError(errorMessage(failed.reason))
      return false
    }
    setMe(meRes.value.data)
    setVehicles(toList(vehicleRes.value.data))
    setVerification(verifyRes.status === 'fulfilled' ? verifyRes.value.data : null)
    setLoadError('')
    if (announceAdded.current) {
      setStatusMsg(announceAdded.current)
      announceAdded.current = ''
    }
    return true
  }, [])

  // 검증 · 상태 바꾼 뒤: 차량만 다시. 실패하면 지금 목록 그대로 (조용히)
  const fetchVehicles = useCallback(async () => {
    const seq = ++seqRef.current
    try {
      const res = await getMyVehicles()
      if (aliveRef.current && seq === seqRef.current) setVehicles(toList(res.data))
    } catch { /* 다음 동작 때 다시 */ }
  }, [])

  useEffect(() => {
    aliveRef.current = true
    // 첫 불러오기. fetchAll 안의 setState 는 모두 응답 뒤라 콜백에서 시작 (효과 본문에서 바로 부르지 않음)
    Promise.resolve().then(fetchAll)
    return () => { aliveRef.current = false }
  }, [fetchAll])

  // "방금 등록" 은 위에서 기억했으니 주소의 state 를 지움 → 새로고침하면 사라짐
  useEffect(() => {
    if (location.state?.added) navigate(location.pathname + location.search, { replace: true, state: null })
  }, [location.state, location.pathname, location.search, navigate])

  // 다시 불러오기 성공 → 버튼이 사라지므로 포커스를 페이지 제목으로
  useEffect(() => {
    if (focusHead) headRef.current?.focus()
  }, [focusHead])

  const retry = async () => {
    setRetrying(true)
    const ok = await fetchAll()
    if (!aliveRef.current) return
    setRetrying(false)
    if (ok) setFocusHead((n) => n + 1)
  }

  // 인증 기능 전에 등록한 미승인 차량 재검증 (실패 사유는 서버 문구 그대로). 성공은 배지가 "승인"으로 바뀌는 것으로 충분
  const onVerify = async (v) => {
    setRowError(null)
    setVerifyingId(v.vehicleId)
    try {
      await verifyVehicle(v.vehicleId)
      await fetchVehicles()
    } catch (err) {
      if (aliveRef.current) setRowError({ id: v.vehicleId, msg: errorMessage(err) })
    } finally {
      if (aliveRef.current) setVerifyingId(null)
    }
  }

  // 상태 바꾸기: 운행 중지 · 지금 운행 중인 차만 한 번 묻고, 저장 중엔 그 줄만 잠금
  const onStatus = async (v, status) => {
    if (status === v.status || savingRef.current != null) return
    const label = VEHICLE_STATUS[status]?.label ?? status
    const running = runs?.byPlate?.[v.plateNumber]?.now
    setRowError(null)
    if (running || status === 'INACTIVE') {
      savingRef.current = v.vehicleId // 확인 판이 떠 있는 동안 다른 줄 요청 막기
      const ok = await confirm(
        running
          ? { title: `지금 이 차로 운행 중이에요. 상태를 '${label}'(으)로 바꿀까요?`, rows: [['차량', v.plateNumber]], okLabel: '바꾸기' }
          : { title: `상태를 '${label}'(으)로 바꿀까요?`, desc: '운행 중지된 차량으로는 요청을 수락할 수 없어요.', rows: [['차량', v.plateNumber]], okLabel: '바꾸기', danger: true },
      )
      savingRef.current = null
      if (!ok || !aliveRef.current) return
    }
    savingRef.current = v.vehicleId
    setSavingId(v.vehicleId)
    setStatusMsg('')
    try {
      await changeVehicleStatus(v.vehicleId, status)
      if (!aliveRef.current) return
      setStatusMsg(`${v.plateNumber} 상태를 '${label}'(으)로 바꿨어요`)
      await fetchVehicles()
    } catch (err) {
      if (aliveRef.current) setRowError({ id: v.vehicleId, msg: errorMessage(err) })
    } finally {
      savingRef.current = null
      if (aliveRef.current) setSavingId(null)
    }
  }

  return (
    <>
      {/* 처리 결과 · 방금 등록 한 줄 (늘 그려 둔 상태 줄) */}
      <p role="status" className="sr-only">{statusMsg}</p>
      {confirmDialog}
      {me ? (
        <Content
          suspension={suspension}
          me={me}
          vehicles={vehicles}
          verification={verification}
          tab={tab}
          setParams={setParams}
          added={added}
          runs={runs}
          headRef={headRef}
          rowError={rowError}
          verifyingId={verifyingId}
          savingId={savingId}
          onVerify={onVerify}
          onStatus={onStatus}
          onDetailsSaved={fetchVehicles}
          onProfileSaved={onProfileSaved}
        />
      ) : (
        <>
          <Alert live tone="console" className="mb-3">{loadError}</Alert>
          {loadError && <TripButton busy={retrying} onClick={retry}>{retrying ? '불러오는 중…' : '다시 불러오기'}</TripButton>}
          {!loadError && <Loading tone="console" />}
        </>
      )}
    </>
  )
}

function Content({ suspension, me, vehicles, verification, tab, setParams, added, runs, headRef, rowError, verifyingId, savingId, onVerify, onStatus, onDetailsSaved, onProfileSaved }) {
  const drv = me.driver ?? {} // 기사 정보가 비어 와도 화면이 깨지지 않게
  const usable = vehicles?.filter((v) => v.status === 'AVAILABLE' && v.verificationStatus === 'APPROVED').length ?? 0
  const approved = me.verificationStatus === 'APPROVED'
  const reverify = needsReverify(me) // 승인은 그대로, 본인인증만 풀림
  const ap = verification?.approved
  // 기사 터치 영역 48px (할 일 검정 버튼)
  const registerBtn = approved && (
    <Link to="/driver/vehicles/new" className={BTN_PRIMARY}>
      <Icon name="plus" /> 차량 등록
    </Link>
  )
  const pad = 'px-4 sm:px-5'

  return (
    <div className="break-keep">
      <TripHead title="차량 · 내 정보" desc="승인된 운행 가능 차량이 있어야 공고에 지원할 수 있어요. 운행 상태는 요청 찾기에서 켜요." right={registerBtn && <span className="hidden sm:block">{registerBtn}</span>} headingRef={headRef} />

      {/* 내 정보 아래 화면으로 가는 링크 (D-04 E안: 휴대폰에서도 내 정보 탭에서 두 번 안에) — 모든 폭 */}
      <nav aria-label="내 정보 바로 가기" className="mt-3 flex flex-wrap gap-2">
        <Link to="/driver/reports" className={BTN_GO}>신고 · 제재<Icon name="right" size={16} /></Link>
        <Link to="/driver/verify" className={BTN_GO}>기사 인증<Icon name="right" size={16} /></Link>
      </nav>

      {/* 탭: 내 차량 | 기사 정보 (운행 상태 스위치는 요청 찾기 맨 위로 옮김) */}
      <FilterBar
        kind="tab"
        label="차량 · 내 정보"
        idPrefix="vtab"
        panelId="vtab-panel"
        options={[{ value: 'vehicles', label: '내 차량', count: vehicles?.length ?? 0 }, { value: 'info', label: '기사 정보' }]}
        value={tab}
        onChange={(v) => setParams(v === 'info' ? { tab: 'info' } : {}, { replace: true })}
        className="mt-3 sm:mt-4"
      />

      {tab === 'vehicles' ? (
        <div id="vtab-panel" role="tabpanel" aria-labelledby="vtab-vehicles" className="mt-3 sm:mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[16px] font-semibold leading-6 text-neutral-700">승인된 운행 가능 차량만 요청 조건에 맞춰 봐요. 운행 가능 <b className="font-extrabold text-neutral-900">{usable}대</b></p>
            {vehicles?.length > 0 && registerBtn && <span className="flex w-full sm:hidden">{registerBtn}</span>}
          </div>
          {vehicles?.length === 0 && (
            <div className="mt-3">
              <Empty tone="console" title="등록된 차량이 없어요" desc={approved ? '영업용(노란 번호판) 차량을 등록해 주세요.' : '기사 인증을 마친 뒤 등록할 수 있어요.'} action={registerBtn} />
            </div>
          )}
          {vehicles?.length > 0 && (
            <div className={`mt-3 ${PANEL}`}>
              <ul className="divide-y divide-neutral-300">
                {vehicles.map((v) => {
                  const saving = savingId === v.vehicleId
                  const statusLabelId = `vstatus-${v.vehicleId}`
                  return (
                    <li key={v.vehicleId} aria-busy={saving || undefined} className="px-4 py-4 sm:px-5">
                      {/* 방금 등록한 차량 (이번 방문에만) */}
                      {added?.plate === v.plateNumber && <p className="mb-3 border-l-4 border-neutral-900 bg-neutral-100 px-3 py-2 text-[16px] font-bold leading-6 text-neutral-900">방금 등록</p>}
                      <div className="md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center md:gap-6">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <Plate tone="console" number={v.plateNumber} />
                            <span className="inline-flex items-center gap-1.5 text-[16px] font-bold leading-6 text-neutral-700">
                              <VehicleIcon type={TYPE_BY_LABEL[v.vehicleTypeLabel]} className="h-5 w-5" />
                              {v.vehicleTypeLabel}
                              {num(v.tonnage, '톤') && <b className="font-extrabold text-neutral-900">{num(v.tonnage, '톤')}</b>}
                            </span>
                            <span className="ml-auto md:ml-0"><VehicleStatus status={v.status} /></span>
                          </div>
                          {/* 명의 · 승인 상태 (미승인 차는 수락에 못 씀) */}
                          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[16px] font-semibold leading-6 text-neutral-700">
                            <span className="inline-flex items-center gap-1.5">
                              <Icon name={v.ownerType === 'COMPANY' ? 'building' : 'user'} size={16} className="text-neutral-600" />
                              <b className="font-extrabold text-neutral-900">{v.ownerType === 'COMPANY' ? v.ownerCompanyName ?? '운송사' : '내'}</b> 명의
                            </span>
                            <VerifyStatus status={v.verificationStatus} />
                            {v.verificationStatus !== 'APPROVED' && (
                              approved ? (
                                <Button tone="console" variant="outline" className="max-md:ml-auto" onClick={() => onVerify(v)} disabled={verifyingId === v.vehicleId}>
                                  {verifyingId === v.vehicleId ? '검증 중…' : '검증하기'}
                                </Button>
                              ) : <span className="text-[15px] font-semibold text-neutral-600">기사 인증 후 검증할 수 있어요</span>
                            )}
                          </div>
                        </div>
                        {/* 가운데: 상태 그림 + 한 줄 설명 (태블릿 이상, 움직임 없음) */}
                        <div className="hidden flex-col items-center md:flex">
                          <VehicleScene tone="console" status={v.status} type={v.vehicleType ?? TYPE_BY_LABEL[v.vehicleTypeLabel]} approved={v.verificationStatus === 'APPROVED'} suspendedUntil={suspension?.endsAt} />
                        </div>
                        {/* 오른쪽: 이 차 운행 기록 (태블릿 이상) */}
                        <div className="hidden min-w-0 justify-self-end md:block">
                          <VehicleRuns runs={runs} plate={v.plateNumber} />
                        </div>
                      </div>
                      {v.verificationStatus !== 'APPROVED' && <p className="mt-2 text-[16px] font-semibold leading-6 text-neutral-700">승인 전 차량으로는 요청을 수락할 수 없어요.</p>}
                      {/* 리프트 · 적재함 크기 (P3-7) — 승인 여부와 상관없이 고칠 수 있음 */}
                      <VehicleDetailsRow tone="console" vehicle={v} onSaved={onDetailsSaved} />
                      <div className="mt-3">
                        <p id={statusLabelId} className="mb-2 text-[16px] font-extrabold leading-6 text-neutral-900">상태 바꾸기</p>
                        <FilterBar inline manual disabled={saving} labelledBy={statusLabelId} value={v.status} onChange={(s) => onStatus(v, s)} options={STATUS_OPTIONS} />
                      </div>
                      {/* 검증 · 상태 바꾸기 실패는 이 줄 안에 */}
                      <Alert live tone="console" className="mt-2">{rowError?.id === v.vehicleId && rowError.msg}</Alert>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div id="vtab-panel" role="tabpanel" aria-labelledby="vtab-info" className={`mt-3 sm:mt-4 ${PANEL}`}>
          <div className={`flex flex-wrap items-center justify-between gap-3 border-b border-neutral-300 py-3 ${pad}`}>
            <p className="text-[16px] font-semibold leading-6 text-neutral-700">면허 · 소속 정보를 바꿔야 하면 고객센터로 문의해 주세요.</p>
            {approved && !reverify
              ? <Link to="/driver/verify" className={BTN_GO}>인증 정보<Icon name="right" size={16} /></Link>
              : <Link to="/driver/verify" className={BTN_PRIMARY}>{reverify ? '본인인증 다시 하기' : '인증하기'}</Link>}
          </div>
          {/* 프로필 사진 (3차 A1) */}
          <ProfileImageSection tone="console" name={me.name} url={drv.profileImageUrl} pad={pad}
            onChanged={(url) => onProfileSaved({ ...me, driver: { ...drv, profileImageUrl: url } })} />
          <dl>
            <InfoRow tone="console" label="인증 상태"><VerifyStatus status={me.verificationStatus} /></InfoRow>
            <InfoRow tone="console" label="본인인증">{me.phoneVerified ? '완료' : reverify ? '미완료 · 이름이나 연락처가 바뀌어서 다시 해야 해요' : '미완료'}</InfoRow>
            {approved && (
              <>
                <InfoRow tone="console" label="일하는 방식">{WORK_TYPE_LABEL[ap?.workType]}</InfoRow>
                <InfoRow tone="console" label="소속 운송사">{ap?.carrierName}</InfoRow>
                <InfoRow tone="console" label="본인 사업체">{ap?.businessName}</InfoRow>
                <InfoRow tone="console" label="인증 시각"><span className="tabular-nums">{dateTime(verification?.verifiedAt)}</span></InfoRow>
              </>
            )}
            <InfoRow tone="console" label="이름">{me.name}</InfoRow>
            <InfoRow tone="console" label="이메일">{me.email}</InfoRow>
            <InfoRow tone="console" label="연락처"><span className="tabular-nums">{me.phone}</span></InfoRow>
            <InfoRow tone="console" label="면허 번호"><span className="tabular-nums">{drv.licenseNumber}</span></InfoRow>
            <InfoRow tone="console" label="면허 만료일"><span className="tabular-nums">{fullDate(drv.licenseExpiryDate)}</span></InfoRow>
            <InfoRow tone="console" label="주 활동 지역">{drv.mainLocation}</InfoRow>
            <InfoRow tone="console" label="선호 시간"><span className="tabular-nums">{drv.preferredStartTime ? `${drv.preferredStartTime.slice(0, 5)} ~ ${drv.preferredEndTime?.slice(0, 5) ?? ''}` : '-'}</span></InfoRow>
          </dl>
          {/* 저장 뒤 레이아웃의 내 정보도 다시 → 본인인증이 풀렸으면 맨 위 안내 띠가 바로 뜸 */}
          <ProfileEditSection skin="console" me={me} onSaved={onProfileSaved} nameLocked={drv.verificationStatus === 'APPROVED'} pad={pad} />
          <PasswordChangeSection skin="console" pad={pad} />
          <WithdrawSection skin="console" pad={pad} />
        </div>
      )}
    </div>
  )
}
