import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useDispatch } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { withdrawMe } from '../../api/userApi'
import { errorMessage } from '../../api/axios'
import { logout } from '../../store/userSlice'
import { Alert, Button, Field, FOCUS, Input } from '../common/ui'
import { EASE_COLOR, INVALID_PLACEHOLDER, officeBtn } from '../company/office'
import { Notice } from '../company/OfficeParts'
import { Icon } from '../common/consoleIcons'

/*
 * 내 정보 맨 아래 회원 탈퇴 (S6) — 화주 내 정보 · 기사 차량 · 내 정보가 같이 씀
 * 접힌 상태: 설명 + [회원 탈퇴] → 펼치면 안내 + 비밀번호 + 확인 체크
 * 성공: 서버가 모든 토큰을 무효로 함 + 토큰 쿠키 삭제 → 화면 상태를 비우고 로그인 화면 ?withdrawn=1
 * 비밀번호 틀림은 400 (401 이 아님 → 튕기지 않음) → 그 칸에 문구. 진행 중 운송이 있으면 400 → 위 Alert
 * 포커스: 펼치면 비밀번호 칸, 닫히면 [회원 탈퇴] 버튼 (PasswordChangeSection 과 같음)
 * skin="office": 화주 내 정보(사무용) 겉모양 (안내 세 줄은 주의 안내 한 판으로). 없으면 기본(기사 화면) 그대로
 * skin="console": 기사 차량 · 내 정보 (작은모양_통일 규칙 7 · 8 · 9) — 기본과 같은 줄, 겉모양만
 *   [회원 탈퇴] 빨강 테두리 48px · 안내 = 회색 바탕 + 왼쪽 4px 검정 막대 · 동의 줄 48px · [탈퇴하기] 빨강 바탕
 */
export default function WithdrawSection({ pad = 'px-6', skin = 'default' }) {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const toggleRef = useRef(null)
  const passwordRef = useRef(null)
  const dispatch = useDispatch()
  const navigate = useNavigate()

  const reset = () => {
    setPassword('')
    setAgreed(false)
    setFieldErrors({})
    setError('')
  }

  const start = () => {
    flushSync(() => {
      reset()
      setOpen(true)
    })
    passwordRef.current?.focus()
  }

  const close = () => {
    flushSync(() => {
      reset()
      setOpen(false)
    })
    toggleRef.current?.focus()
  }

  const showFieldErrors = (formEl, errs) => {
    flushSync(() => setFieldErrors(errs))
    formEl.elements.namedItem(Object.keys(errs)[0])?.focus()
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (saving) return
    const formEl = e.currentTarget
    setError('')
    const errs = {}
    if (!password) errs.password = '비밀번호를 입력해 주세요.'
    if (!agreed) errs.agreed = '안내를 확인했다면 체크해 주세요.'
    if (Object.keys(errs).length) return showFieldErrors(formEl, errs)
    setSaving(true)
    try {
      await withdrawMe(password)
      dispatch(logout())
      navigate('/login?withdrawn=1', { replace: true })
    } catch (err) {
      const msg = errorMessage(err)
      if (msg.includes('비밀번호')) showFieldErrors(formEl, { password: msg })
      else setError(msg)
      setSaving(false)
    }
  }

  // 화주 사무용: 같은 동작 · 같은 문구, 겉모양만 (빨강 테두리 버튼 · Field skin · 동의 줄 40px 이상)
  if (skin === 'office') {
    return (
      <section aria-labelledby="withdraw-title" className="border-t border-gray-100">
        <div className={`flex flex-wrap items-center justify-between gap-3 py-3.5 ${pad}`}>
          <div>
            <h2 id="withdraw-title" className="text-[16px] font-semibold leading-6 text-gray-900">회원 탈퇴</h2>
            <p className="text-[15px] leading-6 text-gray-700">진행 중인 운송이 없을 때만 탈퇴할 수 있어요.</p>
          </div>
          {!open && <button ref={toggleRef} type="button" onClick={start} className={officeBtn('danger')}>회원 탈퇴</button>}
        </div>
        <div aria-live="polite">{open && error && <div className={`max-w-[560px] pb-4 ${pad}`}><Notice tone="error">{error}</Notice></div>}</div>
        {open && (
          <form onSubmit={onSubmit} noValidate className={`max-w-[560px] space-y-4 pb-5 ${pad} ${INVALID_PLACEHOLDER}`}>
            <Notice tone="warn" detail="같은 이메일로 새로 가입할 수 있지만 지금 계정의 기록은 이어지지 않아요.">
              이름 · 이메일 · 연락처는 바로 지워지고, 이 계정으로 다시 로그인할 수 없어요. 지난 운송 기록은 법에 따라 보관되며, 상대방에게는 &lsquo;탈퇴한 회원&rsquo;으로 보여요.
            </Notice>
            <Field skin="office" label="비밀번호" required error={fieldErrors.password}>
              <Input ref={passwordRef} name="password" type="password" autoComplete="current-password" value={password}
                onChange={(e) => { setPassword(e.target.value); setFieldErrors((p) => ({ ...p, password: undefined })) }} />
            </Field>
            <div>
              <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[15px] leading-6 text-gray-800">
                <input name="agreed" type="checkbox" checked={agreed} aria-invalid={!!fieldErrors.agreed}
                  aria-describedby={fieldErrors.agreed ? 'withdraw-agree-error' : undefined}
                  onChange={(e) => { setAgreed(e.target.checked); setFieldErrors((p) => ({ ...p, agreed: undefined })) }}
                  className={`size-[18px] shrink-0 accent-red-700 ${FOCUS}`} />
                위 안내를 확인했고, 탈퇴에 동의합니다.
              </label>
              {fieldErrors.agreed && <p id="withdraw-agree-error" className="mt-1 text-[14px] font-medium leading-5 text-rose-700">{fieldErrors.agreed}</p>}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={close} disabled={saving} className={`${officeBtn('outline')} disabled:cursor-not-allowed`}>취소</button>
              <button type="submit" aria-busy={saving || undefined} className={`inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border border-red-700 bg-red-700 px-3.5 text-[15px] font-semibold text-white shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:border-red-800 hover:bg-red-800 aria-busy:cursor-progress motion-safe:active:translate-y-px ${EASE_COLOR} ${FOCUS}`}>{saving ? '탈퇴하는 중…' : '탈퇴하기'}</button>
            </div>
          </form>
        )}
      </section>
    )
  }

  const con = skin === 'console'
  const tone = con ? 'console' : undefined
  return (
    <section aria-labelledby="withdraw-title" className={con ? 'border-t border-neutral-300' : 'border-t border-slate-100'}>
      <div className={`flex flex-wrap items-center justify-between gap-3 py-3.5 ${pad}`}>
        <div>
          <h2 id="withdraw-title" className={con ? 'text-[17px] font-extrabold leading-6 text-neutral-900' : 'text-[15px] font-semibold text-slate-900'}>회원 탈퇴</h2>
          <p className={con ? 'mt-0.5 text-[16px] font-semibold leading-6 text-neutral-600' : 'text-[14px] text-slate-500'}>진행 중인 운송이 없을 때만 탈퇴할 수 있어요.</p>
        </div>
        {!open && <Button ref={toggleRef} tone={tone} variant="danger" onClick={start}>회원 탈퇴</Button>}
      </div>
      {open && (
        <form onSubmit={onSubmit} noValidate className={`max-w-[560px] space-y-4 pb-5 ${pad}`}>
          <Alert live tone={tone} className="mb-0">{error}</Alert>
          <ul className={con ? 'list-disc space-y-1 border-l-4 border-neutral-900 bg-neutral-100 py-3 pl-8 pr-4 text-[16px] font-semibold leading-6 text-neutral-800' : 'list-disc space-y-1 rounded-lg bg-slate-50 py-3 pl-8 pr-4 text-[14px] text-slate-600'}>
            <li>이름 · 이메일 · 연락처는 바로 지워지고, 이 계정으로 다시 로그인할 수 없어요.</li>
            <li>지난 운송 기록은 법에 따라 보관되며, 상대방에게는 &lsquo;탈퇴한 회원&rsquo;으로 보여요.</li>
            <li>같은 이메일로 새로 가입할 수 있지만 지금 계정의 기록은 이어지지 않아요.</li>
          </ul>
          <Field tone={tone} label="비밀번호" required error={fieldErrors.password}>
            <Input tone={tone} ref={passwordRef} name="password" type="password" autoComplete="current-password" value={password}
              onChange={(e) => { setPassword(e.target.value); setFieldErrors((p) => ({ ...p, password: undefined })) }} />
          </Field>
          <div>
            <label className={con ? 'flex min-h-12 cursor-pointer items-center gap-3 text-[16px] font-bold leading-6 text-neutral-900' : 'flex items-start gap-2 text-[14px] text-slate-700'}>
              <input name="agreed" type="checkbox" checked={agreed} aria-invalid={!!fieldErrors.agreed}
                aria-describedby={fieldErrors.agreed ? 'withdraw-agree-error' : undefined}
                onChange={(e) => { setAgreed(e.target.checked); setFieldErrors((p) => ({ ...p, agreed: undefined })) }}
                className={con ? `size-6 shrink-0 accent-red-700 ${FOCUS}` : 'mt-0.5 h-4 w-4 accent-rose-600'} />
              위 안내를 확인했고, 탈퇴에 동의합니다.
            </label>
            {fieldErrors.agreed && (con
              ? <p id="withdraw-agree-error" className="mt-1 flex items-start gap-2 text-[16px] font-extrabold leading-6 text-red-700"><Icon name="warn" className="mt-0.5" /><span className="min-w-0">{fieldErrors.agreed}</span></p>
              : <p id="withdraw-agree-error" className="mt-1 text-[14px] text-rose-600">{fieldErrors.agreed}</p>)}
          </div>
          <div className={con ? 'flex justify-end gap-2 pt-1 max-sm:[&>button]:flex-1' : 'flex justify-end gap-2 pt-1'}>
            <Button tone={tone} type="button" variant="outline" onClick={close} disabled={saving}>취소</Button>
            <Button tone={tone} type="submit" variant={con ? 'dangerFill' : 'danger'} busy={saving}>{saving ? '탈퇴하는 중…' : '탈퇴하기'}</Button>
          </div>
        </form>
      )}
    </section>
  )
}
