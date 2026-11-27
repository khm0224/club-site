import { useEffect, useState } from 'react'
import { getAdminStats } from '../../api/statsApi'
import { errorMessage } from '../../api/axios'
import { Loading } from '../../components/common/ui'
import { OfficeHead } from '../../components/company/OfficeParts'
import { PeriodSegment } from '../../components/company/OfficeFilters'
import { CARD } from '../../components/company/office'
import { LoadError } from '../../components/admin/AdminParts'
import { BarChart, HBars, Legend, LineChart } from '../../components/admin/charts/Charts'
import { SERIES } from '../../components/admin/charts/series'
import { num, won } from '../../utils/format'

/*
 * 관리자 통계 (서비스 개선용) — GET /api/admin/stats?days=
 * 위: 기간(7 · 30 · 90일) → 핵심 지표 타일 8개 → 일별 처리량(선: 등록 · 배차 확정 · 완료) → 일별 수수료 수익(막대)
 * 아래: 단계별 진행률(등록 → 지원 → 배차 → 하차 → 완료) · 결제 방식 · 상차 지역 TOP 6 · 회원 · 일별 표(표로 보기)
 * 건수는 차량 1대 = 요청 1건. 완료 = 화주 완료 확인(정산 생성). 금액은 운임(수수료 포함)
 */
const PERIODS = [{ value: 7, label: '7일' }, { value: 30, label: '30일' }, { value: 90, label: '90일' }]
const METHOD = { RECEIPT: '인수증 (후불)', PREPAID: '선불', COD: '착불' }
const pct = (a, b) => (b > 0 ? `${Math.round((a / b) * 1000) / 10}%` : '-')
const mins = (m) => (m == null ? '-' : m < 60 ? `${m}분` : m < 1440 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${Math.floor(m / 1440)}일 ${Math.floor((m % 1440) / 60)}시간`)
const manwon = (v) => (v >= 10000 ? `${Math.round(v / 10000).toLocaleString('ko-KR')}만` : v.toLocaleString('ko-KR'))

export default function AdminStatsPage() {
  const [days, setDays] = useState(30)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [table, setTable] = useState(false)
  useEffect(() => {
    let alive = true
    getAdminStats(days)
      .then((res) => { if (alive) { setData(res.data); setError('') } })
      .catch((err) => { if (alive) setError(errorMessage(err)) })
    return () => { alive = false }
  }, [days])

  const k = data?.kpi ?? {}
  const f = data?.funnel ?? {}
  const daily = data?.daily ?? []
  const n = (v) => Number(v) || 0
  const tiles = data ? [
    { label: '오늘 들어온 요청', value: `${num(k.todayRequested)}건`, sub: `기간 ${num(k.requested)}건 · 하루 평균 ${(n(k.requested) / data.days).toFixed(1)}건` },
    { label: '오늘 완료', value: `${num(k.todayCompleted)}건`, sub: `기간 ${num(k.completed)}건 · 하루 평균 ${(n(k.completed) / data.days).toFixed(1)}건` },
    { label: '매칭률', value: pct(n(k.matched), n(k.requested)), sub: `배차 확정 ${num(k.matched)} / 등록 ${num(k.requested)} · 모집 중 ${num(k.open)}` },
    { label: '평균 매칭 시간', value: mins(k.avgMatchMinutes == null ? null : n(k.avgMatchMinutes)), sub: '등록 → 첫 배차 수락' },
    { label: '취소율', value: pct(n(k.cancelled), n(k.requested)), sub: `취소 ${num(k.cancelled)}건`, warn: n(k.requested) > 0 && n(k.cancelled) / n(k.requested) >= 0.2 },
    { label: '완료 운임 (GMV)', value: won(n(k.gmv)), sub: '화주가 낸 운송비 합 (수수료 포함)' },
    { label: '수수료 수익', value: won(n(k.commission)), sub: '플랫폼 수수료 10%' },
    { label: '미수금 · 지급 대기', value: won(n(k.receivable)), sub: `입금 대기 ${num(k.receivableCount)}건 · 기사 지급 대기 ${won(n(k.payoutDue))}`, warn: n(k.receivableCount) > 0 },
  ] : []

  return (
    <>
      <OfficeHead title="통계" desc="서비스가 하루에 얼마나 처리되는지, 어디서 막히는지 봐요. 건수는 차량 1대 = 1건." className="mb-4"
        right={<PeriodSegment label="기간" value={days} onChange={setDays} options={PERIODS} />} />
      <LoadError error={error} />
      {!data && !error && <Loading />}
      {data && (
        <div className="flex flex-col gap-4">
          <p className="text-[14px] text-gray-600 tabular-nums">{data.from} ~ {data.to} ({data.days}일)</p>

          <section aria-label="핵심 지표" className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            {tiles.map((t) => (
              <div key={t.label} className={`${CARD} px-4 py-3.5`}>
                <p className="text-[14px] font-medium leading-5 text-gray-600">{t.label}</p>
                <p className={`mt-1 text-[24px] font-bold leading-8 tabular-nums ${t.warn ? 'text-amber-800' : 'text-gray-900'}`}>{t.value}</p>
                <p className="mt-0.5 text-[13px] leading-5 text-gray-600">{t.sub}</p>
              </div>
            ))}
          </section>

          <Panel title="일별 처리량" sub="들어온 요청 · 배차 확정(기사 수락) · 운송 완료(화주 확인)"
            right={<button type="button" onClick={() => setTable(!table)} aria-expanded={table} className="rounded px-1 text-[14px] font-semibold text-indigo-700 hover:text-indigo-900">{table ? '표 닫기' : '표로 보기'}</button>}>
            <Legend items={[{ label: '들어온 요청' }, { label: '배차 확정' }, { label: '운송 완료' }]} />
            <div className="mt-2">
              <LineChart rows={daily} label="일별 요청 · 배차 · 완료 건수" series={[{ key: 'requested', label: '들어온 요청' }, { key: 'assigned', label: '배차 확정' }, { key: 'completed', label: '운송 완료' }]} format={(v) => `${Math.round(v)}`} />
            </div>
            {table && <DailyTable rows={daily} />}
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="일별 수수료 수익" sub={`기간 합 ${won(n(k.commission))}`}>
              <BarChart rows={daily} valueKey="commission" label="일별 수수료 수익" format={(v) => manwon(Math.round(v))} />
            </Panel>
            <Panel title="일별 취소 · 신규 가입" sub="취소가 몰리는 날을 찾아봐요">
              <Legend items={[{ label: '취소', color: SERIES[1] }, { label: '신규 가입', color: SERIES[2] }]} />
              <div className="mt-2"><LineChart rows={daily} height={180} label="일별 취소 · 신규 가입" series={[{ key: 'cancelled', label: '취소' }, { key: 'signups', label: '신규 가입' }]} offset={1} format={(v) => `${Math.round(v)}`} /></div>
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="단계별 진행률" sub="기간에 들어온 요청이 어느 단계까지 갔는지 (%는 들어온 요청 대비)">
              <HBars items={[
                { label: '들어온 요청', value: n(f.requested) },
                { label: '지원을 받음', value: n(f.applied), sub: pct(n(f.applied), n(f.requested)) },
                { label: '배차 확정', value: n(f.assigned), sub: pct(n(f.assigned), n(f.requested)) },
                { label: '하차 완료', value: n(f.delivered), sub: pct(n(f.delivered), n(f.requested)) },
                { label: '완료 확인', value: n(f.completed), sub: pct(n(f.completed), n(f.requested)) },
              ]} format={(v) => `${v}건`} />
            </Panel>
            <Panel title="결제 방식" sub="취소 제외 · 건수와 운임 합">
              <HBars color={SERIES[1]} items={(data.paymentMethods ?? []).map((m) => ({ label: METHOD[m.method] ?? m.method, value: n(m.count), sub: won(n(m.amount)) }))} format={(v) => `${v}건`} />
            </Panel>
            <Panel title="상차 지역 TOP 6" sub="요청이 많이 들어오는 곳">
              <HBars color={SERIES[2]} items={(data.regions ?? []).map((r) => ({ label: r.region ?? '-', value: n(r.count), sub: pct(n(r.count), n(k.requested)) }))} format={(v) => `${v}건`} />
            </Panel>
          </div>

          <Panel title="회원" sub="활동 중인 회원 수">
            <dl className="grid grid-cols-3 gap-3 text-center">
              {[['기사', data.members?.drivers], ['화주', data.members?.requesters], [`기간 신규 가입`, data.members?.newMembers]].map(([l, v]) => (
                <div key={l} className="rounded-lg bg-gray-50 px-3 py-3"><dt className="text-[14px] text-gray-600">{l}</dt><dd className="text-[22px] font-bold tabular-nums text-gray-900">{num(v)}</dd></div>
              ))}
            </dl>
          </Panel>
        </div>
      )}
    </>
  )
}

function Panel({ title, sub, right, children }) {
  return (
    <section className={`${CARD} px-5 py-4`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div><h2 className="text-[16px] font-bold leading-6 text-gray-900">{title}</h2>{sub && <p className="text-[14px] leading-5 text-gray-600">{sub}</p>}</div>
        {right}
      </div>
      {children}
    </section>
  )
}

function DailyTable({ rows }) {
  const cols = [['date', '날짜'], ['requested', '요청'], ['assigned', '배차 확정'], ['completed', '완료'], ['cancelled', '취소'], ['signups', '가입'], ['fare', '완료 운임'], ['commission', '수수료']]
  const sum = (key) => rows.reduce((a, r) => a + (Number(r[key]) || 0), 0)
  return (
    <div className="mt-4 max-h-[360px] overflow-auto rounded-lg border border-gray-200">
      <table className="w-full min-w-[640px] text-[14px] tabular-nums">
        <thead className="sticky top-0 bg-gray-50 text-gray-600">
          <tr>{cols.map(([k, l]) => <th key={k} scope="col" className={`px-3 py-2 font-semibold ${k === 'date' ? 'text-left' : 'text-right'}`}>{l}</th>)}</tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((r) => (
            <tr key={r.date} className="border-t border-gray-100">
              {cols.map(([k]) => <td key={k} className={`px-3 py-1.5 ${k === 'date' ? 'text-left text-gray-700' : 'text-right text-gray-900'}`}>{k === 'date' ? r.date : k === 'fare' || k === 'commission' ? won(Number(r[k]) || 0) : num(r[k])}</td>)}
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 border-gray-200 bg-gray-50 font-semibold">
          <tr>{cols.map(([k]) => <td key={k} className={`px-3 py-2 ${k === 'date' ? 'text-left' : 'text-right'}`}>{k === 'date' ? '합계' : k === 'fare' || k === 'commission' ? won(sum(k)) : num(sum(k))}</td>)}</tr>
        </tfoot>
      </table>
    </div>
  )
}
