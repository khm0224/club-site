import { useState } from 'react'
import { getPolicy } from '../../api/authApi'
import { errorMessage } from '../../api/axios'
import { FOCUS } from '../common/ui'

/*
 * 가입 화면의 필수 동의 한 줄 (S4): 체크박스 + [보기] → 아래에 원문 펼침
 * 원문은 서버(resources/policies)에서 처음 펼칠 때 한 번만 받음 → 저장되는 버전과 보이는 원문이 같은 곳에서 나옴
 * 원문 마크다운은 쓰는 모양이 정해져 있어서(# 제목 · ## 소제목 · - 목록 · 1. 목록 · 문단) 라이브러리 없이 줄 단위로 그림
 */
// size="lg"(공개 가입 화면): 줄 · [보기] 누르는 곳 44px, 글자 16 · 15px, 원문 14px. 없으면 그대로
export default function PolicyAgreeRow({ type, name, label, checked, onChange, size }) {
  const lg = size === 'lg'
  const [open, setOpen] = useState(false)
  const [policy, setPolicy] = useState(null)
  const [error, setError] = useState('')
  const panelId = `policy-${type}`

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next && !policy) {
      setError('')
      getPolicy(type)
        .then((res) => setPolicy(res.data))
        .catch((err) => setError(errorMessage(err)))
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label className={lg ? 'flex min-h-11 cursor-pointer items-center gap-2.5 text-[16px] text-slate-800' : 'flex cursor-pointer items-center gap-2.5 text-[15px] text-slate-800'}>
          <input
            type="checkbox"
            name={name}
            checked={checked}
            onChange={onChange}
            aria-required="true"
            className="h-5 w-5 shrink-0 rounded border-slate-400 accent-indigo-700"
          />
          <span><b className={`font-semibold ${lg ? 'text-rose-700' : 'text-rose-600'}`}>(필수)</b> {label}</span>
        </label>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={panelId}
          className={lg
            ? `inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded px-2 text-[15px] font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-900 ${FOCUS}`
            : `shrink-0 rounded text-[14px] font-semibold text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline ${FOCUS}`}
        >
          {open ? '닫기' : '보기'}
        </button>
      </div>
      {open && (
        <div id={panelId} role="region" aria-label={`${label} 원문`} tabIndex={0}
          className={`mt-2 max-h-60 overflow-y-auto rounded-lg bg-slate-50 px-4 py-3 ${lg ? 'text-[14px]' : 'text-[13.5px]'} leading-relaxed text-slate-700 ring-1 ring-slate-200 ${FOCUS}`}>
          {error ? <p className="text-rose-600">{error}</p>
            : !policy ? <p className={lg ? 'text-slate-600' : 'text-slate-500'}>불러오는 중…</p>
              : <PolicyText content={policy.content} />}
        </div>
      )}
    </div>
  )
}

// 줄 → 블록 [{ kind: 'h3' | 'h4' | 'p', text } | { kind: 'ul', items }] (이어지는 목록 줄은 ul 하나로 묶음)
function toBlocks(content) {
  const blocks = []
  for (const raw of content.split('\n')) {
    const line = raw.trim()
    const item = line.match(/^(?:-|\d+\.)\s+(.*)$/)
    const last = blocks[blocks.length - 1]
    if (item) {
      if (last?.kind === 'ul') last.items.push(item[1])
      else blocks.push({ kind: 'ul', items: [item[1]] })
    } else if (line.startsWith('## ')) blocks.push({ kind: 'h4', text: line.slice(3) })
    else if (line.startsWith('# ')) blocks.push({ kind: 'h3', text: line.slice(2) })
    else if (line) blocks.push({ kind: 'p', text: line })
  }
  return blocks
}

function PolicyText({ content }) {
  return toBlocks(content).map((b, i) => {
    if (b.kind === 'ul') return <ul key={i} className="my-1 list-disc space-y-0.5 pl-5">{b.items.map((t, j) => <li key={j}>{t}</li>)}</ul>
    if (b.kind === 'h3') return <h3 key={i} className="text-[15px] font-bold text-slate-900">{b.text}</h3>
    if (b.kind === 'h4') return <h4 key={i} className="mt-3 font-semibold text-slate-900">{b.text}</h4>
    return <p key={i} className="my-1">{b.text}</p>
  })
}
