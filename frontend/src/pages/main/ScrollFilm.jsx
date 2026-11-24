import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { statusLabel } from '../../components/company/office'
import { EYEBROW_DARK, H2, WRAP, ease, useDesktop } from './shared'

// 메인 페이지 구간 (MainPage.jsx 에서 나눔)
// 단계 글자는 화주 화면 상태 이름(office statusLabel) 그대로. 흐름: 요청 등록 → 기사 지원 → 화주 선정 → 기사 수락 → 출발 · 상차 · 하차 → 화주 완료 확인
const STORY = [
  { video: '1-pack', short: '화물 등록', badge: statusLabel('REQUESTED'), t: '화물을 등록하면', d: '주소 · 화물 · 일정을 넣으면 요금이 바로 나오고, 요청은 모든 기사님의 요청 찾기에 올라가요.' },
  { video: '2-load', short: '기사 선정과 수락', badge: statusLabel('ASSIGNED'), t: '지원한 기사님 중에서\n골라 맡겨요', d: '차종과 톤수에 맞는 차가 있는 기사님만 지원할 수 있어요. 고른 기사님이 수락하면 배차가 확정되고, 우리 회사 기사님에게 바로 맡길 수도 있어요.' },
  { video: '3-drive', short: '운송 중 확인', badge: statusLabel('PICKED_UP'), t: '어느 단계인지\n화면에서 바로 봐요', d: '기사님이 출발 · 상차 · 하차를 누르면 시각과 함께 화주 화면에 남아요. 화면은 30초마다 저절로 확인해요.' },
  { video: '4-deliver', short: '하차와 완료 확인', badge: statusLabel('DELIVERED'), t: '하차가 끝나면\n완료 확인으로 마무리해요', d: '기사님이 하차를 마치면 화주가 완료 확인을 눌러 운송을 끝내요. 운송 기록과 요금은 그대로 남아요.' },
]

const clamp = (v) => Math.min(1, Math.max(0, v))

const seg = (p, a, b) => clamp((p - a) / (b - a))

const lerp = (a, b, t) => a + (b - a) * t

/** 섹션을 스크롤로 지나가는 정도 0~1 (섹션 위가 화면 위에 닿을 때 0, 섹션 끝이 화면 아래에 닿을 때 1) */
function useScrollProgress(ref) {
  const [p, setP] = useState(0)
  useEffect(() => {
    let raf = 0
    const measure = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const el = ref.current
        if (!el) return
        const r = el.getBoundingClientRect()
        const total = r.height - window.innerHeight
        setP(total > 0 ? clamp(-r.top / total) : 0)
      })
    }
    measure()
    window.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [ref])
  return p
}

/* 이미지 시퀀스: public/story/frames/f001~f255.webp (Pexels 영상 4개의 핵심 4~5초를 초당 15장으로 뽑은 것, 출처 story/video/CREDITS.txt)
 * 단계 경계(프레임 번호): 포장 0~59, 상차 60~119, 운송 120~179, 배송 180~254 */
const FRAME_COUNT = 255

const CHAPTER_START = [0, 60, 120, 180, FRAME_COUNT]

const HOLD = 0.15 // 단계 시작 후 이만큼은 화면을 멈추고 글을 먼저 보여줌

const frameUrl = (i) => `/story/frames/f${String(i + 1).padStart(3, '0')}.webp`

/**
 * 토스식 스크롤 재생: 섹션이 화면에 고정된 채, 스크롤한 만큼 프레임을 캔버스에 그려 영상이 재생되는 것처럼 보임.
 * 설명은 영상 위 왼쪽 아래에 겹쳐서 단계마다 나타났다 사라짐.
 * 움직임 줄이기면 단계별 정지 사진 + 설명으로 보여줌.
 */
export default function ScrollFilm() {
  // 휴대폰 · 태블릿(1024px 미만)은 연출 없이 정지 화면 (움직임 줄이기와 같게)
  const desk = useDesktop()
  const reduce = useReducedMotion() || !desk
  const sectionRef = useRef(null)
  const canvasRef = useRef(null)
  const imgs = useRef([])
  const drawRef = useRef(null)
  const [near, setNear] = useState(false)
  const [failed, setFailed] = useState(false)
  const p = useScrollProgress(sectionRef)

  const x = Math.min(p * FRAME_COUNT, FRAME_COUNT - 0.001) // 끝(100%)에서 1단계로 되돌아가던 버그 방지
  const chapter = Math.min(STORY.length - 1, Math.max(0, CHAPTER_START.findIndex((st, i) => x >= st && x < CHAPTER_START[i + 1])))
  const localT = (i) => clamp((x - CHAPTER_START[i]) / (CHAPTER_START[i + 1] - CHAPTER_START[i]))
  const a0 = CHAPTER_START[chapter]
  const b0 = CHAPTER_START[chapter + 1]
  const target = a0 + clamp((localT(chapter) - HOLD) / (1 - HOLD)) * (b0 - a0 - 1)
  const targetRef = useRef(0)
  useEffect(() => {
    targetRef.current = target
  }, [target])

  // 섹션이 가까워지면 프레임을 순서대로 불러옴
  useEffect(() => {
    const el = sectionRef.current
    if (!el || reduce) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '1200px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [reduce])

  useEffect(() => {
    if (!near) return
    for (let i = 0; i < FRAME_COUNT; i++) {
      if (imgs.current[i]) continue
      const img = new Image()
      img.decoding = 'async'
      img.src = frameUrl(i)
      if (i === 0) img.onerror = () => setFailed(true)
      img.onload = () => {
        if (i === 0) drawRef.current?.()
      }
      imgs.current[i] = img
    }
  }, [near])

  // 캔버스 그리기: 보이는 프레임이 목표 프레임을 부드럽게 따라감(관성) → 스크롤을 휙 내려도 배속처럼 튀지 않음
  useEffect(() => {
    if (!near) return
    let raf = 0
    let cur = targetRef.current
    let drawn = -1
    const draw = (force) => {
      const c = canvasRef.current
      if (!c) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.round(c.clientWidth * dpr)
      const h = Math.round(c.clientHeight * dpr)
      const resized = c.width !== w || c.height !== h
      if (resized) {
        c.width = w
        c.height = h
      }
      const want = Math.round(cur)
      if (want === drawn && !resized && !force) return
      let img = null
      for (let i = want; i >= 0; i--) {
        const cand = imgs.current[i]
        if (cand && cand.complete && cand.naturalWidth) {
          img = cand
          break
        }
      }
      if (!img) return
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight)
      const dw = img.naturalWidth * scale
      const dh = img.naturalHeight * scale
      c.getContext('2d').drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
      drawn = want
    }
    drawRef.current = () => draw(true)
    const tick = () => {
      const t = targetRef.current
      cur += (t - cur) * 0.08
      if (Math.abs(t - cur) < 0.05) cur = t
      draw(false)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const onResize = () => draw(true)
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
    }
  }, [near])

  // 단계 안에서의 진행도 → 설명 글 투명도 (처음 15%에 나타나고 마지막 15%에 사라짐)
  const textOpacity = (i) => {
    if (i !== chapter) return 0
    const t = localT(i)
    const fadeIn = i === 0 ? 1 : clamp(t / (HOLD * 0.8))
    const fadeOut = i === STORY.length - 1 ? 1 : clamp((1 - t) / 0.1)
    return Math.min(fadeIn, fadeOut)
  }

  const head = (
    <>
      <p className={EYEBROW_DARK}>이용 방법</p>
      <h2 className={`mt-2 ${H2}`}>요청부터 도착까지, 이렇게 움직여요</h2>
    </>
  )

  // 움직임 줄이기: 정지 사진 + 설명
  if (reduce || failed) {
    return (
      <section id="how" data-tone="dark" className="bg-[linear-gradient(var(--color-white),var(--color-slate-950)_12%,var(--color-slate-950)_88%,var(--color-white))] text-white">
        <div className={`${WRAP} py-32`}>
          {head}
          <ol className="mt-10 grid gap-10 md:grid-cols-2">
            {STORY.map((s, i) => (
              <li key={s.video}>
                {failed ? (
                  <div className="overflow-hidden rounded-2xl bg-gradient-to-b from-sky-100 to-indigo-50"><Scene p={(i + 1) / STORY.length} /></div>
                ) : (
                  <img src={frameUrl(Math.round((CHAPTER_START[i] + CHAPTER_START[i + 1]) / 2))} alt="" className="aspect-video w-full rounded-2xl object-cover" loading="lazy" />
                )}
                <p className="mt-4 text-sm font-semibold text-indigo-300">{String(i + 1).padStart(2, '0')} {s.badge}</p>
                <p className="mt-1 text-2xl font-bold">{s.short}</p>
                <p className="mt-2 text-[17px] leading-relaxed text-slate-300">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    )
  }

  return (
    <section id="how" data-tone="dark" ref={sectionRef} className="relative h-[600vh] bg-slate-950 text-white">
      <div className="sticky top-0 h-svh overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />

        {/* 글이 잘 읽히도록 왼쪽·아래 어둡게 */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-slate-950/50 md:bg-gradient-to-r md:from-slate-950/90 md:via-slate-950/45 md:to-transparent" />
        {/* 아래 단계 줄이 밝은 장면 위에서도 읽히게 아래쪽만 한 번 더 어둡게 */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-slate-950/85 to-transparent" />

        <div className={`${WRAP} relative flex h-full flex-col pb-10 pt-24 sm:pb-12`}>
          <div className="max-w-xl">{head}</div>

          {/* 단계 설명 (겹쳐두고 현재 단계만 보임). 가운데가 아니라 아래 단계 막대 바로 위에 붙임 */}
          <div className="relative mt-auto min-h-[15rem] max-w-xl sm:min-h-[14rem]" aria-live="polite">
            {STORY.map((s, i) => {
              const o = textOpacity(i)
              return (
                <div
                  key={s.video}
                  aria-hidden={i !== chapter}
                  className="absolute inset-x-0 bottom-0"
                  style={{ opacity: o, transform: `translateY(${(1 - o) * 16}px)` }}
                >
                  <p className="text-base font-semibold text-indigo-200 tabular-nums">
                    {String(i + 1).padStart(2, '0')} / {String(STORY.length).padStart(2, '0')} · {s.badge}
                  </p>
                  <p className="mt-3 whitespace-pre-line text-[30px] font-bold leading-[1.25] tracking-[-0.02em] sm:text-[44px]">{s.t}</p>
                  <p className="mt-4 text-[17px] leading-relaxed text-slate-200 sm:text-lg">{s.d}</p>
                </div>
              )
            })}
          </div>

          {/* 단계 진행 표시 */}
          <ol className="mt-8 grid grid-cols-4 gap-3" aria-label="진행 단계">
            {STORY.map((s, i) => {
              const fill = localT(i)
              return (
                <li key={s.video}>
                  <span className="block h-[3px] overflow-hidden rounded-full bg-white/20">
                    <span className="block h-full origin-left bg-white" style={{ transform: `scaleX(${fill})` }} />
                  </span>
                  <span className={`mt-2.5 hidden text-sm font-semibold sm:block ${i === chapter ? 'text-white' : 'text-slate-200'}`}>{s.short}</span>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
      {/* 앞뒤 섹션(흰색)과 끊기지 않게: 위는 흰색에서 어둡게, 아래는 어둡게에서 흰색으로 (섹션과 함께 스크롤되어 지나감) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[55svh] bg-gradient-to-b from-white via-white/70 to-transparent" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[55svh] bg-gradient-to-t from-white via-white/70 to-transparent" />
      <p className="sr-only">영상: Pexels 무료 영상. 실제 서비스 이용 장면이 아니에요.</p>
    </section>
  )
}

/**
 * 장면 (viewBox 800×420, 그림: Microsoft Fluent Emoji 3D, MIT — public/story/LICENSE-fluentui-emoji.txt)
 *  0.00~0.25 TV, 의자, 화분이 박스로 들어감
 *  0.25~0.50 트럭이 들어오고 박스가 실림
 *  0.50~0.75 트럭이 달려서 받는 곳 앞에 도착
 *  0.75~1.00 박스를 문 앞에 내려놓고 하차 완료
 */
const IMG = (n) => `/story/${n}.png`

function Scene({ p }) {
  const fall = [seg(p, 0.02, 0.12), seg(p, 0.07, 0.17), seg(p, 0.12, 0.22)].map(ease)
  const pop = seg(p, 0.2, 0.26)
  const truckIn = ease(seg(p, 0.27, 0.37))
  const load = ease(seg(p, 0.38, 0.48))
  const drive = ease(seg(p, 0.5, 0.74))
  const unload = ease(seg(p, 0.78, 0.9))
  const done = seg(p, 0.9, 0.97)

  const TRUCK_W = 250
  const truckX = lerp(-330, 50, truckIn) + lerp(0, 290, drive)
  const bobY = drive > 0 && drive < 1 ? Math.sin(p * 400) * 1.5 : 0
  // 트럭(뒤집어서 오른쪽을 봄) 짐칸 중심
  const cargoX = (tx) => tx + TRUCK_W * 0.36
  const cargoY = 268

  // 박스 위치 · 크기 · 투명도
  let px = 400
  let py = 316
  let ps = 1 + 0.14 * Math.sin(Math.PI * pop)
  let po = 1
  if (load > 0 && unload === 0) {
    px = lerp(400, cargoX(50), load)
    py = lerp(316, cargoY, load) - Math.sin(Math.PI * load) * 130
    ps = lerp(1, 0.45, load)
    po = load > 0.85 ? 1 - (load - 0.85) / 0.15 : 1
  }
  if (unload > 0) {
    px = lerp(cargoX(truckX), 655, unload)
    py = lerp(cargoY, 322, unload) - Math.sin(Math.PI * unload) * 120
    ps = lerp(0.45, 0.85, unload)
    po = Math.min(1, unload * 6)
  }
  const BOX = 112
  const items = [
    { n: 'tv', x0: 290, s: 92 },
    { n: 'chair', x0: 400, s: 84 },
    { n: 'plant', x0: 510, s: 80 },
  ]
  const checkScale = done === 0 ? 0 : 1 + 0.25 * Math.sin(Math.PI * Math.min(1, done * 1.4)) * (1 - done)

  return (
    <svg viewBox="0 0 800 420" className="block h-auto w-full" role="img" aria-label="TV, 의자, 화분이 박스에 담겨 트럭으로 받는 곳까지 운송되는 과정">
      {/* 구름 (천천히 흐름) */}
      <g transform={`translate(${-drive * 140} 0)`}>
        <image href={IMG('cloud')} x="70" y="26" width="110" height="110" opacity="0.95" />
        <image href={IMG('cloud')} x="470" y="10" width="90" height="90" opacity="0.85" />
        <image href={IMG('cloud')} x="860" y="40" width="100" height="100" opacity="0.9" />
      </g>
      {/* 나무 (트럭보다 빨리 지나감) */}
      <g transform={`translate(${-drive * 420} 0)`}>
        <image href={IMG('tree')} x="20" y="214" width="130" height="130" />
        <image href={IMG('tree')} x="520" y="230" width="110" height="110" />
        <image href={IMG('tree')} x="900" y="214" width="130" height="130" />
      </g>

      {/* 받는 곳 */}
      <image href={IMG('house')} x="590" y="150" width="210" height="210" style={{ opacity: 0.45 + 0.55 * seg(p, 0.45, 0.62) }} />

      {/* 도로 */}
      <rect x="0" y="352" width="800" height="68" className="fill-slate-300" />
      <rect x="0" y="352" width="800" height="5" className="fill-slate-400/60" />
      <g transform={`translate(${-((p * 3000) % 64)} 0)`} className="fill-white">
        {Array.from({ length: 15 }, (_, i) => (
          <rect key={i} x={i * 64} y="384" width="34" height="6" rx="3" />
        ))}
      </g>

      {/* 박스 그림자 */}
      {(load === 0 || unload === 1) && <ellipse cx={px} cy="364" rx={46 * ps} ry="7" className="fill-slate-900/15" />}

      {/* 물건들: 박스 뒤로 떨어짐 */}
      {load === 0 &&
        items.map((it, i) => {
          const t = fall[i]
          const x = lerp(it.x0, 400, t) - it.s / 2
          const y = lerp(-90, 268, t)
          const sc = lerp(1, 0.55, t)
          return (
            <g key={it.n} transform={`translate(${x + it.s / 2} ${y + it.s / 2}) scale(${sc}) rotate(${(1 - t) * (i - 1) * 18})`}>
              <image href={IMG(it.n)} x={-it.s / 2} y={-it.s / 2} width={it.s} height={it.s} />
            </g>
          )
        })}

      {/* 트럭 */}
      <ellipse cx={truckX + TRUCK_W / 2} cy="368" rx="112" ry="9" className="fill-slate-900/15" />
      <g transform={`translate(${truckX + TRUCK_W} ${150 + bobY}) scale(-1 1)`}>
        <image href={IMG('truck')} x="0" y="0" width={TRUCK_W} height={TRUCK_W} />
      </g>
      {/* 주행 바람 */}
      <g style={{ opacity: drive > 0.05 && drive < 0.95 ? 1 : 0 }} className="stroke-white" strokeWidth="5" strokeLinecap="round">
        <path d={`M${truckX - 10} 230h-46M${truckX - 22} 270h-60M${truckX - 6} 310h-38`} />
      </g>

      {/* 박스 */}
      <g transform={`translate(${px} ${py}) scale(${ps})`} style={{ opacity: po }}>
        <image href={IMG('package')} x={-BOX / 2} y={-BOX / 2} width={BOX} height={BOX} />
      </g>

      {/* 하차 완료 */}
      <g transform={`translate(655 ${232 - done * 8}) scale(${checkScale})`} style={{ opacity: done > 0 ? 1 : 0 }}>
        <image href={IMG('check')} x="-34" y="-34" width="68" height="68" />
      </g>
    </svg>
  )
}

/* ───────────── 기사 화면 예시 ───────────── */
