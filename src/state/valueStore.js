import { useSyncExternalStore } from 'react'

// Values that change every scroll frame live here, so only their readers re-render.
function createValueStore(initial) {
  let value = initial
  const listeners = new Set()
  return {
    get: () => value,
    set(next) {
      if (Object.is(next, value)) return
      value = next
      listeners.forEach((listener) => listener())
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const progressStore = createValueStore(0)
// True while the finished drink is being carried to the podium, so it is never on screen twice.
export const handoffStore = createValueStore(false)

// True from "Select this one" until the visitor scrolls away from where the cup landed: the hand-off
// then shows the finished state (cup on the podium, receipt open) whatever the scroll position says.
export const serveStore = createValueStore(false)

export const useStoreValue = (store) => useSyncExternalStore(store.subscribe, store.get)
