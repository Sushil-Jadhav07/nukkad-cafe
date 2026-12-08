import { WINDOW, cupPlacement, windowAsset } from '../../lib/orderWindow.js'

/**
 * The window itself. The square is the parent; the master picture (with its own lettering) fills it and the
 * aperture is a fixed share of that square, so it scales with the picture at every width. The cup stands inside
 * the aperture and is independent of the shutter, which is a separate layer that moves as one rigid piece.
 */
export default function WindowStage({ coffeeId, coffeeName, shutterRef, children }) {
  const { aperture, master, shutter } = WINDOW
  const place = cupPlacement(coffeeId)
  const pct = (value) => `${value * 100}%`
  // The shutter picture has transparent margins; it is drawn a little larger so its opaque panel fills the aperture.
  const panel = {
    left: (shutter.left / shutter.width) * 1,
    top: (shutter.top / shutter.height) * 1,
    right: shutter.right / shutter.width,
    bottom: shutter.bottom / shutter.height,
  }
  const scaleX = 1 / (panel.right - panel.left)
  const scaleY = 1 / (panel.bottom - panel.top)
  return (
    <div className="ow-stage">
      <div className="ow-window">
        <img
          className="ow-master"
          src={windowAsset(master.file)}
          width={master.width}
          height={master.height}
          alt=""
          decoding="async"
          loading="lazy"
        />
        <div
          className="ow-aperture"
          style={{ left: pct(aperture.left), top: pct(aperture.top), width: pct(aperture.width), height: pct(aperture.height) }}
        >
          <span className="ow-contact" aria-hidden="true" style={{ width: place.shadow.width, bottom: place.shadow.bottom }} />
          <img
            className="ow-cup"
            src={place.src}
            width={place.width}
            height={place.height}
            alt={`${coffeeName} in a NUKKAD cup`}
            decoding="async"
            draggable="false"
            style={place.style}
          />
          <div ref={shutterRef} className="ow-shutter" aria-hidden="true">
            <img
              src={windowAsset(shutter.file)}
              width={shutter.width}
              height={shutter.height}
              alt=""
              decoding="async"
              draggable="false"
              style={{
                left: pct(-panel.left * scaleX),
                top: pct(-panel.top * scaleY),
                width: pct(scaleX),
                height: pct(scaleY),
              }}
            />
          </div>
        </div>
      </div>
      {children}
    </div>
  )
}
