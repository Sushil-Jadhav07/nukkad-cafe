import { QUANTITY } from '../lib/recipe.js'
import Icon from './Icon.jsx'

export default function Stepper({ value, onChange, label }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" className="nk-icon-btn" aria-label="One fewer" disabled={value <= QUANTITY.min} onClick={() => onChange(value - 1)}>
        <Icon name="minus" />
      </button>
      <output className="w-9 text-center text-lg font-bold tabular-nums" aria-live="polite">
        {value}
      </output>
      <button type="button" className="nk-icon-btn" aria-label="One more" disabled={value >= QUANTITY.max} onClick={() => onChange(value + 1)}>
        <Icon name="plus" />
      </button>
    </div>
  )
}
