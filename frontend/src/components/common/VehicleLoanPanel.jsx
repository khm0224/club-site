import { useEffect, useRef, useState } from 'react'
import { actVehicleLoan, getVehicleLoan, getMyVehicleLoans } from '../../api/companyVehicleApi'
import { errorMessage } from '../../api/axios'
import { fullDateTime } from '../../utils/format'
import { officeBtn } from '../company/office'

const STATUS = { RESERVED: '차량 인수 전', IN_USE: '차량 사용 중', RETURNING: '복귀 중', RETURN_PENDING: '회사 반납 확인 대기', RETURNED: '반납 완료', CANCELLED: '차량 제공 취소' }

export default function VehicleLoanPanel({ shipmentId, mode = 'read', refreshKey, initial, onChanged }) {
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
  return <section aria-label="회사 차량 인수·반납" className="my-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 text-[14px] leading-6 text-gray-800">
    {data && <>
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-gray-900">회사 차량 인수·반납</h3><span className="font-semibold text-indigo-700">{STATUS[data.status] || data.status}</span></div>
      <dl className="mt-2 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1">
        <dt className="font-medium">인수 장소</dt><dd className="break-words">{[data.handoverAddress, data.handoverDetailAddress].filter(Boolean).join(' · ')}</dd>
        <dt className="font-medium">반납 장소</dt><dd className="break-words">{[data.returnAddress, data.returnDetailAddress].filter(Boolean).join(' · ')}</dd>
        <dt className="font-medium">반납 기한</dt><dd className="font-semibold">{fullDateTime(data.returnDueAt)}</dd>
        <dt className="font-medium">복귀 정보</dt><dd>약 {Number(data.distanceKm || 0).toLocaleString()}km · 주행 약 {Math.ceil((data.durationSeconds || 0) / 60)}분 · 여유 {data.bufferMinutes}분</dd>
        {(data.contactName || data.contactPhone) && <><dt className="font-medium">반납 담당자</dt><dd>{[data.contactName, data.contactPhone].filter(Boolean).join(' · ')}</dd></>}
        {data.instructions && <><dt className="font-medium">반납 안내</dt><dd className="whitespace-pre-wrap break-words">{data.instructions}</dd></>}
        {data.returnConfirmedAt && <><dt className="font-medium">반납 확인</dt><dd>{fullDateTime(data.returnConfirmedAt)}</dd></>}
      </dl>
      {data.status === 'RESERVED' && mode === 'driver' && <p className="mt-2">회사 차량을 인수한 뒤 출발해 주세요. 출발 처리 시 차량 인수가 함께 기록됩니다.</p>}
      {data.holdReason && <p className="mt-2 font-medium text-amber-800">확인 보류: {data.holdReason}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {mode === 'return' && data.status === 'IN_USE' && <button type="button" className={officeBtn('primary')} disabled={busy} onClick={() => action('start')}>차량 복귀 시작</button>}
        {mode === 'return' && data.status === 'RETURNING' && <button type="button" className={officeBtn('primary')} disabled={busy} onClick={() => action('report')}>차량 반납했어요</button>}
        {mode === 'company' && data.status === 'RETURN_PENDING' && <>
          <button type="button" className={officeBtn('primary')} disabled={busy} onClick={() => action('confirm')}>차량 반납 확인</button>
          <button type="button" className={officeBtn('outline')} disabled={busy} onClick={() => setHold(value => !value)}>확인 보류</button>
        </>}
      </div>
      {hold && <form className="mt-3 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); action('hold') }}>
        <input aria-label="반납 확인 보류 사유" required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} className="min-h-10 min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3" placeholder="차량·열쇠 미확인 등 보류 사유" />
        <button type="submit" className={officeBtn('outline')} disabled={busy || !reason.trim()}>보류 사유 전달</button>
      </form>}
      <p className="mt-2 text-gray-600">차량 반납에 대한 별도 운행비는 지급되지 않습니다.</p>
    </>}
    {result.error && <p role="alert" className="mt-2 text-red-700">차량 인수·반납 정보를 불러오지 못했어요. {result.error} <button type="button" className="underline" onClick={() => setRetry(value => value + 1)}>다시 조회</button></p>}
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
  return <section className="mt-4" aria-label="반납할 회사 차량">
    <h2 className="text-[17px] font-bold">반납할 회사 차량</h2>
    {data.map(loan => <VehicleLoanPanel key={loan.loanId} shipmentId={loan.shipmentId} initial={loan} mode="return" onChanged={() => setRetry(value => value + 1)} />)}
    {error && <p role="alert" className="mt-2 text-[14px] text-red-700">{error} <button type="button" onClick={() => setRetry(value => value + 1)} className="underline">다시 조회</button></p>}
  </section>
}
