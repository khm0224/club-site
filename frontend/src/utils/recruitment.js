// Time-based recruitment priority is independent of the optional urgent surcharge.
export function recruitmentPhase(pickupAt, now = Date.now()) {
  const pickup = Date.parse(pickupAt)
  if (!Number.isFinite(pickup)) return null
  const remaining = pickup - now
  return remaining <= 0 ? 'closed' : remaining <= 12 * 60 * 60 * 1000 ? 'urgent' : 'normal'
}

export const urgentSurchargeOf = (request) => request?.urgentSurcharge ?? request?.urgent ?? false
