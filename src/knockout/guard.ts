import type { DegreeCertificate } from './degree';
import type { Check, Contact, OpenInterval } from './intervals';
import { ONE, abs } from './exact';
import { type Fans, type Front } from './fans';
import { Response } from './response';
import { type Schedule, seededChoice } from './schedule';

export type Proposal = { pair: string[]; degree: DegreeCertificate; age: string; ageSource?: 'unit' | 'mark' | 'edge'; contact?: Contact };
export type Frame = {
  frozen?: import('./frozen').FrozenState;
  split?: import('./splitCycle').SplitFrame;
  kind: 'initial' | 'cut' | 'exchange' | 'cancel';
  title: string;
  detail: string;
  focus: string[];
  strengths: [string, string][];
  fresh: Proposal[];
  checks?: Check[];
  openIntervals?: OpenInterval[];
  remaining?: number;
  phase?: 'unit' | 'full';
  nextPhase?: 'unit' | 'full';
  pivotStrength?: string;
  restored?: { name: string; before: string; after: string }[];
  win?: { front: string; against: string; first: boolean };
  selection?: string;
  changes?: { name: string; before: string; after: string; loss: string }[];
  comparison?: { pair: string[]; upper?: string | null; outside?: boolean };
  choices?: string[];
  blocked?: string[];
  terminal?: boolean;
};

const max = (a: bigint, b: bigint) => a > b ? a : b;
export function band(fans: Fans, a: Front, b: Front) {
  if ((a.vertex + 1) % 3 !== b.vertex) [a, b] = [b, a];
  const k = 3 - a.vertex - b.vertex;
  const p = abs(a.row[k]), q = abs(b.row[k]);
  const next = fans.fans[a.vertex][a.index + 1], prev = fans.fans[b.vertex][b.index - 1];
  const bounds = [next, prev].filter(f => f.strength).map(f => abs(f.row[k]));
  const upper = bounds.length ? bounds.reduce((x, y) => x < y ? x : y) : null;
  return { a, b, p, q, upper, power: max(p, q), covered: upper === null || max(p, q) < upper };
}

function comparison({ a, b, upper }: ReturnType<typeof band>) {
  return { pair: [a.id, b.id], upper: upper === null ? null : String(upper) };
}

function guards(fans: Fans, response: Response, live: number[], committed: Set<number>, lookThrough: boolean) {
  const tokens = fans.tokens, count = live.length;
  const at = (z: number) => tokens[live[(z + count) % count]];
  const moves = [], missed = [], blocked: string[] = [];
  for (let z = 0; count >= 3 && z < count; z++) {
    const p = live[z], l = live[(z + count - 1) % count], r = live[(z + 1) % count];
    if (committed.has(p)) continue;
    const L = tokens[l], R = tokens[r], pivot = tokens[p], a = L.vertex, b = R.vertex;
    if (a === b || (a === 0 && b === 2) || (a === 1 && b === 0)) continue;
    const boundary = a < 0 || b < 0;
    const d = response.strength(p);
    if (d.n <= 0n || (boundary && d.cmp(ONE))) continue;
    const products = [l, r].map(j => response.product(p, j));
    if (products.some(q => q.n <= 0n)) continue;
    const losses = products.map(q => (boundary && q.cmp(ONE) > 0n ? ONE : q).div(d));
    if (response.strength(l).cmp(losses[0]) <= 0n || response.strength(r).cmp(losses[1]) <= 0n) continue;
    const interval = boundary ? null : band(fans, L, R);
    const ends = [lookThrough && a < 0 ? at(z - 2) : L, lookThrough && b < 0 ? at(z + 2) : R];
    const origins = new Set([pivot.vertex, ...ends.map(f => f.vertex)]);
    if (origins.size === 3 && !origins.has(-1)) {
      const pairs = ends.map(f => {
        const h = 3 - f.vertex - pivot.vertex;
        return { name: f.id, variable: 'CDE'[h], x: abs(pivot.row[h]), y: abs(f.row[h]) };
      });
      if (pairs.every(t => t.x < t.y)) {
        if (!interval || interval.covered) blocked.push('Keep ' + pivot.id + '. ' +
          pairs.map(t => t.variable + ' exponents ' + t.x + ' < ' + t.y + ' against ' + t.name).join(' and ') + '.');
        continue;
      }
    }
    const move = { z, p, l, r, d, products, losses, boundary, interval, power: interval?.power ?? 0n };
    if (interval && !interval.covered) missed.push(move);
    else moves.push(move);
  }
  const units = moves.filter(m => !m.d.cmp(ONE));
  return { moves: units.length ? units : moves, blocked, missed };
}

type Move = ReturnType<typeof guards>['moves'][number];

function exchange(fans: Fans, response: Response, live: number[], used: Set<string>, m: Move) {
  const { a, b, p, q } = m.interval!;
  if (p === q) return;
  const old = p > q ? a : b, j = old.index + (p > q ? -1 : 1);
  const next = fans.fans[old.vertex][j];
  if (!next?.strength) return;
  const from = old === fans.tokens[m.l] ? m.l : m.r;
  const to = from + (p > q ? -1 : 1);
  const key = old.id + '/' + next.id;
  if (used.has(key) || live.includes(to) || fans.tokens[to].id !== next.id) return;
  const z = live.indexOf(from), N = live.length, size = fans.tokens.length;
  const right = live[(z + 1) % N];
  const exterior = right === m.p ? live[(z + N - 1) % N] : right;
  const [start, end] = exterior === right ? [from, exterior] : [exterior, from];
  if ((to + size - start) % size >= (end + size - start) % size) return;
  used.add(key);
  if (!response.tryExchange(from, to, exterior)) return;
  live[z] = to;
  live.sort((i, j) => i - j);
  return { old: old.id, next: next.id };
}

export function* guard(fans: Fans, schedule: Schedule, lookThrough: boolean): Generator<Frame> {
  const tokens = fans.tokens, response = new Response(tokens);
  const live = tokens.map((_, i) => i);
  const seen = new Set<string>(), used = new Set<string>(), committed = new Set<number>();
  const choose = seededChoice();
  const current = (): [string, string][] => live.map(i => [tokens[i].id, String(response.strength(i))]);

  // Every post-cut window is a contiguous interval of the original cycle.
  // For a fixed front all earlier windows starting there form a prefix. A
  // longer window only needs the previously unseen suffix. This avoids
  // scanning the same quadratic set of pairs after every single cut.
  const scanned = new Uint32Array(tokens.length);
  function discover(center: number, fresh: Proposal[]) {
    const z = live.indexOf(center), N = live.length, size = tokens.length;
    const l = live[(z + N - 1) % N], r = live[(z + 1) % N];
    const end = r < l ? r + size : r;
    for (let i = l; i < end; i++) {
      const index = i % size, a = tokens[index];
      if (a.vertex < 0 || scanned[index] >= end - i) continue;
      for (let j = i + scanned[index] + 1; j <= end; j++) {
        const b = tokens[j % size];
        if (b.vertex < 0 || a.vertex === b.vertex || !band(fans, a, b).covered) continue;
        const pair = [a.id, b.id].sort(), key = pair.join('/');
        if (seen.has(key)) continue;
        seen.add(key);
        const meet = fans.meeting(a, b);
        if (!meet.visible(a) || !meet.visible(b)) continue;
        fresh.push(meet.proposal(pair));
      }
      scanned[index] = end - i;
    }
  }

  const initial: Proposal[] = [];
  for (const i of live) discover(i, initial);
  let frame: Frame = {
    kind: 'initial', title: 'Initial cycle', focus: [], strengths: current(), fresh: initial,
    detail: 'Before any cut, check the nearest rays on either side of each long side. Record a pair only when both relations are minimal at their meeting point.',
  };
  for (;;) {
    const { moves, blocked, missed } = guards(fans, response, live, committed, lookThrough);
    if (moves.length) {
      let m = moves[0];
      if (schedule === 'last') m = moves.at(-1)!;
      if (schedule === 'power') m = moves.reduce((x, y) => x.power < y.power ? y : x);
      if (schedule === 'random:713') m = moves[choose(moves.length)];
      yield frame;
      const { l, r, p, interval } = m;
      const before = [l, r].map(j => String(response.strength(j)));
      response.cut(p, l, r, m.boundary);
      committed.add(p);
      live.splice(m.z, 1);
      const fresh: Proposal[] = [];
      if (live.length >= 3) { discover(l, fresh); discover(r, fresh); }
      frame = {
        kind: 'cut', title: 'Cut ' + tokens[p].id, focus: [l, p, r].map(j => tokens[j].id),
        comparison: interval ? comparison(interval) : undefined,
        detail: (interval ? '' : 'A neighbouring long side has no shared exponent. Cap each edge product at one. ') +
          'Divide the ' + (m.boundary ? 'capped ' : '') + 'edge products (' +
          m.products.join(', ') + (m.boundary ? ' before capping' : '') + ') by the pivot strength ' + m.d + '.',
        changes: [l, r].map((j, i) => ({ name: tokens[j].id, before: before[i],
          after: String(response.strength(j)), loss: String(m.losses[i]) })),
        choices: moves.map(c => tokens[c.p].id), blocked, fresh, strengths: current(),
      };
      continue;
    }
    if (schedule === 'last') missed.reverse();
    if (schedule === 'power') missed.sort((x, y) => Number(y.power - x.power));
    if (schedule === 'random:713') {
      for (let i = missed.length - 1; i > 0; i--) {
        const j = choose(i + 1);
        [missed[i], missed[j]] = [missed[j], missed[i]];
      }
    }
    let changed = false;
    for (const m of missed) {
      const update = exchange(fans, response, live, used, m);
      if (!update) continue;
      yield frame;
      frame = {
        kind: 'exchange', title: 'Exchange ' + update.old + ' for ' + update.next,
        comparison: comparison(m.interval!),
        detail: 'The powers at ' + tokens[m.p].id + ' fall outside the shared band. Reopen the adjacent front without another cut.',
        focus: [update.old, update.next], fresh: [], strengths: current(),
      };
      changed = true;
      break;
    }
    if (!changed) { yield { ...frame, terminal: true }; return; }
  }
}
