import { useCallback, useEffect, useState } from 'react'
import { getMySettlementSummary, getMySettlements } from '../../api/settlementApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, Loading } from '../../components/common/ui'
import { SETTLEMENT_STATUS, asPage, dateTime, num, won } from '../../utils/format'
import Pager from './open-list/Pager'
import { SumBox, SumCell } from './trip-row/SumBox'
import TripHead from './trip-row/TripHead'
import { TripList, TripPanel } from './trip-row/TripPanel'
import TripRow from './trip-row/TripRow'

/*
 * P6-1 기사 정산 내역: 화주가 완료 확인한 운송마다 1건
 * 운임 - 수수료 = 받을 돈. 상태: 정산 대기 → 금액 확정 → 지급 완료 (보류 · 취소는 사유 표시)
 * 맨 위 요약 노란 상자: 내 정산 전체 기준 받을 돈(지급 전) · 받은 돈(지급 완료) — 서버 합계 API (D-30). 쪽을 넘겨도 그대로
 *   합계를 못 불러오면 상자만 숨기고 목록은 그대로
 * 모양: 기사 "운송 줄" (trip-row). 응답에 경로 · 운행일이 없어서 ① 자리에 운송 제목(shipmentTitle)
 *   시각 줄 = 운임 − 수수료 (n%) / 상태 = 정산 상태 · 확정 시각 · 운송번호 · 지급 대상 / 사유 줄 = 보류 · 취소 사유
 *   금액 = 받을 금액(driverPayoutAmount), 아래 "지급 전" · "MM.DD 지급" · 취소는 "지급 안 함"
 *   기사 정산 API 는 page · size 만 받아서 상태 거르기 없음
 */
const TONE = { PENDING: 'wait', CONFIRMED: 'go', PAID: 'done', ON_HOLD: 'bad', CANCELLED: 'off' }
const pct = (rate) => `${Math.round(Number(rate) * 1000) / 10}%`
const dayOnly = (s) => dateTime(s).split(' ')[0]

export default function SettlementsPage() {
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState(null) // 전체 합계 (D-30). 실패하면 null → 상자 숨김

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

  // 전체 합계는 쪽과 상관없어서 처음 한 번만
  useEffect(() => {
    let alive = true
    getMySettlementSummary()
      .then((res) => { if (alive) setSummary(res.data ?? null) })
      .catch(() => { /* 합계만 실패 → 상자 숨김, 목록은 그대로 */ })
    return () => { alive = false }
  }, [])

  const rows = data?.content ?? []
  const waitNote = summary
    ? [[summary.confirmedCount, '확정'], [summary.pendingCount, '대기'], [summary.onHoldCount, '보류']].filter(([n]) => n > 0).map(([n, w]) => `${w} ${n}건`).join(' · ') || '지급 전 없음'
    : ''

  return (
    <div className="break-keep">
      <TripHead title="정산 내역" count={data ? num(data.totalElements) : null} desc="화주가 완료 확인한 운송의 정산이에요. 운임에서 수수료를 뺀 금액을 받아요." />
      <Alert live tone="console" className="mt-4">{error}</Alert>
      {!data && !error && <Loading tone="console" />}
      {data && rows.length === 0 && <Empty tone="console" title="아직 정산이 없어요" desc="운송을 마치고 화주가 완료 확인을 하면 여기에 생겨요." />}
      {rows.length > 0 && (
        <>
          {summary && (
            <SumBox label="정산 요약 (전체)" className="mt-3 sm:mt-4">
              <SumCell label="받을 돈 (지급 전)" value={won(Number(summary.waitingAmount ?? 0))} note={waitNote} />
              <SumCell label="받은 돈 (지급 완료)" value={won(Number(summary.paidAmount ?? 0))} note={`지급 ${num(summary.paidCount ?? 0)}건 · 전체 ${num(summary.totalCount ?? 0)}건 기준`} />
            </SumBox>
          )}
          <TripPanel left="운송 · 운임 − 수수료 · 상태" right="받을 금액" actions={false} className="mt-3 sm:mt-4">
            <TripList>
              {rows.map((r, i) => (
                <li key={r.settlementId}>
                  <TripRow
                    striped={i % 2 === 1}
                    title={r.shipmentTitle}
                    when={`운임 ${won(r.fareAmount)} − 수수료 ${won(r.commissionAmount)} (${pct(r.commissionRate)})`}
                    status={{ tone: TONE[r.status] ?? 'off', label: r.statusLabel ?? SETTLEMENT_STATUS[r.status]?.label ?? r.status }}
                    meta={[r.confirmedAt && `${dateTime(r.confirmedAt)} 확정`, `운송번호 ${r.shipmentId}`, r.payeeName ? `${r.payeeName} 앞으로 지급` : '기사 개인 지급']}
                    reason={[r.holdReason && `보류 사유: ${r.holdReason}`, r.cancelReason && `취소 사유: ${r.cancelReason}`].filter(Boolean).join(' · ') || null}
                    amount={r.driverPayoutAmount}
                    amountSub={r.status === 'CANCELLED' ? '지급 안 함' : r.paidAt ? `${dayOnly(r.paidAt)} 지급` : '지급 전'}
                    dim={r.status === 'CANCELLED'}
                  />
                </li>
              ))}
            </TripList>
            <Pager page={data.page} totalPages={data.totalPages} onChange={setPage} />
          </TripPanel>
        </>
      )}
    </div>
  )
}
