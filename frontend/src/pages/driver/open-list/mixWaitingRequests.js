// 일반 목록의 순서·개수는 유지하고, 첫 페이지에만 최대 3건 추가한다.
export function mixWaitingRequests(rows, candidates, page, pageIds = rows.map(r => r.shipmentId)) {
  const seen = new Set(pageIds)
  const extras = page === 1 ? candidates.filter(r => {
    if (seen.has(r.shipmentId)) return false
    seen.add(r.shipmentId)
    return true
  }).slice(0, 3) : []
  const result = []
  let next = 0
  rows.forEach((request, index) => {
    result.push({ request, promoted: false })
    if ((index + 1) % 3 === 0 && next < extras.length) {
      result.push({ request: extras[next++], promoted: true })
    }
  })
  while (next < extras.length) result.push({ request: extras[next++], promoted: true })
  return result
}
