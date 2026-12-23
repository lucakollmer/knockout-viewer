import { exact, Q } from './exact';
import type { Fans, Token } from './fans';
import { direction, splitFans, type Mark, type Split } from './split';

export type Tier = 'unit' | 'common' | 'opposite' | 'silent';
export type Signal = {
  issuer: string; side: 'left' | 'right'; to: string; J: bigint; K: bigint;
  near: bigint; far: bigint; age: bigint; match: boolean; half: boolean;
};
export type Trial = {
  pivot: string; ends: string[]; links: bigint[]; strength: string; H: bigint;
  tier: Tier; boundary: boolean; signals: Signal[]; reason?: string;
};
export type Update = Signal & { next: bigint; paid: boolean };
export type Snapshot = {
  id: string; split: Split; left: bigint; right: bigint; H: bigint; mass: bigint;
};
export type SplitFrame = {
  total: number; remaining: number; cut?: Trial; updates: Update[];
  next: Trial[]; waiting: Trial[]; selected?: string; unlocked: string[]; snapshots: Snapshot[];
};
export type Row = {
  token: Token; i: number; H: bigint; h: bigint; mass: bigint;
  z: bigint; product: bigint; left: bigint; right: bigint; split?: Split;
};
type Move = { j: number; trial: Trial };
const sideName = (i: number, dir: number) => 'CDE'[(i + dir + 3) % 3];
const forward = (l: Row, r: Row) => (l.i + 1) % 3 === r.i;

export function begin(fans: Fans) {
  const split = splitFans(fans), w = fans.alpha;
  let twice = 0;
  const rows: Row[] = fans.tokens.map(token => {
    const i = token.vertex, j = i < 0 ? 'CDE'.indexOf(token.id[0]) : i;
    const k = (j+1)%3, c = token.strength;
    const card = i < 0 ? undefined : split[i][token.index-1];
    for (const m of card?.marks ?? []) twice += m.half ? 1 : 2;
    const product = i < 0 ? w[j] * (split[k].length ? 1n : w[(k+1)%3])
      : token.index === split[i].length ? w[k] : 1n;
    return { token, i, z: c, product, split: card, left: 0n, right: 0n,
      mass: i < 0 ? w[j]*w[k] : w[i], H: i < 0 ? c : c*w[i], h: i < 0 ? w[k] : w[i] };
  });
  if (twice % 2) throw new Error('A shared request is missing its partner.');
  return { rows, total: twice / 2 };
}

export function physical(rows: Row[], j: number) {
  const p = rows[j];
  return new Q(p.mass * p.H, rows.at(j-1)!.h * p.h);
}
export function snapshot(rows: Row[], j: number): Snapshot[] {
  const p = rows[j];
  return p.split ? [{ id: p.token.id, split: p.split, left: rows.at(j-1)!.h,
    right: p.h, H: p.H, mass: p.mass }] : [];
}
function signal(x: Row, m: Mark, right: boolean, H: bigint, a: bigint, b: bigint): Signal {
  const K = right ? m.right : m.left;
  return { issuer: x.token.id, side: right ? 'right' : 'left', to: sideName(x.i, m.direction),
    J: m.J, K, near: a, far: b, age: m.age, half: m.half, match: m.J === H && K === b };
}
function trial(S: Row[], j: number, tier: Tier, reason?: string): Move {
  const L = S.at(j-1)!, P = S[j], R = S[(j+1)%S.length];
  const boundary = L.i < 0 || R.i < 0, signals: Signal[] = [];
  if (!boundary && L.i !== R.i) {
    // Each end independently compares two heights. Read both for
    // inspection and accounting even if the first one already suffices.
    for (const right of [true, false]) {
      const x = right ? L : R, a = right ? L.h : P.h, b = right ? P.h : L.h;
      const dir = right === forward(L, R) ? 1 : -1;
      const m = x.split!.marks.find(mark => !mark.spent && mark.direction === dir);
      if (m) signals.push(signal(x, m, right, P.H, a, b));
    }
  }
  return { j, trial: { tier, pivot: P.token.id, ends: [L.token.id, R.token.id],
    boundary, signals, links: [L.h, P.h], H: P.H, reason,
    strength: tier === 'unit' ? String(P.z) : String(physical(S,j)) } };
}

// At a genuine stall, an adjacent link can certify that an end has no
// further obligation on that side. A ray with no mark can still receive.
const arrows = new WeakMap<Split['card'], number>();
function link(A: Row, B: Row) {
  if (A.i === B.i) {
    const card = B.split!.card;
    if (!arrows.has(card)) arrows.set(card, direction(card));
    return arrows.get(card)!;
  }
  if (!forward(A, B)) throw new Error('Unexpected order at a mixed gap.');
  const X = A.split!, Y = B.split!;
  return Number(A.h * X.V <= X.scale * A.right) + 2 * Number(A.h * Y.U <= Y.scale * B.left);
}
function release(S: Row[]) {
  const n = S.length, cnt = [0, 0, 0], free: Move[] = [];
  if (n <= 3) return free;
  S.forEach((p,j) => {
    if (p.i >= 0) cnt[p.i]++;
    else free.push(trial(S, j, 'silent', 'No mark fits. A surviving separator can leave without losing a meeting.'));
  });
  const colors = cnt.filter(Boolean).length;
  if (colors < 2) return [];
  if (free.length) return free;
  const at = (j: number) => S[(j+n)%n];
  function shut(j: number, dir: number) {
    const A = S[j], color = (A.i+dir+3)%3;
    if (!cnt[color] || n <= 5) return true;
    if ([-2,-1,1,2].filter(i => at(j+i).i === color).length === cnt[color]) return true;
    const B = at(j+dir), bit = dir > 0 ? 1 : 2;
    if ((dir > 0 ? link(A,B) : link(B,A)) & bit) return true;
    const C = at(j+2*dir);
    if (B.i !== color || C.i !== color) return false;
    return !!((dir > 0 ? link(B,C) : link(C,B)) & (3-bit));
  }
  S.forEach(({i},j) => {
    if (colors === 2 && cnt[i] === 1 || at(j-1).i === i && at(j+1).i === i) return;
    if (shut(j,-1) && shut(j,1))
      free.push(trial(S, j, 'silent', 'Neither side can still owe a meeting. Removing this end preserves two words.'));
  });
  if (!free.length) throw new Error('No certified silent cut at this stall.');
  return free;
}

export function menu(S: Row[], posted: boolean) {
  const units: Move[] = [], hits: Move[] = [], waiting: Trial[] = [], n = S.length;
  if (n < 3) return { moves: units, waiting };
  S.forEach((P,j) => {
    const L = S.at(j-1)!, R = S[(j+1)%n], a = L.i, b = R.i;
    if (a === b) return;
    const end = a < 0 || b < 0;
    if (!end && n === 3) return;
    if (posted && P.z === 1n && L.z > (end ? 1n : L.product) && R.z > (end ? 1n : P.product)
      && !(a === 0 && b === 2 || a === 1 && b === 0)) {
      units.push(trial(S, j, 'unit'));
    } else if (!end) {
      const m = trial(S, j, forward(L,R) ? 'common' : 'opposite');
      if (m.trial.signals.some(s => s.match)) hits.push(m);
      else waiting.push(m.trial);
    }
  });
  if (units.length) waiting.unshift(...hits.map(m => m.trial));
  return { moves: units.length ? units : hits.length ? hits : release(S), waiting };
}

export function contract(S: Row[], { j, trial: t }: Move) {
  const n = S.length, i = (j+n-1)%n, k = (j+1)%n;
  const L = S[i], P = S[j], R = S[k], H = P.H, unit = t.tier === 'unit';
  const ordinary = !t.boundary && t.tier !== 'silent';
  const updates: Update[] = [], rows = S.slice();
  const payment = t.signals.filter(s => s.match);
  const age = unit ? 1n : payment[0]?.age;
  if (ordinary && (!age || payment.some(s => s.age !== age)
      || payment.reduce((n,s) => n + (s.half ? 1 : 2),0) !== 2))
    throw new Error('The two issuing sides disagree about this meeting.');
  if (P.split?.marks.some(m => !m.spent)) throw new Error('An issuing ray is still needed.');
  const losses = unit ? (t.boundary ? [1n,1n] : [L.product,P.product]) : [];
  const changes = [i,k].map((pos, side) => {
    const x = S[pos], right = side === 0, a = right ? L.h : P.h, b = right ? P.h : L.h;
    const next = rows[pos] = { ...x };
    const before = unit ? new Q(x.z) : physical(S,pos);
    const loss = unit ? new Q(losses[side]) : new Q(x.mass*b, a*H);
    if (unit) next.z -= losses[side];
    next.H = exact(x.H*H - (right ? S.at(i-1)!.h : R.h)*b, a);
    if (x.split) {
      const key = right ? 'right' : 'left';
      next[key] = exact(H*x[key] + x.mass*b, a);
      const marks = x.split.marks.map(m => {
        if (m.spent) return m;
        const old = signal(x, m, right, H, a, b);
        const value = exact(H*old.K - m.J*b, a);
        const paid = ordinary && payment.some(s => s.issuer === old.issuer && s.to === old.to);
        updates.push({ ...old, match: paid, next: value, paid });
        return { ...m, [key]: value, spent: paid };
      });
      next.split = { ...x.split, marks };
    }
    return { name: x.token.id, before: String(before), loss: String(loss), after: String(before.sub(loss)) };
  });
  rows[i].h = H;
  if (unit) rows[i].product = losses[0]*losses[1];
  rows.splice(j,1);
  return { rows, updates, changes, age, paid: ordinary, changed: [(j+rows.length-1)%rows.length,j%rows.length] };
}
