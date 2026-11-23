import { Link } from 'react-router-dom'
import { FOCUS, Plate } from '../../../components/common/ui'
import { Icon } from '../../../components/common/consoleIcons'
import Fold from './Fold'

/*
 * 지원 조건 펼치기 (검은 테두리 상자)
 * 제목: "✓ 지원할 수 있어요"(green-700) · 조건은 다 되는데 서버가 막을 때 "✓ 조건 n개 모두 충족" · 안 되는 게 있으면 "✕ n개 안 됨"(red-700)
 * 요약: 모두 충족 "조건 n개 모두 충족 · 내 차 {번호}" / 참고 줄이 있으면 그 줄의 short (예: "운행은 지원하면 같이 켜져요") / 아니면 안 되는 조건 (여럿이면 "… 외 n개")
 * 안: 조건마다 24px 네모 표시(초록 ✓ · 빨강 ✕ · 참고 = 주황 i) + 글자. 해결 링크는 지금과 같은 규칙으로 한 개, 그 조건 바로 아래
 * 하나라도 안 되면 처음부터 펼침, 모두 되면 접힘 (기억하지 않음). 참고 줄(warn)은 안 됨이 아니라서 펼치지 않음
 * 목록 id(descId) = 지원 버튼 aria-describedby 대상 (접혀 hidden 이어도 읽힘)
 * elig 가 없으면(응답에 빠짐) 펼치기 없이 "지원 조건을 확인하지 못했어요" 한 줄 (headRef 는 그 줄)
 *
 * checks: [{ key, ok, warn?, text, short, plate?, fix?: { to, label } }]
 *   warn: 지금은 안 되지만 지원하면 같이 풀림 (운행이 꺼져 있음 → 지원하면 켜짐). amber-800 글자 · amber-700 네모
 */
export default function EligibilityFold({ elig, checks, canGo, descId, headRef }) {
  if (!elig) {
    return (
      <h2 ref={headRef} tabIndex={-1} className={`rounded-none border-y-2 border-neutral-900 px-3.5 py-3 text-[18px] font-black leading-7 text-neutral-900 ${FOCUS}`}>
        <span id={descId}>지원 조건을 확인하지 못했어요</span>
      </h2>
    )
  }
  const bad = checks.filter((c) => !c.ok && !c.warn)
  const warn = checks.find((c) => !c.ok && c.warn)
  const vehicle = checks.find((c) => c.key === 'vehicle' && c.ok)
  const title = bad.length
    ? <span className="text-red-700"><span aria-hidden="true">✕ </span>{bad.length}개 안 됨<span className="sr-only">: 지원 조건</span></span>
    : <span className="text-green-700"><span aria-hidden="true">✓ </span>{canGo ? '지원할 수 있어요' : `조건 ${checks.length}개 모두 충족`}</span>
  const summary = bad.length
    ? `${bad[0].short}${bad.length > 1 ? ` 외 ${bad.length - 1}개` : ''}`
    : [warn ? warn.short : canGo ? `조건 ${checks.length}개 모두 충족` : null,
      vehicle?.plate ? `${vehicle.plateLabel ?? '이용 차량'} ${vehicle.plate}` : null].filter(Boolean).join(' · ') || null

  return (
    <Fold variant="box" title={title} summary={summary} defaultOpen={bad.length > 0} ref={headRef}>
      <ul id={descId} className="space-y-2">
        {checks.map((c) => {
          const look = c.ok ? 'ok' : c.warn ? 'warn' : 'bad'
          return (
            <li key={c.key}>
              <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[17px] font-extrabold leading-6 ${TEXT[look]}`}>
                <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-none text-white ${BOX[look]}`}>
                  <Icon name={ICON[look]} size={16} />
                </span>
                <span className="sr-only">{SR[look]}</span>
                <span className="min-w-0">{c.text}</span>
                {c.plate && <Plate tone="console" number={c.plate} />}
              </p>
              {c.fix && (
                <Link to={c.fix.to} className={`ml-8 inline-flex min-h-12 items-center gap-1 rounded-none text-[16px] font-extrabold text-neutral-900 underline underline-offset-4 ${FOCUS}`}>
                  {c.fix.label}<Icon name="right" size={16} />
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </Fold>
  )
}

const TEXT = { ok: 'text-neutral-900', warn: 'text-amber-800', bad: 'text-red-700' }
const BOX = { ok: 'bg-green-700', warn: 'bg-amber-700', bad: 'bg-red-700' }
const ICON = { ok: 'check', warn: 'info', bad: 'x' }
const SR = { ok: '충족: ', warn: '참고: ', bad: '미충족: ' }
