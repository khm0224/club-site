import { useEffect, useState } from 'react'
import { getVehicleReturnPreview } from '../../../api/companyVehicleApi'
import { errorMessage } from '../../../api/axios'
import { resolveReturnSettings } from '../../../utils/vehicleReturnSettings'

export default function useVehicleReturnPreview({ quoteId, pickupAt, stopTimes, deliveryAt, rows, pickupAddress }) {
  const requests = rows.map(row => {
    if (!quoteId || !pickupAt || !row.vehicleNumber) return null
    const settings = resolveReturnSettings(row.returnSettings, pickupAddress)
    return { quoteId, vehicleNumber: row.vehicleNumber, pickupAt, stopTimes, deliveryAt,
      settings: { handoverSameAsPickup: settings.handoverSameAsPickup, handoverAddress: settings.handoverAddress,
        returnSameAsHandover: settings.returnSameAsHandover, returnAddress: settings.returnAddress } }
  })
  const key = JSON.stringify(requests)
  const [result, setResult] = useState({ key: '', values: [] })
  useEffect(() => {
    const inputs = JSON.parse(key)
    if (!inputs.some(Boolean)) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      const values = await Promise.all(inputs.map(async request => {
        if (!request) return null
        try { return { data: (await getVehicleReturnPreview(request, controller.signal)).data } }
        catch (error) { return { error: errorMessage(error) } }
      }))
      if (!controller.signal.aborted) setResult({ key, values })
    }, 350)
    return () => { clearTimeout(timer); controller.abort() }
  }, [key])
  return requests.map((request, index) => {
    const current = result.key === key ? result.values[index] : null
    return { ...current?.data, ready: !!request, loading: !!request && !current, error: current?.error || '' }
  })
}
