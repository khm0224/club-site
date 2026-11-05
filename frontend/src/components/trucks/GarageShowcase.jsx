import TruckPhoto from './TruckPhoto'
import { TRUCK_HERO, truckImg } from './truckImages'

/*
 * 차량 등록 화면 오른쪽 "차고" 미리보기 (게임 차고에서 차를 고르는 느낌)
 * - 고른 차종의 화물차가 오른쪽에서 들어와 회전판 위에 멈춤 (차종이 바뀔 때마다 다시 들어옴)
 * - 적재 톤수에 따라 차 크기가 커지고 작아짐. 옆의 사람 그림은 크기 그대로라 크기 비교가 됨
 * - 천장 조명 · 바닥 반사 · 회전판 눈금은 꾸밈. 숫자(제원)는 지어내지 않고 고른 값만 보여 줌
 * - 동작 줄이기 설정이면 들어오는 움직임 · 회전판 · 조명 깜빡임 없음 (index.css garage-*)
 * props: type(CARGO | WING | REFRIGERATED), label(카고 …), tonnage('1' ~ '25'), plate(입력 중인 번호)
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

export default function GarageShowcase({ type, label, tonnage, plate }) {
  const img = imgOf(type)
  const scale = tonScale(tonnage)
  return (
    <figure className="relative overflow-hidden rounded-xl bg-[#0B1220] text-white shadow-[0_10px_30px_rgba(2,6,23,0.25)]" aria-label={`${label} ${tonnage}톤 미리보기`}>
      <div className="relative aspect-[16/11] w-full">
        {/* 배경: 벽 · 셔터 · 천장 조명 · 바닥 */}
        <svg viewBox="0 0 800 550" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="gw-wall" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#111A2E" />
              <stop offset="1" stopColor="#1B2742" />
            </linearGradient>
            <linearGradient id="gw-floor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#1E293B" />
              <stop offset="1" stopColor="#0B1220" />
            </linearGradient>
            <linearGradient id="gw-cone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.34" />
              <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="gw-pool" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" stopColor="#A5B4FC" stopOpacity="0.32" />
              <stop offset="1" stopColor="#A5B4FC" stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* 벽 + 가로 패널 줄 */}
          <rect width="800" height="380" fill="url(#gw-wall)" />
          {Array.from({ length: 9 }, (_, i) => <line key={i} x1="0" x2="800" y1={40 + i * 38} y2={40 + i * 38} stroke="#22304D" strokeWidth="2" />)}
          {/* 올라간 셔터 문 (가운데 뒤쪽) */}
          <rect x="190" y="70" width="420" height="310" fill="#0A0F1C" />
          <rect x="182" y="62" width="436" height="16" rx="3" fill="#334155" />
          {Array.from({ length: 4 }, (_, i) => <rect key={i} x="190" y={78 + i * 9} width="420" height="6" fill="#1E293B" />)}
          <rect x="182" y="70" width="8" height="310" fill="#334155" />
          <rect x="610" y="70" width="8" height="310" fill="#334155" />
          {/* 노란 경고 줄무늬 (문틀 아래) */}
          {Array.from({ length: 22 }, (_, i) => <path key={i} d={`M${190 + i * 20} 380 l10 -10 h10 l-10 10 z`} fill={i % 2 ? '#F59E0B' : '#111827'} opacity="0.85" />)}
          {/* 바닥 */}
          <rect y="380" width="800" height="170" fill="url(#gw-floor)" />
          {/* 주차칸 선 */}
          <path d="M110 548 L250 382 M690 548 L550 382" stroke="#F8FAFC" strokeOpacity="0.18" strokeWidth="4" />
          {/* 회전판 */}
          <ellipse cx="400" cy="470" rx="300" ry="46" fill="#0F172A" stroke="#334155" strokeWidth="3" />
          <ellipse cx="400" cy="470" rx="282" ry="40" fill="none" stroke="#475569" strokeWidth="2" strokeDasharray="14 10" className="garage-spin" />
          <ellipse cx="400" cy="466" rx="240" ry="30" fill="url(#gw-pool)" />
          {/* 천장 조명 3개 + 빛 줄기 (차종이 바뀌면 한 번 깜빡) */}
          <g key={type} className="garage-light">
            {[230, 400, 570].map((x) => (
              <g key={x}>
                <polygon points={`${x - 16},18 ${x + 16},18 ${x + 120},470 ${x - 120},470`} fill="url(#gw-cone)" />
                <rect x={x - 34} y="8" width="68" height="10" rx="3" fill="#E2E8F0" />
                <rect x={x - 30} y="16" width="60" height="4" rx="2" fill="#FFFFFF" />
              </g>
            ))}
          </g>
        </svg>

        {/* 사람 (크기 비교용, 크기 고정) */}
        <svg viewBox="0 0 30 80" className="absolute bottom-[13.5%] right-[9%] h-[20%] w-auto opacity-70" aria-hidden="true">
          <circle cx="15" cy="9" r="7" fill="#94A3B8" />
          <path d="M6 20 h18 l-2 30 h-4 l-1 28 h-4 l-1 -28 h-4 z" fill="#94A3B8" />
        </svg>

        {/* 화물차: 톤수만큼 커짐 (바닥 기준), 차종이 바뀌면 오른쪽에서 들어옴 */}
        <div className="absolute inset-x-0 bottom-[13%] flex justify-center">
          <div className="w-[74%] origin-bottom transition-transform duration-500 ease-out motion-reduce:transition-none" style={{ transform: `scale(${scale})` }}>
            <div key={type} className="garage-drive-in relative">
              <TruckPhoto img={img} eager shadow={false} imgClassName="drop-shadow-[0_14px_18px_rgba(0,0,0,0.45)]" />
              {/* 바닥 반사: 사진을 뒤집어 아래쪽만 흐리게 */}
              <div className="pointer-events-none absolute inset-x-0 top-full h-[22%] scale-y-[-1] overflow-hidden opacity-[0.14] [mask-image:linear-gradient(to_top,#000,transparent_85%)]" aria-hidden="true">
                <div className="absolute inset-x-0 bottom-0"><TruckPhoto img={img} shadow={false} /></div>
              </div>
            </div>
          </div>
        </div>

        {/* 머리 글자 */}
        <div className="absolute left-5 top-4 sm:left-6 sm:top-5">
          <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-indigo-300">My Garage</p>
          <p className="mt-1 text-[22px] font-bold leading-tight sm:text-[26px]">
            {label} <span className="tabular-nums text-indigo-200">{tonnage}톤</span>
          </p>
        </div>
      </div>

      {/* 아래 정보줄: 번호판 · 크기 눈금 */}
      <figcaption className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-white/[0.03] px-5 py-3.5 sm:px-6">
        <span className={`rounded-md border-2 border-slate-900 px-2.5 py-0.5 text-[15px] font-bold tracking-wide text-slate-900 ${plate ? 'bg-yellow-300' : 'bg-slate-600 text-slate-300'}`}>
          {plate || '번호를 입력해 주세요'}
        </span>
        <span className="flex items-center gap-2 text-[13px] text-slate-400">
          크기
          <span className="relative h-1.5 w-28 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <span className="absolute inset-y-0 left-0 rounded-full bg-indigo-400 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.round(((scale - 0.56) / 0.44) * 100)}%` }} />
          </span>
          <span className="tabular-nums text-slate-300">1톤 ~ 25톤</span>
        </span>
      </figcaption>
    </figure>
  )
}
