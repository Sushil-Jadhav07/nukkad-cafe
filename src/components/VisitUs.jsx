import { useEffect, useRef } from 'react'
import { asset } from '../lib/catalog.js'
import { revealOnce } from '../lib/reveal.js'
import { scrollToId } from '../state/AppContext.jsx'
import Icon from './Icon.jsx'
import Swash from './Swash.jsx'
import './story-visit.css'

const art = (file) => asset(`assets/nukkad-story-visit/${file}`)

/**
 * Visit NUKKAD, a short wide banner (the reference is 1050 x 376): the café at dusk, the title at the left and an
 * ivory card at the right. The photograph is a reconstructed clean plate (the supplied one had text and a card
 * over it). The address, phone and hours are not known, so the card says so and nothing here is invented.
 */
export default function VisitUs() {
  const section = useRef(null)
  useEffect(() => revealOnce(section.current, { threshold: 0.25 }), [])

  return (
    <section id="visit" ref={section} aria-labelledby="visit-title" className="sv-visit">
      <div className="sv-visit-stage">
        <img
          className="sv-visit-photo"
          src={art('visit-background-reconstructed.webp')}
          width="2095"
          height="750"
          loading="lazy"
          decoding="async"
          alt="The NUKKAD café entrance at dusk: warm lamps behind the walnut doors, a burgundy awning, tall palms, and friends talking at pavement tables"
        />
        <div className="sv-visit-title-wrap sv-rise" style={{ '--i': 0 }}>
          <h2 id="visit-title" data-focus-target tabIndex={-1} className="sv-serif sv-visit-title">
            Milte hain,
            <br />
            NUKKAD pe.
          </h2>
          <Swash className="sv-visit-swash" />
        </div>
        <div className="sv-card sv-rise" style={{ '--i': 1 }}>
          <h3 className="sv-serif sv-card-title">
            Your usual
            <br />
            spot.
          </h3>
          <Swash className="sv-card-swash" />
          <p className="sv-card-text">
            Location &amp; timings
            <br />
            coming soon
          </p>
          <button type="button" className="sv-card-btn" onClick={() => scrollToId('arrival', { focus: true })}>
            Explore the café
            <Icon name="arrow" className="sv-card-arrow" />
          </button>
        </div>
      </div>
    </section>
  )
}
