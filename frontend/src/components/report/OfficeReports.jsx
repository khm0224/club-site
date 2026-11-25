import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, FOCUS, Loading, Tabs } from '../common/ui'
import { CARD, ENTER, enterDelay, officeBtn } from '../company/office'
import { Notice, OfficeHead, OfficeIcon } from '../company/OfficeParts'
import { dateTime, num } from '../../utils/format'

/*
 * 내 신고 · 제재 — 화주(COMPANY) 사무용 겉모양. 데이터 · 불러오기 · 이의 제기는 pages/shared/ReportsPage 가 가지고 여기는 그리기만 (기사는 DriverReports)
 * 건수가 많아도 한눈에 보고 찾을 수 있게 "표 + 펼침 줄"로 (업무용 표 관례: 위 도구줄 · 같은 높이 줄 · 요약은 줄에, 긴 글은 펼침 칸에 · 최신 순 · 쪽 나눔)
 *   탭 [내가 낸 신고 n] [받은 제재 n] — 기본은 내가 낸 신고, 효력 중 제재가 있으면 받은 제재 (그때는 탭 위 빨강 안내 한 줄)
 *   도구줄: 검색(사유 · 내용 · 대상 · 운송번호) + 상태 거르기(건수) + "n건 중 m건"
 *   신고 줄: [›] 상태 | 사유 + 신고 내용 한 줄 미리보기 | 대상 | 운송번호 | 접수 | 처리 → 펼치면 신고 내용 전체 · 처리 결과
 *   제재 줄: [›] 상태 | 종류 + 사유 한 줄 | 받은 날 | 기간 | 이의 제기(없음 · 답 기다림 · 답 옴) | [이의 제기] → 펼치면 사유 전체 · 이의 제기 → 관리자 답
 *   한 쪽 15줄, 아래 쪽 넘김. 본문 폭 760 미만은 줄이 두 줄로 쌓임 (container query)
 * 두 목록은 따로: 한쪽 오류는 그 탭 안에서만 + [다시 불러오기]
 */
const WHAT = '새 운송 요청 · 정기 배송 만들기 · 지원자 선정'
const PAGE = 15
const REPORT_TONE = {
  RECEIVED: { chip: 'bg-amber-50 text-amber-800', dot: 'bg-amber-600' },
  IN_REVIEW: { chip: 'bg-blue-50 text-blue-700', dot: 'bg-blue-600' },
  ACTION_TAKEN: { chip: 'bg-emerald-50 text-emerald-800', dot: 'bg-emerald-600' },
  DISMISSED: { chip: 'bg-gray-100 text-gray-700', dot: 'bg-gray-400' },
}
const REPORT_FILTERS = [['', '전체'], ['RECEIVED', '접수'], ['IN_REVIEW', '검토 중'], ['ACTION_TAKEN', '처리함'], ['DISMISSED', '기각']]
const SANCTION_TONE = {
  live: { chip: 'bg-red-50 text-red-700', dot: 'bg-red-600' },
  warn: { chip: 'bg-amber-50 text-amber-800', dot: 'bg-amber-600' },
  off: { chip: 'bg-gray-100 text-gray-700', dot: 'bg-gray-400' },
}
const SANCTION_FILTERS = [['', '전체'], ['live', '효력 중'], ['appeal', '이의 제기함'], ['ended', '끝남 · 취소']]
const sanctionState = (s) => (s.revoked ? '취소됨' : s.active ? '효력 중' : s.sanctionType === 'WARNING' ? '경고 기록' : '기간 끝남')
const sanctionTone = (s) => (s.active && !s.revoked ? SANCTION_TONE.live : !s.revoked && s.sanctionType === 'WARNING' ? SANCTION_TONE.warn : SANCTION_TONE.off)
const newest = (key) => (a, b) => String(b[key] ?? '').localeCompare(String(a[key] ?? ''))
const has = (q, ...vals) => vals.some((v) => v != null && String(v).toLowerCase().includes(q))

// 표 칸 (본문 폭 760 이상에서 한 줄). 첫 칸 = 펼침 표시
const R_COLS = '@min-[760px]:grid-cols-[20px_96px_minmax(0,1fr)_120px_96px_112px_112px]'
const S_COLS = '@min-[760px]:grid-cols-[20px_96px_minmax(0,1fr)_112px_200px_120px_120px]'
const HEAD = 'hidden h-10 items-center gap-x-4 border-y border-gray-200 bg-gray-50 px-4 text-[14px] font-semibold text-gray-600 @min-[760px]:grid'
const ROW_BTN = `grid w-full grid-cols-[20px_minmax(0,1fr)] items-center gap-x-4 gap-y-1 px-4 py-2.5 text-left transition-colors duration-(--co-d1) hover:bg-gray-50 motion-reduce:transition-none ${FOCUS}`

function Chip({ tone, children }) {
  return (
    <span className={`inline-flex h-6 w-fit shrink-0 items-center gap-1.5 justify-self-start whitespace-nowrap rounded-md px-2 text-[14px] font-semibold ${tone.chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />{children}
    </span>
  )
}

/** 다시 불러오기 (누르는 동안 "불러오는 중…") */
function RetryButton({ onRetry, children }) {
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try { await onRetry() } finally { setBusy(false) }
  }
  return <button type="button" aria-busy={busy || undefined} onClick={busy ? undefined : run} className={officeBtn('outline')}>{busy ? '불러오는 중…' : children}</button>
}

export default function OfficeReports({ reports, sanctions, reportsError, sanctionsError, loadReports, loadSanctions, loadingAll, appealDialog, onAppeal, noteOf }) {
  // 효력 중 제재 → 탭 위 빨강 안내. 일시 정지는 가장 늦게 끝나는 것의 끝 시각을 같이 (맨 위 정지 띠와 같은 문구)
  const active = (sanctions ?? []).filter((s) => s.active && !s.revoked)
  const suspension = active.filter((s) => s.sanctionType === 'SUSPENSION').sort((a, b) => String(b.endsAt).localeCompare(String(a.endsAt)))[0]
  const [tab, setTab] = useState(null) // null = 아직 안 고름 → 효력 중 제재가 있으면 받은 제재, 아니면 내가 낸 신고
  const shown = tab ?? (active.length ? 'sanctions' : 'reports')
  const items = [
    { value: 'reports', label: '내가 낸 신고', count: reports?.length },
    { value: 'sanctions', label: '받은 제재', count: sanctions?.length },
  ]
  return (
    <>
      {appealDialog}
      <OfficeHead title="신고 · 제재" desc="내가 낸 신고의 처리 상황과, 받은 제재가 있으면 사유와 이의 제기를 볼 수 있어요." className={ENTER} style={enterDelay(0)} />
      {loadingAll && <Loading />}

      {active.length > 0 && (
        <div className={`mt-4 ${ENTER}`} style={enterDelay(1)}>
          {suspension
            ? <Notice tone="error" detail={`${WHAT}을 할 수 없어요. 하던 운송과 정산은 그대로 할 수 있어요.`}><b className="font-bold">일시 정지 중이에요 · {dateTime(suspension.endsAt)}까지</b></Notice>
            : <Notice tone="error"><b className="font-bold">효력 중인 제재가 있어요.</b> 받은 제재 탭에서 사유를 확인해 주세요.</Notice>}
        </div>
      )}

      {!loadingAll && (
        <div className={`mt-4 ${ENTER}`} style={enterDelay(2)}>
          <Tabs label="신고 · 제재 나눠 보기" idPrefix="rep" panelId="rep-panel" value={shown} onChange={setTab} items={items} />
          <div id="rep-panel" role="tabpanel" aria-labelledby={`rep-${shown}`}>
            {shown === 'reports' ? (
              <>
                <div aria-live="polite">
                  {reportsError && <Notice tone="error" className="mb-3" action={!reports && <RetryButton onRetry={loadReports}>신고 다시 불러오기</RetryButton>}>{reportsError}</Notice>}
                </div>
                {reports && (reports.length === 0
                  ? <div className={CARD}><Empty bare title="낸 신고가 없어요" desc="요청 상세 화면에서 신고할 수 있어요. 기사님이 수락한 운송부터 신고할 수 있어요." /></div>
                  : <ReportTable rows={reports} noteOf={noteOf} />)}
              </>
            ) : (
              <>
                <div aria-live="polite">
                  {sanctionsError && <Notice tone="error" className="mb-3" action={!sanctions && <RetryButton onRetry={loadSanctions}>받은 제재 다시 불러오기</RetryButton>}>{sanctionsError}</Notice>}
                </div>
                {sanctions && (sanctions.length === 0
                  ? <div className={CARD}><Empty bare title="받은 제재가 없어요" desc="지금까지 받은 경고나 일시 정지가 없어요." /></div>
                  : <SanctionTable rows={sanctions} onAppeal={onAppeal} />)}
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}

/** 검색 · 거르기 · 쪽 나눔 (두 표가 같이 씀) */
function useTable(rows, match, filterOf, sortKey) {
  const [q, setQ] = useState('')
  const [f, setF] = useState('')
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState(() => new Set())
  const sorted = useMemo(() => [...rows].sort(newest(sortKey)), [rows, sortKey])
  const key = q.trim().toLowerCase()
  const hit = sorted.filter((r) => (!f || filterOf(r, f)) && (!key || match(r, key)))
  const pages = Math.max(1, Math.ceil(hit.length / PAGE))
  const p = Math.min(page, pages - 1)
  const count = (v) => sorted.filter((r) => !v || filterOf(r, v)).length
  const toggle = (id) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  return {
    q, setQ: (v) => { setQ(v); setPage(0) }, f, setF: (v) => { setF(v); setPage(0) },
    page: p, setPage, pages, hit, view: hit.slice(p * PAGE, p * PAGE + PAGE), total: sorted.length, count, open, toggle,
  }
}

/** 위 도구줄: 검색 + 상태 거르기(건수) + 결과 수 */
function Toolbar({ t, filters, placeholder, label }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3">
      <label className="relative flex h-10 w-full max-w-[340px] items-center">
        <span className="sr-only">{label} 검색</span>
        <OfficeIcon name="search" size={18} className="pointer-events-none absolute left-3 text-gray-500" />
        <input
          type="search"
          value={t.q}
          onChange={(e) => t.setQ(e.target.value)}
          placeholder={placeholder}
          className="h-10 w-full rounded-lg border border-gray-300 bg-white pl-10 pr-3 text-[15px] text-gray-900 placeholder:text-gray-500 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
        />
      </label>
      <div role="radiogroup" aria-label={`${label} 상태 거르기`} className="flex flex-wrap gap-1.5">
        {filters.map(([v, name]) => {
          const on = t.f === v
          const n = t.count(v)
          return (
            <button key={v || 'all'} type="button" role="radio" aria-checked={on} onClick={() => t.setF(v)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'bg-gray-900 text-white' : 'bg-white text-gray-700 ring-1 ring-inset ring-gray-300 hover:bg-gray-50'}`}>
              {name}<span className={`tabular-nums ${on ? 'text-white/80' : 'text-gray-500'}`}>{num(n)}</span>
            </button>
          )
        })}
      </div>
      <p className="ml-auto text-[14px] tabular-nums text-gray-600" aria-live="polite">
        {t.hit.length === t.total ? `${num(t.total)}건` : `${num(t.total)}건 중 ${num(t.hit.length)}건`}
      </p>
    </div>
  )
}

/** 아래 쪽 넘김 */
function Pager({ t }) {
  if (t.pages <= 1) return null
  const from = t.page * PAGE + 1
  const to = Math.min(t.hit.length, from + PAGE - 1)
  const btn = `inline-flex h-9 min-w-9 items-center justify-center rounded-md px-2 text-[14px] font-semibold ${FOCUS}`
  return (
    <nav aria-label="쪽 넘기기" className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 px-4 py-2.5">
      <p className="text-[14px] tabular-nums text-gray-600">{num(from)}–{num(to)} / {num(t.hit.length)}건</p>
      <div className="flex items-center gap-1">
        <button type="button" disabled={t.page === 0} onClick={() => t.setPage(t.page - 1)} aria-label="이전 쪽" className={`${btn} text-gray-700 hover:bg-gray-100 disabled:text-gray-300 disabled:hover:bg-transparent`}><OfficeIcon name="left" size={16} /></button>
        {Array.from({ length: t.pages }, (_, i) => i).filter((i) => i === 0 || i === t.pages - 1 || Math.abs(i - t.page) <= 1).map((i, k, arr) => (
          <span key={i} className="flex items-center gap-1">
            {k > 0 && i - arr[k - 1] > 1 && <span className="px-1 text-gray-400" aria-hidden="true">…</span>}
            <button type="button" aria-current={i === t.page ? 'page' : undefined} onClick={() => t.setPage(i)} className={`${btn} tabular-nums ${i === t.page ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100'}`}>{i + 1}</button>
          </span>
        ))}
        <button type="button" disabled={t.page >= t.pages - 1} onClick={() => t.setPage(t.page + 1)} aria-label="다음 쪽" className={`${btn} text-gray-700 hover:bg-gray-100 disabled:text-gray-300 disabled:hover:bg-transparent`}><OfficeIcon name="right" size={16} /></button>
      </div>
    </nav>
  )
}

const Caret = ({ open }) => <OfficeIcon name="right" size={16} className={`text-gray-500 transition-[rotate] duration-(--co-d1) motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} />
const NoHit = () => <p className="px-4 py-10 text-center text-[15px] text-gray-600">찾는 조건에 맞는 건이 없어요.</p>

/* ───────────── 내가 낸 신고 ───────────── */
function ReportTable({ rows, noteOf }) {
  const t = useTable(rows, (r, q) => has(q, r.reasonLabel, r.description, r.reportedName, r.shipmentId, r.statusLabel), (r, v) => r.status === v, 'createdAt')
  return (
    <div className={`@container overflow-hidden ${CARD}`}>
      <Toolbar t={t} filters={REPORT_FILTERS} label="신고" placeholder="사유 · 내용 · 대상 · 운송번호" />
      <div aria-hidden="true" className={`${HEAD} ${R_COLS}`}>
        <span /><span>상태</span><span>사유 · 신고 내용</span><span>대상</span><span>운송번호</span><span>접수</span><span>처리</span>
      </div>
      {t.view.length === 0 ? <NoHit /> : (
        <ul className="divide-y divide-gray-100 border-t border-gray-100 @min-[760px]:border-t-0">
          {t.view.map((r) => {
            const open = t.open.has(r.reportId)
            const tone = REPORT_TONE[r.status] ?? REPORT_TONE.DISMISSED
            const pid = `rep-row-${r.reportId}`
            return (
              <li key={r.reportId} className={open ? 'bg-gray-50/60' : ''}>
                <button type="button" aria-expanded={open} aria-controls={pid} onClick={() => t.toggle(r.reportId)} className={`${ROW_BTN} ${R_COLS}`}>
                  <Caret open={open} />
                  {/* 760 미만: 둘째 칸 안에서 두 줄로 */}
                  <span className="contents @max-[759px]:hidden"><Chip tone={tone}>{r.statusLabel}</Chip></span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="@min-[760px]:hidden"><Chip tone={tone}>{r.statusLabel}</Chip></span>
                      <b className="truncate text-[15px] font-semibold text-gray-900">{r.reasonLabel}</b>
                    </span>
                    <span className="mt-0.5 block truncate text-[14px] text-gray-600">{r.description || '내용 없음'}</span>
                    <span className="mt-0.5 block text-[14px] tabular-nums text-gray-600 @min-[760px]:hidden">{r.reportedName ? `${r.reportedName}님 · ` : ''}운송번호 {r.shipmentId} · {dateTime(r.createdAt)} 접수</span>
                  </span>
                  <span className="hidden truncate text-[15px] text-gray-900 @min-[760px]:block">{r.reportedName ? `${r.reportedName}님` : '-'}</span>
                  <span className="hidden text-[15px] tabular-nums text-gray-900 @min-[760px]:block">{r.shipmentId}</span>
                  <span className="hidden text-[14px] tabular-nums text-gray-700 @min-[760px]:block">{dateTime(r.createdAt)}</span>
                  <span className="hidden text-[14px] tabular-nums text-gray-700 @min-[760px]:block">{r.handledAt ? dateTime(r.handledAt) : '-'}</span>
                </button>
                {open && (
                  <div id={pid} className="grid gap-3 pb-4 pl-[52px] pr-4 @min-[760px]:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
                    <div className="rounded-lg border border-gray-200 bg-white px-4 py-3">
                      <p className="text-[14px] font-semibold text-gray-600">신고 내용</p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-6 text-gray-900">{r.description || '-'}</p>
                    </div>
                    <div className="rounded-lg border border-gray-200 bg-white px-4 py-3">
                      <p className="text-[14px] font-semibold text-gray-600">처리 결과</p>
                      <p className="mt-1 flex items-center gap-2 text-[15px] leading-6 text-gray-900"><Chip tone={tone}>{r.statusLabel}</Chip>{r.handledAt && <span className="text-[14px] tabular-nums text-gray-600">{dateTime(r.handledAt)}</span>}</p>
                      {noteOf(r.status) && <p className="mt-1 text-[15px] leading-6 text-gray-800">{noteOf(r.status)}</p>}
                      <Link to={`/company/requests/${r.shipmentId}`} className={`mt-2 inline-flex min-h-10 items-center gap-0.5 rounded text-[14px] font-semibold text-indigo-700 hover:underline hover:underline-offset-4 ${FOCUS}`}>운송번호 {r.shipmentId} 요청 보기<OfficeIcon name="right" size={16} /></Link>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Pager t={t} />
    </div>
  )
}

/* ───────────── 받은 제재 ───────────── */
const appealOf = (s) => (!s.appealText ? null : s.appealReply ? 'replied' : 'waiting')
function SanctionTable({ rows, onAppeal }) {
  const t = useTable(
    rows,
    (s, q) => has(q, s.typeLabel, s.reason, s.appealText, s.appealReply, sanctionState(s)),
    (s, v) => (v === 'live' ? s.active && !s.revoked : v === 'appeal' ? !!s.appealText : !s.active || s.revoked),
    'createdAt',
  )
  return (
    <div className={`@container overflow-hidden ${CARD}`}>
      <Toolbar t={t} filters={SANCTION_FILTERS} label="제재" placeholder="종류 · 사유 · 이의 제기 내용" />
      <div aria-hidden="true" className={`${HEAD} ${S_COLS}`}>
        <span /><span>상태</span><span>종류 · 사유</span><span>받은 날</span><span>기간</span><span>이의 제기</span><span className="text-right">할 일</span>
      </div>
      {t.view.length === 0 ? <NoHit /> : (
        <ul className="divide-y divide-gray-100 border-t border-gray-100 @min-[760px]:border-t-0">
          {t.view.map((s) => {
            const open = t.open.has(s.sanctionId)
            const tone = sanctionTone(s)
            const ap = appealOf(s)
            const pid = `san-row-${s.sanctionId}`
            const period = s.sanctionType === 'SUSPENSION' ? `${dateTime(s.startsAt)} ~ ${dateTime(s.endsAt)}` : '-'
            return (
              <li key={s.sanctionId} className={`relative ${open ? 'bg-gray-50/60' : ''}`}>
                {/* 신고 표와 같은 구조: 펼침 단추 하나가 줄 전체 격자(머리 칸과 같은 자리). [이의 제기]는 마지막 칸 자리에 겹쳐 둠 (단추 안에 단추를 넣지 않게) */}
                <button type="button" aria-expanded={open} aria-controls={pid} onClick={() => t.toggle(s.sanctionId)} className={`${ROW_BTN} ${S_COLS} min-h-[52px]`}>
                  <Caret open={open} />
                  <span className="contents @max-[759px]:hidden"><Chip tone={tone}>{sanctionState(s)}</Chip></span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="@min-[760px]:hidden"><Chip tone={tone}>{sanctionState(s)}</Chip></span>
                      <b className="shrink-0 text-[15px] font-semibold text-gray-900">{s.typeLabel}</b>
                      <span className="truncate text-[14px] text-gray-600">{s.reason}</span>
                    </span>
                    <span className="mt-0.5 block text-[14px] tabular-nums text-gray-600 @min-[760px]:hidden">{dateTime(s.createdAt)} 받음{s.sanctionType === 'SUSPENSION' ? ` · ${period}` : ''}</span>
                  </span>
                  <span className="hidden text-[14px] tabular-nums text-gray-700 @min-[760px]:block">{dateTime(s.createdAt)}</span>
                  <span className="hidden text-[14px] tabular-nums text-gray-700 @min-[760px]:block">{period}</span>
                  <span className="hidden text-[14px] @min-[760px]:block">
                    {ap === 'replied' ? <span className="font-semibold text-emerald-700">답 옴</span> : ap === 'waiting' ? <span className="font-semibold text-amber-800">답 기다림</span> : <span className="text-gray-500">없음</span>}
                  </span>
                  <span className="hidden @min-[760px]:block" />
                </button>
                {s.canAppeal && (
                  <div className="flex justify-end px-4 pb-2.5 @min-[760px]:absolute @min-[760px]:right-4 @min-[760px]:top-[6px] @min-[760px]:p-0">
                    <button type="button" onClick={() => onAppeal(s)} className={officeBtn('outline')}>이의 제기</button>
                  </div>
                )}
                {open && (
                  <div id={pid} className="grid gap-3 pb-4 pl-[52px] pr-4 @min-[760px]:grid-cols-2">
                    <div className="rounded-lg border border-gray-200 bg-white px-4 py-3">
                      <p className="text-[14px] font-semibold text-gray-600">사유</p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-6 text-gray-900">{s.reason}</p>
                      {s.sanctionType === 'SUSPENSION' && s.active && !s.revoked && (
                        <p className="mt-2 text-[14px] leading-5 text-gray-700">정지 기간에는 새 일(요청 등록 · 지원 · 수락 등)만 막혀요. 하던 운송과 정산은 그대로 할 수 있어요.</p>
                      )}
                    </div>
                    <div className="rounded-lg border border-gray-200 bg-white px-4 py-3">
                      <p className="text-[14px] font-semibold text-gray-600">이의 제기</p>
                      {!s.appealText ? (
                        <p className="mt-1 text-[15px] leading-6 text-gray-700">{s.canAppeal ? '아직 이의 제기를 하지 않았어요. 제재 한 건에 한 번 할 수 있어요.' : '이의 제기 내역이 없어요.'}</p>
                      ) : (
                        <div className="mt-1 grid gap-2 text-[15px] leading-6">
                          <p className="whitespace-pre-wrap break-words text-gray-900"><span className="mr-1.5 text-[14px] tabular-nums text-gray-600">{dateTime(s.appealedAt)}</span>{s.appealText}</p>
                          {s.appealReply ? (
                            <div className="rounded-md bg-indigo-50 px-3 py-2">
                              <p className="text-[14px] font-semibold text-indigo-800">관리자 답 <span className="font-normal tabular-nums">{dateTime(s.appealRepliedAt)}</span></p>
                              <p className="whitespace-pre-wrap break-words text-gray-900">{s.appealReply}</p>
                            </div>
                          ) : <p className="font-semibold text-amber-800">관리자가 확인하고 있어요. 답이 오면 알림으로 알려 드려요.</p>}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Pager t={t} />
    </div>
  )
}
