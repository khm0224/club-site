import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { changeVehicleStatus, getMyVehicles, verifyVehicle } from '../../api/vehicleApi'
import { getMe } from '../../api/userApi'
import { getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, FOCUS, InfoRow, Loading, Tabs, VehicleIcon } from '../../components/common/ui'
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
import { CARD, officeBtn } from '../../components/company/office'
import { TruckPlate } from '../../components/company/OfficeParts'
import StatusBox from './trip-row/StatusBox'
import TripButton from './trip-row/TripButton'
import TripHead from './trip-row/TripHead'
import { BTN_PRIMARY } from './trip-row/tripStyle'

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
 * 모양 (리뉴얼): 머리(TripHead) 아래 바로 가기는 옅은 알약 링크 · 탭은 밑줄 탭(ui Tabs)
 *   차량 한 대 = 따로 떨어진 카드 (모서리 12 · 옅은 회색 선)
 *   ① 머리: 노란 번호판 · 차종 그림 + 차종 · 톤수 / 명의 · 승인 · [검증하기] / 오른쪽 상태 칩(색 점 + 글자)
 *   ② 몸: 왼쪽 상태 그림 판(태블릿 이상) · 오른쪽 "이번 달 이 차로" 숫자 두 칸 + 마지막 운행 + 리프트 · 적재함 [수정]
 *   ③ 바닥 띠: 운행 상태 바꾸기 = 3칸 눌러 고르는 단추 (고르는 즉시 저장 · 운행 중지와 운행 중인 차는 한 번 묻기)
 *   상태색: 운행 가능 초록 · 정비 중 주황 · 운행 중지 회색 / 승인 초록 · 승인 전 주황 · 거절 · 정지 빨강
 */
const WORK_TYPE_LABEL = { DIRECT: '직영', JIIP: '지입', INDIVIDUAL: '개인', MIXED: '혼합' }
const STATUS_OPTIONS = Object.entries(VEHICLE_STATUS).map(([value, s]) => ({ value, label: s.label }))
// vehicleTypeLabel(카고 · 윙바디 · 냉동탑차) → 아이콘용 코드
const TYPE_BY_LABEL = Object.fromEntries(VEHICLE_TYPES.map((t) => [t.label, t.value]))
const toList = (data) => (Array.isArray(data) ? data : [])
const VEHICLE_TONE = {
  AVAILABLE: { chip: 'bg-emerald-50 text-emerald-800 ring-emerald-200', dot: 'bg-emerald-600' },
  MAINTENANCE: { chip: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500' },
  INACTIVE: { chip: 'bg-gray-100 text-gray-700 ring-gray-200', dot: 'bg-gray-400' },
}
const VERIFY_TEXT = { APPROVED: 'text-emerald-700', NOT_SUBMITTED: 'text-amber-800', NOT_APPROVED: 'text-amber-800', REJECTED: 'text-red-700', SUSPENDED: 'text-red-700' }
const VERIFY_TONE = { APPROVED: 'done', NOT_SUBMITTED: 'wait', NOT_APPROVED: 'wait', REJECTED: 'bad', SUSPENDED: 'bad' } // 기사 정보 탭의 인증 상태 (StatusBox)
const VehicleStatus = ({ status }) => {
  const t = VEHICLE_TONE[status] ?? VEHICLE_TONE.INACTIVE
  return (
    <span className={`inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[15px] font-bold ring-1 ring-inset ${t.chip}`}>
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${t.dot}`} /><span className="sr-only">운행 상태 </span>{VEHICLE_STATUS[status]?.label ?? status ?? '-'}
    </span>
  )
}
// 차량 승인: 아이콘 + 색 글자 (칩 대신 — 상태 칩 하나만 눈에 띄게)
const VehicleVerify = ({ status }) => (
  <span className={`inline-flex items-center gap-1 font-bold ${VERIFY_TEXT[status] ?? 'text-gray-700'}`}>
    <Icon name={status === 'APPROVED' ? 'check' : 'warn'} size={16} />{VERIFY_STATUS[status]?.label ?? status ?? '-'}
  </span>
)
// 바로 가기 알약 링크
const PILL = `inline-flex h-10 items-center gap-1 rounded-full border border-gray-200 bg-white pl-4 pr-3 text-[15px] font-semibold text-gray-700 transition-colors hover:border-gray-300 hover:text-gray-900 motion-reduce:transition-none ${FOCUS}`
const VerifyStatus = ({ status }) => <StatusBox tone={VERIFY_TONE[status] ?? 'off'}>{VERIFY_STATUS[status]?.label ?? status ?? '-'}</StatusBox>
// 기사 정보 판
const PANEL = `overflow-hidden ${CARD}`

/** 운행 상태 바꾸기: 3칸 단추 (누른 칸 = 흰 바탕 + 그림자). 고르는 즉시 저장이라 단추(aria-pressed) */
function StatusSwitch({ value, onChange, disabled, labelledBy }) {
  return (
    <div role="group" aria-labelledby={labelledBy} className={`inline-flex gap-1 rounded-lg bg-gray-100 p-1 ${disabled ? 'opacity-60' : ''}`}>
      {STATUS_OPTIONS.map((o) => {
        const on = o.value === value
        const t = VEHICLE_TONE[o.value] ?? VEHICLE_TONE.INACTIVE
        return (
          <button key={o.value} type="button" aria-pressed={on} disabled={disabled} onClick={() => onChange(o.value)}
            className={`inline-flex h-11 items-center gap-2 rounded-md px-4 text-[15px] transition-[background-color,color,box-shadow] motion-reduce:transition-none disabled:cursor-wait ${FOCUS} ${
              on ? 'bg-white font-bold text-gray-900 shadow-[0_1px_3px_rgba(16,24,40,0.12)] ring-1 ring-gray-200' : 'font-semibold text-gray-600 hover:bg-white/70 hover:text-gray-900'
            }`}>
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${on ? t.dot : 'bg-gray-300'}`} />{o.label}
          </button>
        )
      })}
    </div>
  )
}

/** 이 차 운행 기록: 지금 운행 중(있으면) · 이번 달 건수 · 운송비 · 마지막 운행 (움직임 없음) */
function VehicleRuns({ runs, plate }) {
  if (!runs) return <p className="text-[15px] font-medium text-gray-600">운행 기록 불러오는 중…</p>
  if (runs.failed) return <p className="text-[15px] font-medium text-gray-600">운행 기록을 불러오지 못했어요</p>
  const r = runs.byPlate[plate]
  const month = r?.month ?? { n: 0, fee: 0 }
  return (
    <div>
      {r?.now && (
        <Link to="/driver/ongoing" className={`mb-3 flex min-h-12 items-center justify-between gap-3 rounded-lg bg-blue-50 px-4 text-[15px] text-blue-900 ring-1 ring-inset ring-blue-200 transition-colors hover:bg-blue-100 motion-reduce:transition-none ${FOCUS}`}>
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className="relative flex h-2.5 w-2.5 shrink-0"><span className="absolute inset-0 rounded-full bg-blue-500 motion-safe:animate-ping" /><span className="relative h-2.5 w-2.5 rounded-full bg-blue-600" /></span>
            <b className="shrink-0 font-bold">지금 운행 중</b>
            <span className="truncate">{shortAddr(r.now.pickupAddress)} → {shortAddr(r.now.deliveryAddress)}</span>
          </span>
          <Icon name="right" size={16} />
        </Link>
      )}
      <p className="text-[14px] font-semibold text-gray-600">{runs.m}월 이 차로 한 운행</p>
      <dl className="mt-2 grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-gray-200 px-4 py-3">
          <dt className="text-[14px] font-medium text-gray-600">완료</dt>
          <dd className="mt-0.5 text-[24px] font-bold leading-8 tabular-nums text-gray-900">{month.n}<span className="ml-0.5 text-[16px] font-semibold text-gray-600">건</span></dd>
        </div>
        <div className="rounded-lg border border-gray-200 px-4 py-3">
          <dt className="text-[14px] font-medium text-gray-600">운송비</dt>
          <dd className="mt-0.5 truncate text-[24px] font-bold leading-8 tabular-nums text-gray-900">{won(month.fee)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-[15px] leading-6 text-gray-700">
        {r?.last ? (
          <><span className="font-medium text-gray-600">마지막 운행</span> <b className="font-bold tabular-nums text-gray-900">{dateTime(r.last.deliveredAt).split(' ')[0]}</b> · {shortAddr(r.last.pickupAddress)} → {shortAddr(r.last.deliveryAddress)}</>
        ) : '아직 이 차로 완료한 운행이 없어요'}
      </p>
      {runs.capped && <p className="mt-1 text-[14px] text-gray-600">최근 완료 50건 기준</p>}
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
        <Link to="/driver/reports" className={PILL}><Icon name="flag" size={16} className="mr-1 text-gray-500" />신고 · 제재<Icon name="right" size={16} className="text-gray-400" /></Link>
        <Link to="/driver/verify" className={PILL}><Icon name="shield" size={16} className="mr-1 text-gray-500" />기사 인증<Icon name="right" size={16} className="text-gray-400" /></Link>
      </nav>

      {/* 탭: 내 차량 | 기사 정보 (운행 상태 스위치는 요청 찾기 맨 위로 옮김) */}
      <div className="mt-5">
        <Tabs
          label="차량 · 내 정보"
          idPrefix="vtab"
          panelId="vtab-panel"
          items={[{ value: 'vehicles', label: '내 차량', count: vehicles?.length ?? 0 }, { value: 'info', label: '기사 정보' }]}
          value={tab}
          onChange={(v) => setParams(v === 'info' ? { tab: 'info' } : {}, { replace: true })}
        />
      </div>

      {tab === 'vehicles' ? (
        <div id="vtab-panel" role="tabpanel" aria-labelledby="vtab-vehicles">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[15px] leading-6 text-gray-600">
              <b className="font-bold text-gray-900">운행 가능 {usable}대</b>
              <span aria-hidden="true" className="mx-2 text-gray-300">|</span>승인된 운행 가능 차량만 요청 조건에 맞춰 봐요
            </p>
            {vehicles?.length > 0 && registerBtn && <span className="flex w-full sm:hidden">{registerBtn}</span>}
          </div>
          {vehicles?.length === 0 && (
            <div className="mt-3">
              <Empty title="등록된 차량이 없어요" desc={approved ? '영업용(노란 번호판) 차량을 등록해 주세요.' : '기사 인증을 마친 뒤 등록할 수 있어요.'} action={registerBtn} />
            </div>
          )}
          {vehicles?.length > 0 && (
            <ul className="mt-3 grid gap-4">
              {vehicles.map((v) => {
                const saving = savingId === v.vehicleId
                const statusLabelId = `vstatus-${v.vehicleId}`
                const ok = v.verificationStatus === 'APPROVED'
                return (
                  <li key={v.vehicleId} aria-busy={saving || undefined} className={`overflow-hidden ${CARD}`}>
                    {/* 방금 등록한 차량 (이번 방문에만) */}
                    {added?.plate === v.plateNumber && (
                      <p className="flex items-center gap-2 border-b border-emerald-100 bg-emerald-50 px-5 py-2.5 text-[15px] font-bold text-emerald-800"><Icon name="check" size={16} />방금 등록한 차량이에요</p>
                    )}

                    {/* ① 머리: 번호판 · 차종 · 톤수 / 명의 · 승인 / 상태 칩 */}
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-5 pb-4 pt-5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                          <TruckPlate number={v.plateNumber} />
                          <span className="inline-flex items-center gap-1.5 text-[18px] font-bold text-gray-900">
                            <VehicleIcon type={TYPE_BY_LABEL[v.vehicleTypeLabel]} className="h-6 w-6 text-gray-500" />
                            {v.vehicleTypeLabel}
                            {num(v.tonnage, '톤') && <span className="text-gray-400" aria-hidden="true">·</span>}
                            {num(v.tonnage, '톤')}
                          </span>
                        </div>
                        <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-gray-700">
                          <span className="inline-flex items-center gap-1.5">
                            <Icon name={v.ownerType === 'COMPANY' ? 'building' : 'user'} size={16} className="text-gray-500" />
                            <b className="font-semibold text-gray-900">{v.ownerType === 'COMPANY' ? v.ownerCompanyName ?? '운송사' : '내'}</b> 명의
                          </span>
                          <span aria-hidden="true" className="text-gray-300">|</span>
                          <span className="inline-flex items-center gap-1.5"><span className="text-gray-600">차량 승인</span><VehicleVerify status={v.verificationStatus} /></span>
                        </p>
                      </div>
                      <VehicleStatus status={v.status} />
                    </div>

                    {/* 승인 전: 이유 + [검증하기] */}
                    {!ok && (
                      <div className="mx-5 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 px-4 py-3 ring-1 ring-inset ring-amber-200">
                        <p className="text-[15px] font-semibold leading-6 text-amber-900">승인 전 차량으로는 요청을 수락할 수 없어요.{!approved && ' 기사 인증 후 검증할 수 있어요.'}</p>
                        {approved && (
                          <button type="button" onClick={() => onVerify(v)} disabled={verifyingId === v.vehicleId} aria-busy={verifyingId === v.vehicleId || undefined} className={officeBtn('outline')}>
                            {verifyingId === v.vehicleId ? '검증 중…' : '검증하기'}
                          </button>
                        )}
                      </div>
                    )}

                    {/* ② 몸: 상태 그림(태블릿 이상) | 이번 달 운행 + 리프트 · 적재함 */}
                    <div className="grid gap-5 border-t border-gray-100 px-5 py-5 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
                      <div className="hidden items-center justify-center rounded-lg bg-gradient-to-b from-slate-50 to-gray-100/70 px-4 py-5 md:flex">
                        <VehicleScene status={v.status} type={v.vehicleType ?? TYPE_BY_LABEL[v.vehicleTypeLabel]} approved={ok} suspendedUntil={suspension?.endsAt} />
                      </div>
                      <div className="min-w-0">
                        <VehicleRuns runs={runs} plate={v.plateNumber} />
                        {/* 리프트 · 적재함 크기 (P3-7) — 승인 여부와 상관없이 고칠 수 있음 */}
                        <div className="mt-4 border-t border-gray-100 pt-1">
                          <VehicleDetailsRow vehicle={v} onSaved={onDetailsSaved} />
                        </div>
                      </div>
                    </div>

                    {/* ③ 바닥 띠: 운행 상태 바꾸기 */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-gray-200 bg-gray-50 px-5 py-3">
                      <p id={statusLabelId} className="text-[15px] font-bold text-gray-900">운행 상태 바꾸기</p>
                      <StatusSwitch disabled={saving} labelledBy={statusLabelId} value={v.status} onChange={(st) => onStatus(v, st)} />
                      {saving && <span className="text-[14px] font-medium text-gray-600">저장 중…</span>}
                    </div>
                    {/* 검증 · 상태 바꾸기 실패는 이 카드 안에 */}
                    <div aria-live="polite">{rowError?.id === v.vehicleId && <Alert className="mx-5 mb-4">{rowError.msg}</Alert>}</div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      ) : (
        <div id="vtab-panel" role="tabpanel" aria-labelledby="vtab-info" className={PANEL}>
          <div className={`flex flex-wrap items-center justify-between gap-3 border-b border-neutral-300 py-3 ${pad}`}>
            <p className="text-[16px] font-semibold leading-6 text-neutral-700">면허 · 소속 정보를 바꿔야 하면 고객센터로 문의해 주세요.</p>
            {approved && !reverify
              ? <Link to="/driver/verify" className={officeBtn('outline')}>인증 정보<Icon name="right" size={16} /></Link>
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
