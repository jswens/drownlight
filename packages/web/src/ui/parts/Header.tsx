import { useGame } from '../game-context.tsx';

export function Header() {
  const { view, pack, theme, news, open } = useGame();
  const unread = news.filter((event) => 'seat' in event).length;
  return (
    <header className="game-header">
      <div>
        <h1>{theme.name('word.title')}</h1>
        <span>
          Round {view.round}, first to {pack.settings.winAt}
        </span>
      </div>
      <button onClick={() => open({ kind: 'log' })}>
        Log
        {unread > 0 && (
          <span className="badge" aria-label={`${unread} new`}>
            {unread}
          </span>
        )}
      </button>
      <button onClick={() => open({ kind: 'options' })}>Options</button>
      <button onClick={() => open({ kind: 'editor', item: null })}>Names and art</button>
    </header>
  );
}
