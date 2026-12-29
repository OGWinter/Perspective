# Perspective2077

Personal site. SolidJS 2, TypeScript, Tailwind CSS 4, Vite. No other runtime libraries: the 3D viewer, visualiser and wall are small WebGL2 modules.

```sh
npm install
npm run dev      # local site
npm run build    # static files in dist/
npm run check    # types
```

`website/` is the finished site: upload that folder to any static host and you do not need to run anything. After you change the source, `npm run build` makes a new finished site in `dist/`.

The source reads its models and songs from `public/`. `website/` holds its own copies, so replace that folder with the new `dist/` when you want the finished site to catch up.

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
| The name's colours on the home page | top of `src/scenes/nameplate.ts` |
| The sound at the wall | `wallSound` in `src/site.config.ts` |
| The billboard's three posters | top of `Billboard` in `src/routes/Me.tsx` |

## How it is laid out

- `src/routes/` one file per page
- `src/components/` nav, radio, footer, buttons
- `src/scenes/` everything that draws: `nameplate` (the SVG name), `billboard`, `android`, `pianist` and `wall` (3D, all use `stage`), `death`, `cynosure` (the Iris), `transitions`, `covers`
- `src/lib/audio.ts` one audio element and its signals; the radio and the music page both use it
- `src/lib/router.ts` hash routes (`#more-me`). Any unknown address opens the wall

Each scene exports a `mount…` function and returns `destroy()`. Loops stop when a scene is off screen or the tab is hidden. `prefers-reduced-motion` turns off transitions, the crash and idle movement.

To add a page transition, add an entry to `styles` in `src/scenes/transitions.ts`.

## The 3D models

`public/models/android.glb`, `pianist.glb` and `walker.glb` open in Blender (File, Import, glTF). Keep the node and material names if you edit them: the page moves `head`, `torso`, `sleeve_L`, `palm`, `ph0` to `ph2` and `keys` by name. `tools/android.py`, `pianist.py`, `walker.py` and `shapes.py` are the scripts that sculpted them (Python with numpy, scipy, scikit-image, numba, opencv).

## The pianist

For the built-in tapes the fingers follow `public/audio/notes.json`, the real notes of each recording as `[start, length, midi key, hand]` in hundredths of a second (hand 0 is left). A tape with no entry there, or a file a visitor adds, is played by ear from the live spectrum. Camera angles and their order are `shots` and `ORDER` in `src/scenes/pianist.ts`.

## The wall

Third person. Walk with WASD or the arrow keys, Shift to run, the mouse turns the camera. On a phone, hold the arrows and drag to look. What pushes through is decided in `birth()` in `src/scenes/wall.ts`; the shapes themselves (two faces, a hand) are height maps in `public/models/shapes.json`. The sound is synthesised in `src/lib/wallSound.ts`. To use a recording you have the rights to, put it in `public/audio/` and set `wallSound: 'audio/wall.mp3'`.

## The Iris

Its moods are `roam`, `perch`, `chase` and `scan` in `src/scenes/cynosure.ts`. The `2600` there is how much pointer movement it takes to get its attention.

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
