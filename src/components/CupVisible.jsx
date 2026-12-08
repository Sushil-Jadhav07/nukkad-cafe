/**
 * A cup picture cropped to its visible shape, so cups of different pictures stand on a common
 * baseline at the height asked for. `cup` is a slide's `cup` from lib/paperCup.js.
 */
export default function CupVisible({ cup, height, alt = '' }) {
  return (
    <span className="relative block" style={{ width: height * cup.aspect, height }}>
      <img
        src={cup.src}
        width={cup.naturalWidth}
        height={cup.naturalHeight}
        alt={alt}
        decoding="async"
        draggable="false"
        className="absolute max-w-none"
        style={{ width: `${cup.imgWidth}%`, height: `${cup.imgHeight}%`, left: `${cup.imgLeft}%`, top: `${cup.imgTop}%` }}
      />
    </span>
  )
}
