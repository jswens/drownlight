import { EditorSheet } from '../editor/EditorSheet.tsx';
import { useGame } from '../game-context.tsx';
import { LookSheet, OptionsSheet, PileSheet, PlayerSheet } from './info-sheets.tsx';
import { BattleSheet, CatchUpSheet, LogSheet, OverSheet, PrizeSheet, TrickSheet } from './news-sheets.tsx';
import type { SheetState } from './sheet-state.ts';
import { AdjustSheet, RaiseSailsSheet, SendSheet } from './turn-sheets.tsx';

/** Draws whichever panel is open. */
export function Sheets({ sheet }: { sheet: SheetState }) {
  const { view, news } = useGame();
  switch (sheet.kind) {
    case 'send':
      return <SendSheet key={`${sheet.card}-${sheet.space}`} card={sheet.card} space={sheet.space} />;
    case 'raiseSails':
      return <RaiseSailsSheet />;
    case 'adjust':
      return <AdjustSheet />;
    case 'look':
      return <LookSheet item={sheet.item} />;
    case 'pile':
      return <PileSheet pile={sheet.pile} />;
    case 'player':
      return <PlayerSheet seat={sheet.seat} />;
    case 'prize':
      return <PrizeSheet />;
    case 'log':
      return <LogSheet />;
    case 'options':
      return <OptionsSheet />;
    case 'editor':
      return <EditorSheet item={sheet.item} />;
    case 'battle':
      return <BattleSheet key={view.lastBattle?.round} />;
    case 'trick':
      return <TrickSheet key={view.own.tricks.length} />;
    case 'over':
      return <OverSheet />;
    case 'catchUp':
      return <CatchUpSheet events={news} />;
  }
}
