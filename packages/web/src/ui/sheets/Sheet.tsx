import { useEffect, useRef, type ReactNode } from 'react';
import { useGame } from '../game-context.tsx';

/** A panel over the table. `fixed` ones need an answer, so they can't be dismissed. */
export function Sheet({
  title,
  actions,
  fixed = false,
  children,
}: {
  title: string;
  actions: ReactNode;
  fixed?: boolean;
  children?: ReactNode;
}) {
  const { close } = useGame();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        if (e.target !== ref.current) return;
        e.preventDefault();
        if (!fixed) close();
      }}
      onClick={(e) => e.target === ref.current && !fixed && close()}
    >
      <div className="sheet">
        <h2>{title}</h2>
        {children}
        <div className="foot">{actions}</div>
      </div>
    </dialog>
  );
}

type ButtonProps = { onClick: () => void; children: ReactNode; disabled?: boolean };
export const Main = (props: ButtonProps) => <button className="button go" {...props} />;
export const Second = (props: ButtonProps) => <button className="button" {...props} />;

export const Row = ({ label, children }: { label: ReactNode; children: ReactNode }) => (
  <div className="row">
    <span>{label}</span>
    {children}
  </div>
);

export function Stepper({
  value,
  min,
  max,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <span className="step">
      <button aria-label="Less" disabled={value <= min} onClick={() => onChange(value - 1)}>
        &minus;
      </button>
      <output>{value}</output>
      <button aria-label="More" disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </span>
  );
}

export function Choices<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
}: {
  value: T;
  options: readonly { id: T; name: string }[];
  onChange: (id: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="choices">
      {options.map(({ id, name }) => (
        <button key={id} aria-pressed={id === value} disabled={disabled} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}
