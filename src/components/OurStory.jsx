import { useEffect, useRef } from 'react'
import { asset } from '../lib/catalog.js'
import { revealOnce } from '../lib/reveal.js'
import Swash from './Swash.jsx'
import './story-visit.css'

const art = (file) => asset(`assets/nukkad-story-visit/${file}`)

/**
 * Our Story, laid out like the approved reference: three-line heading and copy on the left, a tall storefront
 * photograph in the middle and the barista on the right, 29px lower (at the reference's size). The two photographs
 * are the reference's own crops at their native size (392x450 and 255x386), square-cornered and not cropped again.
 * The burgundy map patch sits at the lower left, faded into the same burgundy.
 */
export default function OurStory() {
  const section = useRef(null)
  useEffect(() => revealOnce(section.current), [])

  return (
    <section id="story" ref={section} aria-labelledby="story-title" className="sv-story">
      <div className="sv-story-box">
        <img className="sv-map" src={art('story-map-background-exact.webp')} width="363" height="144" alt="" aria-hidden="true" loading="lazy" decoding="async" />
        <div className="sv-story-copy sv-reveal" style={{ '--i': 0 }}>
          <h2 id="story-title" data-focus-target tabIndex={-1} className="sv-serif sv-story-title">
            Big city.
            <br />
            Your little
            <br />
            corner.
          </h2>
          <p className="sv-story-text">Coffee, conversations, and a corner to call your own.</p>
          <Swash className="sv-story-swash" />
        </div>
        <figure className="sv-photo sv-exterior sv-reveal" style={{ '--i': 1 }}>
          <img
            src={art('story-exterior-exact.webp')}
            width="392"
            height="450"
            loading="lazy"
            decoding="async"
            alt="The NUKKAD Coffee House corner café: cream stone, a balcony with pink bougainvillea, a burgundy awning and tables on the pavement"
          />
        </figure>
        <figure className="sv-photo sv-barista sv-reveal" style={{ '--i': 2 }}>
          <img
            src={art('story-barista-exact.webp')}
            width="255"
            height="386"
            loading="lazy"
            decoding="async"
            alt="A barista in a burgundy NUKKAD apron pouring steamed milk from a steel pitcher into a latte with a rosetta on top"
          />
        </figure>
      </div>
    </section>
  )
}
