import { useEffect, useRef } from 'react'
import { drinkTitle, recipeSummary } from '../../lib/presentation.js'
import { formatPrice, priceRecipe } from '../../lib/pricing.js'
import { cinematicRecipe } from '../../state/studio.js'

/** Says plainly that the filmed pour is one fixed recipe, before switching to it. */
export default function CinematicPrompt({ open, onAccept, onClose }) {
  const ref = useRef(null)
  const opener = useRef(null)
  const recipe = cinematicRecipe()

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
    <dialog ref={ref} className="nk-prompt" data-lenis-prevent aria-labelledby="cinematic-title" onClose={handleClose}>
      <h2 id="cinematic-title" className="text-2xl leading-tight font-extrabold">
        The cinematic pour is one fixed recipe
      </h2>
      <p className="mt-3">It is filmed footage, so it cannot change to match your mix.</p>
      <p className="mt-3 text-lg font-extrabold">
        {drinkTitle(recipe)} · {formatPrice(priceRecipe(recipe).unit)}
      </p>
      <p className="text-ink">{recipeSummary(recipe).slice(1).join(' · ')}</p>
      <p className="mt-3">Your own mix is kept for Images + code.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          className="nk-btn nk-btn-primary"
          onClick={() => {
            // The control that opened this is about to be replaced.
            opener.current = null
            ref.current.close()
            onAccept()
          }}
        >
          Use cinematic recipe
        </button>
        <button type="button" className="nk-btn nk-btn-quiet" onClick={() => ref.current.close()}>
          Keep my custom mix
        </button>
      </div>
    </dialog>
  )
}
