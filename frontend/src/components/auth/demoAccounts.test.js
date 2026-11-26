// 가입 후보 카드가 채우는 값이 가상 인증기관 데이터(registry.json)와 같은지 대조.
// 다르면 카드를 눌러 가입해도 인증에서 실패하므로, 어느 한쪽만 바꾸면 여기서 바로 걸리게 함
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DEMO_ACCOUNTS, DEMO_PASSWORD, SIGNUP_CANDIDATES, signupPrefill } from './demoAccounts.js'

const registry = JSON.parse(readFileSync(new URL('../../../../backend/src/main/resources/mock/registry.json', import.meta.url), 'utf8'))
const candidates = SIGNUP_CANDIDATES.flatMap((g) => g.items.map((c) => ({ ...c, role: g.role })))

test('모든 후보에는 이름 · 전화번호가 registry 와 같고 가입 값이 있다', () => {
  for (const c of candidates) {
    assert.ok(registry.people.some((p) => p.name === c.name && p.phone === c.phone), `people 에 없음: ${c.name} ${c.phone}`)
    assert.ok(c.signup?.email, `가입 이메일 없음: ${c.name}`)
  }
})

test('이메일은 서로 다르고 이미 만들어 둔 시연 계정과도 겹치지 않는다', () => {
  const emails = candidates.map((c) => c.signup.email)
  assert.equal(new Set(emails).size, emails.length, '후보끼리 중복')
  const existing = new Set(DEMO_ACCOUNTS.flatMap((g) => g.items.map((a) => a.email)))
  for (const e of emails) assert.ok(!existing.has(e), `이미 있는 계정: ${e}`)
})

test('기사의 면허번호 · 만료일은 registry 의 그 사람 면허와 같다', () => {
  for (const c of candidates.filter((x) => x.role === 'DRIVER')) {
    const license = registry.licenses.find((l) => l.number === c.signup.licenseNumber)
    assert.ok(license, `면허 없음: ${c.name} ${c.signup.licenseNumber}`)
    assert.equal(license.name, c.name, c.name)
    assert.equal(license.expiresAt, c.signup.licenseExpiryDate, `만료일: ${c.name}`)
  }
})

test('회사 화주의 회사명 · 사업자번호 · 대표자는 registry 의 사업자와 같다', () => {
  for (const c of candidates.filter((x) => x.role === 'COMPANY' && !x.signup.personal)) {
    const number = c.signup.businessNumber.replaceAll('-', '')
    assert.match(c.signup.businessNumber, /^\d{3}-\d{2}-\d{5}$/, `형식: ${c.name}`)
    const biz = registry.businesses.find((b) => b.number === number)
    assert.ok(biz, `사업자 없음: ${c.name} ${number}`)
    assert.equal(biz.name, c.signup.companyName, c.name)
    assert.equal(biz.owner, c.signup.representativeName, c.name)
  }
})

test('카드를 누르면 역할 · 유형에 맞는 가입 주소와 채울 값이 만들어지고 약관 동의는 채우지 않는다', () => {
  for (const c of candidates) {
    const { to, values } = signupPrefill(c.role, c)
    assert.ok(to.startsWith(`/signup?role=${c.role}`), to)
    if (c.role === 'COMPANY') assert.ok(to.endsWith(c.signup.personal ? 'type=personal' : 'type=company'), to)
    assert.equal(values.password, DEMO_PASSWORD)
    assert.equal(values.passwordConfirm, DEMO_PASSWORD)
    assert.equal(values.name, c.name)
    assert.equal(values.phone, c.phone)
    assert.equal(values.email, c.signup.email)
    assert.ok(!('personal' in values) && !('agreeTerms' in values) && !('agreePrivacy' in values))
  }
})
