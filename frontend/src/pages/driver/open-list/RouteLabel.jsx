/*
 * [상] sky-700 · [하] rose-700 네모 + 지역 이름 "경기 이천시"
 * 색만으로 구분하지 않게 네모 안에 "상 · 하" 글자. 화면 낭독기는 "상차지 경기 이천시 하차지 서울 강남구" 로 읽음
 * inline: PC 한 줄 "[상] 경기 이천시 → [하] 서울 강남구" (24px 네모) / stacked: 휴대폰 두 줄 (22px 네모)
 */
const PIN = { up: { mark: '상', label: '상차지', tone: 'bg-sky-700' }, down: { mark: '하', label: '하차지', tone: 'bg-rose-700' } }

export function Pin({ kind, small = false }) {
  const p = PIN[kind]
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-md text-[14px] font-bold leading-5 text-white ${small ? 'h-[22px] w-[22px]' : 'h-6 w-6'} ${p.tone}`}>
      {p.mark}
    </span>
  )
}

function Place({ kind, name, small }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Pin kind={kind} small={small} />
      <span className="truncate"><span className="sr-only">{PIN[kind].label} </span>{name}</span>
    </span>
  )
}

export default function RouteLabel({ from, to, stacked = false }) {
  if (stacked) {
    return (
      <span className="block min-w-0 text-[18px] font-bold leading-6 text-slate-900">
        <span className="flex h-6 min-w-0 items-center"><Place kind="up" name={from} small /></span>
        <span className="flex h-6 min-w-0 items-center"><Place kind="down" name={to} small /></span>
      </span>
    )
  }
  return (
    <span className="flex min-w-0 items-center gap-2 whitespace-nowrap text-[18px] font-bold leading-6 text-slate-900">
      <Place kind="up" name={from} />
      <span aria-hidden="true" className="shrink-0 font-normal text-slate-600">→</span>
      <Place kind="down" name={to} />
    </span>
  )
}
