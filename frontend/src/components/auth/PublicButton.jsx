/*
 * 공개 화면 버튼 — busy 규칙은 ui.jsx Button 과 같음: 색 · 포커스는 그대로(disabled 아님), 클릭 · Enter 제출만 막고 aria-busy · aria-disabled
 * 모양은 className 으로 (publicLook 의 BTN_PRIMARY · BTN_OUTLINE)
 */
export default function PublicButton({ busy = false, onClick, className = '', ...props }) {
  return (
    <button
      className={className}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={busy ? (e) => e.preventDefault() : onClick}
      {...props}
    />
  )
}
