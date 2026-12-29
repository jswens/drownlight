import { useGame } from '../game-context.tsx';
import { Picture } from './Picture.tsx';

const LINES = [30, 62, 140, 172, 250, 282, 330, 372];

/** The printed mat: the player's own picture, or a sea chart. */
export function Mat() {
  const { theme } = useGame();
  if (theme.picture('table.mat')) return <Picture item="table.mat" />;
  return (
    <svg viewBox="0 0 390 420" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden="true">
      <g fill="none" stroke="var(--line)" strokeWidth="1.3">
        {LINES.map((y, i) => (
          <path
            key={y}
            d={`M-10 ${y}C60 ${y - 34 + (i % 3) * 8} 100 ${y + 36} 190 ${y + 8}s140-${36 + (i % 2) * 12} 220 0`}
          />
        ))}
      </g>
    </svg>
  );
}
