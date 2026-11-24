import { useRef, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { Alert, Empty, Pagination, VehicleIcon } from '../../components/common/ui'
import { approveCompanyVehicle } from '../../api/companyVehicleApi'
import { errorMessage } from '../../api/axios'
import { vehicleLabel } from '../../utils/format'
import { CARD, EASE_COLOR, ENTER, enterDelay, officeBtn } from '../../components/company/office'
import { Key, Notice, OfficeHead, OfficeIcon, TruckPlate } from '../../components/company/OfficeParts'
import { PeriodSegment } from '../../components/company/OfficeFilters'
import OfficeToast from '../../components/company/OfficeToast'
import { SELECT } from '../../components/company/request-form/formStyles'
import { VEHICLE_PATH, VEHICLE_STATE, approvalLabel, approved, plateKey } from '../../components/company/companyVehicle'

/*
 * 화주: 회사 차량 목록 (/company/vehicles) — 사무용 겉모양
 * 머리 "등록 차량 n대" + [＋ 차량 등록] · 담당 기사 계산 방법 안내 (14px)
 * 거르기: 차번(띄어쓰기 무시) · 담당 기사 검색 + 차량 상태 (판 폭 780 이상은 붙은 단추, 좁으면 select — 같은 값)
 * 줄: 줄 전체가 상세로 가는 링크 (차번 글자가 실제 링크, after 로 줄 전체). [수정] · [차량 승인 (임시)] 은 그 위에 따로 눌림
 *   칸은 판 폭(container)으로: 1080 이상 7칸, 720~1080 승인은 차번 아래 · 차종과 적재량은 한 칸, 720 미만은 세로로
 * [수정]: 배차 진행 중(busy)이면 잠김. [차량 승인 (임시)]: 플랫폼 심사가 생길 때까지 회사 관리자가 직접 승인 → 끝나면 오른쪽 아래 알림
 * 10대씩 쪽 나눔 (공통 Pagination, 한 쪽뿐이면 숨음)
 * 읽기 쉽게: 차번은 영업용 노란 번호판(TruckPlate), 차종은 아이콘 + 이름 · 적재량은 굵게 "11톤",
 *   차량 상태는 색 칩(점 + 글자: 운행 가능 초록 · 예약/배차 예정 파랑 · 운송 중 청록 · 정비 중 주황 · 운행 중지 회색),
 *   승인은 아이콘 + 글자(승인 완료 초록 · 미승인 주황), 담당 기사는 이니셜 원 + 이름. 줄 높이를 넉넉히
 */
const STATE_TONE = {
  AVAILABLE: { chip: 'bg-emerald-50 text-emerald-800', dot: 'bg-emerald-600' },
  RESERVED: { chip: 'bg-blue-50 text-blue-700', dot: 'bg-blue-600' },
  BOOKED: { chip: 'bg-indigo-50 text-indigo-700', dot: 'bg-indigo-600' },
  IN_USE: { chip: 'bg-cyan-50 text-cyan-800', dot: 'bg-cyan-600' },
  MAINTENANCE: { chip: 'bg-amber-50 text-amber-800', dot: 'bg-amber-600' },
  INACTIVE: { chip: 'bg-gray-100 text-gray-700', dot: 'bg-gray-400' },
}
function StateChip({ status }) {
  const t = STATE_TONE[status] ?? STATE_TONE.INACTIVE
  return (
    <span className={`inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[14px] font-semibold ${t.chip}`}>
      <span className={`h-2 w-2 rounded-full ${t.dot}`} aria-hidden="true" />{VEHICLE_STATE[status] ?? status}
    </span>
  )
}
const PER_PAGE = 10
const STATUS_OPTIONS = [{ value: '', label: '전체' }, ...Object.entries(VEHICLE_STATE).map(([value, label]) => ({ value, label }))]
const COLS = 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 @min-[720px]:items-center @min-[720px]:gap-x-4 @min-[720px]:gap-y-0 @min-[720px]:grid-cols-[minmax(132px,1fr)_minmax(120px,1fr)_112px_minmax(96px,1fr)_minmax(232px,auto)] @min-[1080px]:grid-cols-[minmax(140px,1fr)_minmax(96px,1fr)_88px_112px_88px_minmax(96px,1fr)_minmax(232px,auto)]'
// 넓을 때 칸 머리가 있어 낭독기에만, 좁을 때는 보이는 칸 이름
const Lbl = ({ children }) => <span className="mr-1.5 font-normal text-gray-600 @min-[720px]:sr-only">{children}</span>
const ROW_LINK = 'inline-flex min-h-10 items-center rounded-md after:absolute after:inset-0 after:content-[""] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-indigo-600'
const LOCKED = 'disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-600 disabled:shadow-none disabled:hover:bg-gray-100'
const SEARCH = `h-11 w-full rounded-lg border border-gray-300 bg-white pl-11 pr-3.5 text-[15px] text-gray-900 shadow-[0_1px_2px_rgba(16,24,40,0.05)] outline-none transition-[border-color,box-shadow] duration-(--co-d1) ease-(--co-eio) placeholder:text-gray-500 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600 motion-reduce:transition-none`

export default function CompanyVehiclesPage() {
  const { vehicles, reflectVehicle } = useOutletContext()
  const navigate = useNavigate()
  const headingRef = useRef(null)
  const [approving, setApproving] = useState(null)
  const [error, setError] = useState('')
  const [toast, setToast] = useState(null)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)

  const approve = async vehicle => {
    if (approving !== null) return
    setApproving(vehicle.id)
    setError('')
    try {
      reflectVehicle((await approveCompanyVehicle(vehicle.id)).data)
      setToast({ id: Date.now(), text: `${vehicle.plate} 차량을 승인했어요.` })
    } catch (e) { setError(errorMessage(e)) } finally { setApproving(null) }
  }
  const closeToast = hadFocus => {
    setToast(null)
    if (hadFocus) headingRef.current?.focus()
  }
  // 담당 기사가 없으면(null) 기사 이름 검색에서 빼기만 (HEAD 는 여기서 멈췄음)
  const filtered = vehicles.filter(v => (!status || v.status === status) && (plateKey(v.plate).includes(plateKey(query)) || (v.driver ?? '').includes(query.trim())))
  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const current = Math.min(page, pages)
  const start = (current - 1) * PER_PAGE
  const shown = filtered.slice(start, start + PER_PAGE)
  const filtering = query.trim() !== '' || status !== ''
  const pickStatus = v => { setStatus(v); setPage(1) }
  const clear = () => { setQuery(''); setStatus(''); setPage(1) }
  const edit = vehicle => navigate(vehicle ? `${VEHICLE_PATH}/${vehicle.id}/edit` : `${VEHICLE_PATH}/new`)

  return (
    <>
      <OfficeHead headingRef={headingRef} title="등록 차량" count={`${vehicles.length}대`} className={ENTER} style={enterDelay(0)}
        desc="회사 차량을 등록하고 상태와 담당 기사를 관리해요."
        note="담당 기사는 확정된 배차·운송 기록을 기준으로 표시돼요. 완료·취소 후에는 없음으로 표시돼요."
        right={<button type="button" onClick={() => edit(null)} className={officeBtn('primary', 'lg')}><OfficeIcon name="plus" size={18} />차량 등록</button>} />

      <div className={`mt-4 ${ENTER}`} style={enterDelay(1)}>
        <Notice detail="승인 후에도 차량 상태·중량·일정 조건을 충족해야 배차에 사용할 수 있어요.">
          임시로 회사 관리자가 <Key>차량 승인 (임시)</Key> 버튼으로 자기 회사 차량을 승인할 수 있어요.
        </Notice>
      </div>

      {/* 검색 · 차량 상태 */}
      <div className={`@container mt-4 ${ENTER}`} style={enterDelay(2)}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <label className="relative min-w-0 flex-[1_1_280px] @min-[780px]:max-w-[360px]">
            <span className="sr-only">차번 또는 담당 기사 검색</span>
            <OfficeIcon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-600" />
            <input type="search" value={query} placeholder="차번 · 담당 기사" className={SEARCH}
              onChange={e => { setQuery(e.target.value); setPage(1) }} />
          </label>
          <div className="hidden @min-[780px]:block">
            <PeriodSegment label="차량 상태" value={status} onChange={pickStatus} options={STATUS_OPTIONS} />
          </div>
          <label className="w-full @min-[780px]:hidden">
            <span className="sr-only">차량 상태</span>
            <select value={status} onChange={e => pickStatus(e.target.value)} className={`${SELECT} w-full text-[15px]`}>
              {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.value ? o.label : '전체 상태'}</option>)}
            </select>
          </label>
        </div>
        <p className="sr-only" aria-live="polite">{filtering ? `검색 결과 ${filtered.length}대` : ''}</p>
      </div>

      <div aria-live="polite"><Alert className="mt-4">{error}</Alert></div>

      <section aria-labelledby="veh-list-h" className={`mt-4 overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(3)}>
        <h2 id="veh-list-h" className="sr-only">회사 차량 목록</h2>
        {!filtered.length ? (
          vehicles.length
            ? <Empty bare title="검색 조건에 맞는 차량이 없어요" desc="검색어나 차량 상태를 바꿔 보세요." action={<button type="button" onClick={clear} className={officeBtn('outline')}>검색 조건 지우기</button>} />
            : <Empty bare title="등록된 차량이 없어요" desc="차량 등록 버튼으로 추가해 주세요." action={<button type="button" onClick={() => edit(null)} className={officeBtn('primary', 'lg')}><OfficeIcon name="plus" size={18} />차량 등록</button>} />
        ) : (
          <div className="@container">
            <div aria-hidden="true" className={`hidden h-10 border-b border-gray-200 bg-gray-50 px-5 text-[14px] font-semibold text-gray-600 @min-[720px]:grid ${COLS}`}>
              <span>차번</span>
              <span className="@min-[1080px]:hidden">차종 · 최대 적재량</span>
              <span className="hidden @min-[1080px]:block">차종</span>
              <span className="hidden @min-[1080px]:block">최대 적재량</span>
              <span>차량 상태</span>
              <span className="hidden @min-[1080px]:block">승인</span>
              <span>담당 기사</span>
              <span className="text-right">관리</span>
            </div>
            <ul>
              {shown.map(v => (
                <li key={v.id} className={`relative border-b border-gray-200 px-5 py-4 last:border-b-0 hover:bg-indigo-50/40 ${EASE_COLOR} ${COLS}`}>
                  {/* DOM 순서 = 넓은 칸 순서. 720 미만만 order 로 [차번 | 상태] 다음 줄에 차종 · 담당 기사 · 버튼 */}
                  {/* 차번: 실제 링크 + after 로 줄 전체 */}
                  <div className="order-1 min-w-0 @min-[720px]:order-none">
                    <Link to={`${VEHICLE_PATH}/${v.id}`} aria-label={`${v.plate} 상세 정보 보기`} className={ROW_LINK}><TruckPlate number={v.plate} /></Link>
                    <p className="text-[14px] font-semibold leading-5 @min-[1080px]:hidden"><span className="sr-only">승인 </span><Approval v={v} /></p>
                  </div>
                  <p className="order-3 col-span-2 text-[15px] leading-6 text-gray-800 @min-[720px]:order-none @min-[720px]:col-span-1 @min-[1080px]:hidden">
                    <Lbl>차종</Lbl><TypeName type={v.type} /> · <b className="font-bold tabular-nums text-gray-900">{v.tonnage}톤</b>
                  </p>
                  <p className="hidden text-[15px] leading-6 text-gray-800 @min-[1080px]:block"><span className="sr-only">차종 </span><TypeName type={v.type} /></p>
                  <p className="hidden text-[16px] font-bold leading-6 tabular-nums text-gray-900 @min-[1080px]:block"><span className="sr-only">최대 적재량 </span>{v.tonnage}톤</p>
                  <p className="order-2 justify-self-end @min-[720px]:order-none @min-[720px]:justify-self-start">
                    <span className="sr-only">차량 상태 </span><StateChip status={v.status} />
                  </p>
                  <p className="hidden text-[14px] font-semibold leading-5 @min-[1080px]:block"><span className="sr-only">승인 </span><Approval v={v} /></p>
                  <p className="order-4 col-span-2 text-[15px] leading-6 text-gray-800 @min-[720px]:order-none @min-[720px]:col-span-1">
                    <Lbl>담당 기사</Lbl>{v.driver ? (
                      <span className="inline-flex items-center gap-2 align-middle"><span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-full bg-indigo-100 text-[14px] font-bold text-indigo-800">{v.driver.slice(0, 1)}</span><span className="font-semibold text-gray-900">{v.driver}</span></span>
                    ) : <span className="text-gray-600">없음</span>}
                  </p>
                  {/* 줄 링크 위로 올라와 따로 눌림 (relative z-1) */}
                  <div className="relative z-[1] order-5 col-span-2 flex flex-wrap gap-2 @min-[720px]:order-none @min-[720px]:col-span-1 @min-[720px]:justify-end">
                    <button type="button" className={`${officeBtn('outline')} ${LOCKED}`} disabled={v.busy || approving !== null} aria-label={`${v.plate} 정보 수정`} onClick={() => edit(v)}>{v.busy ? '배차 진행 중' : '수정'}</button>
                    {!approved(v) && (
                      <button type="button" className={`${officeBtn('primary')} ${LOCKED}`} disabled={approving !== null && approving !== v.id} aria-busy={approving === v.id || undefined}
                        aria-label={`${v.plate} 차량 승인 (임시)`} onClick={approving === v.id ? undefined : () => approve(v)}>
                        {approving === v.id ? '승인 중…' : '차량 승인 (임시)'}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 쪽: 왼쪽 "23대 중 1~10", 가운데 쪽 번호 (요청 목록과 같은 자리) */}
        {filtered.length > 0 && (
          <div className="grid grid-cols-1 items-center justify-items-center gap-2 border-t border-gray-200 px-5 py-3 sm:grid-cols-[1fr_auto_1fr] sm:justify-items-stretch sm:gap-3">
            <p className="text-[14px] leading-5 tabular-nums text-gray-600">총 {filtered.length}대 중 {start + 1}~{start + shown.length}</p>
            <div className="[&>nav]:mt-0">
              <Pagination page={current} totalPages={pages} onChange={setPage} />
            </div>
            <span aria-hidden="true" className="hidden sm:block" />
          </div>
        )}
      </section>
      <OfficeToast toast={toast} onClose={closeToast} />
    </>
  )
}

// 승인 상태: 승인 완료 = 초록 체크, 미승인 = 주황 느낌표 (화주가 할 일). 글자도 같이
function Approval({ v }) {
  return approved(v)
    ? <span className="inline-flex items-center gap-1 text-emerald-700"><OfficeIcon name="check" size={16} />{approvalLabel(v)}</span>
    : <span className="inline-flex items-center gap-1 text-amber-800"><OfficeIcon name="warn" size={16} />{approvalLabel(v)}</span>
}

// 차종: 작은 차 아이콘 + 이름
function TypeName({ type }) {
  return <span className="inline-flex items-center gap-1.5 align-middle"><span className="text-gray-500" aria-hidden="true"><VehicleIcon type={type} className="h-5 w-5" /></span><span className="font-semibold text-gray-900">{vehicleLabel(type)}</span></span>
}
