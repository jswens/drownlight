/** The rules engine. Pure TypeScript: no screens, no network, no storage, no config files. */
export * from './pack.ts';
export * from './state.ts';
export * from './move.ts';
export { applyMove, waitingFor } from './apply.ts';
export { createGame, replay, type GameSetup, type LoggedMove } from './setup.ts';
export { ownCards, publicView, viewFor, type OwnCards, type PlayerView, type PublicPlayer, type PublicView } from './view.ts';
export { settingsFor, defaultVariants } from './settings.ts';
export { cardFits, maxCrew, spaceCost, whyBlocked, type Blocked, type Board } from './spaces.ts';
export { isPresent, prizeFor, rankBattle, strengthOf } from './battle.ts';
export { revealTotal } from './moves/raise-sails.ts';
