# The Pond Wakes Up

A live, animated picture of Choate Pond at Pace University Pleasantville, driven by real sensor data. No charts.

**Live:** https://hackthon-fall-2026.vercel.app

Built in five hours for the Pace Coding Club Friday the 13th Hackathon (November 13, 2026). It won first place.

## What you're looking at

- **Water color:** the water temperature
- **Murky water:** the turbidity (how cloudy the water is)
- **Fish:** the oxygen level. They gulp at the surface when it's low.
- **Rain, snow, lightning and wind:** readings from the weather station by the pond
- **Piano:** plays the data. Warmer water raises the key, and more oxygen means more notes.
- **Jump to buttons:** real moments from the record, like the biggest storm and the lowest oxygen
- **Sensor problems:** a chart of every gap, stuck reading, glitch and sensor swap in the year. Tap one to jump to that moment
- **Click any animal or cloud:** shows a fact and the reading behind it

## Where the data comes from

[Blue CoLab](https://github.com/bluecolab/data-repo) at Pace runs two stations at the pond:
- **AlanT:** sensors in the water. It replaced the old **Alan** station in December 2026.
- **Odin:** a weather station on the shore

- **Live mode** pulls the last 7 days from the Blue CoLab API. It joins Alan's readings up to the swap with AlanT's after it, and says which sensor the newest reading came from.
- **Replay mode** uses `public/data/pond.json`: every hour of 2026 so far (8,539 hours, Jan 1 to Dec 22), from Alan until Dec 17 and AlanT after. A note marks the sensor swap, and each sensor is cleaned on its own so nothing blends across it.
- AlanT has no pH sensor, so from Dec 17 on, the site shows **dissolved solids** in pH's place.
- Alan sent nothing from Aug 13 to Sep 4, 2026. Replay marks that stretch as "Sensor offline."
- Wind that reads the exact same nonzero speed for 5 hours or more is a frozen sensor, so it's dropped (4 times in 2026).

### Keeping old data

The API only goes back 5 weeks per request, and live mode only shows 7 days, so old readings have to be saved. Run this every few weeks:

```
npm run fetch   # saves every 2026 reading to data/raw/api/ (only on your computer, not in git)
npm run data    # rebuilds public/data/pond.json from it
```

Then commit `public/data/pond.json`.

## Run it

You need Node 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app locally |
| `npm run build` | Builds the site into `dist/` |
| `npm run fetch` | Saves every 2026 reading from the API to `data/raw/api/` (needs Python 3) |
| `npm run data` | Rebuilds `pond.json` from those saved readings |

## Files

```
src/usePond.js         runs everything: data, clock, live vs replay
src/lib/data.js        loads and reads the sensor data
src/lib/scene.js       draws the pond
src/lib/audio.js       makes the music
src/lib/creatures.js   what each animal says when clicked
src/lib/health.js      the plain-words mood line
src/components/        header, controls, compass, popups, sensor problems chart
scripts/fetch_year.py  saves the raw readings from the API
scripts/prep_data.py   cleans them into hourly replay data
```

## Hosting

The site is hosted on Vercel and deploys automatically on every push to `main`. `vercel.json` passes `/api` calls through to the Blue CoLab API, because that API blocks direct calls from a browser.

## Good to know

- The animals are illustrations driven by the readings, not a wildlife count.
- Ice and snow are drawn from temperature, because there's no ice sensor.
- Animal facts are general facts about New York pond species, from sources like NYS DEC.

## Team

Zoheb Khan and Nahim Cagua. Built with help from Claude and Codex (AI). Data from Blue CoLab.
