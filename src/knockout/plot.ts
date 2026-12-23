import { cross, dot, exact } from './exact';
import type { Input } from './fans';
import type { Proposal } from './guard';
import type { State } from './run';

// UI only. The worker has already emitted the pair, its quotient certificate
// and its age. No geometry from this module is fed back to any algorithm.
export function displayPoint(p: Proposal, input: Input) {
  const [a, b] = p.degree.relations;
  const ray = cross(a, b);
  const sum = dot(ray, [input.n, input.m, input.k].map(BigInt));
  const scale = BigInt(input.r) * BigInt(p.age);
  return ray.map(x => String(exact(scale * x, sum)));
}

export type PlottedPair = Proposal & { point: string[]; step: number; seenAt?: number };

export function plotState(state: State, input: Input) {
  // A second contact can revisit an earlier point, even on the same cut.
  const first = new Map<string, number>();
  const ledger = state.ledger.map(p => {
    const point = displayPoint(p, input);
    const key = point.join(',');
    const seenAt = first.get(key);
    if (seenAt === undefined) first.set(key, p.step);
    return { ...p, point, seenAt };
  });
  // Reading a zero-width endpoint never becomes a cut or another receipt.
  const frozen = state.frame.frozen;
  const observed: PlottedPair[] = (frozen?.extra ?? []).map(p => ({
    ...p, point: displayPoint(p, input), step: frozen!.stop!,
  }));
  return { ...state, ledger, observed, frame: { ...state.frame, fresh: ledger.slice(ledger.length - state.frame.fresh.length) } };
}
export type PlottedState = ReturnType<typeof plotState>;
