import { useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { createRequest, getRegistrationQuote, getRoadDistance } from '../../api/requestApi'
import { getAvailableCompanyVehicles } from '../../api/companyVehicleApi'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Button, Field, FOCUS, Input, Loading, Segment, Sheet, Textarea } from '../../components/common/ui'
import CargoPanel from '../../components/company/request-form/CargoPanel'
import RoutePanel from '../../components/company/request-form/RoutePanel'
import ProvidedVehiclePicker from '../../components/company/request-form/ProvidedVehiclePicker'
import RequestMapPreview from '../../components/dev/RequestMapPreview'
import { VerifyRequired } from '../../components/verification/VerifyParts'
import { needsReverify, useLayoutMe } from '../../components/verification/useLayoutMe'
import { unloadPlan, vehicleAdvice } from '../../utils/cargoPlan'
import { CARGO_TYPES, PAYMENT_METHODS, TONNAGES, VEHICLE_TYPES, num, orNull, phoneFormat, vehicleLabel, won } from '../../utils/format'
import { loadKakaoMaps } from '../../utils/kakaoMaps'
import { restoreRequest } from '../../utils/requestCopy'
import { saveRecentAddresses } from '../../utils/recentAddress'
import { providedRegistrationError, providedRowsForCount, providedVehicleSummary } from '../../utils/providedVehicleSelection'

// 운송 요청 등록 — 입력이 바뀔 때마다 서버에 예상 요금을 물어봅니다(요금은 서버가 계산).
// 화면: 질문형 4단계(어디서 어디로 / 무엇을 싣고 내리나 / 어떤 차로 / 언제) + 오른쪽 고정 예상 운송비 (design.md 4.4)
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
// datetime-local 의 min 값: 지금 + n분 (yyyy-MM-ddTHH:mm, 이 브라우저 시간대)
const localMin = (plusMinutes) => {
  const d = new Date(Date.now() + plusMinutes * 60000)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
const VEHICLE_OPTIONS = [{ value: '', label: '무관' }, ...VEHICLE_TYPES]
const MAX_STOPS = 1

// −/+ 버튼: 흰 바탕 테두리형, 누를 수 없으면 공통 비활성 모양(slate-200 바탕 · slate-600 글자, design.md 2.1 · 3.5)
const STEPPER_BUTTON = `size-8 rounded-md bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 disabled:ring-0 disabled:hover:bg-slate-200 ${FOCUS}`

function CountStepper({ label, value, min, max, onChange, unit, prefix = '' }) {
  return (
    <div role="group" aria-label={label} className="flex h-11 items-center justify-between rounded-lg border border-slate-300 px-2">
      <button type="button" aria-label={label + ' 줄이기'} disabled={value <= min} onClick={() => onChange(value - 1)}
        className={STEPPER_BUTTON}>−</button>
      <output className="font-semibold tabular-nums">{prefix}{value}{unit}</output>
      <button type="button" aria-label={label + ' 늘리기'} disabled={value >= max} onClick={() => onChange(value + 1)}
        className={STEPPER_BUTTON}>+</button>
    </div>
  )
}

/*
 * 3번 칸 맨 위 차량 추천 (cargoPlan.vehicleAdvice). 입력마다 읽히지 않게 role 없는 문단.
 * tonnage · split 일 때만 [추천대로 채우기], 25톤으로도 안 되는 두 경우는 안내만
 */
function VehicleAdvice({ advice, onApply }) {
  if (!advice) return null
  let title
  let detail = null
  if (advice.kind === 'tonnage') {
    title = `추천: ${advice.tonnage}톤 이상${advice.vehicleType ? ` · ${vehicleLabel(advice.vehicleType)}` : ''}`
    detail = `1대에 실리는 최대 무게 ${num(advice.kg)} kg 기준이에요. 부피가 크면 한 단계 큰 차를 골라 주세요.`
  } else if (advice.kind === 'split') {
    title = `1대에 다 실을 수 없어요. ${advice.count}대 이상으로 나눠 주세요.`
  } else if (advice.kind === 'unsplittable') {
    title = '1대에 실을 수 없는 화물이 있어요. 화물을 나눠 따로 등록해 주세요.'
  } else {
    title = '25톤을 넘어요. 화물을 나눠 따로 등록해 주세요.'
  }
  const canApply = advice.kind === 'tonnage' || advice.kind === 'split'
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-l-2 border-slate-900 pl-3">
      <div className="min-w-0">
        <p className="text-[15px] font-semibold text-slate-900 tabular-nums">{title}</p>
        {detail && <p className="mt-0.5 text-[13px] text-slate-600 tabular-nums">{detail}</p>}
      </div>
      {canApply && <Button type="button" variant="outline" size="sm" onClick={onApply}>추천대로 채우기</Button>}
    </div>
  )
}
// 결제 방식 선택 (4번 칸)
const CARGO_SELECT_BUTTON = 'h-11 rounded-lg border border-slate-500 bg-white px-3.5 text-sm text-slate-900 focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-600'

let postcodeScript

async function findCoordinates(address) {
  const maps = await loadKakaoMaps()
  const { Geocoder, Status } = maps.services
  return new Promise((resolve) => {
    new Geocoder().addressSearch(address, (results, status) => {
      const result = results?.[0]
      resolve(status === Status.OK && result ? { lat: Number(result.y), lng: Number(result.x) } : null)
    })
  })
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
  const [restored] = useState(() => copied ? restoreRequest(copied, EMPTY) : null)
  const [form, setForm] = useState(() => restored?.form ?? EMPTY)
  const [storedFee, setFee] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [addressSearchLoading, setAddressSearchLoading] = useState(false)
  const [addressSearchError, setAddressSearchError] = useState('')
  const [stopIds, setStopIds] = useState(() => restored?.stopIds ?? [])
  const nextCargoId = useRef(restored?.cargoItems.length ?? 1)
  const [cargoItems, setCargoItems] = useState(() => restored?.cargoItems ?? [{
    id: 0, from: 'pickup', name: '', packaging: copied?.cargoPackagingType ?? '',
    quantity: copied?.cargoQuantity ?? '', weight: copied?.cargoWeightKg ?? '',
  }])
  const addCargo = (from) => {
    const id = nextCargoId.current++
    setCargoItems((items) => [...items, { id, from, returnsToOrigin: from === 'delivery', name: '', packaging: '', quantity: '', weight: '' }])
  }
  const changeCargo = (id, field, value) => {
    setCargoItems((items) => items.map((item) => {
      if (item.id !== id) return item
      const updated = { ...item, [field]: value }
      if (field === 'from') {
        updated.returnsToOrigin = value === 'delivery' || (value !== 'pickup' && !!item.returnsToOrigin)
        updated.unloads = {}
      }
      if (field === 'returnsToOrigin') updated.unloads = {}
      // 싣는 곳이 바뀌면 그 지점 뒤의 경유지 하차만 남깁니다.
      if (field === 'quantity' || field === 'unloads' || field === 'from') {
        updated.unloads = Object.fromEntries(unloadPlan(updated, stopIds, { roundTrip })
          .filter((visit) => visit.id !== 'delivery' && visit.id !== 'return' && visit.quantity > 0)
          .map((visit) => [visit.id, visit.quantity]))
      }
      return updated
    }))
  }
  const [roundTrip, setRoundTrip] = useState(restored?.roundTrip ?? false)
  // 왕복을 해제해도 회수 입력은 보존하되 계산·전송에서는 제외합니다.
  const activeCargoItems = cargoItems.filter((item) => roundTrip || (!item.returnsToOrigin && item.from !== 'delivery'))
  // 긴급: (기본 + 거리 + 톤수)의 20% 할증 + 기사 목록 맨 위 (서버가 계산 · 정렬)
  const [urgent, setUrgent] = useState(copied?.urgent ?? false)
  const urgentNoteId = useId()
  const [sharedLoad, setSharedLoad] = useState(copied?.loadType === 'SHARED_ALLOWED')
  const [coordinates, setCoordinates] = useState(() => restored?.coordinates ?? {})
  const places = [['pickup', '상차지'], ...stopIds.map((id, index) => [id, `경유지 ${index + 1}`]), ['delivery', '최종 목적지'], ...(roundTrip ? [['return', '복귀지 (출발지)']] : [])]
  const plannedUnloads = activeCargoItems.filter((item) => item.name.trim()).flatMap((item) =>
    unloadPlan(item, stopIds, { roundTrip }).map((visit) => ({
      ...visit, item, name: item.name, packaging: item.packaging,
      weight: item.weight && visit.quantity > 0
        ? Number((Number(item.weight) * visit.quantity / Number(item.quantity)).toFixed(2)) : '',
    })),
  )
  const pointAddress = (prefix) => form[(prefix === 'return' ? 'pickup' : prefix) + 'Address']
  const routeAddresses = JSON.stringify(places.map(([prefix]) => pointAddress(prefix)))
  const routeKey = JSON.stringify({
    points: places.map(([prefix]) => coordinates[pointAddress(prefix)] ?? null),
    roundTrip,
  })
  const [roadDistance, setRoadDistance] = useState(null)
  const [distanceError, setDistanceError] = useState('')
  const [quoteError, setQuoteError] = useState('')
  const [refreshRoute, setRefreshRoute] = useState(0)
  const [now, setNow] = useState(Date.now)
  const matchedDistance = roadDistance?.key === routeKey && roadDistance.addressKey === routeAddresses ? roadDistance : null
  const segmentDistances = places.slice(1).map((_, i) => matchedDistance ? matchedDistance.segmentMeters[i] / 1000 : null)
  const autoDistance = matchedDistance ? Math.round(matchedDistance.distanceMeters / 100) / 10 : null
  const distanceKm = autoDistance
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    let active = true
    for (const address of new Set(JSON.parse(routeAddresses).filter(Boolean))) {
      if (coordinates[address]) continue
      findCoordinates(address).then((point) => {
        if (active && point) setCoordinates((previous) => ({ ...previous, [address]: point }))
      }).catch(() => {})
    }
    return () => { active = false }
  }, [routeAddresses, coordinates])
  useEffect(() => {
    let active = true
    const request = JSON.parse(routeKey)
    const timer = setTimeout(async () => {
      setDistanceError('')
      if (request.points.some((p) => !p)) return
      try {
        const addresses = JSON.parse(routeAddresses)
        const response = await getRoadDistance({ addresses: request.roundTrip ? addresses.slice(0, -1) : addresses, roundTrip: request.roundTrip, sourceShipmentId: copied?.shipmentId })
        if (active) setRoadDistance({ ...response.data, key: routeKey, addressKey: routeAddresses })
      } catch (e) {
        if (active) setDistanceError(errorMessage(e, '도로 거리를 조회하지 못했어요.'))
      }
    }, 400)
    return () => { active = false; clearTimeout(timer) }
  }, [routeKey, routeAddresses, copied?.shipmentId, refreshRoute])
  const [vehicleCount, setVehicleCount] = useState(1)
  const [requestedProvidedCount, setProvidedCount] = useState(() => copied?.vehicleProvisionType === 'COMPANY_PROVIDED' ? 1 : 0)
  const [vehicleAvailability, setVehicleAvailability] = useState(null)
  const [availabilityRefresh, setAvailabilityRefresh] = useState(0)
  const [providedSelection, setProvidedSelection] = useState(null)

  const changeVehicleCount = (count) => {
    setVehicleCount(count)
    setProvidedCount((previous) => Math.min(previous, count))
  }
  const nextStopId = useRef((restored?.stopIds.length ?? 0) + 1)
  const changeTripType = (value) => {
    setRoundTrip(value)
    setForm((previous) => ({ ...previous, distanceKm: '' }))
  }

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

  // 차량 추천: 1대가 실어야 하는 최대 무게 기준. 자동으로 덮어쓰지 않고 [추천대로 채우기]를 눌렀을 때만 바꿉니다.
  const advice = vehicleAdvice(activeCargoItems, stopIds, vehicleCount, form.cargoTemperature, { roundTrip })
  const applyAdvice = () => {
    if (advice.kind === 'split') changeVehicleCount(advice.count)
    pick('requiredTonnage')(advice.tonnage)
    // 차종은 지금 값이 온도에 안 맞을 때만 (냉장은 냉동탑차도 가능)
    const current = form.requiredVehicleType
    if (advice.vehicleType === 'REFRIGERATED' && current !== 'REFRIGERATED' && current !== 'FREEZER') pick('requiredVehicleType')('REFRIGERATED')
    if (advice.vehicleType === 'FREEZER' && current !== 'FREEZER') pick('requiredVehicleType')('FREEZER')
  }
  const tonnageShort = advice !== null && advice.kg > Number(form.requiredTonnage) * 1000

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

  const quoteKey = JSON.stringify({
    routeId: matchedDistance?.routeId,
    pricing: {
      requiredTonnage: orNull(form.requiredTonnage),
      requiredVehicleType: orNull(form.requiredVehicleType),
      cargoTemperature: orNull(form.cargoTemperature),
      fragile: false, urgent, vehicleCount,
    },
    cargoItems: activeCargoItems.map((item) => {
      const ids = ['pickup', ...stopIds, 'delivery', ...(roundTrip ? ['return'] : [])]
      return {
        name: item.name.trim(), quantityUnit: item.packaging || null,
        quantity: Number(item.quantity), weightKg: Number(item.weight), pickupSeq: ids.indexOf(item.from),
        unloads: unloadPlan(item,stopIds,{ roundTrip })
          .filter((visit) => visit.id !== 'delivery' && visit.quantity > 0)
          .map((visit) => ({ stopSeq: ids.indexOf(visit.id), quantity: visit.quantity })),
      }
    }),
  })
  const currentQuote = storedFee?.key === quoteKey ? storedFee : null
  const providedConditions = { pickupAt: form.pickupAt || null, deliveryAt: null, deliveryDueAt: form.deliveryDueAt || null,
    tripType: roundTrip ? 'ROUND_TRIP' : 'ONE_WAY', requiredTonnage: Number(form.requiredTonnage),
    requiredVehicleType: orNull(form.requiredVehicleType), requiresLift: false }
  const availabilityKey = JSON.stringify(providedConditions)
  const availability = vehicleAvailability?.key === availabilityKey && vehicleAvailability.refresh === availabilityRefresh
    ? vehicleAvailability : null
  const maxProvidedCount = Math.min(vehicleCount, availability?.count ?? 0)
  const providedCount = Math.min(requestedProvidedCount, vehicleCount)
  useEffect(() => {
    const request = JSON.parse(availabilityKey)
    if (!request.pickupAt) return
    let active = true
    getAvailableCompanyVehicles(request).then(({ data }) => {
      if (!active) return
      setVehicleAvailability({ key: availabilityKey, refresh: availabilityRefresh, count: data.length })
    }).catch(e => {
      if (!active) return
      setVehicleAvailability({ key: availabilityKey, refresh: availabilityRefresh, count: 0, error: errorMessage(e) })
    })
    return () => { active = false }
  }, [availabilityKey, availabilityRefresh])
  const providedSelectionKey = JSON.stringify([quoteKey, providedCount, providedConditions, availabilityRefresh])
  const providedRows = providedRowsForCount(providedSelection?.rows, providedCount)
  const providedNeedsConfirmation = !!providedSelection?.rows.length && providedSelection.key !== providedSelectionKey
  const expiredQuote = currentQuote && new Date(currentQuote.expiresAt).getTime() <= now
  const fee = distanceKm > 0 && currentQuote && !expiredQuote ? currentQuote.fee : null
  const reloadQuote = () => {
    setRoadDistance(null)
    setFee(null)
    setQuoteError('')
    setRefreshRoute((previous) => previous + 1)
  }

  // 서버가 보관하는 견적 ID와 금액을 함께 받아 등록 때 그대로 확정합니다.
  useEffect(() => {
    let active = true
    const request = JSON.parse(quoteKey)
    if (!request.routeId || !request.pricing.requiredTonnage) return
    if (!request.cargoItems.length || request.cargoItems.some((item) => !item.name || !item.quantityUnit
      || !(item.quantity > 0) || !(item.weightKg > 0) || item.pickupSeq < 0)) return
    const t = setTimeout(async () => {
      try {
        const res = await getRegistrationQuote(request)
        if (active) {
          setFee({ ...res.data, key: quoteKey })
          setQuoteError('')
        }
      } catch (e) {
        if (active) {
          setFee(null)
          setQuoteError(errorMessage(e, '견적을 조회하지 못했어요. 다시 조회해 주세요.'))
        }
      }
    }, 400)
    return () => { active = false; clearTimeout(t) }
  }, [quoteKey])

  const onSubmit = async (e) => {
    e.preventDefault()
    const providedError = providedRegistrationError(providedCount, providedRows, availability, providedSelection, providedSelectionKey)
    if (providedError) {
      setError(providedError)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setError('')
    // 1번(상차지) → 하차지 순서로 먼저 확인. 브라우저 기본 검증은 읽기 전용인 주소 칸을 건너뛰어서 아래 칸이 먼저 걸렸음 (noValidate + 직접 호출)
    const fail = (message) => { setError(message); window.scrollTo({ top: 0, behavior: 'smooth' }) }
    if (!form.pickupAddress) return fail('상차지 주소를 검색해서 선택해 주세요.')
    if (!form.pickupContactName.trim() || !PHONE_RE.test(form.pickupContactPhone)) return fail('상차지 담당자 이름과 연락처 11자리를 입력해 주세요.')
    if (!form.deliveryAddress) return fail('하차지 주소를 검색해서 선택해 주세요.')
    if (!form.deliveryContactName.trim() || !PHONE_RE.test(form.deliveryContactPhone)) return fail('최종 하차지 담당자 이름과 연락처 11자리를 입력해 주세요.')
    // 서버(DB chk_shipment_pickup_lead)와 같은 기준: 상차는 지금부터 1시간 이후
    if (form.pickupAt && new Date(form.pickupAt).getTime() < now + 3600000) return fail('상차 희망 시각은 지금부터 1시간 이후로 골라 주세요.')
    // 나머지 칸(화물 · 시각 · 결제 · 동의)은 브라우저 검증이 화면 위에서 아래 순서로 첫 빈 칸을 알려 줌
    if (!e.currentTarget.reportValidity()) return
    if (!(distanceKm > 0)) {
      setError(distanceError || '주소를 선택하고 도로 거리 조회가 완료될 때까지 기다려 주세요.')
      return
    }
    if (!fee || !currentQuote || Date.parse(currentQuote.expiresAt) <= now) {
      setError('유효한 견적이 필요해요. 견적을 다시 조회하고 금액을 확인해 주세요.')
      return
    }
    if (!form.deliveryContactName.trim() || !PHONE_RE.test(form.deliveryContactPhone)) {
      setError('최종 하차지 담당자 이름과 연락처 11자리를 입력해 주세요.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (!form.pickupContactName.trim() || !PHONE_RE.test(form.pickupContactPhone)) {
      setError('상차지 담당자 이름과 연락처 11자리를 입력해 주세요.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (!activeCargoItems.length || activeCargoItems.some((item) => !item.packaging || !item.name.trim()) || !form.cargoTemperature) {
      setError('화물명, 포장 형태와 운송 온도를 입력해 주세요.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (form.cargoType === 'OTHER' && !form.cargoDescription.trim()) {
      setError('품목이 기타인 경우 화물 설명을 입력해 주세요.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (vehicleCount > activeCargoItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0)) {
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
      !activeCargoItems.some((item) => item.from === id) &&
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
      body.sourceShipmentId = copied?.shipmentId ?? null
      body.stops = stops
      body.tripType = roundTrip ? 'ROUND_TRIP' : 'ONE_WAY'
      // 화물은 전체 총량을 한 번만 보냅니다. 서버가 모집 수만큼 배분하여 같은 group_id로 저장합니다.
      body.vehicleCount = vehicleCount
      // 최초 상차지는 0, 경유지는 전송 배열의 1부터 시작하는 순번을 사용합니다.
      // 최종 하차 수량과 경유지 작업 유형은 서버가 화물 계획에서 계산합니다.
      const routeIds = ['pickup', ...stopIds, 'delivery', ...(roundTrip ? ['return'] : [])]
      body.cargoItems = activeCargoItems.map((item) => ({
        name: item.name.trim(),
        quantityUnit: item.packaging,
        quantity: Number(item.quantity),
        weightKg: Number(item.weight),
        pickupSeq: routeIds.indexOf(item.from),
        unloads: unloadPlan(item, stopIds, { roundTrip })
          .filter((visit) => visit.id !== 'delivery' && visit.quantity > 0)
          .map((visit) => ({ stopSeq: routeIds.indexOf(visit.id), quantity: visit.quantity })),
      }))
      body.loadType = sharedLoad ? 'SHARED_ALLOWED' : 'EXCLUSIVE'
      body.urgent = urgent
      body.distanceKm = distanceKm
      body.quoteId = currentQuote.quoteId
      for (const prefix of ['pickup', 'delivery']) {
        const point = coordinates[form[prefix + 'Address']]
        if (point) {
          body[prefix + 'Lat'] = point.lat
          body[prefix + 'Lng'] = point.lng
        }
      }
      body.providedVehicleCount = providedCount
      body.providedVehicles = providedRows.map(({ vehicleNumber, vehicleId, vehicleProvisionType, deferVehicleSelection }) => ({ vehicleNumber, vehicleId, vehicleProvisionType, deferVehicleSelection }))
      body.vehicleProvisionType = providedCount > 0 ? 'COMPANY_PROVIDED' : 'DRIVER_PROVIDED'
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
  // 승인은 그대로인데 이름 · 연락처를 바꿔서 본인인증만 풀림 → 다시 할 때까지 등록 불가 (서버도 403)
  if (needsReverify(me)) {
    return (
      <>
        <AppTitle title="운송 요청" />
        <VerifyRequired
          title="본인인증을 다시 해야 운송 요청을 등록할 수 있어요"
          desc="이름이나 연락처가 바뀌어서 휴대폰 본인인증이 풀렸어요. 바뀐 번호로 다시 인증해 주세요."
          to="/company/verify"
        />
      </>
    )
  }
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
    ['경유 추가', fee.stopFee], ['긴급 추가', fee.urgentFee],
    // 할인은 빼는 금액이라 음수로. 0 이면 -0 이 "-0원"으로 찍히지 않게 0 그대로
    ['왕복 할인', fee.roundTripDiscount ? -fee.roundTripDiscount : 0],
  ]

  return (
    <>
      <AppTitle title="운송 요청" desc="등록하면 조건이 맞는 기사님이 확인하고 수락해요. 예상 운송비는 입력하는 대로 바로 바뀌어요." />
      <form onSubmit={onSubmit} noValidate className="grid gap-4 pb-24 xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-6 xl:pb-0">
        <div className="space-y-4">
          <Alert>{error}</Alert>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm">
            <p role="status" className="text-slate-700">
              {expiredQuote ? '견적이 만료됐어요. 다시 조회한 금액을 확인해 주세요.'
                : quoteError || (fee ? `견적 유효시간: ${new Date(currentQuote.expiresAt).toLocaleTimeString('ko-KR')}까지 · 등록 시 같은 거리와 운임으로 확정돼요.`
                  : '주소와 화물·차량 조건을 입력하면 차량별 견적을 조회해요.')}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={reloadQuote}>견적 다시 조회</Button>
          </div>
          {fee && currentQuote.vehicles?.length > 1 && (
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <p className="font-semibold text-slate-900">차량별 경로·예상 운송비</p>
              <p className="mt-1 text-sm text-slate-600">화물을 배분한 뒤 작업이 없는 경유지는 제외해요. 차량마다 거리와 운송비가 달라질 수 있어요.</p>
              <ol className="mt-3 divide-y divide-slate-200">
                {currentQuote.vehicles.map((vehicle) => (
                  <li key={vehicle.vehicleNumber} className="py-3 text-sm">
                    <div className="flex flex-wrap justify-between gap-2 font-semibold">
                      <span>{vehicle.vehicleNumber}번 차량 · {vehicle.distanceKm} km</span>
                      <span>{won(vehicle.fee.total)}</span>
                    </div>
                    <p className="mt-1 break-words text-slate-600" title={vehicle.addresses.join(' → ')}>
                      {['상차지', ...vehicle.stopIndexes.map((i) => `경유지 ${i+1}`), '최종 목적지', ...(roundTrip ? ['복귀지'] : [])].join(' → ')}
                    </p>
                    <p className="mt-1 text-slate-600">배정 {num(vehicle.quantity)}개 · {num(vehicle.weightKg)} kg / 최대 동시 적재 {num(vehicle.maxOnboardKg)} kg</p>
                    <p className="mt-1 font-semibold text-indigo-700">{providedVehicleSummary(providedRows, vehicle.vehicleNumber)}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {copied && (
            <p className="rounded-lg border border-indigo-200 bg-indigo-50 px-5 py-3 text-[14px] text-indigo-900" role="status">
              요청번호 {copied.shipmentId}의 내용을 불러왔어요. <b className="font-semibold">운송 일정과 경유 예정 시각을 새로 정하고, 제외 화물 안내에 다시 동의해 주세요.</b>
            </p>
          )}

          <Step n="1" title="어디서 어디로 보내나요?">
            <RoutePanel
              headerAction={import.meta.env.DEV && <RequestMapPreview form={form} places={places} coordinates={coordinates} />}
              form={form} onChange={onChange} places={places} segmentDistances={segmentDistances} autoDistance={autoDistance} distanceError={distanceError} multipleVehicles={vehicleCount > 1}
              roundTrip={roundTrip} onRoundTripChange={changeTripType}
              addressSearchLoading={addressSearchLoading} addressSearchError={addressSearchError} onSearchAddress={searchAddress}
              canAddStop={stopIds.length < MAX_STOPS} onAddStop={addStop} onRemoveStop={removeStop}
            />
          </Step>

          <Step n="2" title="무엇을 싣고 내리나요?">
            <CargoPanel
              form={form} onChange={onChange} onPick={pick} cargoItems={activeCargoItems} stopIds={stopIds} places={places} roundTrip={roundTrip}
              onChangeCargo={changeCargo} onAddCargo={addCargo}
              onRemoveCargo={(id) => setCargoItems((items) => items.filter((item) => item.id !== id))}
            />
          </Step>

          <Step n="3" title="어떤 차로 보내나요?">
            <VehicleAdvice advice={advice} onApply={applyAdvice} />
            <div className="grid gap-4 border-b border-slate-200 pb-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="text-sm font-semibold">모집 기사 수</p>
                <CountStepper label="모집 기사 수" value={vehicleCount} min={1} max={100} onChange={changeVehicleCount} unit="명" />
                {vehicleCount > 1 && (
                  <p className="text-[13px] text-slate-600">전체 화물을 포장 수량 기준으로 배분하고, 차량별 작업 경유지·거리·운임을 계산해요. 배분 후 차량별 적재 한도를 확인해요.</p>
                )}
              </div>
              <div className="space-y-2 sm:col-span-2 sm:col-start-1">
                <p className="text-sm font-semibold">회사 제공 차량</p>
                <div className="sm:w-[calc(50%-0.5rem)]">
                  <CountStepper label="회사 제공 차량" value={providedCount} min={0} max={maxProvidedCount}
                    onChange={setProvidedCount} unit="대" />
                </div>
                <p className="text-[13px] text-slate-600">{!form.pickupAt ? '운송 일정을 먼저 입력해 주세요. 사용 가능한 차량을 확인한 뒤 제공 대수를 선택할 수 있어요.'
                  : !availability ? '조건과 일정에 맞는 사용 가능 차량을 확인하고 있어요.'
                  : availability.error ? `차량 조회 실패: ${availability.error}`
                  : `현재 조건과 일정에 맞는 사용 가능 차량 ${availability.count}대 · 최대 ${maxProvidedCount}대 제공 가능해요. 미승인·정비 중·예약이 겹치는 차량은 제외돼요.`}</p>
                {form.pickupAt && <Button type="button" variant="outline" size="sm" onClick={() => setAvailabilityRefresh(n => n + 1)}>사용 가능 차량 다시 조회</Button>}
                <p className="text-[13px] text-slate-600">{providedCount}건은 회사 차량 제공, 나머지 {vehicleCount - providedCount}건은 기사 차량 이용으로 등록해요. 아래에서 제공할 운송 계획과 실제 차량을 선택해 주세요.</p>
                {providedCount > 0 && <ProvidedVehiclePicker key={providedSelectionKey}
                  count={providedCount} plans={currentQuote?.vehicles} conditions={providedConditions}
                  rows={providedRows} needsConfirmation={providedNeedsConfirmation} selectionError={providedSelection?.error}
                  selectionKey={providedSelectionKey} onChange={setProvidedSelection} />}
              </div>
            </div>
            {/* 6개라 좁은 화면에서는 3칸 × 2줄로 (한 radiogroup · 같은 방향키 동작), sm 부터 한 줄. 공통 Segment 는 그대로 */}
            <Segment label="필요 차종" value={form.requiredVehicleType} onChange={pick('requiredVehicleType')} options={VEHICLE_OPTIONS}
              className="[&>p]:text-sm [&>p]:font-medium [&>[role=radiogroup]]:grid-flow-row [&>[role=radiogroup]]:grid-cols-3 sm:[&>[role=radiogroup]]:grid-flow-col sm:[&>[role=radiogroup]]:grid-cols-none" />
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
              {/* 등록은 막지 않음 (서버가 400). 입력마다 읽히지 않게 role 없음 */}
              {tonnageShort && (
                <p className="mt-2 text-[13px] text-rose-700 tabular-nums">
                  선택한 {form.requiredTonnage}톤으로는 실을 수 없어요.{advice.kind === 'tonnage' && ` ${advice.tonnage}톤 이상을 골라 주세요.`}
                </p>
              )}
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900">
              <input type="checkbox" checked={sharedLoad} onChange={(event) => setSharedLoad(event.target.checked)}
                className={`size-4 accent-indigo-700 ${FOCUS}`} />
              다른 화물과 함께 운송 허용
            </label>
          </Step>

          <Step n="4" title="언제 보내나요?">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="상차 희망 시각" required><Input name="pickupAt" type="datetime-local" min={localMin(60)} value={form.pickupAt} onChange={onChange} required /></Field>
              <Field label={roundTrip ? '복귀 기한' : '도착 기한'}><Input name="deliveryDueAt" type="datetime-local" value={form.deliveryDueAt} onChange={onChange} /></Field>
            </div>
            {/* "다른 화물과 함께 운송 허용"과 같은 모양. 설명은 라벨 밖에 두고 aria-describedby 로 이어 이름은 "긴급 운송"만 */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-900">
                <input type="checkbox" checked={urgent} onChange={(event) => setUrgent(event.target.checked)} aria-describedby={urgentNoteId}
                  className={`size-4 accent-indigo-700 ${FOCUS}`} />
                긴급 운송
              </label>
              <p id={urgentNoteId} className="mt-1 pl-6 text-[13px] text-slate-600">기본 · 거리 · 톤수 요금의 20%가 더해지고, 기사님 목록 맨 위에 보여요.</p>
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
        <div className="hidden xl:sticky xl:top-8 xl:block xl:self-start">
          <Sheet bodyClassName="px-5 py-5">
            <p className="text-[14px] font-semibold text-slate-700">예상 운송비</p>
            <p className="mt-1 text-[32px] font-bold leading-tight tabular-nums text-slate-900">{fee ? won(fee.total) : '-'}</p>
            {vehicleCount > 1 && <p className="mt-2 text-sm text-slate-600">{vehicleCount}대 견적 합계<br />아래 요금 항목은 전체 차량 합계예요.</p>}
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
            <p className="mt-4 text-[13px] leading-relaxed text-slate-600">유효시간 안에는 서버가 보관한 견적의 거리·운임으로 등록해요. 조건이 바뀌거나 만료되면 새 견적을 확인해 주세요.</p>
            <Button type="submit" size="lg" className="mt-5 h-12 w-full text-[16px]" disabled={loading}>{loading ? '등록 중…' : '이 내용으로 요청 등록'}</Button>
          </Sheet>
        </div>

        {/* 예상 운송비: 휴대폰·태블릿 아래 고정 바 */}
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white px-4 py-3 xl:hidden">
          <div className="mx-auto flex max-w-6xl items-center gap-4">
            <div className="shrink-0">
              <p className="text-[12px] text-slate-600">예상 운송비</p>
              <p className="text-[20px] font-bold leading-tight tabular-nums text-slate-900">{fee ? won(fee.total) : '-'}</p>
              {vehicleCount > 1 && <p className="text-xs text-slate-600">{vehicleCount}대 차량별 견적 합계</p>}
            </div>
            <Button type="submit" size="lg" className="h-12 flex-1 text-[16px]" disabled={loading}>{loading ? '등록 중…' : '요청 등록'}</Button>
          </div>
        </div>
      </form>
    </>
  )
}

/** 질문형 단계 판: 왼쪽 번호 + 제목 */
function Step({ n, title, children }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white px-5 py-5 sm:px-6">
      <h2 className="flex items-center gap-3 text-[17px] font-bold text-slate-900">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-slate-900 text-[13px] font-bold tabular-nums text-white" aria-hidden="true">{n}</span>
        {title}
      </h2>
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  )
}
