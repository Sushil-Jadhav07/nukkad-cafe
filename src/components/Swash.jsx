/** A hand-drawn double underline, as in the approved Story and Visit references. */
export default function Swash({ className = '' }) {
  return (
    <svg className={`sv-swash ${className}`} viewBox="0 0 130 26" aria-hidden="true" focusable="false">
      <path d="M2 21C34 14 82 6 126 3" />
      <path d="M38 24C64 20 88 15 108 12" />
    </svg>
  )
}
