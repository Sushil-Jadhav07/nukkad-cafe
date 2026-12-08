/**
 * A small, bounded store of decoded frames.
 * `want()` replaces the queue, so the newest request always goes first and loads that are no
 * longer needed are cancelled. A load that finishes late is thrown away, never stored.
 * With `keepWithin`, a moving target does not cancel loads that close behind it, because they
 * are nearly done and cancelling them on every scroll step means nothing ever arrives. Only a
 * jump (`want(list, current, true)`) drops everything that is no longer listed.
 */
export function createFrameCache({ load, dispose = () => {}, concurrency = 4, capacity = 24, keepWithin, onChange = () => {} }) {
  const frames = new Map()
  const pending = new Map()
  const failures = new Map()
  let wanted = []
  let target = 0
  let held = null
  let alive = true

  const gaveUp = (index) => (failures.get(index) ?? 0) >= 2

  function evict() {
    while (frames.size > capacity) {
      const rank = (index) => {
        const place = wanted.indexOf(index)
        return place < 0 ? 100000 + Math.abs(index - target) : place
      }
      let worst = null
      for (const index of frames.keys()) {
        if (index !== held && (worst === null || rank(index) > rank(worst))) worst = index
      }
      if (worst === null) return
      dispose(frames.get(worst))
      frames.delete(worst)
    }
  }

  function start(index) {
    const controller = new AbortController()
    pending.set(index, controller)
    load(index, controller.signal).then(
      (frame) => {
        if (!alive || pending.get(index) !== controller) return dispose(frame)
        pending.delete(index)
        failures.delete(index)
        frames.set(index, frame)
        evict()
        onChange()
        pump()
      },
      () => {
        if (!alive || pending.get(index) !== controller) return
        pending.delete(index)
        failures.set(index, (failures.get(index) ?? 0) + 1)
        onChange()
        pump()
      },
    )
  }

  function pump() {
    for (const index of wanted) {
      if (!alive || pending.size >= concurrency) return
      if (!frames.has(index) && !pending.has(index) && !gaveUp(index)) start(index)
    }
  }

  function drop(index) {
    pending.get(index).abort()
    pending.delete(index)
  }

  function cancel(keep) {
    for (const index of [...pending.keys()]) {
      if (!keep.includes(index)) drop(index)
    }
  }

  return {
    want(list, current = list[0], jumped = false) {
      target = current
      wanted = list.slice(0, capacity)
      if (keepWithin !== undefined && wanted.length && !jumped) {
        cancel([...wanted, ...[...pending.keys()].filter((index) => Math.abs(index - target) <= keepWithin)])
      } else {
        cancel(wanted)
        // The frame on screen must not wait behind look-ahead loads.
        if (!frames.has(target) && !pending.has(target) && pending.size >= concurrency) {
          cancel(wanted.slice(0, concurrency - 1))
        }
      }
      evict()
      pump()
    },
    get: (index) => frames.get(index),
    /** The decoded frame closest to `index`, or null. */
    nearest(index, allow = () => true) {
      let best = null
      for (const key of frames.keys()) {
        if (!allow(key)) continue
        if (best === null || Math.abs(key - index) < Math.abs(best - index)) best = key
      }
      return best
    },
    hold(index) {
      held = index
    },
    failed: gaveUp,
    retry() {
      failures.clear()
      pump()
    },
    /** Drop everything except the frame on screen, e.g. when a sharper size is needed. */
    reset() {
      cancel([])
      for (const [index, frame] of frames) {
        if (index !== held) {
          dispose(frame)
          frames.delete(index)
        }
      }
      pump()
    },
    setCapacity(next) {
      capacity = next
      evict()
    },
    stats: () => ({ cached: frames.size, pending: pending.size, capacity }),
    destroy() {
      alive = false
      cancel([])
      frames.forEach(dispose)
      frames.clear()
      wanted = []
    },
  }
}
