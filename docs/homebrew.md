# Changing the rules

You can change cards and rules in the app, or in the files. Either way, new games use the changes straight away and games in progress keep the rules they started with.

## In the app

Open `/host` with the host key and choose **Cards** or **Rules**. Press anything to change it.

**Import many at once** takes a CSV file, cells pasted from a spreadsheet, or JSON. It shows what will change, and what is wrong, before you save. Download the current cards to see the columns:

| id       | name     | flags     | cost | copies | gain           | sway | cannon | manual | homebrew | text |
| -------- | -------- | --------- | ---- | ------ | -------------- | ---- | ------ | ------ | -------- | ---- |
| smuggler | Smuggler | toll; sea | 3    | 2      | coin 1; draw 1 | 1    | 1      |        | yes      |      |

- Flags and rewards can be written as ids or as names.
- Leave `id` out and it is made from the name. A name that is already there updates that card.
- Columns you leave out keep what the card had. An empty cell clears it.
- Cards missing from the import stay, unless you tick the box to remove them.

Board spaces, prizes, tricks and settings have spreadsheets of their own on the Rules page. Pictures are added one by one, by pressing a card.

Changes made in the app are laid over the files. Once a card or setting has been changed in the app, editing it in the files does nothing until you put the original back in the app.

## In the files

Everything here is in `content/`. After an edit, run `npm run validate`; it says what is wrong and where, such as `cards.json storm-pilot.gain: "cruw" is not a reward`. New games use the new files straight away, with no restart. Games in progress keep the rules they started with.

Editors such as VS Code complete field names in these files, because each points at a schema.

## A new card

In `packs/drownlight/cards.json`:

```json
"smuggler": {
  "cost": 3,
  "copies": 2,
  "flags": ["toll", "sea"],
  "gain": { "coin": 1, "draw": 1 },
  "reveal": { "sway": 1, "cannon": 1 },
  "homebrew": true
}
```

- `flags`: the spaces it can go to
- `gain`: what it gives when sent
- `reveal`: what it's worth if kept until the end of the round
- `cost` and `copies`: its price and how many are in the shop deck

Then name it in `themes/drownlight/theme.json`, with a picture if you have one:

```json
"card.smuggler": { "name": "Smuggler", "art": "art/card-smuggler.svg" }
```

`gain` can use any resource, any faction with standing, and `draw`, `trick` or `beast`.

## A card the game can't carry out

Set `"manual": true` and put the instruction in the theme as `text`. When the card is sent, the player sees the text and changes the numbers by hand. The log shows what changed. It's the quickest way to try an idea.

## A rule players can switch

Variants are in `packs/drownlight/game.json`. Each option replaces some settings:

```json
{
  "id": "beast-prize",
  "name": "A {resource.beast} doubles your prize",
  "default": "all",
  "options": [
    { "id": "all", "name": "All of it", "set": { "beastPrize": { "multiply": 2, "items": "all" } } },
    { "id": "first", "name": "First item only", "set": { "beastPrize": { "multiply": 2, "items": 1 } } }
  ]
}
```

Any setting can be changed this way: `winAt`, `captainsPerRound`, `handSize`, `strength` and the rest. A longer game is an option with `"set": { "winAt": 12 }`.

## See what a change does

```sh
npm run simulate -- 500
npm run simulate -- 500 beast-prize=none
```

It plays bot games and shows how long they last, who wins by seat, and how often a leviathan wins. The bots are simple, so use it to spot big swings rather than to fine-tune.

## Names in text

`{resource.crew}` puts in a name, `{word.captain+}` its plural, and `{resource.coin*2}` a number with the right form. Renaming something changes it everywhere.

## A second version of the game

Copy `packs/drownlight` and `themes/drownlight` to new folders with a new name, and set `id` in `game.json` and `theme.json` to match. Both then appear when you create a game.
