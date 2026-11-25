import { useEffect, useId, useRef, useState } from 'react'
import { FOCUS } from '../../components/common/ui'
import { won } from '../../utils/format'
import { FEE } from './shared'

/*
 * 요금 안내 왼쪽 머리말 아래 "요금 기준" 도움말 (판은 단추 왼쪽 끝에 맞춰 오른쪽으로 펼침): 요금표 전체 + 정해진 규칙 문장 전체를 한 판에 (화면에는 짧게, 여기에 빠짐없이)
 * - 마우스(정밀 포인터): 올리면 열리고 벗어나면 닫힘. 누르면 고정(다시 누르거나 바깥 · Esc 로 닫힘)
 * - 터치 · 키보드: 누르면 열고 닫음 (호버만으로는 휴대폰에서 못 봄). Esc 면 닫고 단추로 포커스
 * - 판은 떠 있어서 아래 내용을 밀지 않음 (한 화면 맞춤 유지)
 * 숫자는 shared.js 의 FEE (= FeeCalculator.java), 규칙 문장은 Batch A 사실표 그대로
 */
const TABLE = [
  ['기본 요금', '', won(FEE.base)],
  ['거리', '1km당', won(FEE.perKm)],
  ['톤수', '1톤당', won(FEE.perTon)],
]
const EXTRA = [
  ['윙바디 차량', `+${won(FEE.vehicle.WING_BODY)}`],
  ['냉장·냉동 차량 (탑차·윙바디)', `+${won(FEE.vehicle.REFRIGERATED)}`],
  ['냉장·냉동 화물', `+${won(FEE.cargo.COLD)}`],
  ['파손 주의 화물', `+${won(FEE.cargo.FRAGILE)}`],
  ['경유지 1곳당', `+${won(FEE.stop)}`],
  ['긴급 운송', `+${FEE.urgentPercent}%`],
]
const RULES = [
  { group: '합계', items: ['항목을 모두 더한 뒤 100원 단위로 올려요.', '요금표에 있는 것 말고는 더하지 않아요.'] },
  { group: '화물', items: ['냉장·냉동 화물이면 파손 주의 추가는 붙지 않아요.'] },
  { group: '왕복 · 긴급', items: [
    `왕복은 거리 요금을 ${FEE.roundTripDiscountPercent}% 깎아요.`,
    '왕복의 실제 도착지에는 경유 추가가 붙지 않아요.',
    `긴급은 기본 · 거리 · 톤수 요금에서 왕복 할인을 뺀 금액의 ${FEE.urgentPercent}%를 더해요.`,
    '긴급 추가는 차종 · 화물 추가에는 붙지 않아요.',
  ] },
  { group: '요청할 때', items: [
    '요청할 때는 주소로 도로 거리를 계산해요.',
    '차가 2대 이상이고 경유지가 1곳 이하이면, 화물을 나누는 방법 중 운임 합계가 더 적게 나오는 쪽으로 나눠요.',
  ] },
]

const FINE = '(hover: hover) and (pointer: fine)'

export default function FeeHelp() {
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const wrapRef = useRef(null)
  const btnRef = useRef(null)
  const timer = useRef(0)
  const panelId = useId()

  const close = () => { setOpen(false); setPinned(false) }
  useEffect(() => {
    if (!open) return undefined
    const onDoc = (e) => { if (!wrapRef.current?.contains(e.target)) close() }
    const onKey = (e) => { if (e.key === 'Escape') { close(); btnRef.current?.focus() } }
    document.addEventListener('pointerdown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDoc); document.removeEventListener('keydown', onKey) }
  }, [open])
  useEffect(() => () => clearTimeout(timer.current), [])

  const hoverable = (e) => e.pointerType === 'mouse' && window.matchMedia(FINE).matches
  const onEnter = (e) => {
    if (!hoverable(e)) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOpen(true), 120)
  }
  const onLeave = (e) => {
    if (!hoverable(e) || pinned) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOpen(false), 200)
  }
  const onClick = () => {
    clearTimeout(timer.current)
    if (open && pinned) close()
    else { setOpen(true); setPinned(true) }
  }

  return (
    <div ref={wrapRef} className="relative shrink-0" onPointerEnter={onEnter} onPointerLeave={onLeave}>
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onClick}
        className={`inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-[15px] font-semibold text-indigo-700 ring-1 ring-indigo-200 transition-colors hover:bg-indigo-50 motion-reduce:transition-none ${open ? 'bg-indigo-50' : 'bg-white'} ${FOCUS}`}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M9.6 9.3a2.5 2.5 0 014.8.9c0 1.7-2.4 2.2-2.4 3.8M12 17h.01" /></svg>
        요금 기준
      </button>
      <div
        id={panelId}
        role="region"
        aria-label="요금 기준과 정해진 규칙"
        hidden={!open}
        className="absolute left-0 top-[calc(100%+8px)] z-50 w-[min(44rem,calc(100vw-2rem))] rounded-2xl bg-white p-6 text-left shadow-[0_16px_40px_rgba(15,23,42,0.18)] ring-1 ring-slate-200 motion-safe:animate-[co-dialog_200ms_var(--co-eo)_both]"
      >
        <div className="grid gap-7 sm:grid-cols-[15rem_minmax(0,1fr)]">
          <div>
            <p className="text-[15px] font-bold text-slate-900">요금표</p>
            <dl className="mt-2 border-t-2 border-slate-900">
              {TABLE.map(([k, unit, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-3 border-b border-slate-200 py-1.5 text-[15px]">
                  <dt className="font-medium text-slate-800">{k}</dt>
                  <dd className="tabular-nums">{unit && <span className="mr-1.5 text-[14px] text-slate-600">{unit}</span>}<b className="font-bold text-slate-900">{v}</b></dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[14px] font-semibold text-slate-700">해당될 때만 더해요</p>
            <dl className="mt-1 border-t border-slate-300">
              {EXTRA.map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-3 border-b border-slate-200 py-1.5 text-[15px]">
                  <dt className="text-slate-700">{k}</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <p className="text-[15px] font-bold text-slate-900">이것도 정해져 있어요</p>
            {RULES.map((g) => (
              <div key={g.group} className="mt-2.5">
                <p className="text-[14px] font-semibold text-slate-600">{g.group}</p>
                <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-[15px] leading-relaxed text-slate-700 marker:text-slate-400">
                  {g.items.map((t) => <li key={t}>{t}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
