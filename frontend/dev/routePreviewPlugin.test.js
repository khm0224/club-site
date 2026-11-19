import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findPreviewRoute, routeLegs } from './routePreviewPlugin.js'

const a = { lat: 37.5, lng: 127.0 }
const b = { lat: 37.7, lng: 127.2 }
const c = { lat: 37.6, lng: 127.1 }
const response = (distance) => new Response(JSON.stringify({ routes: [{
  result_code: 0, summary: { distance },
  sections: [{ roads: [{ vertexes: [127, 37.5, 127.01, 37.51, 127.2, 37.7] }] }],
}] }))

test('경유 순서와 경도/위도 순서를 보존하고 API 거리를 그대로 반환', async () => {
  const result = await findPreviewRoute({ points: [a, c, b] }, 'test-only', async (url, options) => {
    assert.equal(url.searchParams.get('origin'), '127,37.5')
    assert.equal(url.searchParams.get('destination'), '127.2,37.7')
    assert.equal(url.searchParams.get('waypoints'), '127.1,37.6')
    assert.equal(options.headers.Authorization, 'KakaoAK test-only')
    return response(12345)
  })
  assert.equal(result.distanceMeters, 12345)
  assert.deepEqual(result.legs[0].paths[0][1], [127.01, 37.51])
})

test('왕복은 역방향을 별도로 검색하여 서로 다른 거리를 합산', async () => {
  const calls = []
  const result = await findPreviewRoute({ points: [a, c, b, a], roundTrip: true }, 'test-only', async (url) => {
    calls.push(url)
    return response(calls.length === 1 ? 12000 : 15000)
  })
  assert.equal(result.distanceMeters, 27000)
  assert.equal(calls[1].searchParams.get('origin'), '127.2,37.7')
  assert.equal(calls[1].searchParams.get('destination'), '127,37.5')
  assert.equal(calls[1].searchParams.has('waypoints'), false)
})

test('잘못된 좌표와 복귀지는 외부 호출 전에 거절', () => {
  assert.throws(() => routeLegs({ points: [a, { lat: null, lng: 127 }] }), { status: 400 })
  assert.throws(() => routeLegs({ points: [a, b, c], roundTrip: true }), { status: 400 })
})

test('키 누락 시 안내하고 외부 호출하지 않음', async () => {
  await assert.rejects(findPreviewRoute({ points: [a, b] }, '', () => assert.fail('호출 금지')), { status: 503 })
})

test('HTTP 200이어도 경로 실패면 거리를 표시하지 않음', async () => {
  await assert.rejects(findPreviewRoute({ points: [a, b] }, 'test-only', async () =>
    new Response(JSON.stringify({ routes: [{ result_code: 104 }] }))), { status: 422 })
})

test('권한 오류 응답에 키나 외부 응답 원문을 노출하지 않음', async () => {
  await assert.rejects(findPreviewRoute({ points: [a, b] }, 'test-only', async () =>
    new Response('sensitive upstream error', { status: 403 })), (error) =>
    error.status === 502 && !error.message.includes('sensitive') && !error.message.includes('test-only'))
})
