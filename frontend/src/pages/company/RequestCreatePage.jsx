import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { createRequest, getRegistrationQuote, getRoadDistance } from '../../api/requestApi'
import { getAvailableCompanyVehicles } from '../../api/companyVehicleApi'
import { errorMessage } from '../../api/axios'
import { AppTitle, Loading } from '../../components/common/ui'
import CargoPanel from '../../components/company/request-form/CargoPanel'
import RoutePanel from '../../components/company/request-form/RoutePanel'
import ProvidedVehiclePicker from '../../components/company/request-form/ProvidedVehiclePicker'
import StepCard from '../../components/company/request-form/StepCard'
import { ConfirmStep, ProvidedStep, ScheduleStep, VehicleStep } from '../../components/company/request-form/StepBodies'
import { recruitmentPhase, urgentSurchargeOf } from '../../utils/recruitment'
import { MobileFeeBar, QuoteSide } from '../../components/company/request-form/QuotePanel'
import { Key, Notice } from '../../components/company/request-form/formParts'
import RequestMapPreview from '../../components/dev/RequestMapPreview'
import { VerifyRequired } from '../../components/verification/VerifyParts'
import { needsReverify, useLayoutMe } from '../../components/verification/useLayoutMe'
import { unloadPlan, vehicleAdvice } from '../../utils/cargoPlan'
import { CARGO_TYPES, orNull, phoneFormat } from '../../utils/format'
import { vehicleTypeForTemperature } from '../../utils/vehicleConditions'
import { loadKakaoMaps } from '../../utils/kakaoMaps'
import { restoreRequest } from '../../utils/requestCopy'
import { saveRecentAddresses } from '../../utils/recentAddress'
import { STEP_COUNT, STEP_TITLES, optionSummary, recommendedOption, sameOption, serverErrorStep, stepSummary, validateStep, vehicleOptionErrors } from '../../utils/requestSteps'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { providedRowsForCount } from '../../utils/providedVehicleSelection'
import useSchedulePreview from '../../components/company/request-form/useSchedulePreview'
import { loadPostcode } from '../../utils/postcode'
import { vehicleReturnPayload, setReturnSettings } from '../../utils/vehicleReturnSettings'
import useVehicleReturnPreview from '../../components/company/request-form/useVehicleReturnPreview'
import DemoFillButton from '../../demo/DemoFillButton'
import { demoRequestCopy, demoRequestSchedule } from '../../demo/demoFill'

// 누르는 순간의 시각 (화면 시계 now 는 10초마다라, 견적 만료 판단은 이걸로)
const clockNow = () => Date.now()

// 운송 요청 등록 — 입력이 바뀔 때마다 서버에 예상 요금을 물어봅니다(요금은 서버가 계산).
// 화면: 한 페이지 안의 6단계(어디서 어디로 / 무엇을 / 언제 / 차량 구성 / 기사 · 회사 차량 / 확인 · 등록)
//   [다음]은 그 단계만 검사해 칸 아래에 오류를 보이고, 통과하면 한 줄 요약으로 접고 다음 단계를 엶. 접힌 단계는 언제든 다시 열어 고침
//   PC 는 오른쪽 고정 판(단계 목록 · 예상 운송비 · 견적 상태 · 등록), 좁은 화면은 아래 고정 바
const EMPTY = {
  pickupAddress: '', pickupDetailAddress: '', pickupZonecode: '', pickupSido: '', pickupSigungu: '',
  deliveryAddress: '', deliveryDetailAddress: '', deliveryZonecode: '', deliverySido: '', deliverySigungu: '',
  pickupContactName: '', pickupContactPhone: '',
  deliveryContactName: '', deliveryContactPhone: '',
  cargoType: CARGO_TYPES[0].value, cargoDescription: '', cargoTemperature: '',
  requiredVehicleType: '', requiredTonnage: '1',
  distanceKm: '', pickupAt: '', deliveryAt: '', deliveryDueAt: '', notes: '',
  paymentMethod: '', excludedCargoConfirmed: false,
  // 이 건 이름 (선택, 40자). 서버 ShipmentCreateRequest.title — 기사 화면에도 보임
  title: '',
}
const MAX_STOPS = 1
const STEPS = Array.from({ length: STEP_COUNT }, (_, i) => i + 1)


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

const withItem = (set, n) => new Set(set).add(n)

// 견적을 물을 수 있을 만큼 입력됐는지 (경로 · 톤수 · 화물 줄 모두)
const quoteReady = (request) => !!request.routeId && !!request.pricing.requiredTonnage && request.cargoItems.length > 0
  && !request.cargoItems.some((item) => !item.name || !item.quantityUnit || !(item.quantity > 0) || !(item.weightKg > 0) || item.pickupSeq < 0)
// 보관하는 견적은 최근 6개만 (추천안 · 직접 정한 안 두 칸이 쓰는 것)
const keepRecent = (map) => Object.fromEntries(Object.entries(map).slice(-6))

/*
 * 견적 한 칸: key(견적 조건 JSON)가 바뀌거나 nonce 가 오르면 400ms 뒤 한 번 묻고 quotes[key] 에 보관 (실패면 { error })
 * 추천안 칸 + 직접 정한 안 칸 = 입력이 바뀔 때마다 최대 2번. 카드를 바꿔 골라도 key 는 그대로라 다시 묻지 않음
 */
function useQuoteSlot(key, nonce, setQuotes, setQuoteNotice) {
  useEffect(() => {
    if (!key) return
    const request = JSON.parse(key)
    if (!quoteReady(request)) return
    let active = true
    const t = setTimeout(async () => {
      try {
        const res = await getRegistrationQuote(request)
        if (active) {
          setQuotes((previous) => keepRecent({ ...previous, [key]: res.data }))
          setQuoteNotice('')
        }
      } catch (e) {
        if (active) setQuotes((previous) => keepRecent({ ...previous, [key]: { error: errorMessage(e, '견적을 조회하지 못했어요. 다시 조회해 주세요.') } }))
      }
    }, 400)
    return () => { active = false; clearTimeout(t) }
  }, [key, nonce, setQuotes, setQuoteNotice])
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
  const isDemo = !!location.state?.demo // 발표용 [시연 값 채우기]로 들어옴
  const [form, setForm] = useState(() => {
    const base = restored?.form ?? EMPTY
    return isDemo ? { ...base, ...demoRequestSchedule() } : base
  })
  // 견적 조건 JSON → 서버 견적(또는 { error }). 추천안 · 직접 정한 안 두 칸이 같이 씀
  const [quotes, setQuotes] = useState({})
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
  const [urgent, setUrgent] = useState(urgentSurchargeOf(copied))
  const [sharedLoad, setSharedLoad] = useState(copied?.loadType === 'SHARED_ALLOWED')
  const [coordinates, setCoordinates] = useState(() => restored?.coordinates ?? {})
  const places = [['pickup', '상차지'], ...stopIds.map((id, index) => [id, `경유지 ${index + 1}`]), ['delivery', '최종 목적지'], ...(roundTrip ? [['return', '복귀지 (출발지)']] : [])]
  const pointAddress = (prefix) => form[(prefix === 'return' ? 'pickup' : prefix) + 'Address']
  const routeAddresses = JSON.stringify(places.map(([prefix]) => pointAddress(prefix)))
  const routeKey = JSON.stringify({
    points: places.map(([prefix]) => coordinates[pointAddress(prefix)] ?? null),
    roundTrip,
  })
  const [roadDistance, setRoadDistance] = useState(null)
  const [distanceError, setDistanceError] = useState('')
  // 등록 때 견적이 없거나 서버가 견적 · 경로 충돌을 알리면 견적 상태 줄에 보일 문구 (새 견적이 오면 지움)
  // 서버 문구는 글자 그대로(문자열), 이 화면 문구는 { text, detail } 두 줄
  const [quoteNotice, setQuoteNotice] = useState('')
  const [refreshRoute, setRefreshRoute] = useState(0)
  const [now, setNow] = useState(Date.now)
  const autoUrgent = recruitmentPhase(form.pickupAt, now) === 'urgent'
  const matchedDistance = roadDistance?.key === routeKey && roadDistance.addressKey === routeAddresses ? roadDistance : null
  const segmentDistances = places.slice(1).map((_, i) => matchedDistance ? matchedDistance.segmentMeters[i] / 1000 : null)
  const autoDistance = matchedDistance ? Math.round(matchedDistance.distanceMeters / 100) / 10 : null
  const distanceKm = autoDistance
  // 견적 만료 · 긴급 여부를 보는 시계. 큰 화면이라 1초마다 다시 그리지 않고 10초마다 (누르는 순간의 판단은 Date.now() 로 바로)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000)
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
    setForm((previous) => ({ ...previous, distanceKm: '', ...(value ? {} : { deliveryDueAt: '' }) }))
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
  const reducedMotion = useReducedMotion()

  const onChange = (e) => {
    const { name, value } = e.target
    const isPhone = name.endsWith('ContactPhone')
    setForm((previous) => ({
      ...previous,
      [name]: isPhone ? phoneFormat(value) : value,
      ...(name === 'cargoTemperature' ? { requiredVehicleType: vehicleTypeForTemperature(previous.requiredVehicleType, value) } : {}),
    }))
  }
  // 버튼형 선택(드롭다운·선택 버튼)도 같은 onChange 로 보낸다
  const pick = (name) => (value) => onChange({ target: { name, value } })

  // ── 차량 구성: 추천안 · 직접 정한 안 ──
  // mine = 직접 정하기 설정(모집 대수 · 톤수 · 차종 — 원래 칸 그대로). 카드를 골라도 mine 은 바뀌지 않음
  // choice: null(아직 안 고름 → 추천안이 있으면 추천안) · 'recommended' · 'mine'. 불러온 요청은 그때 고른 값이라 'mine'
  const [choice, setChoice] = useState(copied ? 'mine' : null)
  const [refetch, setRefetch] = useState({ recommended: 0, mine: 0 }) // 만료된 카드를 고를 때 그 칸만 한 번 더 묻기
  const mine = { count: vehicleCount, tonnage: form.requiredTonnage, vehicleType: form.requiredVehicleType }
  const planCtx = { cargoItems: activeCargoItems, stopIds, roundTrip, temperature: form.cargoTemperature }
  // 1대 기준 추천 (cargoPlan.vehicleAdvice 4가지) → 추천안. 25톤으로도 안 되면 추천안 없음(안내만)
  const baseAdvice = vehicleAdvice(activeCargoItems, stopIds, 1, form.cargoTemperature, { roundTrip })
  const recommended = recommendedOption(baseAdvice, form.requiredVehicleType)
  const same = sameOption(recommended, mine)
  const useRecommended = !!recommended && choice !== 'mine'
  const vehicle = useRecommended ? recommended : mine // 지금 쓰는 안: 견적 · 제공 차량 · 검사 · 등록 모두 이것 기준
  const optionName = useRecommended ? '추천안' : '직접 정한 안'
  // 직접 정한 안으로 실을 수 없으면 견적·등록은 막되, 안을 선택해서 수정할 수 있음
  const mineProblems = vehicleOptionErrors(mine, planCtx)
  // 추천값에서 수정하면 추천 구성 전체에 변경값을 반영해 직접안으로 전환한다.
  const applyMine = (option) => {
    changeVehicleCount(option.count)
    setForm((previous) => ({ ...previous, requiredTonnage: option.tonnage,
      requiredVehicleType: vehicleTypeForTemperature(option.vehicleType, previous.cargoTemperature) }))
  }
  const editMine = (field) => (value) => {
    const base = useRecommended ? recommended : mine
    if (String(base[field]) === String(value)) return
    applyMine({ ...base, [field]: value })
    setChoice('mine')
    setQuoteNotice('')
  }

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

  // 견적 조건: 경로 · 화물은 같고 요금 조건(대수 · 톤수 · 차종)만 안마다 다름
  const quoteCargo = activeCargoItems.map((item) => {
      const ids = ['pickup', ...stopIds, 'delivery', ...(roundTrip ? ['return'] : [])]
      return {
        name: item.name.trim(), quantityUnit: item.packaging || null,
        quantity: Number(item.quantity), weightKg: Number(item.weight), pickupSeq: ids.indexOf(item.from),
        unloads: unloadPlan(item,stopIds,{ roundTrip })
          .filter((visit) => visit.id !== 'delivery' && visit.quantity > 0)
          .map((visit) => ({ stopSeq: ids.indexOf(visit.id), quantity: visit.quantity })),
      }
    })
  const keyOf = (option) => JSON.stringify({
    routeId: matchedDistance?.routeId,
    pricing: {
      requiredTonnage: orNull(option.tonnage),
      requiredVehicleType: orNull(option.vehicleType),
      cargoTemperature: orNull(form.cargoTemperature),
      fragile: false, urgent, vehicleCount: option.count,
    },
    cargoItems: quoteCargo,
  })
  const mineKey = keyOf(mine)
  const recommendedKey = recommended ? keyOf(recommended) : null
  const quoteKey = useRecommended ? recommendedKey : mineKey
  // 묻는 칸: 추천안 + (추천안과 다르고 실을 수 있는) 직접 정한 안
  useQuoteSlot(recommendedKey, refetch.recommended, setQuotes, setQuoteNotice)
  useQuoteSlot(same || mineProblems.length ? null : mineKey, refetch.mine, setQuotes, setQuoteNotice)
  const quoteEntry = quotes[quoteKey] ?? null
  const currentQuote = quoteEntry && !quoteEntry.error ? quoteEntry : null
  const quoteError = quoteEntry?.error ?? ''
  // 카드 한 장의 견적 상태: ok · expired · error · loading(묻는 중) · waiting(입력 전) · none(묻지 않음)
  const cardQuote = (key, asked) => {
    const entry = key ? quotes[key] : null
    if (!key || !asked) return { state: 'none' }
    if (entry?.error) return { state: 'error' }
    if (entry) return { state: Date.parse(entry.expiresAt) > now ? 'ok' : 'expired', quote: entry }
    return { state: quoteReady(JSON.parse(key)) ? 'loading' : 'waiting' }
  }
  const chooseOption = (kind) => {
    setChoice(kind)
    setQuoteNotice('')
    // 보관한 견적이 만료됐으면 그 카드만 한 번 더 묻기 (그동안 "견적 조회 중…")
    const key = kind === 'recommended' ? recommendedKey : mineKey
    const entry = quotes[key]
    if (entry && !entry.error && Date.parse(entry.expiresAt) <= clockNow()) {
      setQuotes((previous) => { const next = { ...previous }; delete next[key]; return next })
      setRefetch((previous) => ({ ...previous, [kind]: previous[kind] + 1 }))
    }
  }
  const timing = useSchedulePreview({ routeId: matchedDistance?.routeId, quoteId: currentQuote?.quoteId || null,
    pickupAt: form.pickupAt || null, stopTimes: stopIds.map(id => form[id + 'ScheduledAt'] || null), deliveryAt: null })
  const providedCount = Math.min(requestedProvidedCount, vehicle.count)
  const providedRows = providedRowsForCount(providedSelection?.rows, providedCount)
  const returnEstimates = useVehicleReturnPreview({ quoteId: currentQuote?.quoteId, pickupAt: form.pickupAt || null,
    stopTimes: stopIds.map(id => form[id + 'ScheduledAt'] || null), deliveryAt: form.deliveryAt || null,
    rows: providedRows, pickupAddress: form.pickupAddress })
  const reservationDueAt = [form.deliveryDueAt, ...providedRows.map((row, index) => row.returnSettings?.manualReturnDueAt || returnEstimates[index]?.minimumAt)].filter(Boolean).sort().at(-1)
  const providedConditions = { pickupAt: form.pickupAt || null, deliveryAt: form.deliveryAt || timing.data?.delivery?.value || null, deliveryDueAt: reservationDueAt || null,
    tripType: roundTrip ? 'ROUND_TRIP' : 'ONE_WAY', requiredTonnage: Number(vehicle.tonnage),
    requiredVehicleType: orNull(vehicle.vehicleType), cargoTemperature: orNull(form.cargoTemperature), requiresLift: false }
  const availabilityKey = JSON.stringify(providedConditions)
  const availability = vehicleAvailability?.key === availabilityKey && vehicleAvailability.refresh === availabilityRefresh
    ? vehicleAvailability : null
  const maxProvidedCount = Math.min(vehicle.count, availability?.count ?? 0)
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
  const changeReturnSettings = (index, patch) => setProvidedSelection(previous => ({
    ...previous,
    // 주소·조건 변경으로 필요한 차량 재확인 상태를 반납 입력 때문에 해제하지 않는다.
    rows: setReturnSettings(providedRowsForCount(previous?.rows, providedCount), index, patch),
  }))
  const providedNeedsConfirmation = !!providedSelection?.rows.length && providedSelection.key !== providedSelectionKey
  const expiredQuote = currentQuote && new Date(currentQuote.expiresAt).getTime() <= now
  const fee = distanceKm > 0 && currentQuote && !expiredQuote ? currentQuote.fee : null
  const reloadQuote = () => {
    setRoadDistance(null)
    setQuotes({})
    setQuoteNotice('')
    setRefreshRoute((previous) => previous + 1)
  }

  // 서버가 보관하는 견적 ID와 금액을 받아 등록 때 그대로 확정합니다 (지금 쓰는 안의 견적 = currentQuote, 위 useQuoteSlot)

  // ── 단계 ──────────────────────────────────────────────
  // completed: [다음]을 통과한 단계 (불러온 요청은 처음부터 채워진 단계). 그 뒤 값이 틀려지면 "다시 확인 필요"
  // shown: 오류를 보여 줄 단계 ([다음] · 등록을 눌러 본 단계). reached: 열어 본 가장 뒤 단계 (그 뒤는 잠김)
  // 불러온 요청: 모두 접고, 비워 둔 운송 일정(3단계)만 엶
  const [completed, setCompleted] = useState(() => new Set(copied ? [1, 2, 4, ...(copied.vehicleProvisionType === 'COMPANY_PROVIDED' ? [] : [5])] : []))
  const [openSteps, setOpenSteps] = useState(() => new Set([copied ? 3 : 1]))
  const [reached, setReached] = useState(copied ? STEP_COUNT : 1)
  const [shown, setShown] = useState(() => new Set())
  const [submitted, setSubmitted] = useState(false)
  const [serverError, setServerError] = useState(null) // { step, message } — 등록 후 서버 오류를 그 단계 안에
  const [focusRequest, setFocusRequest] = useState(null) // { step, key? , submit? } — 그린 뒤 포커스를 옮길 곳

  const stepCtx = {
    form, stopIds, cargoItems: activeCargoItems, roundTrip, coordinates, now, distanceKm, distanceError,
    vehicle, optionName, providedCount, providedRows, availability, providedSelection, providedSelectionKey,
    urgent: urgent || autoUrgent, sharedLoad, timing, returnEstimates,
  }
  const stepErrors = STEPS.map((n) => validateStep(n, stepCtx, { submit: submitted }))
  const statusOf = (n) => {
    if (n > reached && !openSteps.has(n)) return 'locked'
    const ok = !stepErrors[n - 1].length
    // 다시 확인 필요: 한 번 끝낸(완료) 단계가 나중에 틀려졌을 때만. 처음 [다음]에서 걸린 단계는 번호 그대로
    if (completed.has(n)) return ok ? 'done' : 'check'
    // 마지막 단계는 [다음]이 없어 채우면 바로 완료
    return n === STEP_COUNT && ok ? 'done' : 'todo'
  }
  const statuses = STEPS.map(statusOf)
  // 칸 아래 오류: 보여 줄 단계의 것만
  const errors = new Map(STEPS.flatMap((n) => (completed.has(n) || shown.has(n) ? stepErrors[n - 1] : [])).map((e) => [e.key, e.message]))
  const summaries = STEPS.map((n) => stepSummary(n, stepCtx))

  useEffect(() => {
    if (!focusRequest) return
    const frame = requestAnimationFrame(() => {
      let target = null
      let field = null
      if (focusRequest.submit) {
        target = [...document.querySelectorAll('[data-submit]')].find((el) => el.offsetParent !== null)
      } else if (focusRequest.quote) {
        target = [...document.querySelectorAll('[data-quote-reload]')].find((el) => el.offsetParent !== null)
      } else if (focusRequest.key) {
        field = document.querySelector(`[data-field="${CSS.escape(focusRequest.key)}"]`)
        target = field?.matches('input, select, textarea, button, [tabindex]') ? field : field?.querySelector('input, select, textarea, button')
      }
      target ??= document.querySelector(`[data-step-heading="${focusRequest.step}"]`)
      if (!target) return
      target.focus({ preventScroll: true })
      // 칸은 'nearest' + 폼의 scroll-margin(위: 휴대폰 머리 띠, 아래: 고정 운송비 바 + 오류 줄) → 칸과 그 아래 오류 줄이 두 띠 사이에 다 보임
      ;(field ?? target).scrollIntoView({ block: field ? 'nearest' : 'start', behavior: reducedMotion ? 'auto' : 'smooth' })
    })
    return () => cancelAnimationFrame(frame)
  }, [focusRequest, reducedMotion])

  const openStep = (n, focus) => {
    setOpenSteps((previous) => withItem(previous, n))
    setReached((previous) => Math.max(previous, n))
    if (focus) setFocusRequest({ step: n, ...focus })
  }
  const toggleStep = (n) => {
    if (openSteps.has(n)) {
      setOpenSteps((previous) => { const next = new Set(previous); next.delete(n); return next })
      // 다 채운 단계를 직접 접으면 [다음]과 같이 완료로 (틀린 채로 접으면 그대로 "입력 전")
      if (!stepErrors[n - 1].length) setCompleted((previous) => withItem(previous, n))
    } else openStep(n)
  }
  const goNext = (n) => {
    const errs = stepErrors[n - 1]
    if (errs.length) {
      setShown((previous) => withItem(previous, n))
      setFocusRequest({ step: n, key: errs[0].key })
      return
    }
    setCompleted((previous) => withItem(previous, n))
    // 다음 = 아직 끝나지 않은 다음 단계 (새 요청은 바로 다음, 불러온 요청은 비어 있는 단계로)
    const target = STEPS.find((m) => m > n && !(completed.has(m) && !stepErrors[m - 1].length))
    setOpenSteps((previous) => {
      const next = new Set(previous)
      next.delete(n)
      if (target) next.add(target)
      return next
    })
    if (target) {
      setReached((previous) => Math.max(previous, target))
      setFocusRequest({ step: target })
    } else {
      setFocusRequest({ step: n, submit: true })
    }
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setServerError(null)
    setQuoteNotice('')
    setSubmitted(true)
    // 1 ~ 6단계를 차례로 검사: 처음 틀린 단계를 열고 그 칸으로 (틀린 단계는 모두 칸 아래 오류를 보임)
    const all = STEPS.map((n) => validateStep(n, stepCtx, { submit: true }))
    const failing = STEPS.filter((n) => all[n - 1].length)
    if (failing.length) {
      setShown((previous) => new Set([...previous, ...failing]))
      openStep(failing[0], { key: all[failing[0] - 1][0].key })
      return
    }
    if (!fee || !currentQuote || Date.parse(currentQuote.expiresAt) <= clockNow()) {
      setQuoteNotice({ text: '유효한 견적이 필요해요.', detail: '견적을 다시 조회하고 금액을 확인해 주세요.' })
      setFocusRequest({ quote: true })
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
        scheduledAt: form[id + 'ScheduledAt'] || null,
      }
    })
    setLoading(true)
    try {
      const body = Object.fromEntries(Object.keys(EMPTY).map((key) => [key, orNull(form[key])]))
      body.title = orNull(form.title.trim())
      body.sourceShipmentId = copied?.shipmentId ?? null
      body.stops = stops
      body.tripType = roundTrip ? 'ROUND_TRIP' : 'ONE_WAY'
      // 화물은 전체 총량을 한 번만 보냅니다. 서버가 모집 수만큼 배분하여 같은 group_id로 저장합니다.
      // 차량 구성은 지금 쓰는 안(추천안 · 직접 정한 안) — 서버가 견적의 요금 조건과 같은지 확인함
      body.vehicleCount = vehicle.count
      body.requiredTonnage = orNull(vehicle.tonnage)
      body.requiredVehicleType = orNull(vehicle.vehicleType)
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
      body.providedVehicles = providedRows.map(({ vehicleNumber, vehicleId, vehicleProvisionType, deferVehicleSelection, returnSettings }) => ({ vehicleNumber, vehicleId, vehicleProvisionType, deferVehicleSelection,
        returnSettings: vehicleReturnPayload(returnSettings, form.pickupAddress) }))
      body.vehicleProvisionType = providedCount > 0 ? 'COMPANY_PROVIDED' : 'DRIVER_PROVIDED'
      const res = await createRequest(body)
      saveRecentAddresses(form.pickupAddress, form.deliveryAddress)
      // 요청한 수가 아닌 서버가 실제 생성한 요청 번호와 인원으로 등록 완료를 안내합니다.
      navigate(`/company/requests/${res.data.shipmentId}`, {
        replace: true,
        state: { registration: res.data },
      })
    } catch (err) {
      // 서버 문구를 보일 곳: 견적 · 경로 충돌 → 견적 상태 줄, 차량 예약 충돌 → 5단계(+ 다시 조회), 단계 문구 → 그 단계, 모르면 맨 위
      const message = errorMessage(err)
      const place = serverErrorStep(message)
      if (place?.kind === 'quote') {
        setQuoteNotice(message)
        setFocusRequest({ quote: true })
      } else if (place?.kind === 'step') {
        setServerError({ step: place.step, message })
        if (place.recheckVehicles) setAvailabilityRefresh((n) => n + 1)
        openStep(place.step, { step: place.step })
      } else {
        setError(message)
        window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })
      }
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
          skin="office"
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
          skin="office"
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
  // 견적 상태 한 줄 (오른쪽 판 · 4단계) + 아래 바의 짧은 상태
  // 견적 상태 (오른쪽 판 · 4단계): text = 사실, detail = 이유나 다음 할 일. 서버 문구는 그대로 text 에만
  const quoteState = quoteNotice ? { tone: 'error', ...(typeof quoteNotice === 'string' ? { text: quoteNotice } : quoteNotice), short: '견적 확인 필요' }
    : expiredQuote ? { tone: 'warn', text: '견적이 만료됐어요.', detail: '다시 조회한 금액을 확인해 주세요.', short: '견적 만료' }
    : quoteError ? { tone: 'error', text: quoteError, short: '견적 확인 필요' }
    : fee ? { tone: 'ok', text: <>견적은 <Key>{new Date(currentQuote.expiresAt).toLocaleTimeString('ko-KR')}</Key>까지 유효해요.</>, detail: '등록하면 같은 거리와 운임으로 확정돼요.', short: '' }
    : !useRecommended && baseAdvice && mineProblems.length ? { tone: 'idle', text: '직접 정한 안으로는 실을 수 없어서 견적을 조회하지 않았어요.', detail: '추천안을 고르거나 직접 정하기 설정을 바꿔 주세요.', short: '견적 확인 필요' }
    : { tone: 'idle', text: '주소와 화물·차량 조건을 입력하면 차량별 견적을 조회해요.', short: '견적 확인 필요' }

  const stepProps = (n) => ({
    n, title: STEP_TITLES[n - 1], status: statuses[n - 1], open: openSteps.has(n) && statuses[n - 1] !== 'locked',
    summary: summaries[n - 1], onToggle: () => toggleStep(n), onNext: () => goNext(n), last: n === STEP_COUNT,
    footer: serverError?.step === n ? <Notice tone="error" role="alert">{serverError.message}</Notice> : null,
  })

  return (
    <>
      <AppTitle title="운송 요청" desc="등록하면 조건이 맞는 기사님이 확인하고 수락해요. 예상 운송비는 입력하는 대로 바로 바뀌어요."
        right={<DemoFillButton onClick={() => navigate('/company/requests/new', { state: { copy: demoRequestCopy(), demo: true } })} />} />
      {/* 이 페이지만: 포커스로 옮겨 가는 칸 · 단계 머리의 scroll-margin
          위 = 휴대폰 머리 띠(56px, lg 미만) + 여유, 아래 = 고정 운송비 바(약 76px, xl 미만) + 칸 아래 오류 줄(2줄) + 여유 */}
      <form onSubmit={onSubmit} noValidate className="grid gap-4 pb-28 xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-6 xl:pb-0
        [&_[data-field]]:scroll-mt-20 [&_[data-field]]:scroll-mb-40 [&_[data-step-heading]]:scroll-mt-20
        lg:[&_[data-field]]:scroll-mt-6 lg:[&_[data-step-heading]]:scroll-mt-6 xl:[&_[data-field]]:scroll-mb-6">

        <div className="min-w-0 space-y-4">
          {error && <Notice tone="error" role="alert">{error}</Notice>}
          {/* 불러온 요청: 다시 정할 것(일정 · 동의)이 있는 할 일 안내 — 이 화면에서 하나뿐인 info 판 */}
          {isDemo && (
            <Notice tone="info" role="status" detail={<>내용을 확인한 뒤 <Key>등록</Key>을 눌러 주세요.</>}>
              시연 값을 채웠어요.
            </Notice>
          )}
          {copied && !isDemo && (
            <Notice tone="info" role="status"
              detail={<><Key>운송 일정 · 경유 예정 시각</Key>을 새로 정하고, <Key>제외 화물 안내</Key>에 다시 동의해 주세요.</>}>
              요청번호 <Key>{copied.shipmentId}</Key>의 내용을 불러왔어요.
            </Notice>
          )}

          <StepCard {...stepProps(1)}>
            <RoutePanel
              headerAction={import.meta.env.DEV && <RequestMapPreview form={form} places={places} coordinates={coordinates} />}
              form={form} onChange={onChange} places={places} segmentDistances={segmentDistances} autoDistance={autoDistance} distanceError={distanceError} multipleVehicles={vehicle.count > 1}
              roundTrip={roundTrip} onRoundTripChange={changeTripType}
              addressSearchLoading={addressSearchLoading} addressSearchError={addressSearchError} onSearchAddress={searchAddress}
              canAddStop={stopIds.length < MAX_STOPS} onAddStop={addStop} onRemoveStop={removeStop}
              errors={errors} onRetryDistance={reloadQuote}
            />
          </StepCard>

          <StepCard {...stepProps(2)}>
            <CargoPanel
              form={form} onChange={onChange} onPick={pick} cargoItems={activeCargoItems} stopIds={stopIds} places={places} roundTrip={roundTrip}
              onChangeCargo={changeCargo} onAddCargo={addCargo}
              onRemoveCargo={(id) => setCargoItems((items) => items.filter((item) => item.id !== id))}
              errors={errors}
            />
          </StepCard>

          <StepCard {...stepProps(3)}>
            <ScheduleStep form={form} onChange={onChange} stopIds={stopIds} roundTrip={roundTrip} urgent={urgent} autoUrgent={autoUrgent} onUrgent={setUrgent} errors={errors} timing={timing} onReloadTiming={reloadQuote} />
          </StepCard>

          <StepCard {...stepProps(4)}>
            <VehicleStep form={form} mine={mine} recommended={recommended} useRecommended={useRecommended} baseAdvice={baseAdvice}
              mineProblems={new Map(mineProblems.map((e) => [e.key, e.message]))}
              cards={{ recommended: cardQuote(recommendedKey, true), mine: cardQuote(mineKey, !mineProblems.length) }}
              onChoose={chooseOption}
              onMineCount={editMine('count')} onMineTonnage={editMine('tonnage')} onMineType={editMine('vehicleType')}
              sharedLoad={sharedLoad} onSharedLoad={setSharedLoad}
              errors={errors} quote={currentQuote} fee={fee} roundTrip={roundTrip} providedRows={providedRows}
              quoteState={quoteState} onReloadQuote={reloadQuote} />
          </StepCard>

          <StepCard {...stepProps(5)}>
            <ProvidedStep form={form} vehicleCount={vehicle.count} providedCount={providedCount} maxProvidedCount={maxProvidedCount}
              onProvidedCount={setProvidedCount} availability={availability} onRecheck={() => setAvailabilityRefresh((n) => n + 1)} errors={errors}
              picker={providedCount > 0 && <ProvidedVehiclePicker key={providedSelectionKey}
                count={providedCount} plans={currentQuote?.vehicles} conditions={providedConditions}
                pickupAddress={form.pickupAddress} onReturnChange={changeReturnSettings} returnEstimates={returnEstimates}
                rows={providedRows} needsConfirmation={providedNeedsConfirmation} selectionError={providedSelection?.error}
                selectionKey={providedSelectionKey} onChange={setProvidedSelection} />} />
          </StepCard>

          <StepCard {...stepProps(6)}>
            <ConfirmStep form={form} onChange={onChange} onPick={pick} errors={errors} summaries={summaries.slice(0, 5)} providedRows={providedRows} returnEstimates={returnEstimates} />
          </StepCard>
        </div>

        <QuoteSide steps={STEPS.map((n) => ({ n, title: STEP_TITLES[n - 1], status: statuses[n - 1], open: openSteps.has(n) && statuses[n - 1] !== 'locked' }))}
          onGo={(n) => openStep(n, { step: n })} fee={fee} feeRows={feeRows} vehicleCount={vehicle.count} optionLine={fee ? optionSummary(optionName, vehicle, form.cargoTemperature) : null}
          quoteState={quoteState} onReload={reloadQuote} loading={loading} />
        <MobileFeeBar fee={fee} vehicleCount={vehicle.count} quoteState={quoteState} onReload={reloadQuote} loading={loading} />
      </form>
    </>
  )
}
