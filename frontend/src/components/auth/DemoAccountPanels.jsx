import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { FOCUS } from '../common/ui'
import { DEMO_ACCOUNTS, DEMO_PASSWORD, SIGNUP_CANDIDATES, signupPrefill } from './demoAccounts'

// 로그인 화면 양옆 시연용 판 (개발 서버에서만). 데이터는 demoAccounts.js
// 판 제목 · 그룹 제목을 누르면 접고 펼침 (아코디언). 처음엔 판은 펼치고 그룹은 접음, 접혀도 개수는 보임

function Chevron({ open }) {
  return (
    <svg
      viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`}
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  )
}

/** 판: 제목 줄을 누르면 설명 · 그룹 전체를 접음 */
function Panel({ title, summary, desc, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <section className="rounded-lg bg-page p-3">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className={`flex min-h-10 w-full items-center gap-1.5 rounded-md px-1 text-left text-[15px] font-bold text-slate-900 hover:bg-white/60 ${FOCUS}`}
        >
          <Chevron open={open} />
          <span className="flex-1">{title}</span>
          <span className="text-[12px] font-medium text-slate-600">{summary}</span>
        </button>
      </h2>
      {open && (
        <div id={id} className="px-1 pb-1">
          <p className="mt-1 text-[13px] leading-relaxed text-slate-600">{desc}</p>
          {children}
        </div>
      )}
    </section>
  )
}

/** 그룹 (기사 · 화주 · 관리자): 제목을 누르면 목록만 접음. action = 오른쪽 링크 */
function Group({ title, count, defaultOpen = false, action, children }) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className={`flex min-h-8 items-center gap-1 rounded px-1 text-[13px] font-semibold text-slate-700 hover:text-slate-900 ${FOCUS}`}
        >
          <Chevron open={open} />
          {title}
          <span className="font-normal text-slate-600">{count}</span>
        </button>
        {action}
      </div>
      {open && (
        <ul id={id} className="mt-1 space-y-1.5">
          {children}
        </ul>
      )}
    </div>
  )
}

const total = (groups) => groups.reduce((n, g) => n + g.items.length, 0)

/** 왼쪽: 이미 만들어 둔 계정. 누르면 로그인 칸을 채움 (picked = 지금 이메일 칸 값) */
export function ExistingAccounts({ picked, onPick }) {
  return (
    <Panel
      title="만들어 둔 계정"
      summary={`${total(DEMO_ACCOUNTS)}개`}
      desc={<>누르면 이메일 · 비밀번호 칸이 채워져요. 비밀번호는 모두 <b className="font-semibold text-slate-800">{DEMO_PASSWORD}</b></>}
    >
      {DEMO_ACCOUNTS.map(({ group, items }) => (
        <Group key={group} title={group} count={items.length}>
          {items.map((a) => {
            const on = picked === a.email
            return (
              <li key={a.email}>
                <button
                  type="button"
                  onClick={() => onPick(a.email)}
                  aria-pressed={on}
                  className={`w-full rounded-md bg-white px-3 py-2 text-left transition-colors motion-reduce:transition-none hover:bg-slate-50 ${FOCUS} ${
                    on ? 'ring-2 ring-indigo-600' : 'ring-1 ring-slate-200'
                  }`}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-[14px] font-semibold text-slate-900">{a.name}</span>
                    <span className="truncate text-[12px] text-slate-500">{a.email}</span>
                  </span>
                  <span className="mt-0.5 block text-[12px] text-slate-600">{a.desc}</span>
                </button>
              </li>
            )
          })}
        </Group>
      ))}
    </Panel>
  )
}

/** 오른쪽: 아직 계정은 없고 가입해서 인증할 수 있는 사람 (registry.json). 카드를 누르면 가입 화면으로 가면서 칸이 채워짐. 예외는 표시 + 결과 한 줄 */
export function SignupCandidates() {
  const exceptions = SIGNUP_CANDIDATES.flatMap((g) => g.items).filter((c) => c.exception).length
  return (
    <Panel
      title="가입해서 만들 수 있는 계정"
      summary={`${total(SIGNUP_CANDIDATES)}개 · 예외 ${exceptions}`}
      desc={
        <>
          <b className="font-semibold text-slate-800">카드를 누르면</b> 가입 화면으로 가면서 칸이 채워져요 (비밀번호 {DEMO_PASSWORD}, 약관 동의는 직접).
          가입 뒤 인증 화면의 <b className="font-semibold text-slate-800">시연용 예시 채우기</b>로 번호를 채워요.
          공용 DB라 누가 먼저 쓴 세트는 &ldquo;이미 가입된 이메일&rdquo; · &ldquo;이미 사용 중&rdquo;이 나올 수 있어요.
        </>
      }
    >
      {SIGNUP_CANDIDATES.map(({ group, role, items }) => {
        const ex = items.filter((c) => c.exception).length
        return (
          <Group
            key={group}
            title={group}
            count={ex ? `${items.length} · 예외 ${ex}` : items.length}
            action={
              <Link to={`/signup?role=${role}`} className={`rounded text-[12px] font-semibold text-indigo-700 underline-offset-4 hover:underline ${FOCUS}`}>
                {group}로 가입하기
              </Link>
            }
          >
            {items.map((c) => {
              const { to, values } = signupPrefill(role, c)
              return (
                <li key={c.phone}>
                  <Link
                    to={to}
                    state={{ demo: values }}
                    aria-label={`${c.name} 정보로 회원가입`}
                    className={`block rounded-md bg-white px-3 py-2 ring-1 transition-colors motion-reduce:transition-none hover:bg-slate-50 ${FOCUS} ${c.exception ? 'ring-rose-200' : 'ring-slate-200'}`}
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <span className="text-[14px] font-semibold text-slate-900">{c.name}</span>
                        {c.exception && (
                          <span className="rounded bg-rose-50 px-1.5 py-px text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">예외</span>
                        )}
                      </span>
                      <span className="text-[12px] tabular-nums text-slate-500">{c.phone}</span>
                    </span>
                    <span className="mt-0.5 block text-[12px] font-medium text-slate-700">{c.kind}</span>
                    <span className="block text-[12px] text-slate-600">{c.detail}</span>
                    {c.exception && <span className="mt-1 block text-[12px] font-medium text-rose-700">{c.exception}</span>}
                  </Link>
                </li>
              )
            })}
          </Group>
        )
      })}
    </Panel>
  )
}
