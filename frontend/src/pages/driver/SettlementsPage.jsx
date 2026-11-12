import { useCallback, useEffect, useState } from 'react'
import { getMySettlements } from '../../api/settlementApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, LineIcon, Loading, PageHead, Pagination, SettlementBadge } from '../../components/common/ui'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { asPage, dateTime, won } from '../../utils/format'

/*
 * P6-1 기사 정산 내역: 화주가 완료 확인한 운송마다 1건
 * 운임 - 수수료 = 받을 돈. 상태: 정산 대기 → 금액 확정 → 지급 완료 (보류 · 취소는 사유 표시)
 * 맨 위 요약: 이번 쪽 기준 받을 돈(지급 전) · 받은 돈(지급 완료)
 */
export default function SettlementsPage() {
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async (p) => {
    try {
      const res = await getMySettlements({ page: p, size: 10 })
      setData(asPage(res.data))
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])

  useEffect(() => { Promise.resolve().then(() => load(page)) }, [load, page])

  const rows = data?.content ?? []
  const waiting = rows.filter((r) => ['PENDING', 'CONFIRMED', 'ON_HOLD'].includes(r.status)).reduce((s, r) => s + Number(r.driverPayoutAmount ?? 0), 0)
  const paid = rows.filter((r) => r.status === 'PAID').reduce((s, r) => s + Number(r.driverPayoutAmount ?? 0), 0)

  return (
    <>
      <PageHead icon={<LineIcon d={DRIVER_ICON.settlements} />} tile="bg-emerald-100 text-emerald-700" group="기록" title="정산 내역"
        count={data ? data.totalElements : null} desc="화주가 완료 확인한 운송의 정산이에요. 운임에서 수수료를 뺀 금액을 받아요." />
      <Alert live className="mb-4">{error}</Alert>
      {!data && !error && <Loading />}
      {data && rows.length === 0 && <Empty title="아직 정산이 없어요" desc="운송을 마치고 화주가 완료 확인을 하면 여기에 생겨요." />}
      {rows.length > 0 && (
        <>
          <section aria-label="정산 요약" className="mb-4 grid grid-cols-2 overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="px-5 py-4"><p className="text-[13px] font-medium text-slate-500">받을 돈 (지급 전)</p><p className="mt-1 text-[20px] font-bold tabular-nums">{won(waiting)}</p></div>
            <div className="border-l border-slate-100 px-5 py-4"><p className="text-[13px] font-medium text-slate-500">받은 돈 (이 쪽)</p><p className="mt-1 text-[20px] font-bold tabular-nums text-emerald-700">{won(paid)}</p></div>
          </section>
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.settlementId} className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <SettlementBadge status={r.status} />
                    <p className="mt-2 truncate text-[15px] font-semibold text-slate-900">{r.shipmentTitle}</p>
                    <p className="text-[13px] text-slate-500">운송번호 {r.shipmentId} · {r.payeeName ? `${r.payeeName} 앞으로 지급` : '기사 개인 지급'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[13px] text-slate-500">받을 금액</p>
                    <p className="text-[22px] font-bold tabular-nums text-slate-900">{won(r.driverPayoutAmount)}</p>
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[14px] sm:grid-cols-4">
                  <div><dt className="text-slate-500">운임</dt><dd className="tabular-nums">{won(r.fareAmount)}</dd></div>
                  <div><dt className="text-slate-500">수수료 ({Math.round(Number(r.commissionRate) * 1000) / 10}%)</dt><dd className="tabular-nums">−{won(r.commissionAmount)}</dd></div>
                  <div><dt className="text-slate-500">확정</dt><dd>{r.confirmedAt ? dateTime(r.confirmedAt) : '-'}</dd></div>
                  <div><dt className="text-slate-500">지급</dt><dd>{r.paidAt ? dateTime(r.paidAt) : '-'}</dd></div>
                </dl>
                {r.holdReason && <p className="mt-2 text-[13px] text-rose-700">보류 사유: {r.holdReason}</p>}
                {r.cancelReason && <p className="mt-2 text-[13px] text-slate-600">취소 사유: {r.cancelReason}</p>}
              </li>
            ))}
          </ul>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
        </>
      )}
    </>
  )
}
