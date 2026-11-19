import { CTA } from './ctaStyle'

/** 요청 상세 주 버튼 (모양은 ctaStyle.js). look: main · bar · line */
export default function Cta({ look = 'main', busy = false, onClick, className = '', ref, ...props }) {
  return (
    <button
      ref={ref}
      type="button"
      className={`${CTA[look]} ${className}`}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={busy ? (e) => e.preventDefault() : onClick}
      {...props}
    />
  )
}
