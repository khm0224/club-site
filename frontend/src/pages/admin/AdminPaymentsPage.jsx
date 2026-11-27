import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { confirmPayment, getAdminPayments } from '../../api/paymentApi'
import { errorMessage } from '../../api/axios'
import { Empty, Loading } from '../../components/common/ui'
import { useConfirm } from '../../components/common/useConfirm'
import { officeBtn } from '../../components/company/office'
import { OfficeHead } from '../../components/company/OfficeParts'
import { UnderlineTabs } from '../../components/company/OfficeFilters'
import { LIST_HEAD, ListCard, ListFoot, LoadError, ToneChip } from '../../components/admin/AdminParts'
import { rowAnchorId, useAdminCounts, useFocusAfterReload, useTabParam } from '../../components/admin/admin'
import { asPage, dateTime, num, won } from '../../utils/format'

/*
 * 관리자 수금 (fee 브랜치) — 화주(착불이면 물건 받은 회사)가 플랫폼 계좌로 낸 운송비를 확인
 * - 탭: 입금 대기(기본) · 입금 완료. 줄마다 [입금 확인] (확인 판을 거침)
 * - 선불: 입금 확인하면 그때부터 기사 모집 (묶음은 한 번에). 후불 · 착불: 입금 확인해야 정산 [지급]이 열림
 * - 금액 = 내는 돈(수수료 포함) · 그 아래 기사 운임 + 수수료
 */
const TABS = [{ value: 'WAITING', label: '입금 대기' }, { value: 'PAID', label: '입금 완료' }]
const METHOD_TONE = { PREPAID: 'indigo', RECEIPT: 'gray', COD: 'blue' }
const NEXT = {
  PREPAID: '확인하면 기사 모집이 시작돼요',
  RECEIPT: '확인하면 정산 지급이 열려요',
  COD: '확인하면 정산 지급이 열려요',
}
const COLS = 'grid gap-y-2.5 @min-[720px]:gap-x-4 @min-[720px]:grid-cols-[minmax(0,1fr)_200px_150px] @min-[1080px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_200px_150px_150px]'

export default function AdminPaymentsPage() {
  const [status, setStatus] = useTabParam(TABS.map((t) => t.value), 'WAITING')
  const { counts, refreshCounts } = useAdminCounts()
  const tabs = useMemo(() => TABS.map((t) => (t.value === 'WAITING' && counts?.payWaiting ? { ...t, count: counts.payWaiting, hot: true } : t)), [counts])
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [rowError, setRowError] = useState(null)
  const [confirm, confirmDialog] = useConfirm({ skin: 'office' })
  const headingRef = useRef(null)
  const markFocus = useFocusAfterReload(data, 'payment', headingRef)

  const load = useCallback(async (s, p) => {
    try {
      const res = await getAdminPayments({ status: s, page: p, size: 20 })
      setData(asPage(res.data))
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])
  useEffect(() => { Promise.resolve().then(() => load(status, page)) }, [load, status, page])

  const onConfirm = async (r) => {
    setRowError(null)
    const ok = await confirm({
      title: `요청 ${r.shipmentId} 입금 확인`,
      desc: `${r.payerName}의 입금을 계좌에서 확인했나요? ${NEXT[r.method] ?? ''}.`,
      rows: [['결제', r.methodLabel], ['받을 금액', won(r.amount)], ['입금자명', `요청${r.shipmentId}`]],
      okLabel: '입금 확인',
    })
    if (!ok) return
    setBusyId(r.shipmentId)
    try {
      await confirmPayment(r.shipmentId)
      markFocus(r.shipmentId)
      refreshCounts()
      await load(status, page)
    } catch (err) {
      setRowError({ id: r.shipmentId, text: errorMessage(err) })
    } finally {
      setBusyId(null)
    }
  }
  const pick = (v) => { setStatus(v); setPage(1); setRowError(null) }
  const rows = data?.content ?? []
  const sumAmount = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0)
  return (
    <>
      {confirmDialog}
      <OfficeHead title="수금" count={data ? `${num(data.totalElements)}건` : null} headingRef={headingRef} className="mb-4"
        desc="화주 · 착불 수하인이 플랫폼 계좌로 낸 운송비예요. 입금을 확인해야 선불은 모집이, 후불 · 착불은 기사 정산 지급이 열려요." />
      <UnderlineTabs label="수금 상태" items={tabs} value={status} onChange={pick} idPrefix="pay" panelId="pay-panel" />
      <div id="pay-panel" role="tabpanel" aria-labelledby={`pay-${status}`} className="mt-4">
        <LoadError error={error} />
        {!data && !error && <Loading />}
        {data && rows.length === 0 && <ListCard label="수금 목록"><Empty bare title={status === 'WAITING' ? '입금을 기다리는 건이 없어요' : '입금 확인한 건이 없어요'} /></ListCard>}
        {rows.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-1.5 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-[14px] leading-5">
            <span className="font-semibold text-gray-700">이 쪽 {num(rows.length)}건</span>
            <span className="flex items-baseline gap-2"><span className="text-gray-600">받을 금액 합</span><span className="text-[15px] font-bold tabular-nums text-gray-900">{won(sumAmount)}</span></span>
          </div>
        )}
        {rows.length > 0 && (
          <ListCard label="수금 목록">
            <div aria-hidden="true" className={`${LIST_HEAD} ${COLS}`}>
              <span>운송</span>
              <span className="hidden @min-[1080px]:block">내는 곳</span>
              <span className="text-right">받을 금액 · 구성</span>
              <span>결제 · 상태</span>
              <span className="hidden text-right @min-[1080px]:block">처리</span>
            </div>
            <ul>
              {rows.map((r) => {
                const busy = busyId === r.shipmentId
                const err = rowError?.id === r.shipmentId ? rowError.text : ''
                return (
                  <li key={r.shipmentId} className={`border-b border-gray-100 px-4 py-3.5 last:border-b-0 ${r.status === 'WAITING' ? 'shadow-[inset_3px_0_0_#F59E0B]' : ''}`}>
                    <div className={COLS}>
                      <div className="min-w-0">
                        <p id={rowAnchorId('payment', r.shipmentId)} tabIndex={-1} className="w-fit rounded text-[14px] font-semibold tabular-nums text-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">요청 {r.shipmentId}</p>
                        <p className="mt-0.5 break-words text-[15px] font-semibold leading-6 text-gray-900">{r.title}</p>
                        <p className="text-[14px] leading-5 tabular-nums text-gray-600">{r.companyName ?? '-'} · 상차 {dateTime(r.pickupAt)} · {r.shipmentStatusLabel}</p>
                        <p className="mt-1 text-[14px] leading-5 text-gray-800 @min-[1080px]:hidden">{r.payerName}</p>
                      </div>
                      <p className="hidden min-w-0 break-words text-[15px] leading-6 text-gray-900 @min-[1080px]:block">{r.payerName}</p>
                      <dl className="text-[14px] leading-5 tabular-nums @min-[720px]:text-right">
                        <dd className="text-[16px] font-bold text-gray-900">{won(r.amount)}</dd>
                        <dd className="text-gray-600">기사 {won(r.driverPay)} + 수수료 {won(r.commission)}</dd>
                      </dl>
                      <div className="flex min-w-0 flex-wrap items-start gap-1.5 text-[14px] leading-5 @max-[719px]:order-first">
                        <ToneChip tone={METHOD_TONE[r.method]}>{r.methodLabel}</ToneChip>
                        <ToneChip tone={r.status === 'PAID' ? 'green' : 'amber'}>{r.statusLabel}</ToneChip>
                        {r.paidAt && <p className="w-full tabular-nums text-gray-600">확인 {dateTime(r.paidAt)}</p>}
                      </div>
                      <div className="flex flex-wrap gap-2 empty:hidden @min-[720px]:col-span-full @min-[720px]:justify-end @min-[1080px]:col-span-1 @min-[1080px]:self-start">
                        {r.status === 'WAITING' && (
                          <button type="button" aria-busy={busy || undefined} onClick={busy ? undefined : () => onConfirm(r)} className={officeBtn('primary', 'lg')}>{busy ? '처리 중…' : '입금 확인'}</button>
                        )}
                        {r.status === 'PAID' && r.method !== 'PREPAID' && <Link to="/admin/settlements?tab=CONFIRMED" className={officeBtn('outline', 'lg')}>정산 지급하러</Link>}
                      </div>
                    </div>
                    <div role="alert">{err && <p className="mt-2.5 text-[14px] font-medium leading-5 text-red-700 @min-[720px]:text-right"><span className="sr-only">요청 {r.shipmentId}: </span>{err}</p>}</div>
                  </li>
                )
              })}
            </ul>
          </ListCard>
        )}
        <ListFoot data={data} onChange={setPage} />
      </div>
    </>
  )
}
