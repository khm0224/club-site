import { useId } from 'react'
import { Icon } from '../common/consoleIcons'

/*
 * 눈에 다 보이는 라디오 목록 (신고 사유 · 제재 종류 · 이의 제기 답처럼 고르는 칸)
 * options: [{ value, label, desc? }]. 방향키는 브라우저 기본 라디오 동작. firstRef: 열릴 때 포커스를 줄 첫 칸
 * error: 칸 아래 오류 문구 (넘기면 legend 도 rose 로 + aria-describedby 연결)
 * skin="office"(관리자 제재 · 이의 답 판만): 사무용 칸 (아래). 연결 방식은 같음
 * tone="console"(기사 신고 판, 작은모양_통일 규칙 8 · 9 · 13): 이름 17px 800 · 칸 48px 이상 2px 검정 네모 · 고른 칸 검정 · 오류 줄. 없으면 기본 그대로 (관리자 · 화주)
 */
export default function RadioList({ legend, required = false, options, value, onChange, error = '', firstRef, disabled = false, tone, skin }) {
  const name = useId()
  const errId = useId()
  if (skin === 'office') {
    // 관리자 제재 · 이의 답 판 (사무용): 이름표 15px 600 · 칸 44px 이상 1px gray-300 · 모서리 8 · 고른 칸 = indigo-600 테두리 + indigo-50 · 설명 14px gray-600 · 오류 14px red-700
    return (
      <fieldset aria-describedby={error ? errId : undefined} disabled={disabled}>
        <legend className={`mb-1.5 text-[15px] font-semibold ${error ? 'text-red-700' : 'text-gray-800'}`}>
          {legend} {required && <span className="text-red-700" aria-hidden="true">*</span>}
        </legend>
        <div className="grid gap-2">
          {options.map((o, i) => {
            const on = value === o.value
            return (
              <label key={o.value} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-[15px] leading-6 transition-colors duration-(--co-d1) ease-(--co-eio) motion-reduce:transition-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-600 has-[:focus-visible]:ring-offset-1 ${on ? 'border-indigo-600 bg-indigo-50 font-semibold text-gray-900' : 'border-gray-300 bg-white font-medium text-gray-800 hover:bg-gray-50'}`}>
                <input ref={i === 0 ? firstRef : undefined} type="radio" name={name} value={o.value} checked={on} onChange={() => onChange(o.value)}
                  className="size-4 shrink-0 accent-indigo-700 focus-visible:outline-none" />
                <span className="min-w-0">
                  {o.label}
                  {o.desc && <span className="block text-[14px] font-normal leading-5 text-gray-600">{o.desc}</span>}
                </span>
              </label>
            )
          })}
        </div>
        {error && <p id={errId} className="mt-1.5 text-[14px] font-semibold text-red-700">{error}</p>}
      </fieldset>
    )
  }
  if (tone === 'console') {
    return (
      <fieldset aria-describedby={error ? errId : undefined} disabled={disabled}>
        <legend className={`mb-2 text-[17px] font-extrabold leading-6 ${error ? 'text-red-700' : 'text-neutral-900'}`}>
          {legend} {required && <span className="text-red-700" aria-hidden="true">*</span>}
        </legend>
        <div className="grid gap-2">
          {options.map((o, i) => {
            const on = value === o.value
            return (
              <label key={o.value} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-none border-2 border-neutral-900 px-3 py-2 text-[16px] leading-6 transition-colors motion-reduce:transition-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-600 has-[:focus-visible]:ring-offset-2 ${on ? 'bg-neutral-900 font-extrabold text-white' : 'bg-white font-bold text-neutral-900 hover:bg-neutral-100'}`}>
                <input ref={i === 0 ? firstRef : undefined} type="radio" name={name} value={o.value} checked={on} onChange={() => onChange(o.value)}
                  className={`size-5 shrink-0 focus-visible:outline-none ${on ? 'accent-white' : 'accent-neutral-900'}`} />
                <span className="min-w-0">
                  {o.label}
                  {o.desc && <span className={`block text-[15px] font-semibold leading-[22px] ${on ? 'text-neutral-200' : 'text-neutral-600'}`}>{o.desc}</span>}
                </span>
              </label>
            )
          })}
        </div>
        {error && <p id={errId} className="mt-2 flex items-start gap-2 text-[16px] font-extrabold leading-6 text-red-700"><Icon name="warn" className="mt-0.5" /><span className="min-w-0">{error}</span></p>}
      </fieldset>
    )
  }
  return (
    <fieldset aria-describedby={error ? errId : undefined} disabled={disabled}>
      <legend className={`mb-1.5 text-sm font-medium ${error ? 'text-rose-700' : 'text-slate-700'}`}>
        {legend} {required && <span className="text-rose-500" aria-hidden="true">*</span>}
      </legend>
      <div className="grid gap-1.5">
        {options.map((o, i) => (
          <label
            key={o.value}
            className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-[15px] ring-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-600 ${
              value === o.value ? 'bg-slate-900 font-semibold text-white ring-slate-900' : 'bg-white text-slate-800 ring-slate-300 hover:bg-slate-50'
            }`}
          >
            <input
              ref={i === 0 ? firstRef : undefined}
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="size-4 shrink-0 accent-indigo-600"
            />
            <span className="min-w-0">
              {o.label}
              {o.desc && <span className={`block text-[14px] font-normal ${value === o.value ? 'text-slate-200' : 'text-slate-600'}`}>{o.desc}</span>}
            </span>
          </label>
        ))}
      </div>
      {error && <p id={errId} className="mt-1 text-[14px] text-rose-600">{error}</p>}
    </fieldset>
  )
}
