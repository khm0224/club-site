import { useEffect, useId, useRef, useState } from 'react'
import { actVehicleLoan, getVehicleLoan, getMyVehicleLoans } from '../../api/companyVehicleApi'
import { errorMessage } from '../../api/axios'
import { fullDateTime } from '../../utils/format'
import { CARD, officeBtn } from '../company/office'
import { Notice } from '../company/OfficeParts'
import { NOTE_SUB } from '../company/request-form/formStyles'
import { Icon } from './consoleIcons'
import { Input, consoleButtonClass } from './ui'

/*
 * 회사 차량 인수·반납 (요청 상세 · 차량 일정 상세 · 기사 요청 상세 · 진행 중)
 * mode: company = 화주 사무용(흰 판 · 상태 칩) / read · driver · return = 기사 콘솔(카드 안 한 칸 · 48px 버튼)
 * bare: 화주 쪽에서 이미 판 안에 들어갈 때(차량 일정 오른쪽 상세) 판 없이 위 구분선만
 */
const STATUS = { RESERVED: '차량 인수 전', IN_USE: '차량 사용 중', RETURNING: '복귀 중', RETURN_PENDING: '회사 반납 확인 대기', RETURNED: '반납 완료', CANCELLED: '차량 제공 취소' }
// 화주 칩 색: 회사가 할 일(반납 확인 대기)만 주황, 진행 중은 파랑 · 청록, 끝나면 초록, 시작 전 · 취소는 회색 (office.js STATUS_TONE 과 같은 색)
const LOAN_TONE = {
  RESERVED: { dot: 'bg-gray-400', chip: 'bg-gray-100 text-gray-700' },
  IN_USE: { dot: 'bg-blue-600', chip: 'bg-blue-50 text-blue-700' },
  RETURNING: { dot: 'bg-cyan-600', chip: 'bg-cyan-50 text-cyan-800' },
  RETURN_PENDING: { dot: 'bg-amber-600', chip: 'bg-amber-50 text-amber-800' },
  RETURNED: { dot: 'bg-green-600', chip: 'bg-green-50 text-green-800' },
  CANCELLED: { dot: 'bg-gray-400', chip: 'bg-gray-100 text-gray-600' },
}

export default function VehicleLoanPanel({ shipmentId, mode = 'read', refreshKey, initial, onChanged, bare = false }) {
  const headingId = useId()
  const [result, setResult] = useState({ shipmentId, data: initial || null, error: '' })
  const [retry, setRetry] = useState(0)
  const [busy, setBusy] = useState(false)
  const [hold, setHold] = useState(false)
  const [reason, setReason] = useState('')
  const sequence = useRef(0)
  const acting = useRef(false)
  const lifetime = useRef(null)
  useEffect(() => {
    const controller = new AbortController()
    const generation = { active: true }
    lifetime.current = generation
    const load = () => {
      if (acting.current) return
      const request = ++sequence.current
      getVehicleLoan(shipmentId, controller.signal).then(({ data }) => {
        if (!controller.signal.aborted && request === sequence.current) setResult({ shipmentId, data, error: '' })
      }).catch(error => { if (!controller.signal.aborted && request === sequence.current) setResult(previous => ({ shipmentId, data: previous.shipmentId === shipmentId ? previous.data : null, error: errorMessage(error) })) })
    }
    load()
    const interval = setInterval(load, 30000)
    return () => { generation.active = false; controller.abort(); clearInterval(interval) }
  }, [shipmentId, refreshKey, retry])
  const data = result.shipmentId === shipmentId ? result.data : null
  const action = async name => {
    if (acting.current) return
    acting.current = true
    const request = ++sequence.current
    const generation = lifetime.current
    setBusy(true)
    try {
      const response = await actVehicleLoan(shipmentId, name, name === 'hold' ? reason : undefined)
      if (!generation?.active || request !== sequence.current) return
      setResult({ shipmentId, data: response.data, error: '' })
      setHold(false); setReason(''); onChanged?.()
    } catch (error) { if (generation?.active && request === sequence.current) setResult(previous => ({ ...previous, error: errorMessage(error) })) }
    finally { acting.current = false; setBusy(false) }
  }
  if (!data && !result.error) return null
  const office = mode === 'company'
  const reload = () => setRetry(value => value + 1)
  const Heading = bare || mode === 'return' ? 'h3' : 'h2'
  const rows = data ? [
    ['인수 장소', [data.handoverAddress, data.handoverDetailAddress].filter(Boolean).join(' · ')],
    ['반납 장소', [data.returnAddress, data.returnDetailAddress].filter(Boolean).join(' · ')],
    ['반납 기한', <span className="tabular-nums">{fullDateTime(data.returnDueAt)}</span>],
    ['복귀 정보', <span className="tabular-nums">약 {Number(data.distanceKm || 0).toLocaleString()}km · 주행 약 {Math.ceil((data.durationSeconds || 0) / 60)}분 · 여유 {data.bufferMinutes}분</span>],
    ...(data.contactName || data.contactPhone ? [['반납 담당자', [data.contactName, data.contactPhone].filter(Boolean).join(' · ')]] : []),
    ...(data.instructions ? [['반납 안내', <span className="whitespace-pre-wrap">{data.instructions}</span>]] : []),
    ...(data.returnConfirmedAt ? [['반납 확인', <span className="tabular-nums">{fullDateTime(data.returnConfirmedAt)}</span>]] : []),
  ] : []
  const actions = data && [
    mode === 'return' && data.status === 'IN_USE' && ['primary', '차량 복귀 시작', () => action('start')],
    mode === 'return' && data.status === 'RETURNING' && ['primary', '차량 반납했어요', () => action('report')],
    mode === 'company' && data.status === 'RETURN_PENDING' && ['primary', '차량 반납 확인', () => action('confirm')],
    mode === 'company' && data.status === 'RETURN_PENDING' && ['outline', '확인 보류', () => setHold(value => !value)],
  ].filter(Boolean)
  const holdForm = hold && <form className="mt-3 flex flex-wrap items-start gap-2" onSubmit={event => { event.preventDefault(); action('hold') }}>
    <Input aria-label="반납 확인 보류 사유" required maxLength={500} value={reason} onChange={event => setReason(event.target.value)}
      className="min-w-0 flex-1 basis-60" placeholder="차량·열쇠 미확인 등 보류 사유" />
    <button type="submit" className={`${officeBtn('outline', 'lg')} disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-600 disabled:shadow-none`} disabled={busy || !reason.trim()}>보류 사유 전달</button>
  </form>

  if (office) {
    // 화주 사무용: 요청 상세에서는 흰 판(CARD), 차량 일정 오른쪽 상세 안에서는 판 없이 위 구분선(bare)
    const tone = LOAN_TONE[data?.status] ?? LOAN_TONE.CANCELLED
    return <section aria-labelledby={headingId} className={bare ? 'mt-5 border-t border-gray-200 pt-4' : `mt-4 pb-4 ${CARD}`}>
      <div className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 ${bare ? '' : 'px-5 pt-3.5'}`}>
        <Heading id={headingId} className="text-[16px] font-bold leading-6 text-gray-900">회사 차량 인수·반납</Heading>
        {data && <span className={`inline-flex h-[26px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-[14px] font-semibold leading-5 ${tone.chip}`}>
          <span className={`size-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />{STATUS[data.status] || data.status}
        </span>}
      </div>
      <div className={bare ? '' : 'px-5'}>
        {data && <>
          <dl className={`mt-2 grid gap-x-8 text-[14px] ${bare ? '' : '@3xl:grid-cols-2'}`}>
            {rows.map(([label, value]) => <div key={label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-b border-gray-100 py-2">
              <dt className="font-medium text-gray-600">{label}</dt>
              <dd className="break-words font-medium text-gray-900">{value}</dd>
            </div>)}
          </dl>
          {data.holdReason && <Notice tone="warn" className="mt-3">확인 보류: {data.holdReason}</Notice>}
          {actions.length > 0 && <div className="mt-3 flex flex-wrap gap-2">
            {actions.map(([variant, label, onClick]) => <button key={label} type="button" className={officeBtn(variant)} aria-busy={busy || undefined} disabled={busy} onClick={onClick}>{label}</button>)}
          </div>}
          {holdForm}
          <p className={`mt-3 ${NOTE_SUB}`}>차량 반납에 대한 별도 운행비는 지급되지 않습니다.</p>
        </>}
        {result.error && <Notice tone="error" role="alert" className="mt-3" detail={result.error}
          action={<button type="button" className={officeBtn('outline')} onClick={reload}>다시 조회</button>}>차량 인수·반납 정보를 불러오지 못했어요.</Notice>}
      </div>
    </section>
  }

  // 기사 콘솔: 카드 안 한 칸 (위 회색 선 · 제목 20px 900 · 이름 / 값 목록 · 48px 버튼). 요청 상세 · 진행 중 카드 · 반납할 차량 목록 공통
  return <section aria-labelledby={headingId} className="border-t border-neutral-300 px-4 py-4 sm:px-6 sm:py-5">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <Heading id={headingId} className="text-[19px] font-black leading-7 text-neutral-900 sm:text-[20px]">회사 차량 인수·반납</Heading>
      {data && <span className="text-[16px] font-extrabold leading-6 text-neutral-900">{STATUS[data.status] || data.status}</span>}
    </div>
    {data && <>
      {data.status === 'RESERVED' && mode === 'driver' && <p className="mt-2 border-l-4 border-neutral-900 bg-neutral-100 px-3 py-3 text-[16px] font-bold leading-6 text-neutral-900">회사 차량을 인수한 뒤 출발해 주세요. 출발 처리 시 차량 인수가 함께 기록됩니다.</p>}
      <dl className="mt-2">
        {rows.map(([label, value]) => <div key={label} className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 border-b border-neutral-200 py-2 last:border-b-0 sm:grid-cols-[112px_minmax(0,1fr)]">
          <dt className="text-[16px] font-bold leading-[26px] text-neutral-600">{label}</dt>
          <dd className="break-words text-[17px] font-extrabold leading-[26px] text-neutral-900 sm:text-[18px]">{value}</dd>
        </div>)}
      </dl>
      {data.holdReason && <p className="mt-3 flex items-start gap-2 text-[16px] font-extrabold leading-6 text-red-700"><Icon name="warn" className="mt-0.5" /><span className="min-w-0">회사 확인 보류: {data.holdReason}</span></p>}
      {actions.length > 0 && <div className="mt-3 grid gap-2 sm:flex">
        {actions.map(([variant, label, onClick]) => <button key={label} type="button" className={consoleButtonClass(variant, 'lg')} aria-busy={busy || undefined} disabled={busy} onClick={onClick}>{label}</button>)}
      </div>}
      <p className="mt-3 text-[15px] font-bold leading-[22px] text-neutral-600">차량 반납에 대한 별도 운행비는 지급되지 않습니다.</p>
    </>}
    {result.error && <div role="alert" className="mt-2 flex flex-wrap items-center gap-x-3 text-[16px] font-extrabold leading-6 text-red-700">
      <span className="flex min-w-0 items-start gap-2"><Icon name="warn" className="mt-0.5" /><span className="min-w-0">차량 인수·반납 정보를 불러오지 못했어요. {result.error}</span></span>
      <button type="button" className={consoleButtonClass('ghost')} onClick={reload}>다시 조회</button>
    </div>}
  </section>
}

export function DriverVehicleReturns({ refreshKey }) {
  const [data, setData] = useState([])
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const load = () => getMyVehicleLoans(controller.signal).then(response => {
      if (!controller.signal.aborted) { setData(response.data); setError('') }
    }).catch(err => { if (!controller.signal.aborted) setError(errorMessage(err)) })
    load()
    const interval = setInterval(load, 30000)
    return () => { controller.abort(); clearInterval(interval) }
  }, [refreshKey, retry])
  if (!data.length && !error) return null
  // 진행 중 화면 위: 수락 대기와 같은 머리(20px 900 + 건수) · 차량마다 진행 중 카드와 같은 판(먹색 테두리 · 먹색 띠)
  return <section className="mt-4" aria-labelledby="vehicle-returns-head">
    <h2 id="vehicle-returns-head" className="flex items-baseline gap-2 text-[20px] font-black leading-7 text-neutral-900">
      반납할 회사 차량
      {data.length > 0 && <span className="text-[16px] font-extrabold tabular-nums text-neutral-600">{data.length}대</span>}
    </h2>
    <div className="mt-2.5 space-y-4">
      {data.map(loan => <article key={loan.loanId} aria-label={`운송번호 ${loan.shipmentId} 회사 차량 반납`} className="-mx-4 rounded-none border-y border-neutral-900 bg-white sm:mx-0 sm:border">
        <p className="flex min-h-12 items-center bg-neutral-800 px-4 py-2 text-[16px] font-bold leading-6 text-white sm:px-5">운송번호 <span className="ml-1 tabular-nums">{loan.shipmentId}</span></p>
        <VehicleLoanPanel shipmentId={loan.shipmentId} initial={loan} mode="return" onChanged={() => setRetry(value => value + 1)} />
      </article>)}
    </div>
    {error && <div role="alert" className="mt-2 flex flex-wrap items-center gap-x-3 text-[16px] font-extrabold leading-6 text-red-700">
      <span className="flex min-w-0 items-start gap-2"><Icon name="warn" className="mt-0.5" /><span className="min-w-0">{error}</span></span>
      <button type="button" onClick={() => setRetry(value => value + 1)} className={consoleButtonClass('ghost')}>다시 조회</button>
    </div>}
  </section>
}
