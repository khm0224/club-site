import test from 'node:test'
import assert from 'node:assert/strict'
import { BANNER_HIDE_MS, bannerStorageKey, dismissBanner, isBannerDismissed } from './urgentBannerDismissal.js'

const fakeStorage = () => {
  const data = new Map()
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
}
test('닫기 후 30분까지 숨기고 정확한 만료 시각부터 다시 진입 가능', () => {
  const storage = fakeStorage()
  const now = 1000
  assert.equal(isBannerDismissed(storage, 'expiry', now), false)
  const until = dismissBanner(storage, 'expiry', now)
  assert.equal(until, now + BANNER_HIDE_MS)
  assert.equal(storage.getItem(bannerStorageKey('expiry')), String(until))
  assert.equal(isBannerDismissed(storage, 'expiry', until - 1), true)
  assert.equal(isBannerDismissed(storage, 'expiry', until), false)
})
test('계정마다 독립적으로 숨기고 기존 저장값도 복원', () => {
  const storage = fakeStorage()
  storage.setItem(bannerStorageKey('restored'), '5000')
  assert.equal(isBannerDismissed(storage, 'restored', 2000), true)
  assert.equal(isBannerDismissed(storage, 'another', 2000), false)
  assert.equal(isBannerDismissed(storage, null, 2000), true)
})
test('잘못된 저장값과 브라우저 저장 차단에도 화면을 중단하지 않음', () => {
  const storage = fakeStorage()
  for (const value of ['bad', 'Infinity', '-1']) {
    storage.setItem(bannerStorageKey('invalid'), value)
    assert.equal(isBannerDismissed(storage, 'invalid', 100), false)
  }
  const blocked = { getItem() { throw Error('blocked') }, setItem() { throw Error('blocked') } }
  assert.equal(isBannerDismissed(blocked, 'blocked', 100), false)
  dismissBanner(blocked, 'blocked', 100)
  assert.equal(isBannerDismissed(blocked, 'blocked', 101), true)
})
