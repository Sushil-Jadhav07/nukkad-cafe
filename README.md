# NUKKAD Coffee House

A concept café website: walk in from the street, build one of six coffees, watch it being made, and get a receipt. There is no backend, payment or ordering. The bag is a demo saved in the browser.

## Run it

Needs Node 22 or newer.

```bash
cd nukkad-coffee
npm install
npm run dev        # http://localhost:5173
npm test           # recipe, pricing, volume, timeline and cart logic
npm run build      # production files in dist/
npm run preview    # serve dist/
```

## The page, in order

1. Arrival: a scroll-driven film from Marine Drive, down the street, through the café door and inside, with closing words ("Come on in. Pick your cup." and a Make yours button) that rise in over the last tenth of the film, with a Skip to the end button that jumps to those closing words.
2. Customizer (`#make`, the Order Window): "One coffee. All you." Six coffees as tabs under a window; a recipe receipt, and option groups that show only what each coffee allows. See "The Order Window" below.
3. Preparation: Cinematic or Images + code, chosen from the "Preparation" menu in the header. The header is a small centred glass pill (logo, Menu, Make yours, Preparation, Bag); it shrinks to a round button while you scroll down and opens again on a short scroll up or a tap (`src/components/Header.jsx`). In Images + code there is no Play or Pause: the section pins and your scroll pours the drink (scroll back to rewind), with a progress bar and a "Skip to the end" button. Only a screen too short to pin plays it once by itself.
4. Cream Ripple (new, `#ready`): the filmed glass is carried down into a cream and caramel section with the recipe, quantity, total and Add to bag. Only after the filmed pour.
5. Pick a cup, pick a mood: a full-screen slider with one colour per coffee (`#moods`, unchanged; Select this one lifts the chosen cup, floats it down while the page glides to Handoff, and sets it on the podium; the drink is made ready the way "Finish my coffee" does, without the filmed pour. The flight is `src/lib/serveFlight.js`; with reduced motion the page just jumps there. "Make yours" in the header still opens the customiser).
6. Handoff (`#handoff`): always on the page, even before anything is prepared (it shows the current drink, finished). An ordinary scroll. The section comes up from below with the NUKKAD cup already standing on the podium (no fade-in, no carry from the side, no flip), then the receipt unrolls as you scroll. Only "Select this one" in the colour wash flies a cup there: it travels in one diagonal path while the page glides, and arrives on the podium as the section settles.
7. Our Story (`#story`): a short line, the storefront photograph and the barista pouring, on burgundy. No facts beyond the pictures.
8. Visit NUKKAD (`#visit`): the café at dusk with a cream card. The address, phone and hours are not known, so the card says "Location & timings coming soon"; Explore the café goes to the opening film (`#arrival`). Nothing is invented.
9. Closing and footer.

## The Order Window (customiser)

`src/components/RecipeCustomizer.jsx` (`#make`) draws the Order Window. The earlier "Your coffee. Your call." section was removed at the owner's request. It uses the app's own logic: studio state, `allowedOptions`, `priceRecipe`, `formatPrice` and the Prepare my coffee action (unchanged flow; it is disabled while a chosen coffee has not been committed). It draws the approved Order Window design, in `src/components/order-window/` (`WindowStage`, `OrderReceipt`, `OptionGroups`, `useShutter`, `order-window.css`). On wide screens the recipe card hangs from a printed lanyard (`Lanyard.jsx`, physics in `src/lib/lanyard.js`): drag the card and it swings, and it gives one small swing when first seen. It is a canvas strap plus a transform on the card, so the card stays real, clickable HTML. Narrow screens and reduced motion keep the card still.

- Pictures: `public/nukkad/assets/nukkad-order-window/` (empty window, separate shutter, six NUKKAD-branded cups; WebP only). `npm run window:assets` copies them from the kit and measures each cup's visible box into `src/data/order-window.json`, so the visible base stands on the sill whatever the transparent padding. The aperture (15 / 18 / 70 / 65 % of the square) was checked against the picture. Cups are packaging previews: what is inside is stated in the receipt, not drawn.
- Switching coffee: only a different tab runs the shutter once. The new cup is loaded and decoded first (the old one stays), the shutter closes (380 ms), the recipe, cup, receipt and price change together while it is shut, it holds 90 ms and opens (480 ms), all WAAPI `transform`. Clicks meanwhile only change the latest request, which is used at the swap; nothing is queued or stacked. A picture that fails to load keeps the old cup and says so. Reduced motion swaps at once. A hidden tab finishes the cycle at once. The logic is `createShutter` in `src/lib/orderWindow.js` (tests: `tests/orderwindow.test.js`).
- Changing size, milk, sweetness, foam or topping does not move the shutter. Temperature keeps the same cup (no hot/iced pairs of pictures were supplied), so the receipt, not the picture, says Hot or Iced.
- A coffee chosen elsewhere (the moods section) is shown without the shutter.

## Pick a cup, pick a mood: the original wash now uses the same layers

The original `CoffeeWash` (`#moods`) keeps its words, titles, captions, prices, controls, layout and "Select this one" action. It now also shows the PNG-kit layers (background, luminous circle, ingredients) and the six new cups, each cropped to its visible box and drawn at the height the old cup had. To do this `ColourWash` got three optional props (`renderBackdrop`, `renderOverlay`, `loadSlide`) and publishes `--lean-x/--lean-y` for the parallax; without them it behaves exactly as before. The luminous circle there is drawn in CSS (`.cw-disc`), not shown as the kit's flat `circle.png`: a key light, fall-off, rim, bounce light, halo and soft shadow, all from one colour per coffee (`discs` in `src/data/paper-cup-bounds.json`, measured by `npm run cup:assets`). The layer styles are in `src/components/coffee-wash-layers.css`, the cup crop is `src/components/CupVisible.jsx`, and the shared logic and picture cache are in `src/lib/paperCup.js`.


## Cups

The six NUKKAD paper cups in `public/nukkad/assets/cups/` (the PNG kit's cups, same files as `assets/nukkad-moods/cups/`) are the only cup pictures on the site: menu cards, the footer line-up, the hand-off and the colour wash. Their visible bounds are in `CUP_BOUNDS` in `src/lib/presentation.js` and in `src/data/paper-cup-bounds.json`. The filmed pour and the preparation glass are footage and stay as they are.

## Our Story and Visit NUKKAD

`src/components/OurStory.jsx`, `VisitUs.jsx`, `Swash.jsx` and `story-visit.css`, matched to the approved references (Story 1035 x 526, Visit 1050 x 376, from the "Reference Match" kit). From 960px wide each section is a box with its reference's aspect ratio, placed in percent and sized in cqw, so it holds its proportions up to a 1440px content width; below that it stacks.

- Story: the storefront and barista are the reference's own crops, at their native size (392 x 450 and 255 x 386), square-cornered and never cropped again. They are small, so they look soft when enlarged on wide screens; no upscaling or substitute picture was used. The burgundy-backed map patch sits at the lower left with its top and right edges faded into the same burgundy.
- Visit: the photograph is `visit-background-reconstructed.webp`, a clean plate rebuilt because the text and card hid the original pixels. It matches the reference's subject and composition but is not pixel-identical (the lower left, where the people sit, differs most). The address, phone and hours are not known, so the card says "Location & timings coming soon"; Explore the cafe goes to the opening film (`#arrival`).
- Each section reveals once (24px, 700 ms) when first in view (`src/lib/reveal.js`); no parallax. With reduced motion everything is visible at once.

## Motion

Scrolling is smoothed with Lenis (the opening film uses plain native scrolling), and the section transitions use Motion. Reduced motion turns all of this off.

## Where to change things

| What | File |
| --- | --- |
| Coffees, base prices, sizes | `src/data/menu.json` |
| Milk, foam and topping prices | `src/data/options.json` |
| Default recipes | `src/data/recipes.json`, `src/lib/recipe.js` |
| Liquid volumes and pour order | `src/lib/volumes.js`, `src/lib/stages.js` |
| Cinematic recipe and frame timing | `src/data/media.json`, `src/data/sequences.json` |
| Slider colours, big words, one-line notes | `src/components/CoffeeWash.jsx` |
| Opening film: scroll length, headline timing, framing, cache | `src/data/hero.json` |
| Runtime images | `public/nukkad/assets/` |

All prices are demo values.

## 3D modelling tool (forma-3d)

[forma](https://github.com/wrong-nebula/forma) is installed as a development tool, pinned to 0.4.5. It turns a short text file into a 3D model and a preview picture. The website does not import it.

```bash
npx forma-3d eval --scene --out models/cup.glb --render models/cup.png models/cup.forma
npx forma-3d spec     # the modelling language
```

- `models/cup.forma` is an example takeaway cup.
- forma is licensed GPL-3.0-or-later. Do not import it into `src/` or ship its code or WASM with the site without accepting that licence.
- The GitHub documentation is newer than the 0.4.5 release, so some of it (for example `features()`) does not work here.

## Opening film

Four frame sequences played as one on a single canvas, driven by scrolling both ways: coastline, street, entrance, interior. It ends on the last interior frame and scrolls away into the next section. No video or audio is played.

The sources are the four `...ezgif-split.zip` archives (238 JPGs each, 1920 x 1080), kept in the folder above this project. To rebuild:

```bash
winget install Gyan.FFmpeg   # once; or set FFMPEG_DIR to a folder with ffmpeg
npm run hero:frames          # HERO_ZIP_DIR if the archives are somewhere else
```

The script extracts to `source-media/hero/`, checks every frame, and writes WebP at quality 82 to `public/nukkad/hero/` plus the manifest `src/data/hero-frames.json`.

| Sequence | Source frames | Played | Desktop 1440 x 810 | Phone 960 x 540 |
| --- | --- | --- | --- | --- |
| 01-coastline | 238 | 191 | 36.8 MB | 15.5 MB |
| 02-street | 238 | 191 | 44.9 MB | 19.0 MB |
| 03-entrance | 238 | 160 | 33.0 MB | 14.4 MB |
| 04-interior | 238 | 192 | 34.0 MB | 14.9 MB |
| Total | 952 | 734 | 148.7 MB | 63.8 MB |

Left out (listed frame by frame in the manifest):

- 46 frames in each sequence that are byte-for-byte copies of the frame before (13, 18, 23 and so on to 238). Playing them makes scrolling pause on every fifth step.
- Coastline and street, frame 237 on: it jumps away from the shot.
- Entrance, frame 198 on: an almost still hold at the open door, then the same jump.

To change a tail trim, edit `last` in `scripts/extract-hero.mjs` and rebuild.

`src/data/hero.json` holds the tuning: `trackScreens` (scroll length, 7 screens), `copyFade` (when the headline leaves), `focus` and `cropTop` (what stays in view on tall and very wide screens) and `cache` (decoded frames and parallel loads).

Add `?herodebug` to the address to see the wanted frame, drawn frame and cache size as `data-` attributes on `#arrival`.

Faults inside the source images, which need new footage to fix:

- Street, frames 101 to 119: a ghosted double image of the buildings.
- Interior, between frames 135 and 136: a hard jump. A door frame and a table lamp appear and the view shifts.
- A small sparkle watermark near the bottom right.

## Preparation modes

- **Cinematic** plays filmed frames of one fixed recipe: Caramel Chowk, iced, medium 350 ml, oat milk, cold foam, no drizzle (none was filmed). It is the default view; it asks before switching, never changes your own mix, and does not autoplay. Scroll, Play or the slider move through it.
- **Images + code** layers the glass, ice, liquid, streams and toppings in SVG.

## Cinematic frames

- Five sequences of 238 frames (1440 x 810 WebP) in `public/nukkad-preparation/sequences/`: `01-ice`, `02-milk`, `03-espresso`, `04-serve`, `05-foam`. The last three are the FINISH step. About 74 MB in all. Copied unchanged from the Cream Ripple kit by `npm run prep:assets` (set `KIT_DIR` if the kit is elsewhere). That script also writes `src/data/preparation-frames.json`.
- 46 frames per sequence (13, 18, 23 ... 238) are byte-for-byte repeats of the frame before and are skipped while playing, so 960 of 1190 play. They stay on disk and are listed as `repeats` in the manifest. Nothing else is trimmed.
- `src/data/preparation.json` holds the tunable numbers: scroll length of the film and of the handoff (`scroll`, in svh), glass tilt (max 3 degrees), where the filmed glass is in the last frame (`sourceGlass`), cache sizes, and where the glass stands across the picture while it is served.
- One canvas, one sticky stage, native scrolling. `?prepdebug` in the address writes the current frame and handoff progress onto the section, for testing.
- The glass that travels is `glass.webp`, an AI-made cutout, not an exact extraction from the footage. It is lined up exactly over the filmed glass (same place and size) and fades in over the first 12% of the handoff scroll, in front of the cream curve that then rises behind it, so the glass is on screen the whole time. Only after the cream has covered the filmed glass is the cutout lifted (it rises a little at the middle) and set down in the next section.
- Baked into the footage, not repairable by code: the milk is poured from the machine's coffee-head area, and a small star mark sits at the bottom right. No caramel drizzle was supplied; to add one later, put a sixth folder `06-caramel` in the kit and run `npm run prep:assets`.
- `src/data/media.json` holds the filmed recipe. Set `status` to `pending` to switch the mode off.
- The clips are cut directly into each other, with no crossfade.

## Choices made where the brief left room

- A new recipe starts at Medium (espresso: Single), so its price can be above the menu's "from" price.
- Espresso and Americano have no milk, foam or topping.
- Changing temperature resets foam to the default for that temperature and keeps the topping.
- The espresso is shown in a 90 ml demo shot glass.
- A clear cup photo appears at the handoff only when it matches the order. Other lattes and iced drinks get a paper takeaway cup.
- With reduced motion, nothing is pinned or autoplayed. The finished glass appears and the slider still works.
#   n u k k a d - c a f e  
 #   n u k k a d - c a f e  
 