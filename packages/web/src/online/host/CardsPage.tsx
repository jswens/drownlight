import type { HostPageProps } from './HostWindow.tsx';
import { ImportPanel } from './ImportPanel.tsx';
import { ItemList } from './ItemList.tsx';
import { RulesFrame } from './RulesFrame.tsx';
import type { Rules, SaveRules } from './use-rules.ts';

const Cards = (props: { rules: Rules; save: SaveRules }) => (
  <>
    <ImportPanel expected="cards" {...props}>
      Use a spreadsheet saved as CSV, cells copied out of one, or JSON. Download the cards first to see the columns.
      Cards already here are updated, and new ones are added.
    </ImportPanel>
    <section className="panel">
      <ItemList table="cards" {...props} />
    </section>
  </>
);

/** Every card, to change one by one or all at once. */
export const CardsPage = (props: HostPageProps) => (
  <RulesFrame
    {...props}
    title="Cards"
    intro="Press a card to change it. Changes reach new games only. Games in progress keep the cards they started with."
    Body={Cards}
  />
);
