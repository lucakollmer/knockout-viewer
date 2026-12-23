import { abs, cross, dot, exact, gcd } from './exact';
import type { Fans, Token } from './fans';
import { band, type Frame, type Proposal } from './guard';
import { seededChoice, type Schedule } from './schedule';
import { begin, contract, menu, physical, snapshot, type Row, type Trial } from './splitCycle';
import { Visibility } from './visibility';

// The cut and age are final before this function runs. Use the existing
// front decoder only to name a possible third ray and explain the result.
function contact(f: Fans, names: Visibility, L: Token, R: Token, age: bigint, H: bigint): Proposal {
  if (L.vertex < 0 || R.vertex < 0) {
    const left = L.vertex < 0, a = left ? R : L;
    const word = f.fans[(a.vertex + (left ? 2 : 1)) % 3];
    const endpoint = left ? word[0] : word.at(-1)!;
    const meeting = f.meeting(a, endpoint);
    if (meeting.age !== age) throw new Error('Boundary degree disagrees with the unit age.');
    return { ...meeting.proposal(), age: String(age), contact: { kind: 'boundary', sectors: [] } };
  }
  const meeting = f.meeting(L,R);
  if (meeting.age !== age) throw new Error('The mark age and quotient degree disagree.');
  const third = names.third(L,R), C = third === undefined ? undefined : f.tokens[third];
  const pairs = C ? [[L,R],[L,C],[R,C]] : [[L,R]];
  const indices = pairs.map(([a,b]) => exact(abs(dot(cross(a.row,b.row),f.s)), f.r*age));
  if (indices[0]*age !== H) throw new Error('The contact and pivot heights disagree.');
  const common = indices.reduce(gcd);
  const sectors = pairs.map(([a,b],k) => ({ pair: [a.id,b.id].sort(),
    index: String(indices[k]), possibilities: String(indices[k]/common) }));
  const compound = C && indices[0] !== common;
  const pair = compound ? [L.id,R.id,C.id].sort() : sectors[0].pair;
  return { ...meeting.proposal(pair), age: String(age), contact: { kind: compound ? 'compound' : 'pair', sectors } };
}

function explanation(t: Trial, paid: boolean) {
  if (t.reason) return t.reason;
  if (t.boundary) return 'TRAPS takes one from each neighbour. The boundary occurrence leaves the ordinary count unchanged.';
  if (t.tier === 'unit') return 'TRAPS has priority. Subtract the two incident products and join the surviving rays.';
  if (paid) return (t.tier === 'opposite' ? 'The complementary arc fits. ' : 'The common arc fits. ')
    + (t.signals.filter(s => s.match).length === 2 ? 'Two half marks record one meeting.' : 'One matching mark is sufficient.');
  return '';
}

export function* stage6i(f: Fans, order: Schedule, picks: Record<number, string> = {}): Generator<Frame> {
  if (f.s[1] !== 1n || f.s[2] !== 1n)
    throw new Error('Stage 6I requires multiplicities (n, 1, 1). Use Stage 5 for this presentation.');
  const initial = begin(f), { total } = initial;
  const names = new Visibility(f), random = seededChoice();
  let S = initial.rows, posted = true, remaining = total, step = 0;
  let changed = S.map((_, j) => j);
  let previous: Trial | undefined;
  let eligible: Set<string> | undefined;
  let updates: NonNullable<Frame['split']>['updates'] = [];
  let frame: Frame = {
    kind: 'initial', title: 'Initial cycle', focus: [], fresh: [], strengths: [],
    detail: 'Step 1 builds the fans. Select a ray in the strength table to see its left and right marks.',
  };
  function choose(options: ReturnType<typeof menu>['moves'], rows: Row[]) {
    if (!options.length) return;
    const pos = order === 'last' ? options.length-1 : order === 'random:713' ? random(options.length) : 0;
    const requested = picks[step+1];
    if (requested) {
      const choice = options.find(o => o.trial.pivot === requested);
      if (choice) return choice;
    }
    if (order !== 'power') return options[pos];
    const power = (j: number) => {
      const a = rows.at(j-1)!.token, b = rows[(j+1)%rows.length].token;
      return a.vertex >= 0 && b.vertex >= 0 && a.vertex !== b.vertex ? band(f,a,b).power : 0n;
    };
    return options.reduce((a,b) => power(b.j) > power(a.j) ? b : a);
  }
  for (;;) {
    const { moves, waiting } = menu(S,posted), next = moves.map(o => o.trial);
    if (posted && next.length && next[0].tier !== 'unit') {
      posted = false;
      frame.restored = S.flatMap((p,j) => {
        const before = String(p.z), after = String(physical(S,j));
        return before === after ? [] : [{ name: p.token.id, before, after }];
      });
    }
    const choice = choose(moves,S);
    if (!choice && remaining !== 0) throw new Error('The cycle stopped with an unpaid request.');
    const choices = next.map(t => t.pivot);
    const unlocked = choices.filter(id => eligible && !eligible.has(id));
    eligible = new Set(choices);
    yield {
      ...frame, terminal: !choice, choices, remaining,
      strengths: S.map((p,j) => [p.token.id, posted ? String(p.z) : String(physical(S,j))]),
      split: { total, remaining, cut: previous, updates, next, waiting, unlocked,
        selected: choice?.trial.pivot, snapshots: changed.flatMap(j => snapshot(S,j)) },
    };
    if (!choice) return;
    const { j, trial: t } = choice;
    const L = S.at(j-1)!.token, R = S[(j+1)%S.length].token;
    const result = contract(S,choice);
    const fresh: Proposal[] = result.age ? [{
      ...contact(f, names, L, R, result.age, t.H),
      ageSource: t.tier === 'unit' ? 'unit' : 'mark',
    }] : [];
    if (result.paid) remaining--;
    if (remaining < 0) throw new Error('A mark has been counted twice.');
    const focus = [L.id,t.pivot,R.id,...(fresh[0]?.pair.filter(id => id !== L.id && id !== R.id && f.tokens.some(x => x.id === id)) ?? [])];
    frame = { kind: 'cut', title: (t.tier === 'silent' ? 'Silent cut ' : 'Cut ') + t.pivot,
      focus, fresh, strengths: [], pivotStrength: t.strength, changes: result.changes,
      comparison: result.paid ? { pair: t.ends } : undefined,
      detail: explanation(t,result.paid) };
    previous = t;
    ({ rows: S, changed, updates } = result);
    step++;
  }
}
