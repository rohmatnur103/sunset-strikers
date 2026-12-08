# Sunset Strikers — a 5-a-side soccer game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/rohmatnur103/sunset-strikers/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/rohmatnur103/sunset-strikers/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete, original 5-a-side soccer game that plays offline in a desktop
browser from its own files. Amber FC take on Teal United in a 2-minute match
on a striped sunset pitch: shape the move with passes and through balls,
beat the press with a burst of pace, and beat the keeper before the clock
runs out.

## How to play

- **Move:** WASD or arrow keys (you control the ringed Amber player).
- **Sprint:** hold Shift — sprinting drains stamina, and a winded player
  runs slower, so save it for the run that matters.
- **Shoot:** Space shoots at the Teal goal, aiming at the corner farthest
  from the keeper; or click anywhere on the pitch to aim a shot at that
  spot. Close in the shot stays low and driven, from distance it rises
  and dips.
- **Pass:** X passes to your freest teammate — or threads a through ball
  into space when a runner is on.
- **Switch player:** Q cycles to the Amber outfielder nearest the ball.
- The nearest Amber player automatically takes a loose ball; one Teal
  defender presses your carrier while a second holds goal-side and cuts
  the passing lane. Goalkeepers shadow the ball, rush out when it gets
  close, parry fast shots and catch slow ones, then start the next attack.
- Every player has traits by role: forwards are quicker and finish
  better, defenders tackle better. A goal sends the crowd roaring and
  the confetti flying, then the conceding team kicks off. At 0:00 the
  match ends, the full-time screen shows the score and the match
  statistics (shots, passes, tackles, saves, interceptions, pass
  accuracy), and any key starts a rematch.

## Play it

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080 in desktop Chrome
```

Screenshots are staged scenes of the real game (`?shot=play|goal|end|start`).
The cover is the play scene: a through ball in flight, both teams in
frame, the ball and its trail visible at a glance.

## Headless balance check

```sh
node simtest.mjs
# plays 40 autopilot matches with different seeds and reports goals,
# shots, passes, tackles, saves and 0-0 matches
```

(`simtest.mjs` lives beside the entry, not in it, so it ships nothing.)

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` with
`vendor/makefun-game.ts`.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=rohmat-nur-ikhsan&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
