import { useState } from 'react'
import { Link } from 'react-router-dom'
import PublicHeader from '../components/layout/PublicHeader'
import { Logo, Button, FOCUS } from '../components/common/ui'
import { estimateFee } from '../api/requestApi'
import { errorMessage } from '../api/axios'
import { VEHICLE_TYPES, won } from '../utils/format'

// 메인 (design.md 4.1)
// 히어로에서 바로 요금 확인 → 요금 기준표 → 차종 안내 → 이용 순서

const TONNAGES = ['1', '2.5', '5']

// 백엔드 FeeCalculator.java 의 상수와 같은 값. 바뀌면 같이 고칩니다.
const FEE_TABLE = [
  { item: '기본 요금', rule: '모든 운송', fee: 50000 },
  { item: '거리', rule: '1km당', fee: 1500 },
  { item: '톤수', rule: '필요 톤수 1톤당', fee: 20000 },
  { item: '윙바디', rule: '차종 추가', fee: 10000 },
  { item: '냉동탑차', rule: '차종 추가', fee: 30000 },
  { item: '냉장, 냉동 화물', rule: '화물 추가', fee: 20000 },
  { item: '파손 주의 화물', rule: '화물 추가', fee: 15000 },
]

const VEHICLE_INFO = [
  { name: '카고', desc: '적재함이 열린 기본 화물차. 일반 화물과 팔레트에 맞아요.' },
  { name: '윙바디', desc: '적재함 옆면이 열려 지게차로 싣고 내리기 좋아요.' },
  { name: '냉동탑차', desc: '냉장, 냉동 상태를 유지해야 하는 식품과 의약품용이에요.' },
]

const STEPS = [
  { t: '요청 등록', d: '화주가 주소와 화물 정보를 입력해요.' },
  { t: '기사 수락', d: '차종과 톤수가 맞는 기사님이 수락해요.' },
  { t: '출발, 상차', d: '진행 단계가 화주 화면에 바로 반영돼요.' },
  { t: '하차 완료', d: '완료 내역과 요금이 남아요.' },
]

const CTA = `inline-flex h-12 items-center justify-center rounded-lg px-5 font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2`

export default function MainPage() {
  return (
    <div className="min-h-screen bg-white">
      <PublicHeader />

      {/* 히어로 */}
      <section className="border-b border-slate-200">
        <div className="mx-auto grid max-w-6xl items-start gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-20 lg:py-16">
          <div className="min-w-0 lg:pt-6">
            <h1 className="text-[34px] font-bold leading-[1.25] tracking-tight text-slate-900 [overflow-wrap:break-word] sm:text-[44px]">
              화물 운송,
              <br />
              전화 없이 요청하세요
            </h1>
            <p className="mt-4 max-w-md text-[17px] leading-relaxed text-slate-600">
              요금을 먼저 확인하고 요청하면, 조건이 맞는 기사님이 직접 수락해요.
            </p>
            <div className="mt-8 flex flex-wrap gap-2">
              <Link to="/signup?role=COMPANY" className={`${CTA} bg-indigo-700 text-white hover:bg-indigo-800 active:bg-indigo-900`}>
                화주로 시작하기
              </Link>
              <Link to="/signup?role=DRIVER" className={`${CTA} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 active:bg-slate-100`}>
                기사로 시작하기
              </Link>
            </div>
          </div>

          <FareEstimator />
        </div>
      </section>

      {/* 요금 기준 */}
      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-20">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">요금은 이렇게 정해져요</h2>
          <p className="mt-3 text-slate-600">아래 항목을 더한 뒤 100원 단위로 올려요. 추가 요금은 없어요.</p>
        </div>
        <table className="w-full text-left text-[15px]">
          <thead>
            <tr className="border-b border-slate-300 text-sm text-slate-600">
              <th scope="col" className="py-2.5 font-medium">항목</th>
              <th scope="col" className="py-2.5 font-medium">기준</th>
              <th scope="col" className="py-2.5 text-right font-medium">금액</th>
            </tr>
          </thead>
          <tbody>
            {FEE_TABLE.map((r) => (
              <tr key={r.item} className="border-b border-slate-200">
                <td className="py-3 font-medium text-slate-900">{r.item}</td>
                <td className="py-3 text-slate-600">{r.rule}</td>
                <td className="py-3 text-right tabular-nums text-slate-900">{won(r.fee)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* 차종 안내 */}
      <section className="border-y border-slate-200 bg-page">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-bold text-slate-900">어떤 차가 필요하세요?</h2>
          <dl className="mt-8 grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-3">
            {VEHICLE_INFO.map((v) => (
              <div key={v.name} className="bg-white p-6">
                <dt className="text-lg font-bold text-slate-900">{v.name}</dt>
                <dd className="mt-2 text-[15px] leading-relaxed text-slate-600">{v.desc}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* 이용 순서 */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-bold text-slate-900">이용 순서</h2>
        <ol className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.t} className="border-t-2 border-slate-900 pt-4">
              <p className="text-lg font-bold text-slate-900">
                <span className="tabular-nums text-indigo-700">{i + 1}.</span> {s.t}
              </p>
              <p className="mt-1.5 text-[15px] text-slate-600">{s.d}</p>
            </li>
          ))}
        </ol>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 px-6 py-5">
          <p className="font-semibold text-slate-900">기사님이신가요? 내 차에 맞는 요청만 골라 수락할 수 있어요.</p>
          <Link to="/signup?role=DRIVER" className={`${CTA} h-11 border border-slate-300 text-slate-800 hover:bg-slate-50 active:bg-slate-100`}>
            기사로 가입하기
          </Link>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-page">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-8 text-sm text-slate-600 sm:flex-row sm:items-center sm:px-6">
          <Logo />
          <p>화물잇다, 한림대 부트캠프 팀 프로젝트 (2026)</p>
        </div>
      </footer>
    </div>
  )
}

/** 히어로 요금 계산 — 로그인 없이 POST /api/requests/estimate */
function FareEstimator() {
  const [form, setForm] = useState({ from: '', to: '', distanceKm: '', vehicle: 'CARGO', tonnage: '1' })
  const [fee, setFee] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }))
    setFee(null)
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (!form.from.trim() || !form.to.trim()) return setError('출발지와 도착지를 입력해 주세요.')
    const km = Number(form.distanceKm)
    if (!form.distanceKm || km <= 0 || km > 2000) return setError('거리는 1~2,000km 사이로 입력해 주세요.')
    setError('')
    setLoading(true)
    try {
      const res = await estimateFee({
        distanceKm: km,
        requiredTonnage: Number(form.tonnage),
        requiredVehicleType: form.vehicle,
        cargoType: '일반 화물',
      })
      setFee(res.data)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const rowCls = 'flex items-center gap-3 pl-4 focus-within:ring-2 focus-within:ring-inset focus-within:ring-indigo-600'
  const inCls = 'h-12 w-full bg-transparent pr-4 text-[15px] text-slate-900 outline-none placeholder:text-slate-500 focus-visible:outline-none'

  return (
    <form onSubmit={onSubmit} noValidate className="rounded-xl border border-slate-300 bg-white p-6">
      <h2 className="text-lg font-bold text-slate-900">예상 요금 확인</h2>

      <div className="mt-4 rounded-lg border border-slate-500">
        <label className={`${rowCls} rounded-t-lg border-b border-slate-200`}>
          <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600" aria-hidden="true" />
          <span className="w-9 shrink-0 text-sm font-medium text-slate-600">출발</span>
          <input className={inCls} placeholder="출발지 주소" value={form.from} onChange={(e) => set('from', e.target.value)} />
        </label>
        <label className={`${rowCls} rounded-b-lg`}>
          <span className="h-2 w-2 shrink-0 rounded-full border-2 border-indigo-600 bg-white" aria-hidden="true" />
          <span className="w-9 shrink-0 text-sm font-medium text-slate-600">도착</span>
          <input className={inCls} placeholder="도착지 주소" value={form.to} onChange={(e) => set('to', e.target.value)} />
        </label>
      </div>

      <label className="mt-4 block">
        <span className="mb-1.5 block text-sm font-medium text-slate-700">거리</span>
        <span className="flex h-12 items-center rounded-lg border border-slate-500 pr-4 focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-600">
          <input
            type="number"
            inputMode="decimal"
            min="1"
            max="2000"
            className="h-full w-full rounded-lg bg-transparent px-4 text-[15px] tabular-nums outline-none placeholder:text-slate-500 focus-visible:outline-none"
            placeholder="예: 35"
            value={form.distanceKm}
            onChange={(e) => set('distanceKm', e.target.value)}
          />
          <span className="text-sm text-slate-600">km</span>
        </span>
      </label>

      <div className="mt-4">
        <p className="mb-1.5 text-sm font-medium text-slate-700" id="vehicle-label">차종</p>
        <Segmented labelledBy="vehicle-label" value={form.vehicle} onChange={(v) => set('vehicle', v)}
          options={VEHICLE_TYPES.map((v) => ({ value: v.value, label: v.label }))} />
      </div>
      <div className="mt-3">
        <p className="mb-1.5 text-sm font-medium text-slate-700" id="ton-label">톤수</p>
        <Segmented labelledBy="ton-label" value={form.tonnage} onChange={(v) => set('tonnage', v)}
          options={TONNAGES.map((t) => ({ value: t, label: `${t}톤` }))} />
      </div>

      {error && <p className="mt-3 text-sm text-rose-600" role="alert">{error}</p>}

      {fee ? (
        <div className="mt-5 border-t border-slate-200 pt-4" aria-live="polite">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-slate-600">예상 요금</span>
            <span className="text-2xl font-bold tabular-nums text-slate-900">{won(fee.total)}</span>
          </div>
          <Link
            to="/company/requests/new"
            className={`${CTA} mt-4 w-full bg-indigo-700 text-white hover:bg-indigo-800 active:bg-indigo-900`}
          >
            이 조건으로 요청하기
          </Link>
        </div>
      ) : (
        <Button type="submit" size="lg" className="mt-5 w-full disabled:bg-indigo-300" disabled={loading}>
          {loading ? '계산 중…' : '요금 확인'}
        </Button>
      )}
    </form>
  )
}

/** 붙어 있는 선택 버튼 묶음 (라디오) */
function Segmented({ options, value, onChange, labelledBy }) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid auto-cols-fr grid-flow-col rounded-lg border border-slate-500 p-0.5">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`h-10 rounded-md text-sm font-semibold transition-colors motion-reduce:transition-none ${FOCUS} ${
              on ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100 active:bg-slate-200'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
