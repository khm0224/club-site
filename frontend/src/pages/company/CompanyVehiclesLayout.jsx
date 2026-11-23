import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { getCompanyVehicles } from '../../api/companyVehicleApi'
import { errorMessage } from '../../api/axios'
import { Loading } from '../../components/common/ui'
import { BlockedNotice, OfficeHead } from '../../components/company/OfficeParts'

/*
 * 회사 차량 틀 (목록 · 상세 · 등록 · 수정이 같은 목록을 씀). 처음 한 번 불러와 Outlet context 로 넘김
 * 실패(403 포함)면 문구 + [다시 불러오기], 회사 인증 문구면 [인증 정보 보기]
 * reflectVehicle: 승인 · 등록 · 수정 응답으로 그 차량을 목록 맨 위로
 */
export default function CompanyVehiclesLayout() {
  const [vehicles, setVehicles] = useState(null)
  const [error, setError] = useState('')
  const [retrying, setRetrying] = useState(false)
  const reloadVehicles = async () => {
    const response = await getCompanyVehicles()
    setVehicles(response.data)
    setError('')
  }
  useEffect(() => {
    let alive = true
    getCompanyVehicles().then(r => { if (alive) setVehicles(r.data) })
      .catch(e => { if (alive) setError(errorMessage(e)) })
    return () => { alive = false }
  }, [])
  const retry = () => {
    setRetrying(true)
    reloadVehicles().catch(e => setError(errorMessage(e))).finally(() => setRetrying(false))
  }
  if (error) return <><OfficeHead title="회사 차량" /><div className="mt-5"><BlockedNotice message={error} onRetry={retry} busy={retrying} /></div></>
  if (vehicles === null) return <Loading />
  const reflectVehicle = vehicle => setVehicles(list => [vehicle, ...list.filter(v => v.id !== vehicle.id)])
  return <Outlet context={{ vehicles, reflectVehicle }} />
}
