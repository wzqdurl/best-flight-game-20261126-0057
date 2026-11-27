# Ridge Runner — Canyon Courier

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/wzqdurl/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/wzqdurl/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Entry for the [make.fun](https://make.fun/bounty/best-flight-game-20261126-0057) competition `best-flight-game-20261126-0057`: a complete 3D flight game that plays offline in a desktop browser from its own files.

## The game

You are a canyon courier flying a bush plane through a river valley in the mountains. Three missions, one valley:

- **Ring Run** — thread 8 glowing rings down the canyon before the fuel runs dry.
- **Strip Landing** — take off, fly the circuit, and put her down gentle on the mountain airstrip.
- **Beacon Dash** — race the clock to the far beacon through gusts off the ridge.

Fly with the arrow keys (pitch and bank), W/S for throttle, or drag with the mouse. Below 58 kt the wing stalls; fuel burns with the throttle; the canyon does not forgive a hard landing.

Everything is drawn in code: the procedural canyon terrain, the river, the runway, the low-poly plane, the drifting clouds — and the engine drone and wind are synthesised with WebAudio. No downloaded assets, no network.

## Play it

Serve `game/` with any static server and open `index.html` in desktop Chrome:

```sh
cd game && python3 -m http.server 8080
```

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output and writes `dossier.json` with the kit's `buildDossier`.
- `game/` — the playable game: `index.html`, `style.css`, `src/` (one file per job: config, noise, terrain, sky, plane, input, hud, audio, missions, autopilot, main), and `vendor/three.module.min.js` (Three.js, vendored).
- `screenshots/` — real renders of the game's own code in the browser.
