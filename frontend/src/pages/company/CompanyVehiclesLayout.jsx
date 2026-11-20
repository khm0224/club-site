import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { getCompanyVehicles } from '../../api/companyVehicleApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Loading } from '../../components/common/ui'

export default function CompanyVehiclesLayout() {
  const [vehicles, setVehicles] = useState(null)
  const [error, setError] = useState('')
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
  if (error) return <><Alert>{error}</Alert><Button onClick={() => reloadVehicles().catch(e => setError(errorMessage(e)))}>다시 불러오기</Button></>
  if (vehicles === null) return <Loading />
  const reflectVehicle = vehicle => setVehicles(list => [vehicle, ...list.filter(v => v.id !== vehicle.id)])
  return <Outlet context={{ vehicles, reflectVehicle }} />
}
