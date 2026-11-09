import { useEffect, useRef } from 'react'

/** 확인 판 본체 — 직접 쓰지 말고 useConfirm() 으로 (useConfirm.jsx 설명 참고) */
export default function ConfirmDialog({ title, desc, rows, okLabel = '확인', cancelLabel = '취소', danger = false, onClose }) {
  const ref = useRef(null)
  const okRef = useRef(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    okRef.current?.focus()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); onClose(false) }} // Esc
      onClick={(e) => { if (e.target === ref.current) onClose(false) }} // 바깥(배경) 누름
      aria-labelledby="confirm-title"
      className="confirm-in fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none rounded-t-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/45 sm:inset-0 sm:m-auto sm:h-fit sm:w-[min(460px,calc(100%-32px))] sm:rounded-xl"
    >
      <div className="px-6 pb-6 pt-6 sm:px-7">
        <h2 id="confirm-title" className="text-[19px] font-bold tracking-[-0.01em]">{title}</h2>
        {desc && <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600">{desc}</p>}
        {rows?.length > 0 && (
          <dl className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[72px_minmax(0,1fr)] gap-3 px-4 py-2.5 text-[15px]">
                <dt className="text-slate-500">{k}</dt>
                <dd className="break-words font-semibold tabular-nums text-slate-900">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="mt-6 grid grid-cols-[1fr_1.4fr] gap-2">
          <button type="button" onClick={() => onClose(false)} className="h-13 rounded-lg text-[16px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">
            {cancelLabel}
          </button>
          <button
            ref={okRef}
            type="button"
            onClick={() => onClose(true)}
            className={`h-13 rounded-lg text-[16px] font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${danger ? 'bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-600' : 'bg-indigo-700 hover:bg-indigo-800 focus-visible:ring-indigo-600'}`}
          >
            {okLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}
