import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { confirmPayment, getAdminPayments } from '../../api/paymentApi'
import { errorMessage } from '../../api/axios'
import { Loading } from '../../components/common/ui'
import { useConfirm } from '../../components/common/useConfirm'
import { OfficeHead } from '../../components/company/OfficeParts'
import { UnderlineTabs } from '../../components/company/OfficeFilters'
import { CARD } from '../../components/company/office'
import { LoadError } from '../../components/admin/AdminParts'
import { rowAnchorId, useAdminCounts, useFocusAfterReload, useTabParam } from '../../components/admin/admin'
import { asPage, dateTime, num, won } from '../../utils/format'

/*
 * 관리자 수금 (fee 브랜치) — 화주(착불이면 물건 받은 회사)가 플랫폼 계좌로 낸 운송비를 확인
 * - 위: 입금 대기 · 입금 완료 탭 → 결제 방식 요약 3칸(건수 · 합계, 누르면 그 묶음으로)
 * - 아래: 결제 방식마다 따로 묶은 표 (선불 · 인수증 후불 · 착불). 한 줄 = 표 한 행, 빽빽하게
 * - [입금 확인]은 확인 판을 거침. 선불 → 모집 시작, 후불 · 착불 → 정산 지급이 열림
 */
const TABS = [{ value: 'WAITING', label: '입금 대기' }, { value: 'PAID', label: '입금 완료' }]
const GROUPS = [
  { method: 'PREPAID', title: '선불', note: '입금을 확인하면 그때부터 기사 모집이 시작돼요.', payer: '화주', dot: 'bg-indigo-600' },
  { method: 'RECEIPT', title: '인수증 (후불)', note: '화주가 완료 확인한 뒤 청구된 건이에요. 확인하면 기사 정산을 지급할 수 있어요.', payer: '화주', dot: 'bg-gray-500' },
  { method: 'COD', title: '착불', note: '하차가 끝나 받는 회사에 청구된 건이에요. 확인하면 기사 정산을 지급할 수 있어요.', payer: '받는 회사', dot: 'bg-sky-600' },
]
const BTN = 'inline-flex h-8 items-center whitespace-nowrap rounded-md border border-indigo-700 bg-indigo-700 px-3 text-[13px] font-semibold text-white hover:bg-indigo-800 aria-busy:opacity-60'

export default function AdminPaymentsPage() {
  const [status, setStatus] = useTabParam(TABS.map((t) => t.value), 'WAITING')
  const { counts, refreshCounts } = useAdminCounts()
  const tabs = useMemo(() => TABS.map((t) => (t.value === 'WAITING' && counts?.payWaiting ? { ...t, count: counts.payWaiting, hot: true } : t)), [counts])
  const [data, setData] = useState(null) // { PREPAID: page, RECEIPT: page, COD: page }
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [rowError, setRowError] = useState(null)
  const [confirm, confirmDialog] = useConfirm({ skin: 'office' })
  const headingRef = useRef(null)
  const markFocus = useFocusAfterReload(data, 'payment', headingRef)

  const load = useCallback(async (s) => {
    try {
      const pages = await Promise.all(GROUPS.map((g) => getAdminPayments({ status: s, method: g.method, page: 1, size: 50 })))
      setData(Object.fromEntries(GROUPS.map((g, i) => [g.method, asPage(pages[i].data)])))
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])
  useEffect(() => { Promise.resolve().then(() => load(status)) }, [load, status])

  const onConfirm = async (r, g) => {
    setRowError(null)
    const ok = await confirm({
      title: `요청 ${r.shipmentId} 입금 확인`,
      desc: `${r.payerName}의 입금을 계좌에서 확인했나요? ${g.note.split('.')[0].replace('입금을 확인하면 ', '확인하면 ')}.`,
      rows: [['결제', r.methodLabel], ['받을 금액', won(r.amount)], ['입금자명', `요청${r.shipmentId}`]],
      okLabel: '입금 확인',
    })
    if (!ok) return
    setBusyId(r.shipmentId)
    try {
      await confirmPayment(r.shipmentId)
      markFocus(r.shipmentId)
      refreshCounts()
      await load(status)
    } catch (err) {
      setRowError({ id: r.shipmentId, text: errorMessage(err) })
    } finally {
      setBusyId(null)
    }
  }
  const pick = (v) => { setStatus(v); setData(null); setRowError(null) }
  const jump = (m) => document.getElementById(`pay-group-${m}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <>
      {confirmDialog}
      <OfficeHead title="수금 (입금 확인)" headingRef={headingRef} className="mb-4"
        desc="화주 · 착불 받는 회사가 플랫폼 계좌로 낸 운송비예요. 결제 방식마다 따로 봐요." />
      <UnderlineTabs label="수금 상태" items={tabs} value={status} onChange={pick} idPrefix="pay" panelId="pay-panel" />
      <div id="pay-panel" role="tabpanel" aria-labelledby={`pay-${status}`} className="mt-4">
        <LoadError error={error} />
        {!data && !error && <Loading />}
        {data && (
          <>
            {/* 결제 방식 요약 3칸 */}
            <div className="mb-4 grid gap-3 sm:grid-cols-3">
              {GROUPS.map((g) => {
                const pg = data[g.method]
                const sum = pg.content.reduce((a, r) => a + (Number(r.amount) || 0), 0)
                return (
                  <button key={g.method} type="button" onClick={() => jump(g.method)} className={`${CARD} px-4 py-3 text-left transition-colors hover:border-gray-300`}>
                    <p className="flex items-center gap-2 text-[14px] font-semibold text-gray-700"><span className={`h-2 w-2 rounded-full ${g.dot}`} aria-hidden="true" />{g.title}</p>
                    <p className="mt-1 text-[22px] font-bold leading-7 tabular-nums text-gray-900">{num(pg.totalElements)}건</p>
                    <p className="text-[13px] tabular-nums text-gray-600">{won(sum)}{pg.totalElements > pg.content.length ? ` (최근 ${pg.content.length}건)` : ''}</p>
                  </button>
                )
              })}
            </div>

            <div className="flex flex-col gap-4">
              {GROUPS.map((g) => (
                <Group key={g.method} g={g} page={data[g.method]} status={status} busyId={busyId} rowError={rowError} onConfirm={onConfirm} />
              ))}
            </div>
          </>
        )}
      </div>
    </>
  )
}

function Group({ g, page, status, busyId, rowError, onConfirm }) {
  const rows = page.content
  const sum = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0)
  return (
    <section id={`pay-group-${g.method}`} aria-labelledby={`pay-h-${g.method}`} className={`${CARD} scroll-mt-4 overflow-hidden`}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-gray-200 px-4 py-2.5">
        <h2 id={`pay-h-${g.method}`} className="flex items-center gap-2 text-[15px] font-bold text-gray-900">
          <span className={`h-2 w-2 rounded-full ${g.dot}`} aria-hidden="true" />{g.title}
          <span className="text-[14px] font-semibold tabular-nums text-gray-600">{num(page.totalElements)}건 · {won(sum)}</span>
        </h2>
        {status === 'WAITING' && <p className="text-[13px] text-gray-600">{g.note}</p>}
      </header>
      {rows.length === 0 ? (
        <p className="px-4 py-3 text-[14px] text-gray-500">{status === 'WAITING' ? '입금을 기다리는 건이 없어요.' : '입금 확인한 건이 없어요.'}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-[14px] leading-5">
            <thead className="bg-gray-50 text-left text-[13px] font-semibold text-gray-600">
              <tr>
                <th scope="col" className="w-[84px] px-3 py-2">요청</th>
                <th scope="col" className="px-3 py-2">운송</th>
                <th scope="col" className="px-3 py-2">{g.payer === '화주' ? '내는 곳 (화주)' : '내는 곳 (받는 회사)'}</th>
                <th scope="col" className="px-3 py-2">운송 상태</th>
                <th scope="col" className="px-3 py-2 text-right">받을 금액</th>
                <th scope="col" className="px-3 py-2 text-right">기사 운임</th>
                <th scope="col" className="px-3 py-2 text-right">수수료</th>
                <th scope="col" className="w-[120px] px-3 py-2 text-right">{status === 'WAITING' ? '처리' : '확인 시각'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const busy = busyId === r.shipmentId
                const err = rowError?.id === r.shipmentId ? rowError.text : ''
                return (
                  <tr key={r.shipmentId} className="border-t border-gray-100 hover:bg-gray-50/60">
                    <td className="px-3 py-2">
                      <span id={rowAnchorId('payment', r.shipmentId)} tabIndex={-1} className="rounded font-semibold tabular-nums text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">{r.shipmentId}</span>
                    </td>
                    <td className="max-w-[280px] px-3 py-2">
                      <p className="truncate font-medium text-gray-900" title={r.title}>{r.title}</p>
                      <p className="text-[13px] tabular-nums text-gray-500">상차 {dateTime(r.pickupAt)}</p>
                    </td>
                    <td className="max-w-[220px] px-3 py-2"><p className="truncate text-gray-800" title={r.payerName}>{r.payerName ?? '-'}</p></td>
                    <td className="px-3 py-2 text-gray-700">{r.shipmentStatusLabel}</td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums text-gray-900">{won(r.amount)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-gray-700">{won(r.driverPay)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-gray-600">{won(r.commission)}</td>
                    <td className="px-3 py-2 text-right">
                      {status === 'WAITING'
                        ? <button type="button" aria-busy={busy || undefined} onClick={busy ? undefined : () => onConfirm(r, g)} className={BTN}>{busy ? '처리 중…' : '입금 확인'}</button>
                        : <span className="text-[13px] tabular-nums text-gray-600">{dateTime(r.paidAt)}</span>}
                      {err && <p role="alert" className="mt-1 text-[13px] font-medium text-red-700"><span className="sr-only">요청 {r.shipmentId}: </span>{err}</p>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
