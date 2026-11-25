import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { getAdminReports } from '../../api/reportApi'
import { errorMessage } from '../../api/axios'
import { Empty, Loading } from '../../components/common/ui'
import { OfficeHead } from '../../components/company/OfficeParts'
import { UnderlineTabs } from '../../components/company/OfficeFilters'
import { LIST_HEAD, ListCard, ListFoot, LoadError, WaitChip } from '../../components/admin/AdminParts'
import { useAdminCounts, useTabParam, waited } from '../../components/admin/admin'
import ReportStatusChip from '../../components/report/ReportStatusChip'
import { asPage, dateTime, num, toMs } from '../../utils/format'

/*
 * 관리자 신고 목록 (3차 C1, D-18): 상태 탭 → 오래된 것부터 → 줄을 누르면 상세에서 검토 · 기각 · 제재
 * 처리해야 할 것(접수 · 검토 중)이 위에 오도록 기본 탭은 "접수"
 * 사무용 겉모양: 칸 순서 번호 · 사유 · 신고한 → 신고당한 · 운송 · 접수/처리 · 상태 (본문 폭 1080 이상 6칸 · 720~1079 4칸 · 720 미만 세로)
 * 줄 전체가 상세로 가는 링크 (번호 링크를 줄 전체로 늘림, 요청 목록 표와 같은 방식)
 * 탭은 주소(?tab=)에 둠 · 접수 · 검토 중 탭 옆에 건수(주황 = 처리할 일) · 상태 칩은 색 + 글자 · 아직 처리 전이면 "n일째" 기다림 칩
 */
const TABS = [
  { value: 'RECEIVED', label: '접수' },
  { value: 'IN_REVIEW', label: '검토 중' },
  { value: 'ACTION_TAKEN', label: '처리함' },
  { value: 'DISMISSED', label: '기각' },
  { value: '', label: '전체' },
]
const COLS = 'grid gap-y-1.5 @min-[720px]:gap-x-4 @min-[720px]:gap-y-0 @min-[720px]:grid-cols-[72px_minmax(0,1fr)_minmax(0,1fr)_112px] @min-[1080px]:grid-cols-[80px_minmax(0,0.9fr)_minmax(0,1.1fr)_minmax(0,1.2fr)_176px_112px]'
const ROW_LINK = 'rounded-sm font-semibold tabular-nums text-indigo-700 underline underline-offset-4 hover:text-indigo-900 after:absolute after:inset-0 after:content-[""] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-indigo-600'

export default function AdminReportsPage() {
  const [status, setStatus] = useTabParam(TABS.map((t) => t.value), 'RECEIVED')
  const { counts } = useAdminCounts()
  const tabs = useMemo(() => TABS.map((t) => {
    const n = { RECEIVED: counts?.received, IN_REVIEW: counts?.inReview }[t.value]
    return n ? { ...t, count: n, hot: true } : t
  }), [counts])
  const [now] = useState(() => Date.now())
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
      <OfficeHead title="신고" count={data ? `${num(data.totalElements)}건` : null} desc="접수된 신고를 확인하고 처리해요. 오래된 신고가 위에 있어요." className="mb-4" />
      <UnderlineTabs label="신고 상태" items={tabs} value={status} onChange={(v) => { setStatus(v); setPage(1); setData(null) }} idPrefix="report" panelId="report-panel" />
      <div id="report-panel" role="tabpanel" aria-labelledby={`report-${status || 'all'}`} className="mt-4">
        <LoadError error={error} showRetry={!data} onRetry={() => load(status, page)} />
        {!data && !error && <Loading />}
        {data && rows.length === 0 && <ListCard label="신고 목록"><Empty bare title="해당하는 신고가 없어요" /></ListCard>}
        {rows.length > 0 && (
          <ListCard label="신고 목록">
            <div aria-hidden="true" className={`${LIST_HEAD} ${COLS}`}>
              <span>번호</span>
              <span><span className="@min-[1080px]:hidden">사유 · 사람</span><span className="hidden @min-[1080px]:inline">사유</span></span>
              <span className="hidden @min-[1080px]:block">신고한 사람 → 신고당한 사람</span>
              <span><span className="@min-[1080px]:hidden">운송 · 시각</span><span className="hidden @min-[1080px]:inline">운송</span></span>
              <span className="hidden @min-[1080px]:block">접수 · 처리</span>
              <span>상태</span>
            </div>
            <ul>{rows.map((r) => <Row key={r.reportId} r={r} now={now} />)}</ul>
          </ListCard>
        )}
        <ListFoot data={data} onChange={setPage} />
      </div>
    </>
  )
}

const OPEN = new Set(['RECEIVED', 'IN_REVIEW'])
function Row({ r, now }) {
  const ms = OPEN.has(r.status) ? toMs(r.createdAt) : null
  const w = ms ? waited(ms, now) : null
  const people = <>{r.reporterName} <span className="text-gray-600" aria-label="에서">→</span> {r.reportedName}</>
  const times = (
    <>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">접수 {dateTime(r.createdAt)}{w && <WaitChip w={w} />}</span>
      {r.handledAt && <span className="block">처리 {dateTime(r.handledAt)}</span>}
    </>
  )
  return (
    <li className={`relative ${COLS} items-start border-b border-gray-100 px-4 py-3.5 text-[15px] leading-6 transition-colors duration-(--co-d1) ease-(--co-eio) last:border-b-0 hover:bg-gray-50 motion-reduce:transition-none`}>
      <div className="flex items-center justify-between gap-3">
        <Link to={`/admin/reports/${r.reportId}`} data-row-link={r.reportId} className={ROW_LINK}>{r.reportId}<span className="sr-only">번 신고 자세히 보기</span></Link>
        <span className="@min-[720px]:hidden"><ReportStatusChip status={r.status} label={r.statusLabel} /></span>
      </div>
      <div className="min-w-0">
        <p className="break-words font-semibold text-gray-900">{r.reasonLabel}</p>
        <p className="break-words text-[14px] leading-5 text-gray-800 @min-[1080px]:hidden">{people}</p>
      </div>
      <p className="hidden min-w-0 break-words text-gray-800 @min-[1080px]:block">{people}</p>
      <div className="min-w-0">
        <p className="break-words text-gray-900">{r.shipmentTitle}</p>
        <p className="text-[14px] leading-5 tabular-nums text-gray-600">운송번호 {r.shipmentId}</p>
        <p className="mt-0.5 text-[14px] leading-5 tabular-nums text-gray-600 @min-[1080px]:hidden">{times}</p>
      </div>
      <p className="hidden text-[14px] leading-6 tabular-nums text-gray-700 @min-[1080px]:block">{times}</p>
      <span className="hidden @min-[720px]:block"><ReportStatusChip status={r.status} label={r.statusLabel} /></span>
    </li>
  )
}
