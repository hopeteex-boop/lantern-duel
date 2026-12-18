# Lantern Duel

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/hopeteex-boop/lantern-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/hopeteex-boop/lantern-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

A night-market card duel against Madame Vex, the Kite Widow. Her hand is
face up and her intent is telegraphed in lights — the game is deciding how
to answer it.

## How it plays

- **Four suits, colour + shape:** Lantern (amber circle, raw damage), Tea
  (teal triangle cup, draw & mend), Kite (rose diamond, pierces shields),
  Drum (violet square, guard & rally).
- **Suit chains:** each card you play in a turn of a suit you have already
  played gains +1 power per earlier card of that suit — the 2nd Lantern
  burns +1, the 3rd +2. Order matters: draw first to find chain pieces,
  War Drum before attacks, Tailwind to afford the finisher.
- **Readable rival:** Madame Vex holds four face-up cards; the one(s) she
  will play glow with a NEXT tag and the intent banner spells out the
  numbers (ATTACK 10, SHIELD +8, HEAL 7, CHARGE +4). She mends when hurt,
  charges when you turtle, and plays two cards a turn from turn 3.
- **Counterplay:** every intent has a specific answer, tracked live on the
  banner (COUNTER OPEN → COUNTER READY). Gain shield and her attack is
  broken — halved, and she takes 3 counter damage. Kite attacks into her
  SHIELD intent deal +3 and strip her existing shield. Damage dealt
  interrupts her HEAL point for point. Playing 3+ cards fizzles her
  CHARGE. Cards that answer the current intent are tagged on their face
  (BREAKS ATTACK / PIERCE +3 / INTERRUPTS), so the same hand plays
  differently against each telegraph.
- You have 30 life, Madame Vex 42. Shield pools halve at the start of your
  turn (spend it or lose it), energy grows 3 → 5, 24-card deck, discard and
  reshuffle. Click a card or press 1–5; Enter ends the turn.
- Cards fly and flip to the table, damage numbers float, portraits shake,
  paper lanterns rise on victory and the market dims on defeat. Sound is
  WebAudio bleeps, started on first click.

## Run it

```sh
node serve.ts        # play at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in bundle + dossier.json
```

Plain HTML/CSS/JS, no build step, no assets, no network — everything is
drawn with CSS and inline SVG. Node 22+ for the two `.ts` scripts
(standard library only).

## Source layout

| File | Job |
| --- | --- |
| `game/index.html` | stage skeleton and backdrop |
| `game/style.css` | night-market table, cards, overlays, effects |
| `game/src/deck.js` | suits, card pool, deck building, seeded RNG |
| `game/src/state.js` | rules: chains, damage, turn flow, staged shot scenes |
| `game/src/ai.js` | Madame Vex: her cards and telegraphed intent |
| `game/src/render.js` | all DOM drawing |
| `game/src/effects.js` | sound, floating numbers, shake, flying cards, lanterns |
| `game/src/main.js` | input and turn wiring |
| `main.ts` / `serve.ts` | make.fun hand-in / local static server |
| `vendor/makefun-game.ts` | make.fun's vendored library, unchanged |

MIT — see [LICENSE](LICENSE).
