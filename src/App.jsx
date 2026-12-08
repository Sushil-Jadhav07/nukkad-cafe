import { useEffect } from 'react'
import BagDrawer from './components/BagDrawer.jsx'
import Closing from './components/Closing.jsx'
import MenuGallery from './components/MenuGallery.jsx'
import OurStory from './components/OurStory.jsx'
import VisitUs from './components/VisitUs.jsx'
import CoffeeWash from './components/CoffeeWash.jsx'
import CupHandoff from './components/CupHandoff.jsx'
import Header from './components/Header.jsx'
import HeroScrollSequence from './components/hero/HeroScrollSequence.jsx'
import PreparationStage from './components/PreparationStage.jsx'
import RecipeCustomizer from './components/RecipeCustomizer.jsx'
import { useReducedMotion } from './hooks/index.js'
import { startSmoothScroll } from './lib/smoothScroll.js'
import { AppProvider, scrollToId } from './state/AppContext.jsx'

export default function App() {
  const reduced = useReducedMotion()
  useEffect(() => (reduced ? undefined : startSmoothScroll()), [reduced])

  return (
    <AppProvider>
      <a
        href="#make"
        className="nk-skip-link"
        onClick={(event) => {
          event.preventDefault()
          scrollToId('make', { focus: true })
        }}
      >
        Skip to make your coffee
      </a>
      <Header />
      <main>
        <HeroScrollSequence />
        <RecipeCustomizer />
        <PreparationStage />
        <CoffeeWash />
        <CupHandoff />
        <MenuGallery />
        <OurStory />
        <VisitUs />
        <Closing />
      </main>
      <BagDrawer />
    </AppProvider>
  )
}
