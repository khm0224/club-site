import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { applyRequest, getMyApplications, getOpenRequests } from '../../api/assignmentApi'
import { getMyVehicles } from '../../api/vehicleApi'
import { changeDrivable } from '../../api/userApi'
import { errorMessage } from '../../api/axios'
import { Alert, Dropdown, Empty, FOCUS, Loading } from '../../components/common/ui'
import { Icon } from '../../components/common/consoleIcons'
import { needsReverify, useLayoutMe } from '../../components/verification/useLayoutMe'
import { asPage, cargoTypeLabel, num, perKm, vehicleLabel } from '../../utils/format'
import { matchesVehicleConditions } from '../../utils/vehicleConditions'
import { useConfirm } from '../../components/common/useConfirm'
import DriveSwitch from './open-list/DriveSwitch'
import Pager from './open-list/Pager'
import { applyConfirmOf } from './open-list/applyConfirm'
import RequestPreview from './open-list/RequestPreview'
import RequestRow from './open-list/RequestRow'
import { useWide } from './open-list/useWide'
import TripButton from './trip-row/TripButton'
import { BTN_PRIMARY } from './trip-row/tripStyle'

// perkm(km당 높은 순)은 서버 정렬이 없어서 최신순으로 받은 이 페이지 안에서만 다시 정렬
const PAGE_SIZE = 10 // 한 쪽에 10건 (줄 목록)
const SORTS = [{ value: 'latest', label: '최신순' }, { value: 'fare', label: '요금 높은 순' }, { value: 'pickup', label: '상차 빠른 순' }, { value: 'perkm', label: 'km당 높은 순' }]

/*
 * 기사: 배차 대기(REQUESTED) 요청 찾기 — 시안 "Claude outputs/3차_계획서/시안/기사요청찾기_분할.html"
 * 위: 제목 "요청 찾기" + 운행 스위치 / 거르기 한 줄 [정렬] [내 차로 가능한 것만] 건수 · (PC lg 이상) 검색
 * 목록 = 줄 목록 (open-list/RequestRow). 먹색 머리 줄 + 1px 괘선 + 짝수 줄 옅은 회색
 *   PC 1280px 이상: 왼쪽 목록 · 오른쪽 미리보기 380px · 1536px 이상 480px (open-list/RequestPreview). 줄 = 버튼, 첫 줄이 기본 선택
 *     지원은 미리보기의 [지원하기] 에서만 (목록 응답 값만 씀, 상세 API 더 부르지 않음)
 *   그보다 좁으면: 미리보기 없음, 줄 = 상세(/driver/open/:id) 링크 → 지원은 상세 화면에서
 * 지원하기 = P3-3 지원 API (applyRequest, 차량 · 메시지 없이). 바로 배차되지 않고 화주가 검토 → 선정
 *   성공하면 화면은 그대로, 그 줄만 "지원함 · 검토 중" + 미리보기 [내 지원 보기] (진행 중으로 넘어가지 않음)
 *   내가 이미 지원한 줄: 목록과 함께 getMyApplications({ status: PENDING, size: 50 }) 을 받아 shipmentId 로 맞춤
 *     (묶음 공고도 목록 줄 = 남은 행 중 번호가 가장 작은 것 = 서버가 지원을 넣는 행이라 같은 번호)
 *   404(이미 마감 · 볼 수 없음): 그 줄은 흐리게 제자리에 남기고 "이미 마감된 요청이에요" + 목록 새로 받기
 *     (정렬 · 쪽을 바꾸기 전까지 남김). 그 밖의 오류는 맨 위 오류 한 줄
 * 검색 · 내 차 거르기는 지금 받은 쪽 안에서만 거름. km당 높은 순도 받은 쪽 안에서 정렬
 * 기사 인증 전이면 [인증 후 지원] 링크 (서버도 403으로 막음)
 * 맨 위 운행 스위치. 꺼져 있어도 목록은 보임 → [운행 켜고 지원하기] 한 번에
 * 줄마다 "내 차로 가능한지" 미리 판단: 서버 canCarry 와 같은 규칙
 *   (승인 APPROVED + 운행 가능 AVAILABLE + 차종 같음 + 톤수 이상, 차 목록 = GET /api/vehicles/me 와 같은 쿼리)
 *   맞는 차가 없으면 줄에 "맞는 차 없음" · 미리보기 [지원하기] 잠김. 최종 판단은 지원 API 가 함
 * 주소: ?sort= · ?page= 만 씀 (예전 ?view= 는 무시)
 * 데이터: getOpenRequests({ sort, page, size: 10 }) + getMyApplications({ status: 'PENDING', size: 50 }) / applyRequest(id)
 */
export default function OpenRequestListPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const sort = params.get('sort') ?? 'latest'
  const wide = useWide() // 1280px 이상 = 목록 + 미리보기
  // 미리보기로 고른 줄 { key: 정렬|쪽, id }. 정렬 · 쪽이 바뀌면 다시 첫 줄 (거르기로 빠져도 첫 줄)
  const [picked, setPicked] = useState({ key: '', id: null })
  const page = Number(params.get('page') ?? 1)
  const [data, setData] = useState(null) // forKey: 이 목록이 어느 정렬 · 쪽 것인지 (불러오는 동안 이전 목록을 흐리게 둠)
  const waitingStarted = useRef(false)
  const [waitingData, setWaitingData] = useState(null)
  const [waitingPage, setWaitingPage] = useState(1)
  const [waitingError, setWaitingError] = useState('')
  const [waitingLoading, setWaitingLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('') // 목록 불러오기 실패 → 안내 + 다시 불러오기
  const [error, setError] = useState('') // 지원 · 운행 켜기 실패
  const errRef = useRef(null)
  const listRef = useRef(null)
  const areaRef = useRef(null) // 목록 + 미리보기 (지원 · 마감 뒤 포커스 옮길 칸을 여기서 찾음)
  const retryRef = useRef(null)
  const pendingFocus = useRef(false) // 쪽 이동을 눌렀으면 새 쪽이 왔을 때 목록 머리로 포커스 · 스크롤
  const [busyId, setBusyId] = useState(null)
  const [reload, setReload] = useState(0)
  const [notice, setNotice] = useState('') // 지원 · 마감 결과를 화면 낭독기에 한 번
  // 내가 검토 중(PENDING)으로 지원한 공고 번호: 서버 목록(appliedFetched) + 이 화면에서 방금 지원한 것(appliedHere)
  const [appliedFetched, setAppliedFetched] = useState(() => new Set())
  const [appliedHere, setAppliedHere] = useState(() => new Set())
  // 지원했는데 404(마감)였던 줄: 어느 정렬 · 쪽(key)에서, 몇 번째 자리였는지. 정렬 · 쪽이 바뀌면 버림
  const [gone, setGone] = useState({ key: '', rows: [] })
  const focusAfter = useRef(null) // { id, kind: 'applied' | 'gone' } 버튼이 사라진 뒤 포커스를 옮길 곳
  const [confirm, confirmDialog] = useConfirm({ tone: 'console' })
  const apiSort = sort === 'perkm' ? 'latest' : sort
  // me: undefined = 불러오는 중, null = 실패 → 둘 다 잠그지 않고 서버 응답에 맡김
  const { me, reloadMe } = useLayoutMe()
  // 인증 전 · 본인인증만 풀림(이름 · 연락처 변경) 둘 다 서버가 지원을 막음 → 카드는 "인증 후 지원"
  const locked = me != null && (me.verificationStatus !== 'APPROVED' || needsReverify(me))
  const [vehicles, setVehicles] = useState(null) // null = 불러오는 중 · 실패 → 차량 판단은 하지 않음
  const [vehiclesFailed, setVehiclesFailed] = useState(false) // 실패는 페이지 오류 대신 카드의 "내 차" 줄에 한 줄로
  const [drivableNow, setDrivableNow] = useState(null) // 스위치를 누른 직후 값 (레이아웃 me 가 다시 올 때까지)
  const drivable = drivableNow ?? me?.driver?.drivable
  const [toggling, setToggling] = useState(false)
  const [onlyMine, setOnlyMine] = useState(false) // 내 차로 지원 가능한 것만
  const [provisionFilter, setProvisionFilter] = useState('')
  useEffect(() => {
    let alive = true
    getMyVehicles().then((res) => alive && setVehicles(Array.isArray(res.data) ? res.data : [])).catch(() => alive && setVehiclesFailed(true))
    return () => { alive = false }
  }, [])
  const usableCars = (vehicles ?? []).filter((v) => v.verificationStatus === 'APPROVED' && v.status === 'AVAILABLE')
  // 이 공고에 내가 지원할 수 있는지: ok | off(운행만 꺼짐) | vehicle(맞는 차 없음) | verify(인증 전, reverify = 본인인증만 풀림) | unknown(내 정보 실패) | null(불러오는 중)
  // carError: 차량 목록을 못 불러옴 → 차량 판단 없이 지원은 열어 두고 서버에 맡김
  const fitOf = (r) => {
    if (me === undefined) return null
    if (me === null) return { state: 'unknown' }
    if (locked) return { state: 'verify', reverify: needsReverify(me) }
    if (r.vehicleProvisionType === 'COMPANY_PROVIDED' || r.vehicleProvisionType === 'OPTIONAL') return { state: drivable === false ? 'off' : 'ok', companyProvided: true }
    const car = vehicles ? usableCars.find((v) => matchesVehicleConditions(v, r)) : undefined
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
        // 내 지원 목록은 실패해도 목록은 보여 줌 (표시만 빠지고, 다시 지원하면 서버가 409 로 막음)
        const [res, mine] = await Promise.all([
          getOpenRequests({ sort: apiSort, page, size: PAGE_SIZE }),
          getMyApplications({ status: 'PENDING', size: 50 }).catch(() => null),
        ])
        if (alive) {
          setData({ ...asPage(res.data), forKey: `${apiSort}|${page}` })
          setListError('')
          if (mine) setAppliedFetched(new Set(asPage(mine.data).content.map((a) => a.shipmentId)))
        }
      } catch (err) {
        if (alive) setListError(errorMessage(err))
      } finally {
        if (alive) setLoading(false)
      }
    }
    fetchList()
    return () => { alive = false }
  }, [apiSort, page, reload])

  // 일반 목록과 별도로 페이지를 나눠 모든 오래된 요청을 3건씩 확인할 수 있음.
  useEffect(() => {
    if (page !== 1) return
    let alive = true
    setWaitingLoading(true)
    getOpenRequests({ sort: 'waiting', page: waitingPage, size: 3 })
      .then((res) => {
        if (!alive) return
        const next = asPage(res.data)
        if (waitingPage > Math.max(1, next.totalPages)) { setWaitingPage(1); return }
        if (!waitingStarted.current) {
          waitingStarted.current = true
          const initialPage = 1 + Math.floor(Math.random() * Math.max(1, next.totalPages))
          if (initialPage !== waitingPage) { setWaitingPage(initialPage); return }
        }
        setWaitingData(next)
        setWaitingError('')
      })
      .catch((err) => { if (alive) setWaitingError(errorMessage(err)) })
      .finally(() => { if (alive) setWaitingLoading(false) })
    return () => { alive = false }
  }, [page, waitingPage, reload])

  // 쪽 이동 뒤 새 쪽이 오면: 목록 머리로 스크롤(움직임 줄이기면 바로) + 포커스. 실패하면 다시 불러오기 버튼으로
  useEffect(() => {
    if (!pendingFocus.current || loading) return
    pendingFocus.current = false
    if (listError) { retryRef.current?.focus(); return }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    listRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
    listRef.current?.focus({ preventScroll: true })
  }, [loading, listError])

  // 버튼이 지원 상태 · 마감 안내로 바뀐 뒤: 그 자리로 포커스 (버튼이 사라져 포커스를 잃지 않게)
  useEffect(() => {
    const f = focusAfter.current
    if (!f) return
    const el = areaRef.current?.querySelector(`[data-${f.kind}="${f.id}"]`)
    if (el) { focusAfter.current = null; el.focus() }
  })

  const listKey = `${apiSort}|${page}`
  // 목록에서 지원: 핵심 내용을 한 번 더 보여 주고 확인. 바로 배차되지 않음 (화주가 검토 → 선정)
  const onApply = async (r, fit) => {
    if (r.vehicleProvisionType === 'OPTIONAL') {
      navigate(`/driver/open/${r.shipmentId}`)
      return
    }
    const off = fit?.state === 'off'
    const provided = r.vehicleProvisionType === 'COMPANY_PROVIDED' ? r.providedVehicle : null
    const ok = await confirm(applyConfirmOf(r, {
      off,
      car: provided ? `${provided.plate} · ${vehicleLabel(provided.type)} ${num(provided.tonnage, '톤')}`
        : fit?.car ? `${fit.car.plateNumber} · ${fit.car.vehicleTypeLabel} ${num(fit.car.tonnage, '톤')}` : null,
      carLabel: provided ? '회사 제공 차량' : '맞는 내 차',
      usage: r.vehicleProvisionType === 'COMPANY_PROVIDED' ? '회사 차량 이용' : null,
    }))
    if (!ok) return
    if (off && !(await setDrive(true))) return
    setBusyId(r.shipmentId)
    setError('')
    setNotice('')
    try {
      const res = await applyRequest(r.shipmentId, provided
        ? { vehicleId: provided.vehicleId, vehicleUsageType: 'COMPANY_PROVIDED' } : {})
      const sid = res.data?.shipmentId
      setAppliedHere((s) => new Set([...s, r.shipmentId, ...(sid != null ? [sid] : [])]))
      focusAfter.current = { id: r.shipmentId, kind: 'applied' }
      setNotice('지원했어요. 화주가 검토 중이에요. 내 지원에서 볼 수 있어요.')
    } catch (err) {
      if (err?.response?.status === 404) {
        // 이미 마감: 그 줄은 제자리에 흐리게 남기고 안내 (정렬 · 쪽을 바꾸기 전까지). 목록은 새로 받음
        const index = Math.max(0, base.findIndex((x) => x.shipmentId === r.shipmentId))
        setGone((g) => ({ key: listKey, rows: [...(g.key === listKey ? g.rows : []).filter((x) => x.row.shipmentId !== r.shipmentId), { row: r, index }] }))
        focusAfter.current = { id: r.shipmentId, kind: 'gone' }
        setNotice('이미 마감된 요청이에요. 목록을 새로 불러왔어요.')
      } else {
        setError(errorMessage(err)) // 이미 지원함(409) · 지원 조건 · 지원 횟수 제한(400) 등
        // 오류 안내로 스크롤 (움직임 줄이기면 바로). 맨 위가 아니라 안내 칸 자체로
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        errRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
      }
      setReload((n) => n + 1) // 최신 목록 다시
    } finally {
      setBusyId(null)
    }
  }

  const base = data?.content ?? []
  // 마감된 줄을 원래 자리에 다시 끼움 (새 목록에서 빠졌어도 이 정렬 · 쪽에 있는 동안은 보이게)
  const goneRows = gone.key === listKey ? gone.rows : []
  const goneIds = new Set(goneRows.map((g) => g.row.shipmentId))
  const rows = goneRows.reduce((acc, g) => (acc.some((x) => x.shipmentId === g.row.shipmentId) ? acc : [...acc.slice(0, g.index), g.row, ...acc.slice(g.index)]), base)
  // 줄 상태: gone(마감) > applied(내가 검토 중으로 지원함) > null
  const rowState = (r) => (goneIds.has(r.shipmentId) ? 'gone' : appliedFetched.has(r.shipmentId) || appliedHere.has(r.shipmentId) ? 'applied' : null)
  const sorted = sort === 'perkm'
    ? [...rows].sort((a, b) => (perKm(b.estimatedFare, b.distanceKm) ?? -1) - (perKm(a.estimatedFare, a.distanceKm) ?? -1))
    : rows
  const words = q.trim().toLowerCase()
  const matchesFilters = (r) => (!provisionFilter || r.vehicleProvisionType === provisionFilter) && (!onlyMine || ['ok', 'off'].includes(fitOf(r)?.state)) && (!words || [titleOf(r), r.pickupAddress, r.deliveryAddress, r.companyName].join(' ').toLowerCase().includes(words))
  const shown = sorted.filter(matchesFilters)
  const waitingShown = page === 1 && !waitingError ? (waitingData?.content ?? []).filter(matchesFilters) : []
  const selectable = [...waitingShown, ...shown]
  const filtering = !!words || onlyMine || !!provisionFilter
  // 다른 정렬 · 쪽을 불러오다 실패하면 이전 목록은 숨김 (새 쪽 번호 아래 이전 쪽 줄이 보이지 않게)
  const fresh = !!data && data.forKey === listKey
  const showList = !!data && (fresh || !listError)
  const pickKey = `${sort}|${page}`
  const selected = (picked.key === pickKey && selectable.find((r) => r.shipmentId === picked.id)) || shown[0] || waitingShown[0] || null
  // 거르기 줄 아래 14px 안내: 쓸 글이 있을 때만 그림 (빈 줄 자리 없음)
  const info = [
    sort === 'perkm' && rows.length > 0 && '지금 쪽 안에서 정렬 · 5km 미만은 맨 뒤',
    filtering && showList && `이 쪽 ${rows.length}건 중 ${shown.length}건`,
  ].filter(Boolean).join(' · ')
  const total = data ? `${num(data.totalElements)}건` : '-'
  const goPage = (p) => { setError(''); setNotice(''); pendingFocus.current = true; setParams({ sort, page: p }) }

  return (
    <div className="break-keep">
      {confirmDialog}
      {/* 제목 + 운행 스위치 */}
      <div className="flex min-h-14 items-center justify-between gap-3">
        <h1 className="text-[22px] font-black leading-7 text-neutral-900 lg:text-[24px] lg:leading-8">요청 찾기</h1>
        {me && <DriveSwitch on={drivable !== false} busy={toggling} onToggle={() => setDrive(drivable === false)} />}
      </div>
      <div ref={errRef} className="scroll-mt-20"><Alert live tone="console" className="mt-2">{error}</Alert></div>

      {/* 거르기 줄: 차량 제공 · 정렬 · 내 차로 가능한 것만 · 건수(휴대폰) · 검색(PC lg 이상)
          휴대폰은 화면 끝까지 흰 띠 + 아래 2px 먹색 선 (바로 아래 목록과 이어짐). 폭이 모자라면 다음 줄로 (칸마다 줄바꿈 없음)
          — 전에는 한 줄 고정이라 360 · 393 에서 [차량 조건에 맞는 것만] · 건수가 화면 밖으로 잘렸음 */}
      <div className="-mx-4 flex flex-wrap items-center gap-x-3 gap-y-2 whitespace-nowrap border-b-2 border-neutral-900 bg-white px-4 py-2 sm:mx-0 sm:mt-4 sm:gap-2 sm:bg-transparent sm:px-0 sm:pb-3 sm:pt-0">
        <label className="text-[16px] font-bold">차량 제공 <select aria-label="차량 제공 여부" value={provisionFilter} onChange={e => setProvisionFilter(e.target.value)} className="h-12 border border-neutral-900 bg-white px-2"><option value="">전체</option><option value="COMPANY_PROVIDED">회사 차량 제공</option><option value="DRIVER_PROVIDED">기사 차량 이용</option></select></label>
        <span id="open-sort-label" className="sr-only">정렬</span>
        <Dropdown tone="console" id="open-sort" labelledBy="open-sort-label" value={sort} onChange={(v) => { setError(''); setNotice(''); setParams({ sort: v }) }} options={SORTS}
          buttonClassName="h-12 gap-1 rounded-none text-[16px] font-bold text-neutral-900 sm:border sm:border-neutral-900 sm:bg-white sm:px-4" />
        {vehicles && !locked && (
          <label className="inline-flex h-12 cursor-pointer select-none items-center gap-2 rounded-none text-[16px] font-bold text-neutral-900 sm:border sm:border-neutral-900 sm:bg-white sm:px-4">
            <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} className="h-5 w-5 shrink-0 rounded-none border-neutral-900 accent-neutral-900" />
            차량 조건에 맞는 것만
          </label>
        )}
        <p className="ml-auto text-[16px] font-black tabular-nums text-neutral-900 sm:hidden">{total}</p>
        <label className="relative ml-auto hidden w-[280px] lg:block">
          <span className="sr-only">지역 · 업체명 검색</span>
          <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-900" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="지역 · 업체명 검색"
            className={`h-12 w-full rounded-none border border-neutral-900 bg-white pl-11 pr-3 text-[16px] font-bold text-neutral-900 placeholder:font-bold placeholder:text-neutral-600 ${FOCUS}`} />
        </label>
      </div>
      {info && <p className="mt-2 text-[14px] font-bold leading-5 text-neutral-600">{info}</p>}
      {/* 낭독기용: 늘 그려 두는 칸 (sr-only 는 absolute 라 줄 배치 간격에 끼지 않음) */}
      <p className="sr-only" aria-live="polite">{filtering && showList ? `이 쪽 ${rows.length}건 중 ${shown.length}건` : ''}</p>
      <p className="sr-only" role="status">{notice}</p>

      <Alert live tone="console" className="mt-4">
        {listError && (
          <span className="flex flex-wrap items-center justify-between gap-3">
            <span>{listError}</span>
            <TripButton ref={retryRef} busy={loading} onClick={() => setReload((n) => n + 1)}>{loading ? '불러오는 중…' : '다시 불러오기'}</TripButton>
          </span>
        )}
      </Alert>

      {/* 목록 판 (+ PC 1280px 이상 오른쪽 미리보기). 쪽을 넘기면 목록 판 머리로 스크롤 · 포커스 */}
      <div ref={areaRef} className="mt-4 xl:grid xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_480px] xl:items-start xl:gap-6">
        <div className="min-w-0">
          {page === 1 && (waitingError || waitingData?.totalElements > 0) && (
            <section aria-label="기사를 기다리는 요청" aria-busy={waitingLoading} className="mb-4 border border-amber-700 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-700 bg-amber-50 px-4 py-3">
                <h2 className="text-[16px] font-black text-amber-900">기사를 기다리는 요청</h2>
                <div className="flex items-center gap-3 text-[14px] font-bold">
                  <button type="button" aria-label="이전 기다리는 요청" disabled={waitingLoading || !waitingData?.totalPages || waitingError !== ''} onClick={() => setWaitingPage(waitingPage <= 1 ? waitingData.totalPages : waitingPage - 1)} className={`border border-amber-700 px-3 py-1 disabled:opacity-40 ${FOCUS}`}>&lt;</button>
                  <span>{waitingData?.page ?? 1} / {Math.max(1, waitingData?.totalPages ?? 1)}</span>
                  <button type="button" aria-label="다음 기다리는 요청" disabled={waitingLoading || !waitingData?.totalPages || waitingError !== ''} onClick={() => setWaitingPage(waitingPage >= waitingData.totalPages ? 1 : waitingPage + 1)} className={`border border-amber-700 px-3 py-1 disabled:opacity-40 ${FOCUS}`}>&gt;</button>
                </div>
              </div>
              {waitingError ? <p role="alert" className="p-4">{waitingError} <button type="button" onClick={() => setReload(n => n + 1)} className={`underline ${FOCUS}`}>다시 불러오기</button></p> : (
                <>
                  {waitingShown.length === 0 && <p className="p-4 text-[16px]">이 묶음에는 조건에 맞는 요청이 없어요. 다음 요청을 확인해 주세요.</p>}
                  <ul className={`divide-y divide-neutral-300 ${waitingLoading ? 'opacity-60' : ''}`}>
                    {waitingShown.map(r => <li key={r.shipmentId}>
                      <RequestRow r={r} fit={fitOf(r)} state={rowState(r)} now={now} wide={wide} compact
                        selected={wide && selected?.shipmentId === r.shipmentId} onSelect={id => setPicked({ key: pickKey, id })} />
                    </li>)}
                  </ul>
                </>
              )}
            </section>
          )}
        <section ref={listRef} tabIndex={-1} aria-label="요청 목록" className="-mx-4 scroll-mt-20 overflow-hidden rounded-none border-y border-neutral-900 bg-white outline-none sm:mx-0 sm:border">
          <div className="hidden items-center justify-between gap-4 bg-neutral-800 px-4 py-3 text-[16px] font-bold leading-6 text-white sm:flex">
            <span>상하차 정보 / 태그 <span className="tabular-nums">· 전체 {total}</span></span>
            <span>운송비 / km당</span>
          </div>
          {!data && !listError && <Loading tone="console" />}
          {/* 다시 불러오는 동안: 이전 목록을 그대로 두고 흐리게만 */}
          {showList && (
            <div aria-busy={loading} className={loading ? 'opacity-60' : undefined}>
              {rows.length === 0 && <Empty tone="console" bare title="지금은 올라온 요청이 없어요" desc="잠시 후 다시 확인해 주세요." />}
              {rows.length > 0 && shown.length === 0 && (
                <Empty tone="console" bare title={onlyMine && !words ? '이 쪽에는 차량 조건에 맞는 요청이 없어요' : '조건에 맞는 요청이 없어요'} desc={onlyMine && !words ? '다음 쪽을 보거나 회사 차량 제공 요청을 확인해 보세요.' : '검색어를 바꿔 보세요. 지금 보이는 쪽 안에서만 찾아요.'}
                  action={<button type="button" onClick={() => { setQ(''); setOnlyMine(false) }} className={BTN_PRIMARY}>전체 보기</button>} />
              )}
              {shown.length > 0 && (
                <ul className="divide-y divide-neutral-300">
                  {shown.map((r, i) => (
                    <li key={r.shipmentId}>
                      <RequestRow r={r} fit={fitOf(r)} state={rowState(r)} now={now} wide={wide} striped={i % 2 === 1}
                        selected={wide && selected?.shipmentId === r.shipmentId} onSelect={(id) => setPicked({ key: pickKey, id })} />
                    </li>
                  ))}
                </ul>
              )}
              <Pager page={data.page} totalPages={data.totalPages} onChange={goPage} />
            </div>
          )}
        </section>
        </div>
        {wide && selected && (
          <RequestPreview r={selected} fit={fitOf(selected)} state={rowState(selected)} now={now}
            busy={busyId === selected.shipmentId} disabled={busyId != null || toggling} onApply={onApply} />
        )}
      </div>
    </div>
  )
}

/** 검색용 제목: 서버에 제목 칸이 없으면 화물 종류로 만듦 (예: "식품 · 농산물 운송 기사 모집") */
const titleOf = (r) => r.title ?? `${r.cargoType ? cargoTypeLabel(r.cargoType) : '화물'} 운송 기사 모집`
