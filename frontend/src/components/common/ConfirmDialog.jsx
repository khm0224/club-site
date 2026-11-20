import { useEffect, useId, useRef, useState } from 'react'
import { FOCUS } from './ui'

/*
 * 확인 판 · 사유 입력 판(ReasonModal)이 같이 쓰는 틀: <dialog>(showModal) + 제목 · 설명 + 내용 + [취소] [확인]
 * - showModal 이라 뒤 화면은 못 누름(포커스도 판 안에만), Esc · 바깥(배경) · [취소] = onCancel
 * - 열릴 때 포커스는 focusRef(없으면 확인 버튼), 닫히면(판이 사라지면) 열기 전에 포커스가 있던 곳으로 돌려 줌
 * - busy: 확인 버튼 aria-busy + 누름 막음, Esc · 바깥 · [취소] 도 막음 (보내는 중에 닫히지 않게)
 * - 휴대폰은 아래에서 올라오는 판(엄지로 누르기 쉽게), PC는 가운데 판. 버튼 높이 52px
 * - tone="console": 기사 화면 모양 (아래 ConsoleFrame). 동작은 같음, 기본 모양은 그대로
 * - skin="office"(화주 요청 상세만): 나타나는 움직임만 다름 — 바탕 150ms 흐려짐 + 판 0.98 → 1 · 8px (co-dialog-in). 없으면 기본(confirm-in) 그대로
 */
export function DialogFrame({ title, desc, okLabel = '확인', cancelLabel = '취소', danger = false, busy = false, focusRef, onOk, onCancel, tone, skin, children }) {
  if (tone === 'console') {
    return <ConsoleFrame {...{ title, desc, okLabel, cancelLabel, danger, busy, focusRef, onOk, onCancel }}>{children}</ConsoleFrame>
  }
  return <DefaultFrame {...{ title, desc, okLabel, cancelLabel, danger, busy, focusRef, onOk, onCancel, skin }}>{children}</DefaultFrame>
}

/*
 * 판 동작(열기 · 포커스 · Esc · 바깥 · 닫힌 뒤 포커스 돌려주기) — 기본 · console 이 같이 씀
 */
function useDialog({ busy, focusRef, onCancel }) {
  const ref = useRef(null)
  const okRef = useRef(null)
  const titleId = useId()
  const cancel = () => { if (!busy) onCancel() }
  // 열기 전 포커스 자리: 그릴 때 한 번 (showModal 전이라 아직 판을 연 버튼)
  const [opener] = useState(() => document.activeElement)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    ;(focusRef?.current ?? okRef.current)?.focus()
    return () => {
      // 판이 사라짐 → 먼저 닫아 뒤 화면을 다시 누를 수 있게 한 뒤, 열었던 버튼으로 (그 버튼이 사라졌으면 그대로)
      if (d?.open) d.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [focusRef, opener])
  return { ref, okRef, titleId, cancel }
}

/*
 * tone="console"(기사 화면) — 작은모양_통일 규칙 11
 * 2px 검정 · 모서리 0 · 그림자 없음 · 바로 나타남(confirm-in 없음, 휴대폰은 그대로 아래 판)
 * 제목 22px 900 · 설명 17px 700 · 버튼 56px [돌아가기 = 흰 바탕 검은 2px] [진행 = 검정, danger 면 red-700]
 */
const CON_BTN = `h-14 min-w-0 rounded-none px-3 text-[18px] font-extrabold leading-6 transition-colors motion-reduce:transition-none ${FOCUS}`
function ConsoleFrame({ title, desc, okLabel, cancelLabel, danger, busy, focusRef, onOk, onCancel, children }) {
  const { ref, okRef, titleId, cancel } = useDialog({ busy, focusRef, onCancel })
  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); cancel() }} // Esc
      onClick={(e) => { if (e.target === ref.current) cancel() }} // 바깥(배경) 누름
      aria-labelledby={titleId}
      className="fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none rounded-none border-2 border-neutral-900 bg-white p-0 text-neutral-900 backdrop:bg-neutral-950/50 sm:inset-0 sm:m-auto sm:h-fit sm:w-[min(480px,calc(100%-32px))]"
    >
      <div className="p-5 sm:p-6">
        <h2 id={titleId} className="text-[22px] font-black leading-[30px] text-neutral-900">{title}</h2>
        {desc && <p className="mt-1.5 text-[17px] font-bold leading-[26px] text-neutral-700">{desc}</p>}
        {children}
        <div className="mt-5 grid grid-cols-[1fr_1.4fr] gap-2">
          <button type="button" onClick={cancel} aria-disabled={busy || undefined} className={`${CON_BTN} border-2 border-neutral-900 bg-white text-neutral-900 hover:bg-neutral-100 aria-disabled:cursor-not-allowed`}>
            {cancelLabel}
          </button>
          <button
            ref={okRef}
            type="button"
            onClick={busy ? undefined : onOk}
            aria-busy={busy || undefined}
            aria-disabled={busy || undefined}
            className={`${CON_BTN} text-white aria-busy:cursor-progress ${danger ? 'bg-red-700 hover:bg-red-800 active:bg-red-900' : 'bg-neutral-900 hover:bg-neutral-700 active:bg-neutral-800'}`}
          >
            {busy ? '처리 중…' : okLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}

function DefaultFrame({ title, desc, okLabel, cancelLabel, danger, busy, focusRef, onOk, onCancel, skin, children }) {
  const { ref, okRef, titleId, cancel } = useDialog({ busy, focusRef, onCancel })
  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); cancel() }} // Esc
      onClick={(e) => { if (e.target === ref.current) cancel() }} // 바깥(배경) 누름
      aria-labelledby={titleId}
      className={`${skin === 'office' ? 'co-dialog-in' : 'confirm-in'} fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none rounded-t-lg bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/45 sm:inset-0 sm:m-auto sm:h-fit sm:w-[min(460px,calc(100%-32px))] sm:rounded-lg`}
    >
      <div className="px-6 pb-6 pt-6 sm:px-7">
        <h2 id={titleId} className="text-[19px] font-bold tracking-[-0.01em]">{title}</h2>
        {desc && <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600">{desc}</p>}
        {children}
        <div className="mt-6 grid grid-cols-[1fr_1.4fr] gap-2">
          <button type="button" onClick={cancel} aria-disabled={busy || undefined} className="h-13 rounded-lg text-[16px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 aria-disabled:cursor-not-allowed">
            {cancelLabel}
          </button>
          <button
            ref={okRef}
            type="button"
            onClick={busy ? undefined : onOk}
            aria-busy={busy || undefined}
            aria-disabled={busy || undefined}
            className={`h-13 rounded-lg text-[16px] font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 aria-busy:cursor-progress ${danger ? 'bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-600' : 'bg-indigo-700 hover:bg-indigo-800 focus-visible:ring-indigo-600'}`}
          >
            {busy ? '처리 중…' : okLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}

/** 확인 판 본체 — 직접 쓰지 말고 useConfirm() 으로 (useConfirm.jsx 설명 참고) */
export default function ConfirmDialog({ title, desc, rows, okLabel = '확인', cancelLabel, danger = false, tone, skin, onClose }) {
  if (tone === 'console') {
    // 기사 화면: 표도 모서리 0 · 검정 1px · 16px
    return (
      <DialogFrame tone="console" title={title} desc={desc} okLabel={okLabel} cancelLabel={cancelLabel ?? '돌아가기'} danger={danger} onOk={() => onClose(true)} onCancel={() => onClose(false)}>
        {rows?.length > 0 && (
          <dl className="mt-4 divide-y divide-neutral-300 rounded-none border border-neutral-900">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[72px_minmax(0,1fr)] gap-3 px-4 py-2.5 text-[16px] leading-6">
                <dt className="font-bold text-neutral-600">{k}</dt>
                <dd className="break-words font-extrabold tabular-nums text-neutral-900">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </DialogFrame>
    )
  }
  return (
    <DialogFrame title={title} desc={desc} okLabel={okLabel} cancelLabel={cancelLabel} danger={danger} skin={skin} onOk={() => onClose(true)} onCancel={() => onClose(false)}>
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
    </DialogFrame>
  )
}
