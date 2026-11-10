import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { acceptRequest, getOpenRequests } from '../../api/assignmentApi'
import { getMyVehicles } from '../../api/vehicleApi'
import { changeDrivable } from '../../api/userApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Dropdown, Empty, FOCUS, LineIcon, Loading, PageHead, Pagination } from '../../components/common/ui'
import { useRadioKeys } from '../../components/common/useRadioKeys'
import OrderCard from '../../components/driver/OrderCard'
import OrderTable from '../../components/driver/OrderTable'
import ViewSwitch from '../../components/common/ViewSwitch'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { asPage, cargoTypeLabel, dateTime, num, perKm, won } from '../../utils/format'
import { useConfirm } from '../../components/common/useConfirm'

// perkm(km당 높은 순)은 서버 정렬이 없어서 최신순으로 받은 이 페이지 안에서만 다시 정렬
const PAGE_SIZE = 6 // 한 쪽에 6건 = PC 카드 3열 × 2줄이 딱 맞게
const SORTS = [{ value: 'latest', label: '최신순' }, { value: 'fare', label: '요금 높은 순' }, { value: 'pickup', label: '상차 빠른 순' }, { value: 'perkm', label: 'km당 높은 순' }]

/*
 * 기사: 배차 대기(REQUESTED) 요청 목록 — 팀원 "운송 공고" 시안 양식 그대로 (아이콘은 우리 것)
 * 위: 공고 종류 칩(전체 · 차량 지참 · 회사 차량 제공) + 검색(제목 · 업체명) / 건수 + 정렬
 * 보기 2가지: [카드 | 목록] 전환 (?view=list · 브라우저에 마지막 선택 기억)
 *   목록 = components/driver/OrderTable (한 줄 표)
 * 공고 한 건 = 카드 한 장 (components/driver/OrderCard): 위 경로 · 운송비, 아래 작은 칸 6개, 맨 아래 [지원][상세]
 *   기사님이 콜 잡을 때 보는 순서(어디→어디 · 얼마 → 언제 · 내 차로 되나)대로 배치. 휴대폰 1열 · 태블릿 2열 · PC 3열
 * 서버에 아직 없는 값은 지금 데이터로 채움:
 *   단건 = 공고 1건당 1대 (복수 차량은 B단계), 운송 조건 = 전부 차량 지참, 도착 예상 = 상차 시각 + 거리로 계산
 * 지원하기 = 기존 바로 수락 API (확인창에서 바로 배차된다고 알려 줌)
 * 칩 · 검색은 지금 받은 쪽 안에서만 거름. km당 높은 순도 받은 쪽 안에서 정렬
 * 기사 인증 전이면 [인증 후 지원] 링크 (서버도 403으로 막음)
 * 맨 위 운행 상태 스위치 (차량 · 내 정보에서 옮겨 옴). 꺼져 있어도 목록은 보임 → [운행 켜고 지원] 한 번에
 * 줄마다 "내 차로 가능한지" 미리 표시: 서버 canCarry 와 같은 규칙
 *   (승인 APPROVED + 운행 가능 AVAILABLE + 차종 같음 + 톤수 이상, 차 목록 = GET /api/vehicles/me 와 같은 쿼리)
 *   맞는 차가 없으면 [지원 불가]. 최종 판단은 수락 API 가 함
 * 데이터: getOpenRequests({ sort, page, size: 6 }) / acceptRequest(id) 그대로
 */
export default function OpenRequestListPage() {
  const [params, setParams] = useSearchParams()
  const sort = params.get('sort') ?? 'latest'
  const view = readView(params)
  const viewParam = view === 'list' ? { view: 'list' } : {}
  const changeView = (v) => {
    try { localStorage.setItem(VIEW_KEY, v) } catch { /* 저장 못 해도 주소로 기억 */ }
    const next = new URLSearchParams(params)
    if (v === 'list') next.set('view', 'list')
    else next.delete('view')
    setParams(next, { replace: true })
  }
  const page = Number(params.get('page') ?? 1)
  const [data, setData] = useState(null) // forKey: 이 목록이 어느 정렬 · 쪽 것인지 (불러오는 동안 이전 목록을 흐리게 둠)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('') // 목록 불러오기 실패 → 안내 + 다시 불러오기
  const [error, setError] = useState('') // 지원 · 운행 켜기 실패
  const errRef = useRef(null)
  const listRef = useRef(null)
  const retryRef = useRef(null)
  const pendingFocus = useRef(false) // 쪽 이동을 눌렀으면 새 쪽이 왔을 때 목록 머리로 포커스 · 스크롤
  const [busyId, setBusyId] = useState(null)
  const [reload, setReload] = useState(0)
  const navigate = useNavigate()
  const [confirm, confirmDialog] = useConfirm()
  const apiSort = sort === 'perkm' ? 'latest' : sort
  // me: undefined = 불러오는 중, null = 실패 → 둘 다 잠그지 않고 서버 응답에 맡김
  const { me, reloadMe } = useLayoutMe()
  const locked = me != null && me.verificationStatus !== 'APPROVED'
  const [vehicles, setVehicles] = useState(null) // null = 불러오는 중 · 실패 → 차량 판단은 하지 않음
  const [vehiclesFailed, setVehiclesFailed] = useState(false) // 실패는 페이지 오류 대신 카드의 "내 차" 줄에 한 줄로
  const [drivableNow, setDrivableNow] = useState(null) // 스위치를 누른 직후 값 (레이아웃 me 가 다시 올 때까지)
  const drivable = drivableNow ?? me?.driver?.drivable
  const [toggling, setToggling] = useState(false)
  const [onlyMine, setOnlyMine] = useState(false) // 내 차로 지원 가능한 것만
  useEffect(() => {
    let alive = true
    getMyVehicles().then((res) => alive && setVehicles(Array.isArray(res.data) ? res.data : [])).catch(() => alive && setVehiclesFailed(true))
    return () => { alive = false }
  }, [])
  const usableCars = (vehicles ?? []).filter((v) => v.verificationStatus === 'APPROVED' && v.status === 'AVAILABLE')
  // 이 공고에 내가 지원할 수 있는지: ok | off(운행만 꺼짐) | vehicle(맞는 차 없음) | verify(인증 전) | unknown(내 정보 실패) | null(불러오는 중)
  // carError: 차량 목록을 못 불러옴 → 차량 판단 없이 지원은 열어 두고 서버에 맡김
  const fitOf = (r) => {
    if (me === undefined) return null
    if (me === null) return { state: 'unknown' }
    if (locked) return { state: 'verify' }
    const car = vehicles ? usableCars.find((v) => (!r.requiredVehicleType || v.vehicleType === r.requiredVehicleType) && (r.requiredTonnage == null || Number(v.tonnage) >= Number(r.requiredTonnage))) : undefined
    if (vehicles && !car) return { state: 'vehicle' }
    return { state: drivable === false ? 'off' : 'ok', car, carError: vehiclesFailed }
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
    // 탭 · 쪽을 빨리 바꾸면 늦게 온 이전 응답은 버림. 불러오는 동안 이전 목록 · 쪽 이동은 그대로 (누른 쪽 버튼이 사라지지 않게)
    let alive = true
    const fetchList = async () => {
      setLoading(true)
      try {
        const res = await getOpenRequests({ sort: apiSort, page, size: PAGE_SIZE })
        if (alive) { setData({ ...asPage(res.data), forKey: `${apiSort}|${page}` }); setListError('') }
      } catch (err) {
        if (alive) setListError(errorMessage(err))
      } finally {
        if (alive) setLoading(false)
      }
    }
    fetchList()
    return () => { alive = false }
  }, [apiSort, page, reload])

  // 쪽 이동 뒤 새 쪽이 오면: 목록 머리로 스크롤(움직임 줄이기면 바로) + 포커스. 실패하면 다시 불러오기 버튼으로
  useEffect(() => {
    if (!pendingFocus.current || loading) return
    pendingFocus.current = false
    if (listError) { retryRef.current?.focus(); return }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    listRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
    listRef.current?.focus({ preventScroll: true })
  }, [loading, listError])

  // 목록에서 바로 수락: 핵심 내용을 한 번 더 보여 주고 확인
  const onAccept = async (r, fit) => {
    const off = fit?.state === 'off'
    const ok = await confirm({
      title: off ? '운행을 켜고 지원할까요?' : '이 공고에 지원할까요?',
      desc: off ? '운행 상태가 켜지고, 바로 배차돼서 진행 중으로 넘어가요.' : '지원하면 바로 배차돼서 진행 중으로 넘어가요.',
      rows: [['운송비', won(r.estimatedFare)], ['거리', num(r.distanceKm, 'km')], ['출발', r.pickupAddress], ['도착', r.deliveryAddress], ['상차', dateTime(r.pickupAt)], ...(fit?.car ? [['내 차량', `${fit.car.plateNumber} · ${fit.car.vehicleTypeLabel} ${num(fit.car.tonnage, '톤')}`]] : [])],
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
      // 오류 안내로 스크롤 (움직임 줄이기면 바로). 맨 위가 아니라 안내 칸 자체로
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      errRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
      setReload((n) => n + 1) // 최신 목록 다시
    } finally {
      setBusyId(null)
    }
  }

  const rows = data?.content ?? []
  const sorted = sort === 'perkm'
    ? [...rows].sort((a, b) => (perKm(b.estimatedFare, b.distanceKm) ?? -1) - (perKm(a.estimatedFare, a.distanceKm) ?? -1))
    : rows
  const words = q.trim().toLowerCase()
  // 지금 공고는 전부 기사 차량으로 운송(차량 지참). 회사 차량 제공 공고는 서버에 생기면 여기서 갈림
  const shown = sorted.filter((r) => (kind !== 'company') && (!onlyMine || ['ok', 'off'].includes(fitOf(r)?.state)) && (!words || [titleOf(r), r.pickupAddress, r.deliveryAddress, r.companyName].join(' ').toLowerCase().includes(words)))
  const filtering = !!kind || !!words || onlyMine
  const fitCount = rows.filter((r) => ['ok', 'off'].includes(fitOf(r)?.state)).length
  // 다른 정렬 · 쪽을 불러오다 실패하면 이전 목록은 숨김 (새 쪽 번호 아래 이전 쪽 줄이 보이지 않게)
  const fresh = !!data && data.forKey === `${apiSort}|${page}`
  const showList = !!data && (fresh || !listError)
  const kindKeys = useRadioKeys({ values: KINDS.map((o) => o.value), value: kind, onChange: setKind })

  return (
    <>
      {confirmDialog}
      <PageHead
        icon={<LineIcon d={DRIVER_ICON.open} />}
        group="일감"
        title="운송 공고"
        desc="조건에 맞는 운송을 찾고 지원하세요."
        right={me && <div className="2xl:hidden"><DriveBar on={drivable !== false} busy={toggling} cars={vehicles ? usableCars.length : null} fit={data && vehicles && !locked ? fitCount : null} total={rows.length} onToggle={() => setDrive(drivable === false)} /></div>}
      />
      <div ref={errRef} className="mb-4 scroll-mt-20"><Alert live>{error}</Alert></div>


      {/* 위 도구줄: 공고 종류 칩 · 검색
          넓은 PC(카드 3열)에서는 카드 3칸과 같은 3칸 격자로: 칩 | 운행 상태 | 검색 → 아래 카드 줄과 세로선이 맞음
          (그보다 좁으면 운행 상태는 제목 오른쪽) */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 2xl:grid 2xl:grid-cols-3 2xl:gap-4">
        <div role="radiogroup" aria-label="공고 종류" className="flex flex-wrap gap-2" {...kindKeys.groupProps}>
          {KINDS.map((o, i) => {
            const on = o.value === kind
            return (
              <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => setKind(o.value)} {...kindKeys.itemProps(i)}
                className={`inline-flex h-10 items-center rounded-full border px-5 text-[15px] font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'border-indigo-100 bg-indigo-50 text-indigo-700' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
                {o.label}
              </button>
            )
          })}
        </div>
        {me && <div className="hidden 2xl:block"><DriveBar on={drivable !== false} busy={toggling} cars={vehicles ? usableCars.length : null} fit={data && vehicles && !locked ? fitCount : null} total={rows.length} onToggle={() => setDrive(drivable === false)} /></div>}
        <label className="relative w-full sm:w-[360px] 2xl:w-full">
          <span className="sr-only">제목 · 업체명 검색</span>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true"><path d="M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3" /></svg>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="제목 · 업체명 검색"
            className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-[15px] outline-none 2xl:h-[52px] placeholder:text-slate-500 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600" />
        </label>
      </div>

      {/* 건수 · 정렬 + 목록: 쪽을 넘기면 이 판 머리로 스크롤 · 포커스 (이름 = 건수 줄) */}
      <section ref={listRef} tabIndex={-1} aria-labelledby="open-count" className="scroll-mt-20 outline-none">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p id="open-count" className="text-[17px] font-bold text-slate-800">
          전체 <b className="tabular-nums text-indigo-700">{data ? num(data.totalElements) : '-'}건</b>
          {filtering && showList && <span className="ml-2 text-[13px] font-medium text-slate-500" aria-hidden="true">이 쪽 {rows.length}건 중 {shown.length}건</span>}
        </p>
        {/* 낭독기용: 늘 그려 두는 칸 (sr-only 는 absolute 라 줄 배치 간격에 끼지 않음) */}
        <p className="sr-only" aria-live="polite">{filtering && showList ? `이 쪽 ${rows.length}건 중 ${shown.length}건` : ''}</p>
        <span className="h-4 w-px bg-slate-300" aria-hidden="true" />
        <span id="open-sort-label" className="sr-only">정렬</span>
        <Dropdown id="open-sort" labelledBy="open-sort-label" value={sort} onChange={(v) => { setError(''); setParams({ sort: v, ...viewParam }) }} options={SORTS} buttonClassName="h-9 border-0 bg-transparent px-1 text-[16px] font-semibold shadow-none" />
        {sort === 'perkm' && rows.length > 0 && <span className="text-[13px] text-slate-500">지금 쪽 안에서 정렬 · 5km 미만은 맨 뒤</span>}
        <div className="ml-auto flex flex-wrap items-center gap-x-5 gap-y-2">
        {vehicles && !locked && (
          <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[15px] font-semibold text-slate-800">
            <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} className="h-[18px] w-[18px] rounded border-slate-300 accent-indigo-700" />
            내 차로 지원 가능한 것만
          </label>
        )}
          <ViewSwitch value={view} onChange={changeView} />
        </div>
      </div>

      <Alert live className="mb-4">
        {listError && (
          <span className="flex flex-wrap items-center justify-between gap-3">
            <span>{listError}</span>
            <Button ref={retryRef} variant="outline" busy={loading} onClick={() => setReload((n) => n + 1)}>{loading ? '불러오는 중…' : '다시 불러오기'}</Button>
          </span>
        )}
      </Alert>

      {!data && !listError && <Loading />}
      {/* 다시 불러오는 동안: 이전 목록을 그대로 두고 흐리게만 */}
      {showList && (
      <div aria-busy={loading} className={`transition-opacity motion-reduce:transition-none ${loading ? 'opacity-60' : ''}`}>
      {rows.length === 0 && <Empty title="지금은 올라온 공고가 없어요" desc="잠시 후 다시 확인해 주세요." />}
      {rows.length > 0 && shown.length === 0 && (
        <Empty title={kind === 'company' ? '회사 차량 제공 공고는 아직 없어요' : onlyMine && !words ? '이 쪽에는 내 차로 갈 수 있는 공고가 없어요' : '조건에 맞는 공고가 없어요'} desc={kind === 'company' ? '지금은 기사님 차량으로 운송하는 공고만 있어요.' : onlyMine && !words ? '다음 쪽을 보거나, 다른 차종 · 톤수 차량을 등록해 보세요.' : '검색어를 바꿔 보세요. 지금 보이는 쪽 안에서만 찾아요.'}
          action={<button type="button" onClick={() => { setKind(''); setQ(''); setOnlyMine(false) }} className={`inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 ${FOCUS}`}>전체 보기</button>} />
      )}
      {/* 보기 방식: 카드(휴대폰 1열 · 태블릿 2열 · PC 3열) / 목록(표). 고른 방식은 주소 ?view=list 로 기억 */}
      {shown.length > 0 && (view === 'list' ? (
        <OrderTable rows={shown} fitOf={fitOf} now={now} busyId={busyId} disabled={busyId != null || toggling} onAccept={onAccept} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {shown.map((r) => (
            <li key={r.shipmentId} className="flex">
              <div className="w-full [&>article]:h-full">
                <OrderCard r={r} fit={fitOf(r)} now={now} busy={busyId === r.shipmentId} disabled={busyId != null || toggling} onAccept={onAccept} />
              </div>
            </li>
          ))}
        </ul>
      ))}
      </div>
      )}
      </section>
      {showList && <Pagination page={data.page} totalPages={data.totalPages} onChange={(p) => { setError(''); pendingFocus.current = true; setParams({ sort, page: p, ...viewParam }) }} />}
    </>
  )
}

// 보기 방식: 주소(?view=list)가 먼저, 없으면 이 브라우저에서 마지막으로 고른 것, 그것도 없으면 카드
const VIEW_KEY = 'driver.open.view'
const readView = (params) => {
  const q = params.get('view')
  if (q === 'list' || q === 'card') return q
  try { return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'card' } catch { return 'card' }
}

const KINDS = [{ value: '', label: '전체' }, { value: 'own', label: '차량 지참' }, { value: 'company', label: '회사 차량 제공' }]

/** 공고 제목: 서버에 제목 칸이 없어서 화물 종류로 만듦 (예: "냉장 식품 운송 기사 모집") */
const titleOf = (r) => r.title ?? `${r.cargoType ? cargoTypeLabel(r.cargoType) : '화물'} 운송 기사 모집`

/** 운행 상태 띠: 켜짐 = 남색, 꺼짐 = 흰 카드. 꺼져도 목록은 그대로 보이고 지원할 때만 켜 달라고 함 */
function DriveBar({ on, busy, cars, fit, total, onToggle }) {
  // 머리 오른쪽에 붙는 작은 띠 (공고 카드가 한 화면에 더 들어가게)
  const sub = on
    ? [cars != null && `운행 가능 차량 ${cars}대`, fit != null && total > 0 && `이 쪽 ${fit}건 지원 가능`].filter(Boolean).join(' · ') || '끄면 새 공고에 지원할 수 없어요'
    : '둘러보기는 돼요 · 지원하려면 켜 주세요'
  return (
    <section aria-label="운행 상태" className={`flex min-w-0 items-center gap-3 rounded-lg py-2 pl-3 pr-3.5 transition-colors motion-reduce:transition-none sm:min-w-[380px] 2xl:h-[52px] 2xl:min-w-0 2xl:py-0 ${on ? 'bg-indigo-700 text-white' : 'border border-slate-200 bg-white text-slate-900'}`}>
      <span className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-full ${on ? 'bg-white/15' : 'bg-slate-100 text-slate-500'}`} aria-hidden="true">
        {on && <span className="absolute inset-0 animate-ping rounded-full bg-white/20 motion-reduce:hidden" />}
        <LineIcon d={DRIVER_ICON.ongoing} className="relative h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[16px] font-bold leading-tight">{on ? '운행 중 · 새 요청 받는 중' : '쉬는 중이에요'}</p>
        <p className={`mt-0.5 truncate text-[13px] ${on ? 'text-indigo-100' : 'text-slate-600'}`}>{sub}</p>
      </div>
      <button
        type="button"
        onClick={onToggle}
        disabled={busy}
        role="switch"
        aria-checked={on}
        aria-label="운행 상태"
        className={`relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-60 motion-reduce:transition-none ${FOCUS} ${on ? 'bg-white/25 focus-visible:ring-white focus-visible:ring-offset-indigo-700' : 'bg-slate-300'}`}
      >
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-[left] motion-reduce:transition-none ${on ? 'left-7' : 'left-1'}`} />
      </button>
    </section>
  )
}
