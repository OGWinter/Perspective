# Perspective2077

Personal site. SolidJS 2, TypeScript, Tailwind CSS 4, Vite. No other runtime libraries: the three 3D scenes, the pianist and the visualiser are hand-written WebGL2.

```sh
npm install
npm run dev      # local site
npm run build    # static files in dist/
npm run check    # types
```

If your copy has a `website/` folder, that is the finished site: upload that folder to any static host and you do not need to run anything. After you change the source, `npm run build` makes a new finished site in `dist/`.

The source reads its models and songs from `public/`. `website/` holds its own copies, so replace that folder with the new `dist/` when you want the finished site to catch up.

## Prototype 1 and prototype 2

The home page and the wall have a "Prototype 1 | 2" button. It flips between the first design (big stretching name, android with a live brain, third-person wall) and the current one (the watcher, the netrunner, first-person wall). The choice is kept in the browser, and only the version on screen downloads its models. New visitors get prototype 2: change the default in `src/lib/version.ts`.

Everything only the first one uses is in `src/prototype1/`, the `prototype1` line of `src/site.config.ts`, and `android.glb`, `walker.glb`, `shapes.json` in `public/models/`. To drop it, delete those, `src/components/VersionToggle.tsx`, and their uses in `App.tsx`, `Me.tsx` and `Nav.tsx`.

## Change things

| What | Where |
| --- | --- |
| Links, Discord ID, keys, amounts, which transition each page uses | `src/site.config.ts` |
| Tapes in the radio, and the "What I listen to" list | `src/content/music.ts` (mp3 files go in `public/audio/`) |
| Films | `src/content/movies.ts` |
| Games | `src/content/games.ts` |
| Page names, colours, menu notes | `src/content/routes.ts` |
| Payment QR | replace `public/img/donate-qr.svg` |
| Colours, fonts, button styles | `src/styles.css` |
| Words beside the 3D heads | `src/sections/Hero.tsx`, `src/sections/Netrunner.tsx` |
| Which 3D model each scene loads | `watcher`, `netrunner`, `pianist` in `src/site.config.ts` |
| The sound at the wall | `wallSound` in `src/site.config.ts` |
| The billboard's three posters | `posters` in `src/sections/Billboard.tsx` |

## How it is laid out

- `src/routes/` one file per page
- `src/sections/` the parts of the home page: `Hero`, `Billboard`, `Netrunner`
- `src/components/` nav, radio, footer, buttons
- `src/scenes/` everything that draws: `watcher` (its eye behaviour is in `gaze`), `netrunner`, `wall`, `pianist` (drawn by `stage`), `billboard`, `death` (the crash), `cynosure` (the Iris), `transitions`, `covers`. `gl` holds the few WebGL helpers they share
- `src/lib/audio.ts` one audio element and its signals; the radio and the music page both use it
- `src/lib/router.ts` hash routes (`#more-me`). Any unknown address opens the wall

Each scene exports a `mount…` function and returns `destroy()`, which gives the graphics memory back. Leaving a page also stops its model download. Scenes that cannot keep up lower their own resolution. Loops stop when a scene is off screen or the tab is hidden. `prefers-reduced-motion` turns off transitions, the crash and idle movement.

To add a page transition, add an entry to `styles` in `src/scenes/transitions.ts`.

## The three scenes

**The watcher** (top of the home page). A hooded, masked head on black. Only the eyes move much.

- When it looks at you, for how long, when it looks away and how often it blinks: `src/scenes/gaze.ts`. The four moods are `noticing`, `holding`, `idle` and `away`, set in `enter()`: `left` is how many seconds a mood lasts, `hold` how long the eyes rest on one spot. Time between blinks is `next`, in `shut()`.
- How closely it follows the pointer: `k` (0.8) in `step()`. 0 ignores the pointer, 1 follows it all the way.
- Where the head sits on the page, on wide screens and on phones: `frame()` in `src/scenes/watcher.ts`. The light comes from `KEY` in the same file.
- With `prefers-reduced-motion` it looks straight ahead and only blinks, slowly.
- Without WebGL the still picture `public/img/watcher.jpg` is shown instead. Retake it if you change the head.

**The netrunner** (further down the home page). A woman in a work visor, wired in from behind. Drag or use the arrow keys to turn her. One packet of light leaves through the thin lines every second.

- Lights: `KEY`, `RIM` and `BACK` at the top of `src/scenes/netrunner.ts`. How far she can be turned: `aim()`.
- On screens 1000 px wide and narrower her picture sits above the text. That width is in `src/styles.css` (`.construct`) and in `src/scenes/netrunner.ts` (`wide`): change both.
- The camera's starting position is saved in the model: `CAM` in `tools/netrunner.py`.

**The wall** (any unknown address). First person. Walk with WASD or the arrow keys, Shift to run, the mouse turns your view. On a phone, hold the arrows and drag to look. Walk into it to cross it; Escape or Skip ends the crash.

- There is no model file: `src/scenes/wall.ts` draws it. `START` is where you stand, `cracks` in `survey()` is where it is broken, `stir()` decides what breaks loose and what leans on it.
- The crash and its words: `src/scenes/death.ts`.
- The sound is synthesised in the browser by `src/lib/wallSound.ts`: `composeWall()` builds it, and it gets lower and heavier as you get closer. To use a recording you have the rights to, put it in `public/audio/` and set `wallSound: 'audio/wall.mp3'` in `src/site.config.ts`.

## The 3D models

The models and the wall's sound are original: the models are made by the scripts in `tools/`, the sound by the code above.

| Model | Script |
| --- | --- |
| `public/models/watcher.glb` | `python3 tools/watcher.py` |
| `public/models/netrunner.glb` | `python3 tools/netrunner.py build` |
| `public/models/pianist.glb` | `python3 tools/pianist.py` |

They need Python with numpy, scipy, scikit-image, numba and opencv. `kit.py`, `head.py` and `ras.py` in the same folder are helpers. Each script overwrites its own .glb, so keep a copy of the old one.

The four tapes come from `tools/tracks.py` and the pianist's fingering from `tools/notes.py`. They also need ffmpeg and a General MIDI SoundFont at `/usr/share/sounds/sf2/TimGM6mb.sf2` (or set `SOUNDFONT=/path/to/file.sf2`).

You can open the .glb files in Blender (File, Import, glTF) to look at them. The pages find parts by node and material name, and the two heads carry extra data that a Blender export can lose, so change those in the scripts. In `pianist.glb` keep `head`, `torso`, `sleeve_L`, `palm`, `ph0` to `ph2` and `keys`.

## The pianist

For the built-in tapes the fingers follow `public/audio/notes.json`, the real notes of each recording as `[start, length, midi key, hand]` in hundredths of a second (hand 0 is left). A tape with no entry there, or a file a visitor adds, is played by ear from the live spectrum. Camera angles and their order are `shots` and `ORDER` in `src/scenes/pianist.ts`.

## The Iris

It stays off the two faces on the home page (`face()` and `under()`). Its moods are `roam`, `perch`, `chase` and `scan` in `src/scenes/cynosure.ts`. The `2600` there is how much pointer movement it takes to get its attention.

## Contact form

Get a free key at web3forms.com and put it in `site.config.ts`. Until then the form validates and shows a demo message, and nothing is sent.

## Razorpay

The page is in demo mode while `orderEndpoint` is empty. To use Razorpay's test mode, add your `rzp_test_…` key id and a server route that creates the order:

```js
import Razorpay from 'razorpay';
const rzp = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
app.post('/api/order', async (req, res) => {
  const amount = Math.round(Number(req.body.amount));          // paise
  if (!(amount >= 5000 && amount <= 500000)) return res.sendStatus(400);
  const o = await rzp.orders.create({ amount, currency: 'INR' });
  res.json({ id: o.id, amount: o.amount, currency: o.currency });
});
```

The key secret stays on that server. Before going live, also verify the payment signature there.
