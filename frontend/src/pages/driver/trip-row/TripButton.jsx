import { BTN_CLASS } from './tripStyle'

/**
 * 운송 줄 48px 버튼. variant: primary(할 일) · secondary(되돌리기 · 거절 · 펼치기) · quiet(약한 되돌리기: 빨간 밑줄 글자)
 * busy: ui.jsx Button 과 같은 규칙 — 색 · 포커스는 그대로(disabled 아님), 클릭만 막고 aria-busy · aria-disabled
 */
export default function TripButton({ variant = 'secondary', busy = false, onClick, className = '', ...props }) {
  return (
    <button
      type="button"
      className={`${BTN_CLASS[variant]} ${className}`}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={busy ? (e) => e.preventDefault() : onClick}
      {...props}
    />
  )
}
