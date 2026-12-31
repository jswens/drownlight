# Drownlight

A turn-based board game for friends to play on their phones, a move at a time. The rules, names and pictures are files you can edit, so it doubles as a workshop for homebrew.

The game, its setting, its cards and its art are original.

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer.

```sh
npm install
npm start
```

Open http://localhost:3000. The server prints a **host key**, which you need to create games and change art. Creating a game gives you one private link per player.

To try it alone, choose **Play now** on the first page. To let friends join from outside your home, and to get turn alerts in Telegram or Slack, see [Hosting](docs/hosting.md).

## Where things are

| Folder                       | What it holds                                                        |
| ---------------------------- | -------------------------------------------------------------------- |
| `content/packs/drownlight/`  | Rules: cards, spaces, prizes, tricks, settings and homebrew variants |
| `content/themes/drownlight/` | Names and pictures                                                   |
| `packages/engine/`           | How the game works. No screens, network or storage                   |
| `packages/server/`           | Runs games, keeps the state and move log, sends turn alerts          |
| `packages/web/`              | Everything players see, with one folder per display mode             |
| `packages/content/`          | Reads and checks the files in `content/`                             |
| `packages/protocol/`         | What the server and the web app say to each other                    |
| `packages/bots/`             | Computer players                                                     |

## Guides

- [How to play](docs/how-to-play.md): the rules of the game
- [Changing the rules](docs/homebrew.md): new cards, options and whole variants
- [Hosting](docs/hosting.md): Firebase, your own PC or a VPS, turn alerts, backups and fixes
- [To do](docs/todo.md): what is planned next
- [Architecture](docs/architecture.md): how the code fits together and where to add things
- [Server API](docs/api.md): requests, moves and errors
- [CLAUDE.md](CLAUDE.md): ground rules for coding agents

## Commands

| Command                                     | What it does                                            |
| ------------------------------------------- | ------------------------------------------------------- |
| `npm start`                                 | Builds the app and runs the server                      |
| `npm run dev`                               | Runs both with live reload, at http://localhost:5173    |
| `npm run check`                             | Types, content and tests. Run it before you commit      |
| `npm run validate`                          | Checks the content files and says where a mistake is    |
| `npm run simulate -- 500 beast-prize=first` | Plays 500 bot games to show what a rule change does     |
| `npm run test:firebase`                     | Tests the server against Firebase's emulator            |
| `npm run deploy:firebase`                   | Builds everything and puts it on Firebase               |
| `npm run build:demo`                        | A version without a server, for one person against bots |

## Status

Version 0.1, an early build. The rules, the server and the screens work together, and the automated tests cover whole games, restarts, replays and who can see what.

Not tried yet:

- Telegram and Slack alerts against the real services
- Running the server on Windows
- Running on Firebase itself, as opposed to its emulator
- Playing on real phones, as opposed to phone-sized browser windows

Not built yet: accounts, a card builder in the app, and alerts per game rather than per server.
