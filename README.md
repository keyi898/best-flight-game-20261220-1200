# FROSTLINE — Aurora Mail Run

![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261220-1200/keyi898/best-flight-game-20261220-1200/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261220-1200/keyi898/best-flight-game-20261220-1200/reward.svg)

Entry for the [make.fun best flight game bounty](https://make.fun/c/best-flight-game-20261220-1200).

A polar-night mail run in a crimson ski-plane over an aurora-lit fjord:
thread five amber rings, drop medicine over the clearing, photograph the
aurora at the beacon tower, then land on the lit ice strip. Throttle/energy
flight model with stall, fuel, hull damage, chase and cockpit views, lit
round gauges, compass ribbon and a fjord minimap. Hand-rolled 3D projection
on canvas 2D — no engine, no assets, no network.

## Play

Serve `game/` with any static HTTP server and open `index.html` in desktop
Chrome. W/S throttle, arrows or A/D bank and climb, mouse steers gently,
SPACE drops the crate, F takes the photograph, C switches view, P pauses,
M mutes, R restarts.

## Layout

`game/` is the playable game (source split by job under `game/src/`),
`screenshots/` holds real renders, `main.ts` hands the entry in and writes
the dossier via `vendor/makefun-game.ts`. MIT licensed.
