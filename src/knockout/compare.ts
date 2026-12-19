import { abs, gcd, inverse, mod, ONE, Q } from './exact';
import { type Fans, type Front, vertices } from './fans';
import type { Frame } from './guard';
import { type Schedule, seededChoice } from './schedule';

type StripValue = { d: Q; left: Q; right: Q };
function eliminate(strip: Map<string, StripValue>, ids: string[], left?: Front, right?: Front) {
  const x = strip.get(ids[0])!, y = ids.length === 2 ? strip.get(ids[1])! : null;
  const det = y ? x.d.mul(y.d).sub(x.right.mul(y.left)) : x.d;
  const edge = y?.right ?? x.right;
  const l = left && strip.get(left.id)!, r = right && strip.get(right.id)!;
  if (l) {
    l.d = l.d.sub(l.right.mul(y?.d ?? ONE).mul(x.left).div(det));
    if (r) l.right = l.right.mul(y ? x.right : ONE).mul(edge).div(det);
  }
  if (r) {
    r.d = r.d.sub(r.left.mul(y ? x.d : ONE).mul(edge).div(det));
    if (l) r.left = r.left.mul(y?.left ?? ONE).mul(x.left).div(det);
  }
  for (const id of ids) strip.delete(id);
  return det;
}

export function* SPK1(f: Fans, schedule: Schedule): Generator<Frame> {
  const choose = seededChoice();
  const strips = [2, 0, 1].map(a => {
    const b = (a + 1) % 3, name = vertices[a] + vertices[b];
    const left = f.fans[a].slice(1, -1).reverse(), right = f.fans[b].slice(1, -1);
    const strip = new Map<string, StripValue>();
    for (const ray of [...left, ...right]) strip.set(ray.id, { d: new Q(ray.strength), left: ONE, right: ONE });
    if (left.length && right.length) {
      const side = f.tokens.find(t => t.id === name)!;
      strip.set(name, { d: new Q(side.strength), left: new Q(side.left), right: new Q(side.right) });
      eliminate(strip, [name], left[0], right[0]);
    }
    return { name, left, right, shared: 3 - a - b, i: 0, j: 0, strip };
  });
  const strengths = (): [string, string][] => strips.flatMap(s =>
    Array.from(s.strip, ([id, t]): [string, string] => [s.name + ' · ' + id, String(t.d)]));
  let frame: Frame = { kind: 'initial', title: 'Initial interfaces', focus: [], strengths: strengths(),
    detail: 'Compare the two exposed powers on each interface. The larger power retires. Equal powers retire together.', fresh: [] };
  for (let step = 0; ; step++) {
    const pending = strips.filter(s => s.i < s.left.length && s.j < s.right.length);
    if (!pending.length) { yield { ...frame, terminal: true }; return; }
    yield frame;
    const s = pending[schedule === 'last' ? pending.length - 1 : schedule === 'round-robin'
      ? step % pending.length : schedule === 'random:713' ? choose(pending.length) : 0];
    const a = s.left[s.i], b = s.right[s.j];
    const p = abs(a.row[s.shared]), q = abs(b.row[s.shared]);
    const retire = [p >= q ? a.id : '', q >= p ? b.id : ''].filter(Boolean);
    if (p >= q) s.i++;
    if (q >= p) s.j++;
    const det = eliminate(s.strip, retire, s.left[s.i], s.right[s.j]);
    const meet = f.meeting(a, b);
    const supports = f.fans.flatMap(fan => fan.slice(1, -1).filter(meet.visible).map(t => t.id));
    const pair = [a.id, b.id];
    frame = {
      kind: 'cancel', title: 'Retire ' + retire.join(' and '), focus: pair, strengths: strengths(),
      detail: s.name + ' compares powers of ' + vertices[s.shared] + '. ' + a.id + ' has ' + p + ' and ' +
        b.id + ' has ' + q + '. Determinant ' + det + '. Visible fronts ' + (supports.join(', ') || 'none') + '.',
      fresh: supports.length < 2 ? [] : [{ pair, age: String(meet.age), point: meet.point().map(String) }],
    };
  }
}

// The earlier reference has a narrower, reduced (n,1,1) domain.
export function referenceAvailable(f: Fans) {
  const [n, m, k] = f.s, [a, b, c] = f.w, r = f.r;
  if (m !== 1n || k !== 1n || gcd(r, gcd(b, c)) !== 1n) return false;
  if (n === 1n) return true;
  if (f.fans[0].slice(1, -1).some(t => (t.strength - 2n) % n)) return false;
  const g = gcd(r, b), R = r / g;
  if (g > 1n) {
    const t = R * inverse(c, g);
    if (n * mod(t * a, r) + mod(t * c, r) !== r) return false;
  }
  if (!b) return true;
  const v = inverse(b / g, R), z = mod(v * c, R);
  const t = v + (g === 1n ? 0n : mod(-((v * c - z) / R) * inverse(c, g), g)) * R;
  return n * mod(t * a, r) + g + z === r;
}

export function* Old(f: Fans, schedule: Schedule): Generator<Frame> {
  if (!referenceAvailable(f)) throw new Error('The dissertation reference requires a reduced threefold or all-even presentation.');
  const n = f.s[0], live = f.tokens.map(t => ({ ...t, wins: 0 }));
  const strengths = (): [string, string][] => live.map(t => [t.id, String(t.strength)]);
  let frame: Frame = { kind: 'initial', title: 'Initial cycle', focus: [], strengths: strengths(),
    fresh: [], detail: 'The dissertation rule contracts unit pivots and tracks earlier wins of the C fronts.' };
  for (;;) {
    const moves = [];
    for (let z = 0; live.length >= 3 && z < live.length; z++) {
      const p = live[z], l = live[(z + live.length - 1) % live.length], r = live[(z + 1) % live.length];
      const a = l.vertex, b = r.vertex;
      if (p.strength !== 1n || l.strength === 1n || r.strength === 1n || a === b ||
          (a === 0 && b === 2) || (a === 1 && b === 0)) continue;
      const isC = a >= 0 && b >= 0 && (a === 0 || b === 0);
      const [c, other] = a === 0 ? [l, r] : [r, l], won = Boolean(c.wins & other.vertex);
      if (isC && !won && other.strength <= n) continue;
      moves.push({ p, l, r, z, isC, c, other, won });
    }
    if (!moves.length) { yield { ...frame, terminal: true }; return; }
    yield frame;
    const { p, l, r, z, isC, c, other, won } = schedule === 'last' ? moves.at(-1)! : moves[0];
    const boundary = l.vertex < 0 || r.vertex < 0;
    const rule = boundary ? 'A' : !isC ? 'B' : won ? 'C1A' : 'C1B';
    if (isC && !won) c.wins |= other.vertex;
    const changes = [l, r].map(t => {
      const before = String(t.strength), loss = isC && t === (won ? c : other) ? n : 1n;
      t.strength -= loss;
      return { name: t.id, before, loss: String(loss), after: String(t.strength) };
    });
    live.splice(z, 1);
    let a: Front = l, b: Front = r;
    if (boundary) {
      a = l.vertex < 0 ? r : l;
      const fan = f.fans[(a.vertex + (l.vertex < 0 ? 2 : 1)) % 3];
      b = l.vertex < 0 ? fan[0] : fan.at(-1)!;
    }
    const meet = f.meeting(a, b);
    frame = {
      kind: 'cut', title: 'Cut ' + p.id, detail: 'Rule ' + rule + ' contracts a unit pivot.',
      focus: [l.id, p.id, r.id], choices: moves.map(m => m.p.id), changes, strengths: strengths(),
      fresh: [{ pair: [a.id, b.id], age: String(meet.age), point: meet.point().map(String) }],
    };
  }
}
