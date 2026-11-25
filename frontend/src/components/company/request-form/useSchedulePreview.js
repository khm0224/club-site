import { useEffect, useState } from 'react'
import { getSchedulePreview } from '../../../api/requestApi'
import { errorMessage } from '../../../api/axios'

export default function useSchedulePreview(request) {
  const key = request.routeId && request.pickupAt ? JSON.stringify(request) : ''
  const [result, setResult] = useState({ key: '', data: null, error: '' })
  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      getSchedulePreview(JSON.parse(key), controller.signal).then(({ data }) => {
        if (!controller.signal.aborted) setResult({ key, data, error: '' })
      }).catch(error => {
        if (!controller.signal.aborted) setResult({ key, data: null, error: errorMessage(error) })
      })
    }, 250)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [key])
  return { data: key && result.key === key ? result.data : null,
    loading: !!key && result.key !== key, error: key && result.key === key ? result.error : '', ready: !!key }
}
