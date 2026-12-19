# makefun-flight-game-20261219

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/gptdouyin/makefun-flight-game-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/gptdouyin/makefun-flight-game-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Aurora Runway — Dawn Patrol.** A complete flight game in plain static files:
take off from a valley strip at sunrise, thread eight glowing rings around a
lake, amber fields, wind turbines and snow-capped peaks, then bring the little
monoplane home and land her on the centreline. Chase and cockpit cameras, a
full HUD (speed, altitude, vertical speed, compass, throttle, artificial
horizon, valley map), stall and terrain warnings, synthesized engine sound,
and a judged landing with score, grade and a saved best. No libraries, no
network — it plays offline from its own files.

**Controls:** SHIFT/CTRL throttle · ↑/↓ climb/descend · ←/→ or A/D bank ·
mouse steer · wheel throttle · SPACE airbrake · C cockpit · P pause · M mute.
Touch drag steers; two fingers add throttle.

## Run it

```sh
python3 -m http.server --directory game 8765
# then open http://localhost:8765
```

Hand-in program (copies `game/` and `screenshots/` to the output directory
and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=dmbxhkt9&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
