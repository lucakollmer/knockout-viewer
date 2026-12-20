import { abs, exact, ONE, Q } from './exact';
import type { Fans } from './fans';
import { band, type Frame } from './guard';
import { Intervals } from './intervals';
import { seededChoice, type Schedule } from './schedule';

type Move = {
  l: number; p: number; r: number; index: number;
  strength: Q; losses: Q[]; preferred: boolean; power: bigint; boundary: boolean;
};

// The unit phase keeps the exact historical losses, including boundary
// debits. On exhaustion, the full phase restores the directed equations
// on surviving labels once. Neither phase reads projected coordinates.
export function* stage5(f: Fans, order: Schedule): Generator<Frame> {
  const { tokens, fans, alpha, r: modulus, s: [u, v, w] } = f;
  const live = tokens.map((_, i) => i), wins = tokens.map(() => 0);
  const rows = tokens.map(t => t.vertex >= 0 ? t.row : fans['CDE'.indexOf(t.id[0])].at(-1)!.row);
  const mu = tokens.map(t => t.vertex >= 0 ? alpha[t.vertex] : t.left * t.right);
  const areas = new Map<number, bigint>();
  function area(i: number, j: number) {
    const key = Math.min(i, j) * tokens.length + Math.max(i, j);
    let value = areas.get(key);
    if (value === undefined) {
      const [a, b, c] = rows[i], [x, y, z] = rows[j];
      value = exact(abs((b*z-c*y)*u + (c*x-a*z)*v + (a*y-b*x)*w), modulus);
      areas.set(key, value);
    }
    return value;
  }
  const product = (l: number, r: number) => new Q(mu[l] * mu[r], area(l, r) ** 2n);
  const at = (i: number) => live[(i + live.length) % live.length];
  const diagonal = (i: number) => {
    const l = at(i - 1), p = live[i], r = at(i + 1);
    return new Q(mu[p] * area(l, r), area(l, p) * area(p, r));
  };
  const id = (i: number) => tokens[i].id;
  const b = live.map((_, i) => diagonal(i));
  const g = live.map((p, i) => product(p, at(i + 1)));
  const intervals = new Intervals(f, area);
  const random = seededChoice();
  const select = (n: number) => order === 'last' ? n - 1 : order === 'random:713' ? random(n) : 0;
  let raw = false;
  let selection = 'Positive integral survivors';

  function lost(j: number) {
    const a = tokens[live[j]];
    const ends = [-1, 1].map(delta => {
      const t = tokens[at(j + delta)];
      return t.vertex < 0 ? tokens[at(j + 2 * delta)] : t;
    });
    const origins = new Set([a.vertex, ...ends.map(t => t.vertex)]);
    return origins.size === 3 && !origins.has(-1) && ends.every(t => {
      const h = 3 - a.vertex - t.vertex;
      return abs(a.row[h]) < abs(t.row[h]);
    });
  }

  function menu() {
    const moves: Move[] = [];
    if (live.length < 3 || (raw && live.length === 3)) return moves;
    live.forEach((p, index) => {
      if (!raw && b[p].cmp(ONE)) return;
      const l = at(index - 1), r = at(index + 1);
      const x = tokens[l].vertex, y = tokens[r].vertex;
      if (x === y || (x === 0 && y === 2) || (x === 1 && y === 0)) return;
      const boundary = x < 0 || y < 0;
      const interval = boundary ? null : band(f, tokens[l], tokens[r]);
      const covered = interval?.covered ?? true;
      const strength = b[p];
      const losses = raw ? [product(l, p).div(strength), product(p, r).div(strength)]
        : boundary ? [ONE, ONE] : [g[l], g[p]];
      if (!raw && (!covered || b[l].cmp(losses[0]) <= 0n || b[r].cmp(losses[1]) <= 0n)) return;
      const preferred = !raw || (covered && (!boundary || !strength.cmp(ONE)) && !lost(index));
      moves.push({ l, p, r, index, strength, losses, preferred, power: interval?.power ?? 0n, boundary });
    });
    if (!raw) return moves;
    if (!moves.length) throw new Error('No oriented cut in a full cycle.');
    const preferred = moves.filter(m => m.preferred);
    const units = preferred.filter(m => !m.strength.cmp(ONE));
    selection = units.length ? 'Preferred unit pivots' : preferred.length ? 'Preferred pivots' : 'All oriented pivots';
    return units.length ? units : preferred.length ? preferred : moves;
  }

  let frame: Frame = {
    kind: 'initial', title: 'Initial cycle', focus: [], strengths: [], fresh: [],
    detail: 'Step 1 builds the three fans and their separating sides. Contacts are recorded as cuts are made.',
  };
  for (;;) {
    let moves = menu();
    if (!moves.length && !raw && live.length > 3 && new Set(live.map(j => tokens[j].vertex).filter(x => x >= 0)).size >= 2) {
      raw = true;
      const restored: NonNullable<Frame['restored']> = [];
      live.forEach((p, j) => {
        const d = diagonal(j);
        if (d.cmp(b[p])) restored.push({ name: id(p), before: String(b[p]), after: String(d) });
        b[p] = d;
      });
      frame.detail += ' No unit cut is available. Continue with the full equations.';
      frame.restored = restored;
      moves = menu();
    }
    const remaining = intervals.remaining();
    if (!moves.length && remaining) throw new Error('A power interval is unfinished at the stop.');
    yield {
      ...frame, strengths: live.map(j => [id(j), String(b[j])]), terminal: !moves.length,
      openIntervals: intervals.open(),
      choices: moves.map(m => id(m.p)), remaining, nextPhase: raw ? 'full' : 'unit', selection,
    };
    if (!moves.length) return;
    const m = order === 'power' ? moves.reduce((x, y) => y.power > x.power ? y : x) : moves[select(moves.length)];
    const { l, p, r, index, strength, losses, boundary } = m;
    const interval = boundary ? null : band(f, tokens[l], tokens[r]);
    const changes = [l, r].map((j, k) => {
      const before = b[j];
      b[j] = before.sub(losses[k]);
      if (b[j].n <= 0n || (!raw && b[j].d !== 1n)) throw new Error('Invalid surviving strength.');
      return { name: id(j), before: String(before), loss: String(losses[k]), after: String(b[j]) };
    });
    const result = intervals.cut(l, p, r, raw, select);
    live.splice(index, 1);
    let win: Frame['win'];
    if (!raw) {
      g[l] = losses[0].mul(losses[1]);
      if (!boundary && (tokens[l].vertex === 0 || tokens[r].vertex === 0)) {
        const [c, other] = tokens[l].vertex === 0 ? [l, r] : [r, l];
        const origin = tokens[other].vertex;
        win = { front: id(c), against: 'CDE'[origin], first: !(wins[c] & origin) };
        wins[c] |= origin;
      }
    }
    const focus = [...new Set([id(l), id(p), id(r), ...result.checks.flatMap(x => x.pair),
      ...result.fresh.filter(x => x.pair.length === 3).flatMap(x => x.pair)])];
    const reason = raw
      ? 'Divide each incident edge product by the pivot strength.'
      : boundary ? 'A unit boundary cut takes one from each neighbour.'
      : 'The unit cut charges the two incident edge products.';
    frame = {
      ...result, kind: 'cut', title: 'Cut ' + id(p), focus, changes, strengths: [], win,
      comparison: interval && !result.checks.some(c => c.pair.includes(id(l)) && c.pair.includes(id(r)))
        ? { pair: [id(l), id(r)], upper: interval.upper?.toString() ?? null, outside: !interval.covered } : undefined,
      phase: raw ? 'full' : 'unit', pivotStrength: String(strength),
      detail: reason + (raw && !result.checks.length ? ' No interval end is eligible on this cut.'
        : !raw && !result.fresh.length ? ' These fronts already met on the closing edge.' : ''),
    };
  }
}
