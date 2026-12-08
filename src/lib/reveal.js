// Reveal-once for the Our Story and Visit sections. Nothing here sets React state: one observer per section marks
// it `data-in` the first time it comes into view (at once with reduced motion), and CSS does the rest.

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Marks `node` with data-in the first time it comes into view. Returns the cleanup function. */
export function revealOnce(node, { threshold = 0.18 } = {}) {
  if (reducedMotion() || typeof IntersectionObserver === 'undefined') {
    node.dataset.in = ''
    return () => {}
  }
  const observer = new IntersectionObserver(
    (entries, _observer, entry = entries.at(-1)) => {
      if (!entry.isIntersecting) return
      node.dataset.in = ''
      observer.disconnect()
    },
    { threshold },
  )
  observer.observe(node)
  return () => observer.disconnect()
}
