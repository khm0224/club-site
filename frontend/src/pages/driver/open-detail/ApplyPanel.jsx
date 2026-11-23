import { num, perKm, won } from '../../../utils/format'

/*
 * 지원 판: PC(1280px 이상) 오른쪽 판 / 그보다 좁으면 왼쪽 판 안 (연락처 잠금 줄 바로 아래)
 * 노란 운송비 칸(PC 만, 휴대폰은 아래 바에 운송비) → "n대 모집 · 남은 n대"(묶음일 때만) → children(지원 조건 · 내 상태 · 오류 · 버튼)
 */
export default function ApplyPanel({ data, showFare, children }) {
  const unit = perKm(data.estimatedFare, data.distanceKm) // 목록과 같은 기준 (5km 미만은 숨김)
  const total = data.groupTotal ?? 1
  return (
    <div className="tabular-nums">
      {showFare && (
        <div className="mb-3 rounded-none border-2 border-neutral-900 bg-yellow-50 p-4">
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-[20px] font-black leading-7 text-neutral-900">운송비</span>
            <b className="text-[40px] font-black leading-[44px] text-red-700">{won(data.estimatedFare)}</b>
          </p>
          <p className="mt-1.5 text-right text-[17px] font-bold leading-6 text-neutral-700">{unit ? `km당 ${num(unit)}원 · ` : ''}차량 1대 기준</p>
        </div>
      )}
      {total > 1 && <p className="mb-3 text-[17px] font-extrabold leading-6 text-neutral-900">묶음 전체 {num(total)}대 · 남은 {num(data.groupRemaining ?? 0)}대{data.providedVehicle ? ' · 이 요청은 지정 차량 1대' : ''}</p>}
      {children}
    </div>
  )
}
