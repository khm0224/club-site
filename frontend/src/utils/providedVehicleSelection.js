export const DEFER_VEHICLE = 'DEFER_VEHICLE'

export function providedVehicleSummary(rows, vehicleNumber) {
  const provided = rows.find(row => row.vehicleNumber === vehicleNumber)
  return !provided ? '기사 차량 이용' : provided.plate ? `회사 차량 제공 · ${provided.plate}`
    : provided.deferVehicleSelection ? '회사 차량 제공 · 배차 시 지정 (등록 시 예약 안 함)' : '회사 차량 제공 · 차량 선택 필요'
}

export function providedRowsForCount(rows = [], count) {
  return Array.from({ length: count }, (_, index) => rows[index] ?? {
    vehicleNumber: '', vehicleId: null, deferVehicleSelection: false, vehicleProvisionType: 'COMPANY_PROVIDED',
  })
}

export function setProvidedVehicle(rows, index, key, value, vehicles) {
  return rows.map((row, i) => {
    if (i !== index) return row
    if (key !== 'vehicleId') return { ...row, [key]: key === 'vehicleNumber' ? Number(value) : value }
    const deferred = value === DEFER_VEHICLE
    const id = !value || deferred ? null : Number(value)
    return { ...row, vehicleId: id, deferVehicleSelection: deferred,
      plate: vehicles.find(vehicle => vehicle.id === id)?.plate }
  })
}

export function providedRowsError(rows, plans = [], vehicles = []) {
  if (rows.some(row => !plans.some(plan => plan.vehicleNumber === row.vehicleNumber))) return '회사 차량을 제공할 운송 계획을 선택해 주세요.'
  if (new Set(rows.map(row => row.vehicleNumber)).size !== rows.length) return '운송 계획을 중복 없이 선택해 주세요.'
  if (rows.some(row => !row.vehicleId && !row.deferVehicleSelection)) return '회사 차량을 선택하거나 ‘나중에 지정’을 직접 선택해 주세요.'
  if (rows.some(row => row.vehicleId && (row.deferVehicleSelection || !vehicles.some(v => v.id === row.vehicleId && v.selectable)))) return '선택한 차량을 현재 조건과 일정에 사용할 수 없어요. 차량을 다시 선택해 주세요.'
  const ids = rows.flatMap(row => row.vehicleId ? [row.vehicleId] : [])
  return new Set(ids).size === ids.length ? '' : '같은 회사 차량을 중복으로 선택할 수 없어요.'
}

export function providedRegistrationError(count, rows, availability, selection, selectionKey) {
  if (!count) return ''
  if (!availability) return '회사 차량의 사용 가능 여부를 확인 중이에요. 조회가 끝난 뒤 등록해 주세요.'
  if (availability.error) return '회사 차량 조회에 실패했어요. 다시 조회한 뒤 등록해 주세요.'
  if (availability.count < count) return '제공할 대수보다 사용 가능한 회사 차량이 적어요. 차량이나 제공 대수를 다시 확인해 주세요.'
  if (rows.length !== count || rows.some(row => !row.vehicleNumber)) return '회사 차량을 제공할 운송 계획을 선택해 주세요.'
  if (rows.some(row => !row.vehicleId && !row.deferVehicleSelection)) return '회사 차량을 선택하거나 ‘나중에 지정’을 직접 선택해 주세요.'
  if (selection?.key !== selectionKey) return '조건이 변경됐어요. 제공 차량의 선택 내용을 다시 확인해 주세요.'
  return selection.error || ''
}
