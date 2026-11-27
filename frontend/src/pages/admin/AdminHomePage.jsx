import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getAdminReports } from '../../api/reportApi'
import { getAdminSettlements } from '../../api/settlementApi'
import { errorMessage } from '../../api/axios'
import { FOCUS, Loading } from '../../components/common/ui'
import { CARD, ENTER, enterDelay, officeBtn } from '../../components/company/office'
import { OfficeHead, OfficeIcon } from '../../components/company/OfficeParts'
import { WaitChip } from '../../components/admin/AdminParts'
import HomeStats from '../../components/admin/HomeStats'
import { CHIP_TONE, useAdminCounts, waited } from '../../components/admin/admin'
import { asPage, num, toMs, won } from '../../utils/format'

/*
 * 관리자 운영 현황 (/admin 첫 화면) — 들어오자마자 "지금 처리할 일" 이 보이게
 * - 위: 할 일 판 3개 (신고 · 제재 · 정산). 큰 숫자 = 처리할 일 합, 아래 줄 = 상태별 건수 → 누르면 그 탭으로 (?tab=)
 *   건수는 AdminLayout 이 1분마다 불러 Outlet context 로 넘김 (사이드바 배지와 같은 값)
 * - 아래: 오래 기다린 신고 5건 · 정산 대기 5건 (목록 API size 5, 오래된 것부터)
 * - [새로 불러오기] 는 건수와 두 목록을 함께 다시 부름. 마지막으로 불러온 시각을 옆에 적음
 */
const ICON = {
  report: 'M5 21V4M5 4h11l-2 4 2 4H5',
  sanction: 'M12 21a9 9 0 100-18 9 9 0 000 18zM5.6 5.6l12.8 12.8',
  settlement: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  refresh: 'M20 11a8 8 0 10-2.3 5.7M20 4v7h-7',
}
// todo: 처리할 일에 넣는 줄 (효력 중 제재는 참고로만 보여 줌)
const CARDS = [
  {
    key: 'report', title: '신고', icon: ICON.report, to: '/admin/reports',
    rows: [
      { k: 'received', label: '접수 · 확인 전', tone: 'amber', tab: 'RECEIVED', todo: true },
      { k: 'inReview', label: '검토 중', tone: 'blue', tab: 'IN_REVIEW', todo: true },
    ],
  },
  {
    key: 'sanction', title: '제재', icon: ICON.sanction, to: '/admin/sanctions',
    rows: [
      { k: 'appeal', label: '이의 제기 · 답 전', tone: 'amber', tab: 'appeal', todo: true },
      { k: 'active', label: '효력 중인 제재', tone: 'gray', tab: 'active' },
    ],
  },
  {
    key: 'settlement', title: '정산', icon: ICON.settlement, to: '/admin/settlements',
    rows: [
      // fee 브랜치: 입금 확인이 먼저 (지급은 입금 확인 뒤에만). to 가 있으면 그 주소로
      { k: 'payWaiting', label: '입금 확인 대기 (수금)', tone: 'amber', to: '/admin/payments', todo: true },
      { k: 'pending', label: '정산 대기', tone: 'amber', tab: 'PENDING', todo: true },
      { k: 'onHold', label: '보류', tone: 'rose', tab: 'ON_HOLD', todo: true },
      { k: 'confirmed', label: '금액 확정 · 지급 전', tone: 'indigo', tab: 'CONFIRMED', todo: true },
    ],
  },
]
const clock = (ms) => (ms ? new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false }) : '')

export default function AdminHomePage() {
  const { counts, countsAt, refreshCounts } = useAdminCounts()
  const [reports, setReports] = useState(null)
  const [settles, setSettles] = useState(null)
  const [error, setError] = useState({ reports: '', settles: '' })
  const [now, setNow] = useState(() => Date.now())

  const loadLists = useCallback(() => {
    getAdminReports({ status: 'RECEIVED', page: 1, size: 5 })
      .then((res) => { setReports(asPage(res.data)); setError((e) => ({ ...e, reports: '' })) })
      .catch((err) => setError((e) => ({ ...e, reports: errorMessage(err) })))
    getAdminSettlements({ status: 'PENDING', page: 1, size: 5 })
      .then((res) => { setSettles(asPage(res.data)); setError((e) => ({ ...e, settles: '' })) })
      .catch((err) => setError((e) => ({ ...e, settles: errorMessage(err) })))
    setNow(Date.now())
  }, [])
  useEffect(() => { Promise.resolve().then(loadLists) }, [loadLists])
  const reload = () => { refreshCounts(); loadLists() }

  const todoTotal = counts ? CARDS.reduce((a, c) => a + c.rows.filter((r) => r.todo).reduce((b, r) => b + (counts[r.k] ?? 0), 0), 0) : null
  return (
    <>
      <OfficeHead title="운영 현황" className="mb-5"
        desc={todoTotal == null ? '지금 처리할 일을 모아 봤어요.' : todoTotal > 0 ? `처리할 일이 ${num(todoTotal)}건 있어요. 오래 기다린 것부터 봐 주세요.` : '지금은 처리할 일이 없어요.'}
        right={(
          <div className="flex items-center gap-3">
            {countsAt && <span className="text-[14px] leading-5 tabular-nums text-gray-600">{clock(countsAt)} 기준</span>}
            <button type="button" onClick={reload} className={officeBtn('outline', 'md')}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON.refresh} /></svg>
              새로 불러오기
            </button>
          </div>
        )} />

      <div className="@container">
        <div className="grid gap-4 @min-[880px]:grid-cols-3">
          {CARDS.map((c, i) => <TaskCard key={c.key} c={c} counts={counts} i={i} />)}
        </div>
      </div>
      <HomeStats refreshKey={countsAt} />

      <div className="mt-6 grid gap-4 @container xl:grid-cols-2">
        <Panel title="오래 기다린 신고" sub="접수 · 확인 전, 오래된 순" more={{ to: '/admin/reports?tab=RECEIVED', label: '접수된 신고 모두 보기' }} data={reports} error={error.reports} empty="확인 전인 신고가 없어요">
          {reports?.content.map((r) => <ReportLine key={r.reportId} r={r} now={now} />)}
        </Panel>
        <Panel title="정산 대기" sub="확정 전, 오래된 순" more={{ to: '/admin/settlements?tab=PENDING', label: '정산 대기 모두 보기' }} data={settles} error={error.settles} empty="확정을 기다리는 정산이 없어요">
          {settles?.content.map((s) => <SettleLine key={s.settlementId} s={s} />)}
        </Panel>
      </div>
    </>
  )
}

function TaskCard({ c, counts, i }) {
  const total = counts ? c.rows.filter((r) => r.todo).reduce((a, r) => a + (counts[r.k] ?? 0), 0) : null
  return (
    <section aria-labelledby={`todo-${c.key}`} className={`${CARD} ${ENTER} flex flex-col p-5`} style={enterDelay(i)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-gray-100 text-gray-700" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={c.icon} /></svg>
          </span>
          <h2 id={`todo-${c.key}`} className="text-[17px] font-bold leading-6 text-gray-900">{c.title}</h2>
        </div>
        <Link to={c.to} className={`-mr-2 inline-flex min-h-10 items-center gap-0.5 rounded-md px-2 text-[14px] font-semibold text-gray-600 hover:text-gray-900 ${FOCUS}`}>
          전체<OfficeIcon name="right" size={16} /><span className="sr-only"> {c.title} 보기</span>
        </Link>
      </div>
      <p className="mt-4 flex items-baseline gap-2">
        <span className={`text-[32px] font-bold leading-10 tabular-nums ${total ? 'text-gray-900' : 'text-gray-400'}`}>{total == null ? '–' : num(total)}</span>
        <span className="text-[14px] font-medium leading-5 text-gray-600">{total === 0 ? '처리할 일 없음' : '건 처리할 일'}</span>
      </p>
      <ul className="mt-3 border-t border-gray-100">
        {c.rows.map((r) => {
          const n = counts?.[r.k]
          return (
            <li key={r.k} className="border-b border-gray-100 last:border-b-0">
              <Link to={r.to ?? `${c.to}?tab=${r.tab}`} className={`group -mx-2 flex min-h-11 items-center gap-2.5 rounded-md px-2 text-[15px] transition-colors duration-(--co-d1) ease-(--co-eio) hover:bg-gray-50 motion-reduce:transition-none ${FOCUS}`}>
                <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${CHIP_TONE[r.tone].dot}`} />
                <span className={`min-w-0 flex-1 truncate ${n ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>{r.label}</span>
                <span className={`tabular-nums ${n ? 'font-bold text-gray-900' : 'text-gray-600'}`}>{n == null ? '–' : `${num(n)}건`}</span>
                <OfficeIcon name="right" size={16} className="text-gray-400 transition-transform duration-(--co-d1) ease-(--co-eio) group-hover:translate-x-0.5 motion-reduce:transition-none" />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Panel({ title, sub, more, data, error, empty, children }) {
  const total = data?.totalElements ?? 0
  return (
    <section aria-label={title} className={`${CARD} flex flex-col overflow-hidden`}>
      <div className="flex items-baseline justify-between gap-3 border-b border-gray-100 px-5 py-3.5">
        <h2 className="text-[16px] font-bold leading-6 text-gray-900">{title} {data && <span className="ml-1 text-[14px] font-semibold tabular-nums text-gray-600">{num(total)}건</span>}</h2>
        <span className="text-[14px] leading-5 text-gray-600">{sub}</span>
      </div>
      {error && <p role="alert" className="px-5 py-4 text-[14px] font-medium leading-5 text-red-700">{error}</p>}
      {!data && !error && <div className="py-6"><Loading /></div>}
      {data && data.content.length === 0 && (
        <p className="flex items-center gap-2 px-5 py-6 text-[15px] leading-6 text-gray-600"><OfficeIcon name="check" size={18} className="text-emerald-600" />{empty}</p>
      )}
      {data && data.content.length > 0 && <ul>{children}</ul>}
      {data && total > data.content.length && (
        <Link to={more.to} className={`mt-auto flex min-h-11 items-center justify-center gap-1 border-t border-gray-100 text-[14px] font-semibold text-indigo-700 hover:bg-gray-50 hover:text-indigo-900 ${FOCUS}`}>
          {more.label} ({num(total)}건)<OfficeIcon name="right" size={16} />
        </Link>
      )}
    </section>
  )
}

function ReportLine({ r, now }) {
  const ms = toMs(r.createdAt)
  const w = ms ? waited(ms, now) : null
  return (
    <li className="border-b border-gray-100 last:border-b-0">
      <Link to={`/admin/reports/${r.reportId}`} className={`flex min-h-14 items-center gap-3 px-5 py-2.5 transition-colors duration-(--co-d1) ease-(--co-eio) hover:bg-gray-50 motion-reduce:transition-none ${FOCUS}`}>
        <span className="w-12 shrink-0 text-[14px] font-semibold tabular-nums text-gray-600">#{r.reportId}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold leading-6 text-gray-900">{r.reasonLabel}</span>
          <span className="block truncate text-[14px] leading-5 text-gray-600">{r.reporterName} → {r.reportedName} · {r.shipmentTitle}</span>
        </span>
        {w && <WaitChip w={w} />}
      </Link>
    </li>
  )
}

function SettleLine({ s }) {
  return (
    <li className="flex min-h-14 items-center gap-3 border-b border-gray-100 px-5 py-2.5 last:border-b-0">
      <span className="w-12 shrink-0 text-[14px] font-semibold tabular-nums text-gray-600">#{s.settlementId}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-6 text-gray-900">{s.shipmentTitle}</span>
        <span className="block truncate text-[14px] leading-5 text-gray-600">{s.driverName} · 운임 {won(s.fareAmount)}</span>
      </span>
      <span className="flex shrink-0 items-baseline gap-2">
        <span className="text-[14px] leading-5 text-gray-600">지급액</span>
        <span className="text-[15px] font-bold leading-6 tabular-nums text-gray-900">{won(s.driverPayoutAmount)}</span>
      </span>
    </li>
  )
}
