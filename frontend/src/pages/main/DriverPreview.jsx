import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { won } from '../../utils/format'

import { IconCheckTiny, IconCheckSmall } from './icons'

// 메인 페이지 구간 (MainPage.jsx 에서 나눔)
/** 기사 화면 예시: 휴대폰 안에서 실제로 쓰는 것처럼 저절로 진행되는 데모.
 * 요청 수락 → 진행 중으로 이동 → 출발 → 상차 완료 → 하차 완료 → 다시 요청 찾기(새 요청이 올라옴) → 반복.
 * 화면에 보일 때만 움직이고, 멈춤 버튼과 움직임 줄이기를 지킨다. 금액은 요금 공식 값. */
const DEMO_JOBS = [
  // 공식: 50,000 + 35km×1,500 + 1톤×20,000 = 122,500 / 50,000 + 50km×1,500 + 2.5톤×20,000 + 윙바디 10,000 = 185,000
  // 50,000 + 12km×1,500 + 1톤×20,000 = 88,000
  { fee: 122500, from: '서울 송파구', to: '경기 성남시', v: '카고 1톤, 35km', when: '내일 09:00' },
  { fee: 185000, from: '인천 중구', to: '서울 강서구', v: '윙바디 2.5톤, 50km', when: '모레 14:00' },
  { fee: 88000, from: '서울 성동구', to: '서울 강남구', v: '카고 1톤, 12km', when: '오늘 16:00' },
]

// [이름, 머무는 시간(ms)]
const DEMO = [
  ['list', 1600],
  ['tapAccept', 650],
  ['accepted', 900],
  ['toOngoing', 1500],
  ['tapDepart', 650],
  ['departed', 1300],
  ['tapPickup', 650],
  ['pickedUp', 1300],
  ['tapComplete', 650],
  ['done', 2000],
  ['backList', 2200],
]

const DEMO_STEPS = ['수락', '출발', '상차', '하차']

const TAB_ICONS = [
  ['요청 찾기', 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3'],
  ['진행 중', 'M3 7h13v10H3zM16 10h4l1 3v4h-5'],
  ['운송 내역', 'M4 6h16M4 12h16M4 18h10'],
  ['내 정보', 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0'],
]

export default function DriverPreview() {
  const ref = useRef(null)
  const reduce = useReducedMotion()
  const [inView, setInView] = useState(false)
  const [i, setI] = useState(0)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([e]) => {
        setInView(e.isIntersecting)
        if (!e.isIntersecting) {
          // 화면을 벗어나면 처음 장면으로 (다시 들어오면 솟아오르기부터)
          setReady(false)
          setI(0)
        }
      },
      { threshold: 0.3 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // 등장 순서: 휴대폰이 아래에서 솟아오름(1.1초) → 화면이 켜짐 → 데모 시작. 화면을 벗어나면 처음으로
  useEffect(() => {
    if (reduce || !inView) return
    const t = setTimeout(() => setReady(true), 1700)
    return () => clearTimeout(t)
  }, [inView, reduce])
  const shown = reduce || inView

  const run = ready && !reduce
  useEffect(() => {
    if (!run) return
    const t = setTimeout(() => setI((v) => (v + 1) % DEMO.length), DEMO[i][1])
    return () => clearTimeout(t)
  }, [i, run])

  const phase = reduce ? 'list' : DEMO[i][0]
  const at = (name) => DEMO.findIndex(([n]) => n === name)
  const past = (name) => i >= at(name)
  const onOngoing = !reduce && past('toOngoing') && !past('backList')
  // 진행 단계: 0 수락, 1 출발, 2 상차, 3 하차
  const step = past('done') ? 3 : past('pickedUp') ? 2 : past('departed') ? 1 : 0
  const next = [
    ['출발하기', '상차지로 출발할 때 눌러 주세요.', 'tapDepart'],
    ['상차 완료', '짐을 다 실었으면 눌러 주세요.', 'tapPickup'],
    ['하차 완료', '하차지에 짐을 내렸으면 눌러 주세요.', 'tapComplete'],
  ][step]
  const listJobs = !reduce && past('backList') ? [DEMO_JOBS[1], DEMO_JOBS[2]] : [DEMO_JOBS[0], DEMO_JOBS[1]]
  const accepted = !reduce && past('accepted') && !past('backList')

  return (
    <figure ref={ref} className="relative mx-auto w-[300px] sm:w-[330px]">
      {/* 뒤쪽 빛: 휴대폰이 올라오면 같이 퍼짐 */}
      <div
        className={`pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(99,102,241,0.35),transparent)] transition-[opacity,scale] duration-[1400ms] ease-out motion-reduce:transition-none ${shown ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`}
        aria-hidden="true"
      />

      {/* 옆에 떠오르는 알림: 데모 장면과 맞춰서 */}
      <DemoChip show={!reduce && ready && past('backList')} className="-left-24 top-[22%]" icon="bell">
        새 요청이 도착했어요
      </DemoChip>
      <DemoChip show={!reduce && ready && past('done') && !past('backList')} className="-right-24 bottom-[30%]" icon="check">
        하차 완료 · 내역 저장
      </DemoChip>

      {/* 휴대폰 틀: 아래에서 기울어진 채 솟아올라 바로 섬 */}
      <div
        className={`relative rounded-[50px] bg-slate-950 p-3 shadow-[0_40px_80px_rgba(2,6,23,0.6),0_0_0_1px_rgba(255,255,255,0.08)] transition-[translate,rotate,scale,opacity] duration-[1100ms] ease-[cubic-bezier(0.2,0.9,0.25,1.15)] motion-reduce:transition-none ${
          shown ? 'translate-y-0 rotate-0 scale-100 opacity-100' : 'translate-y-[160px] -rotate-6 scale-90 opacity-0'
        }`}
      >
        {/* 옆 버튼 */}
        <span className="absolute -left-[3px] top-28 h-12 w-[3px] rounded-l bg-slate-800" aria-hidden="true" />
        <span className="absolute -right-[3px] top-36 h-16 w-[3px] rounded-r bg-slate-800" aria-hidden="true" />
        <div
          className="relative h-[620px] overflow-hidden rounded-[38px] bg-page text-slate-900"
          aria-hidden="true"
        >
          {/* 카메라 섬 */}
          <span className="absolute left-1/2 top-2.5 z-30 h-6 w-24 -translate-x-1/2 rounded-full bg-slate-950" />
          {/* 화면 켜짐: 검은 화면이 걷힘 */}
          <span className={`absolute inset-0 z-40 bg-slate-950 transition-opacity duration-700 motion-reduce:hidden ${shown ? 'opacity-0 delay-[900ms]' : 'opacity-100'}`} />
          {/* 알림: 수락하면 잠깐 */}
          <div
            className={`absolute inset-x-4 top-11 z-20 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-[13px] font-semibold text-white shadow-lg transition-[opacity,translate] duration-300 ${
              phase === 'toOngoing' ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0'
            }`}
          >
            <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-500"><IconCheckTiny /></span>
            배차 완료! 진행 중 화면으로 이동해요
          </div>

          {/* 두 화면을 옆으로 넘김 */}
          <div className={`flex h-full w-[200%] transition-transform duration-500 ease-out ${onOngoing ? '-translate-x-1/2' : 'translate-x-0'}`}>
            {/* ① 요청 찾기 */}
            <div className="h-full w-1/2">
              <div className="bg-white px-5 pb-4 pt-11">
                <div className="flex items-center justify-between">
                  <p className="text-[20px] font-bold">공개 요청</p>
                  <span className="flex items-center gap-2 text-[13px] font-semibold text-slate-700">
                    운행 가능
                    <span className="relative h-6 w-11 rounded-full bg-indigo-600"><span className="absolute right-0.5 top-0.5 h-5 w-5 rounded-full bg-white" /></span>
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-slate-600">내 차(카고 1톤 · 윙바디 2.5톤)로 할 수 있는 요청만 보여요</p>
              </div>
              <div className="space-y-3 p-4">
                {listJobs.map((j, k) => {
                  const first = k === 0 && !past('backList')
                  const isNew = past('backList') && k === 1
                  return (
                    <div
                      key={j.from}
                      className={`rounded-2xl bg-white p-4 ring-1 transition-[box-shadow,opacity,translate] duration-500 ${isNew ? 'animate-[demo-in_600ms_ease-out_both] ring-indigo-300' : 'ring-slate-200'}`}
                    >
                      <div className="flex items-baseline justify-between">
                        <p className="text-[24px] font-bold leading-none tabular-nums tracking-tight">{won(j.fee)}</p>
                        <span className={`text-[12px] ${isNew ? 'font-semibold text-indigo-700' : 'text-slate-500'}`}>{isNew ? '방금 올라옴' : j.when}</span>
                      </div>
                      <div className="mt-3 space-y-1 text-[14px]">
                        <p className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-indigo-600" />{j.from}</p>
                        <p className="flex items-center gap-2"><span className="h-2 w-2 rounded-full border-2 border-indigo-600" />{j.to}</p>
                      </div>
                      <p className="mt-2 text-[13px] text-slate-600">{j.v}</p>
                      <DemoButton
                        tap={first && phase === 'tapAccept'}
                        className={first && accepted ? 'bg-emerald-600' : 'bg-indigo-700'}
                      >
                        {first && accepted ? '수락했어요' : '수락하기'}
                      </DemoButton>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* ② 진행 중 */}
            <div className="h-full w-1/2">
              <div className="bg-white px-5 pb-4 pt-11">
                <p className="text-[20px] font-bold">진행 중</p>
                <p className="mt-1 text-[13px] text-slate-600">운송 1건을 진행하고 있어요</p>
              </div>
              <div className="p-4">
                <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                  <div className="flex items-baseline justify-between">
                    <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ring-1 ${['bg-indigo-50 text-indigo-700 ring-indigo-200', 'bg-sky-50 text-sky-700 ring-sky-200', 'bg-violet-50 text-violet-700 ring-violet-200', 'bg-emerald-50 text-emerald-700 ring-emerald-200'][step]}`}>
                      {['배차 완료', '출발', '상차 완료', '하차 완료'][step]}
                    </span>
                    <p className="text-[22px] font-bold leading-none tabular-nums">{won(DEMO_JOBS[0].fee)}</p>
                  </div>
                  {/* 단계 */}
                  <ol className="mt-4 grid grid-cols-4">
                    {DEMO_STEPS.map((s, k) => (
                      <li key={s} className="relative text-center">
                        {k > 0 && <span className={`absolute right-1/2 top-[8px] h-0.5 w-full transition-colors duration-500 ${k <= step ? 'bg-indigo-600' : 'bg-slate-200'}`} />}
                        <span className={`relative z-10 mx-auto block h-[18px] w-[18px] rounded-full transition-colors duration-500 ${k === step ? 'bg-indigo-600 ring-4 ring-indigo-100' : k < step ? 'bg-indigo-600' : 'border-2 border-slate-300 bg-white'}`} />
                        <span className={`mt-1.5 block text-[12px] font-semibold ${k <= step ? 'text-slate-900' : 'text-slate-500'}`}>{s}</span>
                      </li>
                    ))}
                  </ol>
                  <div className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-[14px]">
                    <p className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-indigo-600" />{DEMO_JOBS[0].from}</p>
                    <p className="flex items-center gap-2"><span className="h-2 w-2 rounded-full border-2 border-indigo-600" />{DEMO_JOBS[0].to}</p>
                  </div>
                  {/* 지금 할 일 */}
                  {step < 3 ? (
                    <div className="mt-4 rounded-xl bg-indigo-50 p-3">
                      <p className="text-[13px] font-semibold text-indigo-900">지금 할 일 · {next[1]}</p>
                      <DemoButton tap={phase === next[2]} className="h-12 bg-indigo-700 text-[16px]">{next[0]}</DemoButton>
                    </div>
                  ) : (
                    <div className="mt-4 flex animate-[demo-in_500ms_ease-out_both] items-center gap-3 rounded-xl bg-emerald-50 p-3">
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-600 text-white"><IconCheckSmall /></span>
                      <span>
                        <span className="block text-[15px] font-bold text-emerald-800">운송 완료</span>
                        <span className="block text-[12px] text-emerald-800">운송 내역에 저장됐어요</span>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 아래 탭바 */}
          <div className="absolute inset-x-0 bottom-0 grid grid-cols-4 border-t border-slate-200 bg-white pb-6 pt-2">
            <span className="absolute bottom-2 left-1/2 h-1 w-28 -translate-x-1/2 rounded-full bg-slate-900" />
            {TAB_ICONS.map(([t, d], k) => (
              <span key={t} className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold transition-colors duration-300 ${k === (onOngoing ? 1 : 0) ? 'text-indigo-700' : 'text-slate-500'}`}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="sr-only">기사 앱 예시: 요청을 수락하고 출발, 상차, 하차를 버튼 하나씩 눌러 처리하는 모습. 금액은 요금 공식으로 계산한 값입니다.</figcaption>
    </figure>
  )
}

/** 휴대폰 옆에 떠오르는 알림 조각 (1280px 이상에서만) */
function DemoChip({ show, className = '', icon, children }) {
  return (
    <div
      className={`absolute z-20 hidden items-center gap-2.5 whitespace-nowrap rounded-2xl bg-white px-4 py-3 text-[14px] font-semibold text-slate-900 shadow-[0_18px_40px_rgba(2,6,23,0.35)] transition-[opacity,translate,scale] duration-500 ease-[cubic-bezier(0.2,0.9,0.25,1.2)] xl:flex ${className} ${
        show ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-3 scale-90 opacity-0'
      }`}
      aria-hidden="true"
    >
      <span className={`grid h-8 w-8 place-items-center rounded-full text-white ${icon === 'bell' ? 'bg-indigo-600' : 'bg-emerald-600'}`}>
        {icon === 'bell' ? (
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 1112 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4" /></svg>
        ) : (
          <IconCheckSmall />
        )}
      </span>
      {children}
    </div>
  )
}

/** 데모 속 버튼: tap 이면 손가락 누르는 원이 생기고 버튼이 살짝 눌린다 */
function DemoButton({ tap, className = '', children }) {
  return (
    <span className={`relative mt-3 flex h-11 items-center justify-center overflow-hidden rounded-xl text-[15px] font-semibold text-white transition-[transform,background-color] duration-200 ${tap ? 'scale-[0.97]' : 'scale-100'} ${className}`}>
      {children}
      {tap && <span className="pointer-events-none absolute left-1/2 top-1/2 h-10 w-10 animate-[demo-tap_650ms_ease-out_both] rounded-full bg-white/40" />}
    </span>
  )
}

/* ───────────── 요금 직접 계산 ───────────── */
