// 직접 입력값과 서버의 자동 계산값을 분리해서 보관한다.
export const EMPTY_RETURN_SETTINGS = {
  handoverSameAsPickup: true,
  handoverAddress: '', handoverDetailAddress: '',
  returnSameAsHandover: true,
  returnAddress: '', returnDetailAddress: '',
  manualReturnDueAt: '', contactName: '', contactPhone: '', instructions: '',
}

export function resolveReturnSettings(value, pickupAddress = '') {
  const settings = { ...EMPTY_RETURN_SETTINGS, ...value }
  const handoverAddress = settings.handoverSameAsPickup ? pickupAddress : settings.handoverAddress
  return { ...settings, handoverAddress, returnAddress: settings.returnSameAsHandover ? handoverAddress : settings.returnAddress }
}

export function setReturnSettings(rows, index, patch) {
  return rows.map((row, i) => i === index ? { ...row, returnSettings: { ...EMPTY_RETURN_SETTINGS, ...row.returnSettings, ...patch } } : row)
}

export function returnDeadlineError(value, minimum) {
  if (!value) return ''
  if (!Number.isFinite(Date.parse(value))) return '반납 기한을 올바르게 입력해 주세요.'
  return minimum && Date.parse(value) < Date.parse(minimum) ? `${minimum.replace('T', ' ').slice(0, 16)} 이전으로 지정할 수 없어요.` : ''
}

export function returnSettingsError(rows, pickupAddress, estimates) {
  for (const [index, row] of rows.entries()) {
    const settings = resolveReturnSettings(row.returnSettings, pickupAddress)
    if (!settings.handoverAddress || !settings.returnAddress) return `${index + 1}번 차량의 인수·반납 주소를 선택해 주세요.`
    const estimate = estimates?.[index]
    if (!estimate?.minimumAt) return estimate?.error || '복귀 경로와 최소 반납 시각 계산을 기다려 주세요.'
    const error = returnDeadlineError(settings.manualReturnDueAt, estimate.minimumAt)
    if (error) return error
  }
  return ''
}

export function vehicleReturnPayload(value, pickupAddress) {
  const settings = resolveReturnSettings(value, pickupAddress)
  return Object.fromEntries(Object.keys(EMPTY_RETURN_SETTINGS).map(key => [key,
    key === 'manualReturnDueAt' ? settings[key] || null : settings[key]]))
}
