import { choiceKey, choicesFor, type Choice, type Field } from '@drownlight/content';
import type { ReactNode } from 'react';
import { useGame } from '../../ui/game-context.tsx';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Everything a field can refer to, by name. */
function useChoices(of: Choice): { id: string; name: string }[] {
  const { pack, theme } = useGame();
  return choicesFor(pack, of).map((id) => {
    const key = choiceKey(pack, of, id);
    const name = capital(theme.name(key));
    return { id, name: key.startsWith('faction.') && of !== 'faction' ? `${name} standing` : name };
  });
}

interface InputProps<T> {
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean | undefined;
}

function Select({ of, value, onChange, disabled, label }: InputProps<string> & { of: Choice; label?: string }) {
  return (
    <select value={value} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.value)}>
      {useChoices(of).map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
}

/** `null` while it is empty. */
function NumberInput({
  value,
  onChange,
  disabled,
  min,
  label,
}: InputProps<number | null> & { min: number; label?: string }) {
  return (
    <input
      type="number"
      inputMode="numeric"
      min={min}
      max={999}
      step={1}
      disabled={disabled}
      aria-label={label}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
    />
  );
}

/** Buttons to pick several. Where the order counts, each shows its place in it. */
function Picks({ of, value, onChange, disabled }: InputProps<string[]> & { of: Choice }) {
  const ordered = of === 'resource';
  return (
    <span className="picks">
      {useChoices(of).map(({ id, name }) => {
        const at = value.indexOf(id);
        return (
          <button
            key={id}
            type="button"
            disabled={disabled}
            aria-pressed={at >= 0}
            onClick={() => onChange(at >= 0 ? value.filter((v) => v !== id) : [...value, id])}
          >
            {ordered && at >= 0 ? `${at + 1}. ${name}` : name}
          </button>
        );
      })}
    </span>
  );
}

/** A list such as "2 coin, 1 crew". Empty amounts are kept while typing, and dropped when saved. */
function AmountsInput({ of, value, onChange, disabled }: InputProps<Record<string, number>> & { of: Choice }) {
  const choices = useChoices(of);
  const rows = Object.entries(value);
  const unused = choices.filter(({ id }) => !(id in value));
  const replace = (at: number, row: [string, number]) =>
    onChange(Object.fromEntries(rows.map((old, i) => (i === at ? row : old))));
  return (
    <span className="amount-rows">
      {rows.map(([id, n], i) => (
        <span key={i} className="amount-row">
          <NumberInput
            label="How many"
            min={1}
            value={n || null}
            disabled={disabled}
            onChange={(next) => replace(i, [id, next ?? 0])}
          />
          <select aria-label="What" value={id} disabled={disabled} onChange={(e) => replace(i, [e.target.value, n])}>
            {choices
              .filter((c) => c.id === id || !(c.id in value))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
          <button
            type="button"
            className="button"
            disabled={disabled}
            aria-label={`Remove ${choices.find((c) => c.id === id)?.name ?? id}`}
            onClick={() => onChange(Object.fromEntries(rows.filter((_, j) => j !== i)))}
          >
            ×
          </button>
        </span>
      ))}
      {unused[0] && !disabled && (
        <button type="button" className="link" onClick={() => onChange({ ...value, [unused[0]!.id]: 1 })}>
          {rows.length ? 'Add another' : 'Add'}
        </button>
      )}
    </span>
  );
}

/** One field of a card, space, setting and so on. `note` says why it can't be changed, and turns it off. */
export function FieldInput({
  field,
  value,
  onChange,
  note,
}: InputProps<unknown> & { field: Field; note?: string | undefined }) {
  const { t } = useGame();
  const disabled = note !== undefined;
  const label = capital(t(field.label));
  const help = note ?? (field.help && t(field.help));
  const box = (input: ReactNode) => (
    <label className="field">
      {label}
      {input}
      {help && <small className="soft">{help}</small>}
    </label>
  );
  switch (field.kind) {
    case 'number':
      return box(
        <NumberInput
          min={field.min ?? 0}
          value={(value as number | undefined) ?? null}
          disabled={disabled}
          onChange={(n) => onChange(n ?? undefined)}
        />,
      );
    case 'id':
      return box(<Select of={field.of} value={value as string} disabled={disabled} onChange={onChange} />);
    case 'limit':
      return box(
        <select
          value={String(value)}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value === 'all' ? 'all' : Number(e.target.value))}
        >
          <option value="all">All of them</option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              The first {n === 1 ? 'one' : n}
            </option>
          ))}
        </select>,
      );
    case 'yesNo':
      return (
        <label className="check">
          <input type="checkbox" checked={!!value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
          <span>
            {label}
            {help && <small className="soft">{help}</small>}
          </span>
        </label>
      );
    default:
      return (
        <div className="field" role="group" aria-label={label}>
          {label}
          {field.kind === 'ids' ? (
            <Picks
              of={field.of}
              value={(value as string[] | undefined) ?? []}
              disabled={disabled}
              onChange={onChange}
            />
          ) : (
            <AmountsInput
              of={field.of}
              value={(value as Record<string, number> | undefined) ?? {}}
              disabled={disabled}
              onChange={onChange}
            />
          )}
          {help && <small className="soft">{help}</small>}
        </div>
      );
  }
}

export function ProblemList({ problems }: { problems: readonly string[] }) {
  if (!problems.length) return null;
  return (
    <div className="error" role="alert">
      {problems.length === 1 ? (
        problems[0]
      ) : (
        <ul>
          {problems.slice(0, 12).map((p) => (
            <li key={p}>{p}</li>
          ))}
          {problems.length > 12 && <li>and {problems.length - 12} more</li>}
        </ul>
      )}
    </div>
  );
}
