import { cupBounds } from '../lib/presentation.js'

/** A cup photo cropped to its opaque bounds, so cups sit on a common baseline. */
export default function CupImage({ src, height, alt = '', className = '', loading = 'lazy' }) {
  const bounds = cupBounds(src)
  const scale = height / bounds.contentHeight
  return (
    <span className={`relative block ${className}`} style={{ width: bounds.contentWidth * scale, height }}>
      <img
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        draggable="false"
        className="absolute max-w-none"
        style={{
          width: bounds.width * scale,
          height: bounds.height * scale,
          left: -bounds.left * scale,
          top: -bounds.top * scale,
        }}
      />
    </span>
  )
}
