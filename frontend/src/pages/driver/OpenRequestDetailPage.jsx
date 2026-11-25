import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import VehicleLoanPanel from '../../components/common/VehicleLoanPanel'
import { applyRequest, getOpenRequest, withdrawApplication } from '../../api/assignmentApi'
import { changeDrivable } from '../../api/userApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, FOCUS, Loading } from '../../components/common/ui'
import { Icon } from '../../components/common/consoleIcons'
import { areaShort, shipmentStatusLabel, won } from '../../utils/format'
import { useConfirm } from '../../components/common/useConfirm'
import AssignmentDecision from '../../components/driver/AssignmentDecision'
import { needsReverify, useLayoutMe } from '../../components/verification/useLayoutMe'
import { applyConfirmOf } from './open-list/applyConfirm'
import { useWide } from './open-list/useWide'
import TripButton from './trip-row/TripButton'
import { BTN_PRIMARY } from './trip-row/tripStyle'
import ApplyPanel from './open-detail/ApplyPanel'
import CargoList from './open-detail/CargoList'
import Cta from './open-detail/Cta'
import { CTA } from './open-detail/ctaStyle'
import DetailBar from './open-detail/DetailBar'
import DetailHead from './open-detail/DetailHead'
import EligibilityFold from './open-detail/EligibilityFold'
import VehicleChoice from './open-detail/VehicleChoice'
import { usageLabel, vehicleChoiceOf } from './open-detail/vehicleSelection'
import FactList from './open-detail/FactList'
import Fold from './open-detail/Fold'
import StopList from './open-detail/StopList'
import { cargoSummary, conditionFacts, conditionSummary, pointsOf, routeSummary } from './open-detail/plan'

/*
 * 기사: 요청 상세 + 지원 (P3-3). eligibility 로 지원 가능 여부(canApply)를 미리 보여줍니다.
 * 지원 = 바로 배차가 아님. 화주가 지원자를 검토한 뒤 선정 (선정된 뒤 배차 수락은 P3-5)
 * 모양 (D-03, 시안 Claude outputs/3차_계획서/시안/기사요청상세.html — 요청 찾기 · 운송 줄과 같은 배차 콘솔 모양):
 *   첫 화면은 고르는 데 필요한 값(open-detail/DetailHead), 확인용은 ▾ 경로 · 화물 · 조건 펼치기 (처음엔 접힘, 기억 안 함)
 *   PC(1280px 이상): 왼쪽 판 + 오른쪽 지원 판(420px, 운송비 · 모집 · 지원 조건 · 버튼)
 *   그보다 좁으면: 한 칸. 지원 판은 왼쪽 판 안(연락처 잠금 줄 아래), 운송비와 지원 버튼은 화면 아래(탭바 위)에 고정되어 스크롤하지 않아도 누를 수 있다.
 *   (지원 판을 어디에 그릴지는 useWide 로 고름 → 상태 줄 · 오류 칸 · 판 제목 ref 가 늘 하나씩)
 * 데이터: getOpenRequest(id) / applyRequest(id) / withdrawApplication(myApplication.shipmentApplicationId)
 * - 내 지원서(myApplication): PENDING = "지원했어요 · 화주가 검토 중이에요" + [지원 철회], SELECTED = "선정됐어요"
 * - 지원 · 철회 뒤에는 상세를 다시 받음. 지원 뒤엔 지원 상태 줄로, 철회 뒤엔 지원 버튼(누를 수 있을 때만, 아니면 판 제목)으로 포커스
 * - 지원 · 철회 실패: 오류 안내(오른쪽 판)로 스크롤 + 포커스 (휴대폰에선 판이 맨 아래라 안 보이므로)
 * - 지원 못 할 때 (design.md 8.2 #4): 버튼 글자는 그대로 "이 요청에 지원하기" + 비활성(slate-200 · slate-600),
 *   이유는 버튼 밖 한 줄. 화면 읽기 프로그램은 aria-describedby 로 이유 + 조건 목록까지 읽음
 * - 운행만 꺼져 있을 때(driveOnly, 다른 조건은 모두 충족): 막지 않고 초록 [운행 켜고 지원하기] + 위에 주황 안내 한 줄 (요청 찾기 미리보기와 같음)
 *   지원 조건의 운행 줄은 실패가 아닌 참고(주황). 확인 판은 요청 찾기와 같은 내용(applyConfirmOf) → 운행 켜기 → 지원 → reloadMe
 *   운행 켜기가 실패하면 오류만 보이고 지원하지 않음. 켜기에 성공했으면 지원이 실패해도 reloadMe (요청 찾기 스위치가 켜짐으로)
 * - 처음 불러오기 실패: 오류 + 다시 불러오기 (+ 위 "요청 찾기" 링크는 늘 보임)
 * - 404 (M5: 마감 · 남의 배차 · 없는 번호를 서버가 구분하지 않음): "이미 마감되었거나 볼 수 없는 요청" + 요청 찾기 링크 (다시 불러오기 없음)
 *   지원하다가 404 가 와도 같은 안내로
 * - P3-5 선정된 지원서의 배차(myApplication.assignmentStatus):
 *   PENDING = "선정됐어요 · 배차를 수락해 주세요" + [배차 수락] [거절] (PC 판 · 휴대폰 아래 바). 수락 → 진행 중으로 이동, 거절 → 상세 다시 받음
 *   ACCEPTED 이후 = "배차가 확정됐어요" + 진행 중에서 보기 (하차 · 완료 뒤면 운송 내역)
 *   지원서 없이 회사가 직접 배차한 운송(blockedReason "내가 배차받은 운송입니다.") = "내가 배차받은 운송이에요" + 진행 중에서 확인하기
 * - 지원 가능 여부(canApply)는 늘 서버 값. 지원 · 철회 · 지원 실패 뒤 다시 받기가 실패했을 때만 canApply: false 로 둠
 */
const MY_ASSIGNMENT = '내가 배차받은 운송입니다.' // 서버 AcceptServiceImpl 과 같은 문장
const CONFIRMED = ['ACCEPTED', 'DEPARTED', 'PICKED_UP']
const FINISHED = ['DELIVERED', 'COMPLETED']
export default function OpenRequestDetailPage() {
  const { id } = useParams()
  const { me, reloadMe } = useLayoutMe() // 인증 항목이 "미완료"일 때 기사 인증 전인지 · 본인인증만 풀렸는지 구분용
  const navigate = useNavigate()
  const [confirm, confirmDialog] = useConfirm({ tone: 'console' })
  const wide = useWide() // 1280px 이상 = 오른쪽 지원 판 (요청 찾기 미리보기와 같은 기준)
  // 불러온 결과를 id 와 같이 둠 → 주소의 id 가 바뀌면 이전 요청을 새 id 아래에 보여 주지 않음
  // gone = 서버 404 (마감 · 볼 수 없음)
  const [loaded, setLoaded] = useState({ id: null, data: null, error: '', gone: false })
  const [actionError, setActionError] = useState('') // 지원 · 철회 실패
  const [notice, setNotice] = useState('') // 지원 · 철회 성공을 화면 낭독기에 한 번
  const [busy, setBusy] = useState(false) // 지원 중
  const [withdrawing, setWithdrawing] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [vehicleChoice, setVehicleChoice] = useState({ id: null, usage: null })
  const errRef = useRef(null)
  const titleRef = useRef(null)
  const headRef = useRef(null) // 판 제목 (철회 뒤 지원 버튼을 누를 수 없을 때 포커스)
  const statusRef = useRef(null) // 내 지원 상태 줄 (지원 뒤 포커스)
  const applyPcRef = useRef(null)
  const applyMobileRef = useRef(null)
  const pendingFocus = useRef(null) // 'status' | 'afterWithdraw' — 상세를 다시 그린 뒤 옮길 곳
  const data = loaded.id === id ? loaded.data : null
  const loadError = loaded.id === id ? loaded.error : ''
  const gone = loaded.id === id && loaded.gone
  const selectedVehicle = vehicleChoiceOf(data, vehicleChoice.id === id ? vehicleChoice.usage : null)
  const elig = selectedVehicle?.eligibility ?? data?.eligibility
  const vehicleUsage = selectedVehicle?.vehicleUsageType ?? data?.myApplication?.vehicleUsageType
    ?? (data?.vehicleProvisionType === 'COMPANY_PROVIDED' ? 'COMPANY_PROVIDED'
      : data?.vehicleProvisionType === 'DRIVER_PROVIDED' ? 'DRIVER_PROVIDED' : null)
  const vehicleName = usageLabel(vehicleUsage)

  // 처음·주소 바뀔 때 불러오기 (늦게 온 이전 응답은 버림)
  useEffect(() => {
    let alive = true
    getOpenRequest(id)
      .then((res) => alive && setLoaded({ id, data: res.data, error: '' }))
      .catch((err) => alive && setLoaded(failed(id, err)))
    return () => { alive = false }
  }, [id])

  // 지원 · 철회 뒤 새 상세가 그려지면 포커스를 옮김 (누른 버튼이 사라지므로)
  useEffect(() => {
    const f = pendingFocus.current
    if (!f || !data) return
    pendingFocus.current = null
    requestAnimationFrame(() => {
      if (f === 'status') { statusRef.current?.focus(); return }
      // 철회 뒤: 지금 보이는 지원 버튼(PC 판 · 휴대폰 아래 바)이 눌리면 거기로, 아니면 판 제목으로 (이유 줄이 바로 아래)
      const btn = [applyPcRef.current, applyMobileRef.current].find((el) => el && el.getClientRects().length > 0)
      if (btn && !btn.disabled) btn.focus()
      else headRef.current?.focus()
    })
  }, [data])

  // 다시 불러오기: 오류를 비웠다가 실패하면 다시 채움 → 화면 읽기 프로그램이 오류를 다시 읽음
  // 성공하면 누른 버튼이 사라지므로 포커스를 제목(h1)으로
  const retry = async () => {
    if (retrying) return
    setRetrying(true)
    setLoaded({ id, data: null, error: '' })
    try {
      const res = await getOpenRequest(id)
      setLoaded({ id, data: res.data, error: '' })
      requestAnimationFrame(() => titleRef.current?.focus())
    } catch (err) {
      setLoaded(failed(id, err))
    } finally {
      setRetrying(false)
    }
  }

  // 지원 · 철회 뒤 최신 상세. 'ok' | 'gone'(404 → 마감 안내로 바뀜) | 'fail'(그대로 둠, 앞의 결과 · 오류가 더 중요)
  const refresh = async () => {
    try {
      const res = await getOpenRequest(id)
      setLoaded({ id, data: res.data, error: '' })
      return 'ok'
    } catch (err) {
      if (isGone(err)) { setLoaded(failed(id, err)); return 'gone' }
      return 'fail'
    }
  }
  // 다시 받기가 실패했을 때만: 받은 결과로 화면을 고쳐 둠 (버튼이 이전 상태로 남지 않게)
  // 지원 가능 여부는 화면에서 다시 계산하지 않음 (서버 EligibilityService 몫) → 모르면 canApply: false
  // changes.myApplication 이 있으면 그 값으로 (null = 지원서 없어짐 → 이전 "이미 지원한 요청" 사유도 지움)
  const patch = (changes = {}) => setLoaded((l) => {
    if (l.id !== id || !l.data) return l
    const el = l.data.eligibility
    const clearReason = 'myApplication' in changes && !changes.myApplication
    return {
      ...l,
      data: { ...l.data, ...changes, eligibility: el && { ...el, canApply: false, ...(clearReason ? { blockedReason: null } : {}) },
        vehicleOptions: l.data.vehicleOptions?.map(o => ({ ...o, eligibility: { ...o.eligibility, canApply: false,
          ...(clearReason ? { blockedReason: null } : {}) } })) },
    }
  })
  const showError = (msg) => {
    setActionError(msg)
    // 오류 안내로 스크롤 (움직임 줄이기면 바로) + 포커스. 휴대폰에선 안내가 화면 맨 아래에 있음
    requestAnimationFrame(() => {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      errRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
      errRef.current?.focus({ preventScroll: true })
    })
  }
  // 확인 판이 닫히며 포커스가 body 로 빠지지 않게. 판이 아직 열려(모달) 있어서 다음 프레임에
  const restore = (trigger) => requestAnimationFrame(() => { if (!errRef.current?.contains(document.activeElement)) trigger.focus({ preventScroll: true }) })

  // driveOnly(운행만 꺼짐): 요청 찾기와 같은 확인 판 → 운행 켜기 → 지원 → (켜기에 성공했으면 지원 결과와 상관없이) reloadMe
  //   켜기 실패 = 오류만 보이고 지원하지 않음
  const onApply = async (ev, driveOnly = false) => {
    const trigger = ev.currentTarget // 버튼이 둘(휴대폰 아래 바 · PC 판)이라 누른 쪽으로 포커스를 돌려줌
    const ok = await confirm(applyConfirmOf(data, { off: driveOnly, car: elig?.suitablePlateNumber,
      carLabel: vehicleName, usage: vehicleUsage ? vehicleName : null }))
    restore(trigger)
    if (!ok) return
    setBusy(true)
    setActionError('')
    setNotice('')
    let driveOn = false // 운행을 켰음 → 끝에 레이아웃 me 를 다시 받음 (요청 찾기 스위치가 켜짐으로)
    try {
      if (driveOnly) {
        try {
          await changeDrivable(true)
        } catch (err) {
          showError(errorMessage(err))
          return
        }
        driveOn = true
      }
      const res = await applyRequest(id, {
        ...(vehicleUsage ? { vehicleUsageType: vehicleUsage } : {}),
        ...(selectedVehicle?.vehicleId ? { vehicleId: selectedVehicle.vehicleId } : {}),
      })
      const a = res.data
      pendingFocus.current = 'status'
      if ((await refresh()) === 'fail') patch({ myApplication: { shipmentApplicationId: a?.shipmentApplicationId, status: a?.status ?? 'PENDING', statusLabel: a?.statusLabel,
        vehicleUsageType: a?.vehicleUsageType, vehicleId: a?.vehicleId, plateNumber: a?.plateNumber } })
      setNotice(driveOn ? '운행을 켜고 지원했어요. 화주가 검토 중이에요.' : '지원했어요. 화주가 검토 중이에요.')
    } catch (err) {
      if (isGone(err)) { setLoaded(failed(id, err)); return } // 그사이 마감 → 마감 안내로
      // 409 이미 지원 · 400 지원 조건 · 지원 횟수 제한. 최신 상태 다시 보기 (실패해도 지원 오류는 그대로 둠)
      const r = await refresh()
      if (r === 'gone') return
      if (r === 'fail' && err?.response) patch() // 서버가 거절했는데 새 값을 못 받음 → 버튼만 막아 둠
      showError(errorMessage(err))
    } finally {
      setBusy(false)
      if (driveOn) reloadMe()
    }
  }

  const onWithdraw = async (ev) => {
    const trigger = ev.currentTarget
    const app = data.myApplication
    const ok = await confirm({
      title: '지원을 철회할까요?',
      desc: '화주의 지원자 목록에서 빠져요. 같은 요청에는 철회한 것까지 합쳐 10번까지 지원할 수 있어요.',
      rows: [['운송비', won(data.estimatedFare)], ['출발', data.pickupAddress], ['도착', data.deliveryAddress]],
      okLabel: '철회하기',
      danger: true,
    })
    restore(trigger)
    if (!ok) return
    setWithdrawing(true)
    setActionError('')
    setNotice('')
    try {
      await withdrawApplication(app.shipmentApplicationId)
      pendingFocus.current = 'afterWithdraw'
      if ((await refresh()) === 'fail') patch({ myApplication: null })
      setNotice('지원을 철회했어요.')
    } catch (err) {
      // 409: 검토 중인 지원서만 철회 가능 (그사이 선정 · 거절됨) → 최신 상태로
      if ((await refresh()) === 'gone') return
      showError(errorMessage(err))
    } finally {
      setWithdrawing(false)
    }
  }

  // 배차 수락 → 진행 중으로 / 거절 → 상세 다시 받기 (지원서는 CANCELLED, 요청은 다시 공개) / 그사이 바뀜 → 다시 받고 문구
  const onDecision = async (result, msg) => {
    setActionError('')
    setNotice('')
    if (result === 'accepted') { navigate('/driver/ongoing'); return }
    if (result === 'rejected') {
      pendingFocus.current = 'afterWithdraw' // 지원 버튼(누를 수 있으면) 또는 판 제목으로
      const r = await refresh()
      if (r === 'gone') return
      if (r === 'fail') patch({ myApplication: null })
      setNotice('배차를 거절했어요.')
      return
    }
    if ((await refresh()) === 'gone') return
    showError(msg || '배차 상태가 바뀌었어요. 다시 확인해 주세요.')
  }

  const back = (
    <Link to="/driver/open" className={`mb-2 inline-flex h-12 items-center gap-1 rounded-none text-[16px] font-extrabold text-neutral-900 underline underline-offset-4 hover:text-neutral-700 ${FOCUS}`}>
      <Icon name="left" />
      요청 찾기
    </Link>
  )

  if (!data && gone) {
    return (
      <div>
        <h1 className="sr-only">요청 상세</h1>
        {back}
        <Empty tone="console" title="이미 마감되었거나 볼 수 없는 요청이에요" desc="다른 공고를 찾아보세요."
          action={<Link to="/driver/open" className={BTN_PRIMARY}>요청 찾기</Link>} />
      </div>
    )
  }

  if (!data) {
    if (!loadError && !retrying) return <>{back}<Loading tone="console" /></>
    return (
      <div>
        <h1 className="sr-only">요청 상세</h1>
        {back}
        <Alert live tone="console">{loadError}</Alert>
        <div className="mt-3">
          <TripButton busy={retrying} onClick={retry}>{retrying ? '불러오는 중…' : '다시 불러오기'}</TripButton>
        </div>
      </div>
    )
  }

  const e = elig ?? {}
  const open = data.status === 'REQUESTED'
  // 내 진행 중 지원서 (PENDING · SELECTED 만 옴). 있으면 지원 버튼 대신 지원 상태
  const mine = data.myApplication && ['PENDING', 'SELECTED'].includes(data.myApplication.status) ? data.myApplication : null
  // 누를 수 없을 때 버튼 밖 한 줄로 이유 (오른쪽 판 체크와 같은 순서 · 같은 말)
  // 순서는 서버 검사(EligibilityService.evaluate)와 같음: 상차 지남 → 인증 → 운행 → 면허 → 진행 중 3건 → 시간 겹침 → 차량
  // 새 칸(licenseValid · scheduleConflict · pickupPassed)은 예전 서버엔 없을 수 있어서 === 로만 봄
  const tooMany = !e.canApply && (e.blockedReason ?? '').startsWith('진행 중인 운송이')
  // 서버 verified = 기사 승인 + 본인인증 유지. 승인은 그대로인데 이름 · 연락처를 바꿔 본인인증만 풀린 경우
  const reverifyOnly = !e.verified && needsReverify(me)
  // 지원서 없이 나에게 온 배차 (회사 직접 배차 등, 알림에서 열었을 때)
  const mineAssigned = !mine && !open && e.blockedReason === MY_ASSIGNMENT
  // 일정 줄: 서버 첫 실패 사유가 일정 문제면 그 문장(날짜 · 시각 포함)을 그대로
  const scheduleBad = tooMany || e.scheduleConflict === true
  const scheduleText = !scheduleBad ? '겹치는 운송이 없어요'
    : tooMany || (e.blockedReason ?? '').includes('시간이 겹칩니다') ? e.blockedReason
    : '다른 운송과 3시간 안으로 시간이 겹쳐요'
  // 지원 조건 (서버 값 그대로, 화면에서 다시 계산하지 않음). short = 접힌 줄 요약 · 버튼 밖 이유와 같은 말
  const checks = !elig ? [] : [
    ...(e.pickupPassed === true ? [{ key: 'pickup', ok: false, text: '상차 시각이 지난 요청이에요', short: '상차 시각이 지났어요' }] : []),
    { key: 'verified', ok: !!e.verified, text: e.verified ? '기사 인증을 마쳤어요' : reverifyOnly ? '이름이나 연락처가 바뀌어 본인인증을 다시 해야 해요' : '기사 인증이 필요해요',
      short: reverifyOnly ? '본인인증을 다시 해야 해요' : '기사 인증이 필요해요' },
    { key: 'drivable', ok: !!e.drivable, text: e.drivable ? '운행 가능 상태예요' : '운행이 꺼져 있어요. 요청 찾기 맨 위에서 켤 수 있어요', short: '운행이 꺼져 있어요' },
    ...(e.licenseValid !== undefined ? [{ key: 'license', ok: !!e.licenseValid,
      text: e.licenseValid ? '면허 유효기간이 남아 있어요' : '면허 유효기간이 지났어요. 기사 인증에서 면허를 갱신해 주세요', short: '면허 갱신이 필요해요' }] : []),
    ...(e.scheduleConflict !== undefined ? [{ key: 'schedule', ok: !scheduleBad, text: scheduleText,
      short: tooMany ? '진행 중인 운송이 꽉 찼어요' : '다른 운송과 시간이 겹쳐요' }] : []),
    { key: 'vehicle', ok: !!e.hasSuitableVehicle,
      text: !e.hasSuitableVehicle ? `조건에 맞는 ${vehicleName}이 없어요` : `조건에 맞는 ${vehicleName}`,
      plate: e.hasSuitableVehicle ? e.suitablePlateNumber : null, plateLabel: vehicleName, short: `맞는 ${vehicleName}이 없어요` },
  ]
  // 운행만 꺼져 있음 = 위 조건 목록(지원 조건 펼치기가 그리는 것과 같은 목록)에서 운행 말고는 모두 충족
  //   → 막지 않고 [운행 켜고 지원하기] (요청 찾기 미리보기와 같음). 목록에 조건이 늘어도 그 조건이 안 되면 자연히 막힘
  const driveOnly = open && !mine && !!elig && !e.drivable
    && e.blockedReason === '배차 가능 상태를 켜야 수락할 수 있습니다.'
    && checks.every((c) => c.ok || c.key === 'drivable')
  const blocked = driveOnly ? ''
    : !open ? (mineAssigned ? '내가 배차받은 운송이에요' : '이미 배차된 요청이에요')
    : !elig ? '지원 조건을 확인하지 못했어요'
    : e.pickupPassed === true ? '상차 시각이 지났어요'
    : !e.verified ? (reverifyOnly ? '본인인증을 다시 해야 해요' : '기사 인증이 필요해요')
    : !e.drivable ? '운행이 꺼져 있어요'
    : e.licenseValid === false ? '면허 갱신이 필요해요'
    : tooMany ? '진행 중인 운송이 꽉 찼어요'
    : e.scheduleConflict === true ? '다른 운송과 시간이 겹쳐요'
    : !e.hasSuitableVehicle ? `맞는 ${vehicleName}이 없어요`
    : !e.canApply ? (e.blockedReason || '지금은 지원할 수 없어요')
    : ''
  const label = busy ? '지원 중…' : driveOnly ? '운행 켜고 지원하기' : '이 요청에 지원하기'
  const descId = 'apply-checks'
  const canGo = !mine && !blocked && open
  // 선정된 지원서의 배차 상태 (P3-5)
  const asg = mine?.status === 'SELECTED' ? mine.assignmentStatus : null
  const awaiting = asg === 'PENDING' && mine.shipmentAssignmentId != null
  const confirmedTo = CONFIRMED.includes(asg) ? ['/driver/ongoing', '진행 중에서 보기'] : FINISHED.includes(asg) ? ['/driver/history', '운송 내역에서 보기'] : null
  const statusText = awaiting ? '선정됐어요 · 배차를 수락해 주세요'
    : confirmedTo ? '배차가 확정됐어요'
    : mine?.status === 'SELECTED' ? '선정됐어요'
    : '지원했어요 · 화주가 검토 중이에요'
  const routeShort = `${areaShort(data.pickupSido, data.pickupSigungu)} → ${areaShort(data.deliverySido, data.deliverySigungu)}`
  const decision = (layout) => (
    <AssignmentDecision
      assignmentId={mine.shipmentAssignmentId}
      summary={{ route: routeShort, pickupAt: data.pickupAt, fare: data.estimatedFare }}
      deadline={mine.acceptDeadline}
      layout={layout}
      onDone={onDecision}
    />
  )
  const textLink = `inline-flex min-h-12 items-center rounded-none text-[16px] font-extrabold text-neutral-900 underline underline-offset-4 ${FOCUS}`

  // 해결 링크 (지금과 같은 규칙으로 한 개): 인증 · 면허 → 기사 인증, 아니면 차량 → 차량 등록, 아니면 운행 → 운행 켜러 (요청 찾기 맨 위 스위치)
  //   운행만 꺼져 있으면 링크 없이 [운행 켜고 지원하기] 로 바로 (driveOnly)
  const fix = mine || driveOnly ? null
    : !e.verified ? { key: 'verified', to: '/driver/verify', label: reverifyOnly ? '본인인증 다시 하러 가기' : '기사 인증하러 가기' }
    : e.licenseValid === false ? { key: 'license', to: '/driver/verify', label: '면허 갱신하러 가기' }
    : !e.hasSuitableVehicle && vehicleUsage !== 'COMPANY_PROVIDED' ? { key: 'vehicle', to: '/driver/vehicles/new', label: '맞는 차량 등록하러 가기' }
    : !e.drivable ? { key: 'drivable', to: '/driver/open', label: '운행 상태 켜러 가기' }
    : null
  // 펼치기에 그릴 줄: 해결 링크 한 개를 붙이고, 운행만 꺼짐이면 운행 줄은 실패가 아닌 참고(warn, 주황 네모)
  const checkRows = checks.map((c) => (
    driveOnly && c.key === 'drivable' ? { ...c, warn: true, text: '운행 꺼져 있음 · 지원하면 같이 켜져요', short: '운행은 지원하면 같이 켜져요' }
      : fix && c.key === fix.key ? { ...c, fix } : c
  ))

  // 상태 네모: 선정된 지원서 = 선정됨(파랑), 그 밖은 요청 상태 (배차 대기 = 주황)
  const statusBox = mine?.status === 'SELECTED' ? { tone: 'go', text: '선정됨' }
    : { tone: open ? 'wait' : data.status === 'CANCELLED' ? 'off' : FINISHED.includes(data.status) ? 'done' : 'go', text: shipmentStatusLabel(data.status) }
  const points = pointsOf(data)
  const items = data.cargoItems ?? []
  const mineTone = mine?.status === 'PENDING' ? 'text-green-700' : 'text-blue-700'

  // 지원 판 (PC 오른쪽 · 좁으면 왼쪽 판 안). useWide 로 한 곳에만 그림 → ref 가 하나씩
  const panel = (
    <ApplyPanel data={data} showFare={wide}>
      <VehicleChoice data={data} selected={selectedVehicle} disabled={busy || withdrawing || !open || !!mine} readOnly={!!mine || !open}
        onChange={usage => { setVehicleChoice({ id, usage }); setActionError('') }} />
      <EligibilityFold key={`${id}-${vehicleUsage}`} elig={elig} checks={checkRows} canGo={canGo} descId={descId} headRef={headRef} />
      {mine && (
        <p ref={statusRef} tabIndex={-1} className={`mt-4 flex items-start gap-2 text-[18px] font-black leading-7 ${mineTone} ${FOCUS}`}>
          {mine.status === 'PENDING' && <Icon name="check" className="mt-1" />}
          {statusText}
        </p>
      )}
      {/* 지원 · 철회 실패 안내: 늘 그려 두는 live 칸. 실패하면 여기로 스크롤 + 포커스 */}
      <div ref={errRef} tabIndex={-1} className="scroll-mt-20 outline-none">
        <Alert live tone="console" className="mt-3">{actionError}</Alert>
      </div>

      {/* PC: 판 안 버튼 (지원 · 철회 · 배차 수락) + 누를 수 없을 때 이유 한 줄 */}
      {wide && (mine ? (
        mine.status === 'PENDING' ? <Cta look="line" className="mt-3" onClick={onWithdraw} busy={withdrawing}>{withdrawing ? '철회 중…' : '지원 철회'}</Cta>
          : awaiting ? <div className="mt-3">{decision('panel')}</div>
          : confirmedTo && <Link to={confirmedTo[0]} className={`mt-3 ${CTA.line}`}>{confirmedTo[1]}</Link>
      ) : (
        <>
          {driveOnly && (
            <p id="apply-drive" className="mt-3 flex items-start gap-2 text-[16px] font-bold leading-6 text-amber-800">
              <Icon name="info" className="mt-0.5" />운행이 꺼져 있어요. 지원하면 운행도 같이 켜져요
            </p>
          )}
          <Cta ref={applyPcRef} look={driveOnly ? 'drive' : 'main'} className="mt-3" onClick={(ev) => onApply(ev, driveOnly)} busy={busy} disabled={!!blocked}
            aria-describedby={blocked ? `apply-reason ${descId}` : driveOnly ? `apply-drive ${descId}` : descId}>{label}</Cta>
          {blocked && <p id="apply-reason" className="mt-2.5 text-[16px] font-extrabold leading-6 text-neutral-800">{blocked}</p>}
          {mineAssigned && <Link to="/driver/ongoing" className={textLink}>진행 중에서 확인하기</Link>}
        </>
      ))}
    </ApplyPanel>
  )

  return (
    <div className="pb-52 lg:pb-32 xl:pb-0">
      {confirmDialog}
      <p className="sr-only" role="status">{notice}</p>
      {back}

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_420px] xl:items-start xl:gap-6">
        <article className="rounded-none border border-neutral-900 bg-white max-sm:-mx-4 max-sm:border-x-0">
          <div className="px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
            <DetailHead data={data} status={statusBox} titleRef={titleRef} />
            {!wide && <div className="mt-4">{panel}</div>}
          </div>
          {/* 확인용 펼치기: 처음엔 모두 접힘 (PC · 휴대폰 같음), 기억하지 않음 */}
          <div key={id}>
            <Fold title="경로" summary={routeSummary(data, points)}><StopList points={points} items={items} /></Fold>
            <Fold title="화물" summary={cargoSummary(data)}><CargoList data={data} points={points} /></Fold>
            <Fold title="조건" summary={conditionSummary(data)}><FactList facts={conditionFacts(data)} /></Fold>
            {data.vehicleProvisionType !== 'DRIVER_PROVIDED' && <div className="px-4"><VehicleLoanPanel shipmentId={data.shipmentId} /></div>}
          </div>
        </article>

        {wide && <aside aria-label="지원" className="rounded-none border border-neutral-900 bg-white p-5 xl:sticky xl:top-8">{panel}</aside>}
      </div>

      {/* 1280px 보다 좁을 때: 탭바 위에 고정된 운송비 + 지원(또는 철회 · 배차 수락) 버튼. 이유 · 내 상태는 버튼 위 한 줄 */}
      {!wide && (
        <DetailBar
          fare={data.estimatedFare}
          line={!mine && blocked ? (
            <div className="flex items-center justify-between gap-3">
              <p id="apply-reason-m" className="line-clamp-2 min-w-0 text-[15px] font-extrabold leading-[22px] text-neutral-800">{blocked}</p>
              {mineAssigned && <Link to="/driver/ongoing" className={`shrink-0 ${textLink} text-[15px]`}>진행 중에서 확인하기</Link>}
            </div>
          ) : driveOnly ? (
            <p id="apply-drive-m" className="flex items-start gap-2 text-[15px] font-extrabold leading-[22px] text-amber-800">
              <Icon name="info" size={18} className="mt-0.5" /><span className="line-clamp-2 min-w-0">운행이 꺼져 있어요. 지원하면 운행도 같이 켜져요</span>
            </p>
          ) : mine && !awaiting ? (
            <p className={`truncate text-[15px] font-black leading-[22px] ${mineTone}`}>{mine.status === 'PENDING' ? '✓ ' : ''}{statusText}</p>
          ) : null}
        >
          {mine ? (
            mine.status === 'PENDING' ? <Cta look="line" onClick={onWithdraw} busy={withdrawing}>{withdrawing ? '철회 중…' : '지원 철회'}</Cta>
              : awaiting ? decision('panel')
              : confirmedTo && <Link to={confirmedTo[0]} className={CTA.line}>{confirmedTo[1]}</Link>
          ) : (
            <Cta ref={applyMobileRef} look={driveOnly ? 'driveBar' : 'bar'} onClick={(ev) => onApply(ev, driveOnly)} busy={busy} disabled={!!blocked}
              aria-describedby={blocked ? `apply-reason-m ${descId}` : driveOnly ? `apply-drive-m ${descId}` : descId}>{label}</Cta>
          )}
        </DetailBar>
      )}
    </div>
  )
}

const isGone = (err) => err?.response?.status === 404
/** 불러오기 실패 → 404 면 마감 안내, 그 밖은 오류 + 다시 불러오기 */
const failed = (id, err) => ({ id, data: null, error: isGone(err) ? '' : errorMessage(err), gone: isGone(err) })
