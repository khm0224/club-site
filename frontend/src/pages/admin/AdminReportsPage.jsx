import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getAdminReports } from '../../api/reportApi'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Button, Empty, FOCUS, Loading, Pagination, Tabs } from '../../components/common/ui'
import ReportStatusChip from '../../components/report/ReportStatusChip'
import { asPage, dateTime } from '../../utils/format'

/*
 * 관리자 신고 목록 (3차 C1, D-18): 상태 탭 → 오래된 것부터 → 줄을 누르면 상세에서 검토 · 기각 · 제재
 * 처리해야 할 것(접수 · 검토 중)이 위에 오도록 기본 탭은 "접수"
 */
const TABS = [
  { value: 'RECEIVED', label: '접수' },
  { value: 'IN_REVIEW', label: '검토 중' },
  { value: 'ACTION_TAKEN', label: '처리함' },
  { value: 'DISMISSED', label: '기각' },
  { value: '', label: '전체' },
]

export default function AdminReportsPage() {
  const [status, setStatus] = useState('RECEIVED')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async (s, p) => {
    try {
      const res = await getAdminReports({ status: s || undefined, page: p, size: 20 })
      setData(asPage(res.data))
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])

  useEffect(() => { Promise.resolve().then(() => load(status, page)) }, [load, status, page])

  const rows = data?.content ?? []
  return (
    <>
      <AppTitle title="신고" desc="접수된 신고를 확인하고 처리해요. 오래된 신고가 위에 있어요." />
      <Tabs label="신고 상태" items={TABS} value={status} onChange={(v) => { setStatus(v); setPage(1); setData(null) }} />
      <Alert live className="mb-4">{error}</Alert>
      {error && !data && <Button variant="outline" onClick={() => load(status, page)}>다시 불러오기</Button>}
      {!data && !error && <Loading />}
      {data && rows.length === 0 && <Empty title="해당하는 신고가 없어요" />}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[820px] text-[14px]">
            <thead className="bg-slate-50 text-left text-[13px] text-slate-500">
              <tr><th className="px-3 py-2">번호</th><th className="px-3 py-2">상태</th><th className="px-3 py-2">사유</th><th className="px-3 py-2">신고한 사람 → 신고당한 사람</th><th className="px-3 py-2">운송</th><th className="px-3 py-2">접수</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.reportId} className="border-t border-slate-100 align-top hover:bg-slate-50">
                  <td className="px-3 py-3 tabular-nums">
                    <Link to={`/admin/reports/${r.reportId}`} className={`rounded font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>{r.reportId}<span className="sr-only">번 신고 자세히 보기</span></Link>
                  </td>
                  <td className="px-3 py-3"><ReportStatusChip status={r.status} label={r.statusLabel} /></td>
                  <td className="px-3 py-3 font-semibold text-slate-900">{r.reasonLabel}</td>
                  <td className="px-3 py-3">{r.reporterName} <span className="text-slate-400" aria-label="에서">→</span> {r.reportedName}</td>
                  <td className="px-3 py-3"><p className="text-slate-900">{r.shipmentTitle}</p><p className="text-[12px] text-slate-500">운송번호 {r.shipmentId}</p></td>
                  <td className="px-3 py-3 tabular-nums text-slate-600">{dateTime(r.createdAt)}{r.handledAt && <p className="text-[12px] text-slate-500">처리 {dateTime(r.handledAt)}</p>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />}
    </>
  )
}
