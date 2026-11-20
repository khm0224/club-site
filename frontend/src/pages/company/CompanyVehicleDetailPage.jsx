import { Link, useOutletContext, useParams } from 'react-router-dom'
import { Alert, LineIcon, PageHead } from '../../components/common/ui'
import { vehicleLabel } from '../../utils/format'
import { API_SERVER } from '../../api/axios'

const STATES = { AVAILABLE: '운행 가능', RESERVED: '운송 예약됨', BOOKED: '배차 예정', IN_USE: '운송 중', MAINTENANCE: '정비 중', INACTIVE: '운행 중지' }

export default function CompanyVehicleDetailPage() {
  const { vehicles } = useOutletContext()
  const { id } = useParams()
  const vehicle = vehicles.find(v => String(v.id) === id)
  return <>
    <Link to="/company/vehicles" className="mb-5 inline-block rounded text-sm font-semibold text-slate-600 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-600">‹ 회사 차량 목록</Link>
    <PageHead group="회사" title="차량 상세 정보" desc="등록된 차량 정보와 현재 사용 상태를 확인해요."
      icon={<LineIcon d="M3 6h12v11H3zM15 10h4l3 4v3h-7M7 17a2 2 0 110 4 2 2 0 010-4M18 17a2 2 0 110 4 2 2 0 010-4" />} />
    {!vehicle ? <Alert>차량 정보를 찾을 수 없어요. 회사 차량 목록에서 다시 선택해 주세요.</Alert> : <section className="max-w-5xl rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
      <h2 className="text-lg font-bold">차량 기본 정보</h2>
      {vehicle.imageUrl && <img src={`${API_SERVER}${vehicle.imageUrl}`} alt={`${vehicle.plate} 차량 사진`} className="mt-5 max-h-80 w-full max-w-lg rounded-lg border border-slate-200 object-contain" />}
      <dl className="mt-6 grid gap-6 sm:grid-cols-2">
        {[
          ['차번', vehicle.plate], ['차종', vehicleLabel(vehicle.type)],
          ['최대 적재량', `${vehicle.tonnage} t`], ['차량 상태', STATES[vehicle.status] ?? vehicle.status],
          ['승인 상태', vehicle.verificationStatus === 'APPROVED' ? '승인 완료' : '미승인'],
          ['현재 사용 기사', vehicle.driver || '없음'],
        ].map(([label, value]) => <div key={label}><dt className="text-sm text-slate-500">{label}</dt><dd className="mt-2 text-base font-semibold text-slate-900">{value}</dd></div>)}
      </dl>
      <p className="mt-6 border-t border-slate-100 pt-5 text-sm leading-6 text-slate-500">현재 사용 기사는 확정된 배차·운송 기록을 기준으로 표시돼요. 차량이 예약되어 있어도 기사 선정 전에는 없음으로 표시돼요.</p>
      <div className="mt-6 flex justify-end"><Link to="/company/vehicles" className="rounded-lg border border-slate-300 px-4 py-3 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-indigo-600">목록으로</Link></div>
    </section>}
  </>
}
