import { useEffect, useId, useRef, useState } from 'react'
import { videoAvailability } from '../lib/presentation.js'
import { scrollToId, useApp } from '../state/AppContext.jsx'
import Icon from './Icon.jsx'
import './prep-mode-menu.css'

/**
 * The header's "Preparation" choice: how the Preparation section is shown. Cinematic is the filmed recipe (it asks
 * first, because it is one fixed recipe); Images + code is the visitor's own mix drawn in code. The choice lives
 * here so the section itself stays clean.
 */
export default function PrepModeMenu() {
  const { studio, dispatch, setAskCinematic } = useApp()
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const trigger = useRef(null)
  const panelId = useId()
  const video = videoAvailability()

  const modes = [
    { id: 'cinematic', label: 'Cinematic', note: video.available ? 'Filmed pour of our signature recipe' : 'Video, coming soon', disabled: !video.available },
    { id: 'image', label: 'Images + code', note: 'Your own mix, drawn live' },
  ]
  const current = studio.mode === 'cinematic' ? 'cinematic' : 'image'

  // Closes on a press outside, on Escape (focus goes back to the button) and when focus leaves the menu.
  useEffect(() => {
    if (!open) return undefined
    const away = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false)
    }
    const key = (event) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  useEffect(() => {
    if (open) root.current?.querySelector('input:checked')?.focus({ preventScroll: true })
  }, [open])

  const choose = (id) => {
    setOpen(false)
    if (id === current) return
    if (id === 'cinematic') {
      // The filmed drink is a different recipe, so it is explained and agreed to first.
      setAskCinematic(true)
      return
    }
    dispatch({ type: 'mode', mode: 'image' })
    // The pinned film collapses; bring the stage back only when the visitor is looking at it.
    const rect = document.getElementById('prepare')?.getBoundingClientRect()
    if (rect && rect.top < window.innerHeight && rect.bottom > 0) {
      requestAnimationFrame(() => requestAnimationFrame(() => scrollToId('prepare', { focus: true })))
    }
  }

  return (
    <div className="pm" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="nk-nav-link pm-trigger"
        aria-expanded={open}
        aria-controls={panelId}
        title="Preparation view"
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="play" className="size-4 sm:hidden" />
        <span className="max-sm:sr-only">Preparation</span>
        <Icon name="chevron" className="pm-chevron hidden size-4 sm:block" />
      </button>
      <div id={panelId} className="pm-panel" data-open={open || undefined}>
        <fieldset>
          <legend className="pm-legend">Preparation view</legend>
          {modes.map((mode) => (
            <label key={mode.id} className={`pm-option ${mode.disabled ? 'pm-off' : ''}`}>
              <input
                type="radio"
                className="sr-only"
                name="prep-mode"
                value={mode.id}
                checked={current === mode.id}
                disabled={mode.disabled}
                tabIndex={open ? undefined : -1}
                onChange={() => choose(mode.id)}
                onClick={() => current === mode.id && setOpen(false)}
              />
              <span className="pm-mark" aria-hidden="true">{current === mode.id && <Icon name="check" className="size-3.5" />}</span>
              <span className="pm-text">
                <span className="pm-label">{mode.label}</span>
                <span className="pm-note">{mode.note}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </div>
    </div>
  )
}
