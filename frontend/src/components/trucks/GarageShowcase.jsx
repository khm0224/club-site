import TruckPhoto from './TruckPhoto'
import { TRUCK_HERO, truckImg } from './truckImages'
import { TONNAGES, isCommercialPlate } from '../../utils/format'

/*
 * 차량 등록 화면 오른쪽 "차고" 미리보기 (게임 차고에서 차를 고르는 느낌)
 * - 고른 차종의 화물차(컨셉 보드 사진)가 오른쪽에서 들어와 쇼룸 턴테이블 위에 멈춤 (차종이 바뀔 때마다 다시 들어옴)
 * - 적재 톤수에 따라 차 크기가 커지고 작아짐 (크기 눈금은 아래 정보줄)
 * - 2D지만 실제 쇼룸처럼: 금속 골판 벽 · 천장 LED 바 + 번짐 · 부드러운 빛 웅덩이 · 광택 콘크리트 바닥(잡티 질감 · 원근 줄눈)
 *   · 금속 턴테이블 · 바퀴 밑 접지 그림자 · 바닥 반사 · 가장자리 어둡게(비네트)
 * - 연출 (차종을 바꿀 때마다 다시): 오른쪽에서 달려 들어옴 — 휠이 빠르게 돌다 감속하며 멈춤 · 멈출 때 살짝 앞으로 쏠림
 *   → 전조등 켜짐 + 바닥에 빛 · 배기 연기 한 번 크게 → 공회전(미세 떨림 · 작은 연기 세 번) · 차체 위로 빛줄기 한 번
 *   모든 움직임은 등장(또는 차종 변경) 후 5초 안에 끝남 (무한 반복 없음)
 *   휠은 사진에서 따로 잘라 둔 원형 휠(public/trucks/*-rim*.webp)을 제자리에서 돌림
 *   모두 CSS transform · opacity (index.css gw-*), 움직임 줄이기면 멈춘 그림
 * - 숫자(제원)는 지어내지 않고 고른 값만 보여 줌
 * - 동작 줄이기 설정이면 들어오는 움직임 · 회전판 · 조명 깜빡임 없음 (index.css garage-*)
 * props: type(CARGO | BOX | WING_BODY | REFRIGERATED | FREEZER), label(카고 …), tonnage('1' ~ '25'), plate(입력 중인 번호)
 * tone="console"(기사 차량 등록, 작은모양_통일 규칙 3 · 4 · 5 · 15): 움직임 없음(끝 모양 · 크기 바뀜도 바로) · 판 모서리 0 · 판 그림자 없음 · 글자 14px 이상 · 번호판 4px. 기본은 그대로
 */
// 차종별 컨셉 보드 사진 (카고는 큰 사진이 있어서 그걸 씀)
const imgOf = (type) => (type === 'CARGO' || !type ? TRUCK_HERO : truckImg(type))
const TON_MIN = 1
const TON_MAX = 25

/** 톤수 → 크기 배율 (1톤 0.56 ~ 25톤 1.0, 로그 눈금이라 작은 차끼리도 차이가 보임) */
const tonScale = (ton) => {
  const t = Math.min(TON_MAX, Math.max(TON_MIN, Number(ton) || TON_MIN))
  return 0.56 + 0.44 * (Math.log(t) / Math.log(TON_MAX))
}

export default function GarageShowcase({ type, label, tonnage, plate, tone }) {
  const con = tone === 'console'
  const img = imgOf(type)
  const scale = tonScale(tonnage)
  return (
    <figure className={`relative overflow-hidden bg-[#07090F] text-white ${con ? 'gw-still rounded-none' : 'rounded-lg shadow-[0_18px_40px_rgba(2,6,23,0.35)]'}`} aria-label={`${label} ${tonnage}톤 미리보기`}>
      <div className="relative aspect-[16/11] w-full overflow-hidden">
        {/* ① 뒷벽: 어두운 금속 골판 (세로 골 + 위쪽이 더 어두움) */}
        <div className="absolute inset-x-0 top-0 h-[60%] bg-[linear-gradient(180deg,#05070C_0%,#111827_55%,#1C2333_100%)]" aria-hidden="true" />
        {!con && <div className="absolute inset-x-0 top-0 h-[60%] opacity-60 [background-image:repeating-linear-gradient(90deg,rgba(255,255,255,0.05)_0_2px,transparent_2px_26px,rgba(0,0,0,0.35)_26px_28px,transparent_28px_54px)]" aria-hidden="true" />}
        {/* 벽 아래 걸레받이 + 벽과 바닥이 만나는 선의 어두움 */}
        <div className="absolute inset-x-0 top-[58%] h-[2.2%] bg-[linear-gradient(180deg,#2A3245,#0B0F18)]" aria-hidden="true" />

        {/* ② 뒤쪽 은은한 남색 빛 (차 뒤 후광) */}
        <div className="absolute left-1/2 top-[20%] h-[55%] w-[80%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(99,102,241,0.28),transparent)]" aria-hidden="true" />

        {/* ③ 천장 LED 바 3줄 + 번짐 + 아래로 내려오는 부드러운 빛 (차종이 바뀌면 한 번 깜빡) */}
        <div key={type} className="garage-light absolute inset-0" aria-hidden="true">
          {[22, 50, 78].map((x) => (
            <div key={x} className="absolute top-0 -translate-x-1/2" style={{ left: `${x}%`, width: '19%' }}>
              <div className={`mx-auto h-[7px] w-full bg-gradient-to-b from-white to-slate-200 ${con ? '' : 'rounded-b-sm shadow-[0_0_18px_6px_rgba(255,255,255,0.55),0_0_60px_18px_rgba(165,180,252,0.25)]'}`} />
              <div className="mx-auto h-[300px] w-[170%] -translate-x-[20%] bg-[radial-gradient(60%_100%_at_50%_0%,rgba(255,255,255,0.20),transparent_70%)] [clip-path:polygon(38%_0,62%_0,100%_100%,0_100%)]" />
            </div>
          ))}
        </div>

        {/* ④ 바닥: 광택 콘크리트 (아래로 갈수록 밝게) + 잡티 질감 + 원근 줄눈 */}
        <div className="absolute inset-x-0 bottom-0 top-[60%] bg-[linear-gradient(180deg,#121826_0%,#1B2232_45%,#242C3D_100%)]" aria-hidden="true" />
        <svg className="absolute inset-x-0 bottom-0 top-[60%] h-[40%] w-full opacity-[0.22] mix-blend-overlay" aria-hidden="true">
          <filter id="gw-grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" /><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.9 0" /></filter>
          <rect width="100%" height="100%" filter="url(#gw-grain)" />
        </svg>
        <svg viewBox="0 0 800 220" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 top-[60%] h-[40%] w-full" aria-hidden="true">
          <g stroke="#FFFFFF" strokeOpacity="0.06" strokeWidth="1.5">
            {[-500, -250, 0, 150, 300, 400, 500, 650, 800, 1050, 1300].map((x) => <line key={x} x1={400 + (x - 400) * 0.35} y1="0" x2={x} y2="220" />)}
            {[18, 46, 86, 140, 210].map((y) => <line key={y} x1="0" y1={y} x2="800" y2={y} />)}
          </g>
        </svg>
        {/* 천장 조명이 바닥에 비친 빛 웅덩이 */}
        <div className="absolute bottom-[8%] left-1/2 h-[30%] w-[86%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(226,232,240,0.20),transparent)]" aria-hidden="true" />

        {/* ⑤ 금속 턴테이블 (윗면 광택 · 테두리 하이라이트 · 옆면 두께) */}
        <div className="absolute bottom-[10%] left-1/2 h-[19%] w-[78%] -translate-x-1/2" aria-hidden="true">
          <div className="absolute inset-x-0 bottom-0 h-[86%] rounded-[50%] bg-[linear-gradient(180deg,#0B0F18,#05070C)] shadow-[0_18px_30px_rgba(0,0,0,0.55)]" />
          <div className="absolute inset-x-0 top-0 h-[86%] rounded-[50%] bg-[radial-gradient(120%_120%_at_50%_25%,#3A4356_0%,#222939_45%,#141A26_100%)] ring-1 ring-white/15" />
          <div className="garage-spin-ring absolute inset-[7%_5%_21%] rounded-[50%] border border-white/10" />
          <div className="absolute inset-x-[18%] top-[6%] h-[24%] rounded-[50%] bg-white/10 blur-[6px]" />
        </div>

        {/* ⑥ 화물차: 톤수만큼 커짐 (바닥 기준), 차종이 바뀌면 오른쪽에서 들어옴 */}
        <div className="absolute inset-x-0 bottom-[16%] flex justify-center">
          <div className={`w-[72%] origin-bottom ${con ? '' : 'transition-transform duration-500 ease-out motion-reduce:transition-none'}`} style={{ transform: `scale(${scale})` }}>
            <div key={type} className="garage-drive-in relative">
              {/* 접지 그림자: 넓고 옅은 것 + 바퀴 밑 진한 것 */}
              <div className="absolute inset-x-[2%] -bottom-[3%] h-[14%] rounded-[50%] bg-black/55 blur-[10px]" aria-hidden="true" />
              <div className="absolute inset-x-[10%] -bottom-[1%] h-[6%] rounded-[50%] bg-black/70 blur-[3px]" aria-hidden="true" />
              {/* 전조등 빛이 바닥에 닿는 자국 (앞 = 왼쪽) */}
              <div className="gw-beam-floor absolute -left-[22%] bottom-[-6%] h-[22%] w-[48%] rounded-[50%] bg-[radial-gradient(closest-side,rgba(254,240,138,0.35),transparent)] blur-[4px]" aria-hidden="true" />

              {/* 차체: 공회전 떨림은 이 상자, 사진 · 휠 · 불빛이 같이 움직임 */}
              <div className="gw-idle relative">
                <TruckPhoto img={img} eager shadow={false} imgClassName="relative [filter:drop-shadow(0_2px_1px_rgba(0,0,0,0.5))_contrast(1.04)]" />
                {/* 휠: 사진의 휠 자리에 원형 휠을 겹쳐 돌림 (가로로 눌러 원근 맞춤) */}
                {img.rig?.rims.map((r) => (
                  <span key={r.src} className="absolute" style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%` }} aria-hidden="true">
                    <span className="absolute left-1/2 top-0 block aspect-square h-full" style={{ transform: `translateX(-50%) scaleX(${r.sx})` }}>
                      <img src={r.src} alt="" draggable="false" className="gw-rim block h-full w-full select-none" />
                    </span>
                  </span>
                ))}
                {/* 차체 위 부드러운 조명 (위 밝게 · 아래 어둡게) + 가끔 지나가는 빛줄기 — 사진 모양으로 잘라서 차에만 */}
                <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ WebkitMaskImage: `url(${img.src})`, maskImage: `url(${img.src})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%' }} aria-hidden="true">
                  <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),transparent_40%,rgba(2,6,23,0.2))]" />
                  <div className="gw-sheen absolute -inset-y-4 left-0 w-[22%] bg-[linear-gradient(100deg,transparent,rgba(255,255,255,0.45),transparent)]" />
                </div>
                {/* 전조등 켜짐 */}
                {img.rig?.lights.map((l, i) => (
                  <span key={i} className="gw-light absolute h-[11%] w-[7%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,251,235,1),rgba(253,230,138,0.55)_45%,transparent)] mix-blend-screen" style={{ left: `${l.x}%`, top: `${l.y}%` }} aria-hidden="true" />
                ))}
                {/* 배기 연기: 도착할 때 크게 한 번 + 공회전 작은 연기 (뒤 = 오른쪽 아래) */}
                {img.rig?.exhaust && (
                  <span className="absolute h-[9%] w-[4%]" style={{ left: `${img.rig.exhaust.x}%`, top: `${img.rig.exhaust.y}%` }} aria-hidden="true">
                    <span className="gw-smoke-burst absolute inset-0 rounded-full bg-slate-400/70 blur-[3px]" />
                    <span className="gw-smoke gw-smoke-1 absolute inset-0 rounded-full bg-slate-300/60 blur-[2px]" />
                    <span className="gw-smoke gw-smoke-2 absolute inset-0 rounded-full bg-slate-300/60 blur-[2px]" />
                    <span className="gw-smoke gw-smoke-3 absolute inset-0 rounded-full bg-slate-300/60 blur-[2px]" />
                  </span>
                )}
              </div>

              {/* 바닥 반사: 사진을 뒤집어 흐리고 아래로 사라지게 */}
              <div className="pointer-events-none absolute inset-x-0 top-full h-[38%] scale-y-[-1] overflow-hidden opacity-[0.22] blur-[1.5px] [mask-image:linear-gradient(to_top,#000,transparent_75%)]" aria-hidden="true">
                <div className="absolute inset-x-0 bottom-0"><TruckPhoto img={img} shadow={false} /></div>
              </div>
            </div>
          </div>
        </div>

        {/* ⑦ 가장자리 어둡게 (비네트) */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_45%,transparent_55%,rgba(0,0,0,0.65)_100%)]" aria-hidden="true" />

        {/* 머리 글자 */}
        <div className="absolute left-5 top-4 sm:left-6 sm:top-5">
          <p className={con ? 'text-[14px] font-bold text-indigo-200' : 'text-[12px] font-semibold text-indigo-300'}>내 차고</p>
          <p className="mt-1 text-[22px] font-bold leading-tight sm:text-[26px]">
            {label} <span className="tabular-nums text-indigo-200">{tonnage}톤</span>
          </p>
        </div>
      </div>

      {/* 아래 정보줄: 번호판 · 고른 값 · 크기 눈금 (유리판 느낌) */}
      <figcaption className={`relative grid grid-cols-1 items-center gap-4 border-t border-white/10 bg-[linear-gradient(180deg,#111726,#0A0E17)] px-5 py-4 ${con ? '' : 'shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'} sm:grid-cols-[auto_auto_minmax(0,1fr)] sm:gap-6 sm:px-6`}>
        <Plate value={plate} con={con} />
        <div className="flex gap-6">
          <Spec label="차종" value={label} con={con} />
          <Spec label="적재" value={<><span className="tabular-nums">{tonnage}</span><span className={`ml-0.5 font-semibold text-slate-400 ${con ? 'text-[14px]' : 'text-[13px]'}`}>톤</span></>} con={con} />
        </div>
        <SizeGauge tonnage={tonnage} con={con} />
      </figcaption>
    </figure>
  )
}

/**
 * 번호판 모양 (진한 글씨 · 볼트 두 개 · 살짝 도드라진 테두리). 공통 Plate 처럼 isCommercialPlate 로 색을 고름
 *   영업용(바 · 사 · 아 · 자 · 배) → 노란 판, 그 밖(자가용 · 입력 중) → 흰 판 (원칙 5: 없는 것을 영업용처럼 보이지 않게)
 */
function Plate({ value, con }) {
  if (!value) {
    return (
      <span className={`inline-flex h-11 min-w-[150px] items-center justify-center border border-dashed border-white/25 px-4 font-semibold text-slate-400 ${con ? 'rounded-[4px] text-[14px]' : 'rounded-md text-[13px]'}`}>
        번호를 입력해 주세요
      </span>
    )
  }
  const commercial = isCommercialPlate(value)
  const face = commercial ? 'bg-[linear-gradient(180deg,#FFD84D,#F2B705)]' : 'bg-gradient-to-b from-white to-slate-200'
  const bolt = commercial ? 'bg-[#8A6A00]' : 'bg-slate-500'
  return (
    <span className={`relative inline-flex h-11 min-w-[150px] items-center justify-center ${con ? 'rounded-[4px]' : 'rounded-md'} ${face} px-5 text-[19px] font-extrabold tracking-[0.04em] text-[#1A1A1A] shadow-[inset_0_0_0_2px_#1A1A1A,inset_0_2px_0_rgba(255,255,255,0.55),0_4px_12px_rgba(0,0,0,0.45)]`}>
      <span className={`absolute left-2 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full ${bolt} shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]`} aria-hidden="true" />
      <span className={`absolute right-2 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full ${bolt} shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]`} aria-hidden="true" />
      <span className="tabular-nums">{value}</span>
    </span>
  )
}

function Spec({ label, value, con }) {
  return (
    <div className="min-w-0">
      <p className={`font-semibold text-slate-400 ${con ? 'text-[14px]' : 'text-[11px]'}`}>{label}</p>
      <p className="mt-0.5 truncate text-[17px] font-bold text-white">{value}</p>
    </div>
  )
}

/** 크기 눈금: 등록할 수 있는 톤수마다 눈금, 고른 톤수까지 채움 + 빛나는 점 (로그 눈금 = 차 크기 배율과 같은 규칙) */
function SizeGauge({ tonnage, con }) {
  const pos = (t) => ((tonScale(t) - 0.56) / 0.44) * 100
  const cur = pos(tonnage)
  return (
    <div className="min-w-0">
      <div className={`flex items-baseline justify-between font-semibold text-slate-400 ${con ? 'text-[14px]' : 'text-[11px]'}`}>
        <span>차 크기</span>
        <span>1톤 ~ 25톤</span>
      </div>
      <div className="relative mt-2.5 h-6">
        <span className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-white/10" aria-hidden="true" />
        <span className={`absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-gradient-to-r from-indigo-500 to-sky-300 ${con ? '' : 'transition-[width] duration-500 motion-reduce:transition-none'}`} style={{ width: `${cur}%` }} aria-hidden="true" />
        {TONNAGES.map((t) => {
          const p = pos(t)
          const on = Number(t) <= Number(tonnage)
          return (
            <span key={t} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${p}%` }} aria-hidden="true">
              <span className={`block h-2.5 w-px ${on ? 'bg-indigo-200/80' : 'bg-white/20'}`} />
            </span>
          )
        })}
        <span className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white ${con ? 'border-2 border-indigo-400' : 'shadow-[0_0_0_3px_rgba(99,102,241,0.45),0_0_14px_rgba(125,211,252,0.8)] transition-[left] duration-500 motion-reduce:transition-none'}`} style={{ left: `${cur}%` }} aria-hidden="true" />
      </div>
    </div>
  )
}
