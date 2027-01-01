# To do

What is planned next. Tick a task off in the pull request that does it.

## Keep the art on each player's device

The aim: a player downloads the art once, the first time they open the game, and never again unless a picture changes. This matters once there are a couple of hundred cards, both for phones on slow connections and for the free download allowance.

- [ ] Download all the art in the background the first time someone opens a game, after the board is on screen, and keep it on the device with a service worker.
- [ ] Show pictures from the device first, so later visits don't fetch or re-check them.
- [ ] Give built-in art a new address whenever the picture changes, as uploaded pictures already have, so nobody is stuck with an old one.
- [ ] When a picture is replaced, fetch only the new one and remove the old one from the device.
- [ ] Hold off on slow or data-saving connections, and carry on later if the download was cut short.
- [ ] Test with 200 pictures on a real iPhone and Android phone: the second visit should download no art. Check how long an iPhone keeps it.

## Hosting

- [ ] Put the game on a real Firebase project and play a game on real phones.
- [x] Build the management window: every game, whose turn it is, the live board, and hidden cards behind a button.
- [x] Add a button there that downloads every game as a backup.
- [ ] Load a backup back in.

## Cards and rules

- [x] Change cards and rules in the host's window, one by one or with an import.
- [ ] Add many pictures at once, matched to cards by file name.
