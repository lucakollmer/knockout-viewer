import { abs, cross, dot, exact, gcd } from './exact';
import { type Fans, type Token } from './fans';
import { frozenCards, type FrozenCard, type Target } from './frozenCards';
import { band, type Frame, type Proposal } from './guard';
import { seededChoice, type Schedule } from './schedule';

type Row = { id: string; token: Token; card?: FrozenCard; order: number; z: bigint; link: bigint };
export type UnitTest = {
  id: string; left: string; right: string; a: bigint; b: bigint; x: bigint; y: bigint;
  boundary: boolean; reason?: string;
};
export type Probe = {
  from: string; to?: string; target: Target; prev: string; next: string;
  open: boolean; distances?: number[];
};
export type Move = {
  key: string; left: string; right: string; inside: string[]; age: bigint;
  unit?: UnitTest; probe?: Probe;
};
export type Third = {
  from: string; forward: boolean; word: number; t: bigint; b: bigint; width: bigint;
  name?: string; hit: boolean; forced: boolean; compound: boolean; u: bigint; v: bigint;
};
export type FrozenState = {
  cards: FrozenCard[]; stop?: number; units: UnitTest[]; probes: Probe[];
  next: Move[]; selected?: string; cut?: Move; third?: Third; extra: Proposal[];
  links: bigint[];
};

function unitTests(rows: Row[]) {
  const n = rows.length, tests: UnitTest[] = [];
  if (n < 3) return tests;
  for (const [i,P] of rows.entries()) {
    if (P.z !== 1n) continue;
    const L = rows.at(i-1)!, R = rows[(i+1)%n];
    const l = L.token.vertex, r = R.token.vertex, boundary = l < 0 || r < 0;
    const a = boundary ? 1n : L.link, b = boundary ? 1n : P.link;
    const reason = l === r ? 'Both neighbours belong to the same fan or both are sides.'
      : !boundary && n === 3 ? 'Only a boundary cut is allowed with three rows.'
      : l === 0 && r === 2 || l === 1 && r === 0 ? 'TRAPS excludes this order of neighbours.'
      : L.z <= a || R.z <= b ? 'Both remainders must be positive.' : undefined;
    tests.push({ id: P.id, left: L.id, right: R.id, a, b, x: L.z, y: R.z, boundary, reason });
  }
  return tests;
}

// Compare a slot in the original word even if its row has retired.
// E, EC, C, CD, D, DE is a rotation of the numerical order below.
function compare(row: Row, m: Target) {
  if (row.order !== m.word*2) return row.order-m.word*2;
  const gap = m.forward ? row.card!.t-m.value : m.value-row.card!.b;
  return gap < 0n ? -1 : gap ? 1 : 0;
}
function between(a: Row, b: Row, m: Target) {
  const x = compare(a,m), y = compare(b,m);
  if (!x || !y) return false;
  const wraps = a.order > b.order || a.order === b.order && a.card!.t >= b.card!.t;
  return wraps ? x < 0 || y > 0 : x < 0 && y > 0;
}

function shortest(rows: Row[], lookup: (target: Target) => FrozenCard | undefined, probes: Probe[]) {
  const n = rows.length;
  const enough = n > 3 && new Set(rows.flatMap(a => a.card ? [a.card.i] : [])).size >= 2;
  const indices = new Map(rows.map((r,i) => [r.id,i]));
  // Every issuer has at most two marks. Measure both sides, then keep
  // the shortest, deduplicating requests for the same directed arc.
  const pool = new Map<number, { right: number; probe: Probe; age: bigint }>();
  let shortest = n;
  for (const [i,A] of rows.entries()) for (const target of A.card?.targets ?? []) {
    const prev = rows.at(i-1)!, next = rows[(i+1)%n], to = lookup(target)?.id;
    const open = enough && between(next, prev, target);
    const probe: Probe = { from: A.id, to, prev: prev.id, next: next.id, target, open };
    probes.push(probe);
    if (!open) continue;
    const j = to && indices.get(to);
    if (typeof j !== 'number') throw new Error('An open mark from ' + A.id + ' has no live match.');
    const d = (j-i+n)%n-1;
    probe.distances = [d, n-2-d];
    for (const [dir,k] of probe.distances.entries()) {
      if (k < 1) throw new Error('An open match is already adjacent.');
      if (k > shortest) continue;
      if (k < shortest) { pool.clear(); shortest = k; }
      const l = dir ? j : i, r = dir ? i : j, age = A.card!.win.age;
      const old = pool.get(l);
      if (old && old.age !== age) throw new Error('The two marks give different ages.');
      if (!old || !dir) pool.set(l,{ right: r, probe, age });
    }
  }
  return [...pool.keys()].sort((a,b) => a-b).map(l => {
    const { right: r, probe, age } = pool.get(l)!;
    const left = rows[l].id, right = rows[r].id;
    const inside = Array.from({ length: shortest }, (_,i) => rows[(l+1+i)%n].id);
    return { key: left + '-' + right, left, right, inside, probe, age };
  });
}

function boundary(f: Fans, X: Token, age: bigint, ageSource: 'edge' | 'unit'): Proposal {
  // The pure relation is used only to draw and independently check the endpoint.
  const axis = f.fans[(X.vertex+1)%3].at(-1)!;
  const point = f.meeting(X,axis);
  if (point.age !== age) throw new Error('Edge age check failed at ' + X.id);
  return { ...point.proposal([X.id]), age: String(age), ageSource, contact: { kind: 'boundary', sectors: [] } };
}

function ordinary(f: Fans, L: Row, R: Row, move: Move, lookup: (word: number, t: bigint) => FrozenCard | undefined,
  tokens: Map<string, Token>) {
  // Recover a possible third label from the original counters after the
  // decision. This cannot change the age, issue a second cut or open a mark.
  const A = move.probe ? (move.probe.from === L.id ? L : R)
    : L.card!.targets.some(m => !compare(R,m)) ? L : R;
  const Y = A === L ? R : L;
  const X = A.card!, target = move.probe?.target ?? X.targets.find(m => !compare(Y,m));
  if (!target || X.win.age !== move.age) throw new Error('Missing matching column for ' + move.key);
  const { f: F, g, cross: d, width: w } = X.win, forward = target.forward;
  const [u,v] = forward ? [g,F] : [F,g];
  const word = 3-X.i-target.word;
  const [t,b,width] = forward ? [exact(X.b*d,g), F*w, exact(X.t,F)] : [g*w, exact(X.t*d,F), exact(X.b,g)];
  const candidate = lookup(word,t);
  const Z = candidate?.b === b ? candidate : undefined;
  const forced = u === d;
  if (forced && !Z) throw new Error('The third counter is missing.');
  const hit = forced || !!Z && Z.win.width === width && Z.win.age === move.age;
  const compound = hit && v%u !== 0n;
  const third: Third = { from: A.id, forward, word, t, b, width, name: Z?.id, forced, hit, compound, u, v };
  const pairs = [[L.token,R.token]];
  if (hit) pairs.push([L.token,tokens.get(Z!.id)!],[R.token,tokens.get(Z!.id)!]);
  const meeting = f.meeting(L.token,R.token);
  if (meeting.age !== move.age) throw new Error('Age check failed for ' + move.key);
  const indices = pairs.map(([a,b]) => exact(abs(dot(cross(a.row,b.row),f.s)), f.r*move.age));
  const common = indices.reduce(gcd);
  const sectors = pairs.map(([a,b],i) => ({ pair: [a.id,b.id].sort(), index: String(indices[i]),
    possibilities: String(indices[i]/common) }));
  const names = compound ? [L.id,R.id,Z!.id].sort() : sectors[0].pair;
  const record: Proposal = { ...meeting.proposal(names), age: String(move.age), ageSource: move.unit ? 'unit' : 'mark',
    contact: { kind: compound ? 'compound' : 'pair', sectors } };
  return { third, record };
}

export function* frozen(f: Fans, schedule: Schedule, picks: Record<number,string> = {}): Generator<Frame> {
  const words = frozenCards(f), cards = words.flat();
  const t = words.map(word => new Map(word.map(c => [c.t,c])));
  const b = words.map(word => new Map(word.map(c => [c.b,c])));
  const tokens = new Map(f.tokens.map(a => [a.id,a]));
  const random = seededChoice();
  let rows: Row[] = f.tokens.map((token,j) => {
    const i = token.vertex, side = i < 0, next = f.tokens[(j+1)%f.tokens.length];
    const card = side ? undefined : words[i][token.index-1];
    return { token, id: token.id, card, z: token.strength, link: token.right*next.left,
      order: side ? 2*((token.index+1)%3)+1 : 2*i };
  });
  const paid = new Set<string>(), extra: Proposal[] = [];
  let stop: number | undefined, cut: Move | undefined, third: Third | undefined;
  let frame: Frame = { kind: 'initial', title: 'Original strengths', detail: '', focus: [], strengths: [], fresh: [] };
  for (let step = 0; ; step++) {
    const byId = new Map(rows.map(r => [r.id,r]));
    const units = stop === undefined ? unitTests(rows) : [];
    let next: Move[] = units.filter(u => !u.reason).map(u => ({
      key: u.id, unit: u, left: u.left, right: u.right, inside: [u.id], age: 1n,
    }));
    const probes: Probe[] = [];
    if (!next.length) {
      if (stop === undefined) {
        stop = step;
        for (const c of cards) if (c.edge && !paid.has(c.id))
          extra.push(boundary(f,tokens.get(c.id)!,c.edge.age,'edge'));
      }
      next = shortest(rows, m => (m.forward ? t : b)[m.word].get(m.value), probes);
    }
    const power = (m: Move) => m.unit?.boundary ? 0n : band(f,tokens.get(m.left)!,tokens.get(m.right)!).power;
    const pick = schedule === 'last' ? next.at(-1) : schedule === 'random:713' && next.length ? next[random(next.length)]
      : schedule === 'power' && next.length ? next.reduce((a,b) => power(b) > power(a) ? b : a) : next[0];
    const choice = next.find(n => n.key === picks[step+1]) ?? pick;
    const posted = stop === undefined || step === stop;
    yield { ...frame, choices: next.map(m => m.key), terminal: !choice,
      strengths: rows.map(r => [r.id, posted ? String(r.z) : 'live']),
      frozen: { cards, stop, units, probes, next, selected: choice?.key, cut, third, extra,
        links: posted ? rows.map(r => r.link) : [] } };
    if (!choice) return;
    const L = byId.get(choice.left)!, R = byId.get(choice.right)!;
    const unit = choice.unit;
    const changes: Frame['changes'] = [];
    third = undefined;
    let record: Proposal;
    if (unit?.boundary) {
      const ray = L.card ? L : R;
      record = boundary(f,ray.token,1n,'unit');
      paid.add(ray.id);
    } else ({ record, third } = ordinary(f,L,R,choice,(i,k) => t[i].get(k),tokens));
    if (unit) {
      for (const [row,loss] of [[L,unit.a],[R,unit.b]] as const) {
        changes.push({ name: row.id, before: String(row.z), loss: String(loss), after: String(row.z-loss) });
        row.z -= loss;
      }
      L.link = unit.a*unit.b;
    }
    const remove = new Set(choice.inside);
    rows = rows.filter(r => !remove.has(r.id));
    cut = choice;
    const title = unit ? 'Cut ' + unit.id : choice.left + ' → ' + choice.right;
    const focus = [L.id,...choice.inside,R.id,...(third?.hit ? [third.name!] : [])];
    frame = { kind: 'cut', title, focus, fresh: [record], detail: '', strengths: [],
      changes: unit ? changes : undefined, comparison: unit?.boundary ? undefined : { pair: [L.id,R.id] } };
  }
}
