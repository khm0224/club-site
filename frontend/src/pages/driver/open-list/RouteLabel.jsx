/*
 * [상] blue-600 · [하] red-600 네모(모서리 없음) + 지역 이름 "경기 이천시" (900 굵기)
 * 색만으로 구분하지 않게 네모 안에 "상 · 하" 글자. 화면 낭독기는 "상차지 경기 이천시 하차지 서울 강남구" 로 읽음
 * stacked: 휴대폰(640px 미만) 두 줄 — 이름 18px · 네모 22px
 * inline : 그 밖 한 줄 "[상] 경기 이천시 → [하] 서울 강남구" — 이름 20px · 네모 24px · 간격 8px
 *          xl(1280~1535px, 목록 칸이 좁음)만 이름 18px · 네모 22px · 간격 6px
 * size="title": 요청 상세 제목 — 이름 26px · 네모 28px (640px 미만 22px · 24px). 길면 다음 줄로 (자르지 않음)
 */
const PIN = { up: { mark: '상', label: '상차지', tone: 'bg-blue-600' }, down: { mark: '하', label: '하차지', tone: 'bg-red-600' } }
const PIN_SIZE = { stacked: 'h-[22px] w-[22px]', inline: 'h-6 w-6 xl:h-[22px] xl:w-[22px] 2xl:h-6 2xl:w-6', title: 'h-6 w-6 sm:h-7 sm:w-7' }
const GAP = { stacked: 'gap-2', inline: 'gap-2 xl:gap-1.5 2xl:gap-2', title: 'gap-2 sm:gap-2.5' }

export function Pin({ kind, size = 'inline' }) {
  const p = PIN[kind]
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-none text-[14px] font-bold leading-5 text-white ${PIN_SIZE[size]} ${p.tone}`}>
      {p.mark}
    </span>
  )
}

function Place({ kind, name, size }) {
  return (
    <span className={`flex min-w-0 items-center ${GAP[size]}`}>
      <Pin kind={kind} size={size} />
      <span className={size === 'title' ? 'min-w-0' : 'truncate'}><span className="sr-only">{PIN[kind].label} </span>{name}</span>
    </span>
  )
}

export default function RouteLabel({ from, to, stacked = false, size }) {
  if (size === 'title') {
    return (
      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[22px] font-black leading-[30px] text-neutral-900 sm:text-[26px] sm:leading-[34px]">
        <Place kind="up" name={from} size="title" />
        <span aria-hidden="true" className="shrink-0 font-black text-neutral-900">→</span>
        <Place kind="down" name={to} size="title" />
      </span>
    )
  }
  if (stacked) {
    return (
      <span className="block min-w-0 space-y-1 text-[18px] font-black leading-6 text-neutral-900">
        <span className="flex h-6 min-w-0 items-center"><Place kind="up" name={from} size="stacked" /></span>
        <span className="flex h-6 min-w-0 items-center"><Place kind="down" name={to} size="stacked" /></span>
      </span>
    )
  }
  return (
    <span className={`flex min-w-0 items-center whitespace-nowrap text-[20px] font-black leading-7 text-neutral-900 xl:text-[18px] 2xl:text-[20px] ${GAP.inline}`}>
      <Place kind="up" name={from} size="inline" />
      <span aria-hidden="true" className="shrink-0 font-black text-neutral-900">→</span>
      <Place kind="down" name={to} size="inline" />
    </span>
  )
}
