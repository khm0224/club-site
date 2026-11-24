import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { H2, EYEBROW, CTA } from './shared'
import Stage from './Stage'
import Reveal from './Reveal'
import { IconCheckSmall } from './icons'

/* 메인 ⑥ 기사님 (MainPage 에서 나눔) */

// 기사 폰 데모는 따로 받음 (첫 로딩을 가볍게)
const DriverPreview = lazy(() => import('./DriverPreview'))

/* ───────────── 기사님 (#driver) ───────────── */

const DRIVER_POINTS = [
  '운임이 먼저 보여서, 보고 고르면 돼요',
  '내 차종과 톤수로 지원할 수 있는 일인지 바로 알려줘요',
  '다음 할 일은 늘 같은 자리 큰 버튼 하나로 처리해요',
  '쉬는 날은 운행을 꺼 두면 돼요',
]

/** 왼쪽 글 + 오른쪽 기사 앱 데모. 데모가 요청 찾기면 1번 줄, 요청 상세면 2번 줄, 진행 중이면 3번 줄이 밝아짐 (DriverPreview onBeat) */
export default function DriverSection() {
  const [beat, setBeat] = useState(null)
  return (
    <Stage id="driver" className="overflow-x-clip bg-gradient-to-b from-white via-indigo-50 to-peach-50 text-slate-900">
      <div className="grid w-full gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-20">
        <Reveal>
          <p className={EYEBROW}>기사님이신가요?</p>
          <h2 className={`mt-2 ${H2}`}>
            내 차에 맞는 일을
            <br />
            골라서 지원하세요
          </h2>
          <ul className="mt-6 space-y-1 text-lg">
            {DRIVER_POINTS.map((t, n) => {
              const on = beat === n
              return (
                <li key={t} className={`relative flex gap-3 rounded-lg py-1.5 pl-4 pr-2 transition-colors duration-300 motion-reduce:transition-none ${on ? 'bg-white font-semibold text-slate-900' : 'text-slate-600'}`}>
                  {/* 지금 데모 장면에 맞는 줄: 왼쪽 막대 (색만으로 구분하지 않게 굵기 · 바탕도 같이) */}
                  <span aria-hidden="true" className={`absolute inset-y-1.5 left-0 w-[3px] origin-top rounded-full bg-indigo-600 transition-[opacity,scale] duration-300 ease-out motion-reduce:transition-none ${on ? 'scale-y-100 opacity-100' : 'scale-y-0 opacity-0'}`} />
                  <span className={`mt-1 transition-colors duration-300 motion-reduce:transition-none ${on ? 'text-indigo-700' : 'text-slate-400'}`}><IconCheckSmall /></span>
                  {t}
                </li>
              )
            })}
          </ul>
          <Link to="/signup?role=DRIVER" className={`${CTA} mt-8 focus-visible:ring-offset-indigo-50`}>
            기사로 가입하기
          </Link>
          <p className="mt-3 text-[15px] text-slate-600">휴대폰으로 쓰기 좋게 만들었어요. 운행 중에는 큰 버튼과 길찾기 · 전화로 처리해요.</p>
        </Reveal>
        {/* 휴대폰은 자체 등장 연출(아래에서 솟아오름)이 있어서 Reveal로 감싸지 않음. 휴대폰은 원래 크기(616px) */}
        <Suspense fallback={<div className="min-h-[616px]" aria-hidden="true" />}><DriverPreview onBeat={setBeat} /></Suspense>
      </div>
    </Stage>
  )
}
