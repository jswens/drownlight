# Working on this project

Read `docs/architecture.md` first. Run `npm run check` before you call anything done.

- **Keep the engine pure.** `packages/engine` imports nothing outside itself. No dates, no `Math.random`, no I/O. Use the helpers in `random.ts`.
- **Put rules in `content/`, not in code**, whenever a number or a list can express them.
- **Never decide a rule in the web app.** Ask the engine (`whyBlocked`, `maxCrew`, `spaceCost`) so the screen and the server agree.
- **Never show a hard-coded name.** Use `theme.name(key)` or `t('… {word.captain} …')`, because players rename things.
- **Hidden information stays on the server.** Anything added to `GameState` is private until it is added to `publicView` or `viewFor`. Never put a secret in a log event.
- **The move log is forever.** Changing what an existing move does breaks replays of old games. Add a new move or setting instead.
- **Database changes** go at the end of `MIGRATIONS`. Never edit one that has shipped.
- Code runs straight from TypeScript in Node: include `.ts` in imports, and don't use enums, namespaces or constructor parameter properties.
- Add a test with every rule. `packages/engine/test/helpers.ts` has what you need to set up a position.
