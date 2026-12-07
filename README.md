# Sunset Strikers — a 5-a-side soccer game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/rohmatnur103/sunset-strikers/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/rohmatnur103/sunset-strikers/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete, original 5-a-side soccer game that plays offline in a desktop
browser from its own files. Amber FC take on Teal United in a 2-minute match
on a striped sunset pitch: dribble, pass, shoot, and beat the keeper before
the clock runs out.

## How to play

- **Move:** WASD or arrow keys (you control the ringed Amber player).
- **Shoot:** Space shoots at the Teal goal; or click anywhere on the pitch to
  aim a shot at that spot.
- **Pass:** X passes to your nearest teammate.
- **Switch player:** Q cycles to the Amber outfielder nearest the ball.
- The nearest Amber player automatically takes a loose ball; the nearest Teal
  defender presses your carrier and can knock the ball loose. Goalkeepers
  shadow the ball and rush out when it gets close.
- A goal pauses play for a celebration, then the conceding team kicks off.
  At 0:00 the match ends and any key starts a rematch.

## Play it

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080 in desktop Chrome
```

Screenshots are staged scenes of the real game (`?shot=start|play|goal|end`).

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` with
`vendor/makefun-game.ts`.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=rohmat-nur-ikhsan&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
