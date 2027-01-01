# Architecture

```
 content/*.json, art            the game's data: rules, names, pictures
        │  checked by packages/content
        ▼
 packages/engine                applyMove(pack, state, seat, move) → new state
        ▲                 ▲
        │                 │
 packages/server      packages/web          both also use packages/bots
 owns every game      draws it, one folder per display mode
 stores, move log     sends moves, never decides anything
        ▲                 │
        └── packages/protocol ──┘
```

Packages only depend on ones above them in this drawing. `packages/engine/test/boundaries.test.ts` enforces it.

## The ideas it rests on

**The engine is one pure function.** It takes a game and a move and returns the next game. It never touches the screen, the network or the disk, so the same code runs on the server, in tests, in the simulator and in the demo.

**A game is its setup plus its moves.** Randomness comes from a seed kept in the state. Replaying the log gives exactly the same game, which a test checks. The server also stores the latest state, so it doesn't replay on every request.

**The server decides.** A browser sends "place this card there"; the server checks it, saves the move and the new state in one transaction, and only then tells anyone.

**Players only get what they may see.** `publicView` lists what everyone sees, and `viewFor` adds a player's own cards, so something new in the state stays hidden until someone adds it there. The host's window gets `publicView` too, and asks for hidden cards separately.

**Rules are data where they can be.** Cards, costs, rewards and numbers come from the pack. A homebrew variant is a set of settings to replace. Code is needed only for a new kind of effect.

**A game keeps the rules it started with.** The pack is copied into the game when it is created, so editing a card never changes a game in progress.

**Changes made in the app are kept apart from the files.** `content/src/pack-edits.ts` lays them over the pack's own files, one value per card or setting, so a new version of the files still comes through. If the two no longer fit together, new games use the files alone until the host sorts it out. The forms and spreadsheet columns on `/host` both come from the lists in `content/src/pack-fields.ts`.

## Where the layout comes from

- **boardgame.io**: a pure reducer, a player view that strips secrets, seeded randomness in the state, and storage behind an interface.
- **terraforming-mars**: client, server and shared code kept apart, a swappable database, and a private link per player instead of accounts.
- **Board Game Arena Studio**: static game material in its own files, and art apart from logic.

## What happens on a move

1. `web/ui` calls `session.submit(move)`. A session is a game on the server (`online/`) or on the device (`local/`); the screens can't tell which.
2. `POST /api/games/:id/moves` carries the move and the number of moves the player had seen. If the game has moved on, the server says so and the screen catches up.
3. `GameService` runs the engine, appends to the log, lets bots answer, then tells open screens and the turn alerts.
4. Screens fetch their own view.

How a screen hears about a move depends on where the server runs. The server says which way when a game is opened.

## The database

`data/games.db` is SQLite with two tables. `games` has the setup, the rules copy, the seats and the latest state as JSON. `moves` has one row per move and is never edited. Links are stored only as hashes. `GET /api/games/:id/history` with the host key returns a whole game for debugging or replays. [api.md](api.md) lists every request.

## On Firebase

`server/src/server.ts` puts the parts together for one computer with a disk. `server/src/firebase/app.ts` does it for Firebase, where nothing in memory or on disk outlasts a request. The rules, services and web API are the same code, and `server/test/suite.ts` runs the same tests on both.

| Part                    | One computer                      | Firebase                                               |
| ----------------------- | --------------------------------- | ------------------------------------------------------ |
| Games and move log      | SQLite, `games/sqlite-store.ts`   | Firestore, `firebase/game-store.ts`                    |
| Changed rules           | `edits.json` beside the pack      | Firestore, `firebase/pack-edits.ts`                    |
| Changed names           | `overrides.json` beside the theme | Firestore, `firebase/theme-edits.ts`                   |
| Added pictures          | `uploads/` beside the theme       | Cloud Storage. The server sends browsers there         |
| Telling open screens    | A stream from the server          | Screens watch `live/<game>`, which holds only a number |
| Who was alerted last    | Memory                            | Firestore, `alerts/<game>`                             |
| The web app and its art | The server sends the files        | Firebase Hosting sends them                            |

`firebase/*.rules` lets browsers read `live/<game>` and added pictures, and nothing else. Hidden cards depend on that, so `firebase.emulator.ts` tests it.

Firestore has no migrations. Give a new field a default when it is read, because old games won't have it.

## How to add…

| To add                                           | Do this                                                                                                                                                                          |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A card, space, prize, trick, resource or faction | Edit `content/`. See [homebrew.md](homebrew.md)                                                                                                                                  |
| A new kind of effect                             | Name it in `SPECIAL_EFFECTS` (`engine/src/pack.ts`), handle it in `engine/src/effects.ts`, name it in the theme                                                                  |
| A new setting                                    | Add it to `Settings` (`engine/src/pack.ts`) and the schema (`content/src/pack-schema.ts`), add it to `RULE_FIELDS` (`content/src/pack-fields.ts`), then read it where it matters |
| A new move                                       | One file in `engine/src/moves/`, listed in `moves/index.ts`, plus its shape in `protocol`                                                                                        |
| A display mode                                   | One folder in `web/src/ui/modes/`, listed in `modes/index.ts`                                                                                                                    |
| Another alert channel                            | One function in `server/src/notify/channels.ts`                                                                                                                                  |
| Another database                                 | A class that implements `GameStore` (`server/src/games/store.ts`). Run `server/test/suite.ts` against it                                                                         |

## Known limits

- There are no accounts. A private link is the key to a seat, so treat it like a password.
- One server process at a time, except on Firebase. SQLite and the live stream both assume it.
- Turn alerts go to one group chat per server, not one per game.
