import { describeAmounts, describeEvent } from '@drownlight/content';
import { prizeFor, rankBattle, settingsFor, type BattleRow, type GameEvent } from '@drownlight/engine';
import { useGame } from '../game-context.tsx';
import { PrizeCard, TrickCard } from '../parts/Card.tsx';
import { Amounts } from '../parts/Picture.tsx';
import { Boat, Force } from '../parts/Pieces.tsx';
import { Main, Row, Second, Sheet } from './Sheet.tsx';

/** Panels that report what happened. */

export function LogLines({ events }: { events: readonly GameEvent[] }) {
  const { pack, theme, view, who } = useGame();
  const names = view.players.map((_, seat) => who(seat));
  return (
    <ul className="log">
      {events.map((event) => {
        const text = describeEvent(pack, theme, names, event);
        return 'seat' in event ? (
          <li key={event.id}>
            <Boat seat={event.seat} />
            <span>
              <b>{who(event.seat)}</b> {text}
            </span>
          </li>
        ) : (
          <li key={event.id} className="log-round">
            {text}
          </li>
        );
      })}
    </ul>
  );
}

function Fight({
  rows,
  results = false,
}: {
  rows: readonly Omit<BattleRow, 'won' | 'multiplied'>[] | readonly BattleRow[];
  results?: boolean;
}) {
  const { who } = useGame();
  return (
    <div>
      {rows.map((row) => (
        <div key={row.seat} className="fight">
          <div>
            <Boat seat={row.seat} />
            <strong>{who(row.seat)}</strong>
            <Force seat={row.seat} pieces={row.battle} most={5} full />
            <b>{row.strength}</b>
          </div>
          {results && 'won' in row && (
            <div className="wins">
              {row.won ? (
                <>
                  Wins <Amounts of={row.won} />
                  {row.multiplied && <span className="highlight">Doubled</span>}
                </>
              ) : (
                <span className="soft">No prize</span>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function useCurrentFight() {
  const { pack, view } = useGame();
  return rankBattle(settingsFor(pack, view.variants), view).map((row) => ({
    ...row,
    battle: view.players[row.seat]!.battle,
  }));
}

export function PrizeSheet() {
  const { pack, theme, view, open, close } = useGame();
  const rows = useCurrentFight();
  const best = prizeFor(settingsFor(pack, view.variants), pack.prizes[view.prize]!.places, 0, true)!;
  return (
    <Sheet
      title={theme.name(`prize.${view.prize}`)}
      actions={
        <>
          <Second onClick={close}>Back</Second>
          <Main onClick={() => open({ kind: 'editor', item: `prize.${view.prize}` })}>Change name and art</Main>
        </>
      }
    >
      <div className="big">
        <PrizeCard id={view.prize} />
      </div>
      <p>
        Highest strength at the end of the round takes first prize. {theme.text('With a {resource.beast}, first pays ')}
        {describeAmounts(pack, theme, best)}.
      </p>
      {rows.length ? <Fight rows={rows} /> : <p>Nobody is here yet.</p>}
    </Sheet>
  );
}

export function BattleSheet() {
  const { pack, theme, view, who, t, close } = useGame();
  const report = view.lastBattle!;
  const { strength } = settingsFor(pack, view.variants);
  const winner = report.rows[0];
  const title = winner
    ? `${who(winner.seat)} ${winner.seat === view.seat ? 'take' : 'takes'} the ${theme.name(`prize.${report.prize}`)}`
    : 'Nobody came';
  return (
    <Sheet title={title} actions={<Main onClick={close}>Continue</Main>}>
      <PrizeCard id={report.prize} />
      <Fight rows={report.rows} results />
      <p className="soft">
        {t(
          `Each {resource.crew} counts ${strength.crew}, a {resource.beast} ${strength.beast}, each {resource.cannon} ${strength.cannon}. Ties go to whoever plays later in the round. Pieces at the {word.wreck} are spent.`,
        )}
      </p>
    </Sheet>
  );
}

export function CatchUpSheet({ events }: { events: readonly GameEvent[] }) {
  const { close } = useGame();
  return (
    <Sheet title="Your turn" actions={<Main onClick={close}>Take my turn</Main>}>
      <div className="note">
        <b>While you were away</b>
        <LogLines events={events} />
      </div>
    </Sheet>
  );
}

export function TrickSheet() {
  const { theme, view, busy, act } = useGame();
  const rows = useCurrentFight();
  const [trick] = view.own.tricks;
  if (!trick) return null;
  const place = rows.findIndex((r) => r.seat === view.seat) + 1;
  return (
    <Sheet
      fixed
      title="Play a trick?"
      actions={
        <>
          <Second disabled={busy} onClick={() => act({ type: 'answerTrick', trick: null })}>
            Pass
          </Second>
          <Main disabled={busy} onClick={() => act({ type: 'answerTrick', trick })}>
            Play {theme.name(`trick.${trick}`)}
          </Main>
        </>
      }
    >
      <p>
        Everyone has finished the round. You’re in place {place} with {rows[place - 1]?.strength} strength.
      </p>
      <div className="big trick-offer">
        <TrickCard id={trick} />
      </div>
      <Fight rows={rows} />
    </Sheet>
  );
}

export function OverSheet() {
  const { pack, view, who, session, close } = useGame();
  const { winResource } = settingsFor(pack, view.variants);
  const score = (seat: number) => view.players[seat]!.stores[winResource] ?? 0;
  const order = view.players
    .map((_, seat) => seat)
    .sort((a, b) => Number(b === view.winner) - Number(a === view.winner) || score(b) - score(a));
  const { restart } = session;
  return (
    <Sheet
      title={`${who(view.winner!)} ${view.winner === view.seat ? 'win' : 'wins'} the game`}
      actions={
        <>
          <Second onClick={close}>Look at the table</Second>
          {restart && (
            <Main
              onClick={() => {
                restart();
                close();
              }}
            >
              Play again
            </Main>
          )}
        </>
      }
    >
      <div>
        {order.map((seat) => (
          <Row
            key={seat}
            label={
              <>
                <Boat seat={seat} /> {who(seat)}
              </>
            }
          >
            <Amounts of={{ [winResource]: score(seat) }} />
          </Row>
        ))}
      </div>
    </Sheet>
  );
}

export function LogSheet() {
  const { view, close } = useGame();
  return (
    <Sheet title="Log" actions={<Main onClick={close}>Close</Main>}>
      <LogLines events={[...view.log].reverse()} />
    </Sheet>
  );
}
