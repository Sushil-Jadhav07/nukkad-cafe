import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

export function useMediaQuery(query) {
  const subscribe = useCallback(
    (notify) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}

export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)')

/** Scroll-pinned scenes need motion permission and enough height to hold a whole stage. */
export function usePinned() {
  const reduced = useReducedMotion()
  const tallEnough = useMediaQuery('(min-height: 620px)')
  return !reduced && tallEnough
}

export function usePageVisible() {
  return useSyncExternalStore(
    (notify) => {
      document.addEventListener('visibilitychange', notify)
      return () => document.removeEventListener('visibilitychange', notify)
    },
    () => document.visibilityState === 'visible',
  )
}

export function useElementSize() {
  const [size, setSize] = useState({ width: 0, height: 0 })
  const observer = useRef(null)
  const ref = useCallback((node) => {
    observer.current?.disconnect()
    if (!node) return
    observer.current = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      const next = { width: Math.round(width), height: Math.round(height) }
      setSize((prev) => (prev.width === next.width && prev.height === next.height ? prev : next))
    })
    observer.current.observe(node)
  }, [])
  return [ref, size]
}

/** One stable callback ref feeding several refs; every input must itself be stable. */
export function useMergedRef(...refs) {
  return useCallback((node) => {
    for (const ref of refs) {
      if (typeof ref === 'function') ref(node)
      else ref.current = node
    }
  }, refs) // eslint-disable-line react-hooks/exhaustive-deps
}

export function useInView(rootMargin = '0px', once = false) {
  const [inView, setInView] = useState(false)
  const observer = useRef(null)
  const ref = useCallback(
    (node) => {
      observer.current?.disconnect()
      if (!node) return
      observer.current = new IntersectionObserver(
        (entries, _observer, entry = entries.at(-1)) => {
          setInView(entry.isIntersecting)
          if (once && entry.isIntersecting) observer.current.disconnect()
        },
        { rootMargin },
      )
      observer.current.observe(node)
    },
    [rootMargin, once],
  )
  return [ref, inView]
}

/**
 * Calls back with the section's rectangle on scroll and resize, once per frame,
 * and only while the section is near the viewport.
 */
export function useScrollFrame(ref, callback, enabled = true) {
  const latest = useRef(callback)
  latest.current = callback

  useEffect(() => {
    const node = ref.current
    if (!node || !enabled) return undefined
    let frame = 0
    let near = false
    const run = () => {
      frame = 0
      latest.current(node.getBoundingClientRect(), window.innerHeight)
    }
    const schedule = () => {
      if (near && !frame) frame = requestAnimationFrame(run)
    }
    const observer = new IntersectionObserver(
      (entries, _observer, entry = entries.at(-1)) => {
        near = entry.isIntersecting
        if (!frame) frame = requestAnimationFrame(run)
      },
      { rootMargin: '100% 0px' },
    )
    observer.observe(node)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      cancelAnimationFrame(frame)
    }
  }, [ref, enabled])
}
