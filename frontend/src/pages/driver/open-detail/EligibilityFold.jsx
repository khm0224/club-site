import { Link } from 'react-router-dom'
import { FOCUS, Plate } from '../../../components/common/ui'
import Fold from './Fold'

/*
 * 지원 조건 펼치기 (검은 테두리 상자)
 * 제목: "✓ 지원할 수 있어요"(green-700) · 조건은 다 되는데 서버가 막을 때 "✓ 조건 n개 모두 충족" · 안 되는 게 있으면 "✕ n개 안 됨"(red-700)
 * 요약: 모두 충족 "조건 n개 모두 충족 · 내 차 {번호}" / 아니면 안 되는 조건 (여럿이면 "… 외 n개")
 * 안: 조건마다 24px 네모 표시(초록 ✓ · 빨강 ✕) + 글자. 해결 링크는 지금과 같은 규칙으로 한 개, 그 조건 바로 아래
 * 하나라도 안 되면 처음부터 펼침, 모두 되면 접힘 (기억하지 않음)
 * 목록 id(descId) = 지원 버튼 aria-describedby 대상 (접혀 hidden 이어도 읽힘)
 * elig 가 없으면(응답에 빠짐) 펼치기 없이 "지원 조건을 확인하지 못했어요" 한 줄 (headRef 는 그 줄)
 *
 * checks: [{ key, ok, text, short, plate?, fix?: { to, label } }]
 */
export default function EligibilityFold({ elig, checks, canGo, descId, headRef }) {
  if (!elig) {
    return (
      <h2 ref={headRef} tabIndex={-1} className="rounded-none border border-neutral-900 px-3.5 py-3 text-[18px] font-black leading-7 text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">
        <span id={descId}>지원 조건을 확인하지 못했어요</span>
      </h2>
    )
  }
  const bad = checks.filter((c) => !c.ok)
  const plate = checks.find((c) => c.key === 'vehicle' && c.ok)?.plate
  const title = bad.length
    ? <span className="text-red-700"><span aria-hidden="true">✕ </span>{bad.length}개 안 됨<span className="sr-only">: 지원 조건</span></span>
    : <span className="text-green-700"><span aria-hidden="true">✓ </span>{canGo ? '지원할 수 있어요' : `조건 ${checks.length}개 모두 충족`}</span>
  const summary = bad.length
    ? `${bad[0].short}${bad.length > 1 ? ` 외 ${bad.length - 1}개` : ''}`
    : [canGo ? `조건 ${checks.length}개 모두 충족` : null, plate ? `내 차 ${plate}` : null].filter(Boolean).join(' · ') || null

  return (
    <Fold variant="box" title={title} summary={summary} defaultOpen={bad.length > 0} ref={headRef}>
      <ul id={descId} className="space-y-2">
        {checks.map((c) => (
          <li key={c.key}>
            <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[17px] font-extrabold leading-6 ${c.ok ? 'text-neutral-900' : 'text-red-700'}`}>
              <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-none text-white ${c.ok ? 'bg-green-700' : 'bg-red-700'}`}>
                {c.ok
                  ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="square"><path d="M5 12l4 4 10-10" /></svg>
                  : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="square"><path d="M6 6l12 12M18 6L6 18" /></svg>}
              </span>
              <span className="sr-only">{c.ok ? '충족: ' : '미충족: '}</span>
              <span className="min-w-0">{c.text}</span>
              {c.plate && <Plate number={c.plate} />}
            </p>
            {c.fix && (
              <Link to={c.fix.to} className={`ml-8 inline-flex min-h-12 items-center rounded-none text-[16px] font-extrabold text-neutral-900 underline underline-offset-4 ${FOCUS}`}>
                {c.fix.label} ›
              </Link>
            )}
          </li>
        ))}
      </ul>
    </Fold>
  )
}
