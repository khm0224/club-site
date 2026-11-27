// 첫 페이지 첫 행에 긴급 요청 한 건. 현재 페이지에 있으면 이동하고, 없으면 추가한다.
export function pinUrgentRequest(rows, urgent, page) {
  if (page !== 1 || !urgent) return rows.map(request => ({ request, pinned: false }))
  return [
    { request: urgent, pinned: true },
    ...rows.filter(r => r.shipmentId !== urgent.shipmentId).map(request => ({ request, pinned: false })),
  ]
}
