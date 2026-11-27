import { useEffect, useState } from 'react'
import { bannerStorageKey, dismissBanner, isBannerDismissed, RESET_BANNER_ON_REFRESH } from './urgentBannerDismissal'

const storage = {
  getItem: key => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
}

export function useUrgentBanner(userId, page) {
  const [entry, setEntry] = useState(null)
  // 진입 시점에만 만료를 확인한다. 읽는 도중 시간이 지났다고 배너가 튀어나오지 않는다.
  useEffect(() => {
    setEntry({ userId, page, hidden: page !== 1 || (!RESET_BANNER_ON_REFRESH && isBannerDismissed(storage, userId)) })
    if (RESET_BANNER_ON_REFRESH || userId == null || page !== 1) return
    const onStorage = event => {
      if (event.key === bannerStorageKey(userId) && isBannerDismissed(storage, userId)) {
        setEntry({ userId, page, hidden: true })
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [userId, page])

  return {
    visible: userId != null && page === 1 && entry?.userId === userId && entry?.page === page && !entry.hidden,
    dismiss: () => {
      if (!RESET_BANNER_ON_REFRESH) dismissBanner(storage, userId)
      setEntry({ userId, page, hidden: true })
    },
  }
}
