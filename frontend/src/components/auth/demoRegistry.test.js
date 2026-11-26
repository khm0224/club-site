import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEMO_ACCOUNTS, SIGNUP_CANDIDATES } from './demoAccounts.js'
import { isRegistered, lookupEmails, readSignups, registeredAccounts, saveSignup } from './demoRegistry.js'

const memory = (initial) => {
  const data = new Map(initial ? [['demoSignups', initial]] : [])
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v) } }
}
const song = SIGNUP_CANDIDATES.flatMap((g) => g.items).find((c) => c.name === '송화주')
const entry = (email, extra = {}) => ({ email, name: '시험', group: '기사', desc: '새로 가입 · 기사', demoPassword: true, ...extra })

test('가입 기록을 적고 읽는다. 같은 이메일은 새 것으로 바꾼다', () => {
  const store = memory()
  saveSignup(entry('a@test.com'), store)
  saveSignup(entry('b@test.com'), store)
  saveSignup(entry('a@test.com', { name: '바뀜' }), store)
  const list = readSignups(store)
  assert.deepEqual(list.map((s) => s.email), ['b@test.com', 'a@test.com'])
  assert.equal(list[1].name, '바뀜')
  assert.ok(!('password' in list[1]), '비밀번호는 저장하지 않음')
})

test('저장소가 깨졌거나 못 쓰면 빈 목록이고 오류를 내지 않는다', () => {
  assert.deepEqual(readSignups(memory('{깨진 값')), [])
  assert.deepEqual(readSignups(memory('{"a":1}')), [])
  const broken = { getItem() { throw new Error('막힘') }, setItem() { throw new Error('막힘') } }
  assert.deepEqual(readSignups(broken), [])
  assert.doesNotThrow(() => saveSignup(entry('a@test.com'), broken))
})

test('서버에 물어볼 이메일 = 후보 기본 이메일 + 이 브라우저의 기록, 이미 만들어 둔 시드 계정은 뺀다', () => {
  const seed = DEMO_ACCOUNTS[0].items[0].email
  const emails = lookupEmails([entry('mine@test.com'), entry(seed), entry(song.signup.email)])
  assert.ok(emails.includes('mine@test.com') && emails.includes(song.signup.email))
  assert.ok(!emails.includes(seed))
  assert.equal(new Set(emails).size, emails.length)
})

test('서버에 있는 계정만 "만들어 둔 계정"에 더한다', () => {
  assert.deepEqual(registeredAccounts([entry('gone@test.com')], new Set()), [], '탈퇴했거나 아직 없는 계정은 안 보임')
  const [found] = registeredAccounts([], new Set([song.signup.email]))
  assert.equal(found.email, song.signup.email)
  assert.equal(found.group, '화주')
  assert.equal(found.name, '송화주')
  assert.equal(found.demoPassword, true)
  assert.match(found.desc, /새로 가입/)
})

test('이 브라우저에서 가입한 기록이 후보 기본값보다 우선하고, 시드 계정은 더하지 않는다', () => {
  const seed = DEMO_ACCOUNTS[0].items[0].email
  const saved = [entry(song.signup.email, { group: '화주', desc: '새로 가입 · 송화주상사', demoPassword: false }), entry(seed)]
  const list = registeredAccounts(saved, new Set([song.signup.email, seed]))
  assert.equal(list.length, 1)
  assert.equal(list[0].demoPassword, false)
  assert.equal(list[0].desc, '새로 가입 · 송화주상사')
})

test('후보 카드로 이메일을 고쳐 가입해도 그 후보는 "가입됨"이다', () => {
  const added = registeredAccounts([entry('other@test.com', { group: '화주', candidatePhone: song.phone })], new Set(['other@test.com']))
  assert.equal(isRegistered(song, added), true)
  assert.equal(isRegistered(song, []), false)
  assert.equal(isRegistered(song, registeredAccounts([], new Set([song.signup.email]))), true)
})
