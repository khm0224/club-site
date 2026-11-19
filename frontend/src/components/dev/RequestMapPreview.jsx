import { useEffect, useId, useRef, useState } from 'react'
import { loadKakaoMaps } from '../../utils/kakaoMaps'
import { Button } from '../common/ui'

// 임시 개발 도구. 제거: RequestCreatePage의 import/headerAction, 이 파일,
// vite.config.js의 routePreviewPlugin import/등록 및 frontend/dev/ 폴더.
// 도로 경로·거리 확인만 합니다. 등록 폼의 거리·견적·DB에 값을 전달하지 않습니다.
export default function RequestMapPreview({ form, places, coordinates }) {
  const [snapshot, setSnapshot] = useState(null)
  const points = places.map(([prefix, label]) => {
    const address = form[(prefix === 'return' ? 'pickup' : prefix) + 'Address'] || ''
    return { id: prefix, label, address, point: coordinates[address] }
  })

  return (
    <>
      <Button type="button" variant="outline" disabled={!points.some((p) => p.address)}
        onClick={() => setSnapshot(points)} className="shrink-0">
        지도 보기 (테스트)
      </Button>
      {snapshot && <MapDialog points={snapshot} onClose={() => setSnapshot(null)} />}
    </>
  )
}

function MapDialog({ points, onClose }) {
  const dialogRef = useRef(null)
  const mapRef = useRef(null)
  const closeRef = useRef(null)
  const mapTools = useRef(null)
  const requestRef = useRef(null)
  const titleId = useId()
  const descId = useId()
  const [error, setError] = useState('')
  const [routeError, setRouteError] = useState('')
  const [route, setRoute] = useState(null)
  const [busy, setBusy] = useState(false)
  const [mapReady, setMapReady] = useState(false)
  const [opener] = useState(() => document.activeElement)
  const located = points.filter(({ point }) => Number.isFinite(point?.lat) && Number.isFinite(point?.lng))

  useEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    closeRef.current?.focus()
    return () => {
      requestRef.current?.abort()
      dialog.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [opener])

  useEffect(() => {
    const container = mapRef.current
    const overlays = []
    let observer
    // showModal 뒤 지도 영역의 실제 크기가 정해진 다음 생성합니다.
    let frame
    let active = true
    loadKakaoMaps().then(() => {
      if (!active) return
      frame = requestAnimationFrame(() => {
      const maps = window.kakao?.maps
      if (!maps?.Map || !maps?.LatLng) {
        setError('지도를 불러오지 못했어요. 지도 키와 주소 검색 상태를 확인해 주세요.')
        return
      }
      const valid = points.filter(({ point }) => Number.isFinite(point?.lat) && Number.isFinite(point?.lng))
      if (!valid.length) {
        setError('표시할 좌표가 없어요. 주소 검색으로 위치를 선택한 뒤 다시 열어 주세요.')
        return
      }
      try {
        const map = new maps.Map(container, {
          center: new maps.LatLng(valid[0].point.lat, valid[0].point.lng), level: 5,
        })
        const bounds = new maps.LatLngBounds()
        // 왕복의 상차지·복귀지가 겹치면 표지 하나에 두 이름을 표시합니다.
        const groups = new Map()
        valid.forEach(({ label, point }) => {
          const key = `${point.lat},${point.lng}`
          const group = groups.get(key) || { point, labels: [] }
          group.labels.push(label)
          groups.set(key, group)
        })
        groups.forEach(({ point, labels }) => {
          const position = new maps.LatLng(point.lat, point.lng)
          bounds.extend(position)
          overlays.push(new maps.Marker({ map, position }))
          const label = document.createElement('div')
          label.className = 'rounded border border-slate-300 bg-white px-2 py-1 text-sm font-semibold text-slate-900 shadow-sm'
          label.textContent = labels.join(' · ')
          overlays.push(new maps.CustomOverlay({ map, position, content: label, yAnchor: 2.5 }))
        })
        const fit = () => {
          map.relayout()
          if (groups.size > 1) map.setBounds(bounds, 60, 40, 40, 40)
          else map.setCenter(new maps.LatLng(valid[0].point.lat, valid[0].point.lng))
        }
        fit()
        mapTools.current = { map, maps, bounds, fit }
        setMapReady(true)
        observer = new ResizeObserver(fit)
        observer.observe(container)
      } catch {
        setError('지도 표시 중 문제가 생겼어요. 닫은 뒤 다시 열어 주세요.')
      }
      })
    }).catch((err) => { if (active) setError(err.message) })
    return () => {
      active = false
      cancelAnimationFrame(frame)
      observer?.disconnect()
      overlays.forEach((overlay) => overlay.setMap(null))
      mapTools.current = null
      container.replaceChildren()
    }
  }, [points])

  useEffect(() => {
    if (!route || !mapReady || !mapTools.current) return
    const { map, maps, bounds, fit } = mapTools.current
    const lines = route.legs.flatMap((leg, legIndex) => leg.paths.map((path) => {
      const positions = path.map(([lng, lat]) => {
        const point = new maps.LatLng(lat, lng)
        bounds.extend(point)
        return point
      })
      return new maps.Polyline({
        map, path: positions, strokeWeight: 5, strokeOpacity: 0.85,
        strokeColor: legIndex === 0 ? '#4338ca' : '#b45309',
      })
    }))
    fit()
    return () => lines.forEach((line) => line.setMap(null))
  }, [route, mapReady])

  const findRoute = async () => {
    if (busy) return
    setBusy(true)
    setRoute(null)
    setRouteError('')
    const controller = new AbortController()
    requestRef.current = controller
    try {
      const response = await fetch('/__dev/route-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ points: points.map((p) => p.point), roundTrip: points.at(-1).id === 'return' }),
        signal: controller.signal,
      })
      if (response.status === 404) throw new Error('테스트 길찾기 서버가 준비되지 않았어요. npm run dev를 재시작해 주세요.')
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || '도로 경로를 찾지 못했어요.')
      if (!Number.isFinite(result.distanceMeters) || !Array.isArray(result.legs)) throw new Error('길찾기 응답을 확인하지 못했어요.')
      setRoute(result)
    } catch (err) {
      if (!controller.signal.aborted) setRouteError(err.message || '도로 경로를 찾지 못했어요.')
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} aria-describedby={descId}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (e.target === dialogRef.current) onClose() }}
      className="m-auto max-h-[90dvh] w-[calc(100%-32px)] max-w-4xl overflow-y-auto rounded-lg bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/45">
      <div className="p-4 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-lg font-bold">지도 보기 (테스트)</h2>
          <Button ref={closeRef} type="button" variant="outline" onClick={onClose}>닫기</Button>
        </div>
        <p id={descId} className="mt-2 text-sm text-slate-600">
          등록 화면은 도로 거리로 운임을 계산해요. 이 테스트 창의 경로 조회는 입력값을 변경하지 않아요.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" disabled={!mapReady || located.length !== points.length}
            busy={busy} onClick={findRoute}>{busy ? '경로 찾는 중…' : '도로 경로 찾기'}</Button>
          <div role="status" aria-live="polite">
            {route && <p className="font-semibold tabular-nums">도로 거리 {(route.distanceMeters / 1000).toFixed(2)} km ({route.distanceMeters.toLocaleString('ko-KR')} m)</p>}
            {route?.legs.length > 1 && <p className="mt-1 text-sm text-slate-600">
              가는 길 {(route.legs[0].distanceMeters / 1000).toFixed(2)} km · 복귀 {(route.legs[1].distanceMeters / 1000).toFixed(2)} km
            </p>}
          </div>
        </div>
        {routeError && <p role="alert" className="mt-3 text-sm text-rose-700">{routeError}</p>}
        {route?.legs.length > 1 && <p className="mt-2 text-sm text-slate-600">남색 선: 가는 길 · 갈색 선: 복귀</p>}
        <div className="relative mt-4">
          <div ref={mapRef} role="region" aria-label="상차지·경유지·목적지 위치 지도"
            className="h-[45dvh] min-h-60 max-h-[480px] w-full rounded-lg border border-slate-200 bg-slate-50" />
          {error && <p role="alert" className="absolute inset-0 z-10 grid place-items-center bg-slate-50 p-6 text-center text-sm text-slate-700">{error}</p>}
        </div>
        <ul className="mt-4 space-y-2 text-sm">
          {points.map(({ id, label, address, point }) => (
            <li key={id} className="break-words">
              <span className="font-semibold">{label}</span> · {address || '주소 미입력'}
              {address && !(Number.isFinite(point?.lat) && Number.isFinite(point?.lng)) && ' (좌표 확인 중 또는 확인 불가)'}
            </li>
          ))}
        </ul>
        {located.length < points.length && <p role="status" className="mt-3 text-sm text-slate-600">좌표가 확인된 지점만 지도에 표시돼요.</p>}
      </div>
    </dialog>
  )
}
