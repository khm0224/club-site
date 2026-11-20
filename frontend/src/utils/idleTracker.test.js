import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createIdleTracker, IDLE_MS } from './idleTracker.js'

test('입력이 없는 시간이 1시간이 되기 전에는 방치가 아니다', () => {
  let t = 1_000
  const tracker = createIdleTracker(() => t)
  t += IDLE_MS - 1
  assert.equal(tracker.isIdle(), false)
})

test('1시간 동안 입력이 없으면 방치다', () => {
  let t = 1_000
  const tracker = createIdleTracker(() => t)
  t += IDLE_MS
  assert.equal(tracker.isIdle(), true)
})

test('입력이 있으면 다시 처음부터 잰다', () => {
  let t = 1_000
  const tracker = createIdleTracker(() => t)
  t += IDLE_MS - 10
  tracker.touch()
  t += IDLE_MS - 10
  assert.equal(tracker.isIdle(), false, '마지막 입력 뒤 1시간이 안 지났으니 방치가 아님')
  t += 10
  assert.equal(tracker.isIdle(), true)
})
