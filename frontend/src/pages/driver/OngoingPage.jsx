import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { changeAssignment, getCurrentAssignments } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Card, DispatchBadge, Empty, InfoRow, Loading, PageTitle, Route } from '../../components/common/ui'
import { dateTime, num, won } from '../../utils/format'

// 기사: 진행 중인 운송. 버튼 하나로 다음 단계(출발 → 상차 → 하차)로 넘깁니다.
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
  useEffect(() => { load() }, [])

  const run = async (d, step, confirmMsg) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return
    setBusyId(d.dispatchId)
    setError('')
    try { await changeAssignment(d.dispatchId, step); await load() } catch (err) { setError(errorMessage(err)) } finally { setBusyId(null) }
  }

  return (
    <>
      <PageTitle title="진행 중" desc="수락한 운송의 단계를 순서대로 처리해 주세요." />
      <Alert>{error}</Alert>
      {!list && !error && <Loading />}
      {list && list.length === 0 && (
        <Empty title="진행 중인 운송이 없어요" desc="요청 찾기에서 수락할 요청을 골라 보세요."
          action={<Link to="/driver/open" className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white">요청 찾기</Link>} />
      )}
      <div className="space-y-6">
        {list?.map((d) => {
          const next = NEXT[d.status]
          const idx = STEPS.findIndex(([s]) => s === d.status)
          return (
            <Card key={d.dispatchId} className="p-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
                <div className="flex items-center gap-3"><DispatchBadge status={d.status} /><span className="text-sm text-slate-500">{d.companyName ?? '화주'} · #{d.shipmentId}</span></div>
                <p className="text-lg font-extrabold text-indigo-700">{won(d.estimatedFee)}</p>
              </div>

              <div className="grid gap-6 p-5 lg:grid-cols-[1fr_320px]">
                <div>
                  {/* 단계 표시 */}
                  <ol className="mb-6 grid grid-cols-4 gap-2 text-center text-xs font-semibold">
                    {STEPS.map(([s, label, key], i) => (
                      <li key={s}>
                        <div className={`mb-1.5 h-2 rounded-full ${i <= idx ? 'bg-indigo-600' : 'bg-slate-200'}`} />
                        <span className={i <= idx ? 'text-indigo-700' : 'text-slate-400'}>{label}</span>
                        <p className="font-normal text-slate-400">{d[key] ? dateTime(d[key]) : ''}</p>
                      </li>
                    ))}
                  </ol>
                  <Route from={d.pickupAddress} to={d.deliveryAddress} />
                  <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
                    <InfoRow label="상차 희망">{dateTime(d.pickupAt)}</InfoRow>
                    <InfoRow label="도착 기한">{dateTime(d.deliveryDueAt)}</InfoRow>
                    <InfoRow label="화물">{d.cargoType} · {num(d.cargoWeight, 'kg')}</InfoRow>
                    <InfoRow label="받는 분">{d.receiverName ? <>{d.receiverName} {d.receiverPhone && <a href={`tel:${d.receiverPhone}`} className="text-indigo-700">{d.receiverPhone}</a>}</> : '-'}</InfoRow>
                    <InfoRow label="배차 차량">{d.plateNumber}</InfoRow>
                    <InfoRow label="요청 사항">{d.memo}</InfoRow>
                  </div>
                </div>

                <div className="rounded-2xl bg-page p-5 lg:self-start">
                  {next && <p className="text-sm text-slate-600">{next.desc}</p>}
                  {next && (
                    <Button className="mt-4 w-full py-4 text-base" disabled={busyId === d.dispatchId}
                      onClick={() => run(d, next.step, next.step === 'complete' ? '하차 완료 처리할까요? 완료 후에는 되돌릴 수 없습니다.' : null)}>
                      {busyId === d.dispatchId ? '처리 중…' : next.label}
                    </Button>
                  )}
                  {d.status === 'ASSIGNED' && (
                    <Button variant="danger" className="mt-2 w-full" disabled={busyId === d.dispatchId}
                      onClick={() => run(d, 'cancel', '배차를 취소할까요? 요청은 다시 다른 기사님께 공개됩니다.')}>배차 취소</Button>
                  )}
                  {d.status !== 'ASSIGNED' && <p className="mt-3 text-xs text-slate-400">출발 후에는 배차를 취소할 수 없습니다.</p>}
                </div>
              </div>
            </Card>
          )
        })}
      </div>
    </>
  )
}
