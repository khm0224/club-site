import { memo, useEffect, useRef, useState } from 'react'
import { Logo, LogoMark } from '../common/ui'

/*
 * 메인 "이용 방법" 연출에 쓰는 기기 두 개 (그림이라 낭독기에는 숨김)
 * ① PhoneBody: 기사님 휴대폰. "지원이 선정되었습니다" 알림 → 진행 중 화면의 수락 대기 카드 → 손가락이 [배차 수락]을 누름 → "수락했어요"
 *    기사 앱 겉모양(검정 1px 판 · 네모 · 큰 글자)을 따름. 금액은 요금 공식으로 계산한 값
 * ② Laptop: 화주 노트북. 닫힌 뚜껑이 경첩을 축으로 열리고(3D 회전) → 검은 화면에 로고 → 화면이 켜지며 안의 예시 창이 보임
 *    알루미늄 본체(앞에서 본 얇은 판 · 엄지 홈 · 경첩), 검은 테두리 · 카메라, 유리 반사, 바닥 그림자
 * 움직임은 transform · opacity 만 (Tailwind v4 의 translate 유틸과 섞이지 않게 style 로 transform 지정)
 */

const EASE = 'cubic-bezier(.2,.8,.2,1)'

/**
 * 기사님 휴대폰 (몸체만, 자리 · 등장은 쓰는 쪽에서). stage: idle(수락 대기 카드만) · in(알림이 내려옴) · aim(손가락이 옴) · tap(누름) · done(수락했어요)
 * boot: 0~1, 켜지는 화면(검정 + 로고)의 진하기. bootMark: 그 위 로고의 진하기 (밖에서 날아온 로고와 겹치는 동안 0)
 */
// 메인 이용 방법은 스크롤마다 다시 그려서, 값이 바뀔 때만 그리게 memo
export const PhoneBody = memo(function PhoneBody({ stage, fee, boot = 0, bootMark = 1 }) {
  const done = stage === 'done'
  const tap = stage === 'tap'
  // 몸체: 티타늄 테두리 + 옆 단추
  return (
    <div className="relative w-[268px] rounded-[48px] bg-[linear-gradient(145deg,#4a4e57_0%,#1d1f25_38%,#0f1115_100%)] p-[10px] shadow-[0_50px_90px_-25px_rgba(15,23,42,0.55),inset_0_0_0_1.5px_rgba(255,255,255,0.12),inset_0_0_0_4px_#0b0c10]">
      <span className="absolute -left-[3px] top-[108px] h-7 w-[3px] rounded-l-sm bg-[#2a2d34]" />
      <span className="absolute -left-[3px] top-[150px] h-12 w-[3px] rounded-l-sm bg-[#2a2d34]" />
      <span className="absolute -left-[3px] top-[206px] h-12 w-[3px] rounded-l-sm bg-[#2a2d34]" />
      <span className="absolute -right-[3px] top-[170px] h-16 w-[3px] rounded-r-sm bg-[#2a2d34]" />

      {/* 화면 */}
      <div className="relative h-[540px] overflow-hidden rounded-[39px] bg-page text-neutral-900">
        <span className="absolute left-1/2 top-[10px] z-30 h-[27px] w-[92px] -translate-x-1/2 rounded-full bg-black" />

        {/* 상태 줄 */}
        <div className="flex h-[46px] items-end justify-between bg-white px-7 pb-1 text-[14px] font-semibold tabular-nums">
          <span>9:12</span>
          <span className="flex items-center gap-1.5">
            <svg width="17" height="11" viewBox="0 0 17 11" fill="currentColor"><rect x="0" y="7" width="3" height="4" rx=".8" /><rect x="4.5" y="5" width="3" height="6" rx=".8" /><rect x="9" y="2.5" width="3" height="8.5" rx=".8" /><rect x="13.5" y="0" width="3" height="11" rx=".8" /></svg>
            <svg width="15" height="11" viewBox="0 0 15 11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M1 4a9.5 9.5 0 0113 0M3.5 6.6a6 6 0 018 0" /><circle cx="7.5" cy="9.3" r="1.2" fill="currentColor" stroke="none" /></svg>
            <span className="relative h-[12px] w-[24px] rounded-[4px] border-[1.5px] border-neutral-900/80 p-[1.5px]"><span className="block h-full w-[78%] rounded-[2px] bg-neutral-900" /><span className="absolute -right-[4px] top-[3px] h-[4px] w-[2px] rounded-r bg-neutral-900/70" /></span>
          </span>
        </div>

        {/* 앱 머리줄 */}
        <div className="flex h-12 items-center justify-between border-b border-neutral-300 bg-white px-4">
          <span className="text-[17px] font-black">화물잇다</span>
          <span className="relative grid h-9 w-9 place-items-center">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 1112 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4" /></svg>
            {!done && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white" />}
          </span>
        </div>

        {/* 알림 띠 (잠금 화면 알림처럼 위에서 내려옴) */}
        <div
          className="absolute inset-x-2.5 top-[52px] z-20 rounded-[18px] bg-white px-3.5 py-3 shadow-[0_14px_34px_rgba(15,23,42,0.22)] ring-1 ring-black/5"
          style={{ transform: stage === 'in' ? 'none' : 'translateY(-130%)', opacity: stage === 'in' ? 1 : 0, transition: `transform 520ms ${EASE} ${stage === 'in' ? '350ms' : '0ms'}, opacity 300ms ease` }}
        >
          <p className="flex items-center gap-2 text-[14px] font-semibold text-neutral-600">
            <span className="grid h-5 w-5 place-items-center rounded-[6px] bg-indigo-700 text-white"><svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><path d="M3 6h11v9H3zM14 9h4l3 3v3h-7z" /><circle cx="7" cy="17" r="2" /><circle cx="17" cy="17" r="2" /></svg></span>
            화물잇다 <span className="ml-auto font-medium">지금</span>
          </p>
          <p className="mt-1 text-[15px] font-black leading-5">지원이 선정되었습니다</p>
          <p className="text-[14px] font-semibold leading-5 text-neutral-700">배차를 확인하고 수락해 주세요.</p>
        </div>

        {/* 진행 중: 수락 대기 카드 */}
        <div className="px-3 pt-3">
          <p className="text-[20px] font-black leading-7">진행 중</p>
          <div className="mt-2 border-2 border-neutral-900 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <span className={`inline-flex h-7 items-center px-2 text-[14px] font-extrabold ${done ? 'bg-blue-100 text-blue-900' : 'bg-amber-100 text-amber-900'}`}>{done ? '배차 확정' : '수락 대기'}</span>
              {!done && <span className="text-[14px] font-extrabold tabular-nums text-red-700">09:35까지 응답</span>}
            </div>
            <div className="mt-2 space-y-1 text-[18px] font-black leading-6">
              <p className="flex items-center gap-2"><span className="grid h-5 w-5 place-items-center bg-blue-700 text-[12px] font-black text-white">상</span>경기 이천시</p>
              <p className="flex items-center gap-2"><span className="grid h-5 w-5 place-items-center bg-neutral-900 text-[12px] font-black text-white">하</span>서울 강남구</p>
            </div>
            <div className="mt-2.5 grid grid-cols-2 border-y border-neutral-900 text-[14px] tabular-nums">
              <p className="py-1.5 pr-2"><span className="block font-bold text-neutral-600">상차 예정</span><b className="text-[15px] font-black">오늘 13:00</b></p>
              <p className="border-l border-neutral-900 py-1.5 pl-2"><span className="block font-bold text-neutral-600">하차 기한</span><b className="text-[15px] font-black">오늘 16:00</b></p>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="text-[14px] font-bold text-neutral-600">운송비</span>
              <span className="text-[22px] font-black leading-8 tabular-nums text-neutral-900">{fee.toLocaleString('ko-KR')}원</span>
            </div>

            {done ? (
              <div className="mt-2" style={{ animation: `co-up 320ms ${EASE} both` }}>
                <p className="flex h-14 items-center justify-center gap-2 bg-green-700 text-[18px] font-black text-white">
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  수락했어요
                </p>
                <p className="mt-1.5 text-center text-[14px] font-bold text-neutral-700">화주에게 바로 알렸어요</p>
              </div>
            ) : (
              <div className="mt-2 grid grid-cols-[1fr_2fr] gap-2">
                <span className="grid h-14 place-items-center border-2 border-neutral-900 bg-white text-[16px] font-black">거절</span>
                <span className="relative">
                  <span className="relative grid h-14 place-items-center overflow-hidden bg-neutral-900 text-[18px] font-black text-white" style={{ transform: tap ? 'scale(0.96)' : 'none', transition: 'transform 140ms ease-out' }}>
                    배차 수락
                    {tap && <span className="absolute left-1/2 top-1/2 h-10 w-10 rounded-full bg-white/40" style={{ animation: 'demo-tap 650ms ease-out both' }} />}
                  </span>
                  {/* 손가락 끝: 아래 오른쪽에서 단추 가운데로 와서 누름 */}
                  <span
                    className="absolute left-1/2 top-1/2 h-11 w-11 rounded-full bg-[radial-gradient(circle_at_40%_35%,rgba(255,255,255,0.75),rgba(203,213,225,0.55)_55%,rgba(148,163,184,0.45))] shadow-[0_6px_16px_rgba(15,23,42,0.35),inset_0_0_0_2px_rgba(255,255,255,0.8)]"
                    style={{
                      transform: stage === 'in' ? 'translate(30px, 150px) scale(1.15)' : tap ? 'translate(-50%, -50%) scale(0.82)' : 'translate(-50%, -50%) scale(1)',
                      opacity: stage === 'aim' || tap ? 1 : 0,
                      transition: `transform ${tap ? 140 : 650}ms ${EASE}, opacity 250ms ease`,
                    }}
                  />
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 아래 탭바 + 홈 막대 */}
        <div className="absolute inset-x-0 bottom-0 grid grid-cols-4 border-t border-neutral-300 bg-white pb-6">
          {['요청', '진행 중', '내역', '내 정보'].map((t, n) => (
            <span key={t} className={`relative flex h-12 items-center justify-center whitespace-nowrap text-[14px] ${n === 1 ? 'font-extrabold text-neutral-900 before:absolute before:inset-x-3 before:top-0 before:h-[3px] before:bg-neutral-900' : 'font-bold text-neutral-600'}`}>{t}</span>
          ))}
          <span className="absolute bottom-2 left-1/2 h-[5px] w-28 -translate-x-1/2 rounded-full bg-neutral-900" />
        </div>
        {/* 켜지는 화면: 검정 위 로고 (메인 로고 장면에서 로고가 이 자리로 줄어들어 들어옴) */}
        {boot > 0 && (
          <div className="absolute inset-0 z-[35] grid place-items-center bg-slate-950" style={{ opacity: boot }}>
            <LogoMark className="text-white" style={{ width: 72, height: 72, opacity: bootMark }} />
          </div>
        )}
        {/* 유리 반사 */}
        <span className="pointer-events-none absolute inset-0 z-40 bg-[linear-gradient(120deg,rgba(255,255,255,0.18)_0%,rgba(255,255,255,0)_30%)]" />
      </div>
    </div>
  )
})

/**
 * 화주 노트북. shown = 보임, open = 뚜껑 열림, power = off · logo · on, closed = 다 쓴 뒤 다시 닫음 (이용 방법 끝)
 * 뚜껑은 아래 모서리(경첩)를 축으로 앞으로 완전히 눕혀져(-90°) 본체 위에 덮여 있다가 세워짐.
 * 눈높이를 경첩보다 조금 위(perspectiveOrigin)에 두어, 닫혀 있을 때는 뚜껑 뒷면(은색)이 본체 위를 덮은 모습으로 보임.
 * 뚜껑 두께: 앞판 뒤로 회색 판 몇 장 + 은색 뒷판 (translateZ, preserve-3d) → 열리고 닫히는 동안 종이처럼 얇아 보이지 않음. children = 예시 창
 */
const LID_T = 9 // 뚜껑 두께(px)
const LAYERS = [1.5, 3, 4.5, 6, 7.5] // 앞판과 뒷판 사이 회색 판 (옆에서 볼 때 두께 면)
// 안 보일 때도 opacity 0.001 · 뚜껑 will-change: 처음 나타나 뚜껑이 열리는 순간 화면을 새로 그리느라 끊기지 않게 미리 그려 둠
export function Laptop({ shown, open, power, closed = false, children }) {
  const up = open && !closed
  // 뚜껑이 움직이는 동안만 will-change · 3D 회전을 걸고, 다 열려 멈추면 transform 을 없앰
  // (will-change 가 계속 붙어 있으면 크롬이 누워 있을 때 만든 그림을 그대로 늘려 써서 화면 글자가 흐려짐)
  const [moving, setMoving] = useState(false)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return undefined }
    setMoving(true)
    const t = setTimeout(() => setMoving(false), 1300)
    return () => clearTimeout(t)
  }, [up])
  return (
    <div className="mx-auto w-full max-w-[1120px]" style={{ opacity: shown ? 1 : 0.001, transition: 'opacity 450ms ease' }}>
      <div className="relative z-20" style={{ perspective: '12000px', perspectiveOrigin: '50% 21%' }}>
        {/* 뚜껑(화면) */}
        <div
          className="relative mx-auto w-[96%] rounded-t-[24px] rounded-b-[6px] bg-[linear-gradient(180deg,#34373f_0%,#1b1d22_60%,#121317_100%)] p-[12px] pb-[16px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09),inset_0_1px_0_rgba(255,255,255,0.18),0_40px_70px_-30px_rgba(15,23,42,0.5)]"
          style={{
            transformOrigin: '50% 100%',
            transformStyle: 'preserve-3d',
            backfaceVisibility: 'hidden', // 닫혔을 때 화면 면이 뒤집혀 비쳐 보이지 않게 (두께 판 · 뒷판은 그대로 보임)
            transform: up ? (moving ? 'rotateX(0deg)' : 'none') : 'rotateX(-90deg)',
            // 닫을 때: 글이 화면으로 들어가는 것과 함께 시작 (처음엔 천천히 → 글이 화면에 닿아 사라진 뒤 빠르게 덮음) · 다시 열 때: 바로
            transition: closed ? 'transform 1100ms cubic-bezier(.7,0,.3,1)' : open ? 'transform 1200ms cubic-bezier(.25,.8,.2,1)' : 'none',
            willChange: moving ? 'transform' : 'auto',
          }}
        >
          {/* 뚜껑 두께: 회색 판을 얇게 겹쳐 둥근 모서리까지 두께가 이어져 보이게 → 맨 뒤 은색 뒷판 */}
          {LAYERS.map((z) => (
            <span key={z} aria-hidden="true" className="absolute inset-0 rounded-t-[24px] rounded-b-[6px] bg-[#a9aeb7]" style={{ transform: `translateZ(-${z}px)` }} />
          ))}
          <span aria-hidden="true" className="absolute inset-0 rounded-t-[24px] rounded-b-[6px] bg-[linear-gradient(180deg,#e9ebef_0%,#d5d9df_55%,#c3c8cf_100%)] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]" style={{ transform: `translateZ(-${LID_T}px)` }} />
          {/* 카메라 */}
          <span className="absolute left-1/2 top-[4px] h-[5px] w-[5px] -translate-x-1/2 rounded-full bg-[#06070a] shadow-[0_0_0_1px_rgba(255,255,255,0.08),inset_0_0_1px_1px_rgba(80,100,160,0.6)]" />
          <div data-screen className="relative overflow-hidden rounded-[8px] bg-black">
            {children}
            {/* 전원: 꺼진 화면 → 가운데 로고 → 켜짐 */}
            <div className="absolute inset-0 z-[60] grid place-items-center bg-[#05060a]" style={{ opacity: power === 'on' ? 0 : 1, transition: 'opacity 600ms ease', pointerEvents: power === 'on' ? 'none' : 'auto' }}>
              <span className="text-[22px] text-white" style={{ opacity: power === 'logo' ? 1 : 0, transform: power === 'logo' ? 'scale(1)' : 'scale(0.94)', transition: `opacity 450ms ease, transform 700ms ${EASE}` }}>
                <Logo light />
              </span>
            </div>
            {/* 유리 반사 (늘 옅게) */}
            <div className="pointer-events-none absolute inset-0 z-[61] bg-[linear-gradient(112deg,rgba(255,255,255,0.08)_0%,rgba(255,255,255,0.02)_28%,rgba(255,255,255,0)_40%)]" />
          </div>
          {/* 아래 테두리 가운데 작은 이름 띠 */}
          <span className="absolute bottom-[4px] left-1/2 h-[6px] w-16 -translate-x-1/2 rounded-full bg-white/[0.04]" />
        </div>
      </div>
      {/* 본체 윗면(키보드 판): 얇게 (주인공은 화면). 살짝 위에서 내려다본 사다리꼴 (안쪽 폭 = 뚜껑 폭) · 경첩 그림자 · 키보드 자리 · 트랙패드 */}
      <div className="relative z-10 mx-auto h-[24px] w-full" style={{ clipPath: 'polygon(2% 0, 98% 0, 100% 100%, 0 100%)', background: 'linear-gradient(180deg,#c3c7ce 0%,#e2e4e8 28%,#eef0f3 100%)' }}>
        <span className="absolute inset-x-[2%] top-0 h-[3px] bg-[linear-gradient(180deg,#24272d,#7d828c)]" />
        <span className="absolute left-[9%] right-[9%] top-[5px] h-[9px] opacity-60" style={{ clipPath: 'polygon(1% 0, 99% 0, 100% 100%, 0 100%)', background: 'repeating-linear-gradient(90deg,#aeb3bc 0 18px,#c4c8cf 18px 20px)' }} />
        <span className="absolute left-1/2 top-[16px] h-[6px] w-[20%] -translate-x-1/2 rounded-[3px] bg-[#dfe2e6] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.06)]" />
      </div>
      {/* 본체 앞면: 얇은 알루미늄 판 + 엄지 홈 */}
      <div className="relative z-10 mx-auto h-[12px] w-full rounded-b-[16px] rounded-t-[2px] bg-[linear-gradient(180deg,#f3f4f7_0%,#dcdfe5_35%,#b8bdc7_75%,#9aa0ab_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),inset_0_-1px_0_rgba(0,0,0,0.12)]">
        <span className="absolute left-1/2 top-0 h-[4px] w-[14%] -translate-x-1/2 rounded-b-[10px] bg-[linear-gradient(180deg,#a9aeb8,#d4d7dd)] shadow-[inset_0_1px_3px_rgba(0,0,0,0.3)]" />
      </div>
      {/* 바닥 그림자 */}
      <div className="mx-auto -mt-1 h-5 w-[88%] rounded-[50%] bg-slate-900/20 blur-[10px]" />
    </div>
  )
}
