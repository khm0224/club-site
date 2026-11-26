import { FOCUS } from '../components/common/ui'
import { DEMO_FILL_ON } from './demoFill'

// 발표용 [시연 값 채우기] 버튼. VITE_DEMO_FILL=false 면 보이지 않음
export default function DemoFillButton({ onClick, label = '시연 값 채우기', className = '' }) {
  if (!DEMO_FILL_ON) return null
  return (
    <button type="button" onClick={onClick}
      className={`inline-flex h-10 items-center gap-1.5 rounded-lg border border-dashed border-indigo-400 bg-indigo-50 px-3 text-[14px] font-bold text-indigo-800 hover:bg-indigo-100 ${FOCUS} ${className}`}>
      <span aria-hidden="true">▶</span>{label}
    </button>
  )
}
