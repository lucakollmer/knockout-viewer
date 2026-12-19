import type { Frame } from './guard';

export const stepLabel = (index: number) => index === 0 ? 'Step 1' : 'Step 2.' + index;
type Change = readonly [step: number, strength: string | null];
export type Column = { id: string; changes: Change[] };
export type StrengthHistory = { actions: string[]; columns: Column[] };

// The starting cycle (or interface strips) fixes the column order. Record
// only transitions, including removal and re-entry during an exchange.
export function appendStrengths(previous: StrengthHistory | undefined, frame: Frame): StrengthHistory {
  if (!previous) return {
    actions: [frame.title],
    columns: frame.strengths.map(([id, value]) => ({ id, changes: [[0, value]] })),
  };
  const step = previous.actions.length;
  previous.actions.push(frame.title);
  const values = new Map(frame.strengths);
  for (const { id, changes } of previous.columns) {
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
