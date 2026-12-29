# Hosting

The server is one Node.js process and one folder of data. It needs Node 22.18 or newer and nothing else.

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

## Settings

Set these in `.env` or as environment variables.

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

Stop the server first, then copy `data/`. While it runs, recent moves can be in the extra files beside `games.db`, so copying that one file isn't enough.

Changes made in the app under **Names and art** are saved in `content/themes/<theme>/overrides.json` and `uploads/`. Commit them to git, or back them up with the data.

## Updating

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
| "That host key is not right"                    | Use the key the server prints when it starts                                                  |
| "The web app has not been built yet"            | Run `npm run build`                                                                           |
| The server stops at once and lists problems     | A file in `content/` has a mistake. The message says which                                    |
| Moves only appear after switching away and back | The tunnel or proxy is blocking live updates. See Cloudflare Tunnel above                     |
| A player lost their link                        | Links can't be shown again, because only a hash is stored. Look in the chat where you sent it |
