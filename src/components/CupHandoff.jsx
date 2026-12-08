import { useEffect, useRef, useState } from 'react'
import { asset, getCoffee } from '../lib/catalog.js'
import { SIZE_SCALE, cupBounds, drinkTitle, finalCup } from '../lib/presentation.js'
import { handoffLayout } from '../lib/scene.js'
import { clamp01 } from '../lib/stages.js'
import { useElementSize, useInView, useMediaQuery, useMergedRef, usePinned, useScrollFrame } from '../hooks/index.js'
import { useApp } from '../state/AppContext.jsx'
import { handoffStore, progressStore, serveStore, useStoreValue } from '../state/valueStore.js'
import { PODIUM_TILT } from '../lib/serveFlight.js'
import CupImage from './CupImage.jsx'
import Receipt from './Receipt.jsx'

/**
 * The takeaway cup stands on the podium from the start: the section simply scrolls up with it already in place.
 * (The cup chosen with "Select this one" in the colour wash is carried down to this same spot by serveFlight.js.)
 */
function PodiumCup({ layout }) {
  const { drink: recipe } = useApp()
  const height = layout.cupHeight * SIZE_SCALE[recipe.size]
  const cup = finalCup(recipe)
  const bounds = cupBounds(cup.src)
  const drawn = Math.min(height * 0.97, (height * 0.75 * bounds.contentHeight) / bounds.contentWidth)
  return (
    <>
      <span className="nk-contact" style={{ left: layout.baseX, top: layout.baseY, width: height * 0.72 }} aria-hidden="true" />
      <div className="absolute" style={{ left: layout.baseX, top: layout.baseY }} data-testid="traveller" data-stage="cup">
        <div className="absolute -translate-x-1/2 -translate-y-full">
          {/* Leaning a few degrees from its base, so it looks set down, not placed. */}
          <div style={{ rotate: `${PODIUM_TILT}deg`, transformOrigin: '50% 100%' }}>
            <CupImage src={cup.src} height={drawn} loading="eager" alt={`NUKKAD takeaway cup holding your ${drinkTitle(recipe)}`} />
          </div>
        </div>
      </div>
    </>
  )
}

export default function CupHandoff() {
  const { studio, drink: recipe, dispatch } = useApp()
  const { prepared } = studio
  // The section is always open. Until a drink is being prepared it shows the drink as it stands, finished;
  // while a pour is under way it waits for the pour ("Almost yours.").
  const completed = studio.completed || !prepared
  const section = useRef(null)
  const motionAllowed = usePinned()
  const roomy = useMediaQuery('(min-width: 900px) and (min-height: 720px)')
  const pinned = motionAllowed && roomy
  // A roomy screen keeps cup left and receipt right even when nothing is pinned (reduced motion).
  const side = roomy
  const [watchRef] = useInView('0px')
  const [nearRef, near] = useInView('50% 0px', true)
  const [stageRef, size] = useElementSize()
  const [reveal, setReveal] = useState(0)
  const serving = useStoreValue(serveStore)
  const [present, setPresent] = useState(false)
  const sectionRef = useMergedRef(section, watchRef, nearRef)
  const layout = handoffLayout(size.width || 1, size.height || 1)

  useScrollFrame(
    section,
    (rect, vh) => {
      // The cup leaves the counter only once this stage owns most of the screen.
      setPresent(rect.top < vh * 0.62 && rect.bottom > 0)
      if (!pinned) return
      // The receipt opens once the stage has settled on screen.
      const q = clamp01(-rect.top / Math.max(1, rect.height - vh))
      setReveal(clamp01((q - 0.1) / 0.4))
    },
    true,
  )

  useEffect(() => {
    handoffStore.set(prepared && completed && present)
    return () => handoffStore.set(false)
  }, [prepared, completed, present])

  const finish = () => {
    progressStore.set(1)
    dispatch({ type: 'complete' })
  }
  // While a chosen cup is being served, the stage is simply in its finished state.
  const opened = serving ? 1 : reveal
  const unroll = pinned ? opened : 1
  const coffee = getCoffee(recipe.coffeeId)
  // On narrow screens the title sits above the plate; over the dark arch it cannot be read.
  const titleAbove = !side && layout.stacked

  return (
    <section
      id="handoff"
      aria-labelledby="handoff-title"
      ref={sectionRef}
      className={`relative bg-[#f6dfbd] text-burgundy ${pinned ? 'h-[210svh]' : ''}`}
    >
      <div className={pinned ? 'sticky top-0 h-[100svh] overflow-hidden' : side ? 'relative h-[100svh] overflow-hidden' : 'relative flex flex-col'}>
        <div ref={stageRef} className={side ? 'absolute inset-0' : 'relative h-[78svh] min-h-[460px] overflow-hidden'}>
          {near && (
            <img
              src={asset('assets/backgrounds/05-handoff.webp')}
              alt=""
              className="absolute max-w-none"
              style={{ left: layout.box.x, top: layout.box.y, width: layout.box.width, height: layout.box.height }}
            />
          )}
          {completed && size.width > 0 && (
            <PodiumCup layout={layout} />
          )}
        </div>

        <div
          className={titleAbove ? 'order-first px-5 pt-20 pb-4' : 'absolute top-20 right-[45%]'}
          // Starts just past the photographed arch, wherever the crop puts it.
          style={titleAbove ? undefined : { left: Math.max(20, layout.box.x + layout.box.width * 0.335) }}
        >
          <h2 id="handoff-title" data-focus-target tabIndex={-1} className="nk-title">
            {completed ? 'Yours.' : 'Almost yours.'}
          </h2>
          {completed && (
            <p className="mt-3 max-w-xs text-lg font-semibold text-ink">
              {drinkTitle(recipe)}, in our {finalCup(recipe).kind === 'clear' ? 'clear' : 'takeaway'} cup.
            </p>
          )}
        </div>

        {completed ? (
          <div className={side ? 'absolute top-[4.75rem] right-[6%] bottom-3 flex w-[min(34%,420px)] items-center' : 'relative z-10 mx-auto -mt-6 w-full max-w-[420px] px-4 pb-14'}>
            <div className="relative max-h-full w-full" inert={unroll < 0.98}>
              <div style={{ visibility: unroll > 0 ? 'visible' : 'hidden', clipPath: unroll >= 1 ? 'none' : `inset(-20px -20px ${(1 - unroll) * 100}% -20px)` }}>
                <div className="drop-shadow-[0_18px_28px_rgba(75,32,37,0.22)]">
                  <Receipt />
                </div>
              </div>
              {pinned && unroll > 0 && unroll < 1 && <span className="nk-roll" style={{ top: `${unroll * 100}%` }} aria-hidden="true" />}
            </div>
          </div>
        ) : (
          <div className={side ? 'absolute right-[6%] top-1/3 w-[min(34%,420px)]' : 'relative z-10 mx-auto max-w-[420px] px-5 py-8'}>
            <div className="rounded-3xl bg-paper p-7">
              <p className="text-xl font-extrabold">Your receipt is waiting on the pour.</p>
              <p className="mt-2 text-ink">Finish preparing the {coffee.name} and it arrives here.</p>
              <button type="button" className="nk-btn nk-btn-primary mt-4" onClick={finish}>
                Finish my coffee
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
