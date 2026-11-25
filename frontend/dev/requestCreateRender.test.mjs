import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import react from '@vitejs/plugin-react'
import { createServer } from 'vite'

let server
let Page
before(async () => {
  server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false,
    cacheDir: 'node_modules/.vite-request-render-test',
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    appType: 'custom',
  })
  Page = (await server.ssrLoadModule('/src/pages/company/RequestCreatePage.jsx')).default
})
after(async () => { await server?.close() })

function render(state) {
  return renderToString(React.createElement(MemoryRouter, {
    initialEntries: [{ pathname: '/company/requests/new', state }],
  }, React.createElement(Routes, null,
    React.createElement(Route, { element: React.createElement(Outlet, {
      context: { me: { verificationStatus: 'APPROVED', phoneVerified: true } },
    }) }, React.createElement(Route, {
      path: '/company/requests/new', element: React.createElement(Page),
    })),
  )))
}

test('새 운송 요청 폼을 실제 렌더링할 때 초기화 순서 오류 없이 모든 단계를 표시한다', () => {
  const html = render()
  assert.match(html, /운송 요청/)
  assert.match(html, /기사 · 회사 차량/)
  assert.match(html, /확인 · 등록/)
})

test('회사 차량을 제공했던 요청을 복사해도 반납 계산 전에 제공 대수를 초기화한다', () => {
  const html = render({ copy: { vehicleProvisionType: 'COMPANY_PROVIDED', cargoQuantity: 2, cargoWeightKg: 100 } })
  assert.match(html, /운송 요청/)
  assert.match(html, /기사 · 회사 차량/)
})
