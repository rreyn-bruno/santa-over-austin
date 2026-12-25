# Santa Over Austin

*Christmas Eve in the Live Music Capital of the World.*

A small browser game. You are Santa, flying over a snow-dusted, compressed Austin, Texas, with twelve presents to deliver. The last one goes to Cotton Street, where three dogs are waiting up. A full run takes about three to five minutes.

## Play

| | Desktop | Phone or tablet |
|---|---|---|
| Fly | WASD or arrow keys | Drag anywhere on the left side |
| Deliver a present | Space | Gift button |
| Boost | Hold Shift | Hold the star button |
| Pause | Escape | Pause button |

You can make the stops in any order; Cotton Street unlocks last. Quick deliveries and star streaks earn extra points, and six Austin easter eggs are hidden around the map.

## Run it locally

Needs Node 20 or newer.

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # type-checks, then writes dist/
npm run preview  # serves the production build
npm run smoke    # after a build: plays the whole game in Chrome with real key presses
```

`npm run smoke` needs Google Chrome installed. Add `-- --mobile` for a phone-sized run or `-- --shots=.shots` to save screenshots.

## Deploy to GitHub Pages

1. Create a GitHub repository and push this folder to its `main` branch.

   ```sh
   git init -b main
   git add .
   git commit -m "Santa Over Austin"
   git remote add origin https://github.com/YOUR-NAME/YOUR-REPO.git
   git push -u origin main
   ```

2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push again, or run the **Deploy to GitHub Pages** workflow from the Actions tab. The site appears at `https://YOUR-NAME.github.io/YOUR-REPO/`.

Every later push to `main` redeploys. All asset paths are relative, so the repository name doesn't matter. If you use a custom domain, change `SITE_URL` in `.github/workflows/deploy.yml` so link previews point to it.

## How it works

Three.js replaces Phaser here. The city is real 3D seen through a tilted, isometric-style camera, which gives true moonlight shadows, towers with depth, and a camera that can swoop down to a front porch. It is still a static site: no backend, no accounts, no network calls after loading.

There are no image, model or audio files. Everything is made in code when the page loads:

- `src/kit/`: a small modelling kit. Buildings are assembled from simple shapes and merged into a few meshes. Signs and murals are painted with canvas. The shaders add settled snow, glowing windows, twinkling bulbs, the curved horizon, and the see-through effect when a tower blocks the view of Santa.
- `src/world/layout.ts`: the map. Landmarks, streets, the lake, delivery stops and easter eggs are all here.
- `src/world/landmarks`, `places`, `nature`, `props`: the scenery, one file per place.
- `src/game/`: flight, camera, Santa's sleigh, and the game loop.
- `src/fx/`, `src/audio/`, `src/ui/`: particles, synthesised music and sound, and the HTML interface.

`viewer.html` (dev server only) shows one piece of scenery on its own, for example `/viewer.html?m=landmarks/capitol&x=0&z=-165&y=14`. Add `?debug` to the game URL to print build timings.

If a device struggles, the game lowers its own resolution and effects.

## Credits

- Music: public-domain carols (*Jingle Bells*, *Silent Night*, *Deck the Halls*, *We Wish You a Merry Christmas*, *Joy to the World*), arranged and synthesised in code.
- Fonts: [Shrikhand](https://github.com/jonpinhorn/shrikhand) and [Barlow Condensed](https://github.com/jpt/barlow), both under the SIL Open Font License, bundled through Fontsource.
- Map proportions were informed by [OpenStreetMap](https://www.openstreetmap.org/copyright) (© OpenStreetMap contributors).
- Signs and murals are original artwork in the spirit of the city, not copies. Landmark names are used only to identify places; this is an unofficial fan project.
