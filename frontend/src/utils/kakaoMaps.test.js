import { test } from 'node:test'
import assert from 'node:assert/strict'
test('지도는 주소 검색 없이 로드되고 실패 후 재시도 가능', async () => {
  const oldWindow = globalThis.window
  const oldDocument = globalThis.document
  let script
  let calls = 0
  globalThis.window = {}
  globalThis.document = {
    createElement: () => ({ remove() {} }),
    head: { append(s) { script = s; calls++ } },
  }
  try {
    const { loadKakaoMaps } = await import('./kakaoMaps.js')
    const failed = loadKakaoMaps('test')
    script.onerror()
    await assert.rejects(failed)
    const first = loadKakaoMaps('test')
    assert.equal(first, loadKakaoMaps('test'))
    window.kakao = { maps: { Map() {}, services: {}, load: (done) => done() } }
    script.onload()
    assert.equal(await first, window.kakao.maps)
    assert.equal(await loadKakaoMaps('test'), window.kakao.maps)
    assert.equal(calls, 2)
  } finally {
    globalThis.window = oldWindow
    globalThis.document = oldDocument
  }
})
