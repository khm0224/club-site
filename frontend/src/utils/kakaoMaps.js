let pending

// SDK loading is independent of address lookup: copied DB coordinates need no geocoding.
export function loadKakaoMaps(key = import.meta.env?.VITE_KAKAO_MAP_APP_KEY) {
  if (window.kakao?.maps?.Map && window.kakao.maps.services) return Promise.resolve(window.kakao.maps)
  if (pending) return pending
  if (!key) return Promise.reject(new Error('카카오 지도 JavaScript 키를 설정해 주세요.'))
  pending = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const timer = setTimeout(() => fail(), 15000)
    const fail = () => {
      clearTimeout(timer)
      script.remove()
      reject(new Error('카카오 지도를 불러오지 못했어요. 지도 키와 허용 도메인을 확인해 주세요.'))
    }
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&autoload=false&libraries=services`
    script.onload = () => {
      if (!window.kakao?.maps?.load) return fail()
      window.kakao.maps.load(() => {
        if (!window.kakao?.maps?.Map || !window.kakao.maps.services) return fail()
        clearTimeout(timer)
        resolve(window.kakao.maps)
      })
    }
    script.onerror = fail
    document.head.append(script)
  }).catch((error) => { pending = undefined; throw error })
  return pending
}
