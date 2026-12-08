import { memo, useId, useMemo } from 'react'
import { asset, getCoffee } from '../../lib/catalog.js'
import { GLASS, ellipseRyAt, halfWidthAt, liquidPath, surfaceYForFraction } from '../../lib/glassGeometry.js'
import { liquidColors } from '../../lib/liquidColors.js'
import { STREAM_FALL, clamp01, frameState, smooth } from '../../lib/stages.js'

// `pour` leaves room above for the pitcher; `tight` frames the glass alone.
export const FRAMES = {
  pour: { x: -60, y: -440, width: 1144, height: 1980 },
  tight: { x: 150, y: 40, width: 724, height: 1470 },
}

const CX = GLASS.centerX
const SPOUT = { x: 596, y: -140 }
const IMPACT_X = 476
const STREAM_WIDTH = { milk: 34, water: 22, espresso: 19 }

// Resting places for ice, bottom cubes first. `floats` cubes follow the surface up.
const ICE = [
  { x: 392, y: 1150, s: 232, r: -11 },
  { x: 632, y: 1156, s: 224, r: 17 },
  { x: 520, y: 985, s: 230, r: 33 },
  { x: 366, y: 905, s: 205, r: -24 },
  { x: 664, y: 915, s: 212, r: 9, floats: 0.5 },
  { x: 468, y: 765, s: 222, r: -8, floats: 0.38 },
  { x: 640, y: 680, s: 196, r: 22, floats: 0.12 },
  { x: 372, y: 640, s: 186, r: 12, floats: 0.24 },
]

/** Position an image so that its opaque content (bbox, in source pixels) fills the target box. */
function fitContent([imageW, imageH], [x0, y0, x1, y1], target) {
  const sx = target.width / (x1 - x0)
  const sy = target.height / (y1 - y0)
  return {
    x: target.x - x0 * sx,
    y: target.y - y0 * sy,
    width: imageW * sx,
    height: imageH * sy,
    preserveAspectRatio: 'none',
  }
}

const TOPPINGS = {
  'caramel-drizzle': { href: 'caramel-drizzle', size: [1774, 887], box: [58, 61, 1731, 833] },
  'chocolate-drizzle': { href: 'chocolate-drizzle', size: [1774, 887], box: [80, 124, 1699, 761] },
  'cocoa-dust': { href: 'cocoa-dust', size: [1774, 887], box: [55, 66, 1733, 845] },
}

function iceCubes(frame, surfaceY) {
  return ICE.map((cube, index) => {
    const start = (index / ICE.length) * 0.62
    const t = clamp01((frame.ice - start) / 0.38)
    if (t <= 0) return null
    const floatY = surfaceY + cube.s * (cube.floats ?? 0)
    const rest = cube.floats !== undefined && floatY < cube.y ? floatY : cube.y
    const fall = clamp01(t / 0.78)
    const bounce = t > 0.78 ? Math.sin(((t - 0.78) / 0.22) * Math.PI) * 22 : 0
    const y = -330 + (rest + 330) * fall * fall - bounce
    return { ...cube, key: index, y, rotate: cube.r + (1 - fall) * (index % 2 ? 70 : -70) }
  }).filter(Boolean)
}

function Cubes({ cubes, clipPath, opacity = 1 }) {
  return (
    <g clipPath={clipPath} opacity={opacity}>
      {cubes.map((cube) => (
        <g key={cube.key} transform={`rotate(${cube.rotate.toFixed(1)} ${cube.x} ${cube.y.toFixed(1)})`}>
          <image
            href={asset('assets/preparation/ice-cube.webp')}
            {...fitContent([1312, 1199], [147, 47, 1157, 1146], {
              x: cube.x - cube.s / 2,
              y: cube.y - cube.s / 2,
              width: cube.s,
              height: cube.s * 1.05,
            })}
          />
        </g>
      ))}
    </g>
  )
}

function Pour({ stream, surfaceY, colors, clipId }) {
  const { kind, local } = stream
  const tip = clamp01(local / STREAM_FALL)
  const tail = 1 - smooth((local - 0.9) / 0.1) * 0.82
  const width = STREAM_WIDTH[kind] * tail * (0.45 + 0.55 * clamp01(local / 0.12))
  const color = colors.streams[kind]
  const path = `M ${SPOUT.x} ${SPOUT.y} C ${SPOUT.x - 66} ${SPOUT.y + 6}, ${IMPACT_X + 6} ${SPOUT.y + 110}, ${IMPACT_X} ${SPOUT.y + 280} L ${IMPACT_X + 3} ${surfaceY.toFixed(1)}`
  const dash = tip >= 1 ? undefined : `${(tip * 100).toFixed(1)} 200`
  const landed = tip >= 1
  const splash = clamp01((local - STREAM_FALL) / 0.06) * (1 - smooth((local - 0.2) / 0.16))

  return (
    <>
      <g fill="none" strokeLinecap="round">
        <path d={path} pathLength="100" strokeDasharray={dash} stroke={color} strokeWidth={width} opacity={kind === 'water' ? 0.55 : 0.98} />
        <path
          className="nk-stream-shine"
          d={path}
          pathLength="100"
          strokeDasharray={dash ?? '9 5'}
          stroke={kind === 'espresso' ? '#c9812f' : '#ffffff'}
          strokeWidth={width * 0.3}
          opacity={0.75}
          transform={`translate(${-width * 0.18} 0)`}
        />
      </g>
      {landed && (
        <g clipPath={`url(#${clipId})`}>
          {[0, 1, 2].map((ring) => (
            <ellipse
              key={ring}
              className="nk-ripple"
              style={{ animationDelay: `${ring * -0.37}s` }}
              cx={IMPACT_X}
              cy={surfaceY}
              rx="120"
              ry="24"
              fill="none"
              stroke={kind === 'espresso' ? colors.tan : '#fff6e3'}
              strokeWidth="7"
            />
          ))}
          {kind === 'milk' && splash > 0 && (
            <image
              href={asset('assets/preparation/milk-splash.webp')}
              opacity={splash}
              {...fitContent([1774, 887], [450, 215, 1336, 682], {
                x: IMPACT_X - 115,
                y: surfaceY - 104,
                width: 230,
                height: 120,
              })}
            />
          )}
          {[-82, -48, 40, 74, 18].map((dx, index) => (
            <circle
              key={dx}
              className="nk-droplet"
              style={{ animationDelay: `${index * -0.13}s`, '--dx': `${dx * 0.5}px` }}
              cx={IMPACT_X + dx * 0.55}
              cy={surfaceY - 8}
              r={5 + (index % 3) * 2}
              fill={color}
            />
          ))}
        </g>
      )}
    </>
  )
}

function Pitcher({ stream }) {
  const { kind, local } = stream
  const width = kind === 'espresso' ? 470 : 600
  const scale = width / 1536
  const enter = smooth(local / 0.1)
  const leave = smooth((local - 0.93) / 0.07)
  const tilt = (1 - enter) * 22 + leave * 22
  return (
    <g opacity={Math.min(enter * 1.6, 1) * (1 - leave * 0.85)} transform={`rotate(${tilt} ${SPOUT.x} ${SPOUT.y})`}>
      <image
        href={asset('assets/preparation/milk-pitcher.webp')}
        x={SPOUT.x - 296 * scale}
        y={SPOUT.y - 606 * scale}
        width={width}
        height={1024 * scale}
      />
    </g>
  )
}

/**
 * Layered, deterministic drawing of one drink at one moment of its preparation,
 * entirely in the coordinate space of the empty-glass photograph.
 */
function ImageGlass({ recipe, progress = 1, frame: frameName = 'tight', pitcher = false, animate = true, className, style, label }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const view = FRAMES[frameName]
  const frame = useMemo(() => frameState(recipe, progress), [recipe, progress])
  const colors = liquidColors(recipe, frame)
  const coffee = getCoffee(recipe.coffeeId)
  const iced = recipe.temperature === 'iced'
  const latte = coffee.recipeFamily === 'latte'

  const hasLiquid = frame.liquidMl > 0.01
  const surfaceY = hasLiquid ? surfaceYForFraction(frame.liquidLevel) : GLASS.floorY
  const hasFoam = frame.foam > 0.005
  const topY = hasFoam ? surfaceYForFraction(frame.topLevel) : surfaceY
  const rx = halfWidthAt(topY)
  const ry = ellipseRyAt(topY)
  const cubes = iced && frame.ice > 0 ? iceCubes(frame, surfaceY) : []
  const depth = Math.max(0, GLASS.floorY - surfaceY)
  const coffeeDepth = depth * (0.3 + 0.55 * frame.espresso) + 40
  const topping = recipe.finish !== 'none' && frame.finish > 0 ? TOPPINGS[recipe.finish] : null
  const ids = (name) => `${name}${id}`
  const url = (name) => `url(#${ids(name)})`
  const steaming = recipe.temperature === 'hot' && hasLiquid

  return (
    <svg
      viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
      className={`${animate ? '' : 'nk-paused'} ${className ?? ''}`}
      style={{ overflow: 'visible', ...style }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        {/* Inside of the glass, open upwards so ice can fall in. */}
        <clipPath id={ids('cavity')}>
          <path d={liquidPath(GLASS.rimY)} />
          <rect x={CX - 318} y={-500} width={636} height={GLASS.rimY + 500} />
        </clipPath>
        <clipPath id={ids('liquid')}>
          <path d={liquidPath(surfaceY)} />
        </clipPath>
        <clipPath id={ids('above')}>
          <rect x={CX - 318} y={-500} width={636} height={surfaceY + 500} />
        </clipPath>
        <clipPath id={ids('top')}>
          <ellipse cx={CX} cy={topY - 4} rx={rx - 6} ry={ry + 14} />
        </clipPath>
        <clipPath id={ids('reveal')}>
          <rect x={CX - rx} y={topY - 140} width={rx * 2 * frame.finish} height={240} />
        </clipPath>
        <linearGradient id={ids('body')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={colors.body} />
          <stop offset="0.62" stopColor={colors.body} />
          <stop offset="1" stopColor={colors.bottom} />
        </linearGradient>
        <linearGradient id={ids('coffee')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a1004" stopOpacity="1" />
          <stop offset="0.4" stopColor="#6b3110" stopOpacity="0.98" />
          <stop offset="0.72" stopColor="#a4602a" stopOpacity="0.75" />
          <stop offset="1" stopColor="#c68a4c" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={ids('fade')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        {/* Cylinder shading: darker towards the walls, one soft highlight from the left window. */}
        <linearGradient id={ids('round')} gradientUnits="userSpaceOnUse" x1={CX - 320} y1="0" x2={CX + 320} y2="0">
          <stop offset="0" stopColor="#1c0a03" stopOpacity="0.55" />
          <stop offset="0.14" stopColor="#1c0a03" stopOpacity="0.14" />
          <stop offset="0.24" stopColor="#fff3d9" stopOpacity="0.2" />
          <stop offset="0.42" stopColor="#fff3d9" stopOpacity="0" />
          <stop offset="0.78" stopColor="#1c0a03" stopOpacity="0.1" />
          <stop offset="1" stopColor="#1c0a03" stopOpacity="0.42" />
        </linearGradient>
        <mask id={ids('marble')} maskUnits="userSpaceOnUse" x={CX - 340} y={surfaceY - 80} width="680" height={coffeeDepth + 160}>
          <rect x={CX - 340} y={surfaceY - 60} width="680" height={coffeeDepth + 60} fill={url('fade')} />
        </mask>
        <mask id={ids('haze')} maskUnits="userSpaceOnUse" x="0" y="0" width={GLASS.imageWidth} height={GLASS.imageHeight}>
          <rect width={GLASS.imageWidth} height={GLASS.imageHeight} fill="#fff" />
          {hasLiquid && <path d={liquidPath(topY)} fill="#2c2c2c" stroke="#fff" strokeWidth="34" />}
        </mask>
        <radialGradient id={ids('shadow')}>
          <stop offset="0" stopColor="#120602" stopOpacity="0.6" />
          <stop offset="0.6" stopColor="#120602" stopOpacity="0.3" />
          <stop offset="1" stopColor="#120602" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids('steam')}>
          <stop offset="0" stopColor="#fff8ea" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff8ea" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx={CX + 26} cy={GLASS.baseY - 14} rx="400" ry="66" fill={url('shadow')} />

      {cubes.length > 0 && <Cubes cubes={cubes} clipPath={url('cavity')} />}

      {hasLiquid && (
        <g clipPath={url('liquid')} opacity={coffee.recipeFamily === 'americano' ? 0.97 : 1}>
          <rect x={CX - 340} y={GLASS.rimY - 80} width="680" height="1300" fill={url('body')} />
          {latte && frame.milk > 0 && (
            <image
              href={asset('assets/textures/milk.webp')}
              x={CX - 360}
              y={surfaceY - 60}
              width="720"
              height={depth + 160}
              preserveAspectRatio="xMidYMid slice"
              opacity={iced ? 0.2 : 0.07}
            />
          )}
          {latte && colors.syrup && frame.milk > 0 && (
            <g opacity={frame.milk * (iced ? 0.8 : 0.35)}>
              <path
                d={`M ${CX - 330} 1180 C 300 1105, 420 1215, 520 1150 S 720 1090, ${CX + 330} 1160 L ${CX + 330} 1340 L ${CX - 330} 1340 Z`}
                fill={colors.syrup}
              />
            </g>
          )}
          {latte && iced && frame.espresso > 0 && (
            <g opacity={Math.min(1, frame.espresso * 1.6)}>
              <rect x={CX - 340} y={surfaceY - 60} width="680" height={coffeeDepth + 60} fill={url('coffee')} />
              <g mask={url('marble')} opacity="0.46">
                <image
                  href={asset('assets/textures/coffee-marbling.webp')}
                  x={CX - 360}
                  y={surfaceY - 60 + (1 - frame.espresso) * -140}
                  width="720"
                  height={Math.max(420, coffeeDepth + 220)}
                  preserveAspectRatio="xMidYMid slice"
                />
              </g>
            </g>
          )}
          {latte && !iced && frame.milk > 0 && frame.milk < 1 && (
            <image
              href={asset('assets/textures/coffee-marbling.webp')}
              x={CX - 360}
              y={surfaceY - 40}
              width="720"
              height={Math.max(300, depth + 80)}
              preserveAspectRatio="xMidYMid slice"
              opacity={Math.sin(frame.milk * Math.PI) * 0.55}
            />
          )}
          <rect x={CX - 340} y={GLASS.rimY - 80} width="680" height="1300" fill={url('round')} />
        </g>
      )}

      {hasLiquid && cubes.length > 0 && <Cubes cubes={cubes} clipPath={url('liquid')} opacity={0.26} />}

      {hasFoam && (
        <g>
          <path d={liquidPath(topY, surfaceY)} fill={colors.foam} />
          <path d={liquidPath(topY, surfaceY)} fill={url('round')} opacity="0.45" />
        </g>
      )}

      {hasLiquid && (
        <>
          <ellipse cx={CX} cy={topY} rx={rx} ry={ry} fill={hasFoam ? colors.foam : colors.surface} />
          <ellipse cx={CX - 30} cy={topY - ry * 0.1} rx={rx * 0.68} ry={ry * 0.6} fill="#fff4dc" opacity={hasFoam ? 0.3 : 0.12} />
          <ellipse cx={CX} cy={topY} rx={rx - 3} ry={ry - 3} fill="none" stroke="#fff1d6" strokeWidth="6" opacity="0.4" />
        </>
      )}
      {hasFoam && (
        <image
          href={asset('assets/preparation/cold-foam.webp')}
          opacity={smooth(frame.foam * 1.4)}
          {...fitContent([2172, 724], [69, 80, 2089, 645], {
            x: CX - rx + 4,
            y: topY - ry * 1.12,
            width: (rx - 4) * 2,
            height: ry * 2.2,
          })}
        />
      )}

      {/* Ice standing proud of the surface. */}
      {!hasFoam && cubes.length > 0 && hasLiquid && <Cubes cubes={cubes} clipPath={url('above')} />}

      {topping && (
        <g clipPath={url('top')}>
          <g clipPath={url('reveal')}>
            <image
              href={asset(`assets/preparation/${topping.href}.webp`)}
              {...fitContent(topping.size, topping.box, {
                x: CX - rx * 0.86,
                y: topY - ry * 1.08 - 3,
                width: rx * 1.72,
                height: ry * 2.1,
              })}
            />
          </g>
        </g>
      )}

      {frame.stream && <Pour stream={frame.stream} surfaceY={surfaceY - 2} colors={colors} clipId={ids('cavity')} />}

      <image href={asset('assets/preparation/empty-glass.webp')} x="0" y="0" width={GLASS.imageWidth} height={GLASS.imageHeight} mask={url('haze')} />

      {pitcher && frame.stream && <Pitcher stream={frame.stream} />}

      {steaming && (
        <g opacity={Math.min(1, frame.liquidLevel * 2.2) * (hasFoam ? 0.7 : 1)}>
          {[-120, 10, 130].map((dx, index) => (
            <ellipse
              key={dx}
              className="nk-steam"
              style={{ animationDelay: `${index * -1.3}s` }}
              cx={CX + dx}
              cy={Math.min(topY, 300) - 130}
              rx="70"
              ry="170"
              fill={url('steam')}
            />
          ))}
        </g>
      )}

      {recipe.temperature === 'iced' && frame.done && (
        <g fill="#fff" opacity="0.5">
          {[[262, 520, 6], [290, 700, 4], [748, 610, 5], [272, 880, 5], [736, 900, 4], [300, 1060, 7], [716, 1110, 5]].map(
            ([x, y, r]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
            ),
          )}
        </g>
      )}
    </svg>
  )
}

export default memo(ImageGlass)
