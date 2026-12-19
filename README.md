# best-flight-game-20261219-1200

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/zhliu2878-cell/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/zhliu2878-cell/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Lantern Post** — an island mail flight. Thread glowing lantern gates over a
low-poly archipelago, drop parachute parcels onto village postboxes with a
live drop sight, mind fuel, hull, stall and storm gusts, then bring her home
to the lit strip at Homefield. Three routes: a gentle Dawn Round, the Long
Post across the whole chain, and a dusk Storm Letter in rain and crosswind.

Full instruments are lit the whole way: compass ribbon, speed and altitude
tapes, artificial horizon, throttle/fuel/hull bars, gear/flap/brake lamps
and a chart of the Lantern Chain. Every sound — engine, slipstream, gate
chimes, parcel thud, landing fanfare — is synthesised live with WebAudio.
No engine, no assets, no network: canvas 2D and numbers.

## Run it

```sh
node serve.ts        # then open http://localhost:8419/
```

Or serve `game/` with any static file server and open `index.html`.

Controls: mouse or arrow keys steer, W/S throttle, Space drops a parcel,
F flaps, G gear, B brake, C cockpit view, P pause, M mute, R restart.
Land northbound on the lantern-lit strip, slow, gear down, gentle.

## Hand it in

```sh
node main.ts         # copies game/ + screenshots/ to /output, writes dossier.json
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
