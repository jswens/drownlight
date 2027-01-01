import type { Amounts, GamePack } from '@drownlight/engine';
import type { Art, ThemeItem, ThemeItems, ThemeOverrides } from './theme-schema.ts';

export interface Picture {
  src: string;
  x: number;
  y: number;
  zoom: number;
  /** Added by a player, as opposed to the theme's own art. */
  custom: boolean;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A name for something the theme doesn't know yet, such as a card added in the app: "card.storm-pilot" is "Storm pilot". */
function nameFromKey(key: string): string {
  const [kind, id = key] = key.split('.');
  const words = id.replaceAll('-', ' ');
  return kind === 'resource' ? words : capital(words);
}

/**
 * Names and pictures for one game. All wording goes through here, so a renamed card shows its new name everywhere.
 *
 * Templates may use `{card.bosun}` for a name, `{resource.crew+}` for its plural and `{resource.crew*3}` for "3 crew".
 */
export class Theme {
  readonly base: ThemeItems;
  readonly overrides: ThemeOverrides;
  readonly #resolve: (file: string) => string;

  /** `resolve` turns a path inside the theme folder into a URL. */
  constructor(base: ThemeItems, overrides: ThemeOverrides, resolve: (file: string) => string) {
    this.base = base;
    this.overrides = overrides;
    this.#resolve = resolve;
  }

  with(overrides: ThemeOverrides): Theme {
    return new Theme(this.base, overrides, this.#resolve);
  }

  item(key: string): ThemeItem {
    return { ...(this.base[key] ?? { name: nameFromKey(key) }), ...this.overrides[key] };
  }

  name(key: string): string {
    return this.item(key).name;
  }

  /** A renamed item without its own plural uses the new name for both. */
  plural(key: string): string {
    const override = this.overrides[key];
    return override?.plural ?? override?.name ?? this.base[key]?.plural ?? this.name(key);
  }

  quantity(key: string, n: number): string {
    return `${n} ${n === 1 ? this.name(key) : this.plural(key)}`;
  }

  /** Rules text that players carry out by hand, if the item has any. */
  rulesText(key: string): string | null {
    const { text } = this.item(key);
    return text ? this.text(text) : null;
  }

  text(template: string): string {
    const filled = template.replace(/\{([a-z]+\.[a-z0-9-]+)(?:(\+)|\*(\d+))?\}/g, (_, key: string, plural?: string, n?: string) =>
      n !== undefined ? this.quantity(key, Number(n)) : plural ? this.plural(key) : this.name(key));
    return template.startsWith('{') ? capital(filled) : filled;
  }

  picture(key: string): Picture | null {
    const own = this.overrides[key]?.art;
    const art: Art | undefined = own ?? this.base[key]?.art;
    if (!art) return null;
    const placed = typeof art === 'string' ? { file: art, x: 50, y: 50, zoom: 1 } : art;
    return { src: this.#resolve(placed.file), x: placed.x, y: placed.y, zoom: placed.zoom, custom: !!own };
  }

  /** The theme's original picture, for when a custom one fails to load. */
  originalSrc(key: string): string | null {
    const art = this.base[key]?.art;
    return art ? this.#resolve(typeof art === 'string' ? art : art.file) : null;
  }
}

/** The theme key for a reward id, which may be a faction or a resource. */
export const amountKey = (pack: GamePack, id: string): string =>
  pack.factions.some((f) => f.id === id) ? `faction.${id}` : `resource.${id}`;

/** "2 coin, 1 Tollmen standing" */
export function describeAmounts(pack: GamePack, theme: Theme, amounts: Amounts): string {
  const parts = Object.entries(amounts).map(([id, n]) => {
    const key = amountKey(pack, id);
    return key.startsWith('faction.') ? `${n} ${theme.name(key)} standing` : theme.quantity(key, n);
  });
  return parts.join(', ') || 'nothing extra';
}
