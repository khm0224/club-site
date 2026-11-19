import { useId } from 'react'

/*
 * 눈에 다 보이는 라디오 목록 (신고 사유 · 제재 종류 · 이의 제기 답처럼 고르는 칸)
 * options: [{ value, label, desc? }]. 방향키는 브라우저 기본 라디오 동작. firstRef: 열릴 때 포커스를 줄 첫 칸
 * error: 칸 아래 오류 문구 (넘기면 legend 도 rose 로 + aria-describedby 연결)
 */
export default function RadioList({ legend, required = false, options, value, onChange, error = '', firstRef, disabled = false }) {
  const name = useId()
  const errId = useId()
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
              {o.desc && <span className={`block text-[13px] font-normal ${value === o.value ? 'text-slate-200' : 'text-slate-600'}`}>{o.desc}</span>}
            </span>
          </label>
        ))}
      </div>
      {error && <p id={errId} className="mt-1 text-xs text-rose-600">{error}</p>}
    </fieldset>
  )
}
