/*
 * 차량 리프트 · 적재함 크기 입력값 변환 (P3-7). 입력 칸은 VehicleDetailFields.jsx
 * 값은 { hasLift, cargoLengthCm, cargoWidthCm, cargoHeightCm } — 크기는 문자열로 들고 있다가 보낼 때 숫자 · null 로
 */
export const EMPTY_DETAILS = { hasLift: false, cargoLengthCm: '', cargoWidthCm: '', cargoHeightCm: '' }

const num = (v) => (v === '' || v == null ? null : Number(v))

/** 서버 차량 → 입력 칸 값 (소수점 끝 0 제거: 420.00 → 420) */
export const detailsFrom = (v) => ({
  hasLift: !!v.hasLift,
  cargoLengthCm: v.cargoLengthCm == null ? '' : String(Number(v.cargoLengthCm)),
  cargoWidthCm: v.cargoWidthCm == null ? '' : String(Number(v.cargoWidthCm)),
  cargoHeightCm: v.cargoHeightCm == null ? '' : String(Number(v.cargoHeightCm)),
})

/** 입력 칸 값 → 서버로 보낼 값 (빈 칸 = null) */
export const detailsBody = (d) => ({
  hasLift: !!d.hasLift,
  cargoLengthCm: num(d.cargoLengthCm),
  cargoWidthCm: num(d.cargoWidthCm),
  cargoHeightCm: num(d.cargoHeightCm),
})

/** 목록에 보여줄 적재함 크기 한 줄. 하나도 없으면 null, 일부만 있으면 빈 곳은 "?" — 420 × ? × 200cm */
export function sizeText(v) {
  const parts = [v.cargoLengthCm, v.cargoWidthCm, v.cargoHeightCm]
  if (parts.every((p) => p == null)) return null
  return `${parts.map((p) => (p == null ? '?' : Number(p))).join(' × ')}cm`
}
