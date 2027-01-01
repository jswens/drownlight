# Server API

Everything is JSON over HTTP. The types and checks are in `packages/protocol/src/index.ts`, which the server and the web app share.

Send a key as `Authorization: Bearer <key>`. A **player key** is the part of a private link after `#`. The **host key** is printed when the server starts.

| Request                          | Key            | What it does                                                                                                                                   |
| -------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/info`                  |                | The packs and themes a new game can use                                                                                                        |
| `POST /api/games`                | Host           | Creates a game. Returns one private link per person                                                                                            |
| `GET /api/games/:id`             | Player         | Everything a screen needs to open the game: rules, players and view                                                                            |
| `GET /api/games/:id/view`        | Player         | The game as this player may see it, and the number of moves so far                                                                             |
| `POST /api/games/:id/moves`      | Player         | Makes a move: `{ "seq": 12, "move": { "type": "endTurn" } }`                                                                                   |
| `GET /api/games/:id/live`        | Player or host | Server-sent events. `seq` carries the new move number after each change. Not on Firebase, where screens watch the Firestore record `live/<id>` |
| `GET /api/games/:id/history`     | Host           | The whole game: setup, rules, state and every move                                                                                             |
| `GET /api/games?after=…`         | Host           | Every game, latest move first, a page at a time. `next` is the `after` of the next page                                                        |
| `GET /api/games/:id/watch`       | Host           | One game as anyone at the table sees it, with no hidden cards                                                                                  |
| `GET /api/games/:id/hidden`      | Host           | Every player's hidden cards                                                                                                                    |
| `GET /api/games/:id/backup`      | Host           | Everything stored about a game, with links only as hashes                                                                                      |
| `GET /api/packs/:id`             | Host           | A pack's own files, and the changes made to them in the app                                                                                    |
| `PATCH /api/packs/:id`           | Host           | Changes cards, settings and names, all or nothing. See below                                                                                   |
| `PUT /api/themes/:id/items/:key` | Host           | Changes one name or picture. `{}` goes back to the original                                                                                    |
| `POST /api/themes/:id/pictures`  | Host           | Stores a JPG, PNG, WebP or GIF of up to 8 MB. Returns its path                                                                                 |

`history`, `hidden` and `backup` include hidden cards, so don't share it while a game is going.

## Changing rules

`PATCH /api/packs/:id` takes one card or hundreds. Only what is listed changes, and `null` removes an item:

```json
{
  "theme": "drownlight",
  "change": {
    "cards": { "smuggler": { "flags": ["toll"], "cost": 3, "copies": 2 }, "siren-song": null },
    "settings": { "winAt": 12 }
  },
  "names": { "card.smuggler": { "name": "Smuggler" } }
}
```

`change` can hold `cards`, `spaces`, `prizes`, `tricks`, `settings`, and `game` for the other parts of `game.json`. If the game would no longer work, nothing is saved and `error.problems` lists every reason.

## Moves

| `type`        | Other fields                                           | When                                  |
| ------------- | ------------------------------------------------------ | ------------------------------------- |
| `place`       | `card`, `space`, `crew`                                | Your turn, with a captain left        |
| `endTurn`     |                                                        | After placing a captain               |
| `raiseSails`  | `buy` (card ids), `trickOrder` (`win`, `ask`, `never`) | Your turn, before placing             |
| `answerTrick` | `trick` (an id, or `null` to pass)                     | When the battle waits for your answer |
| `adjust`      | `changes`: a list of `seat`, `key`, `to`               | Your turn                             |
| `setVariant`  | `variant`, `option`                                    | Your turn                             |
| `undo`        |                                                        | Your turn, if `view.canUndo` is true  |

`seq` is the number of moves you had seen. If someone has moved since, the server answers `outOfDate`; fetch the view and try again.

## Errors

```json
{ "error": { "code": "illegalMove", "message": "You cannot send that much crew." } }
```

`message` can be shown to players.

| Code           | Status | Meaning                                            |
| -------------- | ------ | -------------------------------------------------- |
| `badRequest`   | 400    | The request isn't shaped right                     |
| `unauthorized` | 401    | The key is missing or wrong                        |
| `notFound`     | 404    | There is no such game, theme or address            |
| `outOfDate`    | 409    | The game has moved on since the `seq` you sent     |
| `tooLarge`     | 413    | The picture is over 8 MB, or the rules over 400 KB |
| `illegalMove`  | 422    | The rules don't allow it                           |
| `internal`     | 500    | A fault in the server. Its log has the details     |
