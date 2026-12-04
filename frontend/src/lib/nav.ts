import { useEffect, useSyncExternalStore } from 'react'

/**
 * A tiny history router: the site has a handful of fixed pages, so a path
 * string and a <Link> are all it needs. Django serves index.html for these
 * paths in production (see backend/config/urls.py).
 */

const EVENT = 'corridor:navigate'

function subscribe(cb: () => void) {
  window.addEventListener('popstate', cb)
  window.addEventListener(EVENT, cb)
  return () => {
    window.removeEventListener('popstate', cb)
    window.removeEventListener(EVENT, cb)
  }
}

export function usePath(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname)
}

export function navigate(to: string) {
  const url = new URL(to, window.location.href)
  if (url.pathname + url.hash === window.location.pathname + window.location.hash) return
  window.history.pushState(null, '', url.pathname + url.search + url.hash)
  window.dispatchEvent(new Event(EVENT))
  if (url.hash) {
    requestAnimationFrame(() => document.getElementById(url.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }))
  } else {
    window.scrollTo(0, 0)
  }
}

/** Set the document title for a page. */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = title
  }, [title])
}
