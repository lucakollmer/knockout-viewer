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

export type PlottedPair = Proposal & { point: string[] };

export function plotState(state: State, input: Input) {
  const plot = <T extends Proposal>(p: T) => ({ ...p, point: displayPoint(p, input) });
  const ledger = state.ledger.map(plot);
  return { ...state, ledger, frame: { ...state.frame, fresh: ledger.slice(ledger.length - state.frame.fresh.length) } };
}
export type PlottedState = ReturnType<typeof plotState>;
