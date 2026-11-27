import { won } from '../../../utils/format'

/*
 * 1280px 보다 좁을 때 화면 아래 고정 바: (이유 · 기한 · "지원했어요" 한 줄) + 운송비(24px red-700 900) + 56px 버튼
 * 1024px 미만: 탭바(높이 64px + 안전 영역) 바로 위. 1024 ~ 1279px: 탭바가 없고 왼쪽 메뉴(240px)가 있으므로 그 오른쪽 맨 아래
 * line: 버튼 위 한 줄 (없으면 null) / children: 버튼 칸
 */
export default function DetailBar({ fare, line, children }) {
  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 border-t-2 border-neutral-900 bg-white px-4 pb-3 pt-2.5 lg:bottom-0 lg:left-60 lg:pb-[calc(0.75rem+env(safe-area-inset-bottom))] xl:hidden">
      <div className="mx-auto max-w-5xl">
        {line && <div className="mb-2">{line}</div>}
        <div className="flex items-end gap-3">
          <p className="shrink-0 pb-1 tabular-nums">
            <span className="block text-[14px] font-extrabold leading-5 text-neutral-600">받는 금액</span>
            <b className="block text-[24px] font-black leading-7 text-red-700">{won(fare)}</b>
          </p>
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      </div>
    </div>
  )
}
