import { Link, useOutletContext, useParams } from 'react-router-dom'
import { vehicleLabel } from '../../utils/format'
import { API_SERVER } from '../../api/axios'
import { CARD, ENTER, enterDelay, officeBtn } from '../../components/company/office'
import { LabelValueList, NeutralChip, Notice, OfficeHead, PlateChip } from '../../components/company/OfficeParts'
import { VEHICLE_PATH, VEHICLE_STATE, approvalLabel, approved } from '../../components/company/companyVehicle'

/*
 * 화주: 회사 차량 상세 (/company/vehicles/:id) — 읽기만, 사무용 겉모양
 * 목록(틀이 불러 둔 것)에서 찾음. 없으면 안내. 사진은 있을 때만 (서버가 이 회사 차량인지 확인)
 * 판 폭(container) 720 이상이면 사진 왼쪽 · 정보 오른쪽, 좁으면 사진 위
 */
export default function CompanyVehicleDetailPage() {
  const { vehicles } = useOutletContext()
  const { id } = useParams()
  const vehicle = vehicles.find(v => String(v.id) === id)
  return <>
    <OfficeHead back={{ to: VEHICLE_PATH, label: '회사 차량 목록' }} title="차량 상세 정보" desc="등록된 차량 정보와 현재 사용 상태를 확인해요." className={ENTER} style={enterDelay(0)} />
    <div className={`mt-5 ${ENTER}`} style={enterDelay(1)}>
      {!vehicle ? <Notice tone="error">차량 정보를 찾을 수 없어요. 회사 차량 목록에서 다시 선택해 주세요.</Notice> : (
        <section aria-labelledby="veh-detail-h" className={`@container max-w-5xl ${CARD}`}>
          <h2 id="veh-detail-h" className="px-5 pt-4 text-[16px] font-bold leading-6 text-gray-900 sm:px-6">차량 기본 정보</h2>
          <div className={`grid gap-5 px-5 pb-2 pt-3 sm:px-6 ${vehicle.imageUrl ? '@min-[720px]:grid-cols-[minmax(0,320px)_minmax(0,1fr)] @min-[720px]:gap-8' : ''}`}>
            {vehicle.imageUrl && (
              <img src={`${API_SERVER}${vehicle.imageUrl}`} alt={`${vehicle.plate} 차량 사진`} className="max-h-72 w-full rounded-lg border border-gray-200 bg-gray-50 object-contain @min-[720px]:mt-3.5" />
            )}
            <LabelValueList rows={[
              ['차번', <PlateChip key="p" number={vehicle.plate} />],
              ['차종', vehicleLabel(vehicle.type)],
              ['최대 적재량', <span key="t" className="tabular-nums">{vehicle.tonnage} t</span>],
              ['차량 상태', <NeutralChip key="s">{VEHICLE_STATE[vehicle.status] ?? vehicle.status}</NeutralChip>],
              ['승인 상태', <NeutralChip key="a" attention={!approved(vehicle)}>{approvalLabel(vehicle)}</NeutralChip>],
              ['현재 사용 기사', vehicle.driver || <span key="d" className="font-medium text-gray-600">없음</span>],
            ]} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-gray-200 px-5 py-4 sm:px-6">
            <Notice>현재 사용 기사는 확정된 배차·운송 기록을 기준으로 표시돼요. 차량이 예약되어 있어도 기사 선정 전에는 없음으로 표시돼요.</Notice>
            <Link to={VEHICLE_PATH} className={officeBtn('outline')}>목록으로</Link>
          </div>
        </section>
      )}
    </div>
  </>
}
