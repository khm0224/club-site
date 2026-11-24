import { Logo } from '../common/ui'
import TruckPhoto from '../trucks/TruckPhoto'
import { BOX_RIGHT } from '../trucks/truckImages'

/*
 * 메인 "진행 상황" 첫 연출에 쓰는 기기 두 개 (그림이라 낭독기에는 숨김)
 * ① PhoneAccept: 기사님 휴대폰. "지원이 선정되었습니다" 알림 → 진행 중 화면의 수락 대기 카드 → 손가락이 [배차 수락]을 누름 → "수락했어요"
 *    기사 앱 겉모양(검정 1px 판 · 네모 · 큰 글자)을 따름. 금액은 요금 공식으로 계산한 값
 * ② Laptop: 화주 노트북. 닫힌 뚜껑이 경첩을 축으로 열리고(3D 회전) → 검은 화면에 로고 → 화면이 켜지며 안의 예시 창이 보임
 *    알루미늄 본체(앞에서 본 얇은 판 · 엄지 홈 · 경첩), 검은 테두리 · 카메라, 유리 반사, 바닥 그림자
 * ③ DriveBy: 휴대폰과 노트북 사이 — 기사님 탑차(실사 사진)가 왼쪽에서 들어와 잠깐 느려졌다가 오른쪽으로 달려 나감 (아래 DriveBy 설명)
 * 움직임은 transform · opacity 만 (Tailwind v4 의 translate 유틸과 섞이지 않게 style 로 transform 지정)
 */

const EASE = 'cubic-bezier(.2,.8,.2,1)'

/** 기사님 휴대폰. stage: hidden · in · aim · tap · done · away */
export function PhoneAccept({ stage, fee }) {
  const on = ['in', 'aim', 'tap', 'done'].includes(stage)
  const done = stage === 'done' || stage === 'away'
  const tap = stage === 'tap'
  const body = stage === 'away'
    ? { transform: 'translateY(-28px) scale(0.86)', opacity: 0, transition: `transform 520ms cubic-bezier(.5,0,.75,0), opacity 420ms ease-in` }
    : on
      ? { transform: 'none', opacity: 1, transition: `transform 900ms cubic-bezier(.2,.9,.25,1.1), opacity 500ms ease-out` }
      : { transform: 'translateY(90px) rotate(-5deg) scale(0.9)', opacity: 0, transition: 'none' }

  return (
    <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center" aria-hidden="true">
      <div style={body}>
        {/* 몸체: 티타늄 테두리 + 옆 단추 */}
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
                  <span className="text-[22px] font-black leading-8 tabular-nums text-red-700">{fee.toLocaleString('ko-KR')}원</span>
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
            {/* 유리 반사 */}
            <span className="pointer-events-none absolute inset-0 z-40 bg-[linear-gradient(120deg,rgba(255,255,255,0.18)_0%,rgba(255,255,255,0)_30%)]" />
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * 화주 노트북. shown = 보임, open = 뚜껑 열림, power = off · logo · on
 * 뚜껑은 아래 모서리(경첩)를 축으로 앞으로 눕혀져 있다가(-88°) 세워짐. 화면 안 children = 예시 창
 */
export function Laptop({ shown, open, power, children }) {
  return (
    <div className="mx-auto w-full max-w-[1120px]" style={{ opacity: shown ? 1 : 0, transition: 'opacity 450ms ease' }}>
      <div style={{ perspective: '6000px', perspectiveOrigin: '50% 100%' }}>
        {/* 뚜껑(화면) */}
        <div
          className="relative mx-auto w-[93%] rounded-t-[24px] rounded-b-[6px] bg-[linear-gradient(180deg,#34373f_0%,#1b1d22_60%,#121317_100%)] p-[12px] pb-[16px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09),inset_0_1px_0_rgba(255,255,255,0.18),0_40px_70px_-30px_rgba(15,23,42,0.5)]"
          style={{ transformOrigin: '50% 100%', transform: open ? 'rotateX(0deg)' : 'rotateX(-88deg)', transition: `transform 1200ms cubic-bezier(.25,.8,.2,1)` }}
        >
          {/* 카메라 */}
          <span className="absolute left-1/2 top-[4px] h-[5px] w-[5px] -translate-x-1/2 rounded-full bg-[#06070a] shadow-[0_0_0_1px_rgba(255,255,255,0.08),inset_0_0_1px_1px_rgba(80,100,160,0.6)]" />
          <div className="relative overflow-hidden rounded-[8px] bg-black">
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
      {/* 본체: 앞에서 본 얇은 알루미늄 판 + 경첩 + 엄지 홈 */}
      <div className="relative z-10 mx-auto h-[18px] w-full rounded-b-[20px] rounded-t-[4px] bg-[linear-gradient(180deg,#f3f4f7_0%,#dcdfe5_35%,#b8bdc7_75%,#9aa0ab_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),inset_0_-1px_0_rgba(0,0,0,0.12)]">
        <span className="absolute inset-x-[3.5%] top-0 h-[4px] rounded-b-[3px] bg-[linear-gradient(180deg,#3a3e46,#8b919c)]" />
        <span className="absolute left-1/2 top-0 h-[7px] w-[14%] -translate-x-1/2 rounded-b-[12px] bg-[linear-gradient(180deg,#a9aeb8,#d4d7dd)] shadow-[inset_0_1px_3px_rgba(0,0,0,0.3)]" />
      </div>
      {/* 바닥 그림자 */}
      <div className="mx-auto -mt-1 h-5 w-[88%] rounded-[50%] bg-slate-900/20 blur-[10px]" />
    </div>
  )
}

/** 탑차 사진 + 휠 · 빛 · 배기 (ghost = 잔상용: 사진만) */
function TruckBody({ img, ghost = false }) {
  return (
    <>
      <TruckPhoto img={img} eager shadow={false} imgClassName="relative [filter:drop-shadow(0_3px_2px_rgba(0,0,0,0.35))_contrast(1.05)_saturate(1.05)]" />
      {!ghost && (
        <>
          {img.rig.rims.map((r) => (
            <span key={r.src} className="absolute" style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%` }}>
              <span className="absolute left-1/2 top-0 block aspect-square h-full" style={{ transform: `translateX(-50%) scaleX(${r.flip ? -r.sx : r.sx})` }}>
                <img src={r.src} alt="" draggable="false" className="intro-rim block h-full w-full select-none" />
              </span>
            </span>
          ))}
          <div className="absolute inset-0 overflow-hidden" style={{ WebkitMaskImage: `url(${img.src})`, maskImage: `url(${img.src})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%' }}>
            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.12),transparent_45%,rgba(2,6,23,0.2))]" />
            <div className="intro-sheen absolute -inset-y-4 left-0 w-[22%] bg-[linear-gradient(100deg,transparent,rgba(255,255,255,0.55),transparent)]" />
          </div>
          {img.rig.lights.map((l, i) => (
            <span key={i} className="absolute h-[11%] w-[7%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,251,235,1),rgba(253,230,138,0.55)_45%,transparent)] mix-blend-screen" style={{ left: `${l.x}%`, top: `${l.y}%` }} />
          ))}
          <span className="absolute h-[9%] w-[4%]" style={{ left: `${img.rig.exhaust.x}%`, top: `${img.rig.exhaust.y}%` }}>
            <span className="intro-smoke absolute inset-0 rounded-full bg-slate-400/60 blur-[3px]" />
            <span className="intro-smoke absolute inset-0 rounded-full bg-slate-300/60 blur-[2px] [animation-delay:250ms]" />
          </span>
        </>
      )}
    </>
  )
}

/**
 * ③ 휴대폰과 노트북 사이를 달려가는 탑차 (왼쪽 → 오른쪽, 약 2.2초)
 * 실사 사진(BOX_RIGHT) + 휠이 사진 자리에서 굴러감(달리는 동안 살짝 번짐) + 출발 · 정지 때 차체가 앞뒤로 기욺 + 서스펜션 떨림
 * 전조등 + 길 위 빛 · 배기 연기 · 뒤 바퀴 먼지 · 접지 그림자(넓은 것 + 바퀴 밑 진한 것) · 노면 반사 · 빠를 때 뒤로 잔상
 * 길: 아스팔트(옅은 결) + 가장자리 흰 선 + 가운데 차선 점선이 차와 반대로 흐름
 */
export function DriveBy({ on }) {
  const img = BOX_RIGHT
  if (!on) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[8%] z-30 h-[260px] overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]" aria-hidden="true">
      {/* 길: 아스팔트 + 결 + 가장자리 흰 선 + 흐르는 가운데 차선 */}
      <div className="intro-road absolute inset-x-0 bottom-[22px] h-[62px] bg-[linear-gradient(180deg,#454a53_0%,#353941_40%,#2b2f36_100%)] shadow-[0_10px_24px_-12px_rgba(15,23,42,0.5)]">
        <span className="absolute inset-0 opacity-[0.18] [background-image:radial-gradient(rgba(255,255,255,0.6)_0.6px,transparent_0.6px)] [background-size:5px_4px]" />
        <span className="absolute inset-x-0 top-[5px] h-[2px] bg-white/70" />
        <span className="absolute inset-x-0 bottom-[5px] h-[2px] bg-white/60" />
        <span className="intro-lane absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#fde68a_0_38px,transparent_38px_78px)] opacity-90" />
      </div>
      {/* 탑차: 왼쪽에서 들어옴 → 가운데서 느려짐 → 오른쪽으로 달려 나감 */}
      <div className="intro-drive absolute bottom-[34px] left-[calc(50%-200px)] w-[400px]">
        {/* 접지 그림자 */}
        <div className="absolute inset-x-[3%] -bottom-[3%] h-[13%] rounded-[50%] bg-black/45 blur-[9px]" />
        <div className="absolute inset-x-[10%] -bottom-[0.5%] h-[5%] rounded-[50%] bg-black/65 blur-[3px]" />
        {/* 전조등이 길에 닿는 빛 (앞 = 오른쪽) */}
        <div className="absolute -right-[30%] bottom-[-4%] h-[18%] w-[45%] rounded-[50%] bg-[radial-gradient(closest-side,rgba(254,240,138,0.45),transparent)] blur-[4px]" />
        {/* 빠를 때 뒤로 남는 잔상 + 속도선 (뒤 = 왼쪽) */}
        <div className="intro-ghost absolute inset-0 opacity-0 blur-[2px]"><TruckBody img={img} ghost /></div>
        <span className="intro-speed absolute left-[-30%] top-[36%] h-[2px] w-[30%] rounded-full bg-[linear-gradient(270deg,rgba(148,163,184,0.75),transparent)]" />
        <span className="intro-speed absolute left-[-36%] top-[55%] h-[2px] w-[36%] rounded-full bg-[linear-gradient(270deg,rgba(148,163,184,0.6),transparent)] [animation-delay:80ms]" />
        <span className="intro-speed absolute left-[-24%] top-[70%] h-[2px] w-[24%] rounded-full bg-[linear-gradient(270deg,rgba(148,163,184,0.5),transparent)] [animation-delay:160ms]" />
        {/* 뒷바퀴 먼지 */}
        <span className="intro-dust absolute bottom-[2%] left-[8%] h-[10%] w-[12%] rounded-full bg-[radial-gradient(closest-side,rgba(203,213,225,0.8),transparent)] blur-[3px]" />
        {/* 차체: 출발 · 정지 때 앞뒤로 기욺 → 그 안에서 서스펜션 떨림 */}
        <div className="intro-pitch relative origin-[50%_90%]">
          <div className="intro-bob relative"><TruckBody img={img} /></div>
        </div>
        {/* 노면 반사 */}
        <div className="absolute inset-x-0 top-full h-[28%] scale-y-[-1] overflow-hidden opacity-[0.16] blur-[1.5px] [mask-image:linear-gradient(to_top,#000,transparent_75%)]">
          <div className="absolute inset-x-0 bottom-0"><TruckPhoto img={img} shadow={false} /></div>
        </div>
      </div>
    </div>
  )
}
