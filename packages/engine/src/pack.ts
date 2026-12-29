/** The shape of a game pack: everything about a game that lives in config files, not code. */

/** Quantities keyed by resource, faction (standing) or special effect id, e.g. `{ coin: 2, draw: 1 }`. */
export type Amounts = Record<string, number>;

export interface Card {
  /** Which spaces this card can go to. */
  flags: string[];
  /** Gained as well as the space's own reward when the card is sent. */
  gain: Amounts;
  /** Counted when the card is still in hand at the end of the player's round. */
  reveal: { sway: number; cannon: number };
  /** Price in the shop. Cards without one are never sold. */
  cost?: number;
  /** Copies in the shop deck. */
  copies: number;
  /** The card has rules text that players carry out by hand with an `adjust` move. */
  manual: boolean;
  /** Shown as homebrew in the UI. */
  homebrew: boolean;
}

export interface Space {
  flag: string;
  pay: Amounts;
  gain: Amounts;
  /** Standing needed before a player may use the space. */
  needs: Amounts;
  /** Crew can be sent from here to the battle. */
  sendsCrew: boolean;
}

export interface Prize {
  /** Rewards for first place, second place and so on. */
  places: Amounts[];
}

export interface Trick {
  strength: number;
}

export interface Faction {
  id: string;
  /** Whether players track standing with this faction. */
  standing: boolean;
}

export interface Settings {
  winAt: number;
  winResource: string;
  /** Resources compared, in order, when players tie at the end. */
  tieBreak: string[];
  handSize: number;
  captainsPerRound: number;
  marketSize: number;
  /** The resource spent as crew in battles. */
  crewResource: string;
  maxCrewPerSend: number;
  strength: { crew: number; beast: number; cannon: number };
  standing: { rewardAt: number; reward: Amounts };
  sharedSpaces: { allowed: boolean; cost: Amounts };
  closedSpacesPerRound: number;
  /** What a leviathan does to its owner's prize. `items` limits it to the first n rewards on the card. */
  beastPrize: { multiply: number; items: 'all' | number };
}

export interface VariantOption {
  id: string;
  name: string;
  /** Settings this option replaces. */
  set: Partial<Settings>;
}

export interface Variant {
  id: string;
  name: string;
  default: string;
  options: VariantOption[];
}

export interface GamePack {
  id: string;
  players: { min: number; max: number };
  resources: string[];
  factions: Faction[];
  settings: Settings;
  start: { resources: Amounts; standing: Amounts; tricks: number; deck: Record<string, number> };
  variants: Variant[];
  cards: Record<string, Card>;
  spaces: Record<string, Space>;
  prizes: Record<string, Prize>;
  tricks: Record<string, Trick>;
}

/** Reward ids handled by code in `effects.ts` rather than by a plain resource or standing count. */
export const SPECIAL_EFFECTS = ['draw', 'trick', 'beast'] as const;
export type SpecialEffect = (typeof SPECIAL_EFFECTS)[number];
