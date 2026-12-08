// Paths from the supplied assets/ui icons, inlined so they take the text colour.
const PATHS = {
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  bag: 'M5 7h14l2 14H3ZM9 7V5a3 3 0 0 1 6 0v2',
  check: 'm5 12 4 4L19 6',
  close: 'm6 6 12 12M6 18 18 6',
  minus: 'M5 12h14',
  plus: 'M12 5v14M5 12h14',
  reset: 'M5 8a8 8 0 1 1-1 8M5 3v5h5',
  play: 'M8 5.5v13l11-6.5Z',
  pause: 'M8 5v14M16 5v14',
  cold: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9',
  drop: 'M12 3.5c3.5 4.2 6 7.4 6 10.5a6 6 0 0 1-12 0c0-3.1 2.5-6.3 6-10.5Z',
  cup: 'M6 4h12l-1.6 16H7.6ZM6.5 9h11',
  foam: 'M5 15a3 3 0 0 1 1.5-5.6 4 4 0 0 1 7.6-1.9A3.5 3.5 0 0 1 19 10.7 2.8 2.8 0 0 1 18 15ZM6 19h12',
  heat: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4',
  sugar: 'M5 9l7-4 7 4v8l-7 4-7-4ZM5 9l7 4 7-4M12 13v8',
  swirl: 'M4 17c2.5-9 13.5-9 16 0M8 17c1.4-4 6.6-4 8 0',
  chevron: 'm6 9 6 6 6-6',
  menu: 'M4 8h16M4 16h16',
}

export default function Icon({ name, className = 'size-5' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
