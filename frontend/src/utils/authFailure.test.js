import { test } from 'node:test'
import assert from 'node:assert/strict'
import { saveAuthFailure, readAuthFailure, clearAuthFailure, authFailureMessage } from './authFailure.js'
const storage = () => {
  const data = new Map()
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) }
}
test('실패 경로·고정 사유만 남기고 토큰·쿼리·본문은 저장하지 않는다', () => {
  const store = storage()
  saveAuthFailure({ config: { url: '/api/notifications/unread-count?token=SECRET', method: 'get',
    headers: { Authorization: 'SECRET' }, data: { password: 'SECRET' } },
  response: { status: 401, data: { authReason: 'TOKEN_VERSION_CHANGED', message: 'SECRET' } } }, store)
  const saved = readAuthFailure(store)
  assert.equal(saved.path, '/api/notifications/unread-count')
  assert.equal(saved.reason, 'TOKEN_VERSION_CHANGED')
  assert.equal(JSON.stringify(saved).includes('SECRET'), false)
  assert.match(authFailureMessage(saved.reason), /다른 곳에서 로그인/)
  clearAuthFailure(store)
  assert.equal(readAuthFailure(store), null)
})
test('깨진 저장값이나 사용할 수 없는 저장소는 로그인 처리를 방해하지 않는다', () => {
  const broken = { getItem() { throw new Error() }, setItem() { throw new Error() }, removeItem() { throw new Error() } }
  assert.equal(saveAuthFailure({}, broken), null)
  assert.equal(readAuthFailure(broken), null)
  assert.doesNotThrow(() => clearAuthFailure(broken))
  const old = storage()
  old.setItem('lastAuthFailure', JSON.stringify({ path: '/api/users/me', method: 'GET', at: '2000-01-01' }))
  assert.equal(readAuthFailure(old), null)
})
