import { useId } from 'react'
import { FINISH_LABELS, FOAM_LABELS, MILK_LABELS, SIZE_LABELS, SWEETNESS_LABELS, TEMPERATURE_LABELS, options } from '../../lib/catalog.js'
import { formatPrice } from '../../lib/pricing.js'
import { recipeRows } from '../../lib/orderWindow.js'
import { allowedOptions } from '../../lib/recipe.js'
import Icon from '../Icon.jsx'

const extraOf = (list, id) => {
  const extra = list.find((entry) => entry.id === id)?.extra
  return extra ? `+${formatPrice(extra)}` : null
}

// The choices each group offers, from the customiser's own rules (allowedOptions). Nothing is invented here.
function choicesFor(id, recipe, allowed) {
  switch (id) {
    case 'temperature':
      return ['hot', 'iced'].map((value) => ({ id: value, label: TEMPERATURE_LABELS[value], disabled: !allowed.temperatures.includes(value) }))
    case 'size':
      return allowed.sizes.map((size) => ({ id: size.id, label: `${SIZE_LABELS[size.id]} ${size.ml} ml`, extra: size.extra ? `+${formatPrice(size.extra)}` : null }))
    case 'milk':
      return allowed.milks.map((value) => ({ id: value, label: MILK_LABELS[value], extra: extraOf(options.milks, value) }))
    case 'sweetness':
      return allowed.sweetness.map((value) => ({ id: value, label: SWEETNESS_LABELS[value] }))
    case 'foam':
      return allowed.foams.map((value) => ({ id: value, label: FOAM_LABELS[value], extra: extraOf(options.foam, value) }))
    default:
      return allowed.finishes.map((value) => ({ id: value, label: FINISH_LABELS[value], extra: extraOf(options.finish, value) }))
  }
}

function Group({ row, choices, value, open, onToggle, onChange, note }) {
  const uid = useId()
  return (
    <fieldset className={`ow-group ow-group-${row.id}`} data-open={open ? '' : undefined}>
      <legend className="sr-only">{row.label}</legend>
      <button type="button" className="ow-group-head" aria-expanded={open} aria-controls={`${uid}-panel`} onClick={onToggle}>
        <span className="ow-group-icon">
          <Icon name={row.icon} className="size-6" />
        </span>
        <span className="ow-group-text">
          <span className="ow-group-label">{row.label}</span>
          <span className="ow-group-value">{row.value}</span>
        </span>
        <Icon name="chevron" className="ow-chevron size-5" />
      </button>
      <div id={`${uid}-panel`} className="ow-group-panel" inert={!open}>
        <div className="ow-group-inner">
          {choices.map((choice) => (
            <label key={choice.id} className={`ow-choice ${choice.disabled ? 'ow-choice-off' : ''}`}>
              <input
                type="radio"
                className="sr-only"
                name={`ow-${row.id}`}
                value={choice.id}
                checked={value === choice.id}
                disabled={choice.disabled}
                onChange={() => onChange(choice.id)}
              />
              <span className="ow-radio" aria-hidden="true" />
              <span className="ow-choice-label">{choice.label}</span>
              {choice.extra && <span className="ow-choice-extra">{choice.extra}</span>}
            </label>
          ))}
          {note && <p className="ow-group-note">{note}</p>}
        </div>
      </div>
    </fieldset>
  )
}

export default function OptionGroups({ recipe, coffee, openId, onOpen, onSet }) {
  const allowed = allowedOptions(recipe.coffeeId, recipe.temperature)
  const rows = recipeRows(recipe)
  // The open group must exist for this coffee; otherwise the first one is open.
  const open = rows.some((row) => row.id === openId) ? openId : rows[0].id
  return (
    <div className="ow-groups">
      {rows.map((row) => (
        <Group
          key={row.id}
          row={row}
          choices={choicesFor(row.id, recipe, allowed)}
          value={recipe[row.id]}
          open={open === row.id}
          onToggle={() => onOpen(open === row.id ? null : row.id)}
          onChange={onSet(row.id)}
          note={row.id === 'temperature' && allowed.temperatures.length === 1 ? `${coffee.name} is served ${allowed.temperatures[0]} only.` : null}
        />
      ))}
      {!coffee.milkAllowed && (
        <p className="ow-plain">
          {coffee.recipeFamily === 'espresso'
            ? 'Just the shot: no milk, foam or toppings on an espresso.'
            : 'Black coffee: espresso and water, so no milk, foam or toppings.'}
        </p>
      )}
    </div>
  )
}
