import { FOCUS } from '../../../components/common/ui'

/**
 * 제목 오른쪽 운행 스위치 "운행 켬 [■]" — 누르는 칸 48px, 스위치 52 × 32. 움직임은 손잡이 이동만 (반복 애니메이션 없음)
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
        <span className={`absolute top-1 h-6 w-6 rounded-none bg-white shadow-sm transition-[left] motion-reduce:transition-none ${on ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  )
}
