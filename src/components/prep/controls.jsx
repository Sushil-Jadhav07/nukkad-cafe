import { scrollToId, useApp } from '../../state/AppContext.jsx'
import { progressStore, useStoreValue } from '../../state/valueStore.js'
import Icon from '../Icon.jsx'

export function Steps({ items, compact }) {
  const { studio } = useApp()
  const progress = useStoreValue(progressStore)
  const state = (stage) => {
    if (!studio.prepared) return 'waiting'
    if (progress >= stage.end - 1e-4) return 'done'
    return progress > stage.start ? 'now' : 'waiting'
  }
  return (
    <ol className={compact ? 'nk-steps-compact flex flex-wrap justify-center gap-1.5' : 'mt-5 flex flex-col gap-1.5'} aria-label="Preparation steps">
      {items.map((stage) => {
        const status = state(stage)
        return (
          <li key={stage.id} className={`nk-step nk-step-${status}`} data-step={stage.id} data-status={status} aria-current={status === 'now' ? 'step' : undefined}>
            <span className="nk-step-mark">{status === 'done' && <Icon name="check" className="size-3.5" />}</span>
            <span className="font-bold">{stage.title}</span>
            {!compact && <span className="ml-auto pl-3 text-sm tabular-nums">{stage.detail}</span>}
            <span className="sr-only">, {status === 'now' ? 'in progress' : status === 'done' ? 'done' : 'to come'}</span>
          </li>
        )
      })}
    </ol>
  )
}

/** No play or pause and no bar: the page's own scroll pours the drink. Just the way to skip ahead. */
export function Controls({ controller }) {
  const { studio } = useApp()
  const progress = useStoreValue(progressStore)
  const done = progress >= 0.999
  return (
    <div className="flex justify-center min-[900px]:justify-end">
      {done ? (
        <button type="button" className="nk-btn nk-btn-light shadow-[0_8px_24px_rgb(20_6_8/0.35)]" onClick={() => scrollToId('handoff', { focus: true })}>
          See my cup
          <Icon name="arrow" className="size-4" />
        </button>
      ) : (
        <button
          type="button"
          className="nk-btn nk-btn-light shadow-[0_8px_24px_rgb(20_6_8/0.35)]"
          disabled={!studio.prepared}
          onClick={() => {
            controller.pause()
            controller.seek(1)
          }}
        >
          Skip to the end
          <Icon name="arrow" className="size-4" />
        </button>
      )}
    </div>
  )
}
