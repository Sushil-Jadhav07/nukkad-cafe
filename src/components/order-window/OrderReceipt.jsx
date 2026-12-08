import { formatPrice } from '../../lib/pricing.js'
import { recipeRows } from '../../lib/orderWindow.js'
import Icon from '../Icon.jsx'

// A blank cream paper with a serrated bottom (CSS clip-path), a brass clip (SVG) and live text. It is the
// recipe so far, not an order: nothing has been paid for or placed.
function Clip() {
  return (
    <svg className="ow-clip" viewBox="0 0 64 48" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ow-brass" x1="0" x2="1">
          <stop offset="0" stopColor="#8a5f22" />
          <stop offset="0.35" stopColor="#ecd083" />
          <stop offset="0.7" stopColor="#b98a35" />
          <stop offset="1" stopColor="#7a5119" />
        </linearGradient>
      </defs>
      <path d="M25 22V12a7 7 0 0 1 14 0v10" fill="none" stroke="url(#ow-brass)" strokeWidth="3.5" strokeLinecap="round" />
      <rect x="6" y="20" width="52" height="24" rx="5" fill="url(#ow-brass)" />
      <path d="M10 27h44" stroke="#fff3c9" strokeOpacity=".6" strokeWidth="2" strokeLinecap="round" />
      <path d="M10 37h44" stroke="#5b3a10" strokeOpacity=".35" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export default function OrderReceipt({ recipe, coffeeName, price, pending, prepared, onPrepare }) {
  const rows = recipeRows(recipe)
  return (
    <aside className="ow-receipt" aria-label="Your coffee so far">
      <Clip />
      <div className="ow-paper">
        <div className="ow-receipt-body" key={recipe.coffeeId}>
          <h3 className="ow-receipt-name">{coffeeName}</h3>
          <p className="ow-receipt-kicker">Your coffee</p>
          <dl className="ow-rows">
            {rows.map((row) => (
              <div key={row.id} className="ow-row">
                <dt>
                  <Icon name={row.icon} className="size-4" />
                  {row.label}
                </dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
          <div className="ow-total">
            <span>Price</span>
            <strong data-testid="unit-price">{formatPrice(price.unit)}</strong>
          </div>
          <p className="ow-receipt-note" aria-live="polite">
            {price.extrasTotal ? `${formatPrice(price.base)} base + ${formatPrice(price.extrasTotal)} extras` : 'Base price, no extras'}
          </p>
        </div>
        <button type="button" className="ow-prepare" onClick={onPrepare} disabled={pending}>
          <span>{prepared ? 'See it being made' : 'Prepare my coffee'}</span>
          <Icon name="arrow" className="size-4 rotate-90" />
        </button>
        <p className="ow-receipt-fine">Recipe summary, not an order. Demo prices.</p>
      </div>
    </aside>
  )
}
