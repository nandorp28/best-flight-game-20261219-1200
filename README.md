# EMBERBASIN — fly 9 caldera sorties, thread 37 rings, make 4 drops, land 3 airfields through storm and dead-stick night

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/nandorp28/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/nandorp28/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An original flight game for the [make.fun](https://make.fun) "best flight game"
bounty: [make.fun/bounty/best-flight-game-20261219-1200](https://make.fun/bounty/best-flight-game-20261219-1200).

You fly the Kite-9 survey plane over Emberbasin, a terraced volcanic caldera
with a crater lake, steam vents, villages and three strips. Nine sorties —
dawn ring runs, a medicine drop, a timed vent-gate run, a lake rescue, a slow
photo survey, firebreak water drops, a dusk crosswind landing, a storm-front
sortie and a dead-stick night glide — with fuel, damage, stall, flaps, gear,
wind and graded landings (greased / firm / hard / belly / ditched / crash).
Bank credits, buy 3 refits, earn 8 feats.

## Play

Serve the `game/` folder with any static server and open `index.html` in
desktop Chrome. No build step, no network requests, no libraries.

## Controls

- ↑ / ↓ pitch (push / pull), ← / → bank, Q / E rudder
- W / S throttle (or mouse wheel), Space brakes
- F flaps, G gear, B drop cargo
- Mouse steers when it moves; click buttons on the menu
- C chase/cockpit camera, P pause, R restart sortie, M mute

## Layout

- `game/src/world-caldera.js` — terrain, villages, airfields, scatter
- `game/src/missions-sorties.js` — the 9 sorties, weather, refits, feats
- `game/src/flight-model.js` — throttle/bank/pitch, stall, fuel, damage, landing grades
- `game/src/render-terrain-sky.js` — chase camera, ground, runways, rings, weather
- `game/src/render-aircraft.js` — the Kite-9 and its lit cockpit
- `game/src/hud-instruments.js` — ALT/SPD/HDG, compass, attitude, minimap
- `game/src/screens-briefing.js` — menu, briefing, refit shop, debrief
- `game/src/audio-engine.js` — procedural WebAudio engine, wind, chimes
- `game/src/input-controls.js` — keyboard and mouse
- `game/src/main-game-loop.js` — season flow, objectives, autopilot, frame composition

MIT licensed; see `LICENSE`.
