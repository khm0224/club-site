import { test } from 'node:test'
import assert from 'node:assert/strict'
import { notificationKind } from './notificationKind.js'

const k = (role, type, title, shipmentId = 108) => notificationKind(role, { type, title, shipmentId })

test('신고 · 제재 알림은 공지가 아니라 신고 · 제재 화면으로', () => {
  assert.deepEqual([k('DRIVER', 'NOTICE', '경고를 받았어요', null).cat, k('DRIVER', 'NOTICE', '경고를 받았어요', null).to], ['신고 · 제재', '/driver/reports'])
  assert.equal(k('COMPANY', 'NOTICE', '신고가 접수됐어요').to, '/company/reports')
  assert.equal(k('COMPANY', 'NOTICE', '이의 제기 결과가 도착했어요', null).cat, '신고 · 제재')
})

test('기사: 선정 · 완료 · 취소가 각자 맞는 화면으로', () => {
  assert.equal(k('DRIVER', 'APPLICATION_SELECTED', '지원이 선정되었습니다').to, '/driver/applications?status=SELECTED')
  assert.equal(k('DRIVER', 'SHIPMENT_STATUS_CHANGED', '화주가 운송 완료를 확인했습니다').to, '/driver/history?filter=COMPLETED')
  assert.equal(k('DRIVER', 'SHIPMENT_STATUS_CHANGED', '새 배차 요청이 왔습니다').to, '/driver/ongoing')
  assert.equal(k('DRIVER', 'ASSIGNMENT_CANCELLED', '배차가 취소되었습니다').tone, 'bad')
})

test('화주: 운송 상태 변경을 수락 · 취소 · 완료로 나눔', () => {
  assert.equal(k('COMPANY', 'SHIPMENT_STATUS_CHANGED', '기사님이 배차를 수락했습니다').cat, '배차 · 확정')
  assert.equal(k('COMPANY', 'SHIPMENT_STATUS_CHANGED', '기사님이 배차를 거절했습니다').cat, '배차 · 취소')
  assert.equal(k('COMPANY', 'SHIPMENT_STATUS_CHANGED', '운송 요청이 자동 취소되었습니다').cat, '요청 · 취소')
  assert.equal(k('COMPANY', 'NOTICE', '기사를 기다리는 요청이 있어요').to, '/company/requests/108')
})
