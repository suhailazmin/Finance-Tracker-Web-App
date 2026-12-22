import { useSyncExternalStore } from 'react'

// Below the app's lg breakpoint, phones and tablets get the bottom tab bar, so the sidebar
// stays out of the way (shadcn's default was 768px)
const query = '(max-width: 1023px)'

function subscribe(notify: () => void) {
  const mql = window.matchMedia(query)
  mql.addEventListener('change', notify)
  return () => mql.removeEventListener('change', notify)
}

export function useIsMobile() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  )
}
