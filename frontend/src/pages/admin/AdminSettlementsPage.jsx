import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { changeSettlement, changeSettlementFare, getAdminSettlements } from '../../api/settlementApi'
import { errorMessage } from '../../api/axios'
import { Empty, Loading } from '../../components/common/ui'
import { useReason } from '../../components/common/useReason'
import { officeBtn } from '../../components/company/office'
import { OfficeHead } from '../../components/company/OfficeParts'
import { UnderlineTabs } from '../../components/company/OfficeFilters'
import { LIST_HEAD, ListCard, ListFoot, LoadError, ToneChip } from '../../components/admin/AdminParts'
import { rowAnchorId, useAdminCounts, useFocusAfterReload, useTabParam } from '../../components/admin/admin'
import { asPage, dateTime, num, SETTLEMENT_STATUS, won } from '../../utils/format'

/*
 * P6-1 관리자 정산 목록 (최소 기능, 플랫폼 관리자만) — 사무용 겉모양 (D-18)
 * - fee 브랜치: 줄마다 결제 방식 · 수금 상태. 화주(착불이면 받는 회사) 입금 확인 전에는 [지급] 대신 [입금 확인 먼저] → 수금 화면
 * - 상태 밑줄 탭(기본 정산 대기) → 목록 → 줄마다 지금 할 수 있는 버튼만: 확정 / 지급 / 보류(사유) / 취소(사유) / 운임 고치기(확정 전)
 * - 규칙은 서버가 검사 (확정 전 지급 · 확정 후 금액 수정 · 사유 없는 보류 · 취소는 거절) → 실패 문구를 그대로, 그 줄 아래에 보여 줌
 * - 표는 본문 폭(container query): 1080 이상 5칸 · 720~1079 3칸 + 버튼 줄 · 720 미만 세로로 (옆으로 밀리는 표 없음)
 * - 상태 칩은 색 + 글자 (대기 주황 · 확정 남색 · 지급 초록 · 보류 장미 · 취소 회색). 손댈 줄(대기 · 보류 · 확정)은 왼쪽에 가는 색 줄
 * - 탭은 주소(?tab=)에 둠 · 처리할 상태 탭 옆에 건수 · 목록 위에 이 쪽의 운임 · 수수료 · 지급액 합 (이 쪽에 보이는 줄만 더함)
 */
const FILTERS = [['', '전체'], ...Object.entries(SETTLEMENT_STATUS).map(([k, v]) => [k, v.label])]
const TABS = FILTERS.map(([value, label]) => ({ value, label }))
const TONE = { PENDING: 'amber', CONFIRMED: 'indigo', PAID: 'green', ON_HOLD: 'rose', CANCELLED: 'gray' }
const BAR = { PENDING: 'shadow-[inset_3px_0_0_#F59E0B]', ON_HOLD: 'shadow-[inset_3px_0_0_#FB7185]', CONFIRMED: 'shadow-[inset_3px_0_0_#6366F1]' }
const COUNT_KEY = { PENDING: 'pending', ON_HOLD: 'onHold', CONFIRMED: 'confirmed' }
const COLS = 'grid gap-y-2.5 @min-[720px]:gap-x-4 @min-[720px]:grid-cols-[minmax(0,1fr)_208px_136px] @min-[1080px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_208px_136px_328px]'
const DIS = 'disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-600 disabled:shadow-none'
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
        {rows.length > 0 && <SumStrip rows={rows} />}
        {rows.length > 0 && (
          <ListCard label="정산 목록">
            <div aria-hidden="true" className={`${LIST_HEAD} ${COLS}`}>
              <span><span className="@min-[1080px]:hidden">운송 · 기사</span><span className="hidden @min-[1080px]:inline">운송</span></span>
              <span className="hidden @min-[1080px]:block">기사 · 지급처</span>
              <span className="text-right">운임 · 수수료 · 지급액</span>
              <span>상태</span>
              <span className="hidden text-right @min-[1080px]:block">처리</span>
            </div>
            <ul>{rows.map((r) => <Row key={r.settlementId} r={r} ctx={ctx} />)}</ul>
          </ListCard>
        )}
        <ListFoot data={data} onChange={setPage} />
      </div>
    </>
  )
}

function Row({ r, ctx }) {
  const { busyId, rowError, run, withReason, editFare } = ctx
  const busy = busyId === r.settlementId
  const s = r.status
  const err = rowError?.id === r.settlementId ? rowError.text : ''
  const payee = r.payeeName ?? '기사 개인'
  const paid = r.paymentStatus === 'PAID'
  const amounts = [['운임', won(r.fareAmount)], ['수수료', `${won(r.commissionAmount)} (${rate(r.commissionRate)})`], ['지급액', won(r.driverPayoutAmount), true]]
  return (
    <li className={`border-b border-gray-100 px-4 py-3.5 last:border-b-0 ${BAR[s] ?? ''}`}>
      <div className={COLS}>
      <div className="min-w-0">
        <p id={rowAnchorId('settlement', r.settlementId)} tabIndex={-1} className="w-fit rounded text-[14px] font-semibold tabular-nums text-gray-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus:outline-none">
          정산 #{r.settlementId}
        </p>
        <p className="mt-0.5 break-words text-[15px] font-semibold leading-6 text-gray-900">{r.shipmentTitle}</p>
        <p className="text-[14px] leading-5 tabular-nums text-gray-600">운송번호 {r.shipmentId} · {dateTime(r.createdAt)}</p>
        <p className="mt-1 text-[14px] leading-5 text-gray-800 @min-[1080px]:hidden">{r.driverName} <span className="text-gray-600">· {payee}</span></p>
      </div>
      <div className="hidden min-w-0 @min-[1080px]:block">
        <p className="break-words text-[15px] font-medium leading-6 text-gray-900">{r.driverName}</p>
        <p className="break-words text-[14px] leading-5 text-gray-600">{payee}</p>
      </div>
      <dl className="grid grid-cols-3 gap-x-3 gap-y-0.5 text-[14px] leading-5 @min-[720px]:grid-cols-1">
        {amounts.map(([k, v, strong]) => (
          <div key={k} className="min-w-0 @min-[720px]:flex @min-[720px]:items-baseline @min-[720px]:justify-between @min-[720px]:gap-3">
            <dt className="text-gray-600">{k}</dt>
            <dd className={`break-words tabular-nums @min-[720px]:text-right ${strong ? 'text-[15px] font-bold text-gray-900' : 'text-gray-800'}`}>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="min-w-0 text-[14px] leading-5 @max-[719px]:order-first">
        <ToneChip tone={TONE[s]}>{SETTLEMENT_STATUS[s]?.label ?? s}</ToneChip>
        {/* fee 브랜치: 결제 방식 · 수금 상태. 입금 확인 전에는 지급 못 함 */}
        {r.paymentMethodLabel && (
          <p className="mt-1.5 text-gray-700">{r.paymentMethodLabel} · <span className={paid ? 'font-semibold text-emerald-800' : 'font-semibold text-amber-800'}>{r.paymentStatusLabel}</span></p>
        )}
        {r.holdReason && <p className="mt-1.5 break-words text-gray-800"><span className="text-gray-600">보류 사유 </span>{r.holdReason}</p>}
        {r.cancelReason && <p className="mt-1.5 break-words text-gray-800"><span className="text-gray-600">취소 사유 </span>{r.cancelReason}</p>}
        {r.paidAt && <p className="mt-1.5 tabular-nums text-gray-600">지급 {dateTime(r.paidAt)}</p>}
      </div>
      <div className="flex flex-wrap gap-2 empty:hidden @min-[720px]:col-span-full @min-[720px]:justify-end @min-[1080px]:col-span-1 @min-[1080px]:flex-nowrap @min-[1080px]:self-start [&>button]:shrink-0">
        {(s === 'PENDING' || s === 'ON_HOLD') && <PrimaryBtn busy={busy} onClick={() => run(r, () => changeSettlement(r.settlementId, 'confirm'))}>확정</PrimaryBtn>}
        {s === 'CONFIRMED' && paid && <PrimaryBtn busy={busy} onClick={() => run(r, () => changeSettlement(r.settlementId, 'pay'))}>지급</PrimaryBtn>}
        {s === 'CONFIRMED' && !paid && <Link to="/admin/payments" className={officeBtn('primary', 'lg')}>입금 확인 먼저</Link>}
        {(s === 'PENDING' || s === 'ON_HOLD') && <button type="button" disabled={busy} onClick={() => editFare(r)} className={`${officeBtn('outline', 'lg')} ${DIS}`}>운임 고치기</button>}
        {(s === 'PENDING' || s === 'CONFIRMED') && <button type="button" disabled={busy} onClick={() => withReason(r, 'hold', '보류')} className={`${officeBtn('outline', 'lg')} ${DIS}`}>보류</button>}
        {s !== 'PAID' && s !== 'CANCELLED' && <button type="button" disabled={busy} onClick={() => withReason(r, 'cancel', '취소')} className={`${officeBtn('outline', 'lg')} ${DIS}`}>취소</button>}
      </div>
      </div>
      {/* 확정 · 지급 실패: 그 줄 아래 (서버 문구 그대로). 화면 읽기에는 예전처럼 "정산 n:" 을 앞에 붙여 읽음. 바깥 칸은 늘 그려 둠 (live) */}
      <div role="alert">
        {err && (
          <p className="mt-2.5 flex items-start gap-2 text-[14px] font-medium leading-5 text-red-700 @min-[720px]:justify-end">
            <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3.5L2.5 20h19zM12 10v4.5M12 17.3v.2" /></svg>
            <span className="min-w-0"><span className="sr-only">정산 {r.settlementId}: </span>{err}</span>
          </p>
        )}
      </div>
    </li>
  )
}

/** 이 쪽 합계 한 줄: 건수 · 운임 · 수수료 · 지급액 (보이는 줄만 더함, 서버 합계 아님) */
function SumStrip({ rows }) {
  const add = (k) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0)
  const items = [['운임 합', won(add('fareAmount'))], ['수수료 합', won(add('commissionAmount'))], ['지급액 합', won(add('driverPayoutAmount')), true]]
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-1.5 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-[14px] leading-5">
      <span className="font-semibold text-gray-700">이 쪽 {num(rows.length)}건</span>
      {items.map(([k, v, strong]) => (
        <span key={k} className="flex items-baseline gap-2">
          <span className="text-gray-600">{k}</span>
          <span className={`tabular-nums ${strong ? 'text-[15px] font-bold text-gray-900' : 'font-semibold text-gray-800'}`}>{v}</span>
        </span>
      ))}
    </div>
  )
}

function PrimaryBtn({ busy, onClick, children }) {
  return (
    <button type="button" aria-busy={busy || undefined} onClick={busy ? undefined : onClick} className={officeBtn('primary', 'lg')}>
      {busy ? '처리 중…' : children}
    </button>
  )
}
