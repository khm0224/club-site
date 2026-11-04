import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { changeAssignment, getCurrentAssignments } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, DispatchBadge, Empty, FOCUS, Loading } from '../../components/common/ui'
import { DriverTitle } from '../../components/layout/DriverLayout'
import { dateTime, num, won } from '../../utils/format'

// 기사: 진행 중인 운송. 버튼 하나로 다음 단계(출발 → 상차 → 하차)로 넘깁니다.
// 운행 중에 보는 화면이라 "지금 할 일" 버튼을 경로 바로 아래, 크게 둔다.
const NEXT = {
  ASSIGNED: { step: 'depart', label: '출발하기', desc: '상차지로 출발할 때 눌러 주세요.' },
  DEPARTED: { step: 'pickup', label: '상차 완료', desc: '짐을 다 실었으면 눌러 주세요.' },
  PICKED_UP: { step: 'complete', label: '하차 완료', desc: '하차지에 짐을 내렸으면 눌러 주세요.' },
}
const STEPS = [['ASSIGNED', '수락', 'acceptedAt'], ['DEPARTED', '출발', 'departedAt'], ['PICKED_UP', '상차', 'pickedUpAt'], ['COMPLETED', '하차', 'completedAt']]

export default function OngoingPage() {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  const load = async () => {
    try {
      const res = await getCurrentAssignments()
      // 최근에 수락한 운송이 맨 위로 오게 정렬
      setList([...res.data].sort((a, b) => b.dispatchId - a.dispatchId))
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  useEffect(() => {
    let alive = true
    getCurrentAssignments()
      .then((res) => alive && setList([...res.data].sort((a, b) => b.dispatchId - a.dispatchId)))
      .catch((err) => alive && setError(errorMessage(err)))
    return () => { alive = false }
  }, [])

  const run = async (d, step, confirmMsg) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return
    setBusyId(d.dispatchId)
    setError('')
    try { await changeAssignment(d.dispatchId, step); await load() } catch (err) { setError(errorMessage(err)) } finally { setBusyId(null) }
  }

  return (
    <>
      <DriverTitle title="진행 중" desc={list && list.length > 0 ? `운송 ${list.length}건을 진행하고 있어요` : '수락한 운송을 단계대로 처리해요'} />
      <Alert>{error}</Alert>
      {!list && !error && <Loading />}
      {list && list.length === 0 && (
        <Empty title="진행 중인 운송이 없어요" desc="요청 찾기에서 수락할 요청을 골라 보세요."
          action={<Link to="/driver/open" className={`inline-flex h-11 items-center rounded-xl bg-indigo-700 px-5 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>요청 찾기</Link>} />
      )}
      <div className="space-y-5">
        {list?.map((d) => {
          const next = NEXT[d.status]
          const idx = STEPS.findIndex(([s]) => s === d.status)
          const busy = busyId === d.dispatchId
          return (
            <article key={d.dispatchId} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              {/* 머리: 상태 + 요금 */}
              <div className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-6">
                <div>
                  <DispatchBadge status={d.status} />
                  <p className="mt-2 text-[13px] text-slate-600">{d.companyName ?? '화주'} · 운송번호 {d.shipmentId} · {d.plateNumber}</p>
                </div>
                <p className="text-[24px] font-bold leading-none tabular-nums tracking-tight text-slate-900">{won(d.estimatedFee)}</p>
              </div>

              {/* 단계: 점 + 선, 지난 단계는 시각 */}
              <ol className="mt-5 grid grid-cols-4 px-5 sm:px-6" aria-label="진행 단계">
                {STEPS.map(([s, label, key], i) => {
                  const done = i <= idx
                  const cur = i === idx
                  return (
                    <li key={s} className="relative text-center" aria-current={cur ? 'step' : undefined}>
                      {i > 0 && <span className={`absolute right-1/2 top-[9px] h-0.5 w-full ${i <= idx ? 'bg-indigo-600' : 'bg-slate-200'}`} aria-hidden="true" />}
                      <span
                        className={`relative z-10 mx-auto grid h-5 w-5 place-items-center rounded-full ${
                          cur ? 'bg-indigo-600 ring-4 ring-indigo-100' : done ? 'bg-indigo-600' : 'border-2 border-slate-300 bg-white'
                        }`}
                        aria-hidden="true"
                      >
                        {done && !cur && (
                          <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>
                        )}
                      </span>
                      <span className={`mt-2 block text-[13px] font-semibold ${done ? 'text-slate-900' : 'text-slate-500'}`}>{label}</span>
                      <span className="block text-[12px] tabular-nums text-slate-600">{d[key] ? dateTime(d[key]).split(' ')[1] : ' '}</span>
                    </li>
                  )
                })}
              </ol>

              {/* 경로 */}
              <ol className="relative mx-5 mt-5 space-y-3 border-t border-slate-100 pl-6 pt-4 text-[16px] text-slate-900 sm:mx-6">
                <span className="absolute bottom-3 left-[6px] top-7 w-px bg-slate-300" aria-hidden="true" />
                <li className="relative">
                  <span className="absolute -left-6 top-[7px] h-[13px] w-[13px] rounded-full bg-indigo-600" aria-hidden="true" />
                  <span className="block text-[13px] font-semibold text-slate-600">상차 {dateTime(d.pickupAt)}</span>
                  {d.pickupAddress}
                </li>
                <li className="relative">
                  <span className="absolute -left-6 top-[7px] h-[13px] w-[13px] rounded-full border-2 border-indigo-600 bg-white" aria-hidden="true" />
                  <span className="block text-[13px] font-semibold text-slate-600">도착 기한 {dateTime(d.deliveryDueAt)}</span>
                  {d.deliveryAddress}
                </li>
              </ol>

              {/* 지금 할 일 */}
              {next && (
                <div className="mx-5 mt-5 rounded-xl bg-indigo-50 p-4 sm:mx-6">
                  <p className="text-[15px] font-semibold text-indigo-900">지금 할 일 · {next.desc}</p>
                  <Button size="lg" className="mt-3 h-14 w-full text-[18px]" disabled={busy}
                    onClick={() => run(d, next.step, next.step === 'complete' ? '하차 완료 처리할까요? 완료 후에는 되돌릴 수 없습니다.' : null)}>
                    {busy ? '처리 중…' : next.label}
                  </Button>
                  {d.status === 'ASSIGNED' && (
                    <Button variant="danger" className="mt-2 h-11 w-full" disabled={busy}
                      onClick={() => run(d, 'cancel', '배차를 취소할까요? 요청은 다시 다른 기사님께 공개됩니다.')}>배차 취소</Button>
                  )}
                  {d.status !== 'ASSIGNED' && <p className="mt-2 text-[13px] text-indigo-900/80">출발 후에는 배차를 취소할 수 없어요.</p>}
                </div>
              )}

              {/* 받는 분 + 화물 */}
              <div className="mt-5 border-t border-slate-100 px-5 pb-5 pt-1 sm:px-6">
                <dl className="divide-y divide-slate-100 text-[15px]">
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-slate-600">받는 분</dt>
                    <dd className="flex items-center gap-3 font-medium text-slate-900">
                      {d.receiverName ?? '-'}
                      {d.receiverPhone && (
                        <a href={`tel:${d.receiverPhone}`} className={`inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-[14px] font-semibold text-indigo-700 ring-1 ring-slate-300 hover:bg-slate-50 ${FOCUS}`}>
                          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" /></svg>
                          전화
                        </a>
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3">
                    <dt className="text-slate-600">화물</dt>
                    <dd className="text-right font-medium text-slate-900">{d.cargoType}, {num(d.cargoWeight, 'kg')}</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3">
                    <dt className="shrink-0 text-slate-600">요청 사항</dt>
                    <dd className="text-right font-medium text-slate-900">{d.memo ?? '-'}</dd>
                  </div>
                </dl>
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}
