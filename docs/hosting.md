# Hosting

Drownlight runs on Firebase, or as one Node.js process with one folder of data on a computer of yours. Both need Node 22.18 or newer to build.

## On Firebase

The game is always reachable and there is no computer to look after. It uses Firebase Hosting, one Cloud Function, Firestore and Cloud Storage. Play among friends should stay inside [the free allowances](https://firebase.google.com/pricing), but the project must be on the Blaze plan, which needs a card and charges for anything above them.

**Set up the project, once**

1. In the [Firebase console](https://console.firebase.google.com), create a project for Drownlight alone and move it to the Blaze plan. Set a budget alert.
2. Under **Firestore Database**, create the default database in Native mode, in `us-central1`.
3. Under **Storage**, create the default bucket, in `us-central1`. The free allowance covers only a few US regions.
4. Under **Project settings**, add a **Web app**. No code needs copying. Without it, a friend's move only shows up after you switch away and back.

**Put the game online**

```sh
npm ci
npx firebase-tools@16.0.1 login
npx firebase-tools@16.0.1 functions:secrets:set HOST_KEY --project <project id>
npm run deploy:firebase -- --project <project id>
```

Choose a long, random host key: it creates games and shows every card. The first deploy may ask to turn on some Google services and how long to keep old builds. The game is then at `https://<project id>.web.app`.

**Deploy by itself after each change**

`.github/workflows/check.yml` can deploy `main` once its tests pass. Do the first deploy by hand. Then, in the repository's settings under **Secrets and variables → Actions**:

- Add a variable `FIREBASE_PROJECT` with the project id. Nothing is deployed without it.
- Add a secret `FIREBASE_SERVICE_ACCOUNT` with the JSON key of a Google Cloud service account that may deploy: Firebase Admin, Cloud Functions Admin, Cloud Run Admin, Secret Manager Admin and Service Account User. If a deploy is refused, the error names the role that is missing.
- For turn alerts, add the settings below as secrets of the same names.

**Good to know**

- For turn alerts when deploying by hand, put the settings in `firebase/.env`, which is kept out of git. `PUBLIC_URL` is only needed with a domain of your own.
- Rules, names and pictures changed in the app are kept in Firebase. `edits.json`, `overrides.json` and `uploads/` on your computer are not deployed.
- The first visit after a quiet spell is slower, because the function has to start.
- Games are not backed up by themselves. Use the button in the host's window now and then.
- `npm run test:firebase` tests all this on your computer, without a project. It needs Java 25 or newer.

## On your own computer

```sh
npm install
npm start
```

It runs at http://localhost:3000. Anyone on your home network can use your computer's address in place of `localhost`, if your firewall allows port 3000.

Friends elsewhere need a tunnel, which gives your computer a public HTTPS address. The game is only up while the computer is awake.

**With Cloudflare Tunnel**, create a tunnel in a Cloudflare account and point it at `http://localhost:3000`. Don't use the quick, no-account kind for real games: it doesn't carry the live updates, and its address changes every time it starts. Moves would still work, but a friend's move would only show up after you switch away and back.

Then copy `.env.example` to `.env`, set `PUBLIC_URL` to the public address and restart.

## On a small VPS

On a Linux server with a domain name pointing at it:

```sh
git clone <your repository> /opt/drownlight
cd /opt/drownlight
npm ci
npm run build
cp .env.example .env   # set PUBLIC_URL
```

Keep it running with systemd, in `/etc/systemd/system/drownlight.service`:

```ini
[Unit]
Description=Drownlight
After=network.target

[Service]
User=drownlight
WorkingDirectory=/opt/drownlight
ExecStart=/usr/bin/npm run serve
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

The `drownlight` user must be able to write to `data/` and `content/`.

Put a web server in front for HTTPS. With [Caddy](https://caddyserver.com), this is the whole `Caddyfile`:

```
play.example.com {
	reverse_proxy localhost:3000
}
```

Block port 3000 in the firewall, so players can only come in over HTTPS.

## The host's window

Open `/host` on your game's address, on a phone or a computer, and enter the host key. It lists every game with whose turn it is and when the last move was made. Open one to watch the board, each player's pieces and the log, which update as people play.

Hidden cards stay covered until you press **Reveal hidden cards**. Before that they are not even sent to your screen, so you can use the window for a game you're playing in.

**Download every game** saves one file with all games and moves. There is no way to load it back in yet. It holds hidden cards, but no working player links.

The **Cards** and **Rules** pages change what new games are made of, one thing at a time or with an import. See [Changing the rules](homebrew.md#in-the-app).

## Settings

On a computer of yours, set these in `.env` or as environment variables.

| Setting                                  | What it does                          | If you leave it out               |
| ---------------------------------------- | ------------------------------------- | --------------------------------- |
| `PUBLIC_URL`                             | The address in turn alerts            | `http://localhost:3000`           |
| `PORT`                                   | The port to listen on                 | `3000`                            |
| `HOST_KEY`                               | Needed to create games and change art | Made once, in `data/host-key.txt` |
| `CONTENT_DIR`                            | Where rules, names and art are        | `content/`                        |
| `DATA_DIR`                               | Where the database is                 | `data/`                           |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Turn alerts to a Telegram group       | No Telegram alerts                |
| `SLACK_WEBHOOK_URL`                      | Turn alerts to a Slack channel        | No Slack alerts                   |

`.env` and `data/` are kept out of git, because both can hold keys.

## Turn alerts

One message goes to one group chat when it becomes someone's turn. The link in it holds no key, so it's safe for everyone in the group to see. Each player must open their private link once on their phone first; after that, the link in the chat works for them.

**Telegram**

1. Message [@BotFather](https://t.me/BotFather), send `/newbot`, and copy the token it gives you.
2. Add the bot to your group and send any message that starts with `/`.
3. Open `https://api.telegram.org/bot<token>/getUpdates` and find `"chat":{"id":…`. A group's id starts with a minus sign.
4. Put both in `.env` and restart.

**Slack**: create an app at [api.slack.com/apps](https://api.slack.com/apps), turn on Incoming Webhooks, add one to a channel, and put its address in `.env`.

If an alert fails, the server prints why and the game carries on.

## Installing it on a phone

Open the game over HTTPS in Chrome on Android and choose **Install app** or **Add to Home screen** from the menu. On an iPhone, use Share, then **Add to Home Screen** in Safari.

## Backing up

On a computer of yours: stop the server first, then copy `data/`. While it runs, recent moves can be in the extra files beside `games.db`, so copying that one file isn't enough.

Changes made in the app under **Names and art** are saved in `content/themes/<theme>/overrides.json` and `uploads/`. Changed cards and rules are in `content/packs/<pack>/edits.json`. Commit them to git, or back them up with the data. Anywhere, **Download everything** on the host's Rules page saves the rules and names as one file you can import again.

## Updating

On a computer of yours:

```sh
git pull
npm ci
npm run build
```

Then restart. Database changes are applied by themselves. Games in progress carry on with the rules they started with.

## When something is wrong

| What you see                                    | What to do                                                                                    |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------- |
| "Open the game with your own private link"      | This device doesn't have that player's key. Open the private link again                       |
| "That host key is not right"                    | Use the key the server prints when it starts, or on Firebase the one you chose                |
| "The web app has not been built yet"            | Run `npm run build`                                                                           |
| The server stops at once and lists problems     | A file in `content/` has a mistake. The message says which                                    |
| Moves only appear after switching away and back | The tunnel or proxy is blocking live updates. See Cloudflare Tunnel above                     |
| A player lost their link                        | Links can't be shown again, because only a hash is stored. Look in the chat where you sent it |
