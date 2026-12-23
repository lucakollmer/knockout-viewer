import type { Frame } from './guard';
import type { Check, OpenInterval } from './intervals';

export const stepLabel = (index: number) => index === 0 ? 'Step 1' : 'Step 2.' + index;
type Change = readonly [step: number, strength: string | null];
export type SplitChange = import('./splitCycle').Snapshot & { step: number };
export type Column = { id: string; changes: Change[]; splits?: SplitChange[] };
export type StrengthHistory = { actions: string[]; columns: Column[] };

// Keep at most three pairs of intervals and two checks per row. Membership
// is evaluated for the visible cells, even after a strength disappears.
export type PowerRow = {
  open: OpenInterval[];
  checks: Pick<Check, 'pair' | 'kind' | 'waiting'>[];
};
export function carriedBy(row: PowerRow, column: number) {
  return row.open.flatMap(({ variable, edge, sides }) => {
    const side = sides.findIndex(([lo, hi]) => lo <= column && column <= hi);
    return side < 0 ? [] : [{ variable, edge, opposite: sides[1 - side] }];
  });
}

// The starting cycle (or interface strips) fixes the column order. Record
// only transitions, including removal and re-entry during an exchange.
export function appendStrengths(previous: StrengthHistory | undefined, frame: Frame): StrengthHistory {
  const updated = new Map(frame.split?.snapshots.map(s => [s.id, s]));
  if (!previous) return {
    actions: [frame.title],
    columns: frame.strengths.map(([id, value]) => ({ id, changes: [[0, value]],
      splits: updated.has(id) ? [{ ...updated.get(id)!, step: 0 }] : undefined })),
  };
  const step = previous.actions.length;
  previous.actions.push(frame.title);
  const values = new Map(frame.strengths);
  for (const { id, changes, splits } of previous.columns) {
    if (updated.has(id)) splits?.push({ ...updated.get(id)!, step });
    const next = values.get(id) ?? null;
    if (changes.at(-1)![1] !== next) changes.push([step, next]);
  }
  return previous;
}

export function changeAt({ changes }: Column, step: number): Change {
  let lo = 0, hi = changes.length;
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (changes[mid][0] <= step) lo = mid;
    else hi = mid;
  }
  return changes[lo];
}
