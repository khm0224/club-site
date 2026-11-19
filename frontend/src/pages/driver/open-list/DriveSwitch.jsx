import { FOCUS } from '../../../components/common/ui'

/**
 * 제목 오른쪽 운행 스위치 "운행 켬 [■]" — 누르는 칸 48px, 스위치 52 × 32. 손잡이는 미끄러지지 않고 바로 바뀜 · 그림자 없음 (작은모양_통일 규칙 4 · 5)
 * busy: 바꾸는 중 (누를 수 없음)
 */
export default function DriveSwitch({ on, busy = false, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-busy={busy || undefined}
      disabled={busy}
      onClick={onToggle}
      className={`inline-flex h-12 shrink-0 items-center gap-3 rounded-none px-1 text-[16px] disabled:cursor-progress disabled:opacity-60 ${FOCUS}`}
    >
      <span className={on ? 'font-black text-emerald-700' : 'font-bold text-neutral-700'}>{on ? '운행 켬' : '운행 끔'}</span>
      <span aria-hidden="true" className={`relative h-8 w-[52px] shrink-0 rounded-none transition-colors motion-reduce:transition-none ${on ? 'bg-emerald-600' : 'bg-neutral-500'}`}>
        <span className={`absolute top-1 h-6 w-6 rounded-none bg-white ${on ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  )
}
