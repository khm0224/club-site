import { useCallback, useEffect, useState } from 'react'
import { changeSettlement, changeSettlementFare, getAdminSettlements } from '../../api/settlementApi'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Button, Empty, FOCUS, Loading, Pagination, SettlementBadge } from '../../components/common/ui'
import { useReason } from '../../components/common/useReason'
import { asPage, dateTime, SETTLEMENT_STATUS, won } from '../../utils/format'

/*
 * P6-1 관리자 정산 목록 (최소 기능, 플랫폼 관리자만)
 * - 상태 필터 → 목록 → 줄마다 지금 할 수 있는 버튼만: 확정 / 지급 / 보류(사유) / 취소(사유) / 운임 고치기(확정 전)
 * - 규칙은 서버가 검사 (확정 전 지급 · 확정 후 금액 수정 · 사유 없는 보류 · 취소는 거절) → 실패 문구를 그대로 보여 줌
 */
const FILTERS = [['', '전체'], ...Object.entries(SETTLEMENT_STATUS).map(([k, v]) => [k, v.label])]

export default function AdminSettlementsPage() {
  const [status, setStatus] = useState('PENDING')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [ask, reasonDialog] = useReason()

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
    setError('')
    try {
      await fn()
      await load(status, page)
    } catch (err) {
      setError(`정산 ${row.settlementId}: ${errorMessage(err)}`)
    } finally {
      setBusyId(null)
    }
  }
  // 보류 · 취소: 사유 필수 판 (다른 화면과 같은 useReason). 서버 거절 문구는 판 안에 뜸
  const withReason = async (row, action, label) => {
    const res = await ask({
      title: `정산 #${row.settlementId} ${label}`, desc: `${label} 사유를 적어 주세요.`, okLabel: label, danger: action === 'cancel',
      onSubmit: (reason) => changeSettlement(row.settlementId, action, reason),
    })
    if (res) await load(status, page)
  }
  // 운임 고치기: 같은 판을 쓰되 칸에는 원 단위 숫자만 받음 (소수 · 글자 거절, 쉼표는 허용)
  const editFare = async (row) => {
    const res = await ask({
      title: `정산 #${row.settlementId} 운임 고치기`, desc: `지금 운임 ${won(row.fareAmount)}. 확정 전에만 바꿀 수 있어요.`,
      label: '바꿀 운임(원)', numeric: true, placeholder: String(Math.round(Number(row.fareAmount))), okLabel: '운임 바꾸기',
      onSubmit: (text) => {
        const digits = text.replace(/,/g, '')
        if (!/^\d+$/.test(digits) || Number(digits) <= 0) throw { response: { data: { message: '운임은 1원 이상의 숫자로 입력해 주세요. (소수 · 글자 불가)' } } }
        return changeSettlementFare(row.settlementId, Number(digits))
      },
    })
    if (res) await load(status, page)
  }
  return (
    <>
      {reasonDialog}
      <AppTitle title="정산" />
      {/* 머리줄 · 메뉴 · 로그아웃은 AdminLayout 에 있음 */}
      <div>
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="정산 상태">
          {FILTERS.map(([k, label]) => (
            <button key={k || 'ALL'} type="button" aria-pressed={status === k} onClick={() => { setStatus(k); setPage(1) }}
              className={`h-9 rounded-full px-4 text-[14px] font-semibold ${FOCUS} ${status === k ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-300 hover:bg-slate-100'}`}>{label}</button>
          ))}
        </div>
        <Alert live className="mb-4">{error}</Alert>
        {!data && !error && <Loading />}
        {data && data.content.length === 0 && <Empty title="해당하는 정산이 없어요" />}
        {data && data.content.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full min-w-[880px] text-[14px]">
              <thead className="bg-slate-50 text-left text-[13px] text-slate-500">
                <tr><th className="px-3 py-2">번호</th><th className="px-3 py-2">운송</th><th className="px-3 py-2">기사 · 지급처</th><th className="px-3 py-2 text-right">운임</th><th className="px-3 py-2 text-right">수수료</th><th className="px-3 py-2 text-right">지급액</th><th className="px-3 py-2">상태</th><th className="px-3 py-2">처리</th></tr>
              </thead>
              <tbody>
                {data.content.map((r) => {
                  const busy = busyId === r.settlementId
                  const s = r.status
                  return (
                    <tr key={r.settlementId} className="border-t border-slate-100 align-top">
                      <td className="px-3 py-2 tabular-nums">{r.settlementId}</td>
                      <td className="px-3 py-2"><p className="font-semibold text-slate-900">{r.shipmentTitle}</p><p className="text-[12px] text-slate-500">운송번호 {r.shipmentId} · {dateTime(r.createdAt)}</p></td>
                      <td className="px-3 py-2">{r.driverName}<p className="text-[12px] text-slate-500">{r.payeeName ?? '기사 개인'}</p></td>
                      <td className="px-3 py-2 text-right tabular-nums">{won(r.fareAmount)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{won(r.commissionAmount)}<p className="text-[12px] text-slate-500">{Math.round(Number(r.commissionRate) * 1000) / 10}%</p></td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{won(r.driverPayoutAmount)}</td>
                      <td className="px-3 py-2"><SettlementBadge status={s} />
                        {r.holdReason && <p className="mt-1 text-[12px] text-rose-700">{r.holdReason}</p>}
                        {r.cancelReason && <p className="mt-1 text-[12px] text-slate-500">{r.cancelReason}</p>}
                        {r.paidAt && <p className="mt-1 text-[12px] text-slate-500">지급 {dateTime(r.paidAt)}</p>}
                      </td>
                      {/* 버튼이 한 글자씩 다음 줄로 밀리지 않게: 확정 · 지급은 윗줄, 나머지는 아랫줄 (줄마다 줄바꿈 없음) */}
                      <td className="whitespace-nowrap px-3 py-2">
                        <div className="flex flex-col items-start gap-1.5">
                          <div className="flex flex-nowrap gap-1.5 empty:hidden">
                            {(s === 'PENDING' || s === 'ON_HOLD') && <Button size="sm" busy={busy} onClick={() => run(r, () => changeSettlement(r.settlementId, 'confirm'))}>확정</Button>}
                            {s === 'CONFIRMED' && <Button size="sm" busy={busy} onClick={() => run(r, () => changeSettlement(r.settlementId, 'pay'))}>지급</Button>}
                          </div>
                          <div className="flex flex-nowrap gap-1.5 empty:hidden">
                            {(s === 'PENDING' || s === 'ON_HOLD') && <Button size="sm" variant="outline" disabled={busy} onClick={() => editFare(r)}>운임 고치기</Button>}
                            {(s === 'PENDING' || s === 'CONFIRMED') && <Button size="sm" variant="outline" disabled={busy} onClick={() => withReason(r, 'hold', '보류')}>보류</Button>}
                            {s !== 'PAID' && s !== 'CANCELLED' && <Button size="sm" variant="ghost" disabled={busy} onClick={() => withReason(r, 'cancel', '취소')}>취소</Button>}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />}
      </div>
    </>
  )
}
