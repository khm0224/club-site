import { useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { Alert, Button, Input, LineIcon, PageHead } from '../../components/common/ui'
import { approveCompanyVehicle } from '../../api/companyVehicleApi'
import { errorMessage } from '../../api/axios'
import { vehicleLabel } from '../../utils/format'

const VEHICLE_ICON = 'M3 6h12v11H3zM15 10h4l3 4v3h-7M7 17a2 2 0 110 4 2 2 0 010-4M18 17a2 2 0 110 4 2 2 0 010-4'
const STATES = { AVAILABLE: ['운행 가능', 'bg-emerald-100 text-emerald-800'], RESERVED: ['운송 예약됨', 'bg-indigo-100 text-indigo-800'], BOOKED: ['배차 예정', 'bg-indigo-100 text-indigo-800'], IN_USE: ['운송 중', 'bg-blue-100 text-blue-800'], MAINTENANCE: ['정비 중', 'bg-amber-100 text-amber-800'], INACTIVE: ['운행 중지', 'bg-slate-100 text-slate-600'] }
const SELECT = 'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:outline-indigo-600'
const plateKey = value => value.replace(/\s/g, '')

export default function CompanyVehiclesPage() {
  const { vehicles, reflectVehicle } = useOutletContext()
  const [approving, setApproving] = useState(null)
  const [error, setError] = useState('')
  const approve = async vehicle => {
    if (approving !== null) return
    setApproving(vehicle.id)
    setError('')
    try { reflectVehicle((await approveCompanyVehicle(vehicle.id)).data) }
    catch (e) { setError(errorMessage(e)) }
    finally { setApproving(null) }
  }
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const filtered = vehicles.filter(v => (!status || v.status === status) && (plateKey(v.plate).includes(plateKey(query)) || v.driver.includes(query.trim())))
  const pages = Math.max(1, Math.ceil(filtered.length / 10))
  const current = Math.min(page, pages)
  const open = vehicle => navigate(vehicle ? `/company/vehicles/${vehicle.id}/edit` : '/company/vehicles/new')
  return (
    <>
      <PageHead icon={<LineIcon d={VEHICLE_ICON} />} group="회사" title="회사 차량 등록"
        desc="회사 차량을 등록하고 상태와 담당 기사를 관리해요."
        right={<Button onClick={() => open(null)}>＋ 차량 등록</Button>} />
      <p className="mb-4 text-sm text-slate-600">임시로 회사 관리자가 아래 ‘차량 승인’ 버튼으로 자기 회사 차량을 승인할 수 있어요. 승인 후에도 차량 상태·중량·일정 조건을 충족해야 배차에 사용할 수 있어요.</p>
      <div aria-live="polite"><Alert>{error}</Alert></div>
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-bold">등록 차량 <span className="text-indigo-700">{vehicles.length}대</span></h2>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Input aria-label="차번 또는 담당 기사 검색" placeholder="차번 또는 담당 기사 검색" value={query} onChange={e => { setQuery(e.target.value); setPage(1) }} />
            <select aria-label="차량 상태 필터" className={`${SELECT} sm:min-w-36`} value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}><option value="">전체 상태</option>{Object.entries(STATES).map(([key, state]) => <option key={key} value={key}>{state[0]}</option>)}</select>
          </div>
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">회사 차량 목록</caption>
            <thead className="bg-slate-50"><tr>{['차번', '차종', '최대 적재량', '차량 상태', '담당 기사', '관리'].map(label => <th key={label} scope="col" className="px-5 py-4">{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.slice((current - 1) * 10, current * 10).map(v => <tr key={v.id}>
                <td className="px-5 py-5 font-bold"><Link to={`/company/vehicles/${v.id}`} aria-label={`${v.plate} 상세 정보 보기`} className="rounded underline-offset-4 hover:text-indigo-700 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-600">{v.plate}</Link><span className={`mt-1 block text-xs font-normal ${v.verificationStatus === 'APPROVED' ? 'text-emerald-700' : 'text-amber-700'}`}>{v.verificationStatus === 'APPROVED' ? '승인 완료' : '미승인'}</span></td><td className="px-5 py-5">{vehicleLabel(v.type)}</td><td className="px-5 py-5 tabular-nums">{v.tonnage} t</td>
                <td className="px-5 py-5"><span className={`inline-block rounded-lg px-3 py-1 font-semibold ${STATES[v.status][1]}`}>{STATES[v.status][0]}</span></td>
                <td className="px-5 py-5">{v.driver ? <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full bg-indigo-50 font-bold text-indigo-800">{v.driver.slice(0, 1)}</span>{v.driver}</span> : <span className="text-slate-500">없음</span>}</td>
                <td className="px-5 py-5"><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={v.busy || approving !== null} aria-label={`${v.plate} 정보 수정`} onClick={() => open(v)}>{v.busy ? '배차 진행 중' : '수정'}</Button>{v.verificationStatus !== 'APPROVED' && <Button disabled={approving !== null} busy={approving === v.id} aria-label={`${v.plate} 차량 승인`} onClick={() => approve(v)}>차량 승인</Button>}</div></td>
              </tr>)}
              {!filtered.length && <tr><td colSpan={6} className="px-5 py-16 text-center text-slate-500">{vehicles.length ? '검색 조건에 맞는 차량이 없어요.' : '등록된 차량이 없어요. 차량 등록 버튼으로 추가해 주세요.'}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div><p className="font-semibold">총 {filtered.length}대</p><p className="mt-1 text-sm text-slate-500">담당 기사는 확정된 배차·운송 기록을 기준으로 표시돼요. 완료·취소 후에는 없음으로 표시돼요.</p></div>
          <nav aria-label="차량 목록 페이지" className="flex items-center gap-2"><Button variant="outline" aria-label="이전 페이지" disabled={current === 1} onClick={() => setPage(current - 1)}>‹</Button><span aria-current="page" className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white">{current}</span><Button variant="outline" aria-label="다음 페이지" disabled={current >= pages} onClick={() => setPage(current + 1)}>›</Button></nav>
        </div>
      </section>
    </>
  )
}
