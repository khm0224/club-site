/*
 * 시연용 판에서 "새로 가입한 계정"을 보여 주기 위한 계산 (개발 서버에서만 씀).
 * - 대상: 가입 후보의 기본 이메일 + 이 브라우저에서 가입하며 적어 둔 기록
 * - 실제로 보여 주는 것: 그중 서버의 이메일 중복 확인에서 "이미 있음"인 것 (공용 DB라 팀원이 가입한 후보도 보이고, 탈퇴한 계정은 사라짐)
 * - 비밀번호는 저장하지 않음. 시연 비밀번호로 가입했는지(true/false)만 적어 두고, 아니면 로그인 칸에 이메일만 채움
 */
import { DEMO_ACCOUNTS, SIGNUP_CANDIDATES } from './demoAccounts.js'

const KEY = 'demoSignups'
const MAX = 50

const seedEmails = new Set(DEMO_ACCOUNTS.flatMap((g) => g.items.map((a) => a.email)))
const candidates = SIGNUP_CANDIDATES.flatMap((g) => g.items.map((c) => ({ ...c, group: g.group })))

const storageOf = (storage) => {
  try { return storage ?? globalThis.localStorage ?? null } catch { return null }
}

/** 이 브라우저에서 가입한 기록 (저장소를 못 쓰거나 값이 깨졌으면 빈 목록) */
export function readSignups(storage) {
  try {
    const list = JSON.parse(storageOf(storage)?.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((s) => s && typeof s.email === 'string') : []
  } catch {
    return []
  }
}

/** 가입에 성공했을 때 한 줄 적음. 같은 이메일은 새 것으로 바꿈. entry: { email, name, group, desc, candidatePhone?, demoPassword } */
export function saveSignup(entry, storage) {
  try {
    const rest = readSignups(storage).filter((s) => s.email !== entry.email)
    storageOf(storage)?.setItem(KEY, JSON.stringify([...rest, entry].slice(-MAX)))
  } catch {
    // 저장소를 못 써도 가입은 그대로 진행
  }
}

/** 서버에 있는지 물어볼 이메일들 (중복 없이) */
export function lookupEmails(saved) {
  return [...new Set([...candidates.map((c) => c.signup.email), ...saved.map((s) => s.email)])].filter((e) => !seedEmails.has(e))
}

/** exists = 서버에 있는 이메일 Set → "만들어 둔 계정"에 더할 목록. 이 브라우저의 기록이 후보 기본값보다 우선 */
export function registeredAccounts(saved, exists) {
  const out = new Map()
  for (const c of candidates) {
    const email = c.signup.email
    if (exists.has(email) && !seedEmails.has(email)) {
      out.set(email, { email, name: c.name, group: c.group, desc: `새로 가입 · ${c.kind}`, candidatePhone: c.phone, demoPassword: true })
    }
  }
  for (const s of saved) {
    if (exists.has(s.email) && !seedEmails.has(s.email)) out.set(s.email, { ...out.get(s.email), ...s })
  }
  return [...out.values()]
}

/** 이 후보가 이미 가입됐나: 기본 이메일이 있거나, 이 후보 카드로 (이메일을 고쳐) 가입한 기록이 있음 */
export const isRegistered = (candidate, added) =>
  added.some((a) => a.email === candidate.signup.email || a.candidatePhone === candidate.phone)
