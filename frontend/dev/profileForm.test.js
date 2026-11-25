import test from 'node:test'
import assert from 'node:assert/strict'
import { PROFILE_MSG, profileChange, profileFieldOf, validateProfile } from '../src/components/account/profileForm.js'

const me = { name: '박화주', email: 'me@test.com', phone: '010-6666-6666' }
const same = { name: '박화주', email: 'me@test.com', phone: '010-6666-6666' }

test('바뀐 게 없으면 현재 비밀번호가 필요 없다', () => {
  assert.deepEqual(profileChange(me, same), { changed: false, emailChanged: false })
})

test('이름이나 연락처만 바꿔도 현재 비밀번호가 필요하다 (REPORT 9)', () => {
  assert.deepEqual(profileChange(me, { ...same, phone: '010-7777-0001' }), { changed: true, emailChanged: false })
  assert.deepEqual(profileChange(me, { ...same, name: '김개명' }), { changed: true, emailChanged: false })
  const errs = validateProfile({ ...same, phone: '010-7777-0001', currentPassword: '' }, { needPassword: true })
  assert.equal(errs.currentPassword, PROFILE_MSG.passwordEmptyInfo)
})

test('이메일을 바꾸면 이메일 문구로 비밀번호를 묻는다', () => {
  const change = profileChange(me, { ...same, email: 'new@test.com' })
  assert.deepEqual(change, { changed: true, emailChanged: true })
  const errs = validateProfile({ ...same, email: 'new@test.com', currentPassword: '' }, { needPassword: true, emailChanged: true })
  assert.equal(errs.currentPassword, PROFILE_MSG.passwordEmpty)
})

test('비밀번호 칸은 연락처 아래라서 오류도 연락처 다음 순서', () => {
  const errs = validateProfile({ ...same, phone: '', currentPassword: '' }, { needPassword: true })
  assert.deepEqual(Object.keys(errs), ['phone', 'currentPassword'])
})

test('서버의 비밀번호 문구는 비밀번호 칸 오류로 보인다', () => {
  assert.equal(profileFieldOf('이름이나 연락처를 바꾸려면 현재 비밀번호를 입력해 주세요.'), 'currentPassword')
  assert.equal(profileFieldOf('이메일을 바꾸려면 현재 비밀번호를 입력해 주세요.'), 'currentPassword')
})
