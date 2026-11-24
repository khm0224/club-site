import { useId } from 'react'

/*
 * 메인 "진행 상황" 섹션 바닥 띠: 옆에서 본 거리 (ProgressPreview 가 phase k 를 넘김)
 * - 층: 하늘 → 먼 빌딩 → 가까운 건물(창문 · 옥상 설비) → 가로수 → 보도블록 → 연석(윗면 · 앞면) → 아스팔트(결 · 차선)
 *   빌딩 · 가로수 층은 차가 갈수록 서로 다른 속도로 조금씩 뒤로 밀림(패럴랙스) → 깊이.
 * - 길가: 정류장 표지판 6개 = 요청 상세 단계 줄과 같은 6단계 (요청 등록 · 기사 수락 · 출발 · 상차 · 하차 · 완료 확인), 사이사이 가로등.
 *   상차 정류장엔 물류창고(셔터 문 · 팔레트 위 상자), 하차 정류장엔 상점(차양 · 유리 진열창).
 * - 장면: 선정되면 차가 들어와 기다림 → 수락(전조등 두 번) → 출발(배기 연기) → 상차(상자가 하나씩 차 뒤로 들어가고 차체가 살짝 내려앉음)
 *   → 하차(상자가 하나씩 나와 상점 앞 팔레트에) → 완료 확인(표지판에 도장). 달리는 동안만 속도선 · 덜컹.
 * - 지도 · 위치가 아님 (지명 · 거리 없음, 앱에 위치 기능 없음). 그림이라 화면 읽기에서 숨김 (위 창의 설명 한 줄이 같은 내용).
 * - 움직임은 transform · opacity 만, 끝없는 반복 없음. 움직임 줄이기면 마지막 장면 그대로.
 * - 높이: 섹션에서 내용(머리줄 64 · 제목 · 예시 창 464)을 빼고 남는 만큼 (1280×720 에서 110px ~ 높은 화면 220px). 모든 크기가 이 높이(--h)에 비례.
 * 화물차: 컨셉 보드 옆모습(side-wing, 왼쪽을 봄)을 뒤집어 오른쪽으로 달림. 그림 속 색 hex 는 design.md 2.1 예외(SVG 그림 내부).
 */
const LABELS = ['요청 등록', '기사 수락', '출발', '상차', '하차', '완료 확인']
const X = LABELS.map((_, i) => 7 + i * 17.2) // 정류장 위치 (%, 내용 폭 기준)
const LAMPS = X.slice(0, -1).map((x, i) => (x + X[i + 1]) / 2 - 3)
// phase(0~6) → 끝난 정류장 수 · 차 위치(정류장 번호, 소수 = 사이)
const DONE = [1, 1, 2, 3, 4, 5, 6]
const AT = [-0.9, 0.55, 1, 2, 3, 4, 5]
const posOf = (at) => (at < 0 ? X[0] - 16 : at % 1 ? X[Math.floor(at)] + (X[Math.ceil(at)] - X[Math.floor(at)]) * (at % 1) : X[at])

// 빌딩 · 나무 배치 (고정 난수, 그릴 때마다 같음)
const SKY = (() => {
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const far = []
  for (let x = -30; x < 1650;) { const w = 34 + rnd() * 52; far.push([x, w, 80 + rnd() * 95]); x += w + 3 + rnd() * 14 }
  const mid = []
  for (let x = -20; x < 1650;) { const w = 60 + rnd() * 80; mid.push([x, w, 46 + rnd() * 62, rnd()]); x += w + 6 + rnd() * 26 }
  const trees = []
  for (let x = 10; x < 1650;) { trees.push([x, 13 + rnd() * 8, rnd()]); x += 64 + rnd() * 70 }
  return { far, mid, trees }
})()

const H = (n) => `calc(var(--h) * ${n})` // 띠 높이에 비례한 길이
const ROAD = 0.36 // 아스팔트 높이 (띠의 36%)
const WALK = 0.47 // 보도 뒤 끝 (건물 바닥)
const TRUCK_W = 'min(calc(var(--h) * 0.8), 150px)'
const BOX = `max(12px, ${H(0.11)})`
// 아스팔트 결 (SVG 노이즈)
const GRAIN = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .09 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")"

export default function ProgressRoad({ k, reduce }) {
  const uid = useId().replace(/:/g, '')
  const done = DONE[k]
  const x = posOf(AT[k])
  const p = x / 100 // 패럴랙스용 진행도
  const moving = !reduce && k > 0
  const tr = 'transition-transform duration-[1700ms] ease-[cubic-bezier(.45,.05,.25,1)] motion-reduce:transition-none'
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative hidden w-full shrink-0 overflow-hidden md:block"
      style={{ '--h': 'clamp(104px, calc(100svh - 610px), 220px)', height: 'var(--h)' }}
    >
      {/* 하늘: 섹션 바탕에서 지평선 쪽으로 아주 옅게 */}
      <div className="absolute inset-0 bg-gradient-to-b from-page via-slate-100 to-slate-200/70" />

      {/* 빌딩 · 가로수 (전체 폭, 층마다 다른 속도로 밀림) */}
      <svg viewBox="0 0 1600 200" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 w-[104%]" style={{ bottom: H(WALK), height: H(1 - WALK) }}>
        <defs>
          <pattern id={`${uid}-win`} width="11" height="10" patternUnits="userSpaceOnUse">
            <rect x="3" y="3" width="5" height="4" fill="#E3E8EF" />
          </pattern>
          <pattern id={`${uid}-strip`} width="9" height="200" patternUnits="userSpaceOnUse">
            <rect x="3" width="2" height="200" fill="#E8ECF2" />
          </pattern>
          <linearGradient id={`${uid}-haze`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#F5F6FA" stopOpacity="0.85" />
            <stop offset="1" stopColor="#F5F6FA" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g className={tr} style={{ transform: `translateX(${-p * 14}px)` }}>
          {SKY.far.map(([bx, w, h]) => (
            <g key={`f${bx}`}>
              <rect x={bx} y={200 - h} width={w} height={h} fill="#DCE2EA" />
              <rect x={bx} y={200 - h} width={w} height={h} fill={`url(#${uid}-strip)`} />
            </g>
          ))}
          <rect width="1650" height="200" fill={`url(#${uid}-haze)`} />
        </g>
        <g className={tr} style={{ transform: `translateX(${-p * 30}px)` }}>
          {SKY.mid.map(([bx, w, h, r]) => (
            <g key={`m${bx}`}>
              <rect x={bx} y={200 - h} width={w} height={h} fill="#CBD3DE" />
              <rect x={bx + 4} y={200 - h + 8} width={w - 8} height={h - 14} fill={`url(#${uid}-win)`} />
              <rect x={bx} y={200 - h} width={w} height="3" fill="#B7C1CE" />
              {r > 0.45 && <rect x={bx + w * 0.62} y={200 - h - 7} width={w * 0.18} height="7" fill="#B2BCCA" />}
              {r < 0.3 && <rect x={bx + w * 0.2} y={200 - h - 14} width="1.6" height="14" fill="#A6B0BF" />}
            </g>
          ))}
        </g>
        <g className={tr} style={{ transform: `translateX(${-p * 52}px)` }}>
          {SKY.trees.map(([tx, r, s]) => (
            <g key={`t${tx}`}>
              <rect x={tx - 1.6} y={200 - r * 1.3} width="3.2" height={r * 1.3} fill="#8A7F72" />
              <circle cx={tx} cy={200 - r * 1.75} r={r} fill="#A7BBAB" />
              <circle cx={tx + r * 0.35} cy={200 - r * 1.55} r={r * 0.72} fill="#94AC9B" />
              {s > 0.5 && <circle cx={tx - r * 0.45} cy={200 - r * 2.05} r={r * 0.55} fill="#B5C7B8" />}
            </g>
          ))}
        </g>
      </svg>

      {/* 보도블록 · 연석 · 아스팔트 (전체 폭) */}
      <div className="absolute inset-x-0 bg-slate-200" style={{ bottom: H(ROAD + 0.045), height: H(WALK - ROAD - 0.045), backgroundImage: 'repeating-linear-gradient(90deg, transparent 0 55px, rgb(148 163 184 / 0.35) 55px 56px), linear-gradient(180deg, rgb(255 255 255 / 0.55), transparent 40%)' }} />
      <div className="absolute inset-x-0 bg-slate-100" style={{ bottom: H(ROAD + 0.025), height: H(0.02) }} />
      <div className="absolute inset-x-0 bg-gradient-to-b from-slate-400 to-slate-500" style={{ bottom: H(ROAD), height: H(0.025) }} />
      <div className="absolute inset-x-0 bottom-0" style={{ height: H(ROAD), backgroundImage: `${GRAIN}, linear-gradient(180deg, #2F3541 0%, #3B424F 22%, #343A46 100%)` }}>
        {/* 연석 그늘 · 차선 · 길 가장자리 */}
        <div className="absolute inset-x-0 top-0 h-[16%] bg-gradient-to-b from-black/25 to-transparent" />
        <div className="absolute inset-x-0 top-[52%] h-[3px] -translate-y-1/2" style={{ backgroundImage: 'repeating-linear-gradient(90deg, rgb(241 245 249 / 0.82) 0 46px, transparent 46px 96px)' }} />
        <div className="absolute inset-x-0 bottom-[10%] h-0.5 bg-slate-300/35" />
      </div>

      {/* 내용 폭에 맞춘 길가 (정류장 · 가로등 · 창고 · 상점 · 상자 · 화물차) */}
      <div className="relative mx-auto h-full w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative h-full">
          {/* 가로등 */}
          {LAMPS.map((lx) => (
            <svg key={lx} viewBox="0 0 30 120" preserveAspectRatio="xMidYMax meet" className="absolute -translate-x-1/2" style={{ left: `${lx}%`, bottom: H(WALK - 0.03), height: H(0.5) }}>
              <rect x="13.5" y="18" width="2.6" height="100" fill="#6B7586" />
              <rect x="11" y="114" width="7.6" height="6" rx="1" fill="#5B6577" />
              <path d="M14.8 20 Q15 10 25 11" fill="none" stroke="#6B7586" strokeWidth="2.2" />
              <rect x="21" y="9.5" width="9" height="4" rx="2" fill="#475163" />
              <rect x="22.5" y="13" width="6" height="1.6" rx=".8" fill="#FEF3C7" />
            </svg>
          ))}

          {/* 상차: 물류창고 (셔터 문) */}
          <Warehouse style={{ left: `calc(${X[3]}% + ${H(0.28)})`, bottom: H(WALK - 0.02), height: `min(${H(0.44)}, 96px)` }} />
          {/* 하차: 상점 (차양 · 진열창) */}
          <Shop style={{ left: `calc(${X[4]}% + ${H(0.3)})`, bottom: H(WALK - 0.02), height: `min(${H(0.4)}, 88px)` }} />

          {/* 상차할 상자 (창고 앞 팔레트 → 차 뒤로 하나씩 들어감) */}
          <Pallet style={{ left: `calc(${X[3]}% - ${TRUCK_W} * 0.42)`, bottom: H(ROAD + 0.05) }} />
          {[0, 1, 2].map((n) => (
            <Box
              key={`in${n}`}
              style={{
                left: `calc(${X[3]}% - ${TRUCK_W} * 0.42 + ${BOX} * ${n === 2 ? 0.5 : n} - ${BOX} * 0.55)`,
                bottom: `calc(${H(ROAD + 0.07)} + ${BOX} * ${n === 2 ? 0.86 : 0})`,
                transitionDelay: k >= 4 && !reduce ? `${1750 + (2 - n) * 150}ms` : undefined,
              }}
              className={k >= 4 ? 'translate-x-[60%] translate-y-[70%] opacity-0' : 'opacity-100'}
            />
          ))}
          {/* 내린 상자 (차 뒤에서 하나씩 나와 상점 앞 팔레트에) */}
          <Pallet style={{ left: `calc(${X[4]}% - ${TRUCK_W} * 0.42)`, bottom: H(ROAD + 0.05) }} />
          {[0, 1, 2].map((n) => (
            <Box
              key={`out${n}`}
              style={{
                left: `calc(${X[4]}% - ${TRUCK_W} * 0.42 + ${BOX} * ${n === 2 ? 0.5 : n} - ${BOX} * 0.55)`,
                bottom: `calc(${H(ROAD + 0.07)} + ${BOX} * ${n === 2 ? 0.86 : 0})`,
                transitionDelay: k === 5 && !reduce ? `${1750 + n * 150}ms` : undefined,
              }}
              className={k >= 5 ? 'opacity-100' : 'translate-x-[60%] translate-y-[70%] opacity-0'}
            />
          ))}

          {/* 정류장 표지판 */}
          {LABELS.map((t, i) => {
            const isDone = i < done
            const cur = i === done && k < 6
            return (
              <span key={t} className="absolute z-10 flex -translate-x-1/2 flex-col items-center" style={{ left: `${X[i]}%`, bottom: H(WALK - 0.05) }}>
                <span
                  key={`${t}-${isDone}-${cur}`}
                  className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-md py-1 pl-1 pr-2.5 text-[14px] font-semibold leading-5 shadow-[0_6px_14px_rgba(15,23,42,0.14)] ring-1 transition-colors duration-500 motion-reduce:transition-none ${isDone ? 'bg-indigo-700 text-white ring-indigo-800' : cur ? 'bg-white text-indigo-700 ring-indigo-400 motion-safe:animate-[co-pop_320ms_var(--co-eo)_both]' : 'bg-white/95 text-slate-600 ring-slate-300'}`}
                >
                  <span className={`grid h-5 min-w-5 place-items-center rounded px-1 text-[14px] font-bold tabular-nums leading-none ${isDone ? 'bg-white/20 text-white' : cur ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-600'}`}>{i + 1}</span>
                  {t}
                  {/* 완료 확인 도장 */}
                  {i === 5 && k === 6 && (
                    <span className="absolute -right-10 -top-6 grid h-12 w-12 -rotate-12 place-items-center rounded-full border-[2.5px] border-rose-600/90 text-[14px] font-extrabold tracking-wider text-rose-600/90 mix-blend-multiply motion-safe:animate-[road-stamp_380ms_cubic-bezier(.2,.8,.2,1)_500ms_both]">
                      <span className="absolute inset-[3px] rounded-full border border-rose-600/70" />
                      완료
                    </span>
                  )}
                </span>
                <span className="w-[3px] rounded-b-sm bg-gradient-to-r from-slate-500 to-slate-400" style={{ height: H(0.13) }} />
              </span>
            )
          })}

          {/* 화물차: 내용 폭 판을 정류장 위치만큼 옮김 (transform 만) */}
          <span className={`absolute inset-x-0 z-20 block ${tr}`} style={{ bottom: H(0.07), transform: `translateX(${x}%)` }}>
            <span key={`car-${k}`} className={`absolute bottom-0 left-0 block -translate-x-1/2 transition-opacity duration-700 motion-reduce:transition-none ${k === 0 ? 'opacity-0' : 'opacity-100'}`} style={{ width: TRUCK_W }}>
              {/* 바닥 그림자 */}
              <span className="absolute inset-x-[4%] -bottom-[3px] h-[10%] rounded-[50%] bg-black/45 blur-[3px]" />
              {/* 달리는 동안 속도선 (차 뒤) */}
              {moving && (
                <span className="road-speed absolute right-[100%] top-[34%] block w-[38%]">
                  <span className="block h-[2px] rounded-full bg-gradient-to-l from-slate-400/70 to-transparent" />
                  <span className="mt-[7px] ml-[18%] block h-[2px] rounded-full bg-gradient-to-l from-slate-400/60 to-transparent" />
                  <span className="mt-[7px] ml-[8%] block h-[2px] rounded-full bg-gradient-to-l from-slate-400/50 to-transparent" />
                </span>
              )}
              <span className={`relative block ${reduce ? '' : k === 4 ? 'road-load' : 'road-bob'}`}>
                <img src="/trucks/side-wing.webp" width="187" height="94" alt="" draggable="false" loading="lazy" decoding="async" className="relative block h-auto w-full -scale-x-100 select-none" />
                {/* 전조등 (수락하면 두 번 깜빡) */}
                <span className={`absolute right-[2%] top-[58%] block h-[16%] w-[16%] rounded-full bg-[radial-gradient(closest-side,rgb(254_243_199/0.95),rgb(253_224_71/0.35),transparent)] ${k === 2 && !reduce ? 'road-blink' : 'opacity-0'}`} />
              </span>
              {/* 출발: 배기 연기 (차 뒤 아래) */}
              {k === 3 && !reduce && (
                <>
                  <span className="road-puff absolute bottom-[10%] left-[-4%] block h-[22%] w-[13%] rounded-full bg-[radial-gradient(closest-side,rgb(203_213_225/0.9),transparent)]" />
                  <span className="road-puff absolute bottom-[10%] left-[-4%] block h-[22%] w-[13%] rounded-full bg-[radial-gradient(closest-side,rgb(203_213_225/0.9),transparent)] [animation-delay:240ms]" />
                  <span className="road-puff absolute bottom-[10%] left-[-4%] block h-[22%] w-[13%] rounded-full bg-[radial-gradient(closest-side,rgb(203_213_225/0.9),transparent)] [animation-delay:480ms]" />
                </>
              )}
            </span>
          </span>
        </div>
      </div>
    </div>
  )
}

/** 골판지 상자 (윗면 · 앞면 · 옆면 · 테이프) */
function Box({ style, className = '' }) {
  return (
    <svg viewBox="0 0 40 40" className={`absolute z-[5] transition-[translate,opacity] duration-500 ease-[cubic-bezier(.4,0,.2,1)] motion-reduce:transition-none ${className}`} style={{ width: BOX, height: BOX, ...style }}>
      <path d="M3 14 L10 8 L37 8 L30 14 Z" fill="#E9C793" />
      <path d="M30 14 L37 8 L37 31 L30 37 Z" fill="#BE8E55" />
      <rect x="3" y="14" width="27" height="23" fill="#D7A86B" />
      <path d="M14.5 14 L21.5 8 L25 8 L18 14 Z" fill="#F3DFBA" />
      <rect x="14.5" y="14" width="3.5" height="9" fill="#EFD5A8" />
      <rect x="5" y="30" width="7" height="4" fill="#F7F1E6" opacity=".9" />
    </svg>
  )
}

/** 나무 팔레트 */
function Pallet({ style }) {
  return (
    <svg viewBox="0 0 60 10" preserveAspectRatio="none" className="absolute z-[4]" style={{ width: `calc(${BOX} * 2.3)`, height: `calc(${BOX} * 0.36)`, ...style }}>
      <rect y="0" width="60" height="3.4" fill="#B48C5D" />
      <rect x="2" y="3.4" width="7" height="6.6" fill="#8D6A43" />
      <rect x="26.5" y="3.4" width="7" height="6.6" fill="#8D6A43" />
      <rect x="51" y="3.4" width="7" height="6.6" fill="#8D6A43" />
    </svg>
  )
}

/** 물류창고: 골강판 벽 · 지붕 · 셔터 문 · 차양 · 창 띠 */
function Warehouse({ style }) {
  return (
    <svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMax meet" className="absolute -translate-x-1/2" style={{ aspectRatio: '2 / 1', ...style }}>
      <defs>
        <pattern id="wh-rib" width="6" height="100" patternUnits="userSpaceOnUse"><rect width="1.4" height="100" fill="#C3CBD6" /></pattern>
        <pattern id="wh-slat" width="10" height="5" patternUnits="userSpaceOnUse"><rect width="10" height="1" fill="#9EA9B8" /></pattern>
      </defs>
      <rect x="0" y="18" width="200" height="82" fill="#D8DEE7" />
      <rect x="0" y="18" width="200" height="82" fill="url(#wh-rib)" />
      <path d="M-4 18 L100 6 L204 18 Z" fill="#8792A3" />
      <rect x="-4" y="16" width="208" height="5" fill="#76829A" />
      <rect x="14" y="34" width="80" height="12" fill="#B9C6D6" />
      <path d="M14 34h80M34 34v12M54 34v12M74 34v12" stroke="#97A4B6" strokeWidth="1.2" />
      <rect x="108" y="38" width="80" height="6" fill="#6B7689" />
      <rect x="114" y="44" width="68" height="56" fill="#B3BCC9" />
      <rect x="114" y="44" width="68" height="56" fill="url(#wh-slat)" />
      <rect x="111" y="44" width="3" height="56" fill="#8F9AAB" />
      <rect x="182" y="44" width="3" height="56" fill="#8F9AAB" />
      <rect x="0" y="96" width="200" height="4" fill="#B4BDC9" />
    </svg>
  )
}

/** 상점: 처마 · 줄무늬 차양 · 유리 진열창 · 문 */
function Shop({ style }) {
  return (
    <svg viewBox="0 0 190 100" preserveAspectRatio="xMidYMax meet" className="absolute -translate-x-1/2" style={{ aspectRatio: '1.9 / 1', ...style }}>
      <defs>
        <linearGradient id="sh-glass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#B4C2D6" />
          <stop offset="1" stopColor="#DCE3ED" />
        </linearGradient>
        <pattern id="sh-stripe" width="20" height="20" patternUnits="userSpaceOnUse">
          <rect width="10" height="20" fill="#4F46E5" />
          <rect x="10" width="10" height="20" fill="#F8FAFC" />
        </pattern>
      </defs>
      <rect x="0" y="12" width="190" height="88" fill="#EEF1F6" />
      <rect x="-3" y="6" width="196" height="8" fill="#CBD3DE" />
      <rect x="10" y="20" width="170" height="8" fill="#DDE3EC" />
      <path d="M6 30 H184 L180 44 H10 Z" fill="url(#sh-stripe)" />
      <path d="M10 44 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 q4.25 5 8.5 0 Z" fill="#4338CA" opacity=".9" />
      <path d="M6 30 H184 L180 44 H10 Z" fill="#000" opacity=".06" />
      <rect x="14" y="52" width="108" height="42" fill="url(#sh-glass)" />
      <path d="M50 52v42M86 52v42" stroke="#8E9AAD" strokeWidth="1.6" />
      <path d="M22 90 L44 56 M30 92 L52 58 M64 90 L82 62" stroke="#fff" strokeWidth="2" opacity=".35" />
      <rect x="132" y="50" width="40" height="50" fill="#8E9AAD" />
      <rect x="137" y="55" width="30" height="28" fill="url(#sh-glass)" />
      <rect x="160" y="74" width="2.4" height="9" rx="1" fill="#5B6577" />
      <rect x="0" y="96" width="190" height="4" fill="#C3CBD6" />
    </svg>
  )
}
