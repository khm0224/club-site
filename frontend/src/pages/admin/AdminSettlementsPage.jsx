import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { changeSettlement, changeSettlementFare, getAdminSettlements } from '../../api/settlementApi'
import { confirmPayment } from '../../api/paymentApi'
import { errorMessage } from '../../api/axios'
import { Empty, Loading } from '../../components/common/ui'
import { useReason } from '../../components/common/useReason'
import { OfficeHead } from '../../components/company/OfficeParts'
import { UnderlineTabs } from '../../components/company/OfficeFilters'
import { ListCard, ListFoot, LoadError, ToneChip } from '../../components/admin/AdminParts'
import { rowAnchorId, useAdminCounts, useFocusAfterReload, useTabParam } from '../../components/admin/admin'
import { asPage, dateTime, num, SETTLEMENT_STATUS, won } from '../../utils/format'

/*
 * P6-1 관리자 정산 목록 (최소 기능, 플랫폼 관리자만) — 사무용 겉모양 (D-18)
 * - fee 브랜치: 결제 방식 · 수금 상태 칸. 입금 확인 전에는 [지급] 대신 이 줄에서 바로 [입금 확인] (확정과 같은 확인 없이 바로)
 * - 상태 밑줄 탭(기본 정산 대기) → 목록 → 줄마다 지금 할 수 있는 버튼만: 확정 / 지급 / 보류(사유) / 취소(사유) / 운임 고치기(확정 전)
 * - 규칙은 서버가 검사 (확정 전 지급 · 확정 후 금액 수정 · 사유 없는 보류 · 취소는 거절) → 실패 문구를 그대로, 그 줄 아래에 보여 줌
 * - 한 줄 = 표 한 행 (빽빽하게: 정산 · 운송 · 기사 · 운임 · 수수료 · 지급액 · 결제/수금 · 상태 · 처리). 좁으면 표만 옆으로 밀림
 * - 상태 칩은 색 + 글자 (대기 주황 · 확정 남색 · 지급 초록 · 보류 장미 · 취소 회색). 손댈 줄(대기 · 보류 · 확정)은 왼쪽에 가는 색 줄
 * - 탭은 주소(?tab=)에 둠 · 처리할 상태 탭 옆에 건수 · 목록 위에 이 쪽의 운임 · 수수료 · 지급액 합 (이 쪽에 보이는 줄만 더함)
 */
const FILTERS = [['', '전체'], ...Object.entries(SETTLEMENT_STATUS).map(([k, v]) => [k, v.label])]
const TABS = FILTERS.map(([value, label]) => ({ value, label }))
const TONE = { PENDING: 'amber', CONFIRMED: 'indigo', PAID: 'green', ON_HOLD: 'rose', CANCELLED: 'gray' }
const COUNT_KEY = { PENDING: 'pending', ON_HOLD: 'onHold', CONFIRMED: 'confirmed' }
const rate = (r) => `${Math.round(Number(r) * 1000) / 10}%`

export default function AdminSettlementsPage() {
  const [status, setStatus] = useTabParam(TABS.map((t) => t.value), 'PENDING')
  const { counts, refreshCounts } = useAdminCounts()
  const tabs = useMemo(() => TABS.map((t) => {
    const n = counts?.[COUNT_KEY[t.value]]
    return n ? { ...t, count: n, hot: true } : t
  }), [counts])
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [rowError, setRowError] = useState(null) // { id, text } — 그 줄 아래 한 줄
  const [ask, reasonDialog] = useReason({ skin: 'office' })
  const headingRef = useRef(null)
  const markFocus = useFocusAfterReload(data, 'settlement', headingRef)

  const load = useCallback(async (s, p) => {
    try {
      const res = await getAdminSettlements({ status: s || undefined, page: p, size: 20 })
      setData(asPage(res.data))
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])

  useEffect(() => { Promise.resolve().then(() => load(status, page)) }, [load, status, page])

  const run = async (row, fn) => {
    setBusyId(row.settlementId)
    setRowError(null)
    try {
      await fn()
      markFocus(row.settlementId)
      refreshCounts()
      await load(status, page)
    } catch (err) {
      setRowError({ id: row.settlementId, text: errorMessage(err) })
    } finally {
      setBusyId(null)
    }
  }
  // 보류 · 취소: 사유 필수 판 (다른 화면과 같은 useReason). 서버 거절 문구는 판 안에 뜸
  const withReason = async (row, action, label) => {
    setRowError(null)
    const res = await ask({
      title: `정산 #${row.settlementId} ${label}`, desc: `${label} 사유를 적어 주세요.`, okLabel: label, danger: action === 'cancel',
      onSubmit: (reason) => changeSettlement(row.settlementId, action, reason),
    })
    if (res) { markFocus(row.settlementId); refreshCounts(); await load(status, page) }
  }
  // 운임 고치기: 같은 판을 쓰되 칸에는 원 단위 숫자만 받음 (소수 · 글자 거절, 쉼표는 허용)
  const editFare = async (row) => {
    setRowError(null)
    const res = await ask({
      title: `정산 #${row.settlementId} 운임 고치기`, desc: `지금 운임 ${won(row.fareAmount)}. 확정 전에만 바꿀 수 있어요.`,
      label: '바꿀 운임(원)', numeric: true, placeholder: String(Math.round(Number(row.fareAmount))), okLabel: '운임 바꾸기',
      onSubmit: (text) => {
        const digits = text.replace(/,/g, '')
        if (!/^\d+$/.test(digits) || Number(digits) <= 0) throw { response: { data: { message: '운임은 1원 이상의 숫자로 입력해 주세요. (소수 · 글자 불가)' } } }
        return changeSettlementFare(row.settlementId, Number(digits))
      },
    })
    if (res) { markFocus(row.settlementId); refreshCounts(); await load(status, page) }
  }
  const pick = (v) => { setStatus(v); setPage(1); setRowError(null) }
  const rows = data?.content ?? []
  const ctx = { busyId, rowError, run, withReason, editFare }
  return (
    <>
      {reasonDialog}
      {/* 머리줄 · 메뉴 · 로그아웃은 AdminLayout 에 있음 */}
      <OfficeHead title="정산" count={data ? `${num(data.totalElements)}건` : null} headingRef={headingRef} className="mb-4" />
      <UnderlineTabs label="정산 상태" items={tabs} value={status} onChange={pick} idPrefix="settle" panelId="settle-panel" />
      <div id="settle-panel" role="tabpanel" aria-labelledby={`settle-${status || 'all'}`} className="mt-4">
        <LoadError error={error} />
        {!data && !error && <Loading />}
        {data && rows.length === 0 && <ListCard label="정산 목록"><Empty bare title="해당하는 정산이 없어요" /></ListCard>}
        {rows.length > 0 && (
          <ListCard label="정산 목록">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-[14px] leading-5">
                <thead className="border-b border-gray-200 bg-gray-50 text-left text-[13px] font-semibold text-gray-600">
                  <tr>
                    <th scope="col" className="px-3 py-2">정산</th>
                    <th scope="col" className="px-3 py-2">운송</th>
                    <th scope="col" className="px-3 py-2">기사 · 지급처</th>
                    <th scope="col" className="px-3 py-2 text-right">운임</th>
                    <th scope="col" className="px-3 py-2 text-right">수수료</th>
                    <th scope="col" className="px-3 py-2 text-right">지급액</th>
                    <th scope="col" className="px-3 py-2">결제 · 수금</th>
                    <th scope="col" className="px-3 py-2">상태</th>
                    <th scope="col" className="px-3 py-2 text-right">처리</th>
                  </tr>
                </thead>
                <tbody>{rows.map((r) => <Row key={r.settlementId} r={r} ctx={ctx} />)}</tbody>
                <SumRow rows={rows} />
              </table>
            </div>
          </ListCard>
        )}
        <ListFoot data={data} onChange={setPage} />
      </div>
    </>
  )
}

const BTN = 'inline-flex h-8 items-center rounded-md border px-2.5 text-[13px] font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50'
const BTN_MAIN = `${BTN} border-indigo-700 bg-indigo-700 text-white hover:bg-indigo-800`
const BTN_LINE = `${BTN} border-gray-300 bg-white text-gray-800 hover:bg-gray-50`

function Row({ r, ctx }) {
  const { busyId, rowError, run, withReason, editFare } = ctx
  const busy = busyId === r.settlementId
  const s = r.status
  const err = rowError?.id === r.settlementId ? rowError.text : ''
  const paid = r.paymentStatus === 'PAID'
  const act = (label, fn, main) => (
    <button type="button" disabled={busy} aria-busy={busy || undefined} onClick={fn} className={main ? BTN_MAIN : BTN_LINE}>{label}</button>
  )
  return (
    <>
      <tr className={`border-b border-gray-100 align-top hover:bg-gray-50/60 ${err ? 'border-b-0' : ''}`}>
        <td className="px-3 py-2.5">
          <p id={rowAnchorId('settlement', r.settlementId)} tabIndex={-1} className="w-fit rounded font-semibold tabular-nums text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">#{r.settlementId}</p>
          <p className="text-[13px] tabular-nums text-gray-500">{dateTime(r.createdAt)}</p>
        </td>
        <td className="max-w-[260px] px-3 py-2.5">
          <p className="truncate font-medium text-gray-900" title={r.shipmentTitle}>{r.shipmentTitle}</p>
          <p className="text-[13px] tabular-nums text-gray-500">운송번호 {r.shipmentId}</p>
        </td>
        <td className="px-3 py-2.5">
          <p className="text-gray-900">{r.driverName}</p>
          <p className="text-[13px] text-gray-500">{r.payeeName ?? '기사 개인'}</p>
        </td>
        <td className="px-3 py-2.5 text-right tabular-nums text-gray-800">{won(r.fareAmount)}</td>
        <td className="px-3 py-2.5 text-right tabular-nums text-gray-600">{won(r.commissionAmount)}<span className="block text-[12px] text-gray-500">{rate(r.commissionRate)}</span></td>
        <td className="px-3 py-2.5 text-right font-bold tabular-nums text-gray-900">{won(r.driverPayoutAmount)}</td>
        <td className="px-3 py-2.5">
          <p className="text-gray-800">{r.paymentMethodLabel ?? '-'}</p>
          <p className={`text-[13px] font-semibold ${paid ? 'text-emerald-700' : 'text-amber-700'}`}>{r.paymentStatusLabel ?? '-'}</p>
        </td>
        <td className="px-3 py-2.5">
          <ToneChip tone={TONE[s]}>{SETTLEMENT_STATUS[s]?.label ?? s}</ToneChip>
          {r.paidAt && <p className="mt-1 text-[13px] tabular-nums text-gray-500">지급 {dateTime(r.paidAt)}</p>}
          {r.holdReason && <p className="mt-1 max-w-[160px] break-words text-[13px] text-gray-700">사유 · {r.holdReason}</p>}
          {r.cancelReason && <p className="mt-1 max-w-[160px] break-words text-[13px] text-gray-700">사유 · {r.cancelReason}</p>}
        </td>
        <td className="px-3 py-2.5">
          <div className="flex flex-wrap justify-end gap-1.5">
            {(s === 'PENDING' || s === 'ON_HOLD') && act(busy ? '처리 중…' : '확정', () => run(r, () => changeSettlement(r.settlementId, 'confirm')), true)}
            {s === 'CONFIRMED' && paid && act(busy ? '처리 중…' : '지급', () => run(r, () => changeSettlement(r.settlementId, 'pay')), true)}
            {s !== 'PAID' && s !== 'CANCELLED' && !paid && act('입금 확인', () => run(r, () => confirmPayment(r.shipmentId)), s === 'CONFIRMED')}
            {(s === 'PENDING' || s === 'ON_HOLD') && act('운임 고치기', () => editFare(r))}
            {(s === 'PENDING' || s === 'CONFIRMED') && act('보류', () => withReason(r, 'hold', '보류'))}
            {s !== 'PAID' && s !== 'CANCELLED' && act('취소', () => withReason(r, 'cancel', '취소'))}
          </div>
        </td>
      </tr>
      {err && (
        <tr className="border-b border-gray-100">
          <td colSpan={9} role="alert" className="px-3 pb-2.5 text-right text-[13px] font-medium text-red-700"><span className="sr-only">정산 {r.settlementId}: </span>{err}</td>
        </tr>
      )}
    </>
  )
}

/** 이 쪽 합계 (보이는 줄만 더함, 서버 합계 아님) */
function SumRow({ rows }) {
  const add = (k) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0)
  return (
    <tfoot className="border-t-2 border-gray-200 bg-gray-50 text-[14px] font-semibold tabular-nums text-gray-900">
      <tr>
        <td colSpan={3} className="px-3 py-2 text-gray-700">이 쪽 {num(rows.length)}건 합계</td>
        <td className="px-3 py-2 text-right">{won(add('fareAmount'))}</td>
        <td className="px-3 py-2 text-right">{won(add('commissionAmount'))}</td>
        <td className="px-3 py-2 text-right">{won(add('driverPayoutAmount'))}</td>
        <td colSpan={3} />
      </tr>
    </tfoot>
  )
}
