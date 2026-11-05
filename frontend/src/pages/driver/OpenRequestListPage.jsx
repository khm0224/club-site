import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { acceptRequest, getOpenRequests } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Dropdown, Empty, FOCUS, LineIcon, Loading, PageHead, Pagination, VehicleIcon } from '../../components/common/ui'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { asPage, dateTime, dayLabel, driveTime, elapsedText, num, perKm, toMs, vehicleLabel, won } from '../../utils/format'
import { useConfirm } from '../../components/common/useConfirm'

// perkm(km당 높은 순)은 서버 정렬이 없어서 최신순으로 받은 이 페이지 안에서만 다시 정렬
const SORTS = [{ value: 'latest', label: '최신순' }, { value: 'fee', label: '요금 높은 순' }, { value: 'pickup', label: '상차 빠른 순' }, { value: 'perkm', label: 'km당 높은 순' }]

/*
 * 기사: 배차 대기(REQUESTED) 요청 목록 — 팀원 "운송 공고" 시안 양식 그대로 (아이콘은 우리 것)
 * 위: 공고 종류 칩(전체 · 차량 지참 · 회사 차량 제공) + 검색(제목 · 업체명) / 건수 + 정렬
 * 한 줄 = 출발 → 도착 | 공고 제목 · 업체 · 무게·거리·등록 | 차량 + 운송 조건 칩 | 운송비(차량 1대 기준) | 상차 일시 | 모집 현황 | [지원하기] [상세]
 * 서버에 아직 없는 값은 지금 데이터로 채움:
 *   공고 제목 = "화물 종류 + 운송 기사 모집", 운송 조건 = 전부 차량 지참, 모집 현황 = 공고 1건당 1대 (복수 차량은 B단계)
 * 지원하기 = 기존 바로 수락 API (확인창에서 바로 배차된다고 알려 줌)
 * 칩 · 검색은 지금 받은 쪽 안에서만 거름. km당 높은 순도 받은 12건 안에서 정렬
 * 기사 인증 전이면 [인증 후 지원] 링크 (서버도 403으로 막음)
 * 데이터: getOpenRequests({ sort, page, size: 12 }) / acceptRequest(id) 그대로
 */
export default function OpenRequestListPage() {
  const [params, setParams] = useSearchParams()
  const sort = params.get('sort') ?? 'latest'
  const page = Number(params.get('page') ?? 1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [reload, setReload] = useState(0)
  const navigate = useNavigate()
  const [confirm, confirmDialog] = useConfirm()
  const apiSort = sort === 'perkm' ? 'latest' : sort
  // me: undefined = 불러오는 중, null = 실패 → 둘 다 잠그지 않고 서버 응답에 맡김
  const { me } = useLayoutMe()
  const locked = me != null && me.verificationStatus !== 'APPROVED'
  const [kind, setKind] = useState('') // 공고 종류 칩 (전체 · 차량 지참 · 회사 차량 제공)
  const [q, setQ] = useState('')
  const [now, setNow] = useState(() => Date.now()) // 상차까지 남은 시간 (1분마다)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    let alive = true // 탭 · 쪽을 빨리 바꾸면 늦게 온 이전 응답은 버림
    const fetchList = async () => {
      setData(null)
      try {
        const res = await getOpenRequests({ sort: apiSort, page, size: 12 })
        if (alive) setData(asPage(res.data))
      } catch (err) {
        if (alive) setError(errorMessage(err))
      }
    }
    fetchList()
    return () => { alive = false }
  }, [apiSort, page, reload])

  // 목록에서 바로 수락: 핵심 내용을 한 번 더 보여 주고 확인
  const onAccept = async (r) => {
    const ok = await confirm({
      title: '이 공고에 지원할까요?',
      desc: '지원하면 바로 배차돼서 진행 중으로 넘어가요.',
      rows: [['운송비', won(r.estimatedFee)], ['거리', num(r.distanceKm, 'km')], ['출발', r.pickupAddress], ['도착', r.deliveryAddress], ['상차', dateTime(r.pickupAt)]],
      okLabel: '지원하기',
    })
    if (!ok) return
    setBusyId(r.shipmentId)
    setError('')
    try {
      await acceptRequest(r.shipmentId)
      navigate('/driver/ongoing')
    } catch (err) {
      setError(errorMessage(err)) // 이미 다른 기사가 수락 · 운행 불가 · 맞는 차량 없음 등
      window.scrollTo({ top: 0, behavior: 'smooth' })
      setReload((n) => n + 1) // 최신 목록 다시
    } finally {
      setBusyId(null)
    }
  }

  const rows = data?.content ?? []
  const sorted = sort === 'perkm'
    ? [...rows].sort((a, b) => (perKm(b.estimatedFee, b.distanceKm) ?? -1) - (perKm(a.estimatedFee, a.distanceKm) ?? -1))
    : rows
  const words = q.trim().toLowerCase()
  // 지금 공고는 전부 기사 차량으로 운송(차량 지참). 회사 차량 제공 공고는 서버에 생기면 여기서 갈림
  const shown = sorted.filter((r) => (kind !== 'company') && (!words || [titleOf(r), r.pickupAddress, r.deliveryAddress, r.companyName].join(' ').toLowerCase().includes(words)))
  const filtering = !!kind || !!words

  return (
    <>
      {confirmDialog}
      <PageHead
        icon={<LineIcon d={DRIVER_ICON.open} />}
        group="일감"
        title="운송 공고"
        desc="조건에 맞는 운송을 찾고 지원하세요."
      />
      <div className="mb-4"><Alert>{error}</Alert></div>

      {/* 위 도구줄: 공고 종류 칩 · 검색 */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div role="radiogroup" aria-label="공고 종류" className="flex flex-wrap gap-2">
          {KINDS.map((o) => {
            const on = o.value === kind
            return (
              <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => setKind(o.value)}
                className={`inline-flex h-10 items-center rounded-full border px-5 text-[15px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'border-indigo-100 bg-indigo-50 text-indigo-700' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
                {o.label}
              </button>
            )
          })}
        </div>
        <label className="relative w-full sm:w-[360px]">
          <span className="sr-only">제목 · 업체명 검색</span>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true"><path d="M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3" /></svg>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="제목 · 업체명 검색"
            className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-[15px] outline-none placeholder:text-slate-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600" />
        </label>
      </div>

      {/* 건수 · 정렬 */}
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-[16px] font-semibold text-slate-800">
          전체 <b className="tabular-nums text-indigo-700">{data ? num(data.totalElements) : '-'}건</b>
          {filtering && data && <span className="ml-2 text-[13px] font-medium text-slate-500">이 쪽 {rows.length}건 중 {shown.length}건</span>}
        </p>
        <span className="h-4 w-px bg-slate-300" aria-hidden="true" />
        <span id="open-sort-label" className="sr-only">정렬</span>
        <Dropdown id="open-sort" labelledBy="open-sort-label" value={sort} onChange={(v) => { setError(''); setParams({ sort: v }) }} options={SORTS} buttonClassName="h-9 border-0 bg-transparent px-1 text-[16px] font-semibold shadow-none" />
        {sort === 'perkm' && rows.length > 0 && <span className="text-[13px] text-slate-500">지금 쪽 안에서 정렬 · 5km 미만은 맨 뒤</span>}
      </div>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {/* PC 머리줄 */}
        {shown.length > 0 && (
          <div className={`hidden ${COLS} border-b border-slate-200 bg-slate-50 px-6 py-3.5 text-[14px] font-medium text-slate-600 xl:grid`}>
            <span>출발 → 도착</span><span>공고 제목 / 업체명</span><span>차량 · 운송 조건</span><span>운송비</span><span className="text-center">상차 일시</span><span>모집 현황</span><span />
          </div>
        )}

        {!data && !error && <Loading />}
        {data && rows.length === 0 && <Empty bare title="지금은 올라온 공고가 없어요" desc="잠시 후 다시 확인해 주세요." />}
        {data && rows.length > 0 && shown.length === 0 && (
          <Empty bare title={kind === 'company' ? '회사 차량 제공 공고는 아직 없어요' : '조건에 맞는 공고가 없어요'} desc={kind === 'company' ? '지금은 기사님 차량으로 운송하는 공고만 있어요.' : '검색어를 바꿔 보세요. 지금 보이는 쪽 안에서만 찾아요.'}
            action={<button type="button" onClick={() => { setKind(''); setQ('') }} className={`inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 ${FOCUS}`}>전체 보기</button>} />
        )}
        {shown.length > 0 && (
          <ul className="divide-y divide-slate-200">
            {shown.map((r) => {
              const unit = perKm(r.estimatedFee, r.distanceKm)
              const busy = busyId === r.shipmentId
              const drive = driveTime(r.distanceKm)
              const posted = toMs(r.requestedAt)
              const ago = posted ? elapsedText(Math.max(0, now - posted)) : null
              return (
                <li key={r.shipmentId} className={`px-5 py-5 transition-colors hover:bg-slate-50/60 motion-reduce:transition-none xl:px-6 ${COLS} xl:items-center`}>
                  {/* 출발 → 도착 (시 · 구) */}
                  <Places from={r.pickupAddress} to={r.deliveryAddress} />

                  {/* 공고 제목 / 업체명 / 조건 한 줄 */}
                  <div className="mt-4 min-w-0 xl:mt-0">
                    <Link to={`/driver/open/${r.shipmentId}`} className={`block truncate rounded text-[19px] font-bold leading-snug text-slate-900 hover:text-indigo-700 ${FOCUS}`}>{titleOf(r)}</Link>
                    <p className="mt-1 truncate text-[15px] text-slate-600">{r.companyName ?? '화주'}</p>
                    <p className="mt-0.5 truncate text-[14px] text-slate-500">
                      {[r.cargoWeight ? num(r.cargoWeight, 'kg') : null, r.distanceKm != null ? `${num(r.distanceKm, 'km')}${drive ? ` (${drive})` : ''}` : null, unit ? `km당 ${num(unit)}원` : null].filter(Boolean).join(' · ')}
                    </p>
                  </div>

                  {/* 차량 · 운송 조건 */}
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 xl:mt-0 xl:flex-col xl:items-start">
                    <span className="inline-flex items-center gap-2.5">
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${r.requiredVehicleType === 'REFRIGERATED' ? 'bg-sky-50 text-sky-600' : 'bg-slate-100 text-slate-600'}`} aria-hidden="true">
                        <VehicleIcon type={r.requiredVehicleType} className="h-[18px] w-[18px]" />
                      </span>
                      <span className="text-[16px] font-semibold text-slate-900">{vehicleLabel(r.requiredVehicleType)} {num(r.requiredTonnage, '톤')}</span>
                    </span>
                    <span className="inline-flex h-7 items-center rounded-full border border-indigo-600 px-3 text-[13px] font-semibold text-indigo-700">차량 지참</span>
                  </div>

                  {/* 운송비 */}
                  <div className="mt-4 xl:mt-0">
                    <p className="text-[21px] font-bold leading-none tracking-tight tabular-nums text-slate-900">{won(r.estimatedFee)}</p>
                    <p className="mt-2 text-[14px] text-slate-500">차량 1대 기준</p>
                    {ago && <p className="mt-0.5 text-[13px] text-slate-400">{ago}{ago === '방금' ? '' : ' 전'} 등록</p>}
                  </div>

                  {/* 상차 일시 */}
                  <When at={r.pickupAt} className="mt-4 xl:mt-0" />

                  {/* 모집 현황 (지금은 공고 1건 = 차량 1대) */}
                  <Recruit need={1} filled={0} className="mt-4 xl:mt-0" />

                  {/* 지원하기 + 상세 */}
                  <div className="mt-4 grid grid-cols-[1fr_auto] gap-2 xl:mt-0 xl:grid-cols-1 xl:justify-items-stretch">
                    {locked ? (
                      <Link
                        to="/driver/verify"
                        className={`inline-flex h-12 flex-col items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 xl:h-11 ${FOCUS}`}
                      >
                        <span className="text-[15px] font-bold">인증 후 지원</span>
                        <span className="text-[12px] text-slate-500">기사 인증하러 가기</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAccept(r)}
                        disabled={busy || busyId != null}
                        className={`h-12 rounded-lg bg-indigo-700 text-[16px] font-bold text-white transition-colors hover:bg-indigo-800 active:bg-indigo-900 disabled:opacity-60 motion-reduce:transition-none xl:h-11 ${FOCUS}`}
                      >
                        {busy ? '지원 중…' : '지원하기'}
                      </button>
                    )}
                    <Link
                      to={`/driver/open/${r.shipmentId}`}
                      className={`inline-flex h-12 items-center justify-center rounded-lg px-4 text-[15px] font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50 xl:h-8 xl:ring-0 xl:underline xl:underline-offset-4 xl:hover:bg-transparent ${FOCUS}`}
                    >
                      상세 보기
                    </Link>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => { setError(''); setParams({ sort, page: p }) }} />}
    </>
  )
}

const KINDS = [{ value: '', label: '전체' }, { value: 'own', label: '차량 지참' }, { value: 'company', label: '회사 차량 제공' }]

/** 공고 제목: 서버에 제목 칸이 없어서 화물 종류로 만듦 (예: "냉장 식품 운송 기사 모집") */
const titleOf = (r) => `${r.cargoType ?? '화물'} 운송 기사 모집`

// PC(1280px 이상) 칸 나누기 — 머리줄과 행이 같은 값을 씀
const COLS = 'xl:grid xl:grid-cols-[150px_minmax(0,1.5fr)_minmax(0,1fr)_170px_100px_160px_130px] xl:gap-6'

/** 출발 → 도착: "경기 이천" 처럼 시 · 구만 두 줄 (전체 주소는 마우스를 올리면). 점 = 출발(채움) · 도착(빈 원) */
const shortPlace = (a) => (a ?? '-').split(' ').slice(0, 2).map((w, i) => (i === 1 && w.length > 2 ? w.replace(/[시구군]$/, '') : w)).join(' ')

function PlaceRow({ full, label, hollow = false }) {
  return (
    <li className="flex min-w-0 items-center gap-3" title={full}>
      <span className={`h-3 w-3 shrink-0 rounded-full ${hollow ? 'border-[2.5px] border-indigo-600 bg-white' : 'bg-indigo-600'}`} aria-hidden="true" />
      <span className="truncate text-[17px] font-bold text-slate-900"><span className="sr-only">{label} </span>{shortPlace(full)}</span>
    </li>
  )
}

function Places({ from, to }) {
  return (
    <ol className="space-y-2.5" aria-label="출발 → 도착">
      <PlaceRow full={from} label="출발" />
      <PlaceRow full={to} label="도착" hollow />
    </ol>
  )
}


/** 상차 일시: 오늘(빨강) · 내일(남색)은 칩 + 시각, 그 밖은 날짜(MM.DD) + 시각 둘 다 크게 */
function When({ at, className = '' }) {
  const day = dayLabel(at)
  const t = toMs(at)
  const d = t == null ? null : new Date(t)
  const md = d ? `${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}` : '-'
  const time = d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '-'
  const chip = day.today || day.near
  return (
    <div className={`flex flex-col xl:items-center ${className}`}>
      {chip
        ? <span className={`inline-flex h-7 w-fit items-center rounded-md px-2.5 text-[14px] font-bold ${day.today ? 'bg-rose-50 text-rose-600' : 'bg-indigo-50 text-indigo-700'}`}>{day.text}</span>
        : <span className="text-[21px] font-bold leading-7 tabular-nums text-slate-900">{md}</span>}
      <p className="mt-1 text-[21px] font-bold leading-none tabular-nums text-slate-900">{time}</p>
    </div>
  )
}

/** 모집 현황: "확정 / 필요 대수" + 막대 + 남은 대수 */
function Recruit({ need, filled, className = '' }) {
  const pct = need ? Math.round((filled / need) * 100) : 0
  return (
    <div className={className}>
      <p className="text-[16px] font-bold tabular-nums text-slate-900">{filled} / {need}대 확정</p>
      <span className="mt-2 block h-1.5 w-full max-w-[150px] overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
        <span className="block h-full rounded-full bg-indigo-600" style={{ width: `${pct}%` }} />
      </span>
      <p className="mt-1.5 text-[14px] tabular-nums text-slate-500">{need - filled}대 남음</p>
    </div>
  )
}
