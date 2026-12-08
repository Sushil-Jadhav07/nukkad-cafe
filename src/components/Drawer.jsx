import { useEffect, useId, useRef } from 'react'
import Icon from './Icon.jsx'

/**
 * Side panel on a native modal <dialog>: the browser traps focus and handles Escape.
 * Scroll position is held while open and focus returns to the opener.
 */
export default function Drawer({ open, onClose, title, children }) {
  const ref = useRef(null)
  const opener = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (open && !dialog.open) {
      opener.current = document.activeElement
      dialog.showModal()
      document.documentElement.classList.add('nk-locked')
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  const handleClose = () => {
    document.documentElement.classList.remove('nk-locked')
    if (opener.current?.isConnected) opener.current.focus({ preventScroll: true })
    onClose()
  }

  return (
    <dialog
      ref={ref}
      className="nk-drawer"
      // The drawer scrolls on its own; page smoothing must leave its wheel alone.
      data-lenis-prevent
      aria-labelledby={titleId}
      onClose={handleClose}
      onClick={(event) => event.target === ref.current && ref.current.close()}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-4 px-5 pt-5 pb-3 sm:px-7">
          <h2 id={titleId} className="text-3xl font-extrabold tracking-tight text-burgundy">
            {title}
          </h2>
          <button type="button" className="nk-icon-btn" aria-label={`Close ${title.toLowerCase()}`} onClick={() => ref.current.close()}>
            <Icon name="close" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 sm:px-7">{open && children}</div>
      </div>
    </dialog>
  )
}
