import { phoneFormat } from './format.js'
import { vehicleTypeForTemperature } from './vehicleConditions.js'

// Copy one saved vehicle request; schedules and fresh consent must be entered again.
export function restoreRequest(c, empty) {
  const form = { ...empty }
  for (const key of Object.keys(empty)) {
    if (['pickupAt', 'deliveryAt', 'deliveryDueAt', 'distanceKm', 'excludedCargoConfirmed'].includes(key)) continue
    if (c[key] != null) form[key] = typeof empty[key] === 'boolean' ? c[key] : String(c[key])
  }
  if ('requiredVehicleType' in form) {
    form.requiredVehicleType = vehicleTypeForTemperature(form.requiredVehicleType, form.cargoTemperature)
  }
  const coordinates = {}
  const putPoint = (address, lat, lng) => {
    if (address && lat != null && lng != null && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)))
      coordinates[address] = { lat: Number(lat), lng: Number(lng) }
  }
  for (const prefix of ['pickup', 'delivery']) {
    form[prefix + 'ContactPhone'] = phoneFormat(form[prefix + 'ContactPhone'] || '')
    putPoint(form[prefix + 'Address'], c[prefix + 'Lat'], c[prefix + 'Lng'])
  }
  const stops = [...(c.stops || [])].sort((a, b) => a.seq - b.seq)
  const stopIds = stops.map((_, i) => 'stop' + (i + 1))
  const stopMap = new Map(stops.map((s, i) => [String(s.stopId), stopIds[i]]))
  stops.forEach((stop, i) => {
    const id = stopIds[i]
    for (const key of ['address', 'detailAddress', 'zonecode', 'sido', 'sigungu', 'contactName', 'contactPhone'])
      form[id + key[0].toUpperCase() + key.slice(1)] = stop[key] == null ? '' : String(stop[key])
    form[id + 'ContactPhone'] = phoneFormat(stop.contactPhone || '')
    form[id + 'ScheduledAt'] = ''
    putPoint(stop.address, stop.lat, stop.lng)
  })
  const cargoItems = c.cargoItems?.length ? c.cargoItems.map((item, id) => ({
    id, name: item.name || '', packaging: item.quantityUnit || '', quantity: item.quantity,
    weight: item.weightKg, returnsToOrigin: !!item.returnsToOrigin,
    from: item.pickupStopId == null ? (item.returnsToOrigin ? 'delivery' : 'pickup') : stopMap.get(String(item.pickupStopId)),
    unloads: item.deliveryStopId == null ? {} : { [stopMap.get(String(item.deliveryStopId))]: item.quantity },
  })) : [{
    id: 0, from: 'pickup', name: c.cargoDescription || '화물', packaging: c.cargoPackagingType || '',
    quantity: c.cargoQuantity || '', weight: c.cargoWeightKg || '', unloads: {},
  }]
  return { form, stopIds, cargoItems, coordinates, roundTrip: c.tripType === 'ROUND_TRIP' }
}
