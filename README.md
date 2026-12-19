# Canyon Courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
![rank](https://make.fun/badge/best-flight-game-20261219-1200/joshwilsonwill-boop/canyon-courier-flight/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261219-1200/joshwilsonwill-boop/canyon-courier-flight/reward.svg)

A chase-view flight game in plain canvas 2D. You pilot a small courier
plane down a river canyon, thread the numbered delivery gates in order,
mind your fuel and hull, then put her down on the home strip. Built for
the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).
No libraries, no images, no network requests: every cliff, pine, house
and instrument is drawn procedurally, and every sound is synthesised.

## How to play

Open `game/index.html` in a desktop browser, pick a course with 1, 2 or
3, and press Enter. Fly through each glowing gate in sequence. The gold
gate is next; the arrow and distance readout point the way. Centre hits
pay 300, clean gates 150, and consecutive gates build a combo bonus.
Green gates top up your fuel. After the last gate, follow the approach
lights and the glide-slope diamond to the runway and land gently:
touchdown is graded smooth, firm or hard, and the sortie earns a grade
from S to F. Stall if you fly too slowly nose-high, scrape the canyon
walls and the hull suffers, run the tanks dry and you glide.

## Controls

- Arrow keys or WASD: pitch and bank
- Shift / Ctrl: throttle up / down
- Space: air brake
- Mouse hold and drag: steer
- P: pause, R: restart, M: mute, Enter: start

## Courses

- Dawn Run: 8 gates at first light, wide and gentle.
- Canyon Sprint: 11 tighter gates at midday with a crosswind.
- Night Mail: 10 gates by moonlight, lit rings and lit instruments.

## Layout

- `game/index.html` - page shell and canvas
- `game/src/config.js` - courses, palettes, constants
- `game/src/world.js` - river, terrain, gates, village, runway
- `game/src/flight.js` - flight model, scoring, landing judgement
- `game/src/render.js` - chase-view scene renderer
- `game/src/hud.js` - instruments and screens
- `game/src/audio.js` - procedural engine, wind and chimes
- `game/src/input.js` - keyboard and mouse
- `game/src/shots.js` - deterministic screenshot scenes
- `game/src/main.js` - state machine and frame loop
- `main.ts` - copies the game out and writes the dossier
