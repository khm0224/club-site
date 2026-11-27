import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../../../utils/useReducedMotion'
import { SERIES } from './series'

/*
 * 관리자 통계 차트 (손으로 그린 SVG, 라이브러리 없음) — dataviz 규칙
 * - 범주 색은 고정 순서 3개만 (#257de0 파랑 · #f47230 주황 · #00b894 청록, 검증기 통과. 대비 3:1 미만 2개 → 범례 + 표 보기로 보완)
 * - 선 2px · 막대 끝 4px 둥글게 · 격자 · 축은 옅게 · 글자는 글자 색(계열 색 아님)
 * - 마우스를 올리면 세로 안내선 + 그날 값 묶음(선), 막대는 막대마다 값
 * - 처음 그릴 때(그리고 기간이 바뀔 때): 선은 왼쪽에서 그려지고, 막대는 아래에서 차례로 자람 (움직임 줄이기면 바로)
 */

/** 데이터가 바뀌면 false → 다음 프레임에 true (CSS 전환으로 0 → 끝값). 움직임 줄이기면 늘 true */
function useGrow(key) {
  const reduced = useReducedMotion()
  const [grown, setGrown] = useState(reduced)
  useEffect(() => {
    if (reduced) return undefined
    let raf2
    const raf1 = requestAnimationFrame(() => { setGrown(false); raf2 = requestAnimationFrame(() => setGrown(true)) })
    return () => { cancelAnimationFrame(raf1); cancelAnimationFrame(raf2) }
  }, [key, reduced])
  return reduced || grown
}

/** 숫자가 0에서 끝값까지 올라감 (0.7초). format 으로 글자 모양 */
export function CountUp({ value, format = (v) => Math.round(v).toLocaleString('ko-KR'), duration = 700 }) {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(reduced ? value : 0)
  useEffect(() => {
    if (reduced || !Number.isFinite(value)) return undefined
    let raf
    const start = performance.now()
    const tick = (t) => {
      const k = Math.min(1, (t - start) / duration)
      setShown(value * (1 - (1 - k) ** 3))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration, reduced])
  return <>{format(reduced || !Number.isFinite(value) ? value : shown)}</>
}
const INK = '#374151'
const SUB = '#6b7280'
const GRID = '#eef0f3'

function useWidth() {
  const ref = useRef(null)
  const [w, setW] = useState(640)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

const niceMax = (v) => {
  if (!(v > 0)) return 4
  const p = 10 ** Math.floor(Math.log10(v))
  const m = [1, 2, 2.5, 5, 10].find((k) => k * p >= v)
  return m * p
}
const shortDate = (d) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`

export function Legend({ items }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] leading-5 text-gray-700">
      {items.map((it, i) => (
        <li key={it.label} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-[3px] w-4 rounded-full" style={{ background: it.color ?? SERIES[i] }} />
          {it.label}
        </li>
      ))}
    </ul>
  )
}

/** 일별 선 그래프: rows = [{ date, ...}], series = [{ key, label }] (최대 3) */
/** offset: 범주 색을 몇 번째부터 쓸지 (다른 그래프와 같은 색 = 같은 뜻이 되지 않게) */
export function LineChart({ rows, series, height = 240, format = (v) => v.toLocaleString('ko-KR'), label, offset = 0 }) {
  const [ref, w] = useWidth()
  const [hover, setHover] = useState(null)
  const pad = { l: 36, r: 12, t: 12, b: 26 }
  const iw = w - pad.l - pad.r
  const ih = height - pad.t - pad.b
  const max = niceMax(Math.max(...rows.flatMap((r) => series.map((s) => Number(r[s.key]) || 0))))
  const x = (i) => pad.l + (rows.length <= 1 ? iw / 2 : (i / (rows.length - 1)) * iw)
  const y = (v) => pad.t + ih - (v / max) * ih
  const ticks = [0, max / 2, max]
  const every = Math.ceil(rows.length / Math.max(2, Math.floor(iw / 56)))
  const onMove = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * w
    const i = Math.round(((px - pad.l) / iw) * (rows.length - 1))
    setHover(Math.max(0, Math.min(rows.length - 1, i)))
  }
  const h = hover == null ? null : rows[hover]
  const drawn = useGrow(`${rows.length}-${rows[0]?.date}-${series.map((s) => s.key).join()}`)
  return (
    <div ref={ref} className="relative">
      <svg width={w} height={height} role="img" aria-label={label} onMouseMove={onMove} onMouseLeave={() => setHover(null)} className="block">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke={GRID} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={SUB}>{format(t)}</text>
          </g>
        ))}
        {rows.map((r, i) => (i % every === 0 || i === rows.length - 1) && (
          <text key={r.date} x={x(i)} y={height - 8} textAnchor="middle" fontSize="11" fill={SUB}>{shortDate(r.date)}</text>
        ))}
        {series.map((s, si) => (
          <polyline key={s.key} fill="none" stroke={SERIES[si + offset]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
            pathLength="1" strokeDasharray="1" strokeDashoffset={drawn ? 0 : 1}
            style={{ transition: drawn ? `stroke-dashoffset 900ms cubic-bezier(.2,.7,.2,1) ${si * 120}ms` : 'none' }}
            points={rows.map((r, i) => `${x(i)},${y(Number(r[s.key]) || 0)}`).join(' ')} />
        ))}
        {h && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="#9ca3af" strokeDasharray="3 3" />
            {series.map((s, si) => <circle key={s.key} cx={x(hover)} cy={y(Number(h[s.key]) || 0)} r="4.5" fill={SERIES[si + offset]} stroke="#fff" strokeWidth="2" />)}
          </g>
        )}
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13px] leading-5 shadow-[0_4px_12px_rgba(15,23,42,0.12)]"
          style={{ left: Math.min(Math.max(x(hover) + 12, 0), w - 150) }}>
          <p className="font-semibold text-gray-900">{h.date}</p>
          {series.map((s, si) => (
            <p key={s.key} className="flex items-center justify-between gap-4 tabular-nums text-gray-700">
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: SERIES[si + offset] }} />{s.label}</span>
              <b className="font-semibold text-gray-900">{format(Number(h[s.key]) || 0)}</b>
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

/** 일별 막대 (한 계열): 막대 끝 4px 둥글게, 막대 사이 2px 이상 */
export function BarChart({ rows, valueKey, height = 180, format = (v) => v.toLocaleString('ko-KR'), color = SERIES[0], label }) {
  const [ref, w] = useWidth()
  const [hover, setHover] = useState(null)
  const pad = { l: 56, r: 8, t: 10, b: 26 }
  const iw = w - pad.l - pad.r
  const ih = height - pad.t - pad.b
  const max = niceMax(Math.max(...rows.map((r) => Number(r[valueKey]) || 0)))
  const slot = iw / rows.length
  const bw = Math.max(3, Math.min(28, slot - 2))
  const y = (v) => pad.t + ih - (v / max) * ih
  const every = Math.ceil(rows.length / Math.max(2, Math.floor(iw / 56)))
  const h = hover == null ? null : rows[hover]
  const grown = useGrow(`${rows.length}-${rows[0]?.date}-${valueKey}`)
  return (
    <div ref={ref} className="relative">
      <svg width={w} height={height} role="img" aria-label={label} className="block" onMouseLeave={() => setHover(null)}>
        {[0, max / 2, max].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke={GRID} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={SUB}>{format(t)}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const v = Number(r[valueKey]) || 0
          const cx = pad.l + slot * i + slot / 2
          const top = y(v)
          const hgt = pad.t + ih - top
          return (
            <g key={r.date} onMouseEnter={() => setHover(i)}>
              <rect x={pad.l + slot * i} y={pad.t} width={slot} height={ih} fill="transparent" />
              {v > 0 && (
                <g fill={color} opacity={hover == null || hover === i ? 1 : 0.45}
                  style={{ transformBox: 'fill-box', transformOrigin: 'bottom', transform: grown ? 'scaleY(1)' : 'scaleY(0)', transition: grown ? `transform 600ms cubic-bezier(.2,.7,.2,1) ${Math.min(i * 18, 500)}ms, opacity 150ms` : 'none' }}>
                  {/* 위 끝만 4px 둥글게: 둥근 막대 + 아래쪽 네모 덮개 */}
                  <rect x={cx - bw / 2} y={top} width={bw} height={hgt} rx={Math.min(4, bw / 2)} />
                  {hgt > 4 && <rect x={cx - bw / 2} y={pad.t + ih - Math.min(4, hgt / 2)} width={bw} height={Math.min(4, hgt / 2)} />}
                </g>
              )}
              {(i % every === 0 || i === rows.length - 1) && <text x={cx} y={height - 8} textAnchor="middle" fontSize="11" fill={SUB}>{shortDate(r.date)}</text>}
            </g>
          )
        })}
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13px] leading-5 shadow-[0_4px_12px_rgba(15,23,42,0.12)]"
          style={{ left: Math.min(Math.max(pad.l + slot * hover + slot / 2 + 10, 0), w - 140) }}>
          <p className="font-semibold text-gray-900">{h.date}</p>
          <p className="tabular-nums font-semibold" style={{ color: INK }}>{format(Number(h[valueKey]) || 0)}</p>
        </div>
      )}
    </div>
  )
}

/** 가로 막대 목록 (깔때기 · 결제 방식 · 지역): items = [{ label, value, sub }] — 한 계열, 값은 글자로 옆에 */
export function HBars({ items, color = SERIES[0], format = (v) => v.toLocaleString('ko-KR') }) {
  const id = useId()
  const max = Math.max(1, ...items.map((i) => Number(i.value) || 0))
  const grown = useGrow(items.map((i) => `${i.label}:${i.value}`).join())
  return (
    <ul className="flex flex-col gap-2.5" aria-describedby={id}>
      {items.map((it) => {
        const pct = ((Number(it.value) || 0) / max) * 100
        return (
          <li key={it.label}>
            <div className="flex items-baseline justify-between gap-3 text-[14px] leading-5">
              <span className="min-w-0 truncate text-gray-800">{it.label}</span>
              <span className="shrink-0 tabular-nums font-semibold text-gray-900">{format(Number(it.value) || 0)}{it.sub && <span className="ml-1.5 font-normal text-gray-600">{it.sub}</span>}</span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-gray-100">
              <div className="h-2 rounded-full" style={{ width: grown ? `${pct}%` : 0, minWidth: grown && it.value > 0 ? 4 : 0, background: color, transition: grown ? 'width 700ms cubic-bezier(.2,.7,.2,1)' : 'none' }} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
