import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { acceptRequest, getOpenRequests } from '../../api/assignmentApi'
import { getMyVehicles } from '../../api/vehicleApi'
import { changeDrivable } from '../../api/userApi'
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
 * 맨 위 운행 상태 스위치 (차량 · 내 정보에서 옮겨 옴). 꺼져 있어도 목록은 보임 → [운행 켜고 지원] 한 번에
 * 줄마다 "내 차로 가능한지" 미리 표시: 서버 canCarry 와 같은 규칙
 *   (승인 APPROVED + 운행 가능 AVAILABLE + 차종 같음 + 톤수 이상, 차 목록 = GET /api/vehicles/me 와 같은 쿼리)
 *   맞는 차가 없으면 [지원 불가]. 최종 판단은 수락 API 가 함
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
  const { me, reloadMe } = useLayoutMe()
  const locked = me != null && me.verificationStatus !== 'APPROVED'
  const [vehicles, setVehicles] = useState(null) // null = 불러오는 중 · 실패 → 차량 판단은 하지 않음
  const [drivableNow, setDrivableNow] = useState(null) // 스위치를 누른 직후 값 (레이아웃 me 가 다시 올 때까지)
  const drivable = drivableNow ?? me?.driver?.drivable
  const [toggling, setToggling] = useState(false)
  const [onlyMine, setOnlyMine] = useState(false) // 내 차로 지원 가능한 것만
  useEffect(() => {
    let alive = true
    getMyVehicles().then((res) => alive && setVehicles(Array.isArray(res.data) ? res.data : [])).catch(() => {})
    return () => { alive = false }
  }, [])
  const usableCars = (vehicles ?? []).filter((v) => v.verificationStatus === 'APPROVED' && v.status === 'AVAILABLE')
  // 이 공고에 내가 지원할 수 있는지: ok | off(운행만 꺼짐) | vehicle(맞는 차 없음) | verify(인증 전) | null(아직 모름)
  const fitOf = (r) => {
    if (me == null) return null
    if (locked) return { state: 'verify' }
    const car = vehicles ? usableCars.find((v) => (!r.requiredVehicleType || v.vehicleType === r.requiredVehicleType) && (r.requiredTonnage == null || Number(v.tonnage) >= Number(r.requiredTonnage))) : undefined
    if (vehicles && !car) return { state: 'vehicle' }
    return { state: drivable === false ? 'off' : 'ok', car }
  }

  const setDrive = async (next) => {
    setToggling(true)
    setError('')
    try {
      await changeDrivable(next)
      setDrivableNow(next)
      reloadMe()
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    } finally {
      setToggling(false)
    }
  }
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
  const onAccept = async (r, fit) => {
    const off = fit?.state === 'off'
    const ok = await confirm({
      title: off ? '운행을 켜고 지원할까요?' : '이 공고에 지원할까요?',
      desc: off ? '운행 상태가 켜지고, 바로 배차돼서 진행 중으로 넘어가요.' : '지원하면 바로 배차돼서 진행 중으로 넘어가요.',
      rows: [['운송비', won(r.estimatedFee)], ['거리', num(r.distanceKm, 'km')], ['출발', r.pickupAddress], ['도착', r.deliveryAddress], ['상차', dateTime(r.pickupAt)], ...(fit?.car ? [['내 차량', `${fit.car.plateNumber} · ${fit.car.vehicleTypeLabel} ${num(fit.car.tonnage, '톤')}`]] : [])],
      okLabel: off ? '켜고 지원하기' : '지원하기',
    })
    if (!ok) return
    if (off && !(await setDrive(true))) return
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
  const shown = sorted.filter((r) => (kind !== 'company') && (!onlyMine || ['ok', 'off'].includes(fitOf(r)?.state)) && (!words || [titleOf(r), r.pickupAddress, r.deliveryAddress, r.companyName].join(' ').toLowerCase().includes(words)))
  const filtering = !!kind || !!words || onlyMine
  const fitCount = rows.filter((r) => ['ok', 'off'].includes(fitOf(r)?.state)).length

  return (
    <>
      {confirmDialog}
      <PageHead
        icon={<LineIcon d={DRIVER_ICON.open} />}
        group="일감"
        title="운송 공고"
        desc="조건에 맞는 운송을 찾고 지원하세요."
      />
      <div className="mb-4" aria-live="polite"><Alert>{error}</Alert></div>

      {/* 운행 상태: 켜야 지원 가능 (목록은 꺼져 있어도 둘러볼 수 있음) */}
      {me && <DriveBar on={drivable !== false} busy={toggling} cars={vehicles ? usableCars.length : null} fit={data && vehicles && !locked ? fitCount : null} total={rows.length} onToggle={() => setDrive(drivable === false)} />}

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
        <p className="text-[17px] font-bold text-slate-800">
          전체 <b className="tabular-nums text-indigo-700">{data ? num(data.totalElements) : '-'}건</b>
          {filtering && data && <span className="ml-2 text-[13px] font-medium text-slate-500">이 쪽 {rows.length}건 중 {shown.length}건</span>}
        </p>
        <span className="h-4 w-px bg-slate-300" aria-hidden="true" />
        <span id="open-sort-label" className="sr-only">정렬</span>
        <Dropdown id="open-sort" labelledBy="open-sort-label" value={sort} onChange={(v) => { setError(''); setParams({ sort: v }) }} options={SORTS} buttonClassName="h-9 border-0 bg-transparent px-1 text-[16px] font-semibold shadow-none" />
        {sort === 'perkm' && rows.length > 0 && <span className="text-[13px] text-slate-500">지금 쪽 안에서 정렬 · 5km 미만은 맨 뒤</span>}
        {vehicles && !locked && (
          <label className="ml-auto inline-flex cursor-pointer select-none items-center gap-2 text-[15px] font-semibold text-slate-800">
            <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} className="h-[18px] w-[18px] rounded border-slate-300 accent-indigo-700" />
            내 차로 지원 가능한 것만
          </label>
        )}
      </div>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {/* PC 머리줄 */}
        {shown.length > 0 && (
          <div className={`hidden ${COLS} border-b border-slate-200 bg-slate-50 px-6 py-3.5 text-[15px] font-semibold text-slate-700 xl:grid`}>
            <span>출발 → 도착</span><span>공고 제목 / 업체명</span><span>차량 · 운송 조건</span><span>운송비</span><span>상차 일시</span><span>모집 현황</span><span />
          </div>
        )}

        {!data && !error && <Loading />}
        {data && rows.length === 0 && <Empty bare title="지금은 올라온 공고가 없어요" desc="잠시 후 다시 확인해 주세요." />}
        {data && rows.length > 0 && shown.length === 0 && (
          <Empty bare title={kind === 'company' ? '회사 차량 제공 공고는 아직 없어요' : onlyMine && !words ? '이 쪽에는 내 차로 갈 수 있는 공고가 없어요' : '조건에 맞는 공고가 없어요'} desc={kind === 'company' ? '지금은 기사님 차량으로 운송하는 공고만 있어요.' : onlyMine && !words ? '다음 쪽을 보거나, 다른 차종 · 톤수 차량을 등록해 보세요.' : '검색어를 바꿔 보세요. 지금 보이는 쪽 안에서만 찾아요.'}
            action={<button type="button" onClick={() => { setKind(''); setQ(''); setOnlyMine(false) }} className={`inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 ${FOCUS}`}>전체 보기</button>} />
        )}
        {shown.length > 0 && (
          <ul className="divide-y divide-slate-200">
            {shown.map((r) => {
              const unit = perKm(r.estimatedFee, r.distanceKm)
              const busy = busyId === r.shipmentId
              const drive = driveTime(r.distanceKm)
              const posted = toMs(r.requestedAt)
              const ago = posted ? elapsedText(Math.max(0, now - posted)) : null
              const fit = fitOf(r)
              return (
                <li key={r.shipmentId} className={`px-5 py-6 transition-colors hover:bg-slate-50/60 motion-reduce:transition-none xl:px-6 ${COLS} xl:items-start`}>
                  {/* 출발 → 도착 (시 · 구) */}
                  <Places from={r.pickupAddress} to={r.deliveryAddress} />

                  {/* 공고 제목 / 업체명 / 조건 한 줄 */}
                  <div className="mt-4 min-w-0 xl:mt-0">
                    <div className={L1}><Link to={`/driver/open/${r.shipmentId}`} className={`truncate rounded text-[20px] font-bold tracking-[-0.01em] text-slate-900 hover:text-indigo-700 ${FOCUS}`}>{titleOf(r)}</Link></div>
                    <p className={`${L2} text-[16px] font-semibold text-slate-700`}><span className="truncate">{r.companyName ?? '화주'}</span></p>
                    <p className={`${L3} text-[15px] text-slate-600`}><span className="truncate">
                      {[r.cargoWeight ? num(r.cargoWeight, 'kg') : null, r.distanceKm != null ? `${num(r.distanceKm, 'km')}${drive ? ` (${drive})` : ''}` : null, unit ? `km당 ${num(unit)}원` : null].filter(Boolean).join(' · ')}</span>
                    </p>
                  </div>

                  {/* 차량 · 운송 조건 */}
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 xl:mt-0 xl:block">
                    <span className={`${L1} gap-2.5`}>
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${r.requiredVehicleType === 'REFRIGERATED' ? 'bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-700'}`} aria-hidden="true">
                        <VehicleIcon type={r.requiredVehicleType} className="h-5 w-5" />
                      </span>
                      <span className="text-[17px] font-bold text-slate-900">{vehicleLabel(r.requiredVehicleType)} {num(r.requiredTonnage, '톤')}</span>
                    </span>
                    <span className={L2}><span className="inline-flex h-7 items-center gap-1.5 rounded-md bg-indigo-50 px-2.5 text-[14px] font-bold text-indigo-800 ring-1 ring-inset ring-indigo-200"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l8 4v5c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V7l8-4z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>차량 지참</span></span>
                    <FitLine fit={fit} />
                  </div>

                  {/* 운송비 */}
                  <div className="mt-4 xl:mt-0">
                    <p className={`${L1} text-[23px] font-extrabold tracking-tight tabular-nums text-slate-900`}>{won(r.estimatedFee)}</p>
                    <p className={`${L2} text-[15px] font-medium text-slate-600`}>차량 1대 기준</p>
                    {ago && <p className={`${L3} text-[14px] text-slate-500`}>{ago}{ago === '방금' ? '' : ' 전'} 등록</p>}
                  </div>

                  {/* 상차 일시 */}
                  <When at={r.pickupAt} className="mt-4 xl:mt-0" />

                  {/* 모집 현황 (지금은 공고 1건 = 차량 1대) */}
                  <Recruit need={1} filled={0} className="mt-4 xl:mt-0" />

                  {/* 지원하기 + 상세 */}
                  <div className="mt-4 grid grid-cols-[1fr_auto] gap-2 xl:-mt-1 xl:flex xl:flex-col xl:gap-0">
                    {locked ? (
                      <Link
                        to="/driver/verify"
                        title="기사 인증하러 가기"
                        className={`inline-flex h-12 items-center justify-center rounded-lg bg-slate-100 text-[15px] font-bold text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-200 xl:h-10 ${FOCUS}`}
                      >
                        인증 후 지원
                      </Link>
                    ) : fit?.state === 'vehicle' ? (
                      <Link
                        to="/driver/vehicles/new"
                        title="이 공고에 맞는 차량 등록하기"
                        className={`inline-flex h-12 items-center justify-center rounded-lg bg-slate-100 text-[15px] font-bold text-slate-500 ring-1 ring-inset ring-slate-200 hover:bg-slate-200 xl:h-10 ${FOCUS}`}
                      >
                        지원 불가
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAccept(r, fit)}
                        disabled={busy || busyId != null || toggling}
                        className={`h-12 rounded-lg text-[16px] font-bold transition-colors disabled:opacity-60 motion-reduce:transition-none xl:h-10 ${FOCUS} ${fit?.state === 'off' ? 'bg-white text-indigo-700 ring-1 ring-inset ring-indigo-600 hover:bg-indigo-50' : 'bg-indigo-700 text-white hover:bg-indigo-800 active:bg-indigo-900'}`}
                      >
                        {busy ? '지원 중…' : fit?.state === 'off' ? '운행 켜고 지원' : '지원하기'}
                      </button>
                    )}
                    <Link
                      to={`/driver/open/${r.shipmentId}`}
                      className={`inline-flex h-12 items-center justify-center rounded-lg px-4 text-[15px] font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50 xl:h-7 xl:ring-0 xl:underline xl:underline-offset-4 xl:hover:bg-transparent ${FOCUS}`}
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

// 줄 높이 맞춤: 칸마다 1줄(32px) · 2줄(28px) · 3줄(28px)을 같은 높이로 써서 가로로 줄이 딱 맞게
const L1 = 'flex h-8 items-center'
const L2 = 'mt-1 flex h-7 items-center'
const L3 = 'mt-1 flex h-7 items-center'

// PC(1280px 이상) 칸 나누기 — 머리줄과 행이 같은 값을 씀
const COLS = 'xl:grid xl:grid-cols-[150px_minmax(0,1.5fr)_minmax(0,1fr)_170px_100px_160px_130px] xl:gap-6'

/** 출발 → 도착: "경기 이천" 처럼 시 · 구만 두 줄 (전체 주소는 마우스를 올리면). 점 = 출발(채움) · 도착(빈 원) */
const shortPlace = (a) => (a ?? '-').split(' ').slice(0, 2).map((w, i) => (i === 1 && w.length > 2 ? w.replace(/[시구군]$/, '') : w)).join(' ')

function PlaceRow({ full, label, hollow = false }) {
  return (
    <li className={`${hollow ? L2 : L1} min-w-0 gap-3`} title={full}>
      <span className={`h-3 w-3 shrink-0 rounded-full ${hollow ? 'border-[2.5px] border-indigo-600 bg-white' : 'bg-indigo-600'}`} aria-hidden="true" />
      <span className="truncate text-[18px] font-bold text-slate-900"><span className="sr-only">{label} </span>{shortPlace(full)}</span>
    </li>
  )
}

function Places({ from, to }) {
  return (
    <ol aria-label="출발 → 도착">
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
    <div className={className}>
      {chip
        ? <span className={L1}><span className={`inline-flex h-7 w-fit items-center rounded-md px-2.5 text-[15px] font-bold ${day.today ? 'bg-rose-50 text-rose-700' : 'bg-indigo-50 text-indigo-800'}`}>{day.text}</span></span>
        : <p className={`${L1} text-[22px] font-bold tabular-nums text-slate-900`}>{md}</p>}
      <p className={`${L2} text-[23px] font-extrabold tabular-nums text-slate-900`}>{time}</p>
    </div>
  )
}

/** 모집 현황: "확정 / 필요 대수" + 막대 + 남은 대수 */
function Recruit({ need, filled, className = '' }) {
  const pct = need ? Math.round((filled / need) * 100) : 0
  return (
    <div className={className}>
      <p className={`${L1} text-[17px] font-bold tabular-nums text-slate-900`}>{filled} / {need}대 확정</p>
      <span className={L2} aria-hidden="true">
        <span className="block h-2 w-full max-w-[150px] overflow-hidden rounded-full bg-slate-200"><span className="block h-full rounded-full bg-indigo-600" style={{ width: `${pct}%` }} /></span>
      </span>
      <p className={`${L3} text-[15px] font-medium tabular-nums text-slate-600`}>{need - filled}대 남음</p>
    </div>
  )
}

/** 줄마다 내 차로 가능한지: ✓ 내 차 번호 / ! 맞는 차량 없음 (필요 조건 함께) */
function FitLine({ fit }) {
  if (!fit || fit.state === 'verify') return null
  if (fit.state === 'vehicle') {
    return (
      <span className={`${L3} gap-1.5 text-[14px] font-bold text-rose-700`}>
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16.5h.01" /></svg>
        맞는 차량 없음
        <Link to="/driver/vehicles/new" className={`ml-1 rounded font-semibold text-slate-600 underline underline-offset-4 hover:text-slate-900 ${FOCUS}`}>차량 등록</Link>
      </span>
    )
  }
  if (!fit.car) return null
  return (
    <span className={`${L3} gap-1.5 text-[14px] font-semibold text-emerald-700`} title={`${fit.car.vehicleTypeLabel} ${num(fit.car.tonnage, '톤')}`}>
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l4 4 10-10" /></svg>
      내 차 <b className="font-semibold tabular-nums">{fit.car.plateNumber}</b>
    </span>
  )
}

/** 운행 상태 띠: 켜짐 = 남색, 꺼짐 = 흰 카드. 꺼져도 목록은 그대로 보이고 지원할 때만 켜 달라고 함 */
function DriveBar({ on, busy, cars, fit, total, onToggle }) {
  const sub = on
    ? [cars != null && `운행 가능 차량 ${cars}대`, fit != null && total > 0 && `이 쪽 ${total}건 중 ${fit}건 지원 가능`].filter(Boolean).join(' · ') || '끄면 새 공고에 지원할 수 없어요.'
    : '둘러보는 건 그대로 돼요. 지원하려면 운행을 켜 주세요.'
  return (
    <section className={`mb-5 flex items-center justify-between gap-4 rounded-lg px-5 py-4 transition-colors motion-reduce:transition-none ${on ? 'bg-indigo-700 text-white' : 'border border-slate-200 bg-white text-slate-900'}`}>
      <div className="flex min-w-0 items-center gap-4">
        <span className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-full ${on ? 'bg-white/15' : 'bg-slate-100 text-slate-500'}`} aria-hidden="true">
          {on && <span className="absolute inset-0 animate-ping rounded-full bg-white/20 motion-reduce:hidden" />}
          <LineIcon d={DRIVER_ICON.ongoing} className="relative h-[22px] w-[22px]" />
        </span>
        <div className="min-w-0">
          <p className="text-[18px] font-bold">
            <span className={`mr-2 text-[14px] font-semibold ${on ? 'text-indigo-200' : 'text-slate-500'}`}>운행 상태</span>
            {on ? '새 요청을 받고 있어요' : '쉬는 중이에요'}
          </p>
          <p className={`mt-0.5 truncate text-[15px] ${on ? 'text-indigo-100' : 'text-slate-600'}`}>{sub}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onToggle}
        disabled={busy}
        role="switch"
        aria-checked={on}
        aria-label="운행 상태"
        className={`relative h-9 w-16 shrink-0 rounded-full transition-colors disabled:opacity-60 motion-reduce:transition-none ${FOCUS} ${on ? 'bg-white/25 focus-visible:ring-white focus-visible:ring-offset-indigo-700' : 'bg-slate-300'}`}
      >
        <span className={`absolute top-1 h-7 w-7 rounded-full bg-white shadow transition-[left] motion-reduce:transition-none ${on ? 'left-8' : 'left-1'}`} />
      </button>
    </section>
  )
}
