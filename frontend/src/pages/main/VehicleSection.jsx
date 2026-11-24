import { H2, LEAD, EYEBROW } from './shared'
import Stage from './Stage'
import Reveal from './Reveal'
import VehicleMatch from './VehicleMatch'

/* 메인 ⑤ 차량 안내 (MainPage 에서 나눔) */

/** 한 줄 설명 + 차종 5개(누르면 아래 예시가 바뀜) + 요청이 퍼지고 맞는 차만 지원 가능 */
export default function VehicleSection() {
  return (
    <Stage id="vehicle" className="bg-white">
        <Reveal className="grid gap-3 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-end lg:gap-16">
          <div>
            <p className={EYEBROW}>02 · 기사와 차량</p>
            <h2 className={`${H2} mt-2`}>화물에 맞는 차를 고르세요</h2>
          </div>
          <p className={`${LEAD} lg:justify-self-end lg:text-right`}>요청은 모든 기사님에게 보이고, 차종과 톤수가 맞는 기사님만 지원해요.</p>
        </Reveal>
        <Reveal delay={100} className="mt-6">
          <VehicleMatch />
        </Reveal>
    </Stage>
  )
}
