import { useOutletContext, useParams } from 'react-router-dom'
import { vehicleLabel } from '../../utils/format'
import { API_SERVER } from '../../api/axios'
import { CARD, ENTER, enterDelay } from '../../components/company/office'
import { NeutralChip, Notice, OfficeHead, PlateChip } from '../../components/company/OfficeParts'
import { VEHICLE_PATH, VEHICLE_STATE, approvalLabel, approved } from '../../components/company/companyVehicle'
import VehicleSchedule from '../../components/company/VehicleSchedule'

/*
 * 화주: 회사 차량 상세 (/company/vehicles/:id) — 읽기만, 사무용 겉모양
 * 목록(틀이 불러 둔 것)에서 찾음. 없으면 안내. 사진은 있을 때만 (서버가 이 회사 차량인지 확인)
 * 판 폭(container) 560 이상이면 사진 왼쪽 · 정보 오른쪽, 좁으면 사진 위
 */
export default function CompanyVehicleDetailPage() {
  const { vehicles } = useOutletContext()
  const { id } = useParams()
  const vehicle = vehicles.find(v => String(v.id) === id)
  return <>
    <OfficeHead back={{ to: VEHICLE_PATH, label: '회사 차량 목록' }} title="차량 상세 정보" desc="등록된 차량 정보와 현재 사용 상태를 확인해요." className={ENTER} style={enterDelay(0)} />
    <div className={`mt-5 ${ENTER}`} style={enterDelay(1)}>
      {!vehicle ? <Notice tone="error">차량 정보를 찾을 수 없어요. 회사 차량 목록에서 다시 선택해 주세요.</Notice> : (
        <VehicleSchedule key={id} vehicleId={id} vehicleInfo={<div className="max-w-5xl"><section aria-labelledby="veh-detail-h" className={`@container w-full ${CARD}`}>
          <div className={`grid items-center gap-4 px-5 py-4 sm:px-6 ${vehicle.imageUrl ? '@min-[560px]:grid-cols-[minmax(0,32%)_minmax(0,1fr)] @min-[560px]:gap-5 @min-[900px]:grid-cols-[280px_minmax(0,1fr)] @min-[900px]:gap-6' : ''}`}>
            {vehicle.imageUrl && (
              <img src={`${API_SERVER}${vehicle.imageUrl}`} alt={`${vehicle.plate} 차량 사진`} className="h-44 w-full max-w-[280px] rounded-lg border border-gray-200 bg-gray-50 object-contain" />
            )}
            <div className="min-w-0">
            <h2 id="veh-detail-h" className="mb-1 text-[16px] font-bold leading-6 text-gray-900">차량 기본 정보</h2>
            <dl className="grid gap-x-6 @min-[900px]:grid-cols-2">{[
              ['차번', <PlateChip key="p" number={vehicle.plate} />],
              ['차종', vehicleLabel(vehicle.type)],
              ['최대 적재량', <span key="t" className="tabular-nums">{vehicle.tonnage} t</span>],
              ['차량 상태', <NeutralChip key="s">{VEHICLE_STATE[vehicle.status] ?? vehicle.status}</NeutralChip>],
              ['승인 상태', <NeutralChip key="a" attention={!approved(vehicle)}>{approvalLabel(vehicle)}</NeutralChip>],
              ['현재 사용 기사', vehicle.driver || <span key="d" className="font-medium text-gray-600">없음</span>],
            ].map(([label, value]) => (
              <div key={label} className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-x-3 border-b border-gray-100 py-1 last:border-b-0 @min-[900px]:py-2 @min-[900px]:nth-last-2:border-b-0">
                <dt className="text-[14px] font-medium leading-6 text-gray-600">{label}</dt>
                <dd className="min-w-0 break-words text-[14px] font-semibold leading-6 text-gray-900">{value}</dd>
              </div>
            ))}</dl>
            </div>
          </div>
          <div className="border-t border-gray-200 px-5 py-2 sm:px-6">
            <Notice>사용 기사: 확정 배차·운송 기준 · 기사 미선정 시 ‘없음’ 표시</Notice>
          </div>
        </section></div>} />
      )}
    </div>
  </>
}
