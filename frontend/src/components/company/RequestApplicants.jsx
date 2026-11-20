import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { assignDriver, getApplicants, getAssignableDrivers, rejectApplication, selectApplication } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, FOCUS_IN, Loading } from '../common/ui'
import { useConfirm } from '../common/useConfirm'
import DriverAvatar from '../common/DriverAvatar'
import { useReason } from '../common/useReason'
import { APPLICATION_STATUS, affiliationLabel, elapsedText, num, toMs, vehicleLabel, won } from '../../utils/format'
import { officeBtn } from './office'
import { CardHead, PlateChip } from './OfficeParts'
import { PeriodSegment } from './OfficeFilters'
import Collapse, { Chevron } from './detail/Collapse'

/*
 * 요청 상세 (화주) 오른쪽 열 — 배차 대기(REQUESTED) 동안 "배차 기사" 칸 대신
 *   ApplicantsCard   : 지원자 목록 · 선정 · 거절 (P3-4). 묶음 요청이면 묶음 전체 지원서
 *   DirectAssignCard : 회사 요청만, 접힌 "우리 회사 기사에게 바로 배차" (P3-5b). 권한 없음(403) · 개인 요청(400)이면 조용히 숨김
 * 선정 · 직접 배차 모두 배차는 PENDING → 기사님이 수락해야 확정. 성공 · 409 뒤에는 onChanged() 로 상세를 다시 불러옴
 * 목록은 상세를 새로 불러올 때마다(refreshKey = 상세 갱신 시각, 30초 폴링 포함) 조용히 다시 불러옴
 * 버튼은 48px (size lg), 누를 수 없으면 이유를 버튼 밖 한 줄로 (design.md 8.2 #4)
 * 3차 사무용 (시안 화주요청상세 1번 "오른쪽 ① 기사" 자리): 두 칸 모두 판 없이 그림 → 상세 화면이 판 하나로 묶음
 *   (지원자 위 · 접힌 "우리 회사 기사에게 바로 배차" 아래). 버튼 44px · 가장 작은 글자 14px · 확인 · 사유 판은 skin="office"
 */
const DISABLED = 'disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-600 disabled:shadow-none'

const isBundle = (data) => (data.groupRequests?.length ?? 0) > 1
const vehicleText = (v) => `${vehicleLabel(v.vehicleType)} ${num(v.tonnage, '톤')}${v.hasLift ? ' · 리프트' : ''}`

/* ───────────── 지원자 ───────────── */
// onAssigned = 선정 성공 (상세를 다시 불러온 뒤 지금 상황 제목으로 포커스), onChanged = 거절 · 409 뒤 다시 불러오기
// headingRef = "지원자" 제목 (tabIndex -1, 직접 배차 칸이 숨겨질 때 포커스가 오는 자리)
export function ApplicantsCard({ data, now, refreshKey, headingRef, onChanged, onAssigned }) {
  const id = data.shipmentId
  const bundle = isBundle(data)
  const [items, setItems] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [retrying, setRetrying] = useState(false)
  const [actionError, setActionError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [view, setView] = useState('PENDING')
  const [confirm, confirmDialog] = useConfirm({ skin: 'office' })
  const [ask, reasonDialog] = useReason({ skin: 'office' })

  // 가장 마지막에 보낸 목록 요청의 응답만 반영
  // 실패: 아직 목록이 없으면(처음) 또는 loud(다시 불러오기)면 오류, 목록이 이미 있으면 조용히 그대로 (폴링 실패)
  const seq = useRef(0)
  const alive = useRef(true)
  const loaded = useRef(false)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  const load = useCallback((loud) => {
    const my = ++seq.current
    return getApplicants(id).then(
      (res) => {
        if (!alive.current || my !== seq.current) return
        loaded.current = true
        setItems(Array.isArray(res.data) ? res.data : [])
        setLoadError('')
      },
      (err) => {
        if (!alive.current || my !== seq.current) return
        if (loud || !loaded.current) setLoadError(errorMessage(err))
      },
    )
  }, [id])

  // 처음 + 상세가 새로 불러와질 때마다
  useEffect(() => { load(false) }, [load, refreshKey])

  const retry = async () => {
    setRetrying(true)
    await load(true)
    if (alive.current) setRetrying(false)
  }

  const fareOf = (shipmentId) => data.groupRequests?.find((m) => m.shipmentId === shipmentId)?.estimatedFare ?? data.estimatedFare

  const onSelect = async (a) => {
    const name = a.driver?.name ?? '기사'
    const ok = await confirm({
      title: `${name} 기사님을 선정할까요?`,
      desc: bundle
        ? '선정하면 기사님이 수락해야 배차가 확정돼요. 남은 차량이 없을 때 나머지 검토 중 지원은 자동으로 거절돼요.'
        : '선정하면 기사님이 수락해야 배차가 확정돼요. 나머지 검토 중 지원은 자동으로 거절돼요.',
      rows: [
        ['기사', `${name} 기사님`],
        ['차량', a.vehicle ? `${a.vehicle.plateNumber} · ${vehicleText(a.vehicle)}` : '조건에 맞는 차로 자동 지정'],
        ['운송비', won(fareOf(a.shipmentId))],
      ],
      okLabel: '선정하기',
    })
    if (!ok) return
    setActionError('')
    setBusyId(a.shipmentApplicationId)
    try {
      await selectApplication(a.shipmentApplicationId)
      if (alive.current) await onAssigned()
    } catch (err) {
      if (!alive.current) return
      setActionError(errorMessage(err))
      if (err?.response?.status === 409) onChanged() // 이미 배차됨 · 검토 중 아님 → 최신 상태로
    } finally {
      if (alive.current) setBusyId(null)
    }
  }

  const onReject = async (a) => {
    const name = a.driver?.name ?? '기사'
    setActionError('')
    const res = await ask({
      title: `${name} 기사님의 지원을 거절할까요?`,
      desc: '거절한 지원은 되돌릴 수 없어요.',
      label: '거절 사유',
      placeholder: '예: 요청한 날짜에 맞는 차가 필요해요',
      okLabel: '거절하기',
      danger: true,
      onSubmit: (reason) => rejectApplication(a.shipmentApplicationId, reason),
    })
    if (res && alive.current) onChanged()
  }

  const pending = items?.filter((a) => a.status === 'PENDING') ?? []
  const hasOthers = (items?.length ?? 0) > pending.length
  const shown = view === 'ALL' || !hasOthers ? items ?? [] : pending

  let body
  if (items == null && loadError) {
    body = (
      <div className="px-5 pb-4 pt-2">
        <Alert live>{loadError}</Alert>
        <button type="button" aria-busy={retrying || undefined} onClick={retrying ? undefined : retry} className={`mt-3 ${officeBtn('outline')}`}>{retrying ? '불러오는 중…' : '다시 불러오기'}</button>
      </div>
    )
  } else if (items == null) {
    body = <Loading />
  } else if (items.length === 0) {
    body = (
      <p className="px-5 pb-4 pt-2 text-[15px] leading-[22px] text-gray-700">
        아직 지원한 기사님이 없어요. {vehicleLabel(data.requiredVehicleType)} {num(data.requiredTonnage, '톤')} 이상 차를 가진 인증 기사님께 보이고 있어요.
      </p>
    )
  } else {
    body = (
      <>
        {hasOthers && (
          <div className="px-5 pt-3">
            <PeriodSegment label="지원 보기" value={view} onChange={setView} options={[{ value: 'PENDING', label: '검토 중' }, { value: 'ALL', label: '전체' }]} />
          </div>
        )}
        {shown.length === 0 ? (
          <p className="px-5 py-6 text-center text-[15px] text-gray-700">검토 중인 지원이 없어요.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {shown.map((a) => (
              <ApplicantRow key={a.shipmentApplicationId} a={a} now={now} bundle={bundle} busy={busyId === a.shipmentApplicationId} locked={busyId != null} onSelect={onSelect} onReject={onReject} />
            ))}
          </ul>
        )}
      </>
    )
  }

  return (
    <>
      {confirmDialog}
      {reasonDialog}
      <CardHead id="apl-h" headRef={headingRef} title="지원한 기사님" right={items && <span className="text-[14px] font-semibold text-gray-600">검토 중 {pending.length}명</span>} />
      {/* 선정 실패(권한 · 이미 배차됨 등) 서버 문구. 칸은 늘 그려 둠 → 새 오류를 낭독기가 확실히 읽음 */}
      <Alert live className="px-5 pt-2">{actionError}</Alert>
      {body}
    </>
  )
}

// P6-3 받은 평가 (서버 DriverBrief): "평점 4.3 · 12건", 평가 없으면 "평가 없음" — 글자만 (별 · 색 없음)
const ratingText = (d) => {
  if (!d) return null
  const avg = d.ratingAverage == null ? null : Number(d.ratingAverage)
  return avg == null || Number.isNaN(avg) ? '평가 없음' : `평점 ${avg.toFixed(1)} · ${num(d.ratingCount ?? 0)}건`
}

function ApplicantRow({ a, now, bundle, busy, locked, onSelect, onReject }) {
  const reasonId = useId()
  const st = APPLICATION_STATUS[a.status]
  const at = toMs(a.appliedAt)
  const ago = at != null ? elapsedText(Math.max(0, now - at)) : null
  const applied = ago == null ? null : ago === '방금' ? '방금 지원' : `${ago} 전 지원`
  const isPending = a.status === 'PENDING'
  const canSelect = !!a.check?.canSelect
  const blocked = isPending && !canSelect ? (a.check?.blockedReason || '지금은 선정할 수 없어요') : null
  return (
    <li className="px-5 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <DriverAvatar url={a.driver?.profileImageUrl} name={a.driver?.name} />
          <div className="min-w-0">
            <p className="break-words text-[16px] font-semibold leading-6 text-gray-900">{a.driver?.name} 기사님</p>
            <p className="text-[14px] leading-5 tabular-nums text-gray-600">
              {[ratingText(a.driver), applied, bundle && `요청 #${a.shipmentId}`].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <p className="flex shrink-0 items-center gap-2 text-[14px] font-semibold text-gray-800">
          <span className={`h-2 w-2 shrink-0 rounded-full ${st?.dot ?? 'bg-slate-400'}`} aria-hidden="true" />
          {a.statusLabel ?? st?.label ?? a.status}
        </p>
      </div>

      {a.vehicle ? (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2.5 text-[14px] font-semibold leading-5 text-gray-700">
          <PlateChip number={a.vehicle.plateNumber} />
          <span>{vehicleText(a.vehicle)}</span>
        </div>
      ) : (
        <p className="mt-2 text-[14px] text-gray-600">차량은 선정 때 정해져요</p>
      )}

      {a.message && <p className="mt-2.5 whitespace-pre-line break-words text-[14px] leading-5 text-gray-700">“{a.message}”</p>}
      {a.status === 'REJECTED' && a.rejectionReason && <p className="mt-2 break-words text-[14px] text-gray-600">거절 사유: {a.rejectionReason}</p>}

      {isPending && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => !locked && onReject(a)} className={officeBtn('outline', 'lg')}>거절</button>
            {/* busy 규칙은 Button 과 같음: 색 · 포커스 그대로, 누름만 막고 aria-busy */}
            <button type="button" disabled={!canSelect} aria-busy={busy || undefined} aria-describedby={blocked ? reasonId : undefined} onClick={busy ? undefined : () => !locked && onSelect(a)} className={`${officeBtn('primary', 'lg')} ${DISABLED}`}>
              {busy ? <><Spinner />선정 중…</> : '선정하기'}
            </button>
          </div>
          {blocked && <p id={reasonId} className="mt-2 text-[14px] text-gray-600">{blocked}</p>}
        </>
      )}
    </li>
  )
}

/* ───────────── 우리 회사 기사에게 바로 배차 ───────────── */
// onAssigned = 직접 배차 성공, onChanged = 409 뒤 다시 불러오기, onHidden = 403 · 400 으로 칸을 숨길 때 (포커스 옮기기)
export function DirectAssignCard({ data, onChanged, onAssigned, onHidden }) {
  const id = data.shipmentId
  const panelId = useId()
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState(false) // 403 · 400 → 칸째로 숨김
  const [drivers, setDrivers] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [retrying, setRetrying] = useState(false)
  const [actionError, setActionError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [confirm, confirmDialog] = useConfirm({ skin: 'office' })
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  const load = useCallback(async () => {
    try {
      const res = await getAssignableDrivers(id)
      if (!alive.current) return
      setDrivers(Array.isArray(res.data) ? res.data : [])
      setLoadError('')
    } catch (err) {
      if (!alive.current) return
      const status = err?.response?.status
      if (status === 403 || status === 400) {
        // 역할 없음 · 개인 요청: 오류 없이 숨김. 누른 펼침 버튼이 사라지니 포커스는 지원자 칸 제목으로
        setHidden(true)
        onHidden?.()
      } else setLoadError(errorMessage(err))
    }
  }, [id, onHidden])

  // 회사 요청만 (상세에 requestType 이 없어 보낸 회사 이름으로 판단. 개인 요청은 companyName = null)
  if (!data.companyName || hidden) return null

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next) {
      setActionError('')
      load()
    }
  }
  const retry = async () => {
    setRetrying(true)
    await load()
    if (alive.current) setRetrying(false)
  }

  const onAssign = async (dr) => {
    const ok = await confirm({
      title: `${dr.name} 기사님께 배차를 요청할까요?`,
      desc: '기사님이 수락해야 배차가 확정돼요.',
      rows: [
        ['기사', `${dr.name} 기사님`],
        ['소속', affiliationLabel(dr.affiliationType)],
        ['차량', dr.check?.suitablePlateNumber ?? '조건에 맞는 차로 자동 지정'],
        ['운송비', won(data.estimatedFare)],
      ],
      okLabel: '배차 요청',
    })
    if (!ok) return
    setActionError('')
    setBusyId(dr.driverId)
    try {
      await assignDriver(id, { driverId: dr.driverId })
      if (alive.current) await onAssigned()
    } catch (err) {
      if (!alive.current) return
      setActionError(errorMessage(err))
      if (err?.response?.status === 409) { load(); onChanged() }
    } finally {
      if (alive.current) setBusyId(null)
    }
  }

  let body = null
  if (open) {
    if (drivers == null && loadError) {
      body = (
        <div className="px-5 py-4">
          <Alert live>{loadError}</Alert>
          <button type="button" aria-busy={retrying || undefined} onClick={retrying ? undefined : retry} className={`mt-3 ${officeBtn('outline')}`}>{retrying ? '불러오는 중…' : '다시 불러오기'}</button>
        </div>
      )
    } else if (drivers == null) {
      body = <Loading />
    } else if (drivers.length === 0) {
      body = <p className="px-5 py-6 text-center text-[15px] text-gray-700">배차할 수 있는 소속 기사님이 없어요.</p>
    } else {
      body = (
        <ul className="divide-y divide-gray-100">
          {drivers.map((dr) => (
            <DriverRow key={dr.driverId} dr={dr} busy={busyId === dr.driverId} locked={busyId != null} onAssign={onAssign} />
          ))}
        </ul>
      )
    }
  }

  return (
    <div className="border-t border-gray-100">
      {confirmDialog}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
        className={`flex min-h-12 w-full items-center justify-between gap-3 px-5 py-2.5 text-left transition-colors duration-(--co-d1) hover:bg-gray-50 motion-reduce:transition-none ${FOCUS_IN}`}
      >
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold leading-[22px] text-gray-800">우리 회사 기사에게 바로 배차</span>
          <span className="block text-[14px] leading-5 text-gray-600">지원을 기다리지 않고 소속 기사님께 배차를 요청해요.</span>
        </span>
        <span className="text-gray-600"><Chevron open={open} /></span>
      </button>
      <Collapse id={panelId} open={open}>
        <div className="border-t border-gray-100">
          <Alert live className="px-5 pt-3">{actionError}</Alert>
          {body}
        </div>
      </Collapse>
    </div>
  )
}

function DriverRow({ dr, busy, locked, onAssign }) {
  const reasonId = useId()
  const can = !!dr.check?.canAssign
  const blocked = !can ? (dr.check?.blockedReason || '지금은 배차할 수 없어요') : null
  const plate = dr.check?.suitablePlateNumber
  return (
    <li className="px-5 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 break-words text-[16px] font-semibold leading-6 text-gray-900">{dr.name} 기사님</p>
        <span className="shrink-0 text-[14px] font-semibold text-gray-700">{affiliationLabel(dr.affiliationType)}</span>
      </div>
      <div className="mt-2">
        {plate ? <PlateChip number={plate} /> : <p className="text-[14px] text-gray-600">조건에 맞는 차가 없어요</p>}
      </div>
      <button type="button" disabled={!can} aria-busy={busy || undefined} aria-describedby={blocked ? reasonId : undefined} onClick={busy ? undefined : () => !locked && onAssign(dr)} className={`mt-3 w-full ${officeBtn('primary', 'lg')} ${DISABLED}`}>
        {busy ? <><Spinner />요청 중…</> : '배차 요청'}
      </button>
      {blocked && <p id={reasonId} className="mt-2 text-[14px] text-gray-600">{blocked}</p>}
    </li>
  )
}

/** 보내는 동안만 도는 아이콘 (반복은 이때만, 움직임 줄이기면 멈춤) */
function Spinner() {
  return (
    <span className="inline-flex motion-safe:animate-[co-turn_700ms_linear_infinite]">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M21 12a9 9 0 11-6.2-8.6" /></svg>
    </span>
  )
}
