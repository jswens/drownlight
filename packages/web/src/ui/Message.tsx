import type { ReactNode } from 'react';

export const Message = ({ title, children }: { title: string; children?: ReactNode }) => (
  <main className="page">
    <h2>{title}</h2>
    {children && <p>{children}</p>}
    {children && (
      <p>
        <a className="link" href="/">
          All games
        </a>
      </p>
    )}
  </main>
);
