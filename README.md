# Cureocity Hub — dummy site

The static site behind **https://cureocity-hub-dummy.vercel.app**. This repo holds exactly what is deployed there.

| Page | URL | Files |
|---|---|---|
| The Hub (home) | `/` | `dist/index.html`, `dist/styles.css`, `dist/app.js` |
| Health Agent (Orb) | `/orb/` | `dist/orb/` |
| Weight Loss | `/weight-loss/` | `dist/weight-loss/` |

Images, video and fonts are in `dist/assets/`. The weight-loss page's images are in folders starting `wl-`.

## Stack

Plain HTML, CSS and JavaScript. There is no framework, no build step and no dependencies. Vercel serves `dist/` as it is (see `vercel.json`).

## Run it locally

```bash
cd dist
python3 -m http.server 8000
```

Then open http://localhost:8000/weight-loss/.

## Deploy

The site is the Vercel project `cureocity-hub-dummy`, deployed with the Vercel CLI from this folder:

```bash
npx vercel deploy --prod
```

`vercel.json` sets `outputDirectory: "dist"`, with no build or install command.

## Weight-loss page notes

- **Two layouts.**
  - **Laptop and tablet:** the hero, the test, the "smaller number" sheet, and Workouts/Food are held while you scroll. "We stay" turns a ring.
  - **Phones (≤760px, `html.wl-mob`):** nothing is held. The steps are swipe cards, and each section's arrival follows the scroll through the `--rise` CSS variable (0 → 1). Numbers count up. A phone held sideways gets the still layout.
  - **Reduced motion:** gets the still page everywhere.
- **Enquiries** open WhatsApp with a prefilled message (`data-enquiry` links).
- **The coach call-back form** checks its fields but does not send them anywhere yet. It needs an endpoint or CRM.
- **Sample figures:** the numbers on the result cards (BMI, HbA1c, kg and so on) are samples.
