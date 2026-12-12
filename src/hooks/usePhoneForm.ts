import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

// On phones a page shows its list first and folds its form away until asked for; computers always
// show the form. The address says whether it's open (e.g. /accounts#add), so Back closes it and a
// link can open it. Each opening brings the form into view and focuses its first field.
//
// hash: the form's id with a leading #, e.g. '#add'
// focus: which field to focus when it opens (a CSS selector inside the form)
export function usePhoneForm(hash: `#${string}`, focus = 'input:not([type=hidden]), select') {
  const location = useLocation()
  const navigate = useNavigate()
  const open = location.hash === hash

  // every tap is a new location.key, so tapping again scrolls back to it
  useEffect(() => {
    if (!open) return
    const form = document.getElementById(hash.slice(1))
    form?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    form?.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true })
  }, [open, location.key, hash, focus])

  return {
    open,
    show: () => navigate({ pathname: location.pathname, search: location.search, hash }),
    // drop the hash (keeping any filters), so the next tap opens it again
    hide: () => navigate({ pathname: location.pathname, search: location.search }, { replace: true }),
  }
}
