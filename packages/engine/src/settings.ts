import type { GamePack, Settings } from './pack.ts';

/** The pack's settings with the chosen variant options applied on top. */
export function settingsFor(pack: GamePack, chosen: Record<string, string>): Settings {
  return pack.variants.reduce<Settings>((settings, variant) => {
    const option = variant.options.find((o) => o.id === chosen[variant.id]);
    return option ? { ...settings, ...option.set } : settings;
  }, pack.settings);
}

export const defaultVariants = (pack: GamePack): Record<string, string> =>
  Object.fromEntries(pack.variants.map((v) => [v.id, v.default]));
