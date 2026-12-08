import { useCallback, useEffect, useRef, useState } from 'react'
import { clamp01 } from '../../lib/stages.js'
import { useScrollFrame } from '../../hooks/index.js'
import { useApp } from '../../state/AppContext.jsx'
import { progressStore } from '../../state/valueStore.js'
import { settleScroll } from '../../lib/smoothScroll.js'

const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']

/**
 * One progress value, driven by scroll, the range control or Play.
 * While the stage is pinned, the scroll position is kept in step with it.
 * `duration` is how long Play takes.
 */
export function usePreparation(section, pinned, { duration }) {
  const { studio, dispatch } = useApp()
  const { prepared, session } = studio
  const [playing, setPlaying] = useState(false)
  const frame = useRef(0)

  const seek = useCallback(
    (value) => {
      const p = clamp01(value)
      progressStore.set(p)
      const node = section.current
      if (!pinned || !node) return
      const rect = node.getBoundingClientRect()
      const length = rect.height - window.innerHeight
      // Only when the stage is on screen: never yank the page from somewhere else.
      if (length > 0 && rect.top < window.innerHeight * 0.5 && rect.bottom > window.innerHeight * 0.5) {
        settleScroll()
        window.scrollTo({ top: window.scrollY + rect.top + p * length, behavior: 'instant' })
      }
    },
    [pinned, section],
  )

  const pause = useCallback(() => {
    cancelAnimationFrame(frame.current)
    setPlaying(false)
  }, [])

  const play = useCallback(() => {
    cancelAnimationFrame(frame.current)
    if (progressStore.get() >= 0.999) seek(0)
    setPlaying(true)
    let last = performance.now()
    const tick = (now) => {
      // Capped delta, so returning to a hidden tab does not jump ahead.
      const next = progressStore.get() + Math.min(now - last, 60) / duration
      last = now
      seek(next)
      if (next < 1) frame.current = requestAnimationFrame(tick)
      else setPlaying(false)
    }
    frame.current = requestAnimationFrame(tick)
  }, [duration, seek])

  // Any manual scroll takes over from Play.
  useEffect(() => {
    if (!playing) return undefined
    const onKey = (event) => SCROLL_KEYS.includes(event.key) && event.target.type !== 'range' && pause()
    window.addEventListener('wheel', pause, { passive: true })
    window.addEventListener('touchmove', pause, { passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('wheel', pause)
      window.removeEventListener('touchmove', pause)
      window.removeEventListener('keydown', onKey)
    }
  }, [playing, pause])

  useEffect(() => pause, [session, pause])

  useScrollFrame(
    section,
    (rect, vh) => {
      const length = rect.height - vh
      // Ignore jumps that leave the whole section behind.
      if (length <= 0 || rect.bottom < 0 || rect.top > vh) return
      progressStore.set(clamp01(-rect.top / length))
    },
    pinned && prepared,
  )

  useEffect(() => {
    if (!prepared) return undefined
    const check = () => progressStore.get() >= 0.999 && dispatch({ type: 'complete' })
    check()
    return progressStore.subscribe(check)
  }, [prepared, session, dispatch])

  return { playing, play, pause, seek }
}
