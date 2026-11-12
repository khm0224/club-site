import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { createRequest, estimateFee } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Button, Dropdown, Field, FOCUS, Input, Loading, Segment, Sheet, Textarea } from '../../components/common/ui'
import { VerifyRequired } from '../../components/verification/VerifyParts'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { CARGO_TEMPERATURES, CARGO_TYPES, PACKAGING_TYPES, PAYMENT_METHODS, TONNAGES, VEHICLE_TYPES, packagingCountUnit, orNull, phoneFormat, won } from '../../utils/format'
import { saveRecentAddresses } from '../../utils/recentAddress'

// 운송 요청 등록 — 입력이 바뀔 때마다 서버에 예상 요금을 물어봅니다(요금은 서버가 계산).
// 화면: 질문형 3단계(어디서 어디로 / 무엇을 어떤 차로 / 언제) + 오른쪽 고정 예상 운송비 (design.md 4.4)
const EMPTY = {
  pickupAddress: '', pickupDetailAddress: '', pickupZonecode: '', pickupSido: '', pickupSigungu: '',
  deliveryAddress: '', deliveryDetailAddress: '', deliveryZonecode: '', deliverySido: '', deliverySigungu: '',
  pickupContactName: '', pickupContactPhone: '',
  deliveryContactName: '', deliveryContactPhone: '',
  cargoType: CARGO_TYPES[0].value, cargoDescription: '', cargoTemperature: '',
  requiredVehicleType: '', requiredTonnage: '1',
  distanceKm: '', pickupAt: '', deliveryDueAt: '', notes: '',
  paymentMethod: '', excludedCargoConfirmed: false,
}
// 휴대폰 번호 11자리 (010-0000-0000)
const PHONE_RE = /^01\d-\d{4}-\d{4}$/
const VEHICLE_OPTIONS = [{ value: '', label: '무관' }, ...VEHICLE_TYPES]
const MAX_STOPS = 1

function CountStepper({ label, value, min, max, onChange, unit, prefix = '' }) {
  return (
    <div role="group" aria-label={label} className="flex h-11 items-center justify-between rounded-lg border border-slate-300 px-2">
      <button type="button" aria-label={label + ' 줄이기'} disabled={value <= min} onClick={() => onChange(value - 1)}
        className={`size-8 rounded-md bg-indigo-50 text-indigo-700 disabled:opacity-40 ${FOCUS}`}>−</button>
      <output className="font-semibold tabular-nums">{prefix}{value}{unit}</output>
      <button type="button" aria-label={label + ' 늘리기'} disabled={value >= max} onClick={() => onChange(value + 1)}
        className={`size-8 rounded-md bg-indigo-50 text-indigo-700 disabled:opacity-40 ${FOCUS}`}>+</button>
    </div>
  )
}
const PACKAGING_OPTIONS = [{ value: '', label: '포장 형태 선택' }, ...PACKAGING_TYPES]
const TEMPERATURE_OPTIONS = [{ value: '', label: '운송 온도 선택' }, ...CARGO_TEMPERATURES]
const CARGO_SELECT_BUTTON = 'h-11 rounded-lg border border-slate-500 bg-white px-3.5 text-sm text-slate-900 focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-600'

function UnloadItems({ items }) {
  if (!items.length) return <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">표시할 하차 화물이 없어요.</p>
  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
      {items.map((item) => (
        <li key={item.id} className="flex flex-wrap justify-between gap-2 px-3 py-2">
          <span className="font-medium">{item.name}</span>
          <span className="text-slate-600">{PACKAGING_OPTIONS.find(({ value }) => value === item.packaging)?.label} · {item.quantity || '—'} {packagingCountUnit(item.packaging)} · {item.weight || '—'} kg</span>
        </li>
      ))}
    </ul>
  )
}

function unloadPlan(item, stops) {
  let remaining = Math.max(0, Math.floor(Number(item.quantity) || 0))
  const eligible = stops.slice(stops.indexOf(item.from) + 1)
  const visits = eligible.map((id) => {
    const available = remaining
    const quantity = Math.min(available, item.unloads?.[id] ?? 0)
    remaining -= quantity
    return { id, available, quantity }
  })
  return [...visits, { id: 'delivery', available: remaining, quantity: remaining }]
}

function revealInvalidField(event) {
  let details = event.currentTarget.closest('details')
  while (details) {
    details.open = true
    details = details.parentElement.closest('details')
  }
}

function closeDetails(event) {
  const details = event.currentTarget.closest('details')
  details.open = false
  details.querySelector('summary').focus()
}

let postcodeScript
let mapsScript

async function findCoordinates(address) {
  const key = import.meta.env.VITE_KAKAO_MAP_APP_KEY
  if (!window.kakao?.maps?.services && !key) return null
  if (!window.kakao?.maps?.services) {
    mapsScript ??= new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&autoload=false&libraries=services`
      script.onload = () => {
        if (window.kakao?.maps?.load) window.kakao.maps.load(resolve)
        else reject(new Error('Kakao Maps unavailable'))
      }
      script.onerror = reject
      document.head.append(script)
    })
    await mapsScript
  }
  const { Geocoder, Status } = window.kakao.maps.services
  return new Promise((resolve) => {
    new Geocoder().addressSearch(address, (results, status) => {
      const result = results?.[0]
      resolve(status === Status.OK && result ? { lat: Number(result.y), lng: Number(result.x) } : null)
    })
  })
}

function estimateSegmentKm(from, to) {
  if (!from || !to) return null
  const rad = (degrees) => degrees * Math.PI / 180
  const a = Math.sin(rad(to.lat - from.lat) / 2) ** 2
    + Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(rad(to.lng - from.lng) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, a))) * 1.3
}

function loadPostcode() {
  if (window.kakao?.Postcode) return Promise.resolve()
  postcodeScript ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js'
    script.onload = resolve
    script.onerror = () => {
      script.remove()
      reject(new Error('주소 검색을 불러오지 못했습니다.'))
    }
    document.head.append(script)
  }).catch((error) => {
    postcodeScript = undefined
    throw error
  })
  return postcodeScript
}

// 사이드바 "운송 요청하기"를 다시 누르거나 "다시 요청"으로 들어올 때마다 폼을 새로 시작 (이전 입력 · 불러온 값이 남지 않게)
export default function RequestCreatePage() {
  const location = useLocation()
  return <RequestCreateForm key={location.key} />
}

function RequestCreateForm() {
  const location = useLocation()
  const copied = location.state?.copy ?? null // 요청 상세의 "같은 조건으로 다시 요청"에서 넘어온 값
  const [form, setForm] = useState(() => (copied ? fromCopy(copied) : EMPTY))
  const [fee, setFee] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [addressSearchLoading, setAddressSearchLoading] = useState(false)
  const [addressSearchError, setAddressSearchError] = useState('')
  const [stopIds, setStopIds] = useState([])
  const nextCargoId = useRef(1)
  const [cargoItems, setCargoItems] = useState(() => [{
    id: 0, from: 'pickup', name: '', packaging: copied?.cargoPackagingType ?? '',
    quantity: copied?.cargoQuantity ?? '', weight: copied?.cargoWeightKg ?? '',
  }])
  const addCargo = (from) => {
    const id = nextCargoId.current++
    setCargoItems((items) => [...items, { id, from, name: '', packaging: '', quantity: '', weight: '' }])
  }
  const changeCargo = (id, field, value) => {
    setCargoItems((items) => items.map((item) => {
      if (item.id !== id) return item
      const updated = { ...item, [field]: value }
      if (field === 'quantity' || field === 'unloads') {
        updated.unloads = Object.fromEntries(unloadPlan(updated, stopIds)
          .filter((visit) => visit.id !== 'delivery' && visit.quantity > 0)
          .map((visit) => [visit.id, visit.quantity]))
      }
      return updated
    }))
  }
  const [roundTrip, setRoundTrip] = useState(false)
  const [returnCargoEnabled, setReturnCargoEnabled] = useState(false)
  const [returnCargoItems, setReturnCargoItems] = useState([{ id: 0, place: 'delivery', name: '', packaging: '', quantity: '', weight: '' }])
  const [sharedLoad, setSharedLoad] = useState(copied?.loadType === 'SHARED_ALLOWED')
  const [coordinates, setCoordinates] = useState({})
  const places = [['pickup', '상차지'], ...stopIds.map((id, index) => [id, `경유지 ${index + 1}`]), ['delivery', '최종 하차지']]
  const plannedUnloads = cargoItems.filter((item) => item.name.trim()).flatMap((item) =>
    unloadPlan(item, stopIds).map((visit) => ({
      ...visit, item, name: item.name, packaging: item.packaging,
      weight: item.weight && visit.quantity > 0
        ? Number((Number(item.weight) * visit.quantity / Number(item.quantity)).toFixed(2)) : '',
    })),
  )
  const segmentDistances = places.slice(0, -1).map(([prefix], index) => estimateSegmentKm(
    coordinates[form[prefix + 'Address']], coordinates[form[places[index + 1][0] + 'Address']],
  ))
  const autoDistance = segmentDistances.every((km) => km !== null)
    ? Math.round(segmentDistances.reduce((sum, km) => sum + km, 0) * 10) / 10
    : null
  const distanceKm = autoDistance > 0 ? autoDistance : orNull(form.distanceKm)
  const [vehicleCount, setVehicleCount] = useState(1)
  const [providedCount, setProvidedCount] = useState(() => copied?.vehicleProvisionType === 'COMPANY_PROVIDED' ? 1 : 0)

  const changeVehicleCount = (count) => {
    setVehicleCount(count)
    // 여러 대의 회사 차량 제공은 별도 구현 전까지 기사 차량으로만 모집합니다.
    setProvidedCount((previous) => count > 1 ? 0 : Math.min(previous, count))
  }
  const nextStopId = useRef(1)

  const addStop = () => {
    const id = `stop${nextStopId.current++}`
    setStopIds((ids) => ids.length < MAX_STOPS ? [...ids, id] : ids)
  }

  const removeStop = (id) => {
    setCargoItems((items) => items.filter((item) => item.from !== id).map((item) => ({
      ...item,
      unloads: Object.fromEntries(Object.entries(item.unloads ?? {}).filter(([stop]) => stop !== id)),
    })))
    setStopIds((ids) => ids.filter((stopId) => stopId !== id))
    setForm((previous) => Object.fromEntries(
      Object.entries(previous).filter(([key]) => !key.startsWith(id) || !/^[A-Z]/.test(key.slice(id.length))),
    ))
  }
  const navigate = useNavigate()
  const { me } = useLayoutMe()

  const onChange = (e) => {
    const { name, value } = e.target
    const isPhone = name.endsWith('ContactPhone')
    setForm((previous) => ({ ...previous, [name]: isPhone ? phoneFormat(value) : value }))
  }
  // 버튼형 선택(드롭다운·선택 버튼)도 같은 onChange 로 보낸다
  const pick = (name) => (value) => onChange({ target: { name, value } })

  const searchAddress = async (prefix) => {
    setAddressSearchLoading(true)
    setAddressSearchError('')
    try {
      await loadPostcode()
      new window.kakao.Postcode({
        oncomplete: ({ address, zonecode, sido, sigungu }) => {
          setForm((previous) => ({
            ...previous,
            [prefix + 'Address']: address,
            [prefix + 'Zonecode']: zonecode,
            [prefix + 'Sido']: sido,
            [prefix + 'Sigungu']: sigungu,
            [prefix + 'DetailAddress']: previous[prefix + 'Address'] === address ? previous[prefix + 'DetailAddress'] : '',
          }))
          findCoordinates(address).then((point) => {
            if (point) setCoordinates((previous) => ({ ...previous, [address]: point }))
          }).catch(() => {})
        },
      }).open()
    } catch {
      setAddressSearchError('주소 검색을 열지 못했어요. 다시 시도해 주세요.')
    } finally {
      setAddressSearchLoading(false)
    }
  }

  // 요금 미리보기 (입력 멈추고 0.4초 뒤 호출)
  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const res = await estimateFee({
          distanceKm,
          requiredTonnage: orNull(form.requiredTonnage),
          requiredVehicleType: orNull(form.requiredVehicleType),
          cargoTemperature: orNull(form.cargoTemperature),
          fragile: false,
        })
        setFee(res.data)
      } catch {
        setFee(null)
      }
    }, 400)
    return () => clearTimeout(t)
  }, [distanceKm, form.requiredTonnage, form.requiredVehicleType, form.cargoTemperature])

  const onSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.deliveryContactName.trim() || !PHONE_RE.test(form.deliveryContactPhone)) {
      setError('최종 하차지 상세 정보에서 하차 담당자 이름과 연락처 11자리를 입력해 주세요.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (!form.pickupContactName.trim() || !PHONE_RE.test(form.pickupContactPhone)) {
      setError('상차지 상세 정보에서 상차 담당자 이름과 연락처 11자리를 입력해 주세요.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (!cargoItems.length || cargoItems.some((item) => !item.packaging || !item.name.trim()) || !form.cargoTemperature) {
      setError('화물명, 포장 형태와 운송 온도를 입력해 주세요.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (form.cargoType === 'OTHER' && !form.cargoDescription.trim()) {
      setError('품목이 기타인 경우 화물 설명을 입력해 주세요.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (roundTrip) {
      setError('왕복 운송은 등록 API 연동 후 등록할 수 있어요.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (vehicleCount > cargoItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0)) {
      setError('모집 기사 수는 전체 포장 수량을 넘을 수 없어요.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    // 배열 순서대로 서버가 경유지 순번을 부여합니다.
    const stops = stopIds.map((id) => {
      const address = form[id + 'Address']
      const point = coordinates[address]
      return {
        address,
        detailAddress: orNull(form[id + 'DetailAddress']),
        zonecode: form[id + 'Zonecode'],
        sido: form[id + 'Sido'],
        sigungu: form[id + 'Sigungu'],
        lat: point?.lat,
        lng: point?.lng,
        contactName: form[id + 'ContactName']?.trim(),
        contactPhone: form[id + 'ContactPhone'],
        scheduledAt: form[id + 'ScheduledAt'],
      }
    })
    const stopWithoutWork = stopIds.findIndex((id) =>
      !cargoItems.some((item) => item.from === id) &&
      !plannedUnloads.some((visit) => visit.id === id && visit.quantity > 0),
    )
    if (stopWithoutWork !== -1) {
      setError(`경유지 ${stopWithoutWork + 1}에서 싣거나 내릴 화물을 지정해 주세요.`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    const invalidStop = stops.findIndex((stop) => !stop.address || !stop.zonecode || !stop.sido || !stop.sigungu
      || !Number.isFinite(stop.lat) || !Number.isFinite(stop.lng) || !stop.scheduledAt
      || !stop.contactName || !PHONE_RE.test(stop.contactPhone ?? ''))
    if (invalidStop !== -1) {
      setError(`경유지 ${invalidStop + 1}의 주소와 좌표, 예정 시각, 담당자 이름과 연락처를 확인해 주세요.`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setLoading(true)
    try {
      const body = Object.fromEntries(Object.keys(EMPTY).map((key) => [key, orNull(form[key])]))
      body.stops = stops
      // 화물은 전체 총량을 한 번만 보냅니다. 서버가 모집 수만큼 배분하여 같은 group_id로 저장합니다.
      body.vehicleCount = vehicleCount
      // 최초 상차지는 0, 경유지는 전송 배열의 1부터 시작하는 순번을 사용합니다.
      // 최종 하차 수량과 경유지 작업 유형은 서버가 화물 계획에서 계산합니다.
      body.cargoItems = cargoItems.map((item) => ({
        name: item.name.trim(),
        quantityUnit: item.packaging,
        quantity: Number(item.quantity),
        weightKg: Number(item.weight),
        pickupSeq: stopIds.indexOf(item.from) + 1,
        unloads: unloadPlan(item, stopIds)
          .filter((visit) => visit.id !== 'delivery' && visit.quantity > 0)
          .map((visit) => ({ stopSeq: stopIds.indexOf(visit.id) + 1, quantity: visit.quantity })),
      }))
      body.loadType = sharedLoad ? 'SHARED_ALLOWED' : 'EXCLUSIVE'
      body.distanceKm = distanceKm
      for (const prefix of ['pickup', 'delivery']) {
        const point = coordinates[form[prefix + 'Address']]
        if (point) {
          body[prefix + 'Lat'] = point.lat
          body[prefix + 'Lng'] = point.lng
        }
      }
      body.vehicleProvisionType = providedCount === 1 ? 'COMPANY_PROVIDED' : 'DRIVER_PROVIDED'
      const res = await createRequest(body)
      saveRecentAddresses(form.pickupAddress, form.deliveryAddress)
      // 요청한 수가 아닌 서버가 실제 생성한 요청 번호와 인원으로 등록 완료를 안내합니다.
      navigate(`/company/requests/${res.data.shipmentId}`, {
        replace: true,
        state: { registration: res.data },
      })
    } catch (err) {
      setError(errorMessage(err))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setLoading(false)
    }
  }

  // 미인증이면 폼 대신 안내 (서버도 403). me 를 못 불러왔으면(null) 폼을 보여주고 서버 응답에 맡김
  if (me === undefined) return <Loading />
  if (me && me.verificationStatus !== 'APPROVED') {
    return (
      <>
        <AppTitle title="운송 요청" />
        <VerifyRequired
          title="인증을 완료해야 운송 요청을 등록할 수 있어요"
          desc={me.company ? '본인인증과 사업자 인증을 마쳐 주세요.' : '본인인증만 마치면 바로 등록할 수 있어요.'}
          to="/company/verify"
        />
      </>
    )
  }

  const feeRows = fee && [
    ['기본 요금', fee.baseFee], ['거리 요금', fee.distanceFee], ['톤수 요금', fee.tonnageFee],
    ['차종 추가', fee.vehicleFee], ['화물 추가', fee.cargoFee],
  ]

  return (
    <>
      <AppTitle title="운송 요청" desc="등록하면 조건이 맞는 기사님이 확인하고 수락해요. 예상 운송비는 입력하는 대로 바로 바뀌어요." />
      <form onSubmit={onSubmit} className="grid gap-4 pb-24 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6 lg:pb-0">
        <div className="space-y-4">
          <Alert>{error}</Alert>
          {copied && (
            <p className="rounded-lg border border-indigo-200 bg-indigo-50 px-5 py-3 text-[14px] text-indigo-900" role="status">
              요청번호 {copied.shipmentId}의 내용을 불러왔어요. <b className="font-semibold">상차 희망 시각만 새로 정해 주세요.</b>
            </p>
          )}

          <Step n="1" title="어디서 어디로 보내나요?" action={
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900">
              왕복 운송
              <input type="checkbox" checked={roundTrip} onChange={(event) => setRoundTrip(event.target.checked)}
                className={`size-4 accent-indigo-700 ${FOCUS}`} />
            </label>
          }>
            <div className="space-y-2">
            {places.map(([prefix, label], index) => (
              <div key={prefix} className="relative pl-11">
                {prefix !== 'delivery' && <span aria-hidden="true" className="absolute bottom-[-3rem] left-4 top-8 w-0.5 bg-indigo-200" />}
                <span aria-hidden="true" className="absolute left-0 top-3 grid size-8 place-items-center rounded-full bg-slate-900 text-white">
                  {prefix.startsWith('stop') ? index : (
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    {prefix === 'pickup'
                      ? <path d="M3 5h12v12H3zM15 9h3l3 4v4h-6M8 17a2 2 0 1 1-4 0m16 0a2 2 0 1 1-4 0" />
                      : <path d="M5 21V4m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0" />}
                  </svg>
                  )}
                </span>
                {prefix.startsWith('stop') && (
                  <button type="button" aria-label={`${label} 삭제`} onClick={() => removeStop(prefix)}
                    className="absolute right-[7.25rem] top-4 z-10 h-10 rounded-md px-2 text-sm text-slate-600 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-indigo-600">
                    삭제
                  </button>
                )}
                <details className="group rounded-xl border border-slate-200 bg-white">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-4 focus-visible:outline-2 focus-visible:outline-indigo-600 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 flex-1 flex-col gap-3 xl:flex-row xl:items-center xl:gap-5">
                      <span className="shrink-0 font-semibold text-slate-900 xl:border-r xl:border-slate-200 xl:pr-5">{label}</span>
                      <span className="min-w-0 flex-1">
                        <span className={`block break-words text-sm ${form[prefix + 'Address'] ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
                          {form[prefix + 'Address'] || '주소를 선택해 주세요'}
                        </span>
                        {form[prefix + 'DetailAddress'] && <span className="mt-1 block break-words text-sm text-slate-600">{form[prefix + 'DetailAddress']}</span>}
                      </span>
                      {(form[prefix + 'ContactName'] || form[prefix + 'ContactPhone']) && (
                        <span className="min-w-0 break-words text-sm text-slate-900 xl:border-l xl:border-slate-200 xl:pl-5">
                          <span className="text-slate-600">담당자 </span>
                          {form[prefix + 'ContactName'] || '이름 미입력'} · {form[prefix + 'ContactPhone'] || '연락처 미입력'}
                        </span>
                      )}
                    </span>
                    <span className={`inline-flex h-10 w-24 shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700 ${prefix.startsWith('stop') ? 'ml-12' : ''}`}>
                      <span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span>
                      상세 정보
                    </span>
                  </summary>
                  <div className="space-y-3 border-t border-slate-100 p-4">
                    <div className="grid max-w-2xl grid-cols-[minmax(0,1fr)_auto] items-end gap-x-2 gap-y-3">
                      <div className="min-w-0">
                    <Field label={`${label} 기본 주소`} required>
                      <Input name={prefix + 'Address'} value={form[prefix + 'Address'] ?? ''} placeholder="주소 검색으로 선택해 주세요" readOnly />
                    </Field>
                  </div>
                  <Button type="button" disabled={addressSearchLoading} onClick={() => searchAddress(prefix)} aria-label={`${label} 주소 검색`}>주소 검색</Button>
                      <div className="col-start-1 min-w-0">
                        <Field label={`${label} 상세 주소`}>
                  <Input name={prefix + 'DetailAddress'} value={form[prefix + 'DetailAddress'] ?? ''} onChange={onChange} maxLength={255} placeholder="예) 3번 게이트, 지하 1층 하역장" />
                        </Field>
                      </div>
                    </div>
                    {prefix.startsWith('stop') && (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="경유 예정 시각" required>
                          <Input name={prefix + 'ScheduledAt'} type="datetime-local" value={form[prefix + 'ScheduledAt'] ?? ''}
                            onChange={onChange} required onInvalid={revealInvalidField} />
                        </Field>
                      </div>
                    )}
                    {prefix === 'pickup' && (
                      <div className="border-t border-slate-200 pt-4">
                        <h3 className="font-semibold text-slate-900">상차 담당자</h3>
                        <div className="mt-3 grid gap-4 sm:grid-cols-2">
                          <Field label="상차 담당자 이름" required>
                            <Input name="pickupContactName" value={form.pickupContactName} onChange={onChange} placeholder="이름" />
                          </Field>
                          <Field label="상차 담당자 연락처" required>
                            <Input name="pickupContactPhone" value={form.pickupContactPhone} onChange={onChange} placeholder="010-0000-0000" inputMode="numeric" />
                          </Field>
                        </div>
                      </div>
                    )}
                    {prefix !== 'pickup' && (
                      <div className="border-t border-slate-200 pt-4">
                        <h3 className="font-semibold text-slate-900">{prefix === 'delivery' ? '하차 담당자' : '경유지 대표 담당자'}</h3>
                        <div className="mt-3 grid gap-4 sm:grid-cols-2">
                          <Field label="담당자 이름" required>
                            <Input name={prefix + 'ContactName'} value={form[prefix + 'ContactName'] ?? ''} onChange={onChange} placeholder="이름" />
                          </Field>
                          <Field label="담당자 연락처" required>
                            <Input name={prefix + 'ContactPhone'} value={form[prefix + 'ContactPhone'] ?? ''} onChange={onChange} placeholder="010-0000-0000" inputMode="numeric" />
                          </Field>
                        </div>
                      </div>
                    )}
                    <div className="flex justify-end">
                      <Button type="button" onClick={closeDetails}>확인</Button>
                    </div>
                  </div>
                </details>
                {prefix !== 'delivery' && (
                   <details className="group relative mt-2 rounded-xl border border-slate-200 bg-white">
                     <summary className={`flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-950 group-open:rounded-b-none [&::-webkit-details-marker]:hidden ${FOCUS}`}>
                       <span aria-hidden="true" className="absolute -left-[34px] top-5 size-3 rounded-full border-2 border-indigo-500 bg-white" />
                       <span className="absolute -left-11 top-9 w-10 text-center text-[10px] leading-tight text-indigo-800 tabular-nums">
                         {segmentDistances[index] === null ? '—' : <>약<br />{segmentDistances[index].toFixed(1)} km</>}
                       </span>
                       <span>{label} → {places[index + 1][1]}</span>
                       <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-200 bg-white px-3 py-2">
                         <span aria-hidden="true" className="group-open:rotate-180">⌄</span>
                         상세 정보
                       </span>
                     </summary>
                     <div className="space-y-4 border-t border-indigo-100 p-4">
                       <div className="flex flex-wrap items-center justify-between gap-2">
                         <h3 className="font-semibold text-slate-900">상차 품목</h3>
                         <Button type="button" variant="outline" onClick={() => addCargo(prefix)}>+ 품목 추가</Button>
                       </div>
                       <p className="text-sm text-slate-600">{label}에서 실을 화물</p>
                       {index === 0 && <div className="grid gap-4 sm:grid-cols-2">
                         <div className="min-w-0">
                           <p id={`cargo-type-label-${prefix}`} className="mb-1.5 text-sm font-medium text-slate-700">대표 화물 종류 <span className="text-rose-600">*</span></p>
                           <Dropdown id={`cargo-type-${prefix}`} labelledBy={`cargo-type-label-${prefix}`} value={form.cargoType} onChange={pick('cargoType')} options={CARGO_TYPES}
                             buttonClassName={CARGO_SELECT_BUTTON} />
                         </div>
                         {form.cargoType === 'OTHER' && (
                           <Field label="화물 설명" required>
                             <Input name="cargoDescription" value={form.cargoDescription} onChange={onChange}
                               required onInvalid={revealInvalidField} placeholder="예) 행사 전시 장비" />
                           </Field>
                         )}
                         <div>
                           <p id={`cargo-temperature-label-${prefix}`} className="mb-1.5 text-sm font-medium text-slate-700">운송 온도 <span className="text-rose-600">*</span></p>
                           <Dropdown id={`cargo-temperature-${prefix}`} labelledBy={`cargo-temperature-label-${prefix}`}
                             value={form.cargoTemperature} onChange={pick('cargoTemperature')} options={TEMPERATURE_OPTIONS}
                             buttonClassName={CARGO_SELECT_BUTTON} />
                         </div>
                       </div>}
                       {cargoItems.filter((item) => item.from === prefix).map((item, cargoIndex) => (
                         <div key={item.id} className="relative">
                         <details open className="group/cargo rounded-lg border border-slate-200">
                           <summary className={`flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden ${FOCUS}`}>
                             <span>화물 {cargoIndex + 1}{item.name.trim() && ` · ${item.name.trim()}`}</span>
                             <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                               className="size-4 shrink-0 transition-transform group-open/cargo:rotate-180 motion-reduce:transition-none">
                               <path d="m6 9 6 6 6-6" />
                             </svg>
                           </summary>
                           <div className="space-y-3 border-t border-slate-200 p-4">
                           <div className="grid gap-4 sm:grid-cols-2">
                             <Field label="화물명" required>
                               <Input value={item.name} maxLength={150} onChange={(e) => changeCargo(item.id, 'name', e.target.value)} placeholder="예) 모터 부품" required onInvalid={revealInvalidField} />
                             </Field>
                             <Field label="포장 방법" required>
                               <select className={`w-full ${CARGO_SELECT_BUTTON}`} value={item.packaging} onChange={(e) => changeCargo(item.id, 'packaging', e.target.value)} required onInvalid={revealInvalidField}>
                                 {PACKAGING_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                               </select>
                             </Field>
                             <Field label={`포장 수량 (${packagingCountUnit(item.packaging)})`} required>
                               <Input type="number" min="1" step="1" value={item.quantity} onChange={(e) => changeCargo(item.id, 'quantity', e.target.value)} required onInvalid={revealInvalidField} />
                             </Field>
                             <Field label="총 무게 (kg)" required>
                               <Input type="number" min="0.01" step="0.01" value={item.weight} onChange={(e) => changeCargo(item.id, 'weight', e.target.value)} required onInvalid={revealInvalidField} />
                             </Field>
                           </div>
                           </div>
                         </details>
                         <button type="button" aria-label={`화물 ${cargoIndex + 1} 삭제`} title="품목 삭제"
                           className={`absolute right-0 top-0 grid size-6 translate-x-1/3 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-base leading-none text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 ${FOCUS}`}
                           onClick={() => setCargoItems((items) => items.filter(({ id }) => id !== item.id))}>×</button>
                         </div>
                       ))}
                       <div className="space-y-3 border-t border-slate-200 pt-4">
                         <h3 className="font-semibold text-slate-900">하차 품목</h3>
                         <p className="text-sm text-slate-600">{places[index + 1][1]}에서 내릴 화물</p>
                         {places[index + 1][0] !== 'delivery' && plannedUnloads.some((visit) => visit.id === places[index + 1][0] && visit.available > 0) ? (
                           <div className="space-y-2">
                             <p className="text-sm text-slate-600">내릴 수량을 입력하세요. 0이면 이곳에서 내리지 않아요.</p>
                             {plannedUnloads.filter((visit) => visit.id === places[index + 1][0] && visit.available > 0).map(({ id, item, available, quantity }) => (
                               <Field key={item.id} label={`${item.name} · ${places.find(([placeId]) => placeId === item.from)?.[1]}에서 상차 (최대 ${available} ${packagingCountUnit(item.packaging)})`}>
                                 <Input type="number" min="0" max={available} step="1" value={quantity || ''} placeholder="0"
                                   onChange={(event) => changeCargo(item.id, 'unloads', {
                                     ...item.unloads,
                                     [id]: Math.min(available, Math.max(0, Math.floor(Number(event.target.value) || 0))),
                                   })} />
                               </Field>
                             ))}
                           </div>
                         ) : (
                           <UnloadItems items={plannedUnloads.filter((visit) => visit.id === places[index + 1][0] && visit.quantity > 0)
                             .map((visit) => ({ ...visit, id: visit.item.id }))} />
                         )}
                       </div>
                       <div className="flex justify-end">
                         <Button type="button" onClick={closeDetails}>확인</Button>
                       </div>
                     </div>
                   </details>
                )}
              </div>
            ))}
            {roundTrip && (
              <div className="relative pl-11">
                <span aria-hidden="true" className="absolute -top-6 left-4 h-12 w-0.5 bg-indigo-200" />
                <span aria-hidden="true" className="absolute left-0 top-3 grid size-8 place-items-center rounded-full bg-slate-900 text-white">↩</span>
                <details className="group rounded-xl border border-slate-200 bg-white">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-4 py-3 focus-visible:outline-2 focus-visible:outline-indigo-600 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-slate-900">복귀지 · 처음 상차지</span>
                      <span className="block break-words text-sm text-slate-600">{form.pickupAddress || '처음 상차지 주소를 선택해 주세요'}</span>
                    </span>
                    <span className="inline-flex h-10 w-24 shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700">
                      <span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span>
                      상세 정보
                    </span>
                  </summary>
                  <div className="space-y-3 border-t border-slate-100 p-4">
                    <p className="text-sm text-slate-600">처음 상차지로 돌아와요. 상차지 정보를 변경하면 복귀지에도 자동으로 반영돼요.</p>
                    <div className="flex flex-col gap-4 rounded-lg bg-slate-100 px-4 py-4 text-sm text-slate-900 xl:flex-row xl:items-center">
                      <span className="shrink-0 font-semibold xl:border-r xl:border-slate-300 xl:pr-5">복귀지</span>
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-semibold">{form.pickupAddress || '처음 상차지 주소를 선택해 주세요'}</p>
                        {form.pickupDetailAddress && <p className="mt-1 break-words text-slate-600">{form.pickupDetailAddress}</p>}
                      </div>
                      <p className="break-words xl:border-l xl:border-slate-300 xl:pl-5">
                        <span className="text-slate-600">담당자 </span>
                        {form.pickupContactName || '이름 미입력'} · {form.pickupContactPhone || '연락처 미입력'}
                      </p>
                      <p className="flex shrink-0 items-center gap-2 text-slate-600">
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
                        </svg>
                        처음 상차지 정보와 자동 연동
                      </p>
                    </div>
                    <ReturnCargoEditor places={places.slice(1)} enabled={returnCargoEnabled} setEnabled={setReturnCargoEnabled} items={returnCargoItems} setItems={setReturnCargoItems} />
                  </div>
                </details>
              </div>
            )}
              <div className="relative pl-11">
                <span aria-hidden="true" className="absolute -top-6 left-4 h-12 w-0.5 bg-indigo-200" />
                <span aria-hidden="true" className="absolute left-0 top-3 grid size-8 place-items-center rounded-full bg-indigo-100 text-indigo-700">
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 11h16v9H4zM9 15h6M12 3v5m-3-2 3 3 3-3" />
                  </svg>
                </span>
                <DeliverySummary places={places} unloads={plannedUnloads} returns={roundTrip && returnCargoEnabled ? returnCargoItems : []} />
              </div>
            </div>
            {addressSearchError && <Alert>{addressSearchError}</Alert>}
            <div className="grid gap-4 sm:grid-cols-3">
              {!(autoDistance > 0) && (
                <Field label="전체 거리 (km)" hint="구간 거리를 계산할 수 없으면 직접 입력해 주세요.">
                  <Input name="distanceKm" type="number" min="0.1" step="0.1" value={form.distanceKm} onChange={onChange} placeholder="예) 35" />
                </Field>
              )}
            </div>
            <Button type="button" variant="outline" className="self-start" disabled={stopIds.length >= MAX_STOPS}
              onClick={addStop}>
              <span aria-hidden="true">+</span> 경유지 추가
            </Button>
          </Step>

          <Step n="2" title="어떤 차로 보내나요?">
            <div className="grid gap-4 border-b border-slate-200 pb-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="text-sm font-semibold">모집 기사 수</p>
                <CountStepper label="모집 기사 수" value={vehicleCount} min={1} max={100} onChange={changeVehicleCount} unit="명" />
                {vehicleCount > 1 && <p className="text-xs text-slate-600">입력한 전체 화물을 포장 수량 기준으로 균등 배분해요. 남는 수량은 앞 차량부터 나누며, 배분 후 차량별 적재 한도를 확인해요.</p>}
              </div>
              <div className="space-y-2">
                <p className="text-sm font-semibold">회사 제공 가능 차량</p>
                <CountStepper label="회사 제공 가능 차량" value={providedCount} min={0} max={vehicleCount > 1 ? 0 : 1}
                  onChange={setProvidedCount} unit="대" prefix="최대 " />
                <p className="text-xs text-slate-500">{vehicleCount > 1 ? '여러 대 요청의 회사 차량 제공은 준비 중이에요. 지금은 기사 차량으로 모집해요.' : '회사에서 제공할 수 있는 최대 대수예요. 고정 할당이 아닙니다.'}</p>
              </div>
            </div>
            <Segment label="필요 차종" value={form.requiredVehicleType} onChange={pick('requiredVehicleType')} options={VEHICLE_OPTIONS} className="[&>p]:text-sm [&>p]:font-medium" />
            <div>
              <p id="tonnage-label" className="text-sm font-medium text-slate-700">필요 톤수</p>
              <div role="radiogroup" aria-labelledby="tonnage-label" className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-10">
                {TONNAGES.map((t) => {
                  const on = form.requiredTonnage === t
                  return (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => pick('requiredTonnage')(t)}
                      className={`h-11 rounded-lg text-[15px] font-semibold tabular-nums transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'bg-slate-900 text-white' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
                    >
                      {t}톤
                    </button>
                  )
                })}
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900">
              <input type="checkbox" checked={sharedLoad} onChange={(event) => setSharedLoad(event.target.checked)}
                className={`size-4 accent-indigo-700 ${FOCUS}`} />
              다른 화물과 함께 운송 허용
            </label>
          </Step>

          <Step n="3" title="언제 보내나요?">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="상차 희망 시각" required><Input name="pickupAt" type="datetime-local" value={form.pickupAt} onChange={onChange} required /></Field>
              <Field label="도착 기한"><Input name="deliveryDueAt" type="datetime-local" value={form.deliveryDueAt} onChange={onChange} /></Field>
            </div>
            <Field label="결제 방식" required>
              <select className={`w-full ${CARGO_SELECT_BUTTON}`} name="paymentMethod" value={form.paymentMethod} onChange={onChange} required>
                <option value="">결제 방식 선택</option>
                {PAYMENT_METHODS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
            <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <input type="checkbox" checked={form.excludedCargoConfirmed} required
                onChange={(event) => pick('excludedCargoConfirmed')(event.target.checked)} className="mt-0.5 size-4 shrink-0 accent-indigo-700" />
              위험물·유해화학물질, 무진동 차량이 필요한 정밀 장비, 해외 운송 화물이 아닙니다.
            </label>
            <Field label="요청 사항" hint={`${form.notes.length}/500`}><Textarea name="notes" maxLength={500} value={form.notes} onChange={onChange} placeholder="예) 지게차 하차 가능, 도착 30분 전 연락 부탁드립니다." /></Field>
          </Step>
        </div>

        {/* 예상 운송비: PC 오른쪽 고정 */}
        <div className="hidden lg:sticky lg:top-8 lg:block lg:self-start">
          <Sheet bodyClassName="px-5 py-5">
            <p className="text-[14px] font-semibold text-slate-700">예상 운송비</p>
            <p className="mt-1 text-[32px] font-bold leading-tight tabular-nums text-slate-900">{fee ? won(fee.total * vehicleCount) : '-'}</p>
            {vehicleCount > 1 && <p className="mt-2 text-sm text-slate-600">{vehicleCount}대 합계 · 1대당 {fee ? won(fee.total) : '-'}<br />아래 요금 항목은 1대 기준이에요.</p>}
            {feeRows && (
              <dl className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-[14px]">
                {feeRows.map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <dt className="text-slate-600">{k}</dt>
                    <dd className={`tabular-nums ${v ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>{won(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="mt-4 text-[13px] leading-relaxed text-slate-600">등록할 때 서버에서 같은 공식으로 다시 계산해요. 100원 단위 올림, 추가 요금 없음.</p>
            <Button type="submit" size="lg" className="mt-5 h-12 w-full text-[16px]" disabled={loading}>{loading ? '등록 중…' : '이 내용으로 요청 등록'}</Button>
          </Sheet>
        </div>

        {/* 예상 운송비: 휴대폰·태블릿 아래 고정 바 */}
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="mx-auto flex max-w-6xl items-center gap-4">
            <div className="shrink-0">
              <p className="text-[12px] text-slate-600">예상 운송비</p>
              <p className="text-[20px] font-bold leading-tight tabular-nums text-slate-900">{fee ? won(fee.total * vehicleCount) : '-'}</p>
              {vehicleCount > 1 && <p className="text-xs text-slate-600">{vehicleCount}대 합계 · 1대당 {fee ? won(fee.total) : '-'}</p>}
            </div>
            <Button type="submit" size="lg" className="h-12 flex-1 text-[16px]" disabled={loading}>{loading ? '등록 중…' : '요청 등록'}</Button>
          </div>
        </div>
      </form>
    </>
  )
}

/** 질문형 단계 판: 왼쪽 번호 + 제목 */
function DeliverySummary({ places, unloads, returns }) {
  const deliveries = unloads.filter((row) => row.quantity > 0)
  const collections = returns.filter((row) => row.name.trim())
  const weight = (rows) => rows.reduce((sum, row) => sum + (Number(row.weight) || 0), 0)
  const kg = (value) => `${value.toLocaleString('ko-KR', { maximumFractionDigits: 2 })} kg`
  const groups = places.slice(1).map(([id, label]) => ({
    id, label, rows: deliveries.filter((row) => row.id === id).map((row) => ({ ...row, key: row.item.id })),
  })).filter((group) => group.rows.length)
  if (collections.length) groups.push({ id: 'return', label: '복귀지', rows: collections.map((row) => ({
    ...row, key: row.id, note: `${places.find(([id]) => id === row.place)?.[1] || '최종 하차지'}에서 회수`,
  })) })
  return (
    <section aria-labelledby="unload-list-title" className="space-y-5 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 id="unload-list-title" className="font-bold text-slate-900">하차 및 회수 내역</h3><p className="mt-1 text-sm text-slate-600">장소별로 내릴 화물과 복귀 시 회수할 물품을 확인하세요.</p></div>
        <span className="rounded-md border border-indigo-100 bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-950">납품 품목 {deliveries.length}건 · 회수 품목 {collections.length}건</span>
      </div>
      {groups.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">표시할 하차 화물이 없어요.</p>}
      {groups.map((group) => (
        <div key={group.id} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-2 font-semibold text-slate-900"><span aria-hidden="true" className="size-2 rounded-full bg-indigo-700" />{group.label}{group.id === 'return' && <span className="rounded border border-indigo-100 bg-indigo-50 px-2 py-0.5 text-xs text-indigo-800">회수 물품 하차</span>}</h4>
            <span className="font-semibold tabular-nums text-slate-900">{kg(weight(group.rows))}</span>
          </div>
          {group.id === 'return' && <p className="text-sm text-slate-600">처음 상차지에서 회수 물품을 내려요.</p>}
          <div className="overflow-hidden rounded-lg border border-slate-200">
            <table className="hidden w-full table-fixed text-left text-sm sm:table">
              <caption className="sr-only">{group.label} 하차 품목</caption>
              <thead className="bg-slate-100 text-slate-700"><tr><th className="w-[44%] px-4 py-2 font-medium">품목</th><th className="px-3 py-2 font-medium">포장</th><th className="px-3 py-2 text-right font-medium">수량</th><th className="px-4 py-2 text-right font-medium">총무게</th></tr></thead>
              <tbody className="divide-y divide-slate-200">{group.rows.map((row) => (
                <tr key={row.key}><td className="break-words px-4 py-2 font-medium text-slate-900">{row.name}{row.note && <span className="mt-1 block text-xs font-normal text-slate-600">{row.note}</span>}</td><td className="px-3 py-2 text-slate-600">{PACKAGING_TYPES.find((option) => option.value === row.packaging)?.label || '미선택'}</td><td className="px-3 py-2 text-right tabular-nums text-slate-600">{row.quantity ? `${Number(row.quantity).toLocaleString()}${packagingCountUnit(row.packaging)}` : '미입력'}</td><td className="px-4 py-2 text-right tabular-nums text-slate-900">{row.weight ? kg(Number(row.weight)) : '미입력'}</td></tr>
              ))}</tbody>
            </table>
            <div className="divide-y divide-slate-200 sm:hidden">{group.rows.map((row) => <div key={row.key} className="space-y-1 p-3 text-sm"><p className="break-words font-semibold">{row.name}</p>{row.note && <p className="text-xs text-slate-600">{row.note}</p>}<p className="text-slate-600">{PACKAGING_TYPES.find((option) => option.value === row.packaging)?.label || '포장 미선택'} · {row.quantity || '수량 미입력'}{row.quantity ? packagingCountUnit(row.packaging) : ''} · {row.weight ? kg(Number(row.weight)) : '무게 미입력'}</p></div>)}</div>
          </div>
        </div>
      ))}
      <div className="grid gap-4 rounded-lg bg-indigo-50 p-4 sm:grid-cols-2">
        <p className="flex flex-wrap items-center gap-3 text-sm font-semibold text-slate-700">납품 화물 <strong className="text-xl tabular-nums text-slate-900">{kg(weight(deliveries))}</strong></p>
        <p className="flex flex-wrap items-center gap-3 text-sm font-semibold text-slate-700 sm:border-l sm:border-indigo-200 sm:pl-4">회수 물품 <strong className="text-xl tabular-nums text-slate-900">{kg(weight(collections))}</strong></p>
      </div>
    </section>
  )
}

function ReturnCargoEditor({ places, enabled, setEnabled, items, setItems }) {
  const change = (id, field, value) => setItems((previous) => previous.map((item) => item.id === id ? { ...item, [field]: value } : item))
  const add = () => {
    setItems((previous) => [...previous, { id: Math.max(-1, ...previous.map((item) => item.id)) + 1, place: 'delivery', name: '', packaging: '', quantity: '', weight: '' }])
  }
  return (
    <section className="mt-5 space-y-4 border-t border-slate-200 pt-5" aria-label="회수 품목">
      <div className="rounded-lg border border-indigo-100 bg-indigo-50 p-4">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold text-indigo-950">
          <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} className={`size-4 accent-indigo-700 ${FOCUS}`} />
          돌아올 때 회수할 물품이 있어요
        </label>
        <p className="mt-1 text-sm text-slate-600">빈 팔레트, 반품, 회사 비품 등을 싣고 처음 상차지로 돌아와요.</p>
      </div>
      {enabled ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h3 className="font-semibold text-slate-900">회수 품목</h3><p className="mt-1 text-sm text-slate-600">어디서 무엇을 회수하나요? 하차지는 복귀지로 고정돼요.</p></div>
            <Button type="button" variant="outline" onClick={add}>+ 회수 품목 추가</Button>
          </div>
          {items.map((item, index) => (
            <div key={item.id} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2">
                <h4 className="text-sm font-semibold text-slate-900">회수 품목 {index + 1}</h4>
                {items.length > 1 && <Button type="button" variant="outline" aria-label={`회수 품목 ${index + 1} 삭제`} onClick={() => setItems((previous) => previous.filter((row) => row.id !== item.id))}>삭제</Button>}
              </div>
              <div className="grid gap-4 p-4 sm:grid-cols-2">
                <Field label="회수 장소">
                  <select className={`w-full ${CARGO_SELECT_BUTTON}`} value={places.some(([id]) => id === item.place) ? item.place : 'delivery'} onChange={(event) => change(item.id, 'place', event.target.value)}>
                    {places.map(([id, label]) => <option key={id} value={id}>{id === 'delivery' ? '최종 납품지' : label}</option>)}
                  </select>
                </Field>
                <Field label="품목명"><Input value={item.name} onChange={(event) => change(item.id, 'name', event.target.value)} placeholder="예) 빈 팔레트, 반품 상자, 회사 비품" maxLength={150} /></Field>
                <Field label="포장 형태">
                  <select className={`w-full ${CARGO_SELECT_BUTTON}`} value={item.packaging} onChange={(event) => change(item.id, 'packaging', event.target.value)}>
                    <option value="">포장 형태 선택</option>
                    {PACKAGING_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="수량"><Input type="number" min="1" step="1" value={item.quantity} onChange={(event) => change(item.id, 'quantity', event.target.value)} placeholder="예) 10" /></Field>
                  <Field label="총 무게 (kg)"><Input type="number" min="0.01" step="0.01" value={item.weight} onChange={(event) => change(item.id, 'weight', event.target.value)} placeholder="예) 150" /></Field>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : <p className="text-sm text-slate-600">회수할 물품이 없으면 빈차로 복귀해요.</p>}
      <div className="flex justify-end">
        <Button type="button" onClick={closeDetails}>확인</Button>
      </div>
    </section>
  )
}

function Step({ n, title, action, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white px-5 py-5 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex items-center gap-3 text-[17px] font-bold text-slate-900">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-slate-900 text-[13px] font-bold tabular-nums text-white" aria-hidden="true">{n}</span>
          {title}
        </h2>
        {action}
      </div>
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  )
}

/** 복사해 온 요청 → 폼 값 (날짜는 지났을 테니 비움, 품목은 목록에 있는 코드만) */
function fromCopy(c) {
  const str = (v) => (v == null ? '' : String(v))
  const cargo = CARGO_TYPES.find((t) => t.value === c.cargoType)?.value ?? CARGO_TYPES[0].value
  const ton = c.requiredTonnage == null ? '1' : String(Number(c.requiredTonnage))
  return {
    ...EMPTY,
    pickupAddress: str(c.pickupAddress), deliveryAddress: str(c.deliveryAddress),
    pickupDetailAddress: str(c.pickupDetailAddress), deliveryDetailAddress: str(c.deliveryDetailAddress),
    pickupContactName: str(c.pickupContactName), pickupContactPhone: str(c.pickupContactPhone),
    deliveryContactName: str(c.deliveryContactName), deliveryContactPhone: str(c.deliveryContactPhone),
    cargoType: cargo, cargoDescription: str(c.cargoDescription), cargoTemperature: str(c.cargoTemperature),
    requiredVehicleType: str(c.requiredVehicleType),
    requiredTonnage: ton, distanceKm: str(c.distanceKm), notes: str(c.notes).slice(0, 500),
  }
}
