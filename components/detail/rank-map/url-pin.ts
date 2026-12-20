'use client'

import { useQueryState } from 'nuqs'
import { useEffect } from 'react'

/**
 * Who a rank map pins by clicking a tick, kept in the URL under `key`; a
 * click anywhere but the ticks and the pinned name releases it.
 */
export function useUrlPin(key: string) {
  const [pinned, setPinned] = useQueryState(key, { history: 'push', scroll: false })

  useEffect(() => {
    if (!pinned) {
      return
    }

    function release(e: globalThis.MouseEvent) {
      if (!(e.target as Element).closest('[data-keeps-pin]')) {
        void setPinned(null)
      }
    }

    document.addEventListener('click', release)

    return () => document.removeEventListener('click', release)
  }, [pinned, setPinned])

  // Skips a pin that changes nothing, so it adds no history entry.
  const pin = (id: string | null) => id !== pinned && void setPinned(id)

  return [pinned, pin] as const
}
