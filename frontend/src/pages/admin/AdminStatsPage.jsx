import { useEffect, useState } from 'react'
import { getAdminStats } from '../../api/statsApi'
import { errorMessage } from '../../api/axios'
import { Loading } from '../../components/common/ui'
import { OfficeHead } from '../../components/company/OfficeParts'
import { PeriodSegment, UnderlineTabs } from '../../components/company/OfficeFilters'
import { CARD, ENTER, enterDelay, officeBtn } from '../../components/company/office'
import { LoadError } from '../../components/admin/AdminParts'
import { useTabParam } from '../../components/admin/admin'
import { BarChart, CountUp, HBars, Legend, LineChart } from '../../components/admin/charts/Charts'
import { SERIES } from '../../components/admin/charts/series'
import { num, won } from '../../utils/format'
import { downloadXlsx } from '../../utils/xlsx'

/*
 * 관리자 통계 (서비스 개선용) — GET /api/admin/stats?days=
 * 머리: 기간(7 · 30 · 90일) + [엑셀로 받기](시트 6개: 요약 · 일별 · 단계별 진행률 · 결제 방식 · 상차 지역 · 회원)
 * 탭 5개로 나눔 (한 화면에 다 늘어놓지 않게, 주소 ?tab= 로 기억)
 *   개요: 지표 타일 8개 + 일별 처리량 / 처리 흐름: 단계별 진행률 · 매칭 · 취소 · 가입
 *   매출 · 정산: 금액 타일 + 일별 수수료 · 완료 운임 + 결제 방식 / 지역 · 회원 / 원자료: 일별 표
 * 움직임: 판이 차례로 올라오고, 숫자는 0부터 올라가고, 선은 그려지고, 막대는 자람 (움직임 줄이기면 바로)
 * 건수는 차량 1대 = 1건. 완료 = 화주 완료 확인(정산 생성). 금액은 운임(수수료 포함)
 */
const PERIODS = [{ value: 7, label: '7일' }, { value: 30, label: '30일' }, { value: 90, label: '90일' }]
const TABS = [
  { value: 'overview', label: '개요' },
  { value: 'flow', label: '처리 흐름' },
  { value: 'money', label: '매출 · 정산' },
  { value: 'market', label: '지역 · 회원' },
  { value: 'table', label: '원자료 표' },
]
const METHOD = { RECEIPT: '인수증 (후불)', PREPAID: '선불', COD: '착불' }
const ratio = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null)
const pctText = (v) => (v == null ? '-' : `${v.toFixed(1)}%`)
const mins = (m) => (m == null ? '-' : m < 60 ? `${Math.round(m)}분` : m < 1440 ? `${Math.floor(m / 60)}시간 ${Math.round(m % 60)}분` : `${Math.floor(m / 1440)}일 ${Math.floor((m % 1440) / 60)}시간`)
const manwon = (v) => (v >= 10000 ? `${Math.round(v / 10000).toLocaleString('ko-KR')}만` : Math.round(v).toLocaleString('ko-KR'))
const n = (v) => Number(v) || 0
const DAILY_COLS = [['date', '날짜'], ['requested', '들어온 요청'], ['assigned', '배차 확정'], ['completed', '운송 완료'], ['cancelled', '취소'], ['signups', '신규 가입'], ['fare', '완료 운임(원)'], ['commission', '수수료(원)']]

export default function AdminStatsPage() {
  const [days, setDays] = useState(30)
  const [tab, setTab] = useTabParam(TABS.map((t) => t.value), 'overview')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    getAdminStats(days)
      .then((res) => { if (alive) { setData(res.data); setError('') } })
      .catch((err) => { if (alive) setError(errorMessage(err)) })
    return () => { alive = false }
  }, [days])

  return (
    <>
      <OfficeHead title="통계" desc="서비스가 하루에 얼마나 처리되는지, 어디서 막히는지 봐요. 건수는 차량 1대 = 1건." className="mb-4"
        right={(
          <div className="flex flex-wrap items-center gap-2">
            <PeriodSegment label="기간" value={days} onChange={setDays} options={PERIODS} />
            <button type="button" disabled={!data} onClick={() => exportXlsx(data)} className={`${officeBtn('outline')} disabled:opacity-50`}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
              엑셀로 받기
            </button>
          </div>
        )} />
      <UnderlineTabs label="통계 보기" items={TABS} value={tab} onChange={setTab} idPrefix="stats" panelId="stats-panel" />
      <div id="stats-panel" role="tabpanel" aria-labelledby={`stats-${tab}`} className="mt-4">
        <LoadError error={error} />
        {!data && !error && <Loading />}
        {data && (
          <div key={`${tab}-${days}`}>
            <p className="mb-3 text-[14px] tabular-nums text-gray-600">{data.from} ~ {data.to} · {data.days}일</p>
            {tab === 'overview' && <Overview data={data} />}
            {tab === 'flow' && <Flow data={data} />}
            {tab === 'money' && <Money data={data} />}
            {tab === 'market' && <Market data={data} />}
            {tab === 'table' && <Panel i={0} title="일별 원자료" sub="최근 날짜부터 · 맨 아래 합계"><DailyTable rows={data.daily} /></Panel>}
          </div>
        )}
      </div>
    </>
  )
}

/* ===== 탭 내용 ===== */

function Overview({ data }) {
  const k = data.kpi
  const tiles = [
    { label: '오늘 들어온 요청', value: n(k.todayRequested), fmt: (v) => `${Math.round(v)}건`, sub: `기간 ${num(k.requested)}건 · 하루 평균 ${(n(k.requested) / data.days).toFixed(1)}건` },
    { label: '오늘 완료', value: n(k.todayCompleted), fmt: (v) => `${Math.round(v)}건`, sub: `기간 ${num(k.completed)}건 · 하루 평균 ${(n(k.completed) / data.days).toFixed(1)}건` },
    { label: '매칭률', value: ratio(n(k.matched), n(k.requested)), fmt: pctText, sub: `배차 확정 ${num(k.matched)} / 등록 ${num(k.requested)}` },
    { label: '평균 매칭 시간', value: k.avgMatchMinutes == null ? null : n(k.avgMatchMinutes), fmt: mins, sub: '등록 → 첫 배차 수락' },
    { label: '취소율', value: ratio(n(k.cancelled), n(k.requested)), fmt: pctText, sub: `취소 ${num(k.cancelled)}건`, warn: n(k.requested) > 0 && n(k.cancelled) / n(k.requested) >= 0.2 },
    { label: '모집 중', value: n(k.open), fmt: (v) => `${Math.round(v)}건`, sub: '아직 기사가 안 정해진 요청' },
    { label: '완료 운임 (GMV)', value: n(k.gmv), fmt: (v) => won(Math.round(v)), sub: '화주가 낸 운송비 합 (수수료 포함)' },
    { label: '수수료 수익', value: n(k.commission), fmt: (v) => won(Math.round(v)), sub: '플랫폼 수수료 10%' },
  ]
  return (
    <div className="flex flex-col gap-4">
      <Tiles tiles={tiles} />
      <Panel i={2} title="일별 처리량" sub="들어온 요청 · 배차 확정(기사 수락) · 운송 완료(화주 확인)">
        <Legend items={[{ label: '들어온 요청' }, { label: '배차 확정' }, { label: '운송 완료' }]} />
        <div className="mt-2"><LineChart rows={data.daily} label="일별 요청 · 배차 · 완료 건수" format={(v) => `${Math.round(v)}`}
          series={[{ key: 'requested', label: '들어온 요청' }, { key: 'assigned', label: '배차 확정' }, { key: 'completed', label: '운송 완료' }]} /></div>
      </Panel>
    </div>
  )
}

function Flow({ data }) {
  const f = data.funnel
  const k = data.kpi
  const steps = [
    { label: '들어온 요청', value: n(f.requested) },
    { label: '지원을 받음', value: n(f.applied) },
    { label: '배차 확정', value: n(f.assigned) },
    { label: '하차 완료', value: n(f.delivered) },
    { label: '완료 확인', value: n(f.completed) },
  ].map((s, i, all) => ({ ...s, sub: i === 0 ? '' : `${pctText(ratio(s.value, all[0].value))}` }))
  // 가장 많이 빠지는 단계 (앞 단계 대비)
  const drops = steps.slice(1).map((s, i) => ({ from: steps[i].label, to: s.label, lost: steps[i].value - s.value, rate: ratio(steps[i].value - s.value, steps[i].value) }))
  const worst = drops.filter((d) => d.rate != null).sort((a, b) => b.rate - a.rate)[0]
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Panel i={0} title="단계별 진행률" sub="기간에 들어온 요청이 어느 단계까지 갔는지 (%는 들어온 요청 대비)">
        <HBars items={steps} format={(v) => `${v}건`} />
        {worst && worst.lost > 0 && (
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-[14px] leading-5 text-amber-900">
            가장 많이 빠지는 곳: <b className="font-semibold">{worst.from} → {worst.to}</b> · {num(worst.lost)}건 ({pctText(worst.rate)})
          </p>
        )}
      </Panel>
      <div className="flex flex-col gap-4">
        <Tiles cols="grid-cols-2" tiles={[
          { label: '평균 매칭 시간', value: k.avgMatchMinutes == null ? null : n(k.avgMatchMinutes), fmt: mins, sub: '등록 → 첫 배차 수락' },
          { label: '취소율', value: ratio(n(k.cancelled), n(k.requested)), fmt: pctText, sub: `취소 ${num(k.cancelled)}건`, warn: n(k.requested) > 0 && n(k.cancelled) / n(k.requested) >= 0.2 },
        ]} />
        <Panel i={2} title="일별 취소 · 신규 가입" sub="취소가 몰리는 날을 찾아봐요">
          <Legend items={[{ label: '취소', color: SERIES[1] }, { label: '신규 가입', color: SERIES[2] }]} />
          <div className="mt-2"><LineChart rows={data.daily} height={200} offset={1} label="일별 취소 · 신규 가입" format={(v) => `${Math.round(v)}`}
            series={[{ key: 'cancelled', label: '취소' }, { key: 'signups', label: '신규 가입' }]} /></div>
        </Panel>
      </div>
    </div>
  )
}

function Money({ data }) {
  const k = data.kpi
  return (
    <div className="flex flex-col gap-4">
      <Tiles tiles={[
        { label: '완료 운임 (GMV)', value: n(k.gmv), fmt: (v) => won(Math.round(v)), sub: '화주가 낸 운송비 합 (수수료 포함)' },
        { label: '수수료 수익', value: n(k.commission), fmt: (v) => won(Math.round(v)), sub: '플랫폼 수수료 10%' },
        { label: '미수금', value: n(k.receivable), fmt: (v) => won(Math.round(v)), sub: `입금 대기 ${num(k.receivableCount)}건 (지금 기준)`, warn: n(k.receivableCount) > 0 },
        { label: '기사 지급 대기', value: n(k.payoutDue), fmt: (v) => won(Math.round(v)), sub: '금액 확정 · 아직 지급 전 (지금 기준)' },
      ]} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel i={1} title="일별 수수료 수익" sub={`기간 합 ${won(n(k.commission))}`}>
          <BarChart rows={data.daily} valueKey="commission" label="일별 수수료 수익" format={manwon} />
        </Panel>
        <Panel i={2} title="일별 완료 운임" sub={`기간 합 ${won(n(k.gmv))}`}>
          <BarChart rows={data.daily} valueKey="fare" color={SERIES[2]} label="일별 완료 운임" format={manwon} />
        </Panel>
      </div>
      <Panel i={3} title="결제 방식" sub="기간에 들어온 요청 (취소 제외) · 건수와 운임 합">
        <HBars color={SERIES[1]} items={(data.paymentMethods ?? []).map((m) => ({ label: METHOD[m.method] ?? m.method, value: n(m.count), sub: won(n(m.amount)) }))} format={(v) => `${v}건`} />
      </Panel>
    </div>
  )
}

function Market({ data }) {
  const m = data.members ?? {}
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Panel i={0} title="상차 지역 TOP 6" sub="요청이 많이 들어오는 곳 (%는 기간 요청 대비)">
        <HBars color={SERIES[2]} items={(data.regions ?? []).map((r) => ({ label: r.region ?? '-', value: n(r.count), sub: pctText(ratio(n(r.count), n(data.kpi.requested))) }))} format={(v) => `${v}건`} />
      </Panel>
      <Tiles cols="grid-cols-1 sm:grid-cols-3 lg:grid-cols-1" tiles={[
        { label: '활동 중인 기사', value: n(m.drivers), fmt: (v) => `${Math.round(v)}명`, sub: '탈퇴 · 정지 제외' },
        { label: '활동 중인 화주', value: n(m.requesters), fmt: (v) => `${Math.round(v)}명`, sub: '탈퇴 · 정지 제외' },
        { label: '기간 신규 가입', value: n(m.newMembers), fmt: (v) => `${Math.round(v)}명`, sub: `${data.days}일 동안` },
      ]} />
    </div>
  )
}

/* ===== 조각 ===== */

function Tiles({ tiles, cols = 'grid-cols-2 lg:grid-cols-4' }) {
  return (
    <section aria-label="지표" className={`grid gap-3 ${cols}`}>
      {tiles.map((t, i) => (
        <div key={t.label} className={`${CARD} ${ENTER} px-4 py-3.5`} style={enterDelay(Math.min(i, 4))}>
          <p className="text-[14px] font-medium leading-5 text-gray-600">{t.label}</p>
          <p className={`mt-1 text-[24px] font-bold leading-8 tabular-nums ${t.warn ? 'text-amber-800' : 'text-gray-900'}`}>
            {t.value == null ? '-' : <CountUp value={t.value} format={t.fmt} />}
          </p>
          <p className="mt-0.5 text-[13px] leading-5 text-gray-600">{t.sub}</p>
        </div>
      ))}
    </section>
  )
}

function Panel({ title, sub, right, i = 0, children }) {
  return (
    <section className={`${CARD} ${ENTER} px-5 py-4`} style={enterDelay(Math.min(i + 1, 4))}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div><h2 className="text-[16px] font-bold leading-6 text-gray-900">{title}</h2>{sub && <p className="text-[14px] leading-5 text-gray-600">{sub}</p>}</div>
        {right}
      </div>
      {children}
    </section>
  )
}

function DailyTable({ rows }) {
  const sum = (key) => rows.reduce((a, r) => a + n(r[key]), 0)
  const cell = (k, v) => (k === 'date' ? v : k === 'fare' || k === 'commission' ? won(n(v)) : num(v))
  return (
    <div className="max-h-[520px] overflow-auto rounded-lg border border-gray-200">
      <table className="w-full min-w-[720px] text-[14px] tabular-nums">
        <thead className="sticky top-0 bg-gray-50 text-gray-600">
          <tr>{DAILY_COLS.map(([k, l]) => <th key={k} scope="col" className={`px-3 py-2 font-semibold ${k === 'date' ? 'text-left' : 'text-right'}`}>{l}</th>)}</tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((r) => (
            <tr key={r.date} className="border-t border-gray-100 hover:bg-gray-50/60">
              {DAILY_COLS.map(([k]) => <td key={k} className={`px-3 py-1.5 ${k === 'date' ? 'text-left text-gray-700' : 'text-right text-gray-900'}`}>{cell(k, r[k])}</td>)}
            </tr>
          ))}
        </tbody>
        <tfoot className="sticky bottom-0 border-t-2 border-gray-200 bg-gray-50 font-semibold">
          <tr>{DAILY_COLS.map(([k]) => <td key={k} className={`px-3 py-2 ${k === 'date' ? 'text-left' : 'text-right'}`}>{k === 'date' ? '합계' : cell(k, sum(k))}</td>)}</tr>
        </tfoot>
      </table>
    </div>
  )
}

/* ===== 엑셀 ===== */

function exportXlsx(data) {
  const k = data.kpi
  const f = data.funnel
  const m = data.members ?? {}
  const req = n(k.requested)
  const sheets = [
    {
      name: '요약', widths: [24, 18, 40],
      rows: [
        ['지표', '값', '설명'],
        ['기간 시작', data.from, ''], ['기간 끝', data.to, ''], ['기간(일)', data.days, ''],
        ['들어온 요청(건)', req, '차량 1대 = 1건'],
        ['배차 확정(건)', n(k.matched), '기사가 한 번이라도 배차를 수락한 요청'],
        ['매칭률(%)', ratio(n(k.matched), req), '배차 확정 / 들어온 요청'],
        ['평균 매칭 시간(분)', k.avgMatchMinutes == null ? null : n(k.avgMatchMinutes), '등록 → 첫 배차 수락'],
        ['취소(건)', n(k.cancelled), ''], ['취소율(%)', ratio(n(k.cancelled), req), '취소 / 들어온 요청'],
        ['모집 중(건)', n(k.open), '아직 기사가 안 정해진 요청'],
        ['운송 완료(건)', n(k.completed), '화주 완료 확인 기준'],
        ['완료 운임 GMV(원)', n(k.gmv), '수수료 포함'], ['수수료 수익(원)', n(k.commission), ''],
        ['미수금(원)', n(k.receivable), '지금 기준 입금 대기'], ['미수금(건)', n(k.receivableCount), ''],
        ['기사 지급 대기(원)', n(k.payoutDue), '지금 기준 금액 확정 · 지급 전'],
        ['오늘 들어온 요청(건)', n(k.todayRequested), ''], ['오늘 완료(건)', n(k.todayCompleted), ''],
      ],
    },
    { name: '일별', widths: [12, 12, 12, 12, 10, 10, 16, 14], rows: [DAILY_COLS.map(([, l]) => l), ...data.daily.map((r) => DAILY_COLS.map(([key]) => (key === 'date' ? r.date : n(r[key]))))] },
    {
      name: '단계별 진행률', widths: [16, 10, 18, 18],
      rows: [['단계', '건수', '들어온 요청 대비(%)', '앞 단계 대비(%)'],
        ...[['들어온 요청', f.requested], ['지원을 받음', f.applied], ['배차 확정', f.assigned], ['하차 완료', f.delivered], ['완료 확인', f.completed]]
          .map(([l, v], i, all) => [l, n(v), ratio(n(v), n(f.requested)), i === 0 ? null : ratio(n(v), n(all[i - 1][1]))])],
    },
    { name: '결제 방식', widths: [16, 10, 16], rows: [['결제 방식', '건수', '운임 합(원)'], ...(data.paymentMethods ?? []).map((p) => [METHOD[p.method] ?? p.method, n(p.count), n(p.amount)])] },
    { name: '상차 지역', widths: [18, 10, 16], rows: [['지역', '건수', '요청 대비(%)'], ...(data.regions ?? []).map((r) => [r.region ?? '-', n(r.count), ratio(n(r.count), req)])] },
    { name: '회원', widths: [18, 10], rows: [['구분', '수'], ['활동 중인 기사', n(m.drivers)], ['활동 중인 화주', n(m.requesters)], [`기간 신규 가입(${data.days}일)`, n(m.newMembers)]] },
  ]
  downloadXlsx(`화물잇다_통계_${data.from}_${data.to}.xlsx`, sheets)
}
