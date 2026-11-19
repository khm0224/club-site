import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { assignDriver, getApplicants, getAssignableDrivers, rejectApplication, selectApplication } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Empty, FOCUS, FOCUS_IN, Loading, Plate, Segment, Sheet } from '../common/ui'
import { useConfirm } from '../common/useConfirm'
import DriverAvatar from '../common/DriverAvatar'
import { useReason } from '../common/useReason'
import { APPLICATION_STATUS, affiliationLabel, elapsedText, num, toMs, vehicleLabel, won } from '../../utils/format'

/*
 * 요청 상세 (화주) 오른쪽 열 — 배차 대기(REQUESTED) 동안 "배차 기사" 칸 대신
 *   ApplicantsCard   : 지원자 목록 · 선정 · 거절 (P3-4). 묶음 요청이면 묶음 전체 지원서
 *   DirectAssignCard : 회사 요청만, 접힌 "우리 회사 기사에게 바로 배차" (P3-5b). 권한 없음(403) · 개인 요청(400)이면 조용히 숨김
 * 선정 · 직접 배차 모두 배차는 PENDING → 기사님이 수락해야 확정. 성공 · 409 뒤에는 onChanged() 로 상세를 다시 불러옴
 * 목록은 상세를 새로 불러올 때마다(refreshKey = 상세 갱신 시각, 30초 폴링 포함) 조용히 다시 불러옴
 * 버튼은 48px (size lg), 누를 수 없으면 이유를 버튼 밖 한 줄로 (design.md 8.2 #4)
 */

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
  const [confirm, confirmDialog] = useConfirm()
  const [ask, reasonDialog] = useReason()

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
      <div className="px-5 py-4">
        <Alert live>{loadError}</Alert>
        <Button variant="outline" busy={retrying} onClick={retry} className="mt-3">다시 불러오기</Button>
      </div>
    )
  } else if (items == null) {
    body = <Loading />
  } else if (items.length === 0) {
    body = (
      <Empty
        bare
        title="아직 지원한 기사님이 없어요"
        desc={`${vehicleLabel(data.requiredVehicleType)} ${num(data.requiredTonnage, '톤')} 이상 차를 가진 인증 기사님께 보이고 있어요.`}
      />
    )
  } else {
    body = (
      <>
        {hasOthers && (
          <div className="px-5 pt-4">
            <Segment
              label="지원 보기"
              labelClassName="sr-only"
              value={view}
              onChange={setView}
              options={[{ value: 'PENDING', label: '검토 중' }, { value: 'ALL', label: '전체' }]}
            />
          </div>
        )}
        {shown.length === 0 ? (
          <p className="px-5 py-6 text-center text-[14px] text-slate-600">검토 중인 지원이 없어요.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map((a) => (
              <ApplicantRow key={a.shipmentApplicationId} a={a} now={now} bundle={bundle} busy={busyId === a.shipmentApplicationId} locked={busyId != null} onSelect={onSelect} onReject={onReject} />
            ))}
          </ul>
        )}
      </>
    )
  }

  return (
    <Sheet title={<span ref={headingRef} tabIndex={-1} className={`rounded ${FOCUS}`}>지원자</span>} right={items && <span className="text-[13px] font-semibold text-slate-600">검토 중 {pending.length}명</span>}>
      {confirmDialog}
      {reasonDialog}
      {/* 선정 실패(권한 · 이미 배차됨 등) 서버 문구. 칸은 늘 그려 둠 → 새 오류를 낭독기가 확실히 읽음 */}
      <Alert live className="border-b border-slate-100 px-5 py-3">{actionError}</Alert>
      {body}
    </Sheet>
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
    <li className="px-5 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <DriverAvatar url={a.driver?.profileImageUrl} name={a.driver?.name} />
          <div className="min-w-0">
            <p className="break-words text-[16px] font-bold text-slate-900">{a.driver?.name} 기사님</p>
            <p className="mt-0.5 text-[13px] tabular-nums text-slate-600">
              {[ratingText(a.driver), applied, bundle && `요청 #${a.shipmentId}`].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <p className="flex shrink-0 items-center gap-2 text-[14px] font-semibold text-slate-800">
          <span className={`h-2 w-2 shrink-0 rounded-full ${st?.dot ?? 'bg-slate-400'}`} aria-hidden="true" />
          {a.statusLabel ?? st?.label ?? a.status}
        </p>
      </div>

      {a.vehicle ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Plate number={a.vehicle.plateNumber} />
          <span className="text-[14px] font-semibold text-slate-700">{vehicleText(a.vehicle)}</span>
        </div>
      ) : (
        <p className="mt-2 text-[14px] text-slate-600">차량은 선정 때 정해져요</p>
      )}

      {a.message && <p className="mt-3 whitespace-pre-line break-words rounded-md bg-slate-50 px-3 py-2 text-[14px] leading-relaxed text-slate-700">{a.message}</p>}
      {a.status === 'REJECTED' && a.rejectionReason && <p className="mt-2 break-words text-[13px] text-slate-600">거절 사유: {a.rejectionReason}</p>}

      {isPending && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button size="lg" disabled={!canSelect} busy={busy} aria-describedby={blocked ? reasonId : undefined} onClick={() => !locked && onSelect(a)}>
              {busy ? '선정 중…' : '선정'}
            </Button>
            <Button size="lg" variant="outline" onClick={() => !locked && onReject(a)}>거절</Button>
          </div>
          {blocked && <p id={reasonId} className="mt-2 text-[13px] text-slate-600">{blocked}</p>}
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
  const [confirm, confirmDialog] = useConfirm()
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
          <Button variant="outline" busy={retrying} onClick={retry} className="mt-3">다시 불러오기</Button>
        </div>
      )
    } else if (drivers == null) {
      body = <Loading />
    } else if (drivers.length === 0) {
      body = <p className="px-5 py-6 text-center text-[14px] text-slate-600">배차할 수 있는 소속 기사님이 없어요.</p>
    } else {
      body = (
        <ul className="divide-y divide-slate-100">
          {drivers.map((dr) => (
            <DriverRow key={dr.driverId} dr={dr} busy={busyId === dr.driverId} locked={busyId != null} onAssign={onAssign} />
          ))}
        </ul>
      )
    }
  }

  return (
    <Sheet>
      {confirmDialog}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
        className={`flex min-h-14 w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50 ${open ? 'rounded-t-lg' : 'rounded-lg'} ${FOCUS_IN}`}
      >
        <span className="min-w-0">
          <span className="block text-[16px] font-bold text-slate-900">우리 회사 기사에게 바로 배차</span>
          <span className="mt-0.5 block text-[13px] text-slate-600">지원을 기다리지 않고 소속 기사님께 배차를 요청해요.</span>
        </span>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 text-slate-600 ${open ? 'rotate-180' : ''}`} aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      <div id={panelId} hidden={!open} className="border-t border-slate-100">
        <Alert live className="border-b border-slate-100 px-5 py-3">{actionError}</Alert>
        {body}
      </div>
    </Sheet>
  )
}

function DriverRow({ dr, busy, locked, onAssign }) {
  const reasonId = useId()
  const can = !!dr.check?.canAssign
  const blocked = !can ? (dr.check?.blockedReason || '지금은 배차할 수 없어요') : null
  const plate = dr.check?.suitablePlateNumber
  return (
    <li className="px-5 py-4">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 break-words text-[16px] font-bold text-slate-900">{dr.name} 기사님</p>
        <span className="shrink-0 text-[14px] font-semibold text-slate-700">{affiliationLabel(dr.affiliationType)}</span>
      </div>
      <div className="mt-2">
        {plate ? <Plate number={plate} /> : <p className="text-[14px] text-slate-600">조건에 맞는 차가 없어요</p>}
      </div>
      <Button size="lg" className="mt-3 w-full" disabled={!can} busy={busy} aria-describedby={blocked ? reasonId : undefined} onClick={() => !locked && onAssign(dr)}>
        {busy ? '요청 중…' : '배차 요청'}
      </Button>
      {blocked && <p id={reasonId} className="mt-2 text-[13px] text-slate-600">{blocked}</p>}
    </li>
  )
}
