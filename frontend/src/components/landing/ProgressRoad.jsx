/*
 * 메인 "진행 상황" 아래 띠: 옆에서 본 길 위 정류장 6개 + 화물차 (ProgressPreview 가 phase 를 넘김)
 * - 정류장 = 요청 상세의 단계 줄과 같은 6단계(요청 등록 · 기사 수락 · 출발 · 상차 · 하차 · 완료 확인). 위 예시 창과 같은 박자로 바뀜.
 * - 지도 · 위치가 아님 (앱에 위치 기능이 없음): 지명 · 거리 없이 "몇 번째 단계인지"를 길 위 정류장으로 보여 주는 그림.
 * - 장면: 선정되면 차가 들어와 기다림 → 수락하면 첫 정류장 → 출발(배기 연기) → 상차(상자가 실림) → 하차(상자가 내려짐) → 완료 확인(도장)
 * - 차가 움직일 때만 살짝 덜컹 (한 번). transform · opacity 만. 움직임 줄이기면 마지막 장면 그대로.
 * - 그림이라 화면 읽기에서는 숨김 (위 창의 설명 한 줄이 같은 내용).
 * 모양: 옆에서 본 2.5D 길 (뒤 건물 실루엣 · 인도 턱 윗면/앞면 · 차도). 건물 줄은 차가 갈수록 조금씩 뒤로 밀려 깊이가 느껴짐(패럴랙스).
 *   표지판은 인도 위, 화물차는 차도 위. 화물차가 옆모습이라 길도 옆에서 본 모양으로 맞춤.
 * 높이: 섹션에서 내용(머리줄 64 · 제목 · 예시 창 464)을 빼고 남는 만큼 (1280×720 에서 110px ~ 높은 화면 220px). 차 크기도 같이 커짐.
 * 화물차: 컨셉 보드 옆모습(side-wing, 왼쪽을 봄)을 뒤집어 오른쪽으로 달림. 그림 속 색 hex 는 design.md 2.1 예외(그림 내부).
 */
const LABELS = ['요청 등록', '기사 수락', '출발', '상차', '하차', '완료 확인']
const X = LABELS.map((_, i) => 7 + i * 17.2) // 정류장 위치 (%, 내용 폭 기준)
// phase(0~6) → 끝난 정류장 수 · 차 위치(정류장 번호, 소수 = 사이)
const DONE = [1, 1, 2, 3, 4, 5, 6]
const AT = [-0.9, 0.45, 1, 2, 3, 4, 5]

// 뒤 건물 실루엣 (그림, 지어낸 장소 아님): [x, 폭, 높이]
const BLD = [[0, 70, 46], [64, 50, 70], [120, 90, 38], [206, 44, 82], [256, 80, 54], [340, 60, 66], [404, 100, 34], [500, 52, 76], [556, 84, 50],
  [646, 46, 88], [696, 96, 42], [796, 58, 64], [858, 76, 48], [938, 50, 80], [992, 92, 36], [1088, 60, 70], [1152, 82, 52], [1238, 48, 84],
  [1290, 98, 40], [1392, 56, 66], [1452, 80, 50], [1536, 64, 74]]

export default function ProgressRoad({ k, reduce }) {
  const done = DONE[k]
  const at = AT[k]
  const truckX = at < 0 ? X[0] - 14 : at % 1 ? X[Math.floor(at)] + (X[Math.ceil(at)] - X[Math.floor(at)]) * (at % 1) : X[at]
  const loaded = k === 4 // 상차 중 (상자가 실림)
  const unloaded = k >= 5 // 하차 뒤 (상자가 땅에)
  return (
    <div aria-hidden="true" className="pointer-events-none relative hidden h-[clamp(104px,calc(100svh-610px),220px)] w-full shrink-0 overflow-hidden md:block">
      {/* 뒤 건물 실루엣 (먼 줄 · 가까운 줄). 차가 갈수록 조금 뒤로 → 깊이 */}
      <div className="absolute inset-x-0 bottom-[calc(42%+14px)] top-[18%]">
        <svg viewBox="0 0 1600 100" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-[106%] transition-transform duration-[1600ms] ease-in-out motion-reduce:transition-none" style={{ transform: `translateX(${-(truckX / 100) * 3}%)` }}>
          {BLD.map(([x, w, h]) => <rect key={`f${x}`} x={x + 30} y={100 - h * 0.78} width={w * 0.9} height={h * 0.78} className="fill-slate-200/70" />)}
          {BLD.map(([x, w, h]) => <rect key={`n${x}`} x={x} y={100 - h * 0.55} width={w * 0.7} height={h * 0.55} rx="2" className="fill-slate-300/60" />)}
        </svg>
      </div>
      {/* 인도 턱: 윗면(밝게) + 앞면(어둡게) */}
      <div className="absolute inset-x-0 bottom-[calc(42%+6px)] h-2 bg-slate-200" />
      <div className="absolute inset-x-0 bottom-[42%] h-1.5 bg-slate-400" />
      {/* 차도: 위가 조금 밝은 아스팔트 + 가운데 점선 + 아래 가장자리 선 */}
      <div className="absolute inset-x-0 bottom-0 h-[42%] bg-gradient-to-b from-slate-600 to-slate-800">
        <div className="absolute inset-x-0 top-[46%] h-[3px] bg-[repeating-linear-gradient(90deg,rgb(248_250_252/0.8)_0_44px,transparent_44px_88px)]" />
        <div className="absolute inset-x-0 bottom-[12%] h-0.5 bg-slate-300/50" />
      </div>

      <div className="relative mx-auto h-full w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative h-full">
          {/* 정류장 표지판 (인도 위) */}
          {LABELS.map((t, i) => {
            const isDone = i < done
            const cur = i === done && k < 6
            return (
              <span key={t} className="absolute bottom-[calc(42%+14px)] flex -translate-x-1/2 flex-col items-center" style={{ left: `${X[i]}%` }}>
                <span className={`relative whitespace-nowrap rounded-md px-2.5 py-1 text-[14px] font-semibold leading-5 shadow-[0_8px_18px_rgba(15,23,42,0.12)] ring-1 transition-colors duration-500 motion-reduce:transition-none ${isDone ? 'bg-indigo-700 text-white ring-indigo-700' : cur ? 'bg-white text-indigo-700 ring-indigo-300' : 'bg-white text-slate-600 ring-slate-200'}`}>
                  {t}
                  {/* 완료 확인 도장 */}
                  {i === 5 && k === 6 && (
                    <span className="absolute -right-9 -top-5 grid h-11 w-11 -rotate-12 place-items-center rounded-full border-2 border-rose-600 bg-white/90 text-[14px] font-bold text-rose-600 motion-safe:animate-[road-stamp_360ms_cubic-bezier(.2,.8,.2,1)_350ms_both]">완료</span>
                  )}
                </span>
                <span className={`h-[clamp(6px,calc(100svh-760px),22px)] w-0.5 transition-colors duration-500 motion-reduce:transition-none ${isDone ? 'bg-indigo-700' : 'bg-slate-400'}`} />
              </span>
            )
          })}

          {/* 상차할 짐 (상차 정류장 옆 인도, 실리면 차 쪽으로 내려가며 사라짐) */}
          <span className="absolute bottom-[calc(42%+14px)] flex items-end gap-0.5" style={{ left: `calc(${X[3]}% + 30px)` }}>
            {[0, 1, 2].map((n) => (
              <span
                key={n}
                className={`block h-4 w-4 rounded-[3px] bg-amber-300 ring-1 ring-amber-500/60 transition-[translate,opacity] duration-500 ease-out motion-reduce:transition-none ${k >= 4 ? '-translate-x-9 translate-y-4 opacity-0' : 'opacity-100'}`}
                style={{ transitionDelay: k >= 4 && !reduce ? `${900 + n * 140}ms` : undefined }}
              />
            ))}
          </span>
          {/* 내린 짐 (하차 정류장 옆 인도) */}
          <span className="absolute bottom-[calc(42%+14px)] flex items-end gap-0.5" style={{ left: `calc(${X[4]}% + 30px)` }}>
            {[0, 1, 2].map((n) => (
              <span
                key={n}
                className={`block h-4 w-4 rounded-[3px] bg-amber-300 ring-1 ring-amber-500/60 transition-[translate,opacity] duration-500 ease-out motion-reduce:transition-none ${unloaded ? 'translate-x-0 translate-y-0 opacity-100' : '-translate-x-9 translate-y-4 opacity-0'}`}
                style={{ transitionDelay: k === 5 && !reduce ? `${1100 + n * 140}ms` : undefined }}
              />
            ))}
          </span>

          {/* 화물차: 내용 폭 판을 정류장 위치만큼 옮김 (transform 만) */}
          <span
            className="absolute inset-x-0 bottom-[16%] block transition-transform duration-[1600ms] ease-in-out motion-reduce:transition-none"
            style={{ transform: `translateX(${truckX}%)` }}
          >
            <span key={`bob-${k}`} className={`absolute bottom-0 left-0 block w-[clamp(84px,calc(100svh-640px),136px)] -translate-x-1/2 transition-opacity duration-700 motion-reduce:transition-none ${k === 0 ? 'opacity-0' : 'opacity-100'} ${reduce ? '' : 'road-bob'}`}>
              <span className="absolute inset-x-[6%] -bottom-1 h-2.5 rounded-[50%] bg-slate-950/45 blur-[3px]" />
              <img src="/trucks/side-wing.webp" width="187" height="94" alt="" draggable="false" loading="lazy" decoding="async" className="relative block h-auto w-full -scale-x-100 select-none" />
              {/* 실은 짐 표시 (상차 뒤 ~ 하차 전) */}
              <span className={`absolute -top-2 left-[34%] rounded-full bg-amber-300 px-2 text-[14px] font-bold leading-5 text-amber-950 ring-1 ring-amber-500/60 transition-opacity duration-300 motion-reduce:transition-none ${loaded ? 'opacity-100 delay-[1400ms]' : 'opacity-0'}`}>짐 3</span>
              {/* 출발: 배기 연기 두 번 (차 뒤 = 왼쪽) */}
              {k === 3 && !reduce && (
                <>
                  <span className="road-puff absolute bottom-[14%] left-[-6%] block h-3 w-3 rounded-full bg-slate-300" />
                  <span className="road-puff absolute bottom-[14%] left-[-6%] block h-3 w-3 rounded-full bg-slate-300 [animation-delay:220ms]" />
                </>
              )}
            </span>
          </span>
        </div>
      </div>
    </div>
  )
}
