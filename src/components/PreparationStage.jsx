import { useEffect, useRef } from 'react'
import { asset } from '../lib/catalog.js'
import { GLASS } from '../lib/glassGeometry.js'
import { SIZE_SCALE, drinkTitle, recipeSummary } from '../lib/presentation.js'
import { counterLayout } from '../lib/scene.js'
import { buildTimeline, frameState, getSteps, stageLabel } from '../lib/stages.js'
import { useElementSize, useInView, useMergedRef, usePageVisible, usePinned, useReducedMotion } from '../hooks/index.js'
import { scrollToId, useApp } from '../state/AppContext.jsx'
import { handoffStore, progressStore, useStoreValue } from '../state/valueStore.js'
import Icon from './Icon.jsx'
import CinematicPrompt from './prep/CinematicPrompt.jsx'
import FilmedPreparation from './prep/FilmedPreparation.jsx'
import { Controls, Steps } from './prep/controls.jsx'
import ImageGlass, { FRAMES } from './prep/ImageGlass.jsx'
import { usePreparation } from './prep/usePreparation.js'

function ImageStage({ layout, animate }) {
  const { studio } = useApp()
  const progress = useStoreValue(progressStore)
  const view = FRAMES.pour
  const scale = (layout.glassHeight / (GLASS.baseY - GLASS.topY)) * SIZE_SCALE[studio.recipe.size]
  const frame = frameState(studio.recipe, progress)
  return (
    <div
      className="absolute"
      style={{
        width: view.width * scale,
        height: view.height * scale,
        left: layout.baseX - (GLASS.centerX - view.x) * scale,
        top: layout.baseY - (GLASS.baseY - view.y) * scale,
      }}
      data-testid="image-glass"
      data-surface={frame.topLevel.toFixed(3)}
      data-liquid-ml={Math.round(frame.liquidMl)}
      data-stream={frame.stream?.kind ?? ''}
    >
      <ImageGlass
        recipe={studio.recipe}
        progress={progress}
        frame="pour"
        pitcher
        animate={animate}
        className="size-full"
        label={`${drinkTitle(studio.recipe)} being prepared`}
      />
    </div>
  )
}

/** Follows the pour: "All poured." only while the glass is actually full, also after scrolling back up. */
function PrepHeading({ prepared }) {
  const progress = useStoreValue(progressStore)
  const completed = prepared && progress >= 0.999
  return (
    <h2 id="prepare-title" data-focus-target tabIndex={-1} className="text-[clamp(1.9rem,3.6vw,3.2rem)] leading-[0.98] font-extrabold tracking-[-0.03em]">
      {completed ? 'All poured.' : prepared ? 'Coming together.' : 'Your glass is ready.'}
    </h2>
  )
}

/** The visitor's own mix, drawn in code. */
function CustomPreparation() {
  const { studio, drink, dispatch } = useApp()
  const { prepared, mode, session } = studio
  const section = useRef(null)
  const pinned = usePinned()
  const reduced = useReducedMotion()
  const visible = usePageVisible()
  const handoff = useStoreValue(handoffStore)
  const [nearRef, near] = useInView('60% 0px', true)
  const [watchRef, inView] = useInView('0px')
  const [stageRef, size] = useElementSize()
  const controller = usePreparation(section, pinned, { duration: 2200 * getSteps(drink).length + 800 })
  const { play, pause, playing } = controller
  const sectionRef = useMergedRef(section, nearRef)
  const layout = counterLayout(size.width || 1, size.height || 1)
  // Kept in a ref so that a quantity change (which renews `play`) cannot restart the pour.
  const playRef = useRef(play)
  playRef.current = play

  // After Prepare: reduced motion shows the finished glass. Where the section is pinned, the visitor's own scroll
  // pours the drink; only a screen too short to pin plays it through once by itself.
  useEffect(() => {
    if (!prepared) return undefined
    if (reduced) {
      progressStore.set(1)
      return undefined
    }
    if (pinned) return undefined
    const timer = setTimeout(() => playRef.current(), 650)
    return () => clearTimeout(timer)
  }, [prepared, session, reduced, pinned])

  // Nothing plays on a hidden tab or off screen.
  useEffect(() => {
    if (playing && (!visible || !inView)) pause()
  }, [playing, visible, inView, pause])

  const toStage = () => requestAnimationFrame(() => requestAnimationFrame(() => scrollToId('prepare', { focus: true })))

  const prepare = () => {
    dispatch({ type: 'prepare' })
    toStage()
  }

  const tall = prepared && pinned
  const items = buildTimeline(drink).map((stage) => ({ ...stage, ...stageLabel(stage.id, drink) }))

  const heading = <PrepHeading prepared={prepared} />

  return (
    <section
      id="prepare"
      aria-labelledby="prepare-title"
      ref={sectionRef}
      className={`relative bg-burgundy-deep text-cream ${tall ? 'h-[320svh]' : ''}`}
      data-mode={mode}
    >
      <div ref={watchRef} className={`flex h-[100svh] min-h-[640px] flex-col overflow-hidden ${tall ? 'sticky top-0' : 'relative'}`}>
        <div className="relative z-10 max-[899px]:px-4 max-[899px]:pt-[4.75rem] min-[640px]:max-[899px]:px-8 min-[900px]:absolute min-[900px]:top-24 min-[900px]:bottom-28 min-[900px]:left-[4%] min-[900px]:flex min-[900px]:w-[min(40%,460px)] min-[900px]:flex-col min-[900px]:justify-center">
          <div className="min-[900px]:rounded-3xl min-[900px]:bg-burgundy-deep/92 min-[900px]:p-7">
            {heading}
            <p className="mt-2 text-base leading-snug min-[900px]:text-lg">{drinkTitle(drink)}</p>
            <div className="hidden min-[900px]:block">
              <Steps items={items} />
              <p className="mt-4 text-[15px] leading-snug text-cream/90 [@media(max-height:780px)]:hidden">{recipeSummary(drink).slice(1).join(' · ')}</p>
            </div>
          </div>
        </div>

        <div ref={stageRef} className="relative min-h-0 flex-1 overflow-hidden min-[900px]:absolute min-[900px]:inset-0">
          {near && (
            <>
              <img
                src={asset('assets/backgrounds/04-preparation.webp')}
                alt=""
                className="absolute max-w-none"
                style={{ left: layout.box.x, top: layout.box.y, width: layout.box.width, height: layout.box.height }}
                data-testid="counter-plate"
              />
              <div className="nk-scrim-left absolute inset-0" />
              {size.width > 0 && (
                <div className="absolute inset-0 transition-opacity duration-300" style={{ opacity: handoff ? 0 : 1 }} data-testid="prep-glass">
                  <ImageStage layout={layout} animate={inView && visible && !handoff} />
                </div>
              )}
            </>
          )}
        </div>

        <div
          className={`relative z-10 max-[899px]:px-4 max-[899px]:pt-2 max-[899px]:pb-4 min-[640px]:max-[899px]:px-8 min-[900px]:absolute min-[900px]:bottom-6 ${
            prepared
              ? 'max-[899px]:bg-burgundy-deep min-[900px]:right-[4%]'
              : 'bg-burgundy-deep min-[900px]:right-[4%] min-[900px]:left-[4%] min-[900px]:rounded-2xl min-[900px]:bg-burgundy-deep/94 min-[900px]:px-5 min-[900px]:py-3'
          }`}
        >
          <div className="mb-2 min-[900px]:hidden">
            <Steps items={items} compact />
          </div>
          {prepared ? (
            <Controls controller={controller} />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-base">Happy with the recipe? We’ll pour it step by step.</p>
              <button type="button" className="nk-btn nk-btn-light" onClick={prepare}>
                Prepare my coffee
                <Icon name="arrow" className="size-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/** The filmed signature recipe by default; the visitor's own mix once they prepare it. The choice lives in the header. */
export default function PreparationStage() {
  const { studio, dispatch, askCinematic, setAskCinematic } = useApp()

  const acceptCinematic = () => {
    dispatch({ type: 'mode', mode: 'cinematic' })
    requestAnimationFrame(() => requestAnimationFrame(() => scrollToId('prepare', { focus: true })))
  }

  return (
    <>
      {studio.mode === 'cinematic' ? <FilmedPreparation /> : <CustomPreparation />}
      <CinematicPrompt open={askCinematic} onAccept={acceptCinematic} onClose={() => setAskCinematic(false)} />
    </>
  )
}
