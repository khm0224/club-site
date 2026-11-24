/*
 * 한 섹션 = 한 화면 (진행 상황 ~ 운송장, 1024px 이상)
 * - 섹션 높이 = 화면 높이(100svh), 섹션마다 자기 바탕색 → 위아래 이웃 섹션이 보이지 않음.
 * - 위 64px 은 머리줄 자리(머리줄이 보이든 숨든 내용이 가리지 않게). 그 아래에서 내용(제목 · 데모 · 아래 줄 한 덩어리)을
 *   원래 크기 그대로 가운데에 둠. 남는 높이는 그냥 그 섹션 바탕.
 * - 크기를 키우거나 줄이지 않음 (배율 1, 글자 크기 그대로). 내용이 화면보다 길면(아주 낮은 화면) 섹션이 그만큼 길어질 뿐 옆 섹션 위로 넘치지 않음.
 * - 앵커로 오면 섹션 맨 위가 화면 맨 위에 옴 (-scroll-mt-20 이 전역 scroll-padding-top 5rem 을 상쇄, 메인 useQuickAnchorJump 도 같은 위치)
 * - 1024px 미만(휴대폰 · 태블릿)은 평소처럼 쌓임.
 * - tight: 위아래 여백을 줄임 (진행 상황: 도로 띠 자리를 넓히려고)
 * - after: 가운데 내용 아래, 섹션 바닥에 붙는 전체 폭 띠 (진행 상황의 도로). 내용은 그 위 남은 높이에서 가운데
 */
import { GridLines, WIDE } from './shared'

/*
 * steps(2 이상, PC만): 토스식 스크롤 이야기. 섹션 높이 = steps × 화면, 안쪽 한 화면이 위에 붙어(sticky) 있는 동안
 * 스크롤한 만큼 단계가 바뀜 (useScrollStep). 섹션 맞춤(useSectionSnap)은 단계마다 멈출 자리를 둠(data-steps)
 * 1024px 미만은 평소처럼 쌓임
 */
export default function Stage({ id, className = '', tone, after, tight = false, steps = 0, sectionRef, children }) {
  const inner = (
    <>
      <div className={`relative mx-auto flex w-full ${WIDE} flex-1 flex-col justify-center px-4 py-16 sm:px-6 lg:px-10 ${tight ? 'lg:py-2' : 'lg:py-4'}`}>
        <div data-stage-inner>{children}</div>
      </div>
      {after}
    </>
  )
  if (steps > 1) {
    return (
      <section ref={sectionRef} id={id} data-stage data-steps={steps} data-tone={tone} className={`relative ${className} lg:-scroll-mt-20`}>
        <GridLines />
        <div className="relative lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:pt-16">{inner}</div>
        {/* 단계마다 한 화면씩 스크롤할 자리 */}
        <div aria-hidden="true" className="hidden lg:block" style={{ height: `${(steps - 1) * 100}svh` }} />
      </section>
    )
  }
  return (
    <section ref={sectionRef} id={id} data-stage data-tone={tone} className={`relative ${className} lg:flex lg:min-h-svh lg:flex-col lg:pt-16 lg:-scroll-mt-20`}>
      <GridLines />
      {inner}
    </section>
  )
}
