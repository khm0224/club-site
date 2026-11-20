import { OfficeIcon } from '../OfficeParts'

/*
 * 접는 판 (요청 상세: 요금 구성 · 우리 회사 기사에게 바로 배차 · 묶음 다른 차)
 * 높이 grid-template-rows 0fr → 1fr (200ms) + 안 글자 흐림 → 또렷. 닫히면 inert (키보드 · 낭독기에서 빠짐)
 * 여는 버튼은 부르는 쪽이 aria-expanded · aria-controls={id} 로 연결. 화살표는 <Chevron open />
 */
export default function Collapse({ id, open, children }) {
  return (
    <div id={id} inert={!open} className={`grid transition-[grid-template-rows] duration-(--co-d2) ease-(--co-eo) motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
      <div className="min-h-0 overflow-hidden">
        <div className={`transition-opacity duration-(--co-d2) ease-(--co-eo) motion-reduce:transition-none ${open ? 'opacity-100' : 'opacity-0'}`}>{children}</div>
      </div>
    </div>
  )
}

export function Chevron({ open, size = 16 }) {
  return <OfficeIcon name="down" size={size} className={`transition-[rotate] duration-(--co-d2) ease-(--co-eo) motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
}
