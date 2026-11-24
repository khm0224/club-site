import { useEffect, useRef, useState } from 'react'
import { LogoMark } from '../../components/common/ui'
import { easeIO as ease, mix, seg } from './shared'

// 메인 "이용 방법" 첫머리의 로고 장면 (HowStory 가 씀)
/*
 * 검은 화면에서 "화물"과 "잇다"가 양 끝에 떠 있다가, 둘 사이로 운송 경로 선이 로딩처럼 천천히 차오르며 점(화물)이 달려가고 →
 * (여기까지 스크롤) 끝에서 갑자기 빨라지며 이어지고 (여기부터 자동 재생) → 두 단어가 탁 붙어 "화물잇다" → 트럭 심볼이 튀어나오고 → 달려온 점(화물)이 트럭 짐칸에 쏙 들어가며 트럭이 살짝 출렁 → 한 줄 소개.
 * 이어서(exit) 글은 빠지고 심볼이 아래에서 올라오는 휴대폰 화면 가운데(to)로 줄어들어 들어감 → 휴대폰 켜짐 화면의 로고와 겹침
 * 바탕색 · 진행값(load · tl · exit) 계산은 쓰는 쪽(HowStory). 이 파일은 그 값으로 그리기만 함
 */


const FONT = 76 // 글자 크기(px)
const ICON = 112 // 로고 심볼 크기(px)
const GAP = 24 // 심볼과 글자 사이
const CARGO = [0.35, 0.43] // 로고 그림에서 트럭 짐칸 가운데 (폭 · 높이 비율)
// 살짝 지나쳤다 돌아오는 끝 (쫀득)
const backOut = (x) => (x <= 0 ? 0 : 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2)
export const TAG = '화주와 기사님을 잇다'

/**
 * 로고 장면 한 겹.
 * load = 0~1 (스크롤: 단어가 나타나고 선이 70%까지 차오름), tl = 0~1 (자동 재생: 이어짐 → 붙음 → 심볼 → 화물 쏙 → 소개),
 * exit = 0~1 (자동 재생: 글이 빠지고 심볼이 휴대폰 화면으로), to = { x, y, size } (심볼이 들어갈 자리 · 크기)
 * into = true: 글은 남기고 "심볼 + 화물잇다" 덩어리째 to 자리(노트북 화면 가운데 로고)로 작아져 들어감 (size = 그 자리 심볼 크기)
 *   살짝 커지며 떠오름(준비) → 위로 둥글게 날며 기울었다 펴짐 + 잔상 세 겹 → 착. 한 줄 소개는 흐려지며 아래로 빠짐
 * land = 0~1: 내려앉은 뒤 로고 박스(심볼)만 트럭이 턱을 넘듯 살짝 덜컹 (두 번 통통, 점점 잦아듦)
 * fade = 0~1: 사라짐
 */
export function BrandLayer({ w, h, load, tl, exit, to, into = false, land = 0, fade = 0 }) {
  const w1Ref = useRef(null)
  const w2Ref = useRef(null)
  const [ws, setWs] = useState([150, 150])
  useEffect(() => {
    const m = () => setWs([w1Ref.current?.offsetWidth || 150, w2Ref.current?.offsetWidth || 150])
    const r = requestAnimationFrame(m)
    document.fonts?.ready.then(m)
    return () => cancelAnimationFrame(r)
  }, [])
  const [w1, w2] = ws

  const cx = w / 2
  const cy = h / 2 + 12
  const D = Math.min(w * 0.34, 560) // 처음 두 단어가 가운데에서 떨어진 거리

  const gone = 1 - seg(exit, 0, 0.4) // 휴대폰이 올라오면 글이 먼저 빠짐
  const wordsIn = ease(seg(load, 0, 0.2))
  // 경로 선: 스크롤 따라 로딩처럼 천천히 70%까지 차오름 (끝으로 갈수록 느려짐)
  //   → 그 뒤(tl, 자동 재생): 선이 확 이어지고 → 두 단어가 탁 붙고(살짝 지나쳤다 돌아옴)
  //   → 트럭 심볼이 튀어나오고 → 달려온 점(화물)이 트럭 짐칸으로 쏙 → 트럭이 살짝 출렁 → 한 줄 소개
  const loading = 0.7 * (1 - (1 - seg(load, 0.2, 1)) ** 1.8)
  const draw = tl > 0 ? 0.7 + 0.3 * seg(tl, 0, 0.12) ** 2 : loading
  const join = backOut(seg(tl, 0.12, 0.34)) // 두 단어가 탁 붙음
  const iconIn = backOut(seg(tl, 0.3, 0.5)) // 트럭 심볼이 먼저 튀어나옴
  const fly = ease(seg(tl, 0.46, 0.72)) // 달려온 점(화물)이 트럭 짐칸으로 쏙
  const bump = Math.sin(Math.PI * seg(tl, 0.72, 0.88)) // 화물이 들어간 순간 트럭이 출렁
  const tagIn = ease(seg(tl, 0.78, 1))

  // 단어 자리: 처음(양 끝) → 끝(심볼 + 화물잇다 한 덩어리가 가운데)
  const L = cx - (ICON + GAP + w1 + w2) / 2
  const x1 = mix(cx - D - w1, L + ICON + GAP, join)
  const x2 = mix(cx + D, L + ICON + GAP + w1, join)
  const ax = x1 + w1 + 22
  const bx = x2 - 22
  const runX = mix(ax, bx, draw)
  // 달려온 점 → 트럭 짐칸 가운데(로고 그림의 짐칸 자리)로 포물선, 들어가며 작아짐
  const iconCx = L + ICON / 2
  const boxX = L + CARGO[0] * ICON
  const boxY = cy - ICON / 2 + CARGO[1] * ICON
  const dotX = mix(runX, boxX, fly)
  const dotY = mix(cy, boxY, fly) - Math.sin(fly * Math.PI) * 110
  const dotOn = load > 0.2 && fly < 1
  // 로딩 중에는 달리는 점이 숨 쉬듯 커졌다 작아짐 (차오르는 중이라는 느낌)
  const breathe = tl > 0 ? 0 : 0.25 * Math.sin(load * 40)
  // 심볼: 제자리 → 휴대폰 화면 가운데로 줄어듦
  const e = ease(exit)
  const ie = into ? 0 : e // 덩어리째 들어갈 때는 아래 묶음(group)이 움직임
  const icx = mix(iconCx, to.x, ie)
  const icy = mix(cy, to.y, ie)
  const iscale = mix(mix(0.5, 1, iconIn) * (1 + 0.07 * bump), to.size / ICON, ie)
  // 덩어리째(into): 숨 고르듯 살짝 커지며 떠오름(준비) → 위로 둥글게 날아가며 기울었다 펴지고 작아져 to 자리로 착 (뒤에 잔상 세 겹)
  const windUp = ease(seg(exit, 0, 0.2))
  const go = ease(seg(exit, 0.14, 1))
  const k = to.size / ICON
  const flight = (q) => {
    const x = (to.x - cx) * q
    const y = (to.y - cy) * q - Math.sin(Math.PI * q) * 130 - 12 * windUp * (1 - q)
    const sc = mix(1 + 0.07 * windUp, k, q ** 0.85)
    const rot = 7 * Math.sin(Math.PI * q) * (1 - q * 0.4)
    return { transform: `translate(${x}px, ${y}px) rotate(${rot}deg) scale(${sc})`, transformOrigin: `${cx}px ${cy}px` }
  }
  const group = into ? flight(go) : undefined
  const jolt = land > 0 && land < 1 ? Math.sin(2 * Math.PI * land) * (1 - land) : 0 // 덜컹 (+ 위로 · 뒤로 기욺)
  const trail = into && go > 0.02 && go < 0.97

  const word = 'absolute left-0 top-0 whitespace-nowrap font-extrabold leading-none tracking-tight'
  const wordStyle = (x) => ({ fontSize: FONT, transform: `translate(${x}px, ${cy - FONT / 2 + (1 - wordsIn) * 24}px)`, opacity: wordsIn * (into ? 1 : gone) })

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-white" style={fade > 0 ? { opacity: 1 - fade } : undefined}>
      {/* 경로 선: 옅은 바탕 선 + 그려지는 선(킥 색) */}
      <svg className="absolute inset-0" width={w} height={h} style={{ opacity: wordsIn * (1 - join) * gone }}>
        <line x1={ax} y1={cy} x2={bx} y2={cy} stroke="rgba(255,255,255,0.18)" strokeWidth="2" strokeDasharray="2 10" strokeLinecap="round" />
        <line x1={ax} y1={cy} x2={runX} y2={cy} stroke="var(--color-peach-300)" strokeWidth="3" strokeLinecap="round" />
        <circle cx={ax} cy={cy} r="7" fill="none" stroke="white" strokeWidth="2.5" />
        <circle cx={bx} cy={cy} r="7" fill={draw >= 1 ? 'white' : 'none'} stroke="white" strokeWidth="2.5" />
      </svg>

      {/* 잔상: 조금 전 자리의 같은 로고가 옅고 흐리게 따라옴 */}
      {trail && [1, 2, 3].map((i) => (
        <div key={i} className="absolute inset-0" style={{ ...flight(Math.max(0, go - 0.055 * i)), opacity: (0.3 - 0.08 * i) * Math.sin(Math.PI * go), filter: `blur(${i}px)` }}>
          <span className="absolute left-0 top-0" style={{ transform: `translate(${L}px, ${cy - ICON / 2}px)` }}><LogoMark style={{ width: ICON, height: ICON, display: 'block' }} /></span>
          <span className={word} style={{ fontSize: FONT, transform: `translate(${L + ICON + GAP}px, ${cy - FONT / 2}px)` }}>화물잇다</span>
        </div>
      ))}
      <div className="absolute inset-0" style={group}>
      <span ref={w1Ref} className={word} style={wordStyle(x1)}>화물</span>
      <span ref={w2Ref} className={word} style={wordStyle(x2)}>잇다</span>

      {/* 달리는 점 (화물) */}
      {dotOn && (
        <span
          className="absolute left-0 top-0 h-4 w-4 rounded-full bg-peach-300 shadow-[0_0_24px_6px_rgba(255,176,142,0.45)]"
          style={{ transform: `translate(${dotX - 8}px, ${dotY - 8}px) scale(${mix(1 + breathe + 0.6 * Math.sin(fly * Math.PI), 0.3, seg(fly, 0.8, 1))})`, opacity: 1 - seg(fly, 0.85, 1) }}
        />
      )}

      {/* 로고 심볼 */}
      <span
        className="absolute left-0 top-0"
        style={{ transform: `translate(${icx - ICON / 2}px, ${icy - ICON / 2 - (4 / k) * Math.abs(jolt)}px) rotate(${-6 * jolt}deg) scale(${iscale})`, opacity: seg(tl, 0.3, 0.38) * (into ? 1 : 1 - seg(exit, 0.92, 1)) }}
      >
        <LogoMark style={{ width: ICON, height: ICON, display: 'block' }} />
      </span>
      </div>

      {/* 한 줄 소개 */}
      <p
        className="absolute left-0 top-0 w-full text-center text-[24px] font-semibold text-white/70"
        style={{ transform: `translateY(${cy + ICON / 2 + 28 + (1 - tagIn) * 16 + (into ? 18 * (1 - gone) : 0)}px)`, opacity: tagIn * gone, filter: into && gone < 1 ? `blur(${3 * (1 - gone)}px)` : undefined }}
      >
        {TAG}
      </p>
    </div>
  )
}

/** 휴대폰 · 태블릿 · 움직임 줄이기: 연출 없이 어두운 띠 위에 완성된 로고 + 한 줄 소개 (위아래는 흰색으로 이어짐) */
export function BrandStatic() {
  return (
    <div data-tone="dark" className="py-40 text-white" style={{ background: 'linear-gradient(var(--color-white), var(--color-slate-950) 22%, var(--color-slate-950) 78%, var(--color-white))' }}>
      <div className="flex flex-col items-center gap-5 px-4 text-center">
        <p className="flex items-center gap-3 text-[44px] font-extrabold tracking-tight sm:text-[60px]">
          <LogoMark className="h-14 w-14 shrink-0 sm:h-20 sm:w-20" />
          화물잇다
        </p>
        <p className="text-[20px] font-semibold text-white/70">{TAG}</p>
      </div>
    </div>
  )
}
